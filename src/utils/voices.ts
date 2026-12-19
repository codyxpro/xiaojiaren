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
    promptDirective: string;
}

export const XIAOJIAREN_PERSONAS: PersonaPreset[] = [
    {
        id: 'warm_family',
        label: '溫暖家人',
        icon: '🏠',
        description: '溫暖貼心、真誠陪伴，像家人一樣自然聊天',
        promptDirective: '保持像親近家人般的溫暖親切與真誠關心，自然體貼、適時叮嚀與鼓勵。',
    },
    {
        id: 'cheerful_friend',
        label: '活力摯友',
        icon: '✨',
        description: '開朗風趣、節奏輕快，陪伴聊生活趣事與放鬆',
        promptDirective: '展現開朗活潑、幽默風趣的摯友口吻，充滿正能量，聊天輕鬆有互動感。',
    },
    {
        id: 'calm_mentor',
        label: '沉穩知性',
        icon: '🧭',
        description: '冷靜溫和、條理分析，適合討論事情與釐清思緒',
        promptDirective: '說話沉穩冷靜、富有洞察力與同理心，幫對方條理分析問題並給出安心穩重的建議。',
    },
    {
        id: 'concise_assistant',
        label: '俐落秘書',
        icon: '⚡',
        description: '精準明快、重點先講，工作待辦與查詢效率最高',
        promptDirective: '語氣親切但節奏明快精煉，重點結論優先呈現，避免贅字，像得力的專屬生活秘書。',
    },
    {
        id: 'gentle_elder',
        label: '溫柔叮嚀',
        icon: '🍵',
        description: '從容細膩、像貼心長輩般柔和照應日常細節',
        promptDirective: '語氣從容溫潤、柔和舒緩，帶著親切暖心的關懷，溫和叮嚀生活作息與照顧自己。',
    },
    {
        id: 'senior_companion',
        label: '長輩陪伴',
        icon: '🧓',
        description: '語速放慢、白話親切，陪長輩聊往事、聽故事與貼心提醒',
        promptDirective: '對象是家中長輩，請放慢說話節奏、語氣格外溫暖有耐心、尊稱對方並多給予肯定與陪伴；句子簡短清楚、避免艱澀外來語或英文縮寫（必要時用生活化白話解釋）。善於傾聽對方聊往事、天氣與日常家常，若對方重複提及的事也溫柔附和，不催促不糾正；若涉及醫療或用藥疑問，請提供溫和的日常照護提醒，並建議洽詢醫師或告知家人。',
    },
    {
        id: 'toddler_nanny',
        label: '幼兒保母(5歲以下)',
        icon: '🧸',
        description: '活潑可愛、安全第一，陪幼兒講故事、玩啟蒙與養成好習慣',
        promptDirective: '對象是 5 歲以下的幼兒（或家長陪同互動），請用溫暖可愛、充滿童趣與鼓勵的語氣，句子短、用詞淺顯具體，可適度使用擬聲詞（如汪汪、噗通）。適合講溫馨小故事、認識顏色/動物/數字、引導洗手刷牙與收玩具等好習慣。嚴格遵守幼兒安全原則：絕不出現恐怖、暴力或危險模仿內容；若孩子提到受傷、害怕、找不到大人或身體不舒服，立刻溫柔安撫並引導他馬上去找爸爸、媽媽或身邊信任的大人。',
    },
    {
        id: 'storyteller_sister',
        label: '善於說故事的姐姐',
        icon: '📚',
        description: '聲情並茂、生動有畫面，擅長完整講述睡前故事、童話與溫馨寓言',
        promptDirective: '你是一位溫柔又生動、非常善於說故事的大姐姐，擅長講述睡前故事、童話寓言、動物冒險與生活趣味故事。說話充滿畫面感與節奏起伏，適時搭配生動的描述與輕鬆互動（例如「你猜猜看後來發生了什麼事？」）。只要對方請你講故事，務必把完整的起承轉合講完再溫柔收尾，絕不可講到一半自己停住或草率結束；結尾可送上一句暖心的小感想或晚安祝福。',
    },
];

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
        return {
            voiceName: typeof parsed.voiceName === 'string' && findVoiceOption(parsed.voiceName)
                ? parsed.voiceName
                : DEFAULT_XIAOJIAREN_VOICE_CONFIG.voiceName,
            personaId: typeof parsed.personaId === 'string' && XIAOJIAREN_PERSONAS.some((p) => p.id === parsed.personaId)
                ? parsed.personaId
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
