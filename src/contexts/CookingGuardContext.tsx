import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { useApp } from './AppContext';
import { useWakeLock } from '../hooks/useWakeLock';
import { base64ToBytes, decodeAudioData } from '../utils/audioUtils';
import {
  CustomVoiceMeta,
  CustomVoiceSlot,
  decodeCustomAudioBuffer,
  deleteCustomVoice,
  getCustomVoice,
  getCustomVoiceMetaMap,
  saveCustomVoice,
  validateAndDecodeAudioBytes,
} from '../utils/customVoiceStorage';
import { getLiveModelCandidates, parseApiKeys } from '../utils/liveHelpers';
import { getCachedVoicePcm, setCachedVoicePcm } from '../utils/voiceAudioCache';
import {
  DEFAULT_COOKING_GUARD_VOICE,
  loadCookingGuardVoice,
  saveCookingGuardVoice,
} from '../utils/voices';
import { playReminderChime } from '../utils/reminderChime';
import { setBackgroundMicHold, subscribeMicLeases, setAlertAudioActive } from '../utils/micCoordinator';
import {
  COOKING_TRANSLATIONS,
  CookingLanguage,
  CookingTranslations,
  getCookingLanguageMeta,
  isAiAlarmEchoForLang,
  isVoiceDismissCommandForLang,
} from '../utils/cookingGuardI18n';
import {
  KitchenSensorConfig,
  KitchenSensorEvent,
  SensorConnectionStatus,
  connectKitchenSensorTransport,
  loadSensorConfig,
  saveSensorConfig,
} from '../utils/kitchenSensorBridge';

// Strictly isolated localStorage keys — never mixed into XiaoJiaRen settings or memory backups
const CG_MINS_KEY = 'cooking_guard_default_mins_v1';
const CG_TASK_KEY = 'cooking_guard_selected_task_v1';
const CG_MOVEMENT_KEY = 'cooking_guard_movement_enabled_v1';
const CG_MIDWAY_KEY = 'cooking_guard_midway_enabled_v1';
const CG_MIDWAY_MINS_KEY = 'cooking_guard_midway_mins_v1';
const CG_DISTANCE_KEY = 'cooking_guard_distance_m_v1';
const CG_VOICE_DISMISS_KEY = 'cooking_guard_voice_dismiss_v1';
const CG_AUTO_DIM_DELAY_KEY = 'cooking_guard_auto_dim_delay_v1';
const CG_CALLER_NAME_KEY = 'cooking_guard_caller_name_v1';
const CG_PRESETS_KEY = 'cooking_guard_presets_v1';
const CG_LANG_KEY = 'cooking_guard_language_v1';
const CG_OWN_API_KEY = 'cooking_guard_api_key_v1';
const CG_SHARE_KEY = 'cooking_guard_share_parent_key_v1';

export type CookTaskId = 'soup' | 'stew' | 'boil' | 'fry';
export type MovementSensitivityMeters = 50 | 80 | 150;
export type AlarmReason = 'timeout' | 'moved' | 'overheat' | 'gas' | 'no_motion' | null;

export interface CookTaskPreset {
  id: CookTaskId;
  label: string;
  icon: string;
  defaultMinutes: number;
  customLabel?: boolean;
}

export const DEFAULT_COOK_TASK_PRESETS: CookTaskPreset[] = [
  { id: 'soup', label: '煮湯 / 熱菜', icon: '🍲', defaultMinutes: 10 },
  { id: 'stew', label: '燉煮 / 滷味', icon: '🥘', defaultMinutes: 15 },
  { id: 'boil', label: '燒開水', icon: '🫖', defaultMinutes: 5 },
  { id: 'fry', label: '煎煮 / 炒菜', icon: '🍳', defaultMinutes: 8 },
];

export const formatCountdown = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

const loadBool = (key: string, fallback: boolean): boolean => {
  try {
    const v = localStorage.getItem(key);
    if (v === 'true') return true;
    if (v === 'false') return false;
  } catch {}
  return fallback;
};

const loadNum = (key: string, fallback: number, min: number, max: number): number => {
  try {
    const raw = Number(localStorage.getItem(key));
    if (Number.isFinite(raw) && raw >= min && raw <= max) return Math.round(raw);
  } catch {}
  return fallback;
};

const loadLang = (): CookingLanguage => {
  try {
    const v = localStorage.getItem(CG_LANG_KEY) as CookingLanguage | null;
    if (v && v in COOKING_TRANSLATIONS) return v;
  } catch {}
  return 'zh-TW';
};

const loadPresets = (): CookTaskPreset[] => {
  try {
    const raw = localStorage.getItem(CG_PRESETS_KEY);
    if (!raw) return DEFAULT_COOK_TASK_PRESETS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== DEFAULT_COOK_TASK_PRESETS.length) {
      return DEFAULT_COOK_TASK_PRESETS;
    }
    return DEFAULT_COOK_TASK_PRESETS.map((def, i) => {
      const c = parsed[i];
      const label = typeof c?.label === 'string' && c.label.trim() ? c.label.trim().slice(0, 20) : def.label;
      const mins = Number(c?.defaultMinutes);
      return {
        ...def,
        label,
        defaultMinutes: Number.isFinite(mins) && mins >= 1 && mins <= 180 ? Math.round(mins) : def.defaultMinutes,
        customLabel: Boolean(c?.customLabel),
      };
    });
  } catch {
    return DEFAULT_COOK_TASK_PRESETS;
  }
};

const getSpeechRecCtor = (): (new () => any) | null => {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
};

export interface CookingGuardStatusSnapshot {
  isRunning: boolean;
  taskLabel: string;
  targetMinutes: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  alarmReason: AlarmReason;
  language: CookingLanguage;
  gpsStatus: 'off' | 'active' | 'moved';
  sensorStatus: SensorConnectionStatus;
}

interface CookingGuardContextValue {
  // Independent settings
  language: CookingLanguage;
  setLanguage: (lang: CookingLanguage) => void;
  t: CookingTranslations;
  ownApiKey: string;
  setOwnApiKey: (val: string) => void;
  shareParentApiKey: boolean;
  setShareParentApiKey: (val: boolean) => void;
  effectiveApiKey: string;
  selectedVoiceName: string;
  setSelectedVoiceName: (voice: string) => void;
  callerName: string;
  setCallerName: (val: string) => void;
  taskPresets: CookTaskPreset[];
  updateTaskPreset: (id: CookTaskId, patch: Partial<Pick<CookTaskPreset, 'label' | 'defaultMinutes'>>) => void;
  selectedTaskId: CookTaskId;
  setSelectedTaskId: (id: CookTaskId) => void;
  activeTask: CookTaskPreset;
  targetMinutes: number;
  setTargetMinutes: (mins: number) => void;
  enableMidwayReminder: boolean;
  setEnableMidwayReminder: (v: boolean) => void;
  midwayMinutes: number;
  setMidwayMinutes: (m: number) => void;
  enableMovementGuard: boolean;
  setEnableMovementGuard: (v: boolean) => void;
  movementDistanceMeters: MovementSensitivityMeters;
  setMovementDistanceMeters: (m: MovementSensitivityMeters) => void;
  enableVoiceDismiss: boolean;
  setEnableVoiceDismiss: (v: boolean) => void;
  autoDimDelaySeconds: number;
  setAutoDimDelaySeconds: (sec: number) => void;
  voiceSupported: boolean;

  // Custom Family Recordings (IndexedDB)
  customVoices: Partial<Record<CustomVoiceSlot, CustomVoiceMeta>>;
  saveCustomVoiceSlot: (slot: CustomVoiceSlot, buffer: ArrayBuffer, fileName: string, mimeType: string, sourceType: 'record' | 'upload') => Promise<void>;
  deleteCustomVoiceSlot: (slot: CustomVoiceSlot) => Promise<void>;
  previewCustomVoiceSlot: (slot: CustomVoiceSlot) => Promise<void>;

  // Live Guard State
  isRunning: boolean;
  elapsedSeconds: number;
  remainingSeconds: number;
  alarmReason: AlarmReason;
  gpsStatus: 'off' | 'active' | 'moved';
  gpsStatusText: string;
  voiceStatusText: string;
  isDimmed: boolean;
  setIsDimmed: (v: boolean) => void;
  completionMessage: string | null;
  previewNotice: string | null;
  isTestingVoice: boolean;

  // Hardware Sensor Bridge
  sensorConfig: KitchenSensorConfig;
  updateSensorConfig: (patch: Partial<KitchenSensorConfig>) => void;
  sensorStatus: SensorConnectionStatus;
  sensorStatusDetail: string;
  lastSensorEvent: KitchenSensorEvent | null;

  // Actions
  handleStartGuard: (override?: { taskId?: CookTaskId; taskLabel?: string; minutes?: number }) => void;
  handleConfirmStoveOff: () => void;
  handleExtendMinutes: (addMinutes: number) => void;
  handlePreviewVoice: () => Promise<void>;

  // AI Function-Calling Tool Helpers
  getStatusSnapshot: () => CookingGuardStatusSnapshot;
  startGuardByTool: (args: { taskLabel?: string; taskId?: string; minutes?: number; midwayMinutes?: number }) => string;
  setMidwayReminderByTool: (minutes: number) => string;
  extendGuardByTool: (addMinutes: number) => string;
  stopGuardByTool: (confirmedEmergency?: boolean) => string;
}

const CookingGuardContext = createContext<CookingGuardContextValue | null>(null);

export const CookingGuardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useApp();
  const { requestWakeLock, releaseWakeLock } = useWakeLock();

  // Independent Settings State
  const [language, setLanguageState] = useState<CookingLanguage>(() => loadLang());
  const [ownApiKey, setOwnApiKeyState] = useState<string>(() => {
    try { return localStorage.getItem(CG_OWN_API_KEY) || ''; } catch { return ''; }
  });
  const [shareParentApiKey, setShareParentApiKeyState] = useState<boolean>(() => loadBool(CG_SHARE_KEY, true));
  const [selectedVoiceName, setSelectedVoiceNameState] = useState<string>(() => loadCookingGuardVoice() || DEFAULT_COOKING_GUARD_VOICE);
  const [callerName, setCallerNameState] = useState<string>(() => {
    try { return localStorage.getItem(CG_CALLER_NAME_KEY) || ''; } catch { return ''; }
  });
  const [taskPresets, setTaskPresets] = useState<CookTaskPreset[]>(() => loadPresets());
  const [selectedTaskId, setSelectedTaskIdState] = useState<CookTaskId>(() => {
    try {
      const v = localStorage.getItem(CG_TASK_KEY) as CookTaskId;
      if (v === 'soup' || v === 'stew' || v === 'boil' || v === 'fry') return v;
    } catch {}
    return 'soup';
  });
  const [targetMinutes, setTargetMinutesState] = useState<number>(() => loadNum(CG_MINS_KEY, 10, 1, 180));
  const [enableMidwayReminder, setEnableMidwayState] = useState<boolean>(() => loadBool(CG_MIDWAY_KEY, true));
  const [midwayMinutes, setMidwayMinutesState] = useState<number>(() => loadNum(CG_MIDWAY_MINS_KEY, 1, 1, 60));
  const [enableMovementGuard, setEnableMovementState] = useState<boolean>(() => loadBool(CG_MOVEMENT_KEY, true));
  const [movementDistanceMeters, setMovementDistanceState] = useState<MovementSensitivityMeters>(() => {
    const raw = loadNum(CG_DISTANCE_KEY, 80, 50, 150);
    return raw === 50 || raw === 150 ? raw : 80;
  });
  const [enableVoiceDismiss, setEnableVoiceDismissState] = useState<boolean>(() => loadBool(CG_VOICE_DISMISS_KEY, true));
  const [autoDimDelaySeconds, setAutoDimDelayState] = useState<number>(() => loadNum(CG_AUTO_DIM_DELAY_KEY, 10, 0, 120));

  // Custom Voices (IndexedDB)
  const [customVoices, setCustomVoices] = useState<Partial<Record<CustomVoiceSlot, CustomVoiceMeta>>>({});

  // Runtime State
  const [isRunning, setIsRunning] = useState(false);
  const [activeTaskLabelOverride, setActiveTaskLabelOverride] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [alarmReason, setAlarmReason] = useState<AlarmReason>(null);
  const [gpsStatus, setGpsStatus] = useState<'off' | 'active' | 'moved'>('off');
  const [gpsStatusText, setGpsStatusText] = useState('');
  const [voiceStatusText, setVoiceStatusText] = useState('');
  const [isDimmed, setIsDimmed] = useState(false);
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [micBlockedByPeer, setMicBlockedByPeer] = useState(false);

  // Sensor Bridge State
  const [sensorConfig, setSensorConfig] = useState<KitchenSensorConfig>(() => loadSensorConfig());
  const [sensorStatus, setSensorStatus] = useState<SensorConnectionStatus>('disabled');
  const [sensorStatusDetail, setSensorStatusDetail] = useState('');
  const [lastSensorEvent, setLastSensorEvent] = useState<KitchenSensorEvent | null>(null);

  // Refs
  const startTimeRef = useRef<number>(0);
  const targetMinutesRef = useRef<number>(targetMinutes);
  const lastMidwayAtRef = useRef<number>(0);
  const alarmIntervalRef = useRef<number | null>(null);
  const gpsWatchIdRef = useRef<number | null>(null);
  const homeCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recognitionRef = useRef<any>(null);
  const isRunningRef = useRef(false);
  const alarmReasonRef = useRef<AlarmReason>(null);
  const activeTaskLabelRef = useRef<string>('');
  const micBlockedRef = useRef(false);
  const speakingNowRef = useRef(false);

  const t = COOKING_TRANSLATIONS[language];
  const voiceSupported = useMemo(() => Boolean(getSpeechRecCtor()), []);
  const effectiveApiKey = useMemo(
    () => (ownApiKey.trim() ? ownApiKey.trim() : shareParentApiKey ? settings.apiKeys.gemini : ''),
    [ownApiKey, shareParentApiKey, settings.apiKeys.gemini]
  );

  const activeTask = useMemo(() => {
    const base = taskPresets.find((p) => p.id === selectedTaskId) || taskPresets[0];
    return {
      ...base,
      label: base.customLabel ? base.label : t.presets[base.id],
    };
  }, [taskPresets, selectedTaskId, t.presets]);

  const effectiveTaskLabel = activeTaskLabelOverride || activeTask.label;
  const remainingSeconds = Math.max(0, targetMinutes * 60 - elapsedSeconds);

  targetMinutesRef.current = targetMinutes;
  isRunningRef.current = isRunning;
  alarmReasonRef.current = alarmReason;
  activeTaskLabelRef.current = effectiveTaskLabel;
  micBlockedRef.current = micBlockedByPeer;

  // Load IndexedDB custom voice metadata once
  useEffect(() => {
    void getCustomVoiceMetaMap().then(setCustomVoices);
  }, []);

  // Track external mic leases (e.g. XiaoJiaRen Live chat or Custom Voice Recorder)
  useEffect(() => {
    return subscribeMicLeases((owners) => {
      const blocked = owners.some((o) => o !== 'cooking-guard-bg');
      setMicBlockedByPeer(blocked);
    });
  }, []);

  // Setters with isolated localStorage persistence
  const setLanguage = useCallback((lang: CookingLanguage) => {
    setLanguageState(lang);
    try { localStorage.setItem(CG_LANG_KEY, lang); } catch {}
  }, []);
  const setOwnApiKey = useCallback((val: string) => {
    setOwnApiKeyState(val);
    try { localStorage.setItem(CG_OWN_API_KEY, val); } catch {}
  }, []);
  const setShareParentApiKey = useCallback((val: boolean) => {
    setShareParentApiKeyState(val);
    try { localStorage.setItem(CG_SHARE_KEY, String(val)); } catch {}
  }, []);
  const setSelectedVoiceName = useCallback((voice: string) => {
    setSelectedVoiceNameState(voice);
    saveCookingGuardVoice(voice);
  }, []);
  const setCallerName = useCallback((val: string) => {
    setCallerNameState(val);
    try { localStorage.setItem(CG_CALLER_NAME_KEY, val); } catch {}
  }, []);
  const setSelectedTaskId = useCallback((id: CookTaskId) => {
    setSelectedTaskIdState(id);
    try { localStorage.setItem(CG_TASK_KEY, id); } catch {}
    const found = taskPresets.find((p) => p.id === id);
    if (found) {
      setTargetMinutesState(found.defaultMinutes);
      try { localStorage.setItem(CG_MINS_KEY, String(found.defaultMinutes)); } catch {}
    }
  }, [taskPresets]);
  const setTargetMinutes = useCallback((mins: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(mins)));
    setTargetMinutesState(clamped);
    try { localStorage.setItem(CG_MINS_KEY, String(clamped)); } catch {}
  }, []);
  const updateTaskPreset = useCallback((id: CookTaskId, patch: Partial<Pick<CookTaskPreset, 'label' | 'defaultMinutes'>>) => {
    setTaskPresets((prev) => {
      const next = prev.map((p) => {
        if (p.id !== id) return p;
        const label = patch.label !== undefined ? patch.label.trim().slice(0, 20) || p.label : p.label;
        const mins = patch.defaultMinutes !== undefined
          ? Math.max(1, Math.min(180, Math.round(patch.defaultMinutes)))
          : p.defaultMinutes;
        return { ...p, label, defaultMinutes: mins, customLabel: patch.label !== undefined ? true : p.customLabel };
      });
      try { localStorage.setItem(CG_PRESETS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);
  const setEnableMidwayReminder = useCallback((v: boolean) => {
    setEnableMidwayState(v);
    try { localStorage.setItem(CG_MIDWAY_KEY, String(v)); } catch {}
  }, []);
  const setMidwayMinutes = useCallback((m: number) => {
    const clamped = Math.max(1, Math.min(60, Math.round(m)));
    setMidwayMinutesState(clamped);
    try { localStorage.setItem(CG_MIDWAY_MINS_KEY, String(clamped)); } catch {}
  }, []);
  const setEnableMovementGuard = useCallback((v: boolean) => {
    setEnableMovementState(v);
    try { localStorage.setItem(CG_MOVEMENT_KEY, String(v)); } catch {}
  }, []);
  const setMovementDistanceMeters = useCallback((m: MovementSensitivityMeters) => {
    setMovementDistanceState(m);
    try { localStorage.setItem(CG_DISTANCE_KEY, String(m)); } catch {}
  }, []);
  const setEnableVoiceDismiss = useCallback((v: boolean) => {
    setEnableVoiceDismissState(v);
    try { localStorage.setItem(CG_VOICE_DISMISS_KEY, String(v)); } catch {}
  }, []);
  const setAutoDimDelaySeconds = useCallback((sec: number) => {
    const clamped = Math.max(0, Math.min(120, Math.round(sec)));
    setAutoDimDelayState(clamped);
    try { localStorage.setItem(CG_AUTO_DIM_DELAY_KEY, String(clamped)); } catch {}
  }, []);
  const updateSensorConfig = useCallback((patch: Partial<KitchenSensorConfig>) => {
    setSensorConfig((prev) => {
      const next = { ...prev, ...patch };
      saveSensorConfig(next);
      return next;
    });
  }, []);

  // Audio playback helpers
  const getAudioCtx = useCallback((): AudioContext => {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playSystemTts = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const langMeta = getCookingLanguageMeta(language);
        utter.lang = langMeta.bcp47;
        utter.rate = 0.95;
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }, [language]);

  const synthesizeAndCacheGeminiVoice = useCallback(async (cacheKey: string, script: string): Promise<Uint8Array | null> => {
    const cached = await getCachedVoicePcm(cacheKey);
    if (cached) return cached;
    const keys = parseApiKeys(effectiveApiKey);
    if (keys.length === 0) return null;
    const candidates = getLiveModelCandidates('gemini-3.8-live');

    for (const model of candidates.slice(0, 2)) {
      for (const apiKey of keys) {
        const chunks: Uint8Array[] = [];
        let ok = false;
        await new Promise<void>((resolve) => {
          let settled = false;
          let sessionRef: any = null;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try { sessionRef?.close?.(); } catch {}
            resolve();
          };
          const timer = setTimeout(finish, 9000);
          try {
            const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
            const p = ai.live.connect({
              model,
              config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedVoiceName } } },
                systemInstruction: `Read aloud the user's exact reminder message warmly and clearly in ${getCookingLanguageMeta(language).nativeLabel}. Do not add extra remarks.`,
              },
              callbacks: {
                onopen: async () => {
                  try {
                    const s = await p;
                    sessionRef = s;
                    s.sendClientContent({ turns: [{ role: 'user', parts: [{ text: script }] }], turnComplete: true });
                  } catch {
                    finish();
                  }
                },
                onmessage: (msg: LiveServerMessage) => {
                  const parts = msg.serverContent?.modelTurn?.parts;
                  if (parts) {
                    for (const pt of parts) {
                      if (typeof (pt as any)?.inlineData?.data === 'string') {
                        chunks.push(base64ToBytes((pt as any).inlineData.data));
                      }
                    }
                  }
                  if (msg.serverContent?.turnComplete) {
                    ok = chunks.length > 0;
                    finish();
                  }
                },
                onerror: () => finish(),
                onclose: () => finish(),
              },
            });
          } catch {
            finish();
          }
        });
        if (ok && chunks.length > 0) {
          const total = chunks.reduce((s, c) => s + c.byteLength, 0);
          const merged = new Uint8Array(total);
          let off = 0;
          for (const c of chunks) { merged.set(c, off); off += c.byteLength; }
          void setCachedVoicePcm(cacheKey, merged);
          return merged;
        }
      }
    }
    return null;
  }, [effectiveApiKey, selectedVoiceName, language]);

  const playAlertSequence = useCallback(async (
    slot: CustomVoiceSlot | 'preview' | 'overheat' | 'gas' | 'no_motion',
    scriptText: string,
    gentle = false
  ) => {
    speakingNowRef.current = true;
    setAlertAudioActive(true);
    try {
      const ctx = getAudioCtx();
      const delayMs = playReminderChime(ctx, { gentle, repeats: gentle ? 1 : 2 });
      await new Promise((r) => setTimeout(r, delayMs));

      // Priority 1: Custom Family Voice Recording (IndexedDB)
      if (slot === 'timeout' || slot === 'moved' || slot === 'midway' || slot === 'dismiss') {
        const rec = await getCustomVoice(slot);
        if (rec?.audioBufferData) {
          try {
            const buf = await decodeCustomAudioBuffer(ctx, rec.audioBufferData);
            await new Promise<void>((resolve) => {
              const src = ctx.createBufferSource();
              src.buffer = buf;
              src.connect(ctx.destination);
              src.onended = () => resolve();
              src.start();
            });
            return;
          } catch {
            // fall through to AI voice / TTS
          }
        }
      }

      // Priority 2: Gemini AI Voice (cached in IndexedDB)
      const cacheKey = `${language}|${selectedVoiceName}|${slot}|${scriptText}`;
      const pcm = await synthesizeAndCacheGeminiVoice(cacheKey, scriptText);
      if (pcm && pcm.byteLength >= 3200) {
        const buf = await decodeAudioData(pcm, ctx, 24000, 1);
        await new Promise<void>((resolve) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.onended = () => resolve();
          src.start();
        });
        return;
      }

      // Priority 3: System Speech Synthesis fallback
      await playSystemTts(scriptText);
    } finally {
      speakingNowRef.current = false;
      setAlertAudioActive(false);
    }
  }, [getAudioCtx, language, selectedVoiceName, synthesizeAndCacheGeminiVoice, playSystemTts]);

  const stopAlarmLoop = useCallback(() => {
    if (alarmIntervalRef.current !== null) {
      window.clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    try { window.speechSynthesis?.cancel(); } catch {}
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (gpsWatchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    homeCoordsRef.current = null;
  }, []);

  const triggerAlarm = useCallback((reason: Exclude<AlarmReason, null>, customMsg?: string) => {
    if (!reason) return;
    stopAlarmLoop();
    setAlarmReason(reason);
    setIsDimmed(false);
    if (reason === 'moved' || reason === 'no_motion') {
      setGpsStatus('moved');
      setGpsStatusText(reason === 'moved' ? t.gpsMoved : t.alarmBannerNoMotion);
    }
    const caller = callerName.trim() || (language === 'en' ? 'Friend' : language === 'vi' ? 'bạn' : language === 'id' ? 'Kak' : language === 'fil-PH' ? 'Po' : language === 'th' ? 'คุณ' : '家人');
    const task = activeTaskLabelRef.current;
    const mins = targetMinutesRef.current;

    const slotMap: Record<Exclude<AlarmReason, null>, CustomVoiceSlot | 'overheat' | 'gas' | 'no_motion'> = {
      timeout: 'timeout',
      moved: 'moved',
      overheat: 'overheat',
      gas: 'gas',
      no_motion: 'no_motion',
    };
    const script =
      customMsg ||
      (reason === 'timeout'
        ? t.scripts.timeout(caller, task, mins)
        : reason === 'moved'
          ? t.scripts.moved(caller, task)
          : reason === 'overheat'
            ? t.scripts.overheat(caller, task)
            : reason === 'gas'
              ? t.scripts.gas(caller)
              : t.scripts.noMotion(caller, task));

    void playAlertSequence(slotMap[reason], script, false);
    alarmIntervalRef.current = window.setInterval(() => {
      if (!alarmReasonRef.current) {
        stopAlarmLoop();
        return;
      }
      void playAlertSequence(slotMap[reason], script, false);
    }, 18000);
  }, [stopAlarmLoop, t, callerName, language, playAlertSequence]);

  const handleConfirmStoveOff = useCallback(() => {
    const wasActive = isRunningRef.current || Boolean(alarmReasonRef.current);
    stopAlarmLoop();
    stopGpsWatch();
    setIsRunning(false);
    setAlarmReason(null);
    setElapsedSeconds(0);
    setActiveTaskLabelOverride(null);
    setIsDimmed(false);
    setGpsStatus('off');
    setGpsStatusText(t.gpsOff);
    lastMidwayAtRef.current = 0;
    releaseWakeLock();
    if (wasActive) {
      setCompletionMessage(t.doneMessage);
      const caller = callerName.trim() || '';
      void playAlertSequence('dismiss', t.scripts.dismiss(caller), true);
      window.setTimeout(() => setCompletionMessage(null), 6000);
    }
  }, [stopAlarmLoop, stopGpsWatch, t, releaseWakeLock, callerName, playAlertSequence]);

  const handleStartGuard = useCallback((override?: { taskId?: CookTaskId; taskLabel?: string; minutes?: number }) => {
    stopAlarmLoop();
    stopGpsWatch();
    setCompletionMessage(null);
    setAlarmReason(null);

    if (override?.taskId) {
      setSelectedTaskIdState(override.taskId);
    }
    const mins = override?.minutes ? Math.max(1, Math.min(180, Math.round(override.minutes))) : targetMinutesRef.current;
    setTargetMinutesState(mins);
    targetMinutesRef.current = mins;
    setActiveTaskLabelOverride(override?.taskLabel?.trim() || null);
    const now = Date.now();
    startTimeRef.current = now;
    setElapsedSeconds(0);
    lastMidwayAtRef.current = now;
    setIsRunning(true);
    getAudioCtx();
    void requestWakeLock();

    if (enableMovementGuard && typeof navigator !== 'undefined' && navigator.geolocation) {
      setGpsStatus('active');
      setGpsStatusText(t.gpsReady);
      gpsWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          if (!homeCoordsRef.current) {
            if (accuracy <= 100) {
              homeCoordsRef.current = { lat: latitude, lon: longitude };
            }
            return;
          }
          const dist = haversineMeters(homeCoordsRef.current.lat, homeCoordsRef.current.lon, latitude, longitude);
          if (dist >= movementDistanceMeters && !alarmReasonRef.current && isRunningRef.current) {
            triggerAlarm('moved');
          }
        },
        () => {
          setGpsStatus('off');
          setGpsStatusText(t.gpsOff);
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
      );
    } else {
      setGpsStatus('off');
      setGpsStatusText(t.gpsOff);
    }
  }, [stopAlarmLoop, stopGpsWatch, getAudioCtx, requestWakeLock, enableMovementGuard, t.gpsReady, t.gpsOff, movementDistanceMeters, triggerAlarm]);

  const handleExtendMinutes = useCallback((addMinutes: number) => {
    const safeAdd = Math.max(1, Math.min(120, Math.round(addMinutes)));
    setTargetMinutesState((prev) => {
      const next = Math.min(180, prev + safeAdd);
      targetMinutesRef.current = next;
      return next;
    });
    if (alarmReasonRef.current === 'timeout') {
      stopAlarmLoop();
      setAlarmReason(null);
    }
  }, [stopAlarmLoop]);

  const handlePreviewVoice = useCallback(async () => {
    if (isTestingVoice) return;
    setIsTestingVoice(true);
    setPreviewNotice(null);
    try {
      const caller = callerName.trim() || '';
      await playAlertSequence('preview', t.scripts.preview(caller), true);
      setPreviewNotice('✅ ' + t.settings.previewVoiceBtn);
    } catch {
      setPreviewNotice('⚠️ 無法播放預覽音效');
    } finally {
      setIsTestingVoice(false);
    }
  }, [isTestingVoice, callerName, playAlertSequence, t]);

  // Countdown tick (repeats midway check-in every `midwayMinutes` minutes)
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - startTimeRef.current) / 1000);
      setElapsedSeconds(elapsed);
      const totalSec = targetMinutesRef.current * 60;
      const leftSec = totalSec - elapsed;

      if (leftSec <= 0 && !alarmReasonRef.current) {
        triggerAlarm('timeout');
        return;
      }

      if (
        enableMidwayReminder &&
        !alarmReasonRef.current &&
        leftSec > 10 &&
        now - lastMidwayAtRef.current >= midwayMinutes * 60 * 1000
      ) {
        lastMidwayAtRef.current = now;
        const caller = callerName.trim() || '';
        const elapsedMins = Math.max(1, Math.round(elapsed / 60));
        void playAlertSequence('midway', t.scripts.midway(caller, activeTaskLabelRef.current, elapsedMins), true);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, enableMidwayReminder, midwayMinutes, callerName, t, playAlertSequence, triggerAlarm]);

  // Hands-free SpeechRecognition voice dismiss — cleanly yields to XiaoJiaRen live voice & recorder!
  useEffect(() => {
    const Ctor = getSpeechRecCtor();
    const shouldListen = isRunning && enableVoiceDismiss && Boolean(Ctor) && !micBlockedByPeer;
    if (!shouldListen) {
      setBackgroundMicHold(false);
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
        recognitionRef.current = null;
      }
      setVoiceStatusText(micBlockedByPeer && isRunning ? t.voicePausedByChat : '');
      return;
    }

    let cancelled = false;
    let fatalError = false;
    let restartTimer = 0;
    const rec = new Ctor!();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = getCookingLanguageMeta(language).speechRecognitionLang;

    rec.onresult = (event: any) => {
      if (speakingNowRef.current) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = String(event.results[i]?.[0]?.transcript || '');
        if (!transcript || isAiAlarmEchoForLang(transcript, language)) continue;
        if (isVoiceDismissCommandForLang(transcript, language)) {
          handleConfirmStoveOff();
          return;
        }
      }
    };
    rec.onend = () => {
      if (fatalError || cancelled || !isRunningRef.current || micBlockedRef.current) return;
      // Add gentle backoff so mobile browsers never spin in a tight restart loop
      window.clearTimeout(restartTimer);
      restartTimer = window.setTimeout(() => {
        if (!fatalError && !cancelled && isRunningRef.current && !micBlockedRef.current) {
          try { rec.start(); } catch {}
        }
      }, 650);
    };
    rec.onerror = (event: any) => {
      const code = String(event?.error || '');
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        fatalError = true;
        setBackgroundMicHold(false);
        setVoiceStatusText('麥克風語音喊停未授權（請點按鈕解除）');
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
      setBackgroundMicHold(true);
      setVoiceStatusText(t.voiceListening);
    } catch {
      setBackgroundMicHold(false);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(restartTimer);
      setBackgroundMicHold(false);
      try { rec.abort(); } catch {}
      recognitionRef.current = null;
    };
  }, [isRunning, enableVoiceDismiss, micBlockedByPeer, language, t.voiceListening, t.voicePausedByChat, handleConfirmStoveOff]);

  // Kitchen Hardware Sensor Bridge connection
  const handleSensorEvent = useCallback((evt: KitchenSensorEvent) => {
    setLastSensorEvent(evt);
    if (evt.event === 'stove_on' || evt.event === 'flame_detected') {
      if (!isRunningRef.current) {
        handleStartGuard({
          taskLabel: evt.message || undefined,
          minutes: evt.minutes || sensorConfig.autoStartMinutes,
        });
      }
    } else if (evt.event === 'stove_off' || evt.event === 'flame_off') {
      // Safety rule: do NOT silently dismiss critical overheat/gas alarms from a single sensor off event
      if (alarmReasonRef.current === 'gas' || alarmReasonRef.current === 'overheat') {
        return;
      }
      if (isRunningRef.current || alarmReasonRef.current) {
        handleConfirmStoveOff();
      }
    } else if (evt.event === 'person_left' || evt.event === 'no_motion') {
      if (isRunningRef.current && !alarmReasonRef.current) {
        triggerAlarm('no_motion', evt.message);
      }
    } else if (evt.event === 'overheat') {
      triggerAlarm('overheat', evt.message);
    } else if (evt.event === 'gas_leak' || evt.event === 'smoke_alert') {
      triggerAlarm('gas', evt.message);
    }
  }, [handleStartGuard, handleConfirmStoveOff, sensorConfig.autoStartMinutes, triggerAlarm]);

  useEffect(() => {
    const handle = connectKitchenSensorTransport(sensorConfig, {
      onEvent: handleSensorEvent,
      onStatusChange: (status, detail) => {
        setSensorStatus(status);
        setSensorStatusDetail(detail || '');
      },
    });
    return () => handle.disconnect();
  }, [sensorConfig, handleSensorEvent]);

  // Custom voice IndexedDB actions
  const saveCustomVoiceSlot = useCallback(async (
    slot: CustomVoiceSlot,
    buffer: ArrayBuffer,
    fileName: string,
    mimeType: string,
    sourceType: 'record' | 'upload'
  ) => {
    const durationSec = await validateAndDecodeAudioBytes(buffer);
    const ok = await saveCustomVoice({
      slot,
      fileName,
      durationSec,
      sourceType,
      mimeType,
      updatedAt: Date.now(),
      audioBufferData: buffer,
    });
    if (!ok) throw new Error('STORAGE_FAILED');
    setCustomVoices(await getCustomVoiceMetaMap());
  }, []);

  const deleteCustomVoiceSlot = useCallback(async (slot: CustomVoiceSlot) => {
    await deleteCustomVoice(slot);
    setCustomVoices(await getCustomVoiceMetaMap());
  }, []);

  const previewCustomVoiceSlot = useCallback(async (slot: CustomVoiceSlot) => {
    const rec = await getCustomVoice(slot);
    if (!rec?.audioBufferData) return;
    const ctx = getAudioCtx();
    const buf = await decodeCustomAudioBuffer(ctx, rec.audioBufferData);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  }, [getAudioCtx]);

  // AI Function-Calling Tool Helpers (C-Plan)
  const getStatusSnapshot = useCallback((): CookingGuardStatusSnapshot => ({
    isRunning: isRunningRef.current,
    taskLabel: activeTaskLabelRef.current,
    targetMinutes: targetMinutesRef.current,
    remainingSeconds: Math.max(0, targetMinutesRef.current * 60 - elapsedSeconds),
    elapsedSeconds,
    alarmReason: alarmReasonRef.current,
    language,
    gpsStatus,
    sensorStatus,
  }), [elapsedSeconds, language, gpsStatus, sensorStatus]);

  const setMidwayReminderByTool = useCallback((minutes: number): string => {
    const num = Number(minutes);
    if (!Number.isFinite(num)) {
      return '請告訴我每隔幾分鐘要提醒一次（例如：每 2 分鐘提醒，或說「關閉中途提醒」）。';
    }
    if (num <= 0) {
      setEnableMidwayReminder(false);
      return '已關閉小灶神的間隔溫馨提醒。';
    }
    const clamped = Math.max(1, Math.min(60, Math.round(num)));
    setEnableMidwayReminder(true);
    setMidwayMinutes(clamped);
    return `已設定小灶神每 ${clamped} 分鐘溫馨提醒一次！`;
  }, [setEnableMidwayReminder, setMidwayMinutes]);

  const startGuardByTool = useCallback((args: { taskLabel?: string; taskId?: string; minutes?: number; midwayMinutes?: number }): string => {
    const validId: CookTaskId | undefined =
      args.taskId === 'soup' || args.taskId === 'stew' || args.taskId === 'boil' || args.taskId === 'fry'
        ? args.taskId
        : undefined;
    const mins = typeof args.minutes === 'number' && Number.isFinite(args.minutes)
      ? Math.max(1, Math.min(180, Math.round(args.minutes)))
      : (validId ? (taskPresets.find((p) => p.id === validId)?.defaultMinutes || 10) : targetMinutesRef.current);

    let midwayNote = '';
    if (typeof args.midwayMinutes === 'number' && Number.isFinite(args.midwayMinutes)) {
      if (args.midwayMinutes <= 0) {
        setEnableMidwayReminder(false);
        midwayNote = '，並已關閉間隔提醒';
      } else {
        const clampedMid = Math.max(1, Math.min(60, Math.round(args.midwayMinutes)));
        setEnableMidwayReminder(true);
        setMidwayMinutes(clampedMid);
        midwayNote = `，每 ${clampedMid} 分鐘提醒一次`;
      }
    }

    handleStartGuard({ taskId: validId, taskLabel: args.taskLabel, minutes: mins });
    return `已啟動小灶神守護：${args.taskLabel || (validId ? t.presets[validId] : activeTask.label)}，計時 ${mins} 分鐘${midwayNote}。`;
  }, [taskPresets, handleStartGuard, t.presets, activeTask.label, setEnableMidwayReminder, setMidwayMinutes]);

  const extendGuardByTool = useCallback((addMinutes: number): string => {
    if (!isRunningRef.current) return '目前沒有正在進行中的小灶神守護。';
    const safeAdd = Math.max(1, Math.min(120, Math.round(addMinutes || 5)));
    handleExtendMinutes(safeAdd);
    return `已為「${activeTaskLabelRef.current}」延長 ${safeAdd} 分鐘。`;
  }, [handleExtendMinutes]);

  const stopGuardByTool = useCallback((confirmedEmergency = false): string => {
    if (!isRunningRef.current && !alarmReasonRef.current) {
      return '目前沒有正在進行中的小灶神守護。';
    }
    // Safety double-confirmation: if an emergency alarm is actively sounding, require explicit confirmation
    if (alarmReasonRef.current && !confirmedEmergency) {
      return `目前警報正在響（原因：${alarmReasonRef.current}）！為了安全防誤關，請向使用者再次確認「確定已經把瓦斯／爐火關掉了嗎？」，確認後才呼叫 confirmedEmergency=true 或請使用者直接按下畫面上的紅色「我已關火」按鈕。`;
    }
    handleConfirmStoveOff();
    return '已確認關火並解除小灶神守護。';
  }, [handleConfirmStoveOff]);

  // Global cleanup on unmount
  useEffect(() => {
    return () => {
      stopAlarmLoop();
      stopGpsWatch();
      setBackgroundMicHold(false);
    };
  }, [stopAlarmLoop, stopGpsWatch]);

  const value: CookingGuardContextValue = {
    language,
    setLanguage,
    t,
    ownApiKey,
    setOwnApiKey,
    shareParentApiKey,
    setShareParentApiKey,
    effectiveApiKey,
    selectedVoiceName,
    setSelectedVoiceName,
    callerName,
    setCallerName,
    taskPresets,
    updateTaskPreset,
    selectedTaskId,
    setSelectedTaskId,
    activeTask,
    targetMinutes,
    setTargetMinutes,
    enableMidwayReminder,
    setEnableMidwayReminder,
    midwayMinutes,
    setMidwayMinutes,
    enableMovementGuard,
    setEnableMovementGuard,
    movementDistanceMeters,
    setMovementDistanceMeters,
    enableVoiceDismiss,
    setEnableVoiceDismiss,
    autoDimDelaySeconds,
    setAutoDimDelaySeconds,
    voiceSupported,
    customVoices,
    saveCustomVoiceSlot,
    deleteCustomVoiceSlot,
    previewCustomVoiceSlot,
    isRunning,
    elapsedSeconds,
    remainingSeconds,
    alarmReason,
    gpsStatus,
    gpsStatusText,
    voiceStatusText,
    isDimmed,
    setIsDimmed,
    completionMessage,
    previewNotice,
    isTestingVoice,
    sensorConfig,
    updateSensorConfig,
    sensorStatus,
    sensorStatusDetail,
    lastSensorEvent,
    handleStartGuard,
    handleConfirmStoveOff,
    handleExtendMinutes,
    handlePreviewVoice,
    getStatusSnapshot,
    startGuardByTool,
    setMidwayReminderByTool,
    extendGuardByTool,
    stopGuardByTool,
  };

  return (
    <CookingGuardContext.Provider value={value}>
      {children}
      {/* Fullscreen Emergency Alarm Portal */}
      {alarmReason &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="alertdialog"
            aria-modal="true"
            className="fixed inset-0 z-[100] bg-red-950/92 backdrop-blur-md flex items-center justify-center p-5 animate-fade-in"
          >
            <div className="w-full max-w-md rounded-3xl bg-surface border-4 border-red-500 p-6 text-center space-y-5 shadow-2xl">
              <div className="text-6xl animate-bounce" aria-hidden="true">
                {alarmReason === 'gas' ? '🚨' : alarmReason === 'overheat' ? '🔥' : '⚠️'}
              </div>
              <h2 className="text-2xl font-extrabold text-red-600 dark:text-red-400 leading-snug">
                {alarmReason === 'timeout' && t.alarmBannerTimeout}
                {alarmReason === 'moved' && t.alarmBannerMoved}
                {alarmReason === 'overheat' && t.alarmBannerOverheat}
                {alarmReason === 'gas' && t.alarmBannerGas}
                {alarmReason === 'no_motion' && t.alarmBannerNoMotion}
              </h2>
              <p className="text-base font-semibold text-content">
                {activeTask.icon} {effectiveTaskLabel} · {t.elapsed(formatCountdown(elapsedSeconds))}
              </p>
              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleConfirmStoveOff}
                  className="w-full min-h-[60px] rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xl font-extrabold shadow-lg transition-colors"
                >
                  ✅ {t.confirmOffBtn}
                </button>
                {alarmReason === 'timeout' && (
                  <button
                    type="button"
                    onClick={() => handleExtendMinutes(5)}
                    className="w-full min-h-[48px] rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-800 dark:text-amber-200 text-base font-bold transition-colors"
                  >
                    {t.extend5Btn}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </CookingGuardContext.Provider>
  );
};

export const useCookingGuard = (): CookingGuardContextValue => {
  const ctx = useContext(CookingGuardContext);
  if (!ctx) throw new Error('useCookingGuard must be used within CookingGuardProvider');
  return ctx;
};
