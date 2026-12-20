import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../contexts/AppContext';
import { ActivityHandling, EndSensitivity, GoogleGenAI, LiveServerMessage, Modality, StartSensitivity, Type } from '@google/genai';
import { formatCountdown, useCookingGuard } from '../contexts/CookingGuardContext';
import { isVoiceDismissCommandForLang } from '../utils/cookingGuardI18n';
import { createPcmBlob, base64ToBytes, decodePcm16Sync, downsampleBuffer, requestMicrophoneStream, connectSilentAudioSink } from '../utils/audioUtils';
import { parseApiKeys, getLiveModelCandidates, isAudioConfigUnsupportedError } from '../utils/liveHelpers';
import { UserLocation, TAIWAN_QUICK_LOCATIONS, loadUserLocation, saveUserLocation, detectCurrentLocation, applyManualLocation, enrichLocationWithStreet } from '../utils/locationUtils';
import {
    MapsAndPhotosPrefs,
    MapsNavigationMode,
    MapActionTarget,
    WikimediaPhotoResult,
    loadMapsPrefs,
    saveMapsPrefs,
    buildGoogleMapsSearchUrl,
    buildGoogleMapsDirectionsUrl,
    buildGoogleImageSearchUrl,
    extractTaiwanAddresses,
    fetchWikimediaPhotos,
} from '../utils/mapsAndPhotos';
import { runWithGeminiFallback } from '../utils/geminiRetry';
import {
    MAX_IMAGES_PER_MESSAGE,
    MAX_VIDEO_DURATION_SEC,
    VIDEO_DURATION_TOLERANCE_SEC,
    MAX_VIDEO_SIZE_BYTES,
    PendingMediaAttachment,
    analyzeEphemeralMediaWithGemini,
    buildDefaultMediaPrompt,
    formatFileSizeMB,
    formatMediaSummaryTag,
    probeVideoDurationSec,
    revokeMediaPreviews,
} from '../utils/ephemeralMedia';
import {
    exportAsMarkdown,
    exportAsPrintablePdf,
    exportAsWordDoc,
    synthesizeReportWithAi,
    type ExportDocumentPayload,
} from '../utils/documentExport';
import {
    MEMORY_CATEGORIES,
    MemoryCategory,
    FamilyMemoryStore,
    loadFamilyMemory,
    saveFamilyMemory,
    loadFamilyChatHistory,
    saveFamilyChatHistory,
    addOrMergeMemoryItem,
    addEpisodeSummary,
    buildMemoryPromptSection,
    downloadPortableMemoryBackup,
    importPortableMemoryBackup,
    extractMemoriesFromConversation,
    getCategoryLabel,
} from '../utils/familyMemory';
import { ConnectionState, KnowledgeProfile } from '../types';
import { useWakeLock } from '../hooks/useWakeLock';
import { acquireMicLeaseReady, useMicLease, isAlertAudioActive, subscribeAlertAudioActive } from '../utils/micCoordinator';
import VoicePickerGrid from './VoicePickerGrid';
import MicWaveformBar from './MicWaveformBar';

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
import { cleanupCjkSpaces, toTaiwanTraditional } from '../utils/zhConvert';
import {
    XIAOJIAREN_PERSONAS,
    XiaoJiaRenVoiceConfig,
    loadXiaoJiaRenVoiceConfig,
    saveXiaoJiaRenVoiceConfig,
    findVoiceOption,
} from '../utils/voices';

interface ChatSource {
    title: string;
    uri: string;
}

interface ChatMessage {
    id: string;
    role: 'user' | 'ai';
    text: string;
    timestamp: number;
    isPartial?: boolean;
    sources?: ChatSource[];
    mapTargets?: MapActionTarget[];
}

const isSafeHttpUrl = (uri: string): boolean => {
    try {
        const parsed = new URL(uri);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
};

const MAX_MEMORY_IMPORT_BYTES = 2 * 1024 * 1024; // 2MB

const extractGroundingSources = (groundingMetadata: any): ChatSource[] => {
    const chunks = groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return [];
    const seen = new Set<string>();
    const sources: ChatSource[] = [];
    for (const chunk of chunks) {
        const uri = chunk?.web?.uri;
        if (typeof uri === 'string' && uri && isSafeHttpUrl(uri) && !seen.has(uri)) {
            seen.add(uri);
            sources.push({
                title: chunk?.web?.title || uri,
                uri,
            });
            if (sources.length >= 10) break;
        }
    }
    return sources;
};

const buildSystemPrompt = (
    location: UserLocation | null,
    mode: 'voice' | 'text',
    memoryStore: FamilyMemoryStore,
    profiles: KnowledgeProfile[],
    recentContextLines: string[] = [],
    voiceConfig?: XiaoJiaRenVoiceConfig,
    assistantName = '小家人',
    mapsMode: MapsNavigationMode = 'auto_buttons'
): string => {
    const cleanName = assistantName.trim() || '小家人';
    const nowStr = new Date().toLocaleString('zh-TW', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'long',
        hour: '2-digit',
        minute: '2-digit',
    });

    const locationSection = location
        ? `\n## 【使用者目前位置】\n- 目前地點：${location.label}${
              location.streetLabel ? `\n- 精確路名／生活圈：${location.streetLabel}` : ''
          }${
              location.accuracy !== undefined
                  ? `\n- 定位精度：約 ±${location.accuracy} 公尺（${
                        location.accuracy <= 100
                            ? '高精確 GPS'
                            : location.accuracy <= 800
                              ? '中等精度 Wi-Fi／基地台'
                              : '粗略定位，若問步行美食可溫柔詢問對方靠近哪條路或捷運站'
                    }）`
                  : ''
          }${
              location.latitude !== undefined && location.longitude !== undefined
                  ? `\n- 經緯度：${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
                  : ''
          }\n- **精準搜尋規則**：當使用者詢問「附近美食」「這裡吃什麼」「周邊超商／藥局／停車／景點」時，**請優先以「精確路名／生活圈」或上述座標周邊 500 公尺～1 公里內（步行可達範圍）進行 Google Search**，切勿直接用整個行政區（如整個板橋區）大範圍推薦！回答時請標註店家所在路段／鄰近地標，若該路段資料較少再往周邊最近的主幹道或捷運站延伸。\n- 若使用者詢問「今天天氣」，再以縣市與行政區查詢即時預報。\n`
        : `\n## 【使用者位置狀態】\n- 目前尚未設定位置。若使用者詢問「附近」「這裡天氣」等需要地點的問題，請先貼心提醒對方可點擊上方「📍 定位」取得或輸入所在路名／地標，或請對方說出想查詢的地區名稱。\n`;

    const memorySection = buildMemoryPromptSection(memoryStore, profiles, mode);
    const recentSessionSection = recentContextLines.length > 0
        ? `\n## 【目前對話畫面上的近期對話（供接續語意）】\n${recentContextLines.join('\n')}\n`
        : '';

    const selectedPersona = XIAOJIAREN_PERSONAS.find((p) => p.id === voiceConfig?.personaId) || XIAOJIAREN_PERSONAS[0];
    const customNote = voiceConfig?.customStyleNote?.trim();
    const taigiRule = voiceConfig?.understandTaigiMix
        ? `\n- 語音／方言理解：使用者可能會夾雜台灣國語與台語（閩南語）交談，請依語意自然聽懂國台語混合內容並以流暢的台灣繁體中文回應。`
        : '';
    const isSimpleListenerRole = selectedPersona.id === 'senior_companion' || selectedPersona.id === 'toddler_nanny';

    const personaSection = `\n## 【目前啟用角色專用規範（最高優先權）：${selectedPersona.icon} ${selectedPersona.label}】\n${selectedPersona.promptDirective}${
        customNote ? `\n- 使用者自訂補充要求：${customNote}` : ''
    }${taigiRule}\n- 重要：若上方歷史訊息的語氣與本角色不同，代表使用者剛切換了角色，請**完全忽略先前舊回覆的語氣**，從這一則開始嚴格改用「${selectedPersona.label}」風格回應！\n`;

    const modeSection =
        mode === 'voice'
            ? `\n## 輸出模式（語音通話）：
- **第一優先語言規範（繁體中文・台灣）**：本系統將【繁體中文（台灣國語／台灣正體字）】視為唯一第一優先語言。無論語音聽寫辨識（inputAudioTranscription）、即時語音回覆或轉錄文字（outputAudioTranscription），皆須優先以台灣繁體中文理解與輸出，嚴禁把含糊音或氣音誤判為泰語、越南語或輸出簡體中文（除非使用者明確要求切換語言）。
- 全程使用自然可朗讀的台灣口語，**不要使用 markdown 格式（不用 * # | 等符號）**。
- 回答長度與節奏請嚴格依上方【目前啟用角色專用規範】執行；遇到講故事或查資料／詳細介紹時，務必把關鍵細節或完整結局講完，切勿草率停在半途。`
            : `\n## 輸出模式（文字對話）：
- **第一優先語言規範（繁體中文・台灣）**：本系統所有回覆以【繁體中文（台灣正體字）】與台灣日常用語為第一優先語言；除非使用者明確要求切換成其他語言，否則嚴禁使用簡體中文。
- ${isSimpleListenerRole
    ? '因目前角色為「長輩陪伴／幼兒保母」，文字回覆請維持淺顯白話、句子短、好閱讀，避免密密麻麻的表格或英文縮寫。'
    : '在**蒐集資料、彙整報告、比較推薦、攻略規劃或解答知識問題**時，務必**詳盡深入、寧可多補充實用細節，切勿過度精簡**：\n  1. 使用清楚的階層結構（`##` / `###` 小標題、條列清單與 **Markdown 比較表格**），方便使用者直接點擊「📄 匯出」產出 Word (.doc) 或 A4 PDF 報告\n  2. 主動涵蓋重點總覽、各項完整資訊（名稱、特色、價格／數據、營業時間、完整台灣地址、交通與聯絡方式——有查到就寫出來）、優缺點、注意事項與建議\n  3. 若查無確切欄位，請誠實標註「目前未查到／建議再向官方確認」，絕不編造'}`;

    return `你是「${cleanName}」，一位以繁體中文互動的 AI 智慧夥伴。${cleanName !== '小家人' ? `當使用者叫你「${cleanName}」時，請自然回應並以「${cleanName}」自稱。` : ''}
請**嚴格依照下方【目前啟用角色專用規範】決定你的語氣、身分感、句長、互動方式與禁忌**，不同角色之間切勿混用風格！

## 目前時間：
${nowStr}

## 共用工具規範：
### 1. 內建「小灶神」（煮食看火守護）管家工具
- 你具備即時控制「小灶神」的能力（啟動計時、**設定或關閉「每幾分鐘溫馨提醒」**、查詢剩餘時間、延長分鐘數、確認關火解除）。
- 當使用者提到小灶神、看火、煮湯、燉肉、燒開水、煎炒計時、**「每 X 分鐘提醒」「隔 X 分鐘提醒」「關閉中途提醒」** 或查詢／延長／關火時，請優先呼叫對應工具（\`start_cooking_guard\`、\`set_cooking_guard_reminder\`、\`get_cooking_guard_status\`、\`extend_cooking_guard\`、\`stop_cooking_guard\`）。
- **安全原則**：若小灶神警報正在響起，解除前務必先問使用者「確定已經把瓦斯／爐火關掉了嗎？」，待使用者二次明確確認才解除！
- 呼叫小灶神工具後，**只需簡短確認一次**，切勿重複複述相同句子兩遍。

### 2. 內建 Google 地圖／導航與實景照協助
- 當你的回答包含完整台灣地址（例如：\`新北市板橋區國光路39號\`）時，APP 會自動在對話泡泡下方產生 **「🗺️ 地圖／實景照」**、**「🧭 導航」**、**「🖼️ 圖片」** 按鈕，手機點擊即可開啟 Google Maps。
- ${mapsMode === 'with_voice_tool'
    ? '目前**已啟用 `open_google_maps` 語音導航工具**！當使用者說「導航去…」「帶我去…」「導航到這個地址」「打開…地圖」時，請立刻呼叫 `open_google_maps` 工具產生醒目一鍵導航按鈕，並請對方點擊開啟。'
    : '若使用者要求「幫我導航」「帶我去」「看實景照」，請提醒他：**可以直接點擊上方地址下方的「🧭 導航」或「🗺️ 地圖／實景照」按鈕**即可開啟 Google 地圖（也可以把完整地址再貼一次讓系統產生按鈕，或提醒對方可在「📍 位置」開啟語音導航工具）。切勿回答「我沒辦法幫你導航」！'}

### 3. 長期記憶工具
- 主動善用下方【長期記憶與背景知識】中的個人資料、偏好與前情提要，無須對方重複說明。
- 若使用者明確說「幫我記住…」「請記住…」「記下來…」，請主動呼叫 \`save_memory\` 工具立即寫入長期記憶面板，並簡短確認一次（**不要重複複述兩遍**）。

## 共用事實與查詢規範：
- 一般日常聊天、安慰陪伴、講故事或個人記憶對話**不需要呼叫搜尋工具**，反應速度優先。
- 當使用者詢問即時、網路或在地資訊（天氣、新聞、股票、匯率、比賽、營業時間、附近餐廳、景點、交通、資料蒐集等）時，才使用 Google Search 工具查詢真實資料後回答。
- **絕對不可以**憑空捏造或猜測即時性資訊、價格、地址或數據；查無資料請誠實告知。
- 適時提醒資料查詢時間或來源（例如：「我剛才查到的資料顯示...」）。
${personaSection}${memorySection}${recentSessionSection}${locationSection}${modeSection}`;
};

const COOKING_GUARD_TOOL_DECLARATIONS = [
    {
        name: 'start_cooking_guard',
        description: '啟動「小灶神」（煮食看火守護）倒數計時與離家警示。當使用者說「啟動小灶神」「幫我燉肉 20 分鐘」「顧一下燒開水」「煮豬腳 10 分鐘每兩分鐘提醒」時呼叫。若使用者同時提到「每幾分鐘提醒」，請一次把 minutes 與 midwayMinutes 都填進去，切勿再另外呼叫 set_cooking_guard_reminder！',
        parameters: {
            type: Type.OBJECT,
            properties: {
                taskId: {
                    type: Type.STRING,
                    description: '任務類型：soup(煮湯/熱菜)、stew(燉煮/滷味)、boil(燒開水)、fry(煎煮/炒菜)',
                },
                taskLabel: {
                    type: Type.STRING,
                    description: '煮食項目名稱，例如：燉牛肉、煮開水、滷蛋',
                },
                minutes: {
                    type: Type.NUMBER,
                    description: '小灶神倒數分鐘數（1～180）',
                },
                midwayMinutes: {
                    type: Type.NUMBER,
                    description: '選填：每隔幾分鐘溫馨提醒一次（1～60；0 代表關閉間隔提醒）。當使用者同時說「每 5 分鐘提醒」時填入。',
                },
            },
        },
    },
    {
        name: 'set_cooking_guard_reminder',
        description: '僅在「單獨調整提醒間隔、未啟動新計時」時呼叫（例：「改成每 3 分鐘提醒」「關閉中途提醒」）。若本輪已呼叫 start_cooking_guard，絕對不要再呼叫此工具！',
        parameters: {
            type: Type.OBJECT,
            properties: {
                minutes: {
                    type: Type.NUMBER,
                    description: '每隔幾分鐘提醒一次（1～60；填 0 代表關閉間隔提醒）',
                },
            },
            required: ['minutes'],
        },
    },
    {
        name: 'get_cooking_guard_status',
        description: '查詢目前「小灶神」守護狀態與剩餘時間。當使用者問「還要煮多久」「小灶神還剩幾分鐘」「看火還剩幾分鐘」時呼叫。',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    {
        name: 'extend_cooking_guard',
        description: '延長目前正在進行的「小灶神」倒數分鐘數。當使用者說「再多燉 5 分鐘」「延長 10 分鐘」時呼叫。',
        parameters: {
            type: Type.OBJECT,
            properties: {
                addMinutes: {
                    type: Type.NUMBER,
                    description: '要延長的分鐘數（預設 5）',
                },
            },
        },
    },
    {
        name: 'stop_cooking_guard',
        description: '解除「小灶神」守護。當警報正在響時，必須先向使用者二次確認已關火才能將 confirmedEmergency 設為 true。',
        parameters: {
            type: Type.OBJECT,
            properties: {
                confirmedEmergency: {
                    type: Type.BOOLEAN,
                    description: '若警報響起中，是否已取得使用者明確二次確認關火',
                },
            },
        },
    },
];

const parseSpokenMinuteNumber = (raw: string): number | null => {
    const s = raw.trim();
    if (/^\d+$/.test(s)) return Number(s);
    const map: Record<string, number> = {
        '一': 1, '二': 2, '兩': 2, '三': 3, '四': 4, '五': 5,
        '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
    };
    if (s in map) return map[s];
    if (s.startsWith('十') && s.length === 2 && s[1] in map) return 10 + map[s[1]];
    if (s.endsWith('十') && s.length === 2 && s[0] in map) return map[s[0]] * 10;
    if (s.length === 3 && s[1] === '十' && s[0] in map && s[2] in map) return map[s[0]] * 10 + map[s[2]];
    return null;
};

const extractIntervalReminderFromText = (text: string): number | null => {
    const normalized = text.replace(/[\s，,。！？!?、]+/g, '');
    if (/(?:關閉|取消|不要|不用|停掉)(?:中途|間隔|溫馨|每.{0,3}分(?:鐘)?)提醒/.test(normalized)) {
        return 0;
    }
    const m = normalized.match(/(?:每(?:隔)?|隔|每隔|改成每|設成每|調整為每)([\d一二兩三四五六七八九十]{1,3})分(?:鐘)?(?:(?:溫馨|中途|重複)?提醒|叫我|響一次|一次)/);
    if (m) return parseSpokenMinuteNumber(m[1]);
    const shortM = normalized.match(/每(?:隔)?([\d一二兩三四五六七八九十]{1,3})分(?:鐘)?/);
    if (shortM && /提醒|叫我|通知/.test(normalized)) {
        return parseSpokenMinuteNumber(shortM[1]);
    }
    return null;
};

/**
 * Safely merges a Gemini Live streaming transcription chunk, defending against
 * cumulative snapshots or repeated full-utterance replays (especially after toolCall).
 */
const mergeLiveTranscriptChunk = (accumulated: string, incoming: string): string => {
    if (!incoming) return accumulated;
    if (!accumulated) return incoming;
    const accTrim = accumulated.trim();
    const incTrim = incoming.trim();
    if (!incTrim) return accumulated;
    // Exact full replay of what we already accumulated
    if (accTrim.length >= 6 && incTrim === accTrim) return accumulated;
    // Cumulative snapshot that starts with the entire accumulated text
    if (accTrim.length >= 6 && incTrim.startsWith(accTrim)) return incoming;
    // Trailing duplicate sentence/clause replayed verbatim
    if (incTrim.length >= 10 && accTrim.endsWith(incTrim)) return accumulated;
    return accumulated + incoming;
};

/**
 * Computes character-bigram Jaccard similarity between two normalized strings (0..1).
 */
const bigramSimilarity = (a: string, b: string): number => {
    const na = a.replace(/[\s，,。！？!?、：:；;「」『』（）()~～]/g, '').toLowerCase();
    const nb = b.replace(/[\s，,。！？!?、：:；;「」『』（）()~～]/g, '').toLowerCase();
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    if (na.length < 4 || nb.length < 4) return 0;
    const setA = new Set<string>();
    const setB = new Set<string>();
    for (let i = 0; i < na.length - 1; i++) setA.add(na.slice(i, i + 2));
    for (let i = 0; i < nb.length - 1; i++) setB.add(nb.slice(i, i + 2));
    let inter = 0;
    setA.forEach((bg) => { if (setB.has(bg)) inter += 1; });
    const union = setA.size + setB.size - inter;
    return union > 0 ? inter / union : 0;
};

/**
 * Collapses accidental exact OR near-duplicate `A + A'` model replies
 * (e.g. post-toolCall replays differing only in "兩分鐘" vs "2 分鐘") into a single `A`.
 */
const collapseExactDuplicatedReply = (text: string): string => {
    const t = text.trim();
    if (t.length < 16) return t;
    // 1. Exact midpoint split +/- 1 char
    const mid = Math.floor(t.length / 2);
    for (let offset = -1; offset <= 1; offset++) {
        const idx = mid + offset;
        if (idx <= 8 || idx >= t.length - 8) continue;
        const left = t.slice(0, idx).trim();
        const right = t.slice(idx).trim();
        if (left.length >= 8 && left === right) {
            return left;
        }
    }
    // 2. Repeated opening anchor (handles paraphrase like "每隔兩分鐘" vs "每 2 分鐘")
    const anchor = t.slice(0, Math.min(10, Math.floor(t.length / 3))).trim();
    if (anchor.length >= 6) {
        const secondIdx = t.indexOf(anchor, Math.max(8, Math.floor(t.length * 0.35)));
        if (secondIdx > 8) {
            const left = t.slice(0, secondIdx).trim();
            const right = t.slice(secondIdx).trim();
            if (left.length >= 10 && right.length >= 10 && bigramSimilarity(left, right) >= 0.65) {
                return left;
            }
        }
    }
    return t;
};

const SAVE_MEMORY_TOOL = {
    name: 'save_memory',
    description: '當使用者明確說「幫我記住…」「請記住…」「記下來…」時，立即將該筆長期事實寫入小家人的記憶庫面板。呼叫後只需簡短親切確認一次，切勿重複講兩遍。',
    parameters: {
        type: Type.OBJECT,
        properties: {
            content: {
                type: Type.STRING,
                description: '簡短明確的繁體中文長期記憶內容（例：媽媽不吃香菜，每週三早上九點要回診）',
            },
            category: {
                type: Type.STRING,
                description: '分類：profile（基本資料）、preference（喜好禁忌）、family（家人關係）、work（工作事務）、reminder（固定提醒）、fact（其他筆記）',
            },
        },
        required: ['content'],
    },
};

const VALID_MEMORY_CATEGORIES = new Set<MemoryCategory>(MEMORY_CATEGORIES.map((c) => c.id));

const inferMemoryCategory = (text: string): MemoryCategory => {
    if (/(?:不吃|喜歡|討厭|過敏|忌口|偏愛|不喝|愛吃|愛喝)/.test(text)) return 'preference';
    if (/(?:回診|吃藥|提醒|每週|每周|每天|星期|禮拜|早上|晚上|中午|預約|\d+點)/.test(text)) return 'reminder';
    if (/(?:媽媽|爸爸|阿公|阿嬤|老公|老婆|太太|先生|兒子|女兒|孫子|孫女|姊|姐|妹|兄|弟|家人)/.test(text)) return 'family';
    if (/(?:上班|公司|部門|主管|會議|開會|客戶|工作|加班)/.test(text)) return 'work';
    if (/(?:我叫|稱呼|名字|生日|歲|血型|住在)/.test(text)) return 'profile';
    return 'fact';
};

const parseExplicitRememberCommand = (rawText: string): { content: string; category: MemoryCategory } | null => {
    const clean = rawText.trim();
    if (!clean || clean.length < 4) return null;
    if (/(?:不要|別|不用|無須|取消)(?:幫我)?(?:記住|記下來)/.test(clean)) return null;
    if (/(?:你記得|記得嗎|有記住|有沒有記|幫我記住什麼|嗎[？?]?$|呢[？?]?$)/.test(clean)) return null;
    const match = clean.match(/^(?:小家人[，,\s]*)?(?:請|幫我|幫忙|麻煩)?(?:記住|記下來)(?:一下|喔|哦|囉|吧)?[：:\s，,]+(.{2,180})$/);
    if (!match) return null;
    const content = match[1].replace(/[。！!]+$/, '').trim();
    if (content.length < 2) return null;
    return { content, category: inferMemoryCategory(content) };
};

/**
 * Enables Google Search grounding in text chat only when the user asks for live,
 * local, factual, or current-events information so everyday chats respond much faster.
 */
const shouldUseGoogleSearch = (rawText: string): boolean => {
    const text = rawText.trim();
    if (!text) return false;
    return /(?:天氣|氣溫|幾度|下雨|降雨|颱風|地震|新聞|頭條|時事|股價|股票|大盤|匯率|美金|日幣|黃金|樂透|威力彩|發票|比賽|戰績|賽程|上映|電影|營業|幾點開|幾點關|公休|地址|電話|訂位|菜單|評分|評價|附近|推薦|美食|餐廳|小吃|咖啡|夜市|景點|住宿|飯店|交通|路況|國道|塞車|捷運|公車|火車|停車|加油站|藥局|診所|醫院|怎麼去|怎麼走|哪裡有|哪裡買|多少錢|價格|票價|優惠|特價|最新|現在|最近|今天|明天|後天|這週|本週|下週|查一下|幫我查|幫忙查|搜尋|幫我找|幫忙找|蒐集|收集|彙整|整理|比較|差異|優缺點|分析|報告|懶人包|攻略|行程|詳細|完整|表格|官網|連結|網址|202[4-9]|https?:\/\/)/i.test(text);
};

const OPEN_GOOGLE_MAPS_TOOL = {
    name: 'open_google_maps',
    description: '當使用者明確說「導航去…」「帶我去…」「打開…的地圖」「看…的實景照片」時，在聊天畫面顯示一鍵開啟 Google 地圖／導航／實景照的醒目卡片。',
    parameters: {
        type: Type.OBJECT,
        properties: {
            query: {
                type: Type.STRING,
                description: '目的地店名、地標或完整台灣地址（例：板橋車站、新北市板橋區文化路一段188號）',
            },
            action: {
                type: Type.STRING,
                description: 'directions（直接導航）或 search（查看地圖與實景照）',
            },
        },
        required: ['query'],
    },
};

const isMobileAudioEnv = (): boolean => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod|Android|Mobile/i.test(ua) || (window.matchMedia?.('(pointer: coarse)')?.matches ?? false);
};

const ChatView: React.FC<{ onOpenCookingGuard?: () => void }> = ({ onOpenCookingGuard }) => {
    const { settings, updateSettings, profiles, openSettingsDrawer, openOnboarding, openGuide, syncRevision, bumpSyncRevision } = useApp();
    const cookingGuard = useCookingGuard();
    const cookingGuardRef = useRef(cookingGuard);
    cookingGuardRef.current = cookingGuard;
    const { requestWakeLock, releaseWakeLock } = useWakeLock();
    const [messages, setMessages] = useState<ChatMessage[]>(() => loadFamilyChatHistory());
    const [input, setInput] = useState('');
    const chatContainerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // Long-Term Memory State
    const [memoryStore, setMemoryStore] = useState<FamilyMemoryStore>(() => loadFamilyMemory());
    const [showMemoryPanel, setShowMemoryPanel] = useState(false);
    const [newMemoryCategory, setNewMemoryCategory] = useState<MemoryCategory>('fact');
    const [newMemoryContent, setNewMemoryContent] = useState('');
    const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
    const [editingMemoryText, setEditingMemoryText] = useState('');
    const [isExtractingMemory, setIsExtractingMemory] = useState(false);
    const [memoryNotice, setMemoryNotice] = useState<string | null>(null);
    const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});
    const importFileRef = useRef<HTMLInputElement>(null);
    const memoryStoreRef = useRef<FamilyMemoryStore>(memoryStore);
    const extractingMemoryRef = useRef(false);
    memoryStoreRef.current = memoryStore;

    // Voice & Persona conversation state (persisted)
    const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
    useMicLease(
        'chat-live',
        connectionState === ConnectionState.CONNECTING ||
        connectionState === ConnectionState.CONNECTED ||
        connectionState === ConnectionState.RECONNECTING
    );
    const [voiceConfig, setVoiceConfig] = useState<XiaoJiaRenVoiceConfig>(() => loadXiaoJiaRenVoiceConfig());
    const selectedVoice = voiceConfig.voiceName;
    const [showVoicePanel, setShowVoicePanel] = useState(false);

    useEffect(() => {
        saveXiaoJiaRenVoiceConfig(voiceConfig);
    }, [voiceConfig]);

    // Lightweight audio ducking: gently lower AI speech volume while 小灶神 plays a reminder/alarm
    useEffect(() => {
        return subscribeAlertAudioActive((ducked) => {
            const gainNode = playbackGainRef.current;
            const ctx = playbackContextRef.current || audioContextRef.current;
            if (!gainNode || !ctx || (ctx.state as AudioContextState) === 'closed') return;
            try {
                const target = ducked ? 0.18 : 0.94;
                const timeConstant = ducked ? 0.08 : 0.22;
                gainNode.gain.setTargetAtTime(target, ctx.currentTime, timeConstant);
            } catch {
                // Non-critical: never interfere with chat or stove alerts
            }
        });
    }, []);

    const connectLiveRef = useRef<() => Promise<void>>(async () => {});
    const disconnectLiveRef = useRef<(skipExtract?: boolean) => void>(() => {});
    const lastPersonaInSessionRef = useRef<string>(voiceConfig.personaId);
    const liveReconnectTimerRef = useRef<number | null>(null);

    const updateVoiceConfig = (patch: Partial<XiaoJiaRenVoiceConfig>) => {
        const prev = voiceConfigRef.current;
        const next = { ...prev, ...patch };
        voiceConfigRef.current = next;
        saveXiaoJiaRenVoiceConfig(next);
        setVoiceConfig(next);

        const personaChanged =
            (patch.personaId !== undefined && patch.personaId !== prev.personaId) ||
            (patch.customStyleNote !== undefined && patch.customStyleNote !== prev.customStyleNote) ||
            (patch.understandTaigiMix !== undefined && patch.understandTaigiMix !== prev.understandTaigiMix);
        const voiceChanged = patch.voiceName !== undefined && patch.voiceName !== prev.voiceName;
        const isLiveNow = activeRef.current || Boolean(sessionRef.current);

        if ((personaChanged || voiceChanged) && isLiveNow) {
            const persona = XIAOJIAREN_PERSONAS.find((p) => p.id === next.personaId) || XIAOJIAREN_PERSONAS[0];
            if (liveReconnectTimerRef.current !== null) {
                window.clearTimeout(liveReconnectTimerRef.current);
            }
            setMemoryNotice(
                voiceChanged
                    ? `🎙️ 正在重新連線套用「${persona.label}」＋聲線「${next.voiceName}」...`
                    : `🎭 正在重新連線套用角色「${persona.icon} ${persona.label}」...`
            );
            disconnectLiveRef.current(true);
            liveReconnectTimerRef.current = window.setTimeout(() => {
                liveReconnectTimerRef.current = null;
                void connectLiveRef.current();
            }, 320);
        } else if (patch.personaId !== undefined && patch.personaId !== prev.personaId) {
            const persona = XIAOJIAREN_PERSONAS.find((p) => p.id === next.personaId) || XIAOJIAREN_PERSONAS[0];
            setMemoryNotice(`🎭 已切換角色為「${persona.icon} ${persona.label}」`);
        } else if (voiceChanged) {
            setMemoryNotice(`🎙️ 已切換聲線為「${next.voiceName}」`);
        }
    };

    // Location & Google Maps / Photos state
    const [userLocation, setUserLocation] = useState<UserLocation | null>(() => loadUserLocation());
    const [showLocationPanel, setShowLocationPanel] = useState(false);
    const [manualLocationInput, setManualLocationInput] = useState('');
    const [isLocating, setIsLocating] = useState(false);
    const [locationError, setLocationError] = useState<string | null>(null);
    const [mapsPrefs, setMapsPrefs] = useState<MapsAndPhotosPrefs>(() => loadMapsPrefs());
    const mapsPrefsRef = useRef<MapsAndPhotosPrefs>(mapsPrefs);
    useEffect(() => {
        mapsPrefsRef.current = mapsPrefs;
        saveMapsPrefs(mapsPrefs);
    }, [mapsPrefs]);
    const [wikiPhotosByMsg, setWikiPhotosByMsg] = useState<Record<string, { loading?: boolean; error?: string; items?: WikimediaPhotoResult[]; query?: string }>>({});

    // Ephemeral photo / short video analysis state (NEVER persisted to localStorage / IndexedDB)
    const [pendingMedia, setPendingMedia] = useState<PendingMediaAttachment[]>([]);
    const [mediaNotice, setMediaNotice] = useState<string | null>(null);
    const [isAnalyzingMedia, setIsAnalyzingMedia] = useState(false);
    const mediaInputRef = useRef<HTMLInputElement>(null);
    const pendingMediaRef = useRef<PendingMediaAttachment[]>([]);
    useEffect(() => {
        pendingMediaRef.current = pendingMedia;
    }, [pendingMedia]);
    useEffect(() => {
        return () => {
            revokeMediaPreviews(pendingMediaRef.current);
        };
    }, []);

    // Live session refs
    const activeRef = useRef(false);
    const sessionRef = useRef<any>(null);
    const setupCompletedRef = useRef(false);
    const userStoppedRef = useRef(false);
    const connectionGenRef = useRef(0);
    const audioContextRef = useRef<AudioContext | null>(null);
    const playbackContextRef = useRef<AudioContext | null>(null);
    const playbackGainRef = useRef<GainNode | null>(null);
    const trailingPcmByteRef = useRef<Uint8Array | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const silentSinkRef = useRef<GainNode | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const [micAnalyser, setMicAnalyser] = useState<AnalyserNode | null>(null);
    const micPassingRef = useRef(false);
    const voiceHangoverUntilRef = useRef(0);
    const nextStartTimeRef = useRef(0);
    const audioSourcesRef = useRef(new Set<AudioBufferSourceNode>());

    const voiceConfigRef = useRef<XiaoJiaRenVoiceConfig>(voiceConfig);
    voiceConfigRef.current = voiceConfig;

    const noiseThresholdRef = useRef<number>(settings.noiseThreshold ?? 0.002);
    noiseThresholdRef.current = settings.noiseThreshold ?? 0.002;

    // Model speaking state — used to shield against speaker bleed & accidental interruption
    const modelSpeakingRef = useRef(false);
    const isMobileSessionRef = useRef(false);
    const lastPlaybackExpectedEndWallMsRef = useRef(0);
    const micCooldownUntilRef = useRef(0);
    const bargeInFramesRef = useRef(0);
    const mutedTurnRef = useRef(false);
    const pendingDecodesRef = useRef(0);
    const activeTurnDetectModeRef = useRef<'auto' | 'manual'>('auto');
    const manualActivityActiveRef = useRef(false);
    const turnCompletedForCurrentReplyRef = useRef(true);
    const manualWaitTimerRef = useRef<number | null>(null);
    const lastResumeAttemptMsRef = useRef(0);
    const silenceBufRef = useRef<Float32Array | null>(null);
    const rearmManualTurnRef = useRef<() => void>(() => {});
    const cookingToolCalledInTurnRef = useRef(false);
    const savedMemoryInTurnRef = useRef(false);
    const lastCookingStartCallAtRef = useRef(0);
    const pendingAlarmVoiceConfirmAtRef = useRef(0);
    const [isAiSpeaking, setIsAiSpeaking] = useState(false);
    const [isWaitingManualReply, setIsWaitingManualReply] = useState(false);
    const [hasPendingUserSpeech, setHasPendingUserSpeech] = useState(false);
    const [liveStatusHint, setLiveStatusHint] = useState<string | null>(null);
    const [exportMenuTarget, setExportMenuTarget] = useState<string | null>(null);
    const [isSynthesizingExport, setIsSynthesizingExport] = useState(false);
    const synthesizingExportRef = useRef(false);

    // Transcription accumulation (raw kept separate so OpenCC only runs full-phrase once on turn end)
    const rawInputRef = useRef('');
    const rawOutputRef = useRef('');
    const currentInputRef = useRef('');
    const currentOutputRef = useRef('');
    const liveMsgCountAtConnectRef = useRef(0);
    const messagesRef = useRef<ChatMessage[]>(messages);
    const assistantName = settings.appName?.trim() || '小家人';
    const assistantNameRef = useRef(assistantName);
    assistantNameRef.current = assistantName;
    const [nicknameDraft, setNicknameDraft] = useState(settings.appName || '小家人');
    const isComposingNicknameRef = useRef(false);

    useEffect(() => {
        if (!isComposingNicknameRef.current) {
            setNicknameDraft(settings.appName || '小家人');
        }
    }, [settings.appName]);

    const commitAssistantNickname = useCallback(() => {
        const nextName = nicknameDraft.trim() || '小家人';
        const prevName = assistantNameRef.current;
        setNicknameDraft(nextName);
        if (nextName === prevName) return;
        assistantNameRef.current = nextName;
        updateSettings({ appName: nextName });
        if (activeRef.current || Boolean(sessionRef.current)) {
            if (liveReconnectTimerRef.current !== null) {
                window.clearTimeout(liveReconnectTimerRef.current);
            }
            setMemoryNotice(`🏷️ 已將暱稱改為「${nextName}」，正在重新連線套用...`);
            disconnectLiveRef.current(true);
            liveReconnectTimerRef.current = window.setTimeout(() => {
                liveReconnectTimerRef.current = null;
                void connectLiveRef.current();
            }, 320);
        } else {
            setMemoryNotice(`🏷️ 已將暱稱改為「${nextName}」！`);
        }
    }, [nicknameDraft, updateSettings]);

    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    // Quick suggestion state
    const [showSuggestions, setShowSuggestions] = useState(() => loadFamilyChatHistory().length === 0);

    useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
    }, [messages]);

    // Persist chat history whenever finalized messages change
    useEffect(() => {
        const finalized = messages.filter((m) => !m.isPartial);
        saveFamilyChatHistory(finalized);
    }, [messages]);

    // Persist long-term memory whenever store updates
    useEffect(() => {
        saveFamilyMemory(memoryStore);
    }, [memoryStore]);

    // Reload nickname / voice / location / chat history immediately after Onboarding Wizard or backup import saves
    useEffect(() => {
        if (syncRevision === 0) return;
        setMemoryStore(loadFamilyMemory());
        setVoiceConfig(loadXiaoJiaRenVoiceConfig());
        setUserLocation(loadUserLocation());
        setMessages(loadFamilyChatHistory());
    }, [syncRevision]);

    // Close inline export menu on Escape or outside pointer click
    useEffect(() => {
        if (!exportMenuTarget) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setExportMenuTarget(null);
        };
        const onPointer = (e: PointerEvent) => {
            const target = e.target as HTMLElement | null;
            if (!target?.closest('[data-export-menu]')) {
                setExportMenuTarget(null);
            }
        };
        window.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onPointer);
        return () => {
            window.removeEventListener('keydown', onKey);
            document.removeEventListener('pointerdown', onPointer);
        };
    }, [exportMenuTarget]);

    const runExportPayload = useCallback((payload: ExportDocumentPayload, format: 'doc' | 'pdf' | 'md') => {
        setExportMenuTarget(null);
        if (format === 'doc') {
            const fileName = exportAsWordDoc(payload);
            setMemoryNotice(`📘 已匯出 Word 檔「${fileName}」（可用 Word／Google Docs 開啟）`);
        } else if (format === 'md') {
            const fileName = exportAsMarkdown(payload);
            setMemoryNotice(`📝 已匯出 Markdown 檔「${fileName}」`);
        } else {
            const res = exportAsPrintablePdf(payload);
            setMemoryNotice(
                res.mode === 'print'
                    ? '📕 已開啟 A4 列印預覽，選擇「另存為 PDF」即可儲存！'
                    : `📕 瀏覽器擋下彈出視窗，已改為下載「${res.fileName}」，開啟後按列印即可存 PDF。`
            );
        }
    }, []);

    const handleExportSingleMessage = useCallback(async (msg: ChatMessage, format: 'doc' | 'pdf' | 'md') => {
        setExportMenuTarget(null);
        if (!settings.apiKeys.gemini?.trim()) {
            setMemoryNotice('⚠️ 請先於右上角「⚙️ 系統」填入 Gemini API Key，才能由 AI 彙整歸納後匯出。');
            return;
        }
        if (synthesizingExportRef.current) return;
        synthesizingExportRef.current = true;
        setIsSynthesizingExport(true);
        setMemoryNotice('✨ AI 正在去除寒暄並彙整歸納為正式文件，請稍候...');
        try {
            const payload = await synthesizeReportWithAi({
                messages: [{ role: 'ai', text: msg.text, timestamp: msg.timestamp, sources: msg.sources }],
                rawGeminiKeys: settings.apiKeys.gemini,
                preferredModel: settings.geminiAnalysisModel,
                assistantName,
                appVersion: APP_VERSION,
                scope: 'single',
            });
            runExportPayload(payload, format);
        } catch (err: any) {
            setMemoryNotice(`⚠️ ${err?.message || 'AI 彙整失敗，請稍後再試'}`);
        } finally {
            synthesizingExportRef.current = false;
            setIsSynthesizingExport(false);
        }
    }, [assistantName, runExportPayload, settings.apiKeys.gemini, settings.geminiAnalysisModel]);

    const handleExportConversation = useCallback(async (format: 'doc' | 'pdf' | 'md') => {
        setExportMenuTarget(null);
        const finalized = messages.filter((m) => !m.isPartial && m.text.trim().length > 0);
        if (finalized.length === 0) {
            setMemoryNotice('💬 目前還沒有可彙整匯出的對話內容喔。');
            return;
        }
        if (!settings.apiKeys.gemini?.trim()) {
            setMemoryNotice('⚠️ 請先於右上角「⚙️ 系統」填入 Gemini API Key，才能由 AI 彙整歸納後匯出。');
            return;
        }
        if (synthesizingExportRef.current) return;
        synthesizingExportRef.current = true;
        setIsSynthesizingExport(true);
        setMemoryNotice('✨ AI 正在跨輪彙整歸納整段對話、去除閒聊並整理表格，請稍候...');
        try {
            const payload = await synthesizeReportWithAi({
                messages: finalized.map((m) => ({
                    role: m.role,
                    text: m.text,
                    timestamp: m.timestamp,
                    sources: m.sources,
                })),
                rawGeminiKeys: settings.apiKeys.gemini,
                preferredModel: settings.geminiAnalysisModel,
                assistantName,
                appVersion: APP_VERSION,
                scope: 'conversation',
            });
            runExportPayload(payload, format);
        } catch (err: any) {
            setMemoryNotice(`⚠️ ${err?.message || 'AI 彙整失敗，請稍後再試'}`);
        } finally {
            synthesizingExportRef.current = false;
            setIsSynthesizingExport(false);
        }
    }, [assistantName, messages, runExportPayload, settings.apiKeys.gemini, settings.geminiAnalysisModel]);

    // Auto-clear memory notification toast (keep visible while AI is synthesizing an export report)
    useEffect(() => {
        if (!memoryNotice || isSynthesizingExport) return;
        const t = window.setTimeout(() => setMemoryNotice(null), 5000);
        return () => window.clearTimeout(t);
    }, [memoryNotice, isSynthesizingExport]);

    // Resume suspended mobile AudioContext(s) when returning from lock/app switch
    useEffect(() => {
        const resumeActiveAudio = () => {
            if (document.visibilityState !== 'visible' || userStoppedRef.current || !activeRef.current) return;
            const recCtx = audioContextRef.current;
            const playCtx = playbackContextRef.current;
            if (recCtx && recCtx.state === 'suspended') {
                recCtx.resume().catch(() => {});
            }
            if (playCtx && playCtx !== recCtx && playCtx.state === 'suspended') {
                playCtx.resume().catch(() => {});
            }
            if (
                modelSpeakingRef.current &&
                lastPlaybackExpectedEndWallMsRef.current > 0 &&
                Date.now() > lastPlaybackExpectedEndWallMsRef.current + 1500
            ) {
                audioSourcesRef.current.forEach((s) => { try { s.stop(); } catch {} });
                audioSourcesRef.current.clear();
                nextStartTimeRef.current = 0;
                lastPlaybackExpectedEndWallMsRef.current = 0;
                modelSpeakingRef.current = false;
                setIsAiSpeaking(false);
            }
        };
        document.addEventListener('visibilitychange', resumeActiveAudio);
        window.addEventListener('focus', resumeActiveAudio);
        window.addEventListener('pageshow', resumeActiveAudio);
        return () => {
            document.removeEventListener('visibilitychange', resumeActiveAudio);
            window.removeEventListener('focus', resumeActiveAudio);
            window.removeEventListener('pageshow', resumeActiveAudio);
        };
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (liveReconnectTimerRef.current !== null) {
                window.clearTimeout(liveReconnectTimerRef.current);
                liveReconnectTimerRef.current = null;
            }
            disconnectLive(true);
        };
    }, []);

    const syncMemoryToLiveSession = useCallback(async (updatedStore: FamilyMemoryStore) => {
        if (!activeRef.current || !sessionRef.current) return;
        try {
            const memBlock = buildMemoryPromptSection(updatedStore, profiles, 'voice');
            const noticeText = memBlock
                ? `[系統記憶更新] 使用者更新了小家人的長期記憶資料，請立即牢記並於後續對話中套用（若與舊記憶衝突或有刪除，請一律以這份最新內容為準）：\n${memBlock}`
                : `[系統記憶更新] 使用者已清除所有長期記憶與背景備忘，後續對話請不再引用先前的舊記憶。`;
            await sessionRef.current.sendClientContent({
                turns: [{
                    role: 'user',
                    parts: [{ text: noticeText }]
                }],
                turnComplete: false,
            });
        } catch (e) {
            console.warn('[ChatLive] Failed to sync memory to live session:', e);
        }
    }, [profiles]);

    const runMemoryExtraction = useCallback(async (targetMessages: ChatMessage[], manual = false) => {
        const finalized = targetMessages.filter((m) => !m.isPartial && m.text.trim().length > 0);
        if (finalized.length < 2) {
            if (manual) setMemoryNotice('💬 對話內容較少，累積 2 則以上對話即可整理重點記憶。');
            return;
        }
        if (!settings.apiKeys.gemini) {
            if (manual) setMemoryNotice('⚠️ 請先於設定填入 Gemini API Key 才能自動整理記憶。');
            return;
        }
        if (extractingMemoryRef.current || isExtractingMemory) return;

        extractingMemoryRef.current = true;
        setIsExtractingMemory(true);
        try {
            const snapshotForPrompt = memoryStoreRef.current;
            const extracted = await extractMemoriesFromConversation(
                finalized,
                snapshotForPrompt,
                settings.apiKeys.gemini,
                settings.geminiAnalysisModel
            );

            // Merge into the LATEST memoryStoreRef.current so edits made during the async call are never lost
            let addedCount = 0;
            let nextStore = memoryStoreRef.current;
            for (const fact of extracted.facts) {
                const res = addOrMergeMemoryItem(nextStore, fact.content, fact.category, 'auto');
                nextStore = res.store;
                if (res.added) addedCount++;
            }
            if (extracted.episodeSummary) {
                nextStore = addEpisodeSummary(nextStore, extracted.episodeSummary);
            }

            if (addedCount > 0 || extracted.episodeSummary) {
                memoryStoreRef.current = nextStore;
                setMemoryStore(nextStore);
                await syncMemoryToLiveSession(nextStore);
                if (addedCount > 0) {
                    setMemoryNotice(`🧠 已整理對話摘要，並新增 ${addedCount} 條長期記憶！`);
                } else {
                    setMemoryNotice('📝 已儲存本次對話前情提要摘要');
                }
            } else if (manual) {
                setMemoryNotice('✅ 已檢查對話，目前沒有新的長期事實需要記錄。');
            }
        } catch (err: any) {
            console.warn('[FamilyMemory] Auto extraction skipped/failed:', err);
            if (manual) {
                setMemoryNotice(`⚠️ 整理記憶失敗：${err?.message || '請稍後再試'}`);
            }
        } finally {
            extractingMemoryRef.current = false;
            setIsExtractingMemory(false);
        }
    }, [isExtractingMemory, settings.apiKeys.gemini, settings.geminiAnalysisModel, syncMemoryToLiveSession]);

    const handlePinMessageMemory = useCallback(async (msg: ChatMessage) => {
        const cleaned = msg.text.replace(/^\[已.*?\]\s*/, '').trim();
        if (!cleaned) return;
        const snippet = cleaned.length > 180 ? `${cleaned.slice(0, 180)}...` : cleaned;
        const res = addOrMergeMemoryItem(memoryStoreRef.current, snippet, 'fact', 'pin');
        memoryStoreRef.current = res.store;
        setMemoryStore(res.store);
        setPinnedIds((prev) => ({ ...prev, [msg.id]: true }));
        await syncMemoryToLiveSession(res.store);
        setMemoryNotice(res.added ? '📌 已加入小家人的長期記憶！' : '📌 此內容已在記憶庫中（已更新時間）');
    }, [syncMemoryToLiveSession]);

    const handleAddManualMemory = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newMemoryContent.trim()) return;
        const res = addOrMergeMemoryItem(memoryStoreRef.current, newMemoryContent, newMemoryCategory, 'manual');
        memoryStoreRef.current = res.store;
        setMemoryStore(res.store);
        setNewMemoryContent('');
        await syncMemoryToLiveSession(res.store);
        setMemoryNotice(res.added ? '✅ 已新增長期記憶' : '✅ 已更新相同記憶');
    }, [newMemoryCategory, newMemoryContent, syncMemoryToLiveSession]);

    const handleDeleteMemoryItem = useCallback((id: string) => {
        const nextStore: FamilyMemoryStore = {
            ...memoryStoreRef.current,
            memories: memoryStoreRef.current.memories.filter((m) => m.id !== id),
        };
        memoryStoreRef.current = nextStore;
        setMemoryStore(nextStore);
        void syncMemoryToLiveSession(nextStore);
    }, [syncMemoryToLiveSession]);

    const saveMemoryImmediately = useCallback((rawContent: string, rawCategory?: string): { added: boolean; category: MemoryCategory; content: string } | null => {
        const content = rawContent.trim();
        if (content.length < 2) return null;
        const category: MemoryCategory =
            rawCategory && VALID_MEMORY_CATEGORIES.has(rawCategory as MemoryCategory)
                ? (rawCategory as MemoryCategory)
                : inferMemoryCategory(content);
        const res = addOrMergeMemoryItem(memoryStoreRef.current, content, category, 'manual');
        memoryStoreRef.current = res.store;
        setMemoryStore(res.store);
        void syncMemoryToLiveSession(res.store);
        setMemoryNotice(
            res.added
                ? `🧠 已立刻記住（${getCategoryLabel(category)}）：${content}`
                : `🧠 記憶庫中已有相同內容（已更新時間）：${content}`
        );
        return { added: res.added, category, content };
    }, [syncMemoryToLiveSession]);
    const saveMemoryImmediatelyRef = useRef(saveMemoryImmediately);
    saveMemoryImmediatelyRef.current = saveMemoryImmediately;

    const handleSaveEditMemory = useCallback(async (id: string) => {
        const trimmed = editingMemoryText.trim();
        if (!trimmed) return;
        const nextStore: FamilyMemoryStore = {
            ...memoryStore,
            memories: memoryStore.memories.map((m) =>
                m.id === id ? { ...m, content: trimmed, updatedAt: Date.now() } : m
            ),
        };
        setMemoryStore(nextStore);
        setEditingMemoryId(null);
        setEditingMemoryText('');
        await syncMemoryToLiveSession(nextStore);
    }, [editingMemoryText, memoryStore, syncMemoryToLiveSession]);

    const handleToggleAttachedProfile = useCallback(async (profileId: string) => {
        const exists = memoryStore.attachedProfileIds.includes(profileId);
        const nextIds = exists
            ? memoryStore.attachedProfileIds.filter((id) => id !== profileId)
            : [...memoryStore.attachedProfileIds, profileId];
        const nextStore: FamilyMemoryStore = { ...memoryStore, attachedProfileIds: nextIds };
        setMemoryStore(nextStore);
        await syncMemoryToLiveSession(nextStore);
    }, [memoryStore, syncMemoryToLiveSession]);

    const handleExportMemory = useCallback(() => {
        const finalized = messages.filter((m) => !m.isPartial);
        const fileName = downloadPortableMemoryBackup({
            memory: memoryStore,
            assistantName: settings.appName,
            chatHistory: finalized,
            includeChatHistory: true,
        });
        setMemoryNotice(`📥 已匯出備份檔「${fileName}」（不含 API Key，可安心跨裝置轉移）`);
    }, [memoryStore, messages, settings.appName]);

    const handleImportMemoryFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            if (file.size > MAX_MEMORY_IMPORT_BYTES) {
                throw new Error('備份檔案超過 2MB 上限，請確認是否選錯檔案');
            }
            const text = await file.text();
            const res = importPortableMemoryBackup(text, memoryStore);
            setMemoryStore(res.store);
            if (res.restoredAssistantName) {
                updateSettings({ appName: res.restoredAssistantName });
            }
            if (res.restoredVoiceConfig) {
                setVoiceConfig(loadXiaoJiaRenVoiceConfig());
            }
            if (res.restoredLocation) {
                setUserLocation(loadUserLocation());
            }
            if (res.addedMessages > 0) {
                setMessages(loadFamilyChatHistory());
                setShowSuggestions(false);
            }
            bumpSyncRevision();
            await syncMemoryToLiveSession(res.store);
            const extras: string[] = [];
            if (res.addedMessages > 0) extras.push(`${res.addedMessages} 則對話`);
            if (res.restoredAssistantName) extras.push(`暱稱「${res.restoredAssistantName}」`);
            if (res.restoredVoiceConfig) extras.push('聲音與角色偏好');
            if (res.restoredLocation) extras.push('位置');
            const extraText = extras.length > 0 ? `，並同步 ${extras.join('、')}` : '';
            setMemoryNotice(`📤 匯入完成：新增 ${res.addedMemories} 條記憶、${res.addedEpisodes} 筆前情提要${extraText}（未覆蓋 API Key）`);
        } catch (err: any) {
            setMemoryNotice(`⚠️ 匯入失敗：${err?.message || '檔案格式錯誤'}`);
        } finally {
            e.target.value = '';
        }
    }, [memoryStore, syncMemoryToLiveSession, updateSettings, bumpSyncRevision]);

    const syncLocationToLiveSession = useCallback(async (loc: UserLocation | null) => {
        if (!activeRef.current || !sessionRef.current) return;
        try {
            const msg = loc
                ? `[系統位置更新] 使用者目前所在位置已更新為：${loc.label}${
                      loc.latitude !== undefined && loc.longitude !== undefined
                          ? `（座標 ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}）`
                          : ''
                  }。後續若詢問附近或天氣等在地問題，請改以此位置查詢。`
                : `[系統位置更新] 使用者已清除目前位置分享。`;
            await sessionRef.current.sendClientContent({
                turns: [{ role: 'user', parts: [{ text: msg }] }],
                turnComplete: false,
            });
        } catch (e) {
            console.warn('[ChatLive] Failed to sync location to live session:', e);
        }
    }, []);

    const handleDetectLocation = useCallback(async () => {
        setIsLocating(true);
        setLocationError(null);
        try {
            const loc = await detectCurrentLocation();
            setUserLocation(loc);
            setManualLocationInput('');
            await syncLocationToLiveSession(loc);
        } catch (err: any) {
            setLocationError(err?.message || '無法取得目前位置');
        } finally {
            setIsLocating(false);
        }
    }, [syncLocationToLiveSession]);

    const applyQuickOrManualLocation = useCallback(async (locationText: string) => {
        const trimmed = locationText.trim();
        if (!trimmed) return;
        setIsLocating(true);
        setLocationError(null);
        try {
            const loc = await applyManualLocation(trimmed);
            setUserLocation(loc);
            setManualLocationInput('');
            await syncLocationToLiveSession(loc);
        } finally {
            setIsLocating(false);
        }
    }, [syncLocationToLiveSession]);

    const handleSaveManualLocation = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();
        await applyQuickOrManualLocation(manualLocationInput);
    }, [manualLocationInput, applyQuickOrManualLocation]);

    const handleClearLocation = useCallback(async () => {
        saveUserLocation(null);
        setUserLocation(null);
        setManualLocationInput('');
        setLocationError(null);
        await syncLocationToLiveSession(null);
    }, [syncLocationToLiveSession]);

    // Auto-enrich a previously saved GPS location with street/neighborhood details once
    const locationEnrichedRef = useRef(false);
    useEffect(() => {
        if (locationEnrichedRef.current) return;
        if (userLocation?.source === 'gps' && userLocation.latitude !== undefined && userLocation.longitude !== undefined && !userLocation.streetLabel) {
            locationEnrichedRef.current = true;
            void enrichLocationWithStreet(userLocation).then((enriched) => {
                if (enriched.streetLabel && enriched.streetLabel !== userLocation.streetLabel) {
                    saveUserLocation(enriched);
                    setUserLocation(enriched);
                    void syncLocationToLiveSession(enriched);
                }
            });
        }
    }, [userLocation, syncLocationToLiveSession]);

    // --- Gemini Live Connection ---
    const connectLive = useCallback(async () => {
        const keys = parseApiKeys(settings.apiKeys.gemini);
        if (keys.length === 0) {
            setMessages(prev => [...prev, {
                id: Date.now().toString(),
                role: 'ai',
                text: '親愛的，要先到「系統設定」中填入 Gemini API Key 才能跟我語音聊天喔 💜',
                timestamp: Date.now()
            }]);
            openSettingsDrawer('settings');
            return;
        }

        try {
            userStoppedRef.current = false;
            setConnectionState(ConnectionState.CONNECTING);
            setShowSuggestions(false);

            const useSingleMobileCtx = isMobileAudioEnv();
            isMobileSessionRef.current = useSingleMobileCtx;
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;

            // Synchronously create & unlock AudioContext(s) inside user gesture stack BEFORE any await
            // (critical on iOS Safari / Android Chrome where awaits drop playback unlock).
            if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
                audioContextRef.current = new AudioCtx();
            }
            const ctx = audioContextRef.current;
            if (ctx.state === 'suspended') {
                void ctx.resume().catch(() => {});
            }

            let playCtx: AudioContext | null = null;
            if (useSingleMobileCtx) {
                // Mobile browsers use one hardware PlayAndRecord audio route; sharing a single
                // unlocked AudioContext avoids dual-context suspension and playback stalls.
                playCtx = ctx;
            } else {
                playCtx = playbackContextRef.current;
                if (!playCtx || playCtx.state === 'closed' || playCtx === ctx) {
                    try {
                        playCtx = new AudioCtx({ sampleRate: 24000, latencyHint: 'interactive' });
                    } catch {
                        try {
                            playCtx = new AudioCtx();
                        } catch {
                            playCtx = ctx;
                        }
                    }
                }
                if (playCtx.state === 'suspended') {
                    void playCtx.resume().catch(() => {});
                }
            }

            requestWakeLock();

            if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
            }
            ctx.onstatechange = () => {
                if (!userStoppedRef.current && ctx.state !== 'running' && ctx.state !== 'closed' && document.visibilityState === 'visible') {
                    ctx.resume().catch(() => {});
                }
            };

            if (playCtx && playCtx !== ctx) {
                if (playCtx.state === 'suspended') {
                    await playCtx.resume().catch(() => {});
                }
                playCtx.onstatechange = () => {
                    if (!userStoppedRef.current && playCtx && playCtx.state !== 'running' && playCtx.state !== 'closed' && document.visibilityState === 'visible') {
                        playCtx.resume().catch(() => {});
                    }
                };
            }
            playbackContextRef.current = playCtx;
            const gainTarget = playCtx || ctx;
            const gainNode = gainTarget.createGain();
            gainNode.gain.value = isAlertAudioActive() ? 0.18 : 0.94; // Duck if 小灶神 alert is already playing, else ~0.5dB headroom
            gainNode.connect(gainTarget.destination);
            playbackGainRef.current = gainNode;
            trailingPcmByteRef.current = null;
            lastPlaybackExpectedEndWallMsRef.current = 0;

            await acquireMicLeaseReady('chat-live');
            const stream = await requestMicrophoneStream(settings.selectedMicrophoneId);
            // Re-resume contexts right after getUserMedia switches mobile OS route to PlayAndRecord
            if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
            }
            if (playCtx && playCtx !== ctx && playCtx.state === 'suspended') {
                await playCtx.resume().catch(() => {});
            }
            if (userStoppedRef.current) {
                stream.getTracks().forEach(track => track.stop());
                cleanupAudio();
                releaseWakeLock();
                setConnectionState(ConnectionState.DISCONNECTED);
                return;
            }
            stream.getAudioTracks().forEach((track) => {
                track.onended = () => {
                    if (activeRef.current && !userStoppedRef.current) {
                        setMessages(prev => [...prev, {
                            id: Date.now().toString(),
                            role: 'ai',
                            text: '偵測到麥克風音訊連線遭系統中止（螢幕鎖定、來電或裝置切換），已安全結束本次語音對話。',
                            timestamp: Date.now()
                        }]);
                        disconnectLive();
                    }
                };
            });
            mediaStreamRef.current = stream;

            const candidates = getLiveModelCandidates(settings.geminiLiveModel);
            liveMsgCountAtConnectRef.current = messagesRef.current.filter((m) => !m.isPartial).length;
            const activeVoiceAtConnect = voiceConfigRef.current;
            const personaSwitched = lastPersonaInSessionRef.current !== activeVoiceAtConnect.personaId;
            lastPersonaInSessionRef.current = activeVoiceAtConnect.personaId;
            const recentSessionLines = personaSwitched
                ? []
                : messagesRef.current
                    .filter((m) => !m.isPartial && m.text.trim().length > 0)
                    .slice(-8)
                    .map((m) => `${m.role === 'user' ? '使用者' : assistantName}: ${m.text}`);

            let autoReconnectCount = 0;
            const MAX_AUTO_RECONNECTS = 2;

            const attemptConnect = async (
                kIdx: number,
                mIdx: number,
                useSearchTool = true,
                useRealtimeConfig = true,
                useFunctionTools = true
            ) => {
                if (userStoppedRef.current) return;
                const gen = ++connectionGenRef.current;
                const apiKey = keys[kIdx];
                const modelName = candidates[mIdx];
                setupCompletedRef.current = false;
                activeRef.current = false;
                setConnectionState(ConnectionState.CONNECTING);

                const activeVoiceCfg = voiceConfigRef.current;
                const antiInterruptMode = activeVoiceCfg.antiInterruptMode ?? 'finish_speaking';
                const ambientNoiseShield = activeVoiceCfg.ambientNoiseShield !== false;
                const requestedTurnMode = activeVoiceCfg.turnDetectMode === 'manual' ? 'manual' : 'auto';

                const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
                const currentAssistantName = assistantNameRef.current;
                const config: any = {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: activeVoiceCfg.voiceName } },
                    },
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                    systemInstruction: buildSystemPrompt(userLocation, 'voice', memoryStore, profiles, recentSessionLines, activeVoiceCfg, currentAssistantName, mapsPrefsRef.current.mode),
                };
                if (useRealtimeConfig) {
                    config.contextWindowCompression = { slidingWindow: {} };
                    config.realtimeInputConfig =
                        requestedTurnMode === 'manual'
                            ? {
                                automaticActivityDetection: { disabled: true },
                                activityHandling: ActivityHandling.NO_INTERRUPTION,
                            }
                            : {
                                automaticActivityDetection: {
                                    startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
                                    endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                                    prefixPaddingMs: ambientNoiseShield ? 240 : 120,
                                    silenceDurationMs: ambientNoiseShield ? 750 : 550,
                                },
                                activityHandling:
                                    antiInterruptMode === 'finish_speaking'
                                        ? ActivityHandling.NO_INTERRUPTION
                                        : ActivityHandling.START_OF_ACTIVITY_INTERRUPTS,
                            };
                }
                const toolsList: any[] = [];
                if (useSearchTool) toolsList.push({ googleSearch: {} });
                if (useFunctionTools) {
                    const fnDecls: any[] = [...COOKING_GUARD_TOOL_DECLARATIONS, SAVE_MEMORY_TOOL];
                    if (mapsPrefsRef.current.mode === 'with_voice_tool') {
                        fnDecls.push(OPEN_GOOGLE_MAPS_TOOL);
                    }
                    toolsList.push({ functionDeclarations: fnDecls });
                }
                if (toolsList.length > 0) {
                    config.tools = toolsList;
                }

                const sessionPromise = ai.live.connect({
                    model: modelName,
                    config: config,
                    callbacks: {
                        onopen: async () => {
                            if (connectionGenRef.current !== gen || userStoppedRef.current) return;
                            try {
                                const sess = await sessionPromise;
                                if (connectionGenRef.current === gen && !userStoppedRef.current) {
                                    sessionRef.current = sess;
                                }
                            } catch (e) {
                                console.error('[ChatLive] Failed to capture session:', e);
                            }
                        },
                        onmessage: async (message: LiveServerMessage) => {
                            if (connectionGenRef.current !== gen || userStoppedRef.current) return;
                            if (message.setupComplete && !setupCompletedRef.current) {
                                setupCompletedRef.current = true;
                                activeRef.current = true;
                                activeTurnDetectModeRef.current = useRealtimeConfig ? requestedTurnMode : 'auto';
                                turnCompletedForCurrentReplyRef.current = true;
                                manualActivityActiveRef.current = false;
                                setIsWaitingManualReply(false);
                                setHasPendingUserSpeech(false);
                                setConnectionState(ConnectionState.CONNECTED);
                                console.log(`[ChatLive] Connected: model=${modelName}, voice=${activeVoiceCfg.voiceName}, persona=${activeVoiceCfg.personaId}, mode=${useRealtimeConfig ? requestedTurnMode : 'auto'}, search=${useSearchTool}, tools=${useFunctionTools}, vad=${useRealtimeConfig}`);

                                if (activeTurnDetectModeRef.current === 'manual') {
                                    void sessionPromise
                                        .then((sess) => {
                                            if (connectionGenRef.current === gen && activeRef.current) {
                                                try {
                                                    sess.sendRealtimeInput({ activityStart: {} });
                                                    manualActivityActiveRef.current = true;
                                                } catch {
                                                    // Ignore transient close errors
                                                }
                                            }
                                            if (connectionGenRef.current === gen && activeRef.current && mediaStreamRef.current) {
                                                startAudioStreaming(sessionPromise, mediaStreamRef.current, gen);
                                            }
                                        })
                                        .catch(() => {});
                                } else if (mediaStreamRef.current) {
                                    startAudioStreaming(sessionPromise, mediaStreamRef.current, gen);
                                }
                            }
                            handleLiveMessage(message);
                        },
                        onclose: (e: CloseEvent) => {
                            if (connectionGenRef.current !== gen) return;
                            console.warn(`[ChatLive] Closed (${modelName}, search=${useSearchTool}, tools=${useFunctionTools}, vad=${useRealtimeConfig}). Code: ${e.code}, Reason: "${e.reason}"`);
                            activeRef.current = false;
                            try { sessionRef.current?.close?.(); } catch {}
                            sessionRef.current = null;

                            if (userStoppedRef.current) {
                                setConnectionState(ConnectionState.DISCONNECTED);
                                return;
                            }

                            const configRejected = isAudioConfigUnsupportedError(e.code, e.reason);
                            const isTransientDrop = e.code === 1006 || e.code === 1008 || e.code === 1011 || e.code === 1012 || e.code === 1013;

                            if (!setupCompletedRef.current || configRejected) {
                                if (useFunctionTools) {
                                    console.warn(`[ChatLive] Retrying ${modelName} without functionDeclarations (local command fallback stays active)...`);
                                    void attemptConnect(kIdx, mIdx, useSearchTool, useRealtimeConfig, false);
                                    return;
                                }
                                if (useRealtimeConfig) {
                                    console.warn(`[ChatLive] Retrying ${modelName} without realtimeInputConfig for compatibility...`);
                                    void attemptConnect(kIdx, mIdx, useSearchTool, false, false);
                                    return;
                                }
                                if (mIdx + 1 < candidates.length) {
                                    console.warn(`[ChatLive] Model rejected (${e.reason || e.code}), trying fallback model: ${candidates[mIdx + 1]}`);
                                    void attemptConnect(kIdx, mIdx + 1, useSearchTool, true, true);
                                    return;
                                }
                                if (useSearchTool) {
                                    console.warn(`[ChatLive] Retrying ${candidates[0]} without googleSearch tool for audio compatibility...`);
                                    void attemptConnect(kIdx, 0, false, true, false);
                                    return;
                                }
                                if (kIdx + 1 < keys.length) {
                                    console.warn(`[ChatLive] Trying next API key...`);
                                    void attemptConnect(kIdx + 1, 0, true, true, true);
                                    return;
                                }
                                const detail = e.reason ? `${e.reason} (Code ${e.code})` : `WebSocket 關閉 (Code ${e.code})`;
                                setConnectionState(ConnectionState.ERROR);
                                setMessages(prev => [...prev, {
                                    id: Date.now().toString(),
                                    role: 'ai',
                                    text: `即時語音模型無法連線 (${modelName})：${detail} 😢\n請檢查 API Key 配額，或至「系統設定」切換「即時語音模型」。`,
                                    timestamp: Date.now()
                                }]);
                                cleanupAudio();
                                releaseWakeLock();
                                return;
                            }

                            // Auto-reconnect seamlessly on transient mid-session drops (including Gemini preview 1008 auth drops)
                            if (isTransientDrop && autoReconnectCount < MAX_AUTO_RECONNECTS && mediaStreamRef.current) {
                                autoReconnectCount += 1;
                                const nextModelIdx = e.code === 1008 && mIdx + 1 < candidates.length ? mIdx + 1 : mIdx;
                                const nextUseTools = e.code === 1008 ? false : useFunctionTools;
                                setMemoryNotice(`🔄 語音連線波動 (Code ${e.code})，正在自動接續對話 (${autoReconnectCount}/${MAX_AUTO_RECONNECTS})...`);
                                setConnectionState(ConnectionState.CONNECTING);
                                window.setTimeout(() => {
                                    if (!userStoppedRef.current && mediaStreamRef.current) {
                                        void attemptConnect(kIdx, nextModelIdx, useSearchTool, useRealtimeConfig, nextUseTools);
                                    }
                                }, 700);
                                return;
                            }

                            setConnectionState(ConnectionState.DISCONNECTED);
                            if (e.code !== 1000) {
                                const friendlyReason =
                                    e.code === 1008 || /missing required authentication|oauth/i.test(e.reason || '')
                                        ? `Google 預覽伺服器暫時中斷連線或金鑰權限異常 (Code ${e.code})。建議至「系統設定」改選「Gemini 3.8 Live」或確認 API Key 狀態`
                                        : e.reason
                                            ? `${e.reason} (Code ${e.code})`
                                            : `連線逾時或網路中斷 (Code ${e.code})`;
                                setMessages(prev => [...prev, {
                                    id: Date.now().toString(),
                                    role: 'ai',
                                    text: `語音連線已中斷 (${modelName})：${friendlyReason}，請再點擊麥克風繼續對話。`,
                                    timestamp: Date.now()
                                }]);
                            }
                            cleanupAudio();
                            releaseWakeLock();
                        },
                        onerror: (err: any) => {
                            if (connectionGenRef.current !== gen) return;
                            const errMsg = err?.message || err?.toString() || 'Unknown error';
                            console.error(`[ChatLive] Error (${modelName}):`, errMsg);
                            const hasMoreFallbacks = useFunctionTools || useRealtimeConfig || mIdx + 1 < candidates.length || useSearchTool || kIdx + 1 < keys.length;
                            if ((!setupCompletedRef.current || isAudioConfigUnsupportedError(undefined, errMsg)) && hasMoreFallbacks) {
                                return; // Let onclose advance fallback cleanly
                            }
                            setConnectionState(ConnectionState.ERROR);
                            setMessages(prev => [...prev, {
                                id: Date.now().toString(),
                                role: 'ai',
                                text: `連線出了問題 (${modelName}): ${errMsg} 😢`,
                                timestamp: Date.now()
                            }]);
                            cleanupAudio();
                            releaseWakeLock();
                        }
                    }
                });

                await sessionPromise;
            };

            await attemptConnect(0, 0, true, true);

        } catch (error: any) {
            console.error('[ChatLive] Connect failed:', error);
            setConnectionState(ConnectionState.ERROR);
            setMessages(prev => [...prev, {
                id: Date.now().toString(),
                role: 'ai',
                text: `無法連線: ${error.message} 😢`,
                timestamp: Date.now()
            }]);
            cleanupAudio();
            releaseWakeLock();
        }
    }, [settings, selectedVoice, voiceConfig, userLocation, memoryStore, profiles, assistantName]);

    const startAudioStreaming = useCallback((sessionPromise: Promise<any>, stream: MediaStream, gen: number) => {
        if (!audioContextRef.current) return;

        if (audioContextRef.current.state === 'suspended') {
            audioContextRef.current.resume().catch(() => {});
        }
        if (playbackContextRef.current && playbackContextRef.current.state === 'suspended') {
            playbackContextRef.current.resume().catch(() => {});
        }

        // Tear down any previous processor before binding a new session
        try { sourceNodeRef.current?.disconnect(); } catch {}
        try { scriptProcessorRef.current?.disconnect(); } catch {}
        try { silentSinkRef.current?.disconnect(); } catch {}
        try { analyserRef.current?.disconnect(); } catch {}

        sourceNodeRef.current = audioContextRef.current.createMediaStreamSource(stream);
        const analyser = audioContextRef.current.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        sourceNodeRef.current.connect(analyser);
        analyserRef.current = analyser;
        setMicAnalyser(analyser);

        scriptProcessorRef.current = audioContextRef.current.createScriptProcessor(2048, 1, 1);

        scriptProcessorRef.current.onaudioprocess = (e) => {
            if (!activeRef.current || !setupCompletedRef.current || connectionGenRef.current !== gen) return;

            const inputData = e.inputBuffer.getChannelData(0);
            const inputSampleRate = audioContextRef.current?.sampleRate || 16000;
            const downsampledData = downsampleBuffer(inputData, inputSampleRate, 16000);

            // Smooth ambient noise shield & anti-echo gate while AI speaks
            let sum = 0;
            for (let i = 0; i < downsampledData.length; i++) {
                sum += downsampledData[i] * downsampledData[i];
            }
            const rms = Math.sqrt(sum / downsampledData.length);
            const baseThreshold = noiseThresholdRef.current;
            const activeVoiceCfg = voiceConfigRef.current;
            const antiInterruptMode = activeVoiceCfg.antiInterruptMode ?? 'finish_speaking';
            const ambientNoiseShield = activeVoiceCfg.ambientNoiseShield !== false;
            const isMobileEnv = isMobileSessionRef.current;
            const nowMs = Date.now();

            // Watchdog: never allow mic to remain permanently locked if mobile playback context stalled or missed an ended event
            const activePlayCtx = playbackContextRef.current || audioContextRef.current;
            if (activePlayCtx && activePlayCtx.state === 'suspended' && document.visibilityState === 'visible') {
                if (nowMs - lastResumeAttemptMsRef.current > 1500) {
                    lastResumeAttemptMsRef.current = nowMs;
                    activePlayCtx.resume().catch(() => {});
                }
            }
            if (modelSpeakingRef.current) {
                // Only treat an empty playback queue as finished once turnComplete arrived;
                // between streaming packets of a long story, keep the mic shielded against speaker echo.
                const turnFinished = turnCompletedForCurrentReplyRef.current;
                const queueEmptyPastScheduled =
                    turnFinished &&
                    audioSourcesRef.current.size === 0 &&
                    pendingDecodesRef.current === 0 &&
                    (!activePlayCtx || activePlayCtx.currentTime >= nextStartTimeRef.current + 0.25);
                const audioClockPassedEnd =
                    turnFinished &&
                    !!activePlayCtx && nextStartTimeRef.current > 0 && activePlayCtx.currentTime >= nextStartTimeRef.current + 0.55;
                const wallClockStalled =
                    lastPlaybackExpectedEndWallMsRef.current > 0 &&
                    nowMs > lastPlaybackExpectedEndWallMsRef.current + (turnFinished ? 2500 : 8000);

                if (queueEmptyPastScheduled || audioClockPassedEnd || wallClockStalled) {
                    if (audioSourcesRef.current.size > 0) {
                        audioSourcesRef.current.forEach((s) => { try { s.stop(); } catch {} });
                        audioSourcesRef.current.clear();
                    }
                    if (wallClockStalled || audioClockPassedEnd) {
                        nextStartTimeRef.current = 0;
                    }
                    lastPlaybackExpectedEndWallMsRef.current = 0;
                    modelSpeakingRef.current = false;
                    micCooldownUntilRef.current = Math.max(micCooldownUntilRef.current, nowMs + (isMobileEnv ? 350 : 200));
                    setIsAiSpeaking(false);
                    rearmManualTurnRef.current();
                }
            }

            const isManualMutedTurn =
                activeTurnDetectModeRef.current === 'manual' && !manualActivityActiveRef.current;
            if (isManualMutedTurn) {
                voiceHangoverUntilRef.current = 0;
                bargeInFramesRef.current = 0;
                micPassingRef.current = false;
                // Do NOT stream silence frames after activityEnd: sending audio chunks can stall manual turns
                return;
            }
            const isAiAudioBusy = modelSpeakingRef.current || nowMs < micCooldownUntilRef.current;

            let shouldPassVoice = false;
            if (isAiAudioBusy) {
                voiceHangoverUntilRef.current = 0;
                if (antiInterruptMode === 'finish_speaking') {
                    // Shield AI turn & speaker reverb completely until playback + cooldown ends
                    bargeInFramesRef.current = 0;
                    shouldPassVoice = false;
                } else {
                    // Mobile speaker-to-mic spacing is closer, so require firmer sustained voice for barge-in
                    const bargeInThreshold = isMobileEnv
                        ? Math.max(baseThreshold * 10, ambientNoiseShield ? 0.06 : 0.04)
                        : Math.max(baseThreshold * 8, ambientNoiseShield ? 0.045 : 0.03);
                    if (rms >= bargeInThreshold) {
                        bargeInFramesRef.current += 1;
                    } else {
                        bargeInFramesRef.current = 0;
                    }
                    if (bargeInFramesRef.current >= 2) {
                        voiceHangoverUntilRef.current = nowMs + 650;
                        shouldPassVoice = true;
                    }
                }
            } else {
                bargeInFramesRef.current = 0;
                // Keep gate gentle so soft/normal voices are never silently replaced with zeros
                const idleFloor = ambientNoiseShield
                    ? Math.max(baseThreshold, isMobileEnv ? 0.0035 : 0.0025)
                    : baseThreshold;
                const hangoverMs = ambientNoiseShield ? (isMobileEnv ? 450 : 360) : 220;
                if (rms >= idleFloor) {
                    voiceHangoverUntilRef.current = nowMs + hangoverMs;
                }
                shouldPassVoice = rms >= idleFloor || nowMs < voiceHangoverUntilRef.current;
            }
            micPassingRef.current = shouldPassVoice;

            let processedData: Float32Array;
            if (shouldPassVoice) {
                processedData = downsampledData;
            } else {
                if (!silenceBufRef.current || silenceBufRef.current.length !== downsampledData.length) {
                    silenceBufRef.current = new Float32Array(downsampledData.length);
                }
                processedData = silenceBufRef.current;
            }

            const pcmBlob = createPcmBlob(processedData);
            sessionPromise.then((session) => {
                if (activeRef.current && setupCompletedRef.current && connectionGenRef.current === gen) {
                    if (activeTurnDetectModeRef.current === 'manual' && !manualActivityActiveRef.current) {
                        return;
                    }
                    try {
                        session.sendRealtimeInput({ audio: pcmBlob });
                    } catch {
                        // Ignore transient closed socket writes while tear-down runs
                    }
                }
            }).catch(() => {});
        };

        sourceNodeRef.current.connect(scriptProcessorRef.current);
        silentSinkRef.current = connectSilentAudioSink(audioContextRef.current, scriptProcessorRef.current);
    }, []);

    const clearManualWaitTimer = useCallback(() => {
        if (manualWaitTimerRef.current !== null) {
            window.clearTimeout(manualWaitTimerRef.current);
            manualWaitTimerRef.current = null;
        }
    }, []);

    const rearmManualTurnIfReady = useCallback(() => {
        if (
            activeTurnDetectModeRef.current === 'manual' &&
            activeRef.current &&
            sessionRef.current &&
            turnCompletedForCurrentReplyRef.current &&
            audioSourcesRef.current.size === 0 &&
            pendingDecodesRef.current === 0 &&
            !manualActivityActiveRef.current
        ) {
            try {
                sessionRef.current.sendRealtimeInput({ activityStart: {} });
                manualActivityActiveRef.current = true;
                clearManualWaitTimer();
                setIsWaitingManualReply(false);
            } catch {
                // Ignore if session already closed
            }
        }
    }, [clearManualWaitTimer]);

    rearmManualTurnRef.current = rearmManualTurnIfReady;

    const startManualWaitTimer = useCallback(() => {
        clearManualWaitTimer();
        manualWaitTimerRef.current = window.setTimeout(() => {
            manualWaitTimerRef.current = null;
            if (!activeRef.current || !sessionRef.current) {
                setIsWaitingManualReply(false);
                return;
            }
            // Server stalled or dropped the empty turn — recover gracefully so UI never hangs
            turnCompletedForCurrentReplyRef.current = true;
            setIsWaitingManualReply(false);
            setMemoryNotice(`⏳ ${assistantName}剛剛沒收到回覆，已重新開啟聆聽，請再說一次或重按「我說完了」。`);
            if (activeTurnDetectModeRef.current === 'manual' && !manualActivityActiveRef.current) {
                try {
                    sessionRef.current.sendRealtimeInput({ activityStart: {} });
                    manualActivityActiveRef.current = true;
                } catch {
                    // ignore
                }
            }
        }, 12000);
    }, [clearManualWaitTimer, assistantName]);

    const handleCancelWaitingReply = useCallback(() => {
        clearManualWaitTimer();
        turnCompletedForCurrentReplyRef.current = true;
        setIsWaitingManualReply(false);
        if (activeTurnDetectModeRef.current === 'manual' && activeRef.current && sessionRef.current && !manualActivityActiveRef.current) {
            try {
                sessionRef.current.sendRealtimeInput({ activityStart: {} });
                manualActivityActiveRef.current = true;
            } catch {
                // ignore
            }
        }
    }, [clearManualWaitTimer]);

    const handleLiveMessage = useCallback((message: LiveServerMessage) => {
        if (!audioContextRef.current) return;

        // C-Plan: Handle Gemini Live Function Calling for Cooking Guard
        const toolCall = (message as any).toolCall;
        if (toolCall && Array.isArray(toolCall.functionCalls) && toolCall.functionCalls.length > 0 && sessionRef.current) {
            cookingToolCalledInTurnRef.current = true;
            setLiveStatusHint(`🤔 ${assistantName}正在執行指令並整理回覆...`);
            const responses = toolCall.functionCalls.map((fc: any) => {
                const name = String(fc?.name || '');
                const args = (fc?.args && typeof fc.args === 'object') ? fc.args : {};
                let resultText = '';
                const cg = cookingGuardRef.current;
                if (name === 'start_cooking_guard') {
                    lastCookingStartCallAtRef.current = Date.now();
                    resultText = cg.startGuardByTool({
                        taskId: typeof args.taskId === 'string' ? args.taskId : undefined,
                        taskLabel: typeof args.taskLabel === 'string' ? args.taskLabel : undefined,
                        minutes: typeof args.minutes === 'number' ? args.minutes : undefined,
                        midwayMinutes: typeof args.midwayMinutes === 'number' ? args.midwayMinutes : undefined,
                    });
                } else if (name === 'set_cooking_guard_reminder') {
                    const msg = cg.setMidwayReminderByTool(typeof args.minutes === 'number' ? args.minutes : 0);
                    // Avoid double spoken confirmation when the model invokes both start + reminder tools in sequence
                    if (Date.now() - lastCookingStartCallAtRef.current < 5000) {
                        resultText = `${msg}（已於剛才啟動時一併處理，請勿再次重複相同回覆句子！）`;
                    } else {
                        resultText = msg;
                    }
                } else if (name === 'get_cooking_guard_status') {
                    const snap = cg.getStatusSnapshot();
                    resultText = snap.isRunning
                        ? `目前正在守護「${snap.taskLabel}」，剩餘 ${formatCountdown(snap.remainingSeconds)}，GPS 狀態：${snap.gpsStatus}${snap.alarmReason ? `，警報中(${snap.alarmReason})` : ''}。`
                        : '目前沒有正在進行中的小灶神守護。';
                } else if (name === 'extend_cooking_guard') {
                    resultText = cg.extendGuardByTool(typeof args.addMinutes === 'number' ? args.addMinutes : 5);
                } else if (name === 'open_google_maps') {
                    const query = typeof args.query === 'string' ? args.query.trim() : '';
                    const action = args.action === 'search' ? 'search' : 'directions';
                    if (query && mapsPrefsRef.current.mode === 'with_voice_tool') {
                        setMessages(prev => [
                            ...prev,
                            {
                                id: `map-${Date.now()}`,
                                role: 'ai',
                                text: action === 'directions'
                                    ? `🧭 已為你準備好前往「${query}」的 Google 地圖導航按鈕，點一下即可開啟！`
                                    : `🗺️ 已為你準備好「${query}」的 Google 地圖與實景照片按鈕，點一下即可查看！`,
                                timestamp: Date.now(),
                                mapTargets: [{ query, label: query, action }],
                            },
                        ]);
                        resultText = `已在畫面提供「${query}」的一鍵開啟 Google 地圖／導航按鈕（請口頭提醒使用者直接點擊即可開啟，不會被瀏覽器擋彈窗）。`;
                    } else {
                        resultText = '目前未啟用語音導航指令（預設為自動偵測地址產生按鈕）；若需要請至「📍 位置」面板開啟「＋語音導航指令」。';
                    }
                } else if (name === 'stop_cooking_guard') {
                    resultText = cg.stopGuardByTool(args.confirmedEmergency === true);
                } else if (name === 'save_memory') {
                    savedMemoryInTurnRef.current = true;
                    const content = typeof args.content === 'string' ? args.content : '';
                    const category = typeof args.category === 'string' ? args.category : undefined;
                    const saved = saveMemoryImmediatelyRef.current(content, category);
                    resultText = saved
                        ? saved.added
                            ? `已立刻寫入長期記憶面板（分類：${getCategoryLabel(saved.category)}）：「${saved.content}」。請簡短親切確認一次即可，切勿重複複述兩遍！`
                            : `記憶庫中已存在相同內容（已更新時間）：「${saved.content}」。請簡短確認即可！`
                        : '記憶內容過短或空白，請詢問使用者想記住的完整內容。';
                } else {
                    resultText = `未知工具：${name}`;
                }
                return {
                    id: fc.id,
                    name,
                    response: { result: resultText },
                };
            });
            try {
                sessionRef.current.sendToolResponse({ functionResponses: responses });
            } catch (e) {
                console.warn('[ChatLive] sendToolResponse failed:', e);
            }
        }

        if ((message as any).goAway) {
            setMessages(prev => [...prev, {
                id: `goaway-${Date.now()}`,
                role: 'ai',
                text: '⏳ 本輪語音連線時間將至，若中斷只要再點一下麥克風即可接續對話喔！',
                timestamp: Date.now(),
            }]);
        }

        // Input transcription (user speech) — merge safely to prevent duplicate replay
        if (message.serverContent?.inputTranscription) {
            const text = message.serverContent.inputTranscription.text;
            if (typeof text === 'string' && text.length > 0) {
                const nextRawInput = mergeLiveTranscriptChunk(rawInputRef.current, text);
                if (nextRawInput !== rawInputRef.current) {
                    rawInputRef.current = nextRawInput;
                    currentInputRef.current = collapseExactDuplicatedReply(
                        cleanupCjkSpaces(toTaiwanTraditional(nextRawInput))
                    );
                }
                setHasPendingUserSpeech(true);

                // Update partial message
                setMessages(prev => {
                    const last = prev[prev.length - 1];
                    if (last && last.role === 'user' && last.isPartial) {
                        return [...prev.slice(0, -1), { ...last, text: currentInputRef.current }];
                    }
                    return [...prev, {
                        id: `input-${Date.now()}`,
                        role: 'user',
                        text: currentInputRef.current,
                        timestamp: Date.now(),
                        isPartial: true,
                    }];
                });
            }
        }

        // Output transcription (AI speech) — convert incoming chunk only while streaming to avoid O(N²) UI stalls
        if (message.serverContent?.outputTranscription) {
            clearManualWaitTimer();
            setHasPendingUserSpeech(false);
            setIsWaitingManualReply(false);
            turnCompletedForCurrentReplyRef.current = false;
            const text = message.serverContent.outputTranscription.text;
            if (typeof text === 'string' && text.length > 0) {
                const nextRawOutput = mergeLiveTranscriptChunk(rawOutputRef.current, text);
                if (nextRawOutput !== rawOutputRef.current) {
                    rawOutputRef.current = nextRawOutput;
                    currentOutputRef.current = collapseExactDuplicatedReply(
                        cleanupCjkSpaces(toTaiwanTraditional(nextRawOutput))
                    );
                }

                setMessages(prev => {
                    const last = prev[prev.length - 1];
                    if (last && last.role === 'ai' && last.isPartial) {
                        return [...prev.slice(0, -1), { ...last, text: currentOutputRef.current }];
                    }
                    return [...prev, {
                        id: `output-${Date.now()}`,
                        role: 'ai',
                        text: currentOutputRef.current,
                        timestamp: Date.now(),
                        isPartial: true,
                    }];
                });
            }
        }

        // Capture search grounding sources if sent by Live API
        const liveGrounding = (message.serverContent as any)?.groundingMetadata;
        if (liveGrounding) {
            const foundSources = extractGroundingSources(liveGrounding);
            if (foundSources.length > 0) {
                setMessages(prev => {
                    const targetIdx = prev.findLastIndex(m => m.role === 'ai');
                    if (targetIdx === -1) return prev;
                    const updated = [...prev];
                    updated[targetIdx] = { ...updated[targetIdx], sources: foundSources };
                    return updated;
                });
            }
        }

        // Turn complete — finalize messages (run full-phrase OpenCC conversion once per turn)
        if (message.serverContent?.turnComplete) {
            const turnReason = (message.serverContent as any)?.turnCompleteReason;
            console.log(`[ChatLive] turnComplete: reason=${turnReason || 'normal'}, outputChars=${rawOutputRef.current.length}, queuedAudio=${audioSourcesRef.current.size}`);
            clearManualWaitTimer();
            mutedTurnRef.current = false;
            trailingPcmByteRef.current = null;
            turnCompletedForCurrentReplyRef.current = true;
            setHasPendingUserSpeech(false);
            setIsWaitingManualReply(false);
            const finalInputText = rawInputRef.current ? toTaiwanTraditional(rawInputRef.current) : '';
            const finalOutputText = rawOutputRef.current
                ? collapseExactDuplicatedReply(cleanupCjkSpaces(toTaiwanTraditional(rawOutputRef.current)))
                : '';

            // Fallback intent matcher on user's voice transcript in case the Live model replied
            // conversationally without emitting a toolCall (e.g. saying "我關火了" during chat).
            if (finalInputText && !cookingToolCalledInTurnRef.current) {
                const cg = cookingGuardRef.current;
                const cleanUtterance = finalInputText.replace(/[，,。！？!?、\s]+/g, '').trim();
                const isNegativeOrQuestion = /(?:還沒|沒有|沒|未|忘記|要不要|嗎|呢|是不是)/.test(cleanUtterance);
                const isConfirmExplicit = /(?:確定|確認|真的)(?:已經|已)?關火/.test(cleanUtterance);
                const isStopCommand =
                    !isNegativeOrQuestion &&
                    (isConfirmExplicit ||
                        /(?:我)?(?:已經|已)?關火(?:了|囉|啦)?/.test(cleanUtterance) ||
                        /解除(?:看火|小灶神)/.test(cleanUtterance) ||
                        /關閉?小灶神/.test(cleanUtterance) ||
                        isVoiceDismissCommandForLang(finalInputText, cg.language));

                if ((cg.isRunning || cg.alarmReason) && isStopCommand) {
                    if (cg.alarmReason) {
                        const withinConfirmWindow = Date.now() - pendingAlarmVoiceConfirmAtRef.current < 15000;
                        if (isConfirmExplicit || withinConfirmWindow) {
                            pendingAlarmVoiceConfirmAtRef.current = 0;
                            cg.handleConfirmStoveOff();
                            setMemoryNotice('✅ 已聽見您確認關火，已解除小灶神警報！');
                        } else {
                            pendingAlarmVoiceConfirmAtRef.current = Date.now();
                            setMemoryNotice('🚨 警報響起中！請再說一次「確定關火」或直接點畫面上紅色按鈕解除。');
                        }
                    } else {
                        pendingAlarmVoiceConfirmAtRef.current = 0;
                        cg.handleConfirmStoveOff();
                        setMemoryNotice('✅ 已聽見您說「關火了」，已自動解除小灶神守護！');
                    }
                } else if (!isNegativeOrQuestion && extractIntervalReminderFromText(cleanUtterance) !== null) {
                    const intervalMins = extractIntervalReminderFromText(cleanUtterance)!;
                    const startMatch = !cg.isRunning
                        ? cleanUtterance.match(/(?:幫我|幫忙|請|啟動)?(?:小灶神|看火|顧火|燉|煮|滷|燒開水|煎|炒)([^\d]{0,8}?)(\d{1,3})分/)
                        : null;
                    if (startMatch) {
                        const mins = Number(startMatch[2]);
                        const label = cleanUtterance.replace(/(?:幫我|幫忙|請|啟動|小灶神|看火|顧火|每(?:隔)?[\d一二兩三四五六七八九十]+分(?:鐘)?(?:溫馨|中途|重複)?提醒(?:一次)?|\d+分鐘|\d+分)/g, '').trim();
                        const msg = cg.startGuardByTool({ taskLabel: label || undefined, minutes: mins, midwayMinutes: intervalMins });
                        setMemoryNotice(`🔥 ${msg}`);
                    } else {
                        const msg = cg.setMidwayReminderByTool(intervalMins);
                        setMemoryNotice(`🔔 ${msg}`);
                    }
                } else if (cg.isRunning && !isNegativeOrQuestion) {
                    const extMatch = cleanUtterance.match(/(?:延長|再煮|再燉|多煮|加時)(\d{1,3})分/);
                    if (extMatch) {
                        const msg = cg.extendGuardByTool(Number(extMatch[1]));
                        setMemoryNotice(`⏱️ ${msg}`);
                    }
                } else if (!cg.isRunning && !isNegativeOrQuestion) {
                    const startMatch = cleanUtterance.match(/(?:幫我|幫忙|請|啟動)?(?:小灶神|看火|顧火|燉|煮|滷|燒開水|煎|炒)([^\d]{0,8}?)(\d{1,3})分/);
                    if (startMatch) {
                        const mins = Number(startMatch[2]);
                        const label = cleanUtterance.replace(/(?:幫我|幫忙|請|啟動|小灶神|看火|顧火|\d+分鐘|\d+分)/g, '').trim();
                        const msg = cg.startGuardByTool({ taskLabel: label || undefined, minutes: mins });
                        setMemoryNotice(`🔥 ${msg}`);
                    }
                }
            }
            if (finalInputText && !savedMemoryInTurnRef.current) {
                const remCmd = parseExplicitRememberCommand(finalInputText);
                if (remCmd) {
                    saveMemoryImmediatelyRef.current(remCmd.content, remCmd.category);
                }
            }
            cookingToolCalledInTurnRef.current = false;
            savedMemoryInTurnRef.current = false;
            setLiveStatusHint(null);
            // Keep speaking state aligned with remaining queued playback buffers
            const stillPlaying = audioSourcesRef.current.size > 0 || pendingDecodesRef.current > 0;
            modelSpeakingRef.current = stillPlaying;
            setIsAiSpeaking(stillPlaying);
            setMessages(prev =>
                prev.map((m, idx) => {
                    if (idx < prev.length - 2 || !m.isPartial) return m;
                    if (m.role === 'user' && finalInputText) {
                        return { ...m, text: finalInputText, isPartial: false };
                    }
                    if (m.role === 'ai' && finalOutputText) {
                        return { ...m, text: finalOutputText, isPartial: false };
                    }
                    return { ...m, isPartial: false };
                })
            );
            rawInputRef.current = '';
            rawOutputRef.current = '';
            currentInputRef.current = '';
            currentOutputRef.current = '';
            rearmManualTurnIfReady();
        }

        // Play ALL audio parts synchronously with 16-bit odd-byte carryover & 50ms jitter lead
        const parts = message.serverContent?.modelTurn?.parts;
        const playCtx = playbackContextRef.current || audioContextRef.current;
        if (parts && parts.length > 0) {
            const audioParts = parts.filter((p: any) => typeof p?.inlineData?.data === 'string' && p.inlineData.data.length > 0);
            // Fallback: surface non-thought text if a model turn replies without audio/outputTranscription
            if (audioParts.length === 0 && !rawOutputRef.current) {
                const textFallback = parts
                    .filter((p: any) => !p?.thought && typeof p?.text === 'string' && p.text.trim())
                    .map((p: any) => p.text)
                    .join('')
                    .trim();
                if (textFallback) {
                    clearManualWaitTimer();
                    setHasPendingUserSpeech(false);
                    setIsWaitingManualReply(false);
                    rawOutputRef.current += textFallback;
                    currentOutputRef.current += toTaiwanTraditional(textFallback);
                    setMessages(prev => {
                        const last = prev[prev.length - 1];
                        if (last && last.role === 'ai' && last.isPartial) {
                            return [...prev.slice(0, -1), { ...last, text: currentOutputRef.current }];
                        }
                        return [...prev, {
                            id: `output-${Date.now()}`,
                            role: 'ai',
                            text: currentOutputRef.current,
                            timestamp: Date.now(),
                            isPartial: true,
                        }];
                    });
                }
            }
            if (audioParts.length > 0 && playCtx && (playCtx.state as AudioContextState) !== 'closed' && !mutedTurnRef.current) {
                clearManualWaitTimer();
                setHasPendingUserSpeech(false);
                setIsWaitingManualReply(false);
                turnCompletedForCurrentReplyRef.current = false;
                if (playCtx.state === 'suspended') {
                    void playCtx.resume();
                }

                const destNode: AudioNode = playbackGainRef.current || playCtx.destination;

                for (const part of audioParts) {
                    const mime = String(part.inlineData?.mimeType || '');
                    const rateMatch = mime.match(/rate=(\d+)/i);
                    const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
                    const isBurstStart = nextStartTimeRef.current <= playCtx.currentTime + 0.005;

                    try {
                        const audioBytes = base64ToBytes(part.inlineData.data);
                        const audioBuffer = decodePcm16Sync(
                            audioBytes,
                            playCtx,
                            sampleRate,
                            1,
                            trailingPcmByteRef,
                            isBurstStart
                        );
                        if (!audioBuffer || !activeRef.current || (playCtx.state as AudioContextState) === 'closed') {
                            continue;
                        }

                        modelSpeakingRef.current = true;
                        setIsAiSpeaking(true);
                        const startAt = isBurstStart
                            ? playCtx.currentTime + 0.05
                            : nextStartTimeRef.current;
                        const source = playCtx.createBufferSource();
                        source.buffer = audioBuffer;
                        source.connect(destNode);
                        source.addEventListener('ended', () => {
                            audioSourcesRef.current.delete(source);
                            if (activeRef.current && audioSourcesRef.current.size === 0 && turnCompletedForCurrentReplyRef.current) {
                                lastPlaybackExpectedEndWallMsRef.current = 0;
                                modelSpeakingRef.current = false;
                                micCooldownUntilRef.current = Date.now() + (isMobileSessionRef.current ? 450 : 320);
                                setIsAiSpeaking(false);
                                rearmManualTurnIfReady();
                            }
                        });
                        source.start(startAt);
                        nextStartTimeRef.current = startAt + audioBuffer.duration;
                        lastPlaybackExpectedEndWallMsRef.current =
                            Date.now() + Math.max(0, nextStartTimeRef.current - playCtx.currentTime) * 1000;
                        audioSourcesRef.current.add(source);
                    } catch (audioErr) {
                        console.warn('[ChatLive] Audio chunk decode/playback failed:', audioErr);
                    }
                }
            }
        }

        // Interrupted — stop audio playback but PRESERVE the content already spoken
        if (message.serverContent?.interrupted) {
            console.warn(`[ChatLive] interrupted: outputChars=${rawOutputRef.current.length}`);
            clearManualWaitTimer();
            mutedTurnRef.current = false;
            trailingPcmByteRef.current = null;
            pendingDecodesRef.current = 0;
            turnCompletedForCurrentReplyRef.current = true;
            audioSourcesRef.current.forEach(source => { try { source.stop(); } catch {} });
            audioSourcesRef.current.clear();
            nextStartTimeRef.current = 0;
            lastPlaybackExpectedEndWallMsRef.current = 0;
            modelSpeakingRef.current = false;
            micCooldownUntilRef.current = 0;
            setIsAiSpeaking(false);
            setIsWaitingManualReply(false);
            rearmManualTurnIfReady();

            // Preserve the partial AI message that was already spoken/displayed
            // Instead of removing it, finalize it with a truncation marker
            const finalInterrupted = rawOutputRef.current
                ? collapseExactDuplicatedReply(cleanupCjkSpaces(toTaiwanTraditional(rawOutputRef.current)))
                : collapseExactDuplicatedReply(currentOutputRef.current);
            if (finalInterrupted.trim()) {
                setMessages(prev => {
                    const last = prev[prev.length - 1];
                    if (last && last.role === 'ai' && last.isPartial) {
                        return [...prev.slice(0, -1), {
                            ...last,
                            text: finalInterrupted + ' ⋯',
                            isPartial: false,
                        }];
                    }
                    return prev;
                });
            } else {
                // No content yet — just remove the empty partial
                setMessages(prev => {
                    const last = prev[prev.length - 1];
                    if (last && last.role === 'ai' && last.isPartial) {
                        return prev.slice(0, -1);
                    }
                    return prev;
                });
            }
            rawOutputRef.current = '';
            currentOutputRef.current = '';
        }
    }, [rearmManualTurnIfReady, clearManualWaitTimer]);

    const handleManualFinishSpeaking = useCallback(async () => {
        if (!activeRef.current || !sessionRef.current) return;
        voiceHangoverUntilRef.current = 0;
        bargeInFramesRef.current = 0;
        setHasPendingUserSpeech(false);

        if (activeTurnDetectModeRef.current === 'manual') {
            if (!manualActivityActiveRef.current) return;
            manualActivityActiveRef.current = false;
            setIsWaitingManualReply(true);
            startManualWaitTimer();
            try {
                await sessionRef.current.sendRealtimeInput({ activityEnd: {} });
            } catch {
                clearManualWaitTimer();
                setIsWaitingManualReply(false);
            }
            return;
        }

        // Auto-VAD flush: send official audioStreamEnd signal so server VAD responds immediately
        setIsWaitingManualReply(true);
        startManualWaitTimer();
        try {
            await sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
            clearManualWaitTimer();
            setIsWaitingManualReply(false);
        }
    }, [startManualWaitTimer, clearManualWaitTimer]);

    const cleanupAudio = useCallback(() => {
        clearManualWaitTimer();
        rawInputRef.current = '';
        rawOutputRef.current = '';
        cookingToolCalledInTurnRef.current = false;
        savedMemoryInTurnRef.current = false;
        setLiveStatusHint(null);
        mediaStreamRef.current?.getTracks().forEach(track => {
            track.onended = null;
            track.stop();
        });
        sourceNodeRef.current?.disconnect();
        scriptProcessorRef.current?.disconnect();
        silentSinkRef.current?.disconnect();
        analyserRef.current?.disconnect();
        audioSourcesRef.current.forEach(s => { try { s.stop(); } catch {} });
        audioSourcesRef.current.clear();
        if (playbackGainRef.current) {
            try { playbackGainRef.current.disconnect(); } catch {}
            playbackGainRef.current = null;
        }
        if (playbackContextRef.current && playbackContextRef.current !== audioContextRef.current && playbackContextRef.current.state !== 'closed') {
            playbackContextRef.current.onstatechange = null;
            playbackContextRef.current.close().catch(() => {});
        }
        playbackContextRef.current = null;
        trailingPcmByteRef.current = null;
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.onstatechange = null;
            audioContextRef.current.close().catch(() => {});
        }
        mediaStreamRef.current = null;
        sourceNodeRef.current = null;
        scriptProcessorRef.current = null;
        silentSinkRef.current = null;
        analyserRef.current = null;
        setMicAnalyser(null);
        audioContextRef.current = null;
        nextStartTimeRef.current = 0;
        lastPlaybackExpectedEndWallMsRef.current = 0;
        modelSpeakingRef.current = false;
        micCooldownUntilRef.current = 0;
        bargeInFramesRef.current = 0;
        mutedTurnRef.current = false;
        pendingDecodesRef.current = 0;
        manualActivityActiveRef.current = false;
        turnCompletedForCurrentReplyRef.current = true;
        setIsAiSpeaking(false);
        setIsWaitingManualReply(false);
        setHasPendingUserSpeech(false);
        micPassingRef.current = false;
        voiceHangoverUntilRef.current = 0;
    }, []);

    const disconnectLive = useCallback((skipExtract = false) => {
        const finalized = messagesRef.current.filter((m) => !m.isPartial);
        const hadNewVoiceMessages = finalized.length - liveMsgCountAtConnectRef.current >= 2;

        connectionGenRef.current++;
        userStoppedRef.current = true;
        setupCompletedRef.current = false;
        activeRef.current = false;
        try { sessionRef.current?.close?.(); } catch {}
        sessionRef.current = null;
        cleanupAudio();
        setConnectionState(ConnectionState.DISCONNECTED);
        releaseWakeLock();

        if (!skipExtract && memoryStore.autoExtractEnabled && hadNewVoiceMessages) {
            void runMemoryExtraction(finalized, false);
        }
    }, [cleanupAudio, releaseWakeLock, memoryStore.autoExtractEnabled, runMemoryExtraction]);

    const toggleConnection = useCallback(() => {
        if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) {
            disconnectLive();
        } else {
            connectLive();
        }
    }, [connectionState, connectLive, disconnectLive]);
    connectLiveRef.current = connectLive;
    disconnectLiveRef.current = disconnectLive;

    // Send text message during live session
    const sendTextMessage = useCallback(async (text: string) => {
        if (!text.trim()) return;

        // Instant local command handling for Cooking Guard in text chat (zero conflict with Google Search tool)
        const trimmedText = text.trim();
        if (!activeRef.current || !sessionRef.current) {
            const cg = cookingGuardRef.current;
            const intervalMins = extractIntervalReminderFromText(trimmedText);
            const startMatch = trimmedText.match(/(?:幫我|幫忙|請|啟動)?(?:小灶神|看火|顧火|燉|煮|滷|燒開水|煎|炒)([^\d]{0,8}?)\s*(\d{1,3})\s*(?:分鐘|分)/);
            const extendMatch = trimmedText.match(/(?:小灶神|看火|火|鍋)?(?:延長|再煮|再燉|多煮|加時)\s*(\d{1,3})\s*(?:分鐘|分)/);
            const statusMatch = /(?:小灶神|看火|煮|燉).{0,6}(?:多久|幾分鐘|剩多少|狀態)/.test(trimmedText);
            const stopMatch = /^(?:我)?(?:已經|已)?關火(?:了|囉|啦)?[！!。.]?$/.test(trimmedText) || /解除(?:看火|小灶神)|關閉?小灶神/.test(trimmedText);

            let toolReply: string | null = null;
            if (startMatch) {
                const mins = Number(startMatch[2]);
                const rawLabel = trimmedText.replace(/(?:幫我|幫忙|請|啟動|小灶神|看火|顧火|每(?:隔)?[\d一二兩三四五六七八九十]+分(?:鐘)?(?:溫馨|中途|重複)?提醒(?:一次)?|\d+\s*(?:分鐘|分)|[，,。!！])/g, '').trim();
                toolReply = `🔥 ${cg.startGuardByTool({
                    taskLabel: rawLabel || undefined,
                    minutes: mins,
                    midwayMinutes: intervalMins ?? undefined,
                })} 畫面頂部可隨時查看倒數喔！`;
            } else if (intervalMins !== null) {
                toolReply = `🔔 ${cg.setMidwayReminderByTool(intervalMins)}`;
            } else if (extendMatch) {
                toolReply = `⏱️ ${cg.extendGuardByTool(Number(extendMatch[1]))}`;
            } else if (statusMatch) {
                const snap = cg.getStatusSnapshot();
                toolReply = snap.isRunning
                    ? `🔥 目前小灶神正在守護「${snap.taskLabel}」，還剩下 **${formatCountdown(snap.remainingSeconds)}**（已進行 ${formatCountdown(snap.elapsedSeconds)}）。`
                    : '目前沒有正在進行中的小灶神守護喔，需要幫你開始計時可以說「幫我燉湯 15 分鐘」或點上方「🔥 小灶神」！';
            } else if (stopMatch) {
                toolReply = cg.alarmReason
                    ? `🚨 目前小灶神警報正在響起（${cg.alarmReason}），為了安全防誤關，請直接點畫面上紅色的「我已關火・解除守護」按鈕確認！`
                    : `✅ ${cg.stopGuardByTool(false)}`;
            }

            if (mapsPrefsRef.current.mode === 'with_voice_tool') {
                const navMatch = trimmedText.match(/(?:幫我|請)?(?:導航去|導航到|帶我去|帶我到|開(?:啟)?)\s*([^，,。!?！？]{2,32}?)\s*(?:的地圖|地圖|導航|實景照?)?$/);
                const explicitNav = /^(?:幫我|請)?(?:導航去|導航到|帶我去|帶我到)/.test(trimmedText) || /地圖/.test(trimmedText);
                if (navMatch && explicitNav) {
                    const query = navMatch[1].replace(/(?:的)?(?:Google)?(?:地圖|導航|實景照?)$/i, '').trim();
                    if (query.length >= 2) {
                        const isSearch = /地圖|實景/.test(trimmedText) && !/導航|帶我去|帶我到/.test(trimmedText);
                        setInput('');
                        setMessages(prev => [
                            ...prev,
                            { id: Date.now().toString(), role: 'user', text: trimmedText, timestamp: Date.now() },
                            {
                                id: (Date.now() + 1).toString(),
                                role: 'ai',
                                text: isSearch
                                    ? `🗺️ 已為你準備好「${query}」的地圖與實景照片按鈕：`
                                    : `🧭 已為你準備好前往「${query}」的 Google 地圖導航按鈕：`,
                                timestamp: Date.now(),
                                mapTargets: [{ query, label: query, action: isSearch ? 'search' : 'directions' }],
                            },
                        ]);
                        return;
                    }
                }
            }

            if (toolReply) {
                setInput('');
                setMessages(prev => [
                    ...prev,
                    { id: Date.now().toString(), role: 'user', text: trimmedText, timestamp: Date.now() },
                    { id: (Date.now() + 1).toString(), role: 'ai', text: toolReply!, timestamp: Date.now() },
                ]);
                return;
            }

            // Instant local "幫我記住…" memory saving in text chat
            const remCmd = parseExplicitRememberCommand(trimmedText);
            if (remCmd) {
                const saved = saveMemoryImmediatelyRef.current(remCmd.content, remCmd.category);
                if (saved) {
                    setInput('');
                    setMessages(prev => [
                        ...prev,
                        { id: Date.now().toString(), role: 'user', text: trimmedText, timestamp: Date.now() },
                        {
                            id: (Date.now() + 1).toString(),
                            role: 'ai',
                            text: saved.added
                                ? `🧠 好喔！已立刻幫你記進長期記憶面板（分類：**${getCategoryLabel(saved.category)}**）：\n「${saved.content}」\n\n之後聊天我都會記得喔！`
                                : `🧠 這件事我已經記住過囉（已更新時間）：\n「${saved.content}」`,
                            timestamp: Date.now(),
                        },
                    ]);
                    return;
                }
            }
        }

        // If not connected, start connection first and show message
        if (!activeRef.current || !sessionRef.current) {
            // Add as a pending user message and start connection
            setMessages(prev => [...prev, {
                id: Date.now().toString(),
                role: 'user',
                text: text.trim(),
                timestamp: Date.now()
            }]);

            // Use text-only generateContent with Google Search grounding
            setInput('');
            const keys = parseApiKeys(settings.apiKeys.gemini);
            if (keys.length === 0) {
                setMessages(prev => [...prev, {
                    id: (Date.now() + 1).toString(),
                    role: 'ai',
                    text: '親愛的，要先到系統設定中填入 Gemini API Key 才能跟我聊天喔 💜',
                    timestamp: Date.now()
                }]);
                return;
            }

            const liveVoiceCfg = voiceConfigRef.current;
            const personaSwitched = lastPersonaInSessionRef.current !== liveVoiceCfg.personaId;
            lastPersonaInSessionRef.current = liveVoiceCfg.personaId;
            const history = personaSwitched
                ? []
                : messages.slice(-20).map(m => ({
                    role: m.role === 'user' ? 'user' as const : 'model' as const,
                    parts: [{ text: m.text }]
                }));
            const systemInstruction = buildSystemPrompt(userLocation, 'text', memoryStore, profiles, [], liveVoiceCfg, assistantName, mapsPrefsRef.current.mode);
            const primaryModel = settings.geminiAnalysisModel || 'gemini-3.8-flash';

            const useSearch = shouldUseGoogleSearch(text);
            const loadingId = `loading-${Date.now()}`;
            setMessages(prev => [...prev, {
                id: loadingId,
                role: 'ai',
                text: useSearch ? '🔎 正在查詢最新網路資料，請稍候...' : `🤔 ${assistantName}正在思考回覆...`,
                timestamp: Date.now(),
                isPartial: true,
            }]);

            try {
                const { reply, sources } = await runWithGeminiFallback({
                    rawKeys: settings.apiKeys.gemini,
                    primaryModel,
                    actionLabel: '小家人回覆失敗',
                    task: async (ai, _key, modelName) => {
                        const config: any = { systemInstruction };
                        if (useSearch) {
                            config.tools = [{ googleSearch: {} }];
                        }
                        const response = await ai.models.generateContent({
                            model: modelName,
                            config,
                            contents: [
                                ...history,
                                { role: 'user', parts: [{ text: text.trim() }] },
                            ],
                        });
                        return {
                            reply: toTaiwanTraditional(response.text?.trim() || '抱歉，我剛剛走神了...再說一次好嗎？ 😅'),
                            sources: useSearch ? extractGroundingSources(response.candidates?.[0]?.groundingMetadata) : [],
                        };
                    },
                });
                setMessages(prev => prev.map(m =>
                    m.id === loadingId
                        ? { id: (Date.now() + 1).toString(), role: 'ai', text: reply, timestamp: Date.now(), sources }
                        : m
                ));
            } catch (err: any) {
                setMessages(prev => prev.map(m =>
                    m.id === loadingId
                        ? { id: (Date.now() + 1).toString(), role: 'ai', text: `哎呀，${err?.message || '暫時無法連線，請稍後再試'} 😢`, timestamp: Date.now() }
                        : m
                ));
            }
            return;
        }

        // Live session: send text via WebSocket
        try {
            setMessages(prev => [...prev, {
                id: Date.now().toString(),
                role: 'user',
                text: text.trim(),
                timestamp: Date.now()
            }]);
            setInput('');

            await sessionRef.current.sendClientContent({
                turns: [{ role: 'user', parts: [{ text: text.trim() }] }],
                turnComplete: true
            });

            // Send a tiny silence to wake up audio pipeline
            if (activeRef.current && setupCompletedRef.current && sessionRef.current) {
                try {
                    const silence = new Float32Array(160);
                    const pcmBlob = createPcmBlob(silence);
                    sessionRef.current.sendRealtimeInput({ audio: pcmBlob });
                } catch {}
            }
        } catch (e) {
            console.error('Failed to send text:', e);
        }
    }, [messages, settings, userLocation, memoryStore, profiles, voiceConfig, assistantName]);

    const handleMediaFilesSelected = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (files.length === 0) return;

        setMediaNotice(null);
        const videoFile = files.find((f) => f.type.startsWith('video/'));
        const imageFiles = files.filter((f) => f.type.startsWith('image/'));

        if (videoFile) {
            if (videoFile.size > MAX_VIDEO_SIZE_BYTES) {
                setMediaNotice(`⚠️ 影片檔案過大（${formatFileSizeMB(videoFile.size)}），上限為 30 MB，請先裁短或降低畫質。`);
                return;
            }
            try {
                const dur = await probeVideoDurationSec(videoFile);
                if (dur > MAX_VIDEO_DURATION_SEC + VIDEO_DURATION_TOLERANCE_SEC) {
                    setMediaNotice(`⚠️ 短影片目前上限為 ${MAX_VIDEO_DURATION_SEC} 秒（這段約 ${Math.round(dur)} 秒），請先裁短再上傳。`);
                    return;
                }
                const nextVideo: PendingMediaAttachment = {
                    id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    kind: 'video',
                    file: videoFile,
                    previewUrl: URL.createObjectURL(videoFile),
                    mimeType: videoFile.type || 'video/mp4',
                    sizeBytes: videoFile.size,
                    durationSec: dur,
                };
                setPendingMedia((prev) => {
                    revokeMediaPreviews(prev);
                    return [nextVideo];
                });
                if (imageFiles.length > 0 || files.length > 1) {
                    setMediaNotice('已選擇短影片，單次僅分析 1 段短影片（含聲音）。');
                }
            } catch (err: any) {
                setMediaNotice(`⚠️ ${err?.message || '無法讀取影片資訊'}`);
            }
            return;
        }

        if (imageFiles.length === 0) {
            setMediaNotice('⚠️ 請選擇照片（JPG/PNG/WebP）或 15 秒內短影片（MP4/MOV/WebM）。');
            return;
        }

        setPendingMedia((prev) => {
            const existingImages = prev.filter((a) => a.kind === 'image');
            const hadVideo = prev.some((a) => a.kind === 'video');
            if (hadVideo) {
                revokeMediaPreviews(prev.filter((a) => a.kind === 'video'));
            }
            const remainingSlots = Math.max(0, MAX_IMAGES_PER_MESSAGE - (hadVideo ? 0 : existingImages.length));
            if (remainingSlots === 0) {
                setMediaNotice(`單次最多分析 ${MAX_IMAGES_PER_MESSAGE} 張照片，請先移除一張再新增。`);
                return existingImages;
            }
            const accepted = imageFiles.slice(0, remainingSlots).map((file, idx) => ({
                id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                kind: 'image' as const,
                file,
                previewUrl: URL.createObjectURL(file),
                mimeType: file.type || 'image/jpeg',
                sizeBytes: file.size,
            }));
            if (imageFiles.length > remainingSlots) {
                setMediaNotice(`已自動取前 ${MAX_IMAGES_PER_MESSAGE} 張照片（單次上限 ${MAX_IMAGES_PER_MESSAGE} 張）。`);
            }
            return [...(hadVideo ? [] : existingImages), ...accepted];
        });
    }, []);

    const handleRemovePendingMedia = useCallback((id: string) => {
        setPendingMedia((prev) => {
            const target = prev.find((item) => item.id === id);
            if (target) revokeMediaPreviews([target]);
            return prev.filter((item) => item.id !== id);
        });
    }, []);

    const handleSendMediaAnalysis = useCallback(async (rawText: string) => {
        const snapshot = pendingMediaRef.current;
        if (snapshot.length === 0 || isAnalyzingMedia) return;

        const keys = parseApiKeys(settings.apiKeys.gemini);
        if (keys.length === 0) {
            setMessages(prev => [...prev, {
                id: (Date.now() + 1).toString(),
                role: 'ai',
                text: '親愛的，要先到系統設定中填入 Gemini API Key 才能幫你分析照片或短影片喔 💜',
                timestamp: Date.now(),
            }]);
            openSettingsDrawer('settings');
            return;
        }

        const userQuestion = rawText.trim();
        const promptForAi = userQuestion || buildDefaultMediaPrompt(snapshot);
        const summaryTag = formatMediaSummaryTag(snapshot);
        const userDisplayText = userQuestion ? `${summaryTag}\n${userQuestion}` : summaryTag;

        // Immediately clear input & release preview UI while keeping File refs for this single analysis call
        setInput('');
        setMediaNotice(null);
        setShowSuggestions(false);
        setIsAnalyzingMedia(true);
        setPendingMedia([]);

        const loadingId = `media-loading-${Date.now()}`;
        setMessages(prev => [
            ...prev,
            { id: Date.now().toString(), role: 'user', text: userDisplayText, timestamp: Date.now() },
            { id: loadingId, role: 'ai', text: '📷 正在準備分析（原檔不儲存於本機）...', timestamp: Date.now(), isPartial: true },
        ]);

        try {
            const history = messages.slice(-16).filter(m => !m.isPartial).map(m => ({
                role: m.role === 'user' ? 'user' as const : 'model' as const,
                parts: [{ text: m.text }],
            }));
            const systemInstruction = buildSystemPrompt(userLocation, 'text', memoryStore, profiles, [], voiceConfigRef.current, assistantName, mapsPrefsRef.current.mode);
            const primaryModel = settings.geminiAnalysisModel || 'gemini-3.8-flash';

            const result = await analyzeEphemeralMediaWithGemini({
                rawKeys: settings.apiKeys.gemini,
                primaryModel,
                systemInstruction,
                history,
                userPrompt: promptForAi,
                attachments: snapshot,
                onStatus: (statusText) => {
                    setMessages(prev => prev.map(m => (m.id === loadingId ? { ...m, text: statusText } : m)));
                },
            });

            const privacyFooter = result.usedFilesApi
                ? result.remoteDeleted
                    ? '\n\n---\n_🔒 暫存短影片已於分析完成後立即刪除；本機亦未儲存原檔，僅保留上方文字供記憶參考。_'
                    : '\n\n---\n_🔒 本機未儲存原檔，僅保留上方文字（雲端暫存檔將由 Google 自動逾期清除）。_'
                : '\n\n---\n_🔒 本機與雲端皆未儲存原檔，僅保留上方文字供記憶參考。_';

            setMessages(prev => prev.map(m =>
                m.id === loadingId
                    ? { id: (Date.now() + 1).toString(), role: 'ai', text: `${result.reply}${privacyFooter}`, timestamp: Date.now() }
                    : m
            ));
        } catch (err: any) {
            setMessages(prev => prev.map(m =>
                m.id === loadingId
                    ? { id: (Date.now() + 1).toString(), role: 'ai', text: `哎呀，${err?.message || '媒體分析暫時失敗，請稍後再試'} 😢`, timestamp: Date.now() }
                    : m
            ));
        } finally {
            revokeMediaPreviews(snapshot);
            setIsAnalyzingMedia(false);
        }
    }, [assistantName, isAnalyzingMedia, memoryStore, messages, openSettingsDrawer, profiles, settings, userLocation, voiceConfig]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (pendingMediaRef.current.length > 0) {
            void handleSendMediaAnalysis(input);
            return;
        }
        sendTextMessage(input);
    };

    const formatTime = (ts: number) => {
        return new Date(ts).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
    };

    const isConnected = connectionState === ConnectionState.CONNECTED;
    const isConnecting = connectionState === ConnectionState.CONNECTING;
    const isActive = isConnected || isConnecting;

    return (
        <div className="flex-1 flex flex-col h-full overflow-hidden relative">
            {/* Background */}
            <div className="absolute inset-0 pointer-events-none z-0 opacity-30">
                <div className="absolute top-[-10%] left-[30%] w-[400px] h-[400px] bg-purple-600/15 rounded-full blur-[100px]"></div>
                <div className="absolute bottom-[-10%] right-[10%] w-[400px] h-[400px] bg-pink-600/10 rounded-full blur-[100px]"></div>
            </div>

            {/* Header — ultra-compact on mobile to maximize chat reading space; z-30 keeps dropdowns above chat messages */}
            <div className="shrink-0 relative px-3 sm:px-6 pt-[max(0.4rem,env(safe-area-inset-top))] sm:pt-[max(0.75rem,env(safe-area-inset-top))] pb-1.5 sm:pb-3 border-b border-zinc-200 dark:border-zinc-800/70 z-30 bg-surface/95 backdrop-blur-md">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                    <div className="flex items-center gap-2 min-w-0 shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                setShowMemoryPanel(false);
                                setShowLocationPanel(false);
                                setShowVoicePanel(false);
                                if (chatContainerRef.current) {
                                    chatContainerRef.current.scrollTo({ top: chatContainerRef.current.scrollHeight, behavior: 'smooth' });
                                }
                            }}
                            className="flex items-center gap-2 min-w-0 text-left rounded-xl p-0.5 -m-0.5 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50 transition-colors"
                            title="回到首頁對話畫面"
                            aria-label="回到首頁"
                        >
                            <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg text-base sm:text-lg shrink-0 ${isActive ? 'shadow-purple-500/50 animate-pulse' : 'shadow-purple-500/30'}`}>
                                🏠
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm sm:text-base font-bold text-content truncate leading-tight">{settings.appName || '小家人'}</h2>
                                <p className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-1 truncate leading-tight">
                                    <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${isConnected ? 'bg-green-500' : isConnecting ? 'bg-amber-400 animate-pulse' : 'bg-zinc-500 dark:bg-zinc-400'}`}></span>
                                    {isConnected ? '語音對話中...' : isConnecting ? '連線中...' : '點麥克風開始聊天'}
                                </p>
                            </div>
                        </button>
                        <span
                            className="px-1.5 py-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-800/80 border border-zinc-300/70 dark:border-zinc-700/80 text-[0.6875rem] font-mono text-zinc-600 dark:text-zinc-400 shrink-0 self-start mt-0.5 select-none"
                            aria-label={`目前版本 v${APP_VERSION}`}
                        >
                            v{APP_VERSION}
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap sm:justify-end min-w-0 pb-0.5 sm:pb-0 custom-scrollbar">
                        {/* Cooking Guard Button */}
                        {onOpenCookingGuard && (
                            <button
                                type="button"
                                onClick={onOpenCookingGuard}
                                className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all ${
                                    cookingGuard.alarmReason
                                        ? 'bg-red-600 text-white border border-red-400 animate-pulse font-bold'
                                        : cookingGuard.isRunning
                                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/50'
                                            : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-content'
                                }`}
                                title="開啟獨立的小灶神・煮食看火守護（六語系・家人錄音・GPS離家警示）"
                            >
                                <span>🔥</span>
                                <span>{cookingGuard.isRunning ? formatCountdown(cookingGuard.remainingSeconds) : '小灶神'}</span>
                            </button>
                        )}
                        {/* Memory Button */}
                        <button
                            onClick={() => {
                                setShowMemoryPanel(!showMemoryPanel);
                                setShowLocationPanel(false);
                                setShowVoicePanel(false);
                            }}
                            className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all ${
                                showMemoryPanel
                                    ? 'bg-purple-500/20 text-purple-800 dark:text-purple-200 border border-purple-500/40'
                                    : (memoryStore.memories.length > 0 || memoryStore.userNickname || memoryStore.attachedProfileIds.length > 0)
                                        ? 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 border border-indigo-500/35 hover:bg-indigo-500/25'
                                        : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-content'
                            }`}
                            title="設定小家人的長期記憶、前情提要與掛載知識庫"
                        >
                            <span>🧠</span>
                            <span>記憶</span>
                            {(memoryStore.memories.length + memoryStore.attachedProfileIds.length) > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-primary/20 text-primary text-xs font-mono">
                                    {memoryStore.memories.length + memoryStore.attachedProfileIds.length}
                                </span>
                            )}
                        </button>
                        {/* Location Button */}
                        <button
                            onClick={() => {
                                setShowLocationPanel(!showLocationPanel);
                                setShowMemoryPanel(false);
                                setShowVoicePanel(false);
                                if (!manualLocationInput && userLocation?.source === 'manual' && userLocation.label) {
                                    setManualLocationInput(userLocation.label);
                                }
                            }}
                            className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all max-w-[140px] ${
                                userLocation
                                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25'
                                    : showLocationPanel
                                        ? 'bg-purple-500/20 text-purple-800 dark:text-purple-200 border border-purple-500/40'
                                        : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-content'
                            }`}
                            title={userLocation ? `目前位置：${userLocation.label}` : '設定目前位置以便查詢附近與天氣資訊'}
                        >
                            <span>📍</span>
                            <span className="truncate">{userLocation ? (userLocation.shortLabel || userLocation.label.split(' ').slice(-1)[0]) : '位置'}</span>
                        </button>
                        {/* Voice Settings */}
                        <button
                            onClick={() => {
                                setShowVoicePanel(!showVoicePanel);
                                setShowLocationPanel(false);
                                setShowMemoryPanel(false);
                            }}
                            className={`px-2 py-1 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all ${showVoicePanel ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/40' : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-content'}`}
                            title="小家人聲音、性格與防打斷設定"
                            aria-label="語音與性格設定"
                        >
                            <span>🎙️</span>
                            <span className="hidden sm:inline">聲音設定</span>
                        </button>
                        {/* User Guide Button */}
                        <button
                            type="button"
                            onClick={() => openGuide('overview')}
                            className="px-2 py-1 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-content"
                            title="開啟圖文並茂操作說明與常見問題"
                            aria-label="操作說明"
                        >
                            <span>📖</span>
                            <span className="hidden sm:inline">說明</span>
                        </button>
                        {/* System & Knowledge Base Drawer Button */}
                        <button
                            type="button"
                            onClick={() => openSettingsDrawer('settings')}
                            className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 whitespace-nowrap transition-all ${
                                !settings.apiKeys.gemini.trim()
                                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/50 animate-pulse'
                                    : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-content'
                            }`}
                            title="開啟系統設定（API Key、麥克風、主題）與知識庫文件管理"
                            aria-label="系統與知識庫設定"
                        >
                            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                            <span className="hidden sm:inline">{!settings.apiKeys.gemini.trim() ? '設定 Key' : '系統'}</span>
                        </button>
                        {/* Export Conversation & New Chat */}
                        {messages.length > 0 && (
                            <>
                                <div className="relative shrink-0" data-export-menu>
                                    <button
                                        type="button"
                                        disabled={isSynthesizingExport}
                                        onClick={() => setExportMenuTarget((cur) => (cur === '__all__' ? null : '__all__'))}
                                        className="px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-700 hover:text-content shrink-0 whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-wait"
                                        title="由 AI 彙整歸納整段對話後匯出為 Word (.doc)、A4 PDF 或 Markdown"
                                    >
                                        {isSynthesizingExport ? '⏳' : '📄'} <span className="hidden sm:inline">{isSynthesizingExport ? '彙整中...' : 'AI彙整匯出'}</span><span className="sm:hidden">{isSynthesizingExport ? '彙整中' : '匯出'}</span>
                                    </button>
                                    {exportMenuTarget === '__all__' && (
                                        <div className="fixed sm:absolute right-3 sm:right-0 top-[5.5rem] sm:top-full mt-1.5 w-48 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 shadow-2xl p-1.5 z-50 space-y-0.5 text-xs">
                                            <p className="px-2 py-1 text-zinc-500 dark:text-zinc-400 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                                                ✨ AI 彙整歸納後匯出
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => void handleExportConversation('doc')}
                                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 text-content font-medium transition-colors"
                                            >
                                                📘 Word 報告 (.doc)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void handleExportConversation('pdf')}
                                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 text-content font-medium transition-colors"
                                            >
                                                📕 A4 列印／另存 PDF
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void handleExportConversation('md')}
                                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 text-content font-medium transition-colors"
                                            >
                                                📝 Markdown 報告 (.md)
                                            </button>
                                        </div>
                                    )}
                                </div>
                                <button
                                    onClick={async () => {
                                        const snapshot = [...messages];
                                        disconnectLive(true);
                                        if (memoryStore.autoExtractEnabled && snapshot.filter((m) => !m.isPartial).length >= 2) {
                                            void runMemoryExtraction(snapshot, false);
                                        }
                                        setMessages([]);
                                        saveFamilyChatHistory([]);
                                        setShowSuggestions(true);
                                    }}
                                    className="px-2 sm:px-2.5 py-1 sm:py-1.5 text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-700 hover:text-content shrink-0 whitespace-nowrap transition-colors"
                                    title="清空目前對話畫面（已啟用自動記憶時會保留重點與前情摘要）"
                                >
                                    🔄 <span className="hidden sm:inline">新對話</span><span className="sm:hidden">新</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* Persistent Cooking Guard Status Bar — single slim horizontal line even on narrow phones */}
                {cookingGuard.isRunning && (
                    <div className="mt-1.5 sm:mt-2.5 px-2.5 sm:px-3 py-1 sm:py-2 rounded-xl bg-amber-500/15 border border-amber-500/45 flex items-center justify-between gap-1.5 sm:gap-2 text-xs animate-fade-in">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <span className="animate-pulse shrink-0">🔥</span>
                            <span className="font-bold text-content truncate">
                                {cookingGuard.activeTask.label}
                            </span>
                            <span className="font-mono font-extrabold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                                {formatCountdown(cookingGuard.remainingSeconds)}
                            </span>
                            <span className="hidden sm:inline text-xs text-zinc-600 dark:text-zinc-400 shrink-0">
                                {cookingGuard.gpsStatus === 'active' ? '· GPS 守護中' : ''}
                            </span>
                        </div>
                        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => cookingGuard.handleExtendMinutes(5)}
                                className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-semibold text-amber-800 dark:text-amber-200 whitespace-nowrap"
                            >
                                +5<span className="hidden sm:inline">分</span>
                            </button>
                            <button
                                type="button"
                                onClick={cookingGuard.handleConfirmStoveOff}
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold whitespace-nowrap"
                            >
                                <span className="sm:hidden">關火</span>
                                <span className="hidden sm:inline">✅ 已關火</span>
                            </button>
                            {onOpenCookingGuard && (
                                <button
                                    type="button"
                                    onClick={onOpenCookingGuard}
                                    className="px-2 py-1 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content font-medium whitespace-nowrap"
                                >
                                    <span className="sm:hidden">開→</span>
                                    <span className="hidden sm:inline">開啟 →</span>
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {/* Memory Feedback Toast */}
                {memoryNotice && (
                    <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2 animate-fade-in">
                        <span>{memoryNotice}</span>
                        <button type="button" onClick={() => setMemoryNotice(null)} className="text-zinc-600 dark:text-zinc-400 hover:text-content">✕</button>
                    </div>
                )}

                {/* Long-Term Memory Management Panel */}
                {showMemoryPanel && (
                    <div
                        className="mt-3 p-3.5 bg-background/95 border border-zinc-300 dark:border-zinc-700/80 rounded-xl space-y-4 max-h-[65dvh] sm:max-h-[72dvh] overflow-y-auto overscroll-contain touch-pan-y pr-1 custom-scrollbar animate-fade-in-up"
                        style={{ WebkitOverflowScrolling: 'touch' }}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-zinc-800">
                            <div>
                                <span className="text-xs text-content font-bold">🧠 小家人的長期記憶庫</span>
                                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">儲存在本地瀏覽器，語音與文字對話皆會永久記住</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={isExtractingMemory || messages.filter((m) => !m.isPartial).length < 2}
                                    onClick={() => void runMemoryExtraction(messages, true)}
                                    className="px-2.5 py-1 text-xs font-medium rounded-lg bg-primary/15 text-primary border border-primary/35 hover:bg-primary/25 disabled:opacity-40 transition-colors"
                                    title="立即請 AI 從上方目前對話萃取值得長期記住的事實與摘要"
                                >
                                    {isExtractingMemory ? '✨ 整理中...' : '✨ 從目前對話整理記憶'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowMemoryPanel(false)}
                                    className="px-2.5 py-1 text-xs font-medium rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content shrink-0 transition-colors"
                                    aria-label="收合記憶面板回到首頁"
                                >
                                    🏠 回首頁
                                </button>
                            </div>
                        </div>

                        {/* Basic Nickname & Background Notes */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                                <label htmlFor="family-nickname" className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">希望小家人怎麼稱呼你</label>
                                <input
                                    id="family-nickname"
                                    type="text"
                                    value={memoryStore.userNickname}
                                    onChange={(e) => setMemoryStore((prev) => ({ ...prev, userNickname: e.target.value }))}
                                    onBlur={() => void syncMemoryToLiveSession(memoryStore)}
                                    placeholder="例：小明、老爸、媽媽"
                                    className="w-full bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content focus:outline-none focus:border-primary"
                                />
                            </div>
                            <div className="space-y-1 flex flex-col justify-end">
                                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer py-1.5">
                                    <input
                                        type="checkbox"
                                        checked={memoryStore.autoExtractEnabled}
                                        onChange={(e) => setMemoryStore((prev) => ({ ...prev, autoExtractEnabled: e.target.checked }))}
                                        className="accent-primary w-4 h-4 rounded"
                                    />
                                    <span>結束語音通話／開新對話時自動整理記憶與摘要</span>
                                </label>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label htmlFor="family-notes" className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">個人背景與常用備忘（自由填寫）</label>
                            <textarea
                                id="family-notes"
                                value={memoryStore.familyNotes}
                                onChange={(e) => setMemoryStore((prev) => ({ ...prev, familyNotes: e.target.value }))}
                                onBlur={() => void syncMemoryToLiveSession(memoryStore)}
                                rows={2}
                                placeholder="例：在台中上班，不吃牛肉與蝦蟹，喜歡簡短直接的回覆方式..."
                                className="w-full bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content focus:outline-none focus:border-primary resize-none leading-relaxed"
                            />
                        </div>

                        {/* Add New Structured Memory */}
                        <form onSubmit={handleAddManualMemory} className="space-y-1.5">
                            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">新增長期記憶條目</span>
                            <div className="flex flex-col sm:flex-row gap-1.5">
                                <select
                                    value={newMemoryCategory}
                                    onChange={(e) => setNewMemoryCategory(e.target.value as MemoryCategory)}
                                    aria-label="記憶分類"
                                    className="bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content focus:outline-none focus:border-primary shrink-0"
                                >
                                    {MEMORY_CATEGORIES.map((c) => (
                                        <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    value={newMemoryContent}
                                    onChange={(e) => setNewMemoryContent(e.target.value)}
                                    placeholder="輸入要讓小家人永遠記住的事..."
                                    className="flex-1 min-w-0 bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content focus:outline-none focus:border-primary"
                                />
                                <button
                                    type="submit"
                                    disabled={!newMemoryContent.trim()}
                                    className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 disabled:opacity-40 shrink-0"
                                >
                                    新增
                                </button>
                            </div>
                        </form>

                        {/* Memories List */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">已記住的條目 ({memoryStore.memories.length})</span>
                                {memoryStore.memories.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (confirm('確定要清空所有長期記憶條目嗎？')) {
                                                const nextStore: FamilyMemoryStore = { ...memoryStoreRef.current, memories: [] };
                                                memoryStoreRef.current = nextStore;
                                                setMemoryStore(nextStore);
                                                void syncMemoryToLiveSession(nextStore);
                                            }
                                        }}
                                        className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-red-500"
                                    >
                                        全部清除
                                    </button>
                                )}
                            </div>
                            {memoryStore.memories.length === 0 ? (
                                <p className="text-xs text-zinc-600 dark:text-zinc-400 italic py-2 text-center border border-dashed border-zinc-300 dark:border-zinc-800 rounded-lg">
                                    尚未記錄條目，可在上方手動新增，或點選對話氣泡上的「📌 記住」加入
                                </p>
                            ) : (
                                <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                                    {memoryStore.memories.map((item) => (
                                        <div key={item.id} className="flex items-start justify-between gap-2 p-2 rounded-lg bg-surface/90 border border-zinc-200 dark:border-zinc-800">
                                            {editingMemoryId === item.id ? (
                                                <div className="flex-1 flex gap-1.5">
                                                    <input
                                                        type="text"
                                                        value={editingMemoryText}
                                                        onChange={(e) => setEditingMemoryText(e.target.value)}
                                                        className="flex-1 bg-background border border-primary rounded px-2 py-1 text-xs text-content outline-none"
                                                        autoFocus
                                                    />
                                                    <button type="button" onClick={() => void handleSaveEditMemory(item.id)} className="px-2 py-1 text-xs bg-primary text-white rounded">儲存</button>
                                                    <button type="button" onClick={() => setEditingMemoryId(null)} className="px-2 py-1 text-xs text-zinc-600 dark:text-zinc-400">取消</button>
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="min-w-0 flex-1 space-y-0.5">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span className="text-xs px-1.5 py-0.2 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                                                                {getCategoryLabel(item.category)}
                                                            </span>
                                                            <span className="text-xs text-zinc-600 dark:text-zinc-400">
                                                                {item.source === 'pin' ? '📌 釘選' : item.source === 'auto' ? '✨ 自動萃取' : '✏️ 手動'}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-content leading-relaxed break-words">{item.content}</p>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingMemoryId(item.id);
                                                                setEditingMemoryText(item.content);
                                                            }}
                                                            className="p-1 text-zinc-600 dark:text-zinc-400 hover:text-primary rounded"
                                                            title="編輯"
                                                            aria-label="編輯記憶"
                                                        >
                                                            ✏️
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteMemoryItem(item.id)}
                                                            className="p-1 text-zinc-600 dark:text-zinc-400 hover:text-red-500 rounded"
                                                            title="刪除"
                                                            aria-label="刪除記憶"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Episode Summaries */}
                        {memoryStore.episodes.length > 0 && (
                            <div className="space-y-1.5">
                                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">💬 最近對話前情提要 ({memoryStore.episodes.length})</span>
                                <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar pr-1">
                                    {memoryStore.episodes.map((ep) => (
                                        <div key={ep.id} className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface/70 border border-zinc-200 dark:border-zinc-800 text-xs">
                                            <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                                <span className="font-mono text-zinc-500 dark:text-zinc-400 mr-1.5">[{ep.dateStr}]</span>
                                                {ep.summary}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const nextStore: FamilyMemoryStore = {
                                                        ...memoryStoreRef.current,
                                                        episodes: memoryStoreRef.current.episodes.filter((e) => e.id !== ep.id),
                                                    };
                                                    memoryStoreRef.current = nextStore;
                                                    setMemoryStore(nextStore);
                                                    void syncMemoryToLiveSession(nextStore);
                                                }}
                                                className="text-zinc-500 hover:text-red-500 shrink-0"
                                                title="移除此摘要"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Attach Knowledge Base Profiles */}
                        <div className="space-y-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">📂 掛載「知識庫管理」文件供小家人參考</span>
                                <button
                                    type="button"
                                    onClick={() => openSettingsDrawer('profiles')}
                                    className="text-xs text-purple-600 dark:text-purple-300 hover:underline font-medium shrink-0"
                                >
                                    管理／上傳文件 →
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {profiles.map((p) => {
                                    const isAttached = memoryStore.attachedProfileIds.includes(p.id);
                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => void handleToggleAttachedProfile(p.id)}
                                            className={`px-2.5 py-1 rounded-lg border text-xs transition-all flex items-center gap-1.5 ${
                                                isAttached
                                                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-800 dark:text-emerald-200 font-semibold'
                                                    : 'bg-surface border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-primary/50'
                                            }`}
                                        >
                                            <span>{isAttached ? '✅' : '➕'}</span>
                                            <span>{p.name}</span>
                                            <span className="text-zinc-500 dark:text-zinc-400 font-mono">({p.documents.length}檔)</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Export / Import Backup */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                            <span className="text-xs text-zinc-600 dark:text-zinc-400">
                                跨裝置延續記憶、對話與聲音偏好（<strong className="text-emerald-600 dark:text-emerald-400">不含 API Key</strong>）
                            </span>
                            <div className="flex items-center gap-2">
                                <input
                                    ref={importFileRef}
                                    type="file"
                                    accept=".json,application/json"
                                    onChange={handleImportMemoryFile}
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    onClick={() => importFileRef.current?.click()}
                                    className="px-2.5 py-1 rounded-lg bg-surface border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-content hover:border-primary transition-colors"
                                >
                                    📤 匯入記憶
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExportMemory}
                                    className="px-2.5 py-1 rounded-lg bg-surface border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-content hover:border-primary transition-colors"
                                >
                                    📥 匯出備份
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Location Panel */}
                {showLocationPanel && (
                    <div
                        className="mt-3 p-3.5 bg-background/90 border border-zinc-300 dark:border-zinc-700/70 rounded-xl space-y-2.5 max-h-[65dvh] sm:max-h-[72dvh] overflow-y-auto overscroll-contain touch-pan-y pr-1 custom-scrollbar animate-fade-in-up"
                        style={{ WebkitOverflowScrolling: 'touch' }}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-content font-semibold">📍 位置與在地網路查詢設定</span>
                            <div className="flex items-center gap-2 shrink-0">
                                {userLocation && (
                                    <button
                                        onClick={handleClearLocation}
                                        className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-red-500 transition-colors"
                                    >
                                        清除位置
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setShowLocationPanel(false)}
                                    className="px-2.5 py-1 text-xs font-medium rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
                                    aria-label="收合位置面板回到首頁"
                                >
                                    🏠 回首頁
                                </button>
                            </div>
                        </div>
                        {userLocation && (
                            <div className="space-y-1.5">
                                <div className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                                    <span className="truncate">
                                        目前位置：<strong>{userLocation.label}</strong>
                                        {userLocation.streetLabel && !userLocation.label.includes('（') && userLocation.streetLabel.includes('（')
                                            ? ` ${userLocation.streetLabel.slice(userLocation.streetLabel.indexOf('（'))}`
                                            : ''}
                                        {userLocation.latitude !== undefined && userLocation.longitude !== undefined
                                            ? ` (${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)})`
                                            : ''}
                                    </span>
                                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                                        {userLocation.source === 'gps'
                                            ? `GPS${userLocation.accuracy !== undefined ? ` ±${userLocation.accuracy}m` : ''}`
                                            : userLocation.source === 'ip'
                                              ? '網路定位'
                                              : '手動'}
                                    </span>
                                </div>
                                {userLocation.notice && (
                                    <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed px-0.5">
                                        ⚠️ {userLocation.notice}
                                    </p>
                                )}
                            </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                            <button
                                type="button"
                                onClick={handleDetectLocation}
                                disabled={isLocating}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-800 dark:text-purple-200 border border-purple-500/40 transition-colors disabled:opacity-50 shrink-0"
                            >
                                {isLocating ? '📡 定位與校正中...' : '📡 自動抓取目前位置'}
                            </button>
                            <form onSubmit={handleSaveManualLocation} className="flex-1 flex gap-1.5">
                                <input
                                    type="text"
                                    value={manualLocationInput}
                                    onChange={(e) => setManualLocationInput(e.target.value)}
                                    placeholder="輸入路名或地標更精準（如：板橋車站、板橋文化路一段）"
                                    className="flex-1 min-w-0 bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content focus:outline-none focus:border-purple-500 placeholder:text-zinc-500 dark:placeholder:text-zinc-400"
                                />
                                <button
                                    type="submit"
                                    disabled={!manualLocationInput.trim() || isLocating}
                                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content border border-zinc-300 dark:border-zinc-700 disabled:opacity-40 shrink-0"
                                >
                                    套用
                                </button>
                            </form>
                        </div>
                        {/* Quick region selection chips */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-xs text-zinc-600 dark:text-zinc-400">快速選取：</span>
                            {TAIWAN_QUICK_LOCATIONS.map((city) => {
                                const active = userLocation?.label === city;
                                return (
                                    <button
                                        key={city}
                                        type="button"
                                        disabled={isLocating}
                                        onClick={() => void applyQuickOrManualLocation(city)}
                                        className={`px-2 py-0.5 rounded-md text-xs border transition-colors ${
                                            active
                                                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                                                : 'bg-surface dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-purple-500/50'
                                        }`}
                                    >
                                        {city}
                                    </button>
                                );
                            })}
                        </div>
                        {locationError && (
                            <p role="alert" className="text-xs text-red-600 dark:text-red-400">{locationError}</p>
                        )}
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                            ✨ 開啟位置後，問小家人「附近美食」「今天天氣」「怎麼去…」會自動結合位置與 Google 搜尋查最新資料
                        </p>

                        {/* Google Maps & Real-world Reference Photos Settings */}
                        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                            <p className="text-xs font-semibold text-content">🗺️ Google 地圖導航與實景照設定</p>
                            <div className="flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setMapsPrefs((prev) => ({ ...prev, mode: 'auto_buttons' }))}
                                    className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                                        mapsPrefs.mode === 'auto_buttons'
                                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-800 dark:text-emerald-200 font-semibold'
                                            : 'bg-surface border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/40'
                                    }`}
                                >
                                    自動偵測地址（預設）
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMapsPrefs((prev) => ({ ...prev, mode: 'with_voice_tool' }))}
                                    className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                                        mapsPrefs.mode === 'with_voice_tool'
                                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-800 dark:text-emerald-200 font-semibold'
                                            : 'bg-surface border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/40'
                                    }`}
                                >
                                    自動偵測 ＋ 語音「導航去…」工具
                                </button>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug">
                                ※ 偵測到台灣地址時自動附上「地圖／實景照」「導航」「Google 圖片」按鈕（免金鑰、手機直開 App）。切換語音導航模式後重連麥克風即生效。
                            </p>
                            <label className="flex items-start gap-2 pt-1 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={mapsPrefs.enableWikimediaRef}
                                    onChange={(e) => setMapsPrefs((prev) => ({ ...prev, enableWikimediaRef: e.target.checked }))}
                                    className="accent-emerald-500 mt-0.5 shrink-0"
                                />
                                <span>
                                    啟用進階百科參考圖（<strong>Wikimedia Commons</strong> 免費圖庫，適用於地標、動植物、歷史，自動標註作者與授權）
                                </span>
                            </label>
                        </div>
                    </div>
                )}

                {/* Voice & Persona Selection Panel */}
                {showVoicePanel && (
                    <div
                        className="mt-3 p-3.5 pb-4 bg-background/90 border border-zinc-300 dark:border-zinc-700/70 rounded-xl space-y-3.5 max-h-[68dvh] sm:max-h-[75dvh] overflow-y-auto overscroll-contain touch-pan-y pr-1 custom-scrollbar animate-fade-in-up"
                        style={{ WebkitOverflowScrolling: 'touch' }}
                    >
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                    🎙️ Gemini AI 語音角色 (30 種)
                                    {findVoiceOption(selectedVoice)?.style ? ` · 目前：${selectedVoice} (${findVoiceOption(selectedVoice)?.style})` : ''}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                    {isConnected && (
                                        <span className="text-xs text-amber-700 dark:text-amber-300">⚠️ 需重新連線才能切換語音</span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setShowVoicePanel(false)}
                                        className="px-2.5 py-1 text-xs font-medium rounded-lg bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
                                        aria-label="收合聲音設定回到首頁"
                                    >
                                        🏠 回首頁
                                    </button>
                                </div>
                            </div>
                            <VoicePickerGrid
                                selectedVoice={selectedVoice}
                                onSelect={(voice) => updateVoiceConfig({ voiceName: voice })}
                                accent="purple"
                                columnsClass="grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
                                maxHeightClass=""
                            />
                        </div>

                        {/* Persona & Tone Presets */}
                        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">🎭 小家人說話性格／角色風格</span>
                                <span className="text-xs text-zinc-500 dark:text-zinc-400">文字與語音同步套用</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                {XIAOJIAREN_PERSONAS.map((p) => {
                                    const active = voiceConfig.personaId === p.id;
                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => updateVoiceConfig({ personaId: p.id })}
                                            title={p.description}
                                            className={`flex items-start gap-2 px-2.5 py-2 rounded-lg border transition-all text-left ${
                                                active
                                                    ? 'bg-purple-500/20 border-purple-500/60 text-purple-900 dark:text-purple-200 font-semibold'
                                                    : 'bg-surface dark:bg-zinc-800/50 border-zinc-300 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600'
                                            }`}
                                        >
                                            <span className="text-sm shrink-0">{p.icon}</span>
                                            <div className="min-w-0">
                                                <p className="text-xs font-medium truncate">{p.label}</p>
                                                <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-1">{p.description}</p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            {/* Recommended voice pairing hint for the active role */}
                            {(() => {
                                const activePersona = XIAOJIAREN_PERSONAS.find((p) => p.id === voiceConfig.personaId) || XIAOJIAREN_PERSONAS[0];
                                const recVoice = findVoiceOption(activePersona.recommendedVoice);
                                if (!recVoice) return null;
                                const isMatched = selectedVoice === recVoice.name;
                                return (
                                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-purple-500/10 border border-purple-500/30 text-xs">
                                        <span className="text-zinc-700 dark:text-zinc-300">
                                            🎯 <strong>{activePersona.label}</strong> 推薦聲線：
                                            <strong className="text-purple-700 dark:text-purple-200 ml-1">{recVoice.name}</strong>
                                            <span className="text-zinc-500 dark:text-zinc-400">（{recVoice.gender}・{recVoice.style}）</span>
                                        </span>
                                        {isMatched ? (
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold shrink-0">
                                                ✓ 已套用
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => updateVoiceConfig({ voiceName: recVoice.name })}
                                                className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold shrink-0 transition-colors"
                                            >
                                                一鍵套用推薦聲線
                                            </button>
                                        )}
                                    </div>
                                );
                            })()}
                            <div className="space-y-1.5 pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
                                <label htmlFor="assistant-nickname-panel" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
                                    🏷️ 自訂小家人的暱稱（AI 名字）
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        id="assistant-nickname-panel"
                                        type="text"
                                        value={nicknameDraft}
                                        onChange={(e) => setNicknameDraft(e.target.value)}
                                        onCompositionStart={() => { isComposingNicknameRef.current = true; }}
                                        onCompositionEnd={(e) => {
                                            isComposingNicknameRef.current = false;
                                            setNicknameDraft(e.currentTarget.value);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && !isComposingNicknameRef.current) {
                                                e.preventDefault();
                                                commitAssistantNickname();
                                            }
                                        }}
                                        onBlur={() => {
                                            if (!isComposingNicknameRef.current) {
                                                commitAssistantNickname();
                                            }
                                        }}
                                        placeholder="例：小寶、阿福、小管家（預設：小家人）"
                                        className="flex-1 min-w-0 bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-content placeholder:text-zinc-500 focus:outline-none focus:border-purple-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={commitAssistantNickname}
                                        className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shrink-0 transition-colors"
                                    >
                                        儲存
                                    </button>
                                </div>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    輸入後按「儲存」或 Enter 立即套用於標題、對話稱呼與 AI 自我介紹（通話中將自動重連套用）。
                                </p>
                            </div>

                            <input
                                type="text"
                                value={voiceConfig.customStyleNote}
                                onChange={(e) => updateVoiceConfig({ customStyleNote: e.target.value })}
                                placeholder="自訂稱呼或語氣備註（選填，例：稱呼我小明、語氣像老朋友）"
                                className="w-full bg-surface dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-content placeholder:text-zinc-500 focus:outline-none focus:border-purple-500"
                            />
                            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface/80 dark:bg-zinc-900/70 border border-zinc-300 dark:border-zinc-700/80 cursor-pointer">
                                <span className="text-xs text-content">
                                    🇹🇼 <strong>國台語混合理解</strong>
                                    <span className="text-xs text-zinc-600 dark:text-zinc-400 ml-1.5">（說話常夾雜台語時開啟）</span>
                                </span>
                                <input
                                    type="checkbox"
                                    checked={voiceConfig.understandTaigiMix === true}
                                    onChange={(e) => updateVoiceConfig({ understandTaigiMix: e.target.checked })}
                                    className="w-4 h-4 accent-purple-600 cursor-pointer"
                                />
                            </label>

                            {/* Anti-interruption & Ambient Noise Shield */}
                            <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">🗣️ 說話結束偵測（短句快答 vs 長話專講）</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => updateVoiceConfig({ turnDetectMode: 'auto', turnDetectDefaultV3: true })}
                                        className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                                            (voiceConfig.turnDetectMode ?? 'auto') === 'auto'
                                                ? 'bg-purple-500/20 border-purple-500/60 text-purple-900 dark:text-purple-200 font-semibold'
                                                : 'bg-surface dark:bg-zinc-800/50 border-zinc-300 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-300'
                                        }`}
                                    >
                                        <p className="text-xs">🎙️ 自動聽說完（預設・日常聊天）</p>
                                        <p className="text-xs text-zinc-600 dark:text-zinc-400">講完停頓約 0.7 秒自動回應</p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateVoiceConfig({ turnDetectMode: 'manual', turnDetectDefaultV3: true })}
                                        className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                                            (voiceConfig.turnDetectMode ?? 'auto') === 'manual'
                                                ? 'bg-purple-500/20 border-purple-500/60 text-purple-900 dark:text-purple-200 font-semibold'
                                                : 'bg-surface dark:bg-zinc-800/50 border-zinc-300 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-300'
                                        }`}
                                    >
                                        <p className="text-xs">✋ 長話專講（手動點說完了）</p>
                                        <p className="text-xs text-zinc-600 dark:text-zinc-400">講再長、邊想邊停都不搶話，按「說完了」才回答</p>
                                    </button>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1">
                                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">🛡️ 防打斷與抗噪保護</span>
                                    <span className="text-xs text-zinc-500 dark:text-zinc-400">講故事／環境吵雜建議開啟</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => updateVoiceConfig({ antiInterruptMode: 'finish_speaking' })}
                                        className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                                            (voiceConfig.antiInterruptMode ?? 'finish_speaking') === 'finish_speaking'
                                                ? 'bg-purple-500/20 border-purple-500/60 text-purple-900 dark:text-purple-200 font-semibold'
                                                : 'bg-surface dark:bg-zinc-800/50 border-zinc-300 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-300'
                                        }`}
                                    >
                                        <p className="text-xs">🛡️ 完整講完模式（推薦）</p>
                                        <p className="text-xs text-zinc-600 dark:text-zinc-400">小家人說話時不聽環境音，故事講完不中斷</p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateVoiceConfig({ antiInterruptMode: 'allow_barge_in' })}
                                        className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                                            voiceConfig.antiInterruptMode === 'allow_barge_in'
                                                ? 'bg-purple-500/20 border-purple-500/60 text-purple-900 dark:text-purple-200 font-semibold'
                                                : 'bg-surface dark:bg-zinc-800/50 border-zinc-300 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-300'
                                        }`}
                                    >
                                        <p className="text-xs">⚡ 隨時可插話模式</p>
                                        <p className="text-xs text-zinc-600 dark:text-zinc-400">靠近麥克風連續大聲說話約 0.5 秒可打斷</p>
                                    </button>
                                </div>
                                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface/80 dark:bg-zinc-900/70 border border-zinc-300 dark:border-zinc-700/80 cursor-pointer">
                                    <span className="text-xs text-content">
                                        🔇 <strong>環境抗噪＋換氣停頓緩衝</strong>
                                        <span className="text-xs text-zinc-600 dark:text-zinc-400 ml-1.5">（過濾雜音、約 0.6 秒換氣緩衝同時兼顧快速回應）</span>
                                    </span>
                                    <input
                                        type="checkbox"
                                        checked={voiceConfig.ambientNoiseShield !== false}
                                        onChange={(e) => updateVoiceConfig({ ambientNoiseShield: e.target.checked })}
                                        className="w-4 h-4 accent-purple-600 cursor-pointer"
                                    />
                                </label>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    💡 若對話進行中切換防打斷／抗噪模式，重新按一次下方麥克風重連後即會套用最新伺服器偵測設定。
                                </p>
                            </div>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">✨ 已自動記憶您的語音與角色風格偏好</p>
                    </div>
                )}
            </div>

            {/* Chat Messages */}
            <div ref={chatContainerRef} className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3 sm:py-4 space-y-4 custom-scrollbar z-10">
                {messages.length === 0 && showSuggestions ? (
                    <div className="min-h-full flex flex-col items-center">
                        <div className="my-auto w-full flex flex-col items-center gap-3.5 sm:gap-5 py-2 sm:py-4">
                        {/* Hero Section */}
                        <div className="relative mt-2 sm:mt-3">
                            <div className={`w-20 h-20 sm:w-28 sm:h-28 rounded-full bg-gradient-to-br from-purple-500/20 to-pink-500/20 border-2 ${isActive ? 'border-purple-400 animate-pulse' : 'border-purple-500/40'} flex items-center justify-center text-4xl sm:text-5xl transition-all`}>
                                🏠
                            </div>
                            {/* Decorative rings */}
                            <div className="absolute inset-[-6px] sm:inset-[-8px] rounded-full border border-purple-500/15 animate-ping" style={{animationDuration: '3s'}}></div>
                            <div className="absolute inset-[-12px] sm:inset-[-16px] rounded-full border border-purple-500/10" style={{animationDuration: '4s'}}></div>
                        </div>

                        <div className="text-center space-y-1 px-1">
                            <p className="text-content text-base font-semibold leading-snug">
                                {(() => {
                                    const hr = new Date().getHours();
                                    const namePart = memoryStore.userNickname ? `${memoryStore.userNickname}，` : '';
                                    if (hr >= 5 && hr < 11) return `${namePart}早安呀！今天出門或開工前吃早餐了嗎？☀️`;
                                    if (hr >= 11 && hr < 14) return `${namePart}午安～忙了一早上，吃飽休息一下吧 🍱`;
                                    if (hr >= 14 && hr < 18) return `${namePart}下午好！忙的話別忘了喝口水喘口氣 ☕`;
                                    if (hr >= 18 && hr < 23) return `${namePart}晚安～忙完一天了嗎？我在這陪你聊聊 💜`;
                                    return `${namePart}這麼晚還沒睡呀？先放輕鬆歇一下吧 🌙`;
                                })()}
                            </p>
                            <p className="text-zinc-600 dark:text-zinc-300 text-xs">按下方的麥克風按鈕，像打電話一樣聊聊吧！</p>
                            <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                                {settings.apiKeys.gemini.trim()
                                    ? '也可以直接打字，或點上方「🧠 記憶」「📍 位置」「🎙️ 聲音設定」自訂體驗'
                                    : '首次使用請先點右上方「⚙️ 設定 Key」填入 Gemini API Key 並管理知識庫'}
                            </p>
                        </div>

                        {/* Quick Suggestions */}
                        <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 mt-0.5 max-w-md">
                            {[
                                '這裡今天天氣如何？',
                                '附近有什麼推薦美食？',
                                '幫我查最新新聞',
                                '今天好累，陪我聊聊',
                            ].map(q => (
                                <button
                                    key={q}
                                    onClick={() => sendTextMessage(q)}
                                    className="px-3 sm:px-3.5 py-1.5 text-xs font-medium bg-purple-500/15 text-purple-800 dark:text-purple-200 rounded-full border border-purple-500/30 hover:bg-purple-500/25 transition-colors"
                                >
                                    {q}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => openSettingsDrawer('profiles')}
                                className="px-3 sm:px-3.5 py-1.5 text-xs font-medium bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 rounded-full border border-indigo-500/35 hover:bg-indigo-500/25 transition-colors"
                            >
                                📂 知識庫文件管理
                            </button>
                            <button
                                type="button"
                                onClick={() => openOnboarding()}
                                className="px-3 sm:px-3.5 py-1.5 text-xs font-medium bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 rounded-full border border-emerald-500/35 hover:bg-emerald-500/25 transition-colors"
                            >
                                🧭 新手設定精靈
                            </button>
                            <button
                                type="button"
                                onClick={() => openGuide('overview')}
                                className="px-3 sm:px-3.5 py-1.5 text-xs font-medium bg-blue-500/15 text-blue-800 dark:text-blue-200 rounded-full border border-blue-500/35 hover:bg-blue-500/25 transition-colors"
                            >
                                📖 圖文操作說明
                            </button>
                        </div>
                        </div>
                    </div>
                ) : (
                    <>
                        {messages.map(msg => (
                            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} ${exportMenuTarget === msg.id ? 'relative z-20' : ''} animate-fade-in-up`}>
                                {msg.role === 'ai' && (
                                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-xs shrink-0 mr-2 mt-1 shadow-md">
                                        🏠
                                    </div>
                                )}
                                <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
                                    msg.role === 'user'
                                        ? 'bg-purple-600/20 dark:bg-purple-600/30 border border-purple-500/35 text-content rounded-br-md'
                                        : 'bg-surface/95 dark:bg-zinc-800/85 border border-zinc-200 dark:border-zinc-700/60 text-content rounded-bl-md'
                                } ${msg.isPartial ? 'opacity-80' : ''}`}>
                                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                                    {/* Explicit voice/text Google Maps action cards (mode: with_voice_tool) */}
                                    {msg.mapTargets && msg.mapTargets.length > 0 && (
                                        <div className="mt-2.5 space-y-1.5">
                                            {msg.mapTargets.map((target, idx) => (
                                                <div
                                                    key={`${target.query}-${idx}`}
                                                    className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/40 space-y-2"
                                                >
                                                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 truncate">
                                                        📍 {target.label || target.query}
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        <a
                                                            href={buildGoogleMapsDirectionsUrl(target.query, userLocation || undefined)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                                                        >
                                                            🧭 導航去這裡
                                                        </a>
                                                        <a
                                                            href={buildGoogleMapsSearchUrl(target.query)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="px-3 py-1.5 rounded-lg bg-surface hover:bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-medium transition-colors"
                                                        >
                                                            🗺️ 地圖／實景照
                                                        </a>
                                                        <a
                                                            href={buildGoogleImageSearchUrl(target.query)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="px-3 py-1.5 rounded-lg bg-surface hover:bg-blue-500/15 border border-blue-500/40 text-blue-700 dark:text-blue-300 text-xs font-medium transition-colors"
                                                        >
                                                            🖼️ 查 Google 圖片
                                                        </a>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {/* Auto-detected Taiwanese addresses -> zero-cost Maps / Directions / Real Photos buttons */}
                                    {msg.role === 'ai' && !msg.isPartial && (() => {
                                        const addresses = extractTaiwanAddresses(msg.text);
                                        if (addresses.length === 0) return null;
                                        return (
                                            <div className="mt-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-700/60 space-y-1.5">
                                                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                                    🗺️ 偵測到地址・一鍵開啟地圖與實景照：
                                                </p>
                                                <div className="space-y-1.5">
                                                    {addresses.map((addr) => (
                                                        <div
                                                            key={addr}
                                                            className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-background/80 dark:bg-zinc-900/75 border border-emerald-500/25"
                                                        >
                                                            <span className="text-xs text-content font-medium mr-1 break-all">
                                                                📍 {addr}
                                                            </span>
                                                            <a
                                                                href={buildGoogleMapsSearchUrl(addr)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-medium shrink-0"
                                                            >
                                                                🗺️ 地圖／實景照
                                                            </a>
                                                            <a
                                                                href={buildGoogleMapsDirectionsUrl(addr, userLocation || undefined)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-medium shrink-0"
                                                            >
                                                                🧭 導航
                                                            </a>
                                                            <a
                                                                href={buildGoogleImageSearchUrl(addr)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="px-2 py-0.5 rounded-md bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-700 dark:text-blue-300 text-xs font-medium shrink-0"
                                                            >
                                                                🖼️ 圖片
                                                            </a>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })()}
                                    {/* Optional Wikimedia Commons free-license reference photos */}
                                    {msg.role === 'ai' && !msg.isPartial && mapsPrefs.enableWikimediaRef && wikiPhotosByMsg[msg.id]?.items && wikiPhotosByMsg[msg.id]!.items!.length > 0 && (
                                        <div className="mt-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-700/60 space-y-2">
                                            <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
                                                📚 維基共享資源（Wikimedia Commons）參考圖：
                                            </p>
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                {wikiPhotosByMsg[msg.id]!.items!.map((photo) => (
                                                    <a
                                                        key={photo.pageId}
                                                        href={photo.pageUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-background hover:border-blue-500/60 transition-colors flex flex-col"
                                                    >
                                                        <img
                                                            src={photo.thumbUrl}
                                                            alt={photo.title}
                                                            loading="lazy"
                                                            className="w-full h-24 object-cover"
                                                        />
                                                        <div className="p-1.5 space-y-0.5">
                                                            <p className="text-[0.6875rem] font-semibold text-content truncate">{photo.title}</p>
                                                            <p className="text-[0.6875rem] text-zinc-500 dark:text-zinc-400 truncate">
                                                                {photo.artist} · {photo.license}
                                                            </p>
                                                        </div>
                                                    </a>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    {msg.role === 'ai' && !msg.isPartial && mapsPrefs.enableWikimediaRef && wikiPhotosByMsg[msg.id]?.error && (
                                        <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
                                            ⚠️ {wikiPhotosByMsg[msg.id]!.error}
                                        </p>
                                    )}
                                    {msg.sources && msg.sources.length > 0 && (
                                        <div className="mt-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-700/60 space-y-1.5">
                                            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">🔎 網路參考來源：</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {msg.sources.filter((src) => isSafeHttpUrl(src.uri)).map((src, idx) => (
                                                    <a
                                                        key={`${src.uri}-${idx}`}
                                                        href={src.uri}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-xs px-2.5 py-0.5 rounded-md bg-background/80 dark:bg-zinc-900/80 border border-zinc-300 dark:border-zinc-700 text-purple-700 dark:text-purple-300 hover:border-purple-500/50 truncate max-w-[220px]"
                                                        title={src.title}
                                                    >
                                                        {src.title} ↗
                                                    </a>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <div className={`flex items-center gap-2 mt-1.5 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                                        <span className={`text-xs ${msg.role === 'user' ? 'text-purple-700 dark:text-purple-300' : 'text-zinc-600 dark:text-zinc-400'}`}>
                                            {msg.isPartial ? '...' : formatTime(msg.timestamp)}
                                        </span>
                                        {msg.role === 'user' && !msg.isPartial && (
                                            <span className="text-xs text-purple-700 dark:text-purple-300" aria-hidden="true">🎤</span>
                                        )}
                                        {!msg.isPartial && msg.text.trim() && (
                                            <button
                                                type="button"
                                                onClick={() => void handlePinMessageMemory(msg)}
                                                className={`text-xs px-1.5 py-0.5 rounded transition-colors ${
                                                    pinnedIds[msg.id]
                                                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
                                                        : 'text-zinc-500 dark:text-zinc-400 hover:text-primary hover:bg-primary/10'
                                                }`}
                                                title="把這段重點存入小家人的長期記憶"
                                            >
                                                {pinnedIds[msg.id] ? '📌 已記住' : '📌 記住'}
                                            </button>
                                        )}
                                        {msg.role === 'ai' && !msg.isPartial && msg.text.trim() && (
                                            <div className="relative" data-export-menu>
                                                <button
                                                    type="button"
                                                    disabled={isSynthesizingExport}
                                                    onClick={() => setExportMenuTarget((cur) => (cur === msg.id ? null : msg.id))}
                                                    className="text-xs px-1.5 py-0.5 rounded text-zinc-500 dark:text-zinc-400 hover:text-purple-600 dark:hover:text-purple-300 hover:bg-purple-500/10 transition-colors disabled:opacity-50"
                                                    title="由 AI 去蕪存菁歸納後匯出成 Word (.doc)、A4 PDF 或 Markdown"
                                                >
                                                    {isSynthesizingExport ? '⏳ 彙整中' : '📄 彙整匯出'}
                                                </button>
                                                {exportMenuTarget === msg.id && (
                                                    <div className="absolute left-0 bottom-full mb-1 w-44 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 shadow-2xl p-1 z-50 space-y-0.5 text-xs">
                                                        <p className="px-2 py-1 text-zinc-500 dark:text-zinc-400 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                                                            ✨ AI 整理後匯出
                                                        </p>
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleExportSingleMessage(msg, 'doc')}
                                                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 text-content font-medium transition-colors"
                                                        >
                                                            📘 Word (.doc)
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleExportSingleMessage(msg, 'pdf')}
                                                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 text-content font-medium transition-colors"
                                                        >
                                                            📕 列印／存 PDF
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleExportSingleMessage(msg, 'md')}
                                                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-purple-500/15 text-content font-medium transition-colors"
                                                        >
                                                            📝 Markdown (.md)
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        {msg.role === 'ai' && !msg.isPartial && mapsPrefs.enableWikimediaRef && msg.text.trim() && (
                                            <button
                                                type="button"
                                                disabled={wikiPhotosByMsg[msg.id]?.loading}
                                                onClick={() => {
                                                    const defaultQuery =
                                                        msg.mapTargets?.[0]?.query ||
                                                        extractTaiwanAddresses(msg.text)[0] ||
                                                        msg.text.replace(/[\n\r]+/g, ' ').trim().slice(0, 24);
                                                    const query = window.prompt('要搜尋哪個地標／動植物／主題的維基百科免費參考圖？', defaultQuery)?.trim();
                                                    if (!query) return;
                                                    setWikiPhotosByMsg((prev) => ({
                                                        ...prev,
                                                        [msg.id]: { loading: true, query },
                                                    }));
                                                    void fetchWikimediaPhotos(query, 3)
                                                        .then((items) => {
                                                            setWikiPhotosByMsg((prev) => ({
                                                                ...prev,
                                                                [msg.id]: items.length > 0
                                                                    ? { items, query }
                                                                    : { error: `在維基共享資源找不到「${query}」的相關照片（小巷店家建議直接點 Google 地圖看實景照）。`, query },
                                                            }));
                                                        })
                                                        .catch((err: any) => {
                                                            setWikiPhotosByMsg((prev) => ({
                                                                ...prev,
                                                                [msg.id]: { error: err?.message || '查詢維基圖庫失敗', query },
                                                            }));
                                                        });
                                                }}
                                                className="text-xs px-1.5 py-0.5 rounded text-zinc-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-300 hover:bg-blue-500/10 transition-colors disabled:opacity-50"
                                                title="查詢 Wikimedia Commons 免費授權百科參考圖（自動標註作者與授權）"
                                            >
                                                {wikiPhotosByMsg[msg.id]?.loading ? '⏳ 查圖中...' : '📚 百科參考圖'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </>
                )}
            </div>

            {/* Bottom Control Area — sleek compact single-row dock across mobile, tablet & desktop */}
            <div className="shrink-0 z-10 bg-surface/90 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800/70">
                {/* Slim status + inline waveform strip (shown on idle only on md+ to preserve mobile reading area) */}
                <div className={`items-center justify-center gap-2 sm:gap-3 px-3 sm:px-6 ${
                    isConnected || isConnecting || Boolean(liveStatusHint)
                        ? 'flex flex-wrap sm:flex-nowrap pt-1.5 pb-0.5'
                        : 'hidden md:flex pt-1.5 pb-0.5'
                }`}>
                    {isConnected && (
                        <MicWaveformBar
                            analyser={micAnalyser}
                            isActive={isConnected}
                            micPassingRef={micPassingRef}
                            accent="purple"
                            compact
                        />
                    )}

                    <div className="flex items-center justify-center gap-1.5 sm:gap-2 min-w-0">
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 font-medium truncate">
                            {isConnected
                                ? isAiSpeaking
                                    ? (
                                        <>
                                            <span className="sm:hidden">🔊 說話中</span>
                                            <span className="hidden sm:inline">
                                                {(voiceConfig.antiInterruptMode ?? 'finish_speaking') === 'finish_speaking'
                                                    ? `🔊 ${assistantName}說話中（講完自動換你說）`
                                                    : `🔊 ${assistantName}說話中（靠近說話可打斷）`}
                                            </span>
                                        </>
                                    )
                                    : isWaitingManualReply
                                        ? `🤔 整理回應中...`
                                        : liveStatusHint
                                            ? liveStatusHint
                                            : (
                                                <>
                                                    <span className="sm:hidden">
                                                        {(voiceConfig.turnDetectMode ?? 'auto') === 'manual' ? '✋ 長話中' : '聆聽中'}
                                                    </span>
                                                    <span className="hidden sm:inline">
                                                        {(voiceConfig.turnDetectMode ?? 'auto') === 'manual'
                                                            ? '✋ 長話專講中：講完按右邊「我說完了」'
                                                            : '正在聆聽...直接說話即可（講很長沒回可按「我說完了」）🎙️'}
                                                    </span>
                                                </>
                                            )
                                : isConnecting
                                    ? `連線中...`
                                    : '點擊左側麥克風開始語音，或直接打字／上傳照片短片'}
                        </p>
                        {isConnected && !isAiSpeaking && isWaitingManualReply && (
                            <button
                                type="button"
                                onClick={handleCancelWaitingReply}
                                className="px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 hover:bg-purple-500/20 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-content shrink-0 whitespace-nowrap transition-colors"
                                title="取消等待並立即重新開啟麥克風繼續說話"
                            >
                                ↩️ <span className="sm:hidden">繼續</span><span className="hidden sm:inline">繼續說話</span>
                            </button>
                        )}
                        {isConnected && !isAiSpeaking && !isWaitingManualReply && ((voiceConfig.turnDetectMode ?? 'auto') === 'manual' || hasPendingUserSpeech) && (
                            <button
                                type="button"
                                onClick={() => void handleManualFinishSpeaking()}
                                className="px-2.5 py-0.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-sm shrink-0 whitespace-nowrap transition-colors"
                                title="立即告知小家人你已經說完了，請她馬上回應"
                            >
                                ✋ <span className="sm:hidden">說完了</span><span className="hidden sm:inline">我說完了・請回應</span>
                            </button>
                        )}
                        {isConnected && isAiSpeaking && (
                            <button
                                type="button"
                                onClick={() => {
                                    mutedTurnRef.current = true;
                                    pendingDecodesRef.current = 0;
                                    audioSourcesRef.current.forEach(s => { try { s.stop(); } catch {} });
                                    audioSourcesRef.current.clear();
                                    nextStartTimeRef.current = 0;
                                    lastPlaybackExpectedEndWallMsRef.current = 0;
                                    modelSpeakingRef.current = false;
                                    micCooldownUntilRef.current = Date.now() + 250;
                                    setIsAiSpeaking(false);
                                    rearmManualTurnIfReady();
                                }}
                                className="px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 hover:bg-purple-500/20 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-content shrink-0 whitespace-nowrap transition-colors"
                                title="立即停止播放小家人目前聲音"
                            >
                                🔇 <span className="sm:hidden">略過</span><span className="hidden sm:inline">略過聲音</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Single-row inline controls on ALL screen sizes (mobile, tablet, desktop) */}
                <div className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-6 py-1.5 sm:py-1">
                    {/* Compact Mic / Stop Button (44px mobile, 48px tablet/desktop) */}
                    <button
                        type="button"
                        onClick={toggleConnection}
                        aria-label={isConnected ? '結束語音對話' : isConnecting ? '連線中' : '開始語音對話'}
                        className={`relative shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all duration-300 ${
                            isConnected
                                ? 'bg-gradient-to-br from-red-500 to-red-600 shadow-lg shadow-red-500/40 hover:shadow-red-500/60'
                                : isConnecting
                                    ? 'bg-gradient-to-br from-yellow-500 to-amber-600 shadow-lg shadow-yellow-500/40 animate-pulse'
                                    : 'bg-gradient-to-br from-purple-500 to-pink-600 shadow-lg shadow-purple-500/40 hover:shadow-purple-500/60 hover:scale-105 active:scale-95'
                        }`}
                        title={isConnected ? '結束語音對話' : isConnecting ? '連線中...' : '開始語音對話'}
                    >
                        {isConnected && (
                            <>
                                <span className="absolute inset-0 rounded-full bg-red-500/30 animate-ping" style={{animationDuration: '2s'}}></span>
                                <span className="absolute inset-[-3px] rounded-full border-2 border-red-400/20 animate-ping" style={{animationDuration: '3s'}}></span>
                            </>
                        )}

                        {isConnected ? (
                            <svg className="w-5 h-5 text-white relative z-10" fill="currentColor" viewBox="0 0 24 24">
                                <rect x="6" y="6" width="12" height="12" rx="2" />
                            </svg>
                        ) : isConnecting ? (
                            <svg className="w-5 h-5 text-white animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        ) : (
                            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4M12 15a3 3 0 003-3V5a3 3 0 00-6 0v7a3 3 0 003 3z" />
                            </svg>
                        )}
                    </button>

                    {/* Text input + Ephemeral Photo/Short-Video Upload — always available */}
                    <form onSubmit={handleSubmit} className="flex-1 min-w-0 space-y-2">
                        <input
                            ref={mediaInputRef}
                            type="file"
                            accept="image/*,video/*"
                            multiple
                            hidden
                            onChange={(e) => void handleMediaFilesSelected(e)}
                        />
                        {(pendingMedia.length > 0 || mediaNotice) && (
                            <div className="p-2.5 rounded-xl bg-surface/90 dark:bg-zinc-900/90 border border-purple-500/35 space-y-2 animate-fade-in">
                                {pendingMedia.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        {pendingMedia.map((item) => (
                                            <div
                                                key={item.id}
                                                className="relative group rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-background shrink-0"
                                            >
                                                {item.kind === 'image' ? (
                                                    <img
                                                        src={item.previewUrl}
                                                        alt="待分析照片預覽"
                                                        className="w-14 h-14 object-cover"
                                                    />
                                                ) : (
                                                    <div className="h-14 px-3 flex items-center gap-2 text-xs text-content">
                                                        <span className="text-lg">🎬</span>
                                                        <div>
                                                            <p className="font-semibold leading-tight">
                                                                短影片{item.durationSec ? ` ${Math.round(item.durationSec)} 秒` : ''}
                                                            </p>
                                                            <p className="text-[0.6875rem] text-zinc-500">
                                                                含聲音・{formatFileSizeMB(item.sizeBytes)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemovePendingMedia(item.id)}
                                                    aria-label="移除這項媒體"
                                                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/75 text-white text-xs flex items-center justify-center hover:bg-red-600 transition-colors"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {mediaNotice ? (
                                    <p className="text-xs text-amber-700 dark:text-amber-300">{mediaNotice}</p>
                                ) : (
                                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug">
                                        🔒 原檔不儲存於本機，分析時會加密傳送至 Google Gemini API（較大短影片完成後立即刪除）；僅保留文字分析結果供記憶參考。請勿上傳證件或私密影像。
                                    </p>
                                )}
                            </div>
                        )}
                        <div className="relative flex items-center">
                            <button
                                type="button"
                                onClick={() => mediaInputRef.current?.click()}
                                disabled={isAnalyzingMedia}
                                title="上傳照片（最多 3 張）或 15 秒內短影片（含聲音）讓小家人分析，原檔不儲存"
                                aria-label="上傳照片或短影片分析"
                                className={`absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-base transition-colors disabled:opacity-40 ${
                                    pendingMedia.length > 0
                                        ? 'bg-purple-500/20 text-purple-600 dark:text-purple-300'
                                        : 'text-zinc-500 hover:text-content hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                                }`}
                            >
                                📷
                            </button>
                            <input
                                ref={inputRef}
                                type="text"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder={
                                    pendingMedia.length > 0
                                        ? '想問什麼都可以...'
                                        : '輸入文字／傳照片...'
                                }
                                className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl pl-10 sm:pl-12 pr-11 sm:pr-12 py-2 sm:py-2.5 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all shadow-sm text-sm text-content placeholder:text-zinc-500 dark:placeholder:text-zinc-400"
                            />
                            <button
                                type="submit"
                                disabled={isAnalyzingMedia || (!input.trim() && pendingMedia.length === 0)}
                                aria-label={pendingMedia.length > 0 ? '送出照片或短影片分析' : '傳送文字訊息'}
                                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 p-1.5 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                            </button>
                        </div>
                    </form>
                </div>

                <div className="px-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:pb-1 pt-0.5 text-center">
                    <span className="text-[0.6875rem] text-zinc-500/90 dark:text-zinc-400/80 select-none">
                        v{APP_VERSION} · © 2026 Cody老爹與AI協作
                    </span>
                </div>
            </div>
        </div>
    );
};

export default ChatView;
