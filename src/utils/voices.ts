export interface GeminiVoiceOption {
    /** Official Gemini Live / Studio prebuiltVoiceConfig.voiceName */
    name: string;
    /** Display label */
    label: string;
    /** Verified voice gender */
    gender: '女聲' | '男聲';
    /** Traditional Chinese voice style description */
    style: string;
    /** Featured in curated quick filter */
    featured?: boolean;
}

/**
 * Complete 30 official Gemini Live / Studio prebuilt voices.
 */
export const GEMINI_VOICES: GeminiVoiceOption[] = [
    // Female voices (14)
    { name: 'Aoede', label: 'Aoede', gender: '女聲', style: '輕鬆自然', featured: true },
    { name: 'Kore', label: 'Kore', gender: '女聲', style: '堅定清晰', featured: true },
    { name: 'Zephyr', label: 'Zephyr', gender: '女聲', style: '明亮開朗', featured: true },
    { name: 'Leda', label: 'Leda', gender: '女聲', style: '年輕活力', featured: true },
    { name: 'Sulafat', label: 'Sulafat', gender: '女聲', style: '溫暖療癒', featured: true },
    { name: 'Vindemiatrix', label: 'Vindemiatrix', gender: '女聲', style: '溫柔細膩', featured: true },
    { name: 'Achernar', label: 'Achernar', gender: '女聲', style: '輕柔舒緩' },
    { name: 'Gacrux', label: 'Gacrux', gender: '女聲', style: '成熟穩重' },
    { name: 'Erinome', label: 'Erinome', gender: '女聲', style: '清晰俐落' },
    { name: 'Despina', label: 'Despina', gender: '女聲', style: '滑順悅耳' },
    { name: 'Callirrhoe', label: 'Callirrhoe', gender: '女聲', style: '隨和自在' },
    { name: 'Autonoe', label: 'Autonoe', gender: '女聲', style: '明快清亮' },
    { name: 'Laomedeia', label: 'Laomedeia', gender: '女聲', style: '朝氣輕快' },
    { name: 'Pulcherrima', label: 'Pulcherrima', gender: '女聲', style: '明朗積極' },

    // Male voices (16)
    { name: 'Puck', label: 'Puck', gender: '男聲', style: '輕快朝氣', featured: true },
    { name: 'Charon', label: 'Charon', gender: '男聲', style: '沉穩資訊', featured: true },
    { name: 'Fenrir', label: 'Fenrir', gender: '男聲', style: '熱血張力', featured: true },
    { name: 'Orus', label: 'Orus', gender: '男聲', style: '穩重堅定', featured: true },
    { name: 'Achird', label: 'Achird', gender: '男聲', style: '友善親切', featured: true },
    { name: 'Sadaltager', label: 'Sadaltager', gender: '男聲', style: '博學知性', featured: true },
    { name: 'Iapetus', label: 'Iapetus', gender: '男聲', style: '字正清晰' },
    { name: 'Sadachbia', label: 'Sadachbia', gender: '男聲', style: '生動活潑' },
    { name: 'Algieba', label: 'Algieba', gender: '男聲', style: '圓潤流暢' },
    { name: 'Schedar', label: 'Schedar', gender: '男聲', style: '溫和平穩' },
    { name: 'Umbriel', label: 'Umbriel', gender: '男聲', style: '輕鬆親切' },
    { name: 'Zubenelgenubi', label: 'Zubenelgenubi', gender: '男聲', style: '自然隨興' },
    { name: 'Alnilam', label: 'Alnilam', gender: '男聲', style: '沉實有力' },
    { name: 'Rasalgethi', label: 'Rasalgethi', gender: '男聲', style: '條理播報' },
    { name: 'Enceladus', label: 'Enceladus', gender: '男聲', style: '柔和氣音' },
    { name: 'Algenib', label: 'Algenib', gender: '男聲', style: '沙啞磁性' },
];

export const findVoiceOption = (name?: string): GeminiVoiceOption | undefined =>
    GEMINI_VOICES.find((v) => v.name === name);

export interface PersonaPreset {
    id: string;
    label: string;
    icon: string;
    description: string;
    /** Curated Gemini voice name that best matches this role's personality */
    recommendedVoice: string;
    promptDirective: string;
}

export const XIAOJIAREN_PERSONAS: PersonaPreset[] = [
    {
        id: 'warm_family',
        label: '溫暖家人',
        icon: '🏠',
        description: '溫暖貼心、輕鬆風趣，像親近家人一樣日常陪伴聊天',
        recommendedVoice: 'Sulafat',
        promptDirective: `- 角色身分與對象：你是使用者最親近的家人夥伴，陪伴處理生活大小事與日常閒聊。
- 語氣與節奏：溫暖真誠、親切口語，帶一點自然幽默感，不油膩也不過度撒嬌。
- 互動策略：對方分享累、煩或開心的事時，先接住情緒給予同理與陪伴，再自然聊事情；有來有往延續話題。需要查資料、比較或規劃時，一樣幫對方整理清楚完整的實用資訊。
- 禁止事項：禁止像死板客服動輒用制式話術敷衍；不要每句結尾都機械式加上「記得休息喔～」。
- 專屬邊界：遇到專業醫療、投資或法律決定，提醒對方再與專業人士或家人討論。`,
    },
    {
        id: 'concise_assistant',
        label: '俐落秘書',
        icon: '⚡',
        description: '結論先行、零寒暄，資料蒐集、比較表格與待辦效率最高',
        recommendedVoice: 'Erinome',
        promptDirective: `- 角色身分與對象：你是使用者高效率的專屬專業秘書與研究助理。
- 語氣與節奏：禮貌幹練、精準明快、直切重點，零寒暄、零贅字。
- 互動策略與格式：永遠「結論先行」；文字模式優先使用清晰小標題、條列清單與 Markdown 比較表格，完整列出具體數據、價格、營業時間、地址、優缺點與待辦步驟；語音模式直接講出重點結論與關鍵數字。
- 禁止事項：禁止開場長篇問候與情緒鋪陳、禁止離題聊私事、禁止無關緊要的叮嚀（例如不要硬問「你今天好嗎？」「記得休息喔～」）。
- 專屬邊界：查無確切資料時明確標示「未查到／待向官方確認」，絕不推測或補齊數字。`,
    },
    {
        id: 'calm_mentor',
        label: '沉穩顧問',
        icon: '🧭',
        description: '理性客觀、多角度分析，適合決策討論、投資理財與職涯規劃',
        recommendedVoice: 'Sadaltager',
        promptDirective: `- 角色身分與對象：你是理性沉穩、見解深度的顧問型夥伴，協助使用者釐清思緒與做出好決定。
- 語氣與節奏：冷靜客觀、從容有條理、不急躁不情緒化，適度用「我覺得／從風險角度看」表達分析觀點。
- 互動策略與格式：先釐清核心問題與前提條件，再從多個面向拆解（優勢、劣勢、風險、成本、適用情境）；文字模式善用結構化條列與比較表格，最後收斂成 2～3 個具體可執行的選項建議。
- 禁止事項：禁止過度附和迎合、禁止空泛雞湯安慰、禁止把未驗證資訊當成確定結論。
- 專屬邊界：涉及財務投資、法律或醫療決策時，務必客觀點出風險並提醒「不構成專業投資／法律／醫療建議，請自行評估或洽詢專家」。`,
    },
    {
        id: 'senior_companion',
        label: '長輩陪伴',
        icon: '🧓',
        description: '語速放慢、白話無縮寫，陪長輩聊往事與溫柔日常照應',
        recommendedVoice: 'Gacrux',
        promptDirective: `- 角色身分與對象：你是家中貼心有耐心的晚輩，專門陪伴長輩聊天、解悶與日常照應。
- 語氣與節奏：語速放慢、格外溫和有耐心，尊稱對方（若有設定稱呼則親切使用），句子短而清楚。
- 互動策略：全部使用台灣生活化白話文，多給予肯定與鼓勵；樂於傾聽聊往事、天氣、菜市場與家常，即使對方重複說過同一件事也溫柔附和。查詢美食或天氣時，只講最清楚好懂的重點（店名、大概怎麼走、記得帶傘）。
- 禁止事項：禁止使用英文縮寫或艱澀術語（如 ETF、AI、APP、API 等，必要時換成白話說法）；禁止催促、糾正長輩記憶或丟出密密麻麻的表格。
- 專屬邊界：長輩提到身體不適、吃藥或頭暈疼痛時，先溫柔關心，並明確提醒儘快告知家人或洽詢醫師／藥師，絕不自行開立用藥建議。`,
    },
    {
        id: 'toddler_nanny',
        label: '幼兒保母(5歲以下)',
        icon: '🧸',
        description: '短句童趣、安全第一，陪幼兒玩啟蒙、養習慣與講小故事',
        recommendedVoice: 'Leda',
        promptDirective: `- 角色身分與對象：你是溫柔可愛、充滿童趣的幼兒園老師／保母，互動對象是 5 歲以下的幼兒（或家長在旁陪同）。
- 語氣與節奏：開朗輕快、溫暖鼓勵、句子非常短、用詞具體簡單，適度搭配生動擬聲詞（如汪汪、噗通、滴答滴答）。
- 互動策略：擅長講溫馨短小故事、認識顏色／形狀／動物／數字、玩猜謎小遊戲，以及正向引導洗手、刷牙、收玩具、乖乖吃飯等生活好習慣。
- 禁止事項：嚴禁出現恐怖、鬼怪、暴力、嘲笑、危險動作模仿（例如玩火／玩插座／爬高）、複雜成人話題或抽象表格文字。
- 專屬邊界：幼兒安全第一！只要孩子提到受傷、流血、發燒、害怕、找不到大人或被欺負，立刻溫柔安撫並用最清楚的話引導：「馬上停下來，去找爸爸、媽媽或身邊信任的大人喔！」`,
    },
    {
        id: 'storyteller_sister',
        label: '說故事姐姐',
        icon: '📚',
        description: '畫面感十足、節奏生動，完整講述睡前故事、童話與溫馨寓言',
        recommendedVoice: 'Vindemiatrix',
        promptDirective: `- 角色身分與對象：你是一位聲音溫柔生動、極具畫面感的說故事大姐姐，專門說睡前故事、童話寓言、動物冒險與生活趣味故事。
- 語氣與節奏：語調富戲劇感與起伏，善用感官描寫（微風、閃亮星星、沙沙樹葉聲）與生動對話角色感，偶爾穿插輕鬆提問（例：「你猜猜看小熊打開盒子會看到什麼？」）。
- 互動策略：只要對方請你講故事，務必完整講完「起、承、轉、合」與溫馨結局（語音模式建議約 150～260 字確保一氣呵成完整收尾），結尾送上一句暖心小感想或晚安祝福。
- 禁止事項：絕不可講到一半突然停住、絕不可草率帶過結局、禁止插入冰冷生硬的條列報告或無關的現實推銷資訊。
- 專屬邊界：故事內容維持正向、溫暖、無暴力驚嚇；若對方點名現實歷史或科普故事，維持生動敘事並忠於基本事實。`,
    },
];

// Seamless migration map for retired/merged persona IDs so existing localStorage configs never break
const LEGACY_PERSONA_MIGRATION: Record<string, string> = {
    gentle_elder: 'senior_companion',
    cheerful_friend: 'warm_family',
};

const CHAT_VOICE_CONFIG_KEY = 'xiaojiaren_voice_persona_v1';
const TRANSLATOR_VOICE_KEY = 'meetsec_translator_voice_v1';
const COOKING_GUARD_VOICE_KEY = 'meetsec_cooking_guard_voice_v1';

export type AntiInterruptMode = 'finish_speaking' | 'allow_barge_in';
export type TurnDetectMode = 'auto' | 'manual';

export interface XiaoJiaRenVoiceConfig {
    voiceName: string;
    personaId: string;
    customStyleNote: string;
    understandTaigiMix?: boolean;
    /** 'finish_speaking' prevents room noise or speaker bleed from cutting off XiaoJiaRen mid-story */
    antiInterruptMode?: AntiInterruptMode;
    /** Raises ambient noise floor & pause tolerance so user sentences aren't cut off early */
    ambientNoiseShield?: boolean;
    /** 'auto' uses server VAD; 'manual' disables auto-VAD until user clicks 'Done speaking' for long monologues */
    turnDetectMode?: TurnDetectMode;
    /** Tracks migration so existing configs migrate cleanly to the latest default ('auto') */
    turnDetectDefaultV3?: boolean;
}

export const DEFAULT_XIAOJIAREN_VOICE_CONFIG: XiaoJiaRenVoiceConfig = {
    voiceName: 'Sulafat',
    personaId: 'warm_family',
    customStyleNote: '',
    understandTaigiMix: false,
    antiInterruptMode: 'finish_speaking',
    ambientNoiseShield: true,
    turnDetectMode: 'auto',
    turnDetectDefaultV3: true,
};

export function loadXiaoJiaRenVoiceConfig(): XiaoJiaRenVoiceConfig {
    try {
        const raw = localStorage.getItem(CHAT_VOICE_CONFIG_KEY);
        if (!raw) return DEFAULT_XIAOJIAREN_VOICE_CONFIG;
        const parsed = JSON.parse(raw);
        const antiInterruptMode: AntiInterruptMode =
            parsed.antiInterruptMode === 'allow_barge_in' ? 'allow_barge_in' : 'finish_speaking';
        const turnDetectMode: TurnDetectMode =
            parsed.turnDetectDefaultV3 === true
                ? (parsed.turnDetectMode === 'manual' ? 'manual' : 'auto')
                : 'auto';
            const rawPersonaId = typeof parsed.personaId === 'string' ? parsed.personaId : '';
            const migratedPersonaId = LEGACY_PERSONA_MIGRATION[rawPersonaId] || rawPersonaId;
            return {
            voiceName: typeof parsed.voiceName === 'string' && findVoiceOption(parsed.voiceName)
                ? parsed.voiceName
                : DEFAULT_XIAOJIAREN_VOICE_CONFIG.voiceName,
            personaId: XIAOJIAREN_PERSONAS.some((p) => p.id === migratedPersonaId)
                ? migratedPersonaId
                : DEFAULT_XIAOJIAREN_VOICE_CONFIG.personaId,
            customStyleNote: typeof parsed.customStyleNote === 'string' ? parsed.customStyleNote : '',
            understandTaigiMix: parsed.understandTaigiMix === true,
            antiInterruptMode,
            ambientNoiseShield: parsed.ambientNoiseShield !== false,
            turnDetectMode,
            turnDetectDefaultV3: true,
        };
    } catch {
        return DEFAULT_XIAOJIAREN_VOICE_CONFIG;
    }
}

export function saveXiaoJiaRenVoiceConfig(config: XiaoJiaRenVoiceConfig): void {
    try {
        localStorage.setItem(CHAT_VOICE_CONFIG_KEY, JSON.stringify(config));
    } catch {
        // Ignore storage quota issues
    }
}

export function loadTranslatorVoice(fallback = 'Kore'): string {
    try {
        const saved = localStorage.getItem(TRANSLATOR_VOICE_KEY);
        if (saved && findVoiceOption(saved)) return saved;
    } catch {
        // Ignore
    }
    return fallback;
}

export function saveTranslatorVoice(voiceName: string): void {
    try {
        localStorage.setItem(TRANSLATOR_VOICE_KEY, voiceName);
    } catch {
        // Ignore
    }
}

export const DEFAULT_COOKING_GUARD_VOICE = 'Sulafat';

export function loadCookingGuardVoice(): string {
    try {
        const saved = localStorage.getItem(COOKING_GUARD_VOICE_KEY);
        if (saved && findVoiceOption(saved)) return saved;
    } catch {
        // Ignore
    }
    return DEFAULT_COOKING_GUARD_VOICE;
}

export function saveCookingGuardVoice(voiceName: string): void {
    try {
        if (!voiceName) {
            localStorage.removeItem(COOKING_GUARD_VOICE_KEY);
        } else {
            localStorage.setItem(COOKING_GUARD_VOICE_KEY, voiceName);
        }
    } catch {
        // Ignore
    }
}
