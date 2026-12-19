export type CustomVoiceSlot = 'timeout' | 'moved' | 'midway' | 'dismiss';

export const CUSTOM_VOICE_SLOTS: readonly CustomVoiceSlot[] = [
  'timeout',
  'moved',
  'midway',
  'dismiss',
];

export const MAX_CUSTOM_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB per slot
export const MAX_RECORD_SECONDS = 30;

export interface CustomVoiceMeta {
  slot: CustomVoiceSlot;
  fileName: string;
  durationSec: number;
  sourceType: 'record' | 'upload';
  mimeType: string;
  updatedAt: number;
}

export interface CustomVoiceRecord extends CustomVoiceMeta {
  audioBufferData: ArrayBuffer;
}

const DB_NAME = 'cooking_guard_custom_voices_v1';
const STORE_NAME = 'recordings';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;

const openCustomVoiceDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
};

export const pickSupportedRecorderMimeType = (): string => {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return '';
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
};

export const decodeCustomAudioBuffer = async (
  ctx: AudioContext,
  bufferData: ArrayBuffer
): Promise<AudioBuffer> => {
  // Always clone before decodeAudioData because browsers detach the input ArrayBuffer.
  return ctx.decodeAudioData(bufferData.slice(0));
};

export const validateAndDecodeAudioBytes = async (
  rawBuffer: ArrayBuffer
): Promise<number> => {
  if (!rawBuffer || rawBuffer.byteLength === 0) {
    throw new Error('EMPTY_AUDIO');
  }
  if (rawBuffer.byteLength > MAX_CUSTOM_AUDIO_BYTES) {
    throw new Error('FILE_TOO_LARGE');
  }
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('NO_AUDIO_CONTEXT');
  }
  const tempCtx = new AudioCtx();
  try {
    const decoded = await tempCtx.decodeAudioData(rawBuffer.slice(0));
    if (!decoded || decoded.duration <= 0.05) {
      throw new Error('AUDIO_TOO_SHORT');
    }
    return Math.round(decoded.duration * 10) / 10;
  } finally {
    if ((tempCtx.state as AudioContextState) !== 'closed') {
      void tempCtx.close().catch(() => {});
    }
  }
};

export const saveCustomVoice = async (record: CustomVoiceRecord): Promise<boolean> => {
  const db = await openCustomVoiceDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const clonedRecord: CustomVoiceRecord = {
        ...record,
        audioBufferData: record.audioBufferData.slice(0),
      };
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(clonedRecord);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
};

export const getCustomVoice = async (slot: CustomVoiceSlot): Promise<CustomVoiceRecord | null> => {
  const db = await openCustomVoiceDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(slot);
      req.onsuccess = () => {
        const res = req.result as CustomVoiceRecord | undefined;
        resolve(res?.audioBufferData ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const getAllCustomVoices = async (): Promise<CustomVoiceRecord[]> => {
  const db = await openCustomVoiceDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as CustomVoiceRecord[]) || [];
        resolve(list.filter((r) => Boolean(r?.slot && r?.audioBufferData)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
};

export const getCustomVoiceMetaMap = async (): Promise<
  Partial<Record<CustomVoiceSlot, CustomVoiceMeta>>
> => {
  const records = await getAllCustomVoices();
  const map: Partial<Record<CustomVoiceSlot, CustomVoiceMeta>> = {};
  for (const r of records) {
    map[r.slot] = {
      slot: r.slot,
      fileName: r.fileName,
      durationSec: r.durationSec,
      sourceType: r.sourceType,
      mimeType: r.mimeType,
      updatedAt: r.updatedAt,
    };
  }
  return map;
};

export const deleteCustomVoice = async (slot: CustomVoiceSlot): Promise<void> => {
  const db = await openCustomVoiceDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
};
