/**
 * Reserved Kitchen Hardware Sensor Bridge (Schema: kitchen-sensor-v1)
 *
 * Allows future ESP32, Raspberry Pi, or Arduino UNO kitchen monitoring nodes
 * to trigger Cooking Guard through a single normalized event interface.
 *
 * Recommended deployment:
 * - Primary transport: Wi-Fi (`wss://` secure WebSocket, works on iOS/Android/Desktop).
 * - Auxiliary adapters: `ble` (Web Bluetooth, Android/Desktop Chrome only — iOS Safari unsupported)
 *   and `serial` (Web Serial for desktop USB Arduino UNO debugging).
 * - Settings are stored independently in localStorage (`cooking_guard_sensor_v1`)
 *   and are never mixed into XiaoJiaRen settings or memory backups.
 */

export const KITCHEN_SENSOR_SCHEMA = 'kitchen-sensor-v1' as const;
export const SENSOR_CONFIG_STORAGE_KEY = 'cooking_guard_sensor_v1';
export const SENSOR_CUSTOM_EVENT_NAME = 'cooking-guard:sensor-event';

export type SensorSource = 'esp32' | 'raspberry-pi' | 'arduino-uno' | 'home-assistant' | 'simulator';
export type SensorTransportMode = 'disabled' | 'wss' | 'ble' | 'serial';
export type SensorEventType =
  | 'stove_on'
  | 'flame_detected'
  | 'stove_off'
  | 'flame_off'
  | 'person_left'
  | 'no_motion'
  | 'overheat'
  | 'gas_leak'
  | 'smoke_alert';

export interface KitchenSensorMetrics {
  tempC?: number;
  gasPpm?: number;
  smokeLevel?: number;
  motionDetected?: boolean;
}

export interface KitchenSensorEvent {
  schema: typeof KITCHEN_SENSOR_SCHEMA;
  deviceId: string;
  source: SensorSource;
  event: SensorEventType;
  metrics?: KitchenSensorMetrics;
  minutes?: number;
  message?: string;
  token?: string;
  ts: number;
}

export interface KitchenSensorConfig {
  transport: SensorTransportMode;
  wssUrl: string;
  deviceToken: string;
  autoStartMinutes: number;
}

export type SensorConnectionStatus = 'disabled' | 'connecting' | 'connected' | 'unsupported' | 'error';

export const DEFAULT_SENSOR_CONFIG: KitchenSensorConfig = {
  transport: 'disabled',
  wssUrl: '',
  deviceToken: '',
  autoStartMinutes: 15,
};

const VALID_EVENTS = new Set<SensorEventType>([
  'stove_on',
  'flame_detected',
  'stove_off',
  'flame_off',
  'person_left',
  'no_motion',
  'overheat',
  'gas_leak',
  'smoke_alert',
]);

const VALID_SOURCES = new Set<SensorSource>([
  'esp32',
  'raspberry-pi',
  'arduino-uno',
  'home-assistant',
  'simulator',
]);

export const SENSOR_SAMPLE_PAYLOAD = JSON.stringify(
  {
    schema: KITCHEN_SENSOR_SCHEMA,
    deviceId: 'kitchen-esp32-01',
    source: 'esp32',
    event: 'flame_detected',
    minutes: 15,
    metrics: {
      tempC: 78.5,
      gasPpm: 180,
      smokeLevel: 0.12,
      motionDetected: true,
    },
    message: '偵測到爐火已開啟',
    token: 'optional-pair-token',
    ts: Date.now(),
  },
  null,
  2
);

export const loadSensorConfig = (): KitchenSensorConfig => {
  try {
    const raw = localStorage.getItem(SENSOR_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_SENSOR_CONFIG;
    const parsed = JSON.parse(raw);
    const transport: SensorTransportMode =
      parsed.transport === 'wss' || parsed.transport === 'ble' || parsed.transport === 'serial'
        ? parsed.transport
        : 'disabled';
    const autoMins = Number(parsed.autoStartMinutes);
    return {
      transport,
      wssUrl: typeof parsed.wssUrl === 'string' ? parsed.wssUrl.trim() : '',
      deviceToken: typeof parsed.deviceToken === 'string' ? parsed.deviceToken.trim() : '',
      autoStartMinutes: Number.isFinite(autoMins) && autoMins >= 1 && autoMins <= 180 ? Math.round(autoMins) : 15,
    };
  } catch {
    return DEFAULT_SENSOR_CONFIG;
  }
};

export const saveSensorConfig = (config: KitchenSensorConfig): void => {
  try {
    localStorage.setItem(SENSOR_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
};

export const getSensorTransportCapabilities = () => ({
  wss: typeof WebSocket !== 'undefined',
  ble: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
  serial: typeof navigator !== 'undefined' && 'serial' in navigator,
});

export const isValidWssUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'wss:';
  } catch {
    return false;
  }
};

export const parseKitchenSensorEvent = (
  input: unknown,
  expectedToken?: string
): KitchenSensorEvent | null => {
  let obj: any = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  if (obj.schema !== KITCHEN_SENSOR_SCHEMA) return null;
  if (!VALID_EVENTS.has(obj.event)) return null;

  if (expectedToken && expectedToken.trim()) {
    if (typeof obj.token !== 'string' || obj.token.trim() !== expectedToken.trim()) {
      return null;
    }
  }

  const source: SensorSource = VALID_SOURCES.has(obj.source) ? obj.source : 'esp32';
  const metrics: KitchenSensorMetrics | undefined =
    obj.metrics && typeof obj.metrics === 'object'
      ? {
          tempC: typeof obj.metrics.tempC === 'number' && Number.isFinite(obj.metrics.tempC) ? obj.metrics.tempC : undefined,
          gasPpm: typeof obj.metrics.gasPpm === 'number' && Number.isFinite(obj.metrics.gasPpm) ? obj.metrics.gasPpm : undefined,
          smokeLevel: typeof obj.metrics.smokeLevel === 'number' && Number.isFinite(obj.metrics.smokeLevel) ? obj.metrics.smokeLevel : undefined,
          motionDetected: typeof obj.metrics.motionDetected === 'boolean' ? obj.metrics.motionDetected : undefined,
        }
      : undefined;

  return {
    schema: KITCHEN_SENSOR_SCHEMA,
    deviceId: typeof obj.deviceId === 'string' && obj.deviceId.trim() ? obj.deviceId.trim().slice(0, 64) : 'kitchen-node',
    source,
    event: obj.event,
    metrics,
    minutes:
      typeof obj.minutes === 'number' && Number.isFinite(obj.minutes) && obj.minutes >= 1 && obj.minutes <= 180
        ? Math.round(obj.minutes)
        : undefined,
    message: typeof obj.message === 'string' ? obj.message.trim().slice(0, 140) : undefined,
    ts: typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : Date.now(),
  };
};

export interface SensorTransportHandle {
  disconnect: () => void;
}

/**
 * Connects the selected hardware sensor transport and forwards validated events
 * with basic per-event rate limiting (1.5s) to guard against noisy hardware spikes.
 */
export function connectKitchenSensorTransport(
  config: KitchenSensorConfig,
  handlers: {
    onEvent: (event: KitchenSensorEvent) => void;
    onStatusChange: (status: SensorConnectionStatus, detail?: string) => void;
  }
): SensorTransportHandle {
  const lastEventAt = new Map<string, number>();
  const emitSafe = (evt: KitchenSensorEvent) => {
    const now = Date.now();
    const prev = lastEventAt.get(evt.event) || 0;
    if (evt.source !== 'simulator' && now - prev < 1500) return;
    lastEventAt.set(evt.event, now);
    handlers.onEvent(evt);
  };

  // Always listen for local custom events (great for prototyping & Home Assistant web embeds)
  const onCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    const parsed = parseKitchenSensorEvent(detail, config.deviceToken);
    if (parsed) emitSafe(parsed);
  };
  window.addEventListener(SENSOR_CUSTOM_EVENT_NAME, onCustomEvent);

  let ws: WebSocket | null = null;
  let closedManually = false;

  if (config.transport === 'disabled') {
    handlers.onStatusChange('disabled');
  } else if (config.transport === 'ble') {
    const caps = getSensorTransportCapabilities();
    if (!caps.ble) {
      handlers.onStatusChange('unsupported', '此瀏覽器不支援 Web Bluetooth（iPhone Safari 請改用 Wi-Fi WSS）');
    } else {
      handlers.onStatusChange('disabled', '已預留 BLE 配對介面；正式場域建議使用 Wi-Fi WSS 支援全平台');
    }
  } else if (config.transport === 'serial') {
    const caps = getSensorTransportCapabilities();
    if (!caps.serial) {
      handlers.onStatusChange('unsupported', 'Web Serial 僅支援桌機版 Chrome / Edge USB 連接 Arduino UNO');
    } else {
      handlers.onStatusChange('disabled', '已預留 Arduino UNO USB Serial 接口；正式場域建議經 Raspberry Pi / ESP32 轉發 WSS');
    }
  } else if (config.transport === 'wss') {
    if (!config.wssUrl || !isValidWssUrl(config.wssUrl)) {
      handlers.onStatusChange('error', '請輸入有效的加密 WebSocket 網址（必須以 wss:// 開頭）');
    } else {
      try {
        handlers.onStatusChange('connecting');
        ws = new WebSocket(config.wssUrl);
        ws.onopen = () => {
          if (closedManually) return;
          handlers.onStatusChange('connected', `已連線至 ${config.wssUrl}`);
        };
        ws.onmessage = (msg) => {
          const parsed = parseKitchenSensorEvent(msg.data, config.deviceToken);
          if (parsed) emitSafe(parsed);
        };
        ws.onerror = () => {
          if (closedManually) return;
          handlers.onStatusChange('error', 'WSS 連線失敗，請檢查網址、憑證與 vercel.json CSP 白名單');
        };
        ws.onclose = () => {
          if (closedManually) return;
          handlers.onStatusChange('error', 'WSS 連線已中斷');
        };
      } catch (err: any) {
        handlers.onStatusChange('error', err?.message || '無法建立 WSS 連線');
      }
    }
  }

  return {
    disconnect: () => {
      closedManually = true;
      window.removeEventListener(SENSOR_CUSTOM_EVENT_NAME, onCustomEvent);
      if (ws) {
        try { ws.close(); } catch {}
        ws = null;
      }
    },
  };
}

export const simulateKitchenSensorEvent = (
  event: SensorEventType,
  extra?: Partial<Pick<KitchenSensorEvent, 'minutes' | 'message' | 'metrics'>>
): void => {
  const payload: KitchenSensorEvent = {
    schema: KITCHEN_SENSOR_SCHEMA,
    deviceId: 'kitchen-simulator',
    source: 'simulator',
    event,
    minutes: extra?.minutes,
    message: extra?.message,
    metrics: extra?.metrics,
    ts: Date.now(),
  };
  window.dispatchEvent(new CustomEvent(SENSOR_CUSTOM_EVENT_NAME, { detail: payload }));
};
