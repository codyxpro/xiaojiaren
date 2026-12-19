import React, { useRef, useState } from 'react';
import { useCookingGuard, MovementSensitivityMeters } from '../contexts/CookingGuardContext';
import { COOKING_LANGUAGES } from '../utils/cookingGuardI18n';
import {
  CUSTOM_VOICE_SLOTS,
  CustomVoiceSlot,
  MAX_CUSTOM_AUDIO_BYTES,
  MAX_RECORD_SECONDS,
  pickSupportedRecorderMimeType,
} from '../utils/customVoiceStorage';
import {
  SENSOR_SAMPLE_PAYLOAD,
  SensorTransportMode,
  getSensorTransportCapabilities,
  simulateKitchenSensorEvent,
} from '../utils/kitchenSensorBridge';
import { useMicLease } from '../utils/micCoordinator';
import VoicePickerGrid from './VoicePickerGrid';

interface CookingGuardSettingsViewProps {
  onBack: () => void;
  onGoHome: () => void;
}

// Keep hardware sensor UI hidden until ESP32 / Raspberry Pi / Arduino UNO setup is ready
const SHOW_HARDWARE_SENSOR_UI = false;

const CookingGuardSettingsView: React.FC<CookingGuardSettingsViewProps> = ({ onBack, onGoHome }) => {
  const {
    language,
    setLanguage,
    t,
    ownApiKey,
    setOwnApiKey,
    shareParentApiKey,
    setShareParentApiKey,
    selectedVoiceName,
    setSelectedVoiceName,
    callerName,
    setCallerName,
    taskPresets,
    updateTaskPreset,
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
    handlePreviewVoice,
    isTestingVoice,
    previewNotice,
    sensorConfig,
    updateSensorConfig,
    sensorStatus,
    sensorStatusDetail,
    lastSensorEvent,
  } = useCookingGuard();

  const [recordingSlot, setRecordingSlot] = useState<CustomVoiceSlot | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [copiedSample, setCopiedSample] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRefs = useRef<Partial<Record<CustomVoiceSlot, HTMLInputElement | null>>>({});

  // Hold shared mic lease while recording so XiaoJiaRen & background voice dismiss cleanly yield
  useMicLease('custom-voice-recorder', Boolean(recordingSlot));

  const stopRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch {}
    }
    setRecordingSlot(null);
    setRecordSeconds(0);
  };

  const startRecording = async (slot: CustomVoiceSlot) => {
    setRecordError(null);
    if (recordingSlot) {
      stopRecording();
      if (recordingSlot === slot) return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = pickSupportedRecorderMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        streamRef.current?.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        try {
          const buf = await blob.arrayBuffer();
          await saveCustomVoiceSlot(slot, buf, `${slot}-${Date.now()}.webm`, finalMime, 'record');
        } catch (err: any) {
          setRecordError(err?.message || '儲存錄音失敗，請重試');
        }
      };

      recorder.start();
      setRecordingSlot(slot);
      setRecordSeconds(0);
      let secs = 0;
      timerRef.current = window.setInterval(() => {
        secs += 1;
        setRecordSeconds(secs);
        if (secs >= MAX_RECORD_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch (err: any) {
      setRecordError(err?.message || '無法開啟麥克風權限');
    }
  };

  const handleUploadAudio = async (slot: CustomVoiceSlot, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRecordError(null);
    try {
      if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
        throw new Error('音檔超過 10MB 上限');
      }
      const buf = await file.arrayBuffer();
      await saveCustomVoiceSlot(slot, buf, file.name, file.type || 'audio/mpeg', 'upload');
    } catch (err: any) {
      setRecordError(err?.message || '不支援的音檔格式或解析失敗');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(SENSOR_SAMPLE_PAYLOAD);
      setCopiedSample(true);
      window.setTimeout(() => setCopiedSample(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const caps = getSensorTransportCapabilities();

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-background text-content">
      {/* Header */}
      <header className="shrink-0 px-4 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-zinc-200 dark:border-zinc-800 bg-surface/90 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content shrink-0 transition-colors"
          >
            ← {t.backBtn}
          </button>
          <h1 className="text-sm sm:text-base font-bold truncate">⚙️ {t.settings.heading}</h1>
        </div>
        <button
          type="button"
          onClick={onGoHome}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content shrink-0 transition-colors"
        >
          🏠 {t.homeBtn}
        </button>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(4rem,calc(env(safe-area-inset-bottom)+3rem))] custom-scrollbar">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Isolation Notice */}
          <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
            🔒 {t.settings.isolatedHint}
          </div>

          {/* 1. Language (6 Taiwan-common languages) */}
          <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <h2 className="text-sm font-bold text-content">🌐 {t.settings.languageLabel}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {COOKING_LANGUAGES.map((item) => {
                const active = language === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${
                      active
                        ? 'bg-amber-500/20 border-amber-500 text-content ring-1 ring-amber-500/30'
                        : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50'
                    }`}
                  >
                    <span className="text-base">{item.flag}</span>
                    <span className="truncate">{item.nativeLabel}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Independent API Key */}
          <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-3">
            <h2 className="text-sm font-bold text-content">🔑 {t.settings.apiKeySection}</h2>
            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={shareParentApiKey}
                onChange={(e) => setShareParentApiKey(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-amber-500 cursor-pointer"
              />
              <div>
                <p className="font-semibold text-content">{t.settings.shareKeyLabel}</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{t.settings.shareKeyHint}</p>
              </div>
            </label>
            <div className="space-y-1">
              <label htmlFor="cg-own-key" className="text-xs text-zinc-600 dark:text-zinc-400 block">
                {t.settings.ownApiKeyLabel}
              </label>
              <div className="relative">
                <input
                  id="cg-own-key"
                  type={showKey ? 'text' : 'password'}
                  value={ownApiKey}
                  onChange={(e) => setOwnApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full bg-background border border-zinc-300 dark:border-zinc-700 rounded-xl pl-3 pr-14 py-2 text-xs font-mono text-content outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs text-zinc-500 hover:text-content"
                >
                  {showKey ? '隱藏' : '顯示'}
                </button>
              </div>
            </div>
          </section>

          {/* 3. Voice & Caller Name */}
          <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-content">🎙️ {t.settings.voiceSection}</h2>
              <button
                type="button"
                disabled={isTestingVoice}
                onClick={() => void handlePreviewVoice()}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-800 dark:text-amber-200 disabled:opacity-50"
              >
                {isTestingVoice ? '...' : `🔊 ${t.settings.previewVoiceBtn}`}
              </button>
            </div>
            {previewNotice && <p className="text-xs text-emerald-600 dark:text-emerald-400">{previewNotice}</p>}
            <div className="space-y-1">
              <label htmlFor="cg-caller" className="text-xs text-zinc-600 dark:text-zinc-400 block">
                {t.settings.callerLabel}
              </label>
              <input
                id="cg-caller"
                type="text"
                value={callerName}
                onChange={(e) => setCallerName(e.target.value)}
                placeholder={t.settings.callerPlaceholder}
                className="w-full bg-background border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-content outline-none focus:border-amber-500"
              />
            </div>
            <VoicePickerGrid
              selectedVoice={selectedVoiceName}
              onSelect={setSelectedVoiceName}
              accent="amber"
              columnsClass="grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
              maxHeightClass=""
            />
          </section>

          {/* 4. Custom Family Recordings (IndexedDB) */}
          <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-content">💌 {t.settings.customVoiceTitle}</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{t.settings.customVoiceHint}</p>
            </div>
            {recordError && (
              <p role="alert" className="text-xs text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-1.5">
                ⚠️ {recordError}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CUSTOM_VOICE_SLOTS.map((slot) => {
                const meta = customVoices[slot];
                const isRec = recordingSlot === slot;
                return (
                  <div
                    key={slot}
                    className={`p-3 rounded-xl border space-y-2 ${
                      isRec
                        ? 'border-red-500 bg-red-500/10'
                        : meta
                          ? 'border-emerald-500/45 bg-emerald-500/5'
                          : 'border-zinc-200 dark:border-zinc-800 bg-background/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-content">{t.settings.slotLabels[slot]}</span>
                      <span className="text-[0.6875rem] font-mono text-zinc-500">
                        {isRec ? `● ${recordSeconds}s / ${MAX_RECORD_SECONDS}s` : meta ? `${meta.durationSec}s` : '未錄製'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void startRecording(slot)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          isRec
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                        }`}
                      >
                        {isRec ? `⏹ ${t.settings.stopRecordBtn}` : `🎤 ${t.settings.recordBtn}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRefs.current[slot]?.click()}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700"
                      >
                        📁 {t.settings.uploadBtn}
                      </button>
                      <input
                        ref={(el) => { fileInputRefs.current[slot] = el; }}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => void handleUploadAudio(slot, e)}
                      />
                      {meta && (
                        <>
                          <button
                            type="button"
                            onClick={() => void previewCustomVoiceSlot(slot)}
                            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35"
                          >
                            ▶ {t.settings.playBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteCustomVoiceSlot(slot)}
                            className="px-2 py-1 rounded-lg text-xs text-red-500 hover:bg-red-500/10"
                          >
                            {t.settings.deleteBtn}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5. Task Presets */}
          <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <h2 className="text-sm font-bold text-content">🍲 {t.settings.taskPresetsTitle}</h2>
            <div className="space-y-2">
              {taskPresets.map((p) => (
                <div key={p.id} className="flex items-center gap-2">
                  <span className="text-lg shrink-0">{p.icon}</span>
                  <input
                    type="text"
                    value={p.customLabel ? p.label : t.presets[p.id]}
                    onChange={(e) => updateTaskPreset(p.id, { label: e.target.value })}
                    className="flex-1 min-w-0 bg-background border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content outline-none focus:border-amber-500"
                  />
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={p.defaultMinutes}
                    onChange={(e) => updateTaskPreset(p.id, { defaultMinutes: Number(e.target.value) || 1 })}
                    className="w-16 bg-background border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-center font-mono text-content outline-none focus:border-amber-500"
                  />
                  <span className="text-xs text-zinc-500 shrink-0">{t.minutesUnit}</span>
                </div>
              ))}
            </div>
          </section>

          {/* 6. Guard Options */}
          <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-3">
            <h2 className="text-sm font-bold text-content">🛡️ {t.settings.guardOptionsTitle}</h2>
            <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
              <span className="font-medium text-content">{t.settings.midwayEnable}</span>
              <input
                type="checkbox"
                checked={enableMidwayReminder}
                onChange={(e) => setEnableMidwayReminder(e.target.checked)}
                className="w-4 h-4 accent-amber-500 cursor-pointer"
              />
            </label>
            {enableMidwayReminder && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs pl-2">
                {[1, 2, 3, 5, 10].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMidwayMinutes(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs border font-semibold transition-colors ${
                      midwayMinutes === m
                        ? 'bg-amber-500/20 border-amber-500 text-content'
                        : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:border-amber-500/40'
                    }`}
                  >
                    {m} {t.minutesUnit}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={midwayMinutes}
                  onChange={(e) => setMidwayMinutes(Number(e.target.value) || 1)}
                  className="w-16 bg-background border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-content outline-none focus:border-amber-500"
                />
                <span className="text-zinc-500">{t.minutesUnit}</span>
              </div>
            )}
            <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
              <span className="font-medium text-content">{t.settings.movementEnable}</span>
              <input
                type="checkbox"
                checked={enableMovementGuard}
                onChange={(e) => setEnableMovementGuard(e.target.checked)}
                className="w-4 h-4 accent-amber-500 cursor-pointer"
              />
            </label>
            {enableMovementGuard && (
              <div className="flex items-center gap-2 flex-wrap pl-2">
                <span className="text-xs text-zinc-500">{t.settings.distanceLabel}:</span>
                {([50, 80, 150] as MovementSensitivityMeters[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMovementDistanceMeters(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs border font-medium ${
                      movementDistanceMeters === m
                        ? 'bg-amber-500/20 border-amber-500 text-content'
                        : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-500'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
              <span className="font-medium text-content">
                {t.settings.voiceDismissEnable}
                {!voiceSupported && <span className="text-zinc-500 ml-1">(此瀏覽器不支援)</span>}
              </span>
              <input
                type="checkbox"
                disabled={!voiceSupported}
                checked={enableVoiceDismiss && voiceSupported}
                onChange={(e) => setEnableVoiceDismiss(e.target.checked)}
                className="w-4 h-4 accent-amber-500 cursor-pointer disabled:opacity-40"
              />
            </label>

            {/* Auto Power-Save Screen Dim Delay */}
            <div className="pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
              <span className="text-xs font-semibold text-content block">🌙 {t.settings.autoDimTitle}</span>
              <div className="grid grid-cols-5 gap-1.5">
                {([5, 10, 30, 60, 0] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setAutoDimDelaySeconds(sec)}
                    className={`py-2 px-1 rounded-xl text-xs font-bold border transition-colors ${
                      autoDimDelaySeconds === sec
                        ? 'bg-amber-500/20 border-amber-500 text-content'
                        : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:border-amber-500/40'
                    }`}
                  >
                    {sec === 0 ? t.settings.autoDimOff : t.settings.autoDimSec(sec)}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 7. Reserved Kitchen Hardware Sensor Bridge (hidden until hardware is ready) */}
          {SHOW_HARDWARE_SENSOR_UI && (
          <details className="rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <summary className="px-4 py-3.5 text-sm font-bold text-content cursor-pointer flex items-center justify-between gap-2 hover:bg-zinc-200/30 dark:hover:bg-zinc-800/30">
              <span>{t.settings.sensorTitle}</span>
              <span
                className={`text-[0.6875rem] px-2 py-0.5 rounded-full font-semibold ${
                  sensorStatus === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : sensorStatus === 'error' || sensorStatus === 'unsupported'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {sensorStatus}
              </span>
            </summary>
            <div className="p-4 pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-3 text-xs">
              <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">{t.settings.sensorHint}</p>

              <div className="space-y-1">
                <span className="font-semibold text-content block">{t.settings.sensorTransportLabel}</span>
                <select
                  value={sensorConfig.transport}
                  onChange={(e) => updateSensorConfig({ transport: e.target.value as SensorTransportMode })}
                  className="w-full bg-background border border-zinc-300 dark:border-zinc-700 rounded-xl p-2 text-xs text-content outline-none focus:border-amber-500"
                >
                  <option value="disabled">停用（預設・零耗電）</option>
                  <option value="wss">Wi-Fi / WSS 加密 WebSocket（推薦・全平台）</option>
                  <option value="ble">BLE 藍牙（預留介面・{caps.ble ? '此裝置可用' : 'iOS Safari 不支援'}）</option>
                  <option value="serial">USB Serial（預留介面・Arduino UNO・{caps.serial ? '此裝置可用' : '僅桌機 Chrome/Edge'}）</option>
                </select>
              </div>

              {sensorConfig.transport === 'wss' && (
                <div className="space-y-2">
                  <input
                    type="url"
                    value={sensorConfig.wssUrl}
                    onChange={(e) => updateSensorConfig({ wssUrl: e.target.value })}
                    placeholder={t.settings.sensorWssPlaceholder}
                    className="w-full bg-background border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={sensorConfig.deviceToken}
                    onChange={(e) => updateSensorConfig({ deviceToken: e.target.value })}
                    placeholder={t.settings.sensorTokenPlaceholder}
                    className="w-full bg-background border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-amber-500"
                  />
                </div>
              )}

              {sensorStatusDetail && (
                <p className="text-xs px-2.5 py-1.5 rounded-lg bg-background border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                  {sensorStatusDetail}
                </p>
              )}

              {/* Sample JSON Payload */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-content">標準事件格式（kitchen-sensor-v1）</span>
                  <button
                    type="button"
                    onClick={() => void handleCopySample()}
                    className="px-2.5 py-1 rounded-lg bg-primary/15 text-primary border border-primary/30 text-xs font-semibold"
                  >
                    {copiedSample ? `✅ ${t.settings.sensorCopied}` : t.settings.sensorCopySample}
                  </button>
                </div>
                <pre className="p-2.5 rounded-xl bg-zinc-950 text-zinc-200 text-[0.6875rem] overflow-x-auto font-mono leading-relaxed">
                  {SENSOR_SAMPLE_PAYLOAD}
                </pre>
              </div>

              {/* Simulator Buttons */}
              <div className="space-y-2 pt-1 border-t border-zinc-200/80 dark:border-zinc-800">
                <p className="font-semibold text-content">{t.settings.sensorSimTitle}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => simulateKitchenSensorEvent('flame_detected', { minutes: 10 })}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 font-semibold"
                  >
                    🔥 {t.settings.simStoveOn}
                  </button>
                  <button
                    type="button"
                    onClick={() => simulateKitchenSensorEvent('no_motion')}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 border border-indigo-500/40 font-semibold"
                  >
                    🚶 {t.settings.simNoMotion}
                  </button>
                  <button
                    type="button"
                    onClick={() => simulateKitchenSensorEvent('overheat')}
                    className="px-2.5 py-1.5 rounded-lg bg-orange-500/20 text-orange-800 dark:text-orange-200 border border-orange-500/40 font-semibold"
                  >
                    🌡️ {t.settings.simOverheat}
                  </button>
                  <button
                    type="button"
                    onClick={() => simulateKitchenSensorEvent('gas_leak')}
                    className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/40 font-semibold"
                  >
                    🚨 {t.settings.simGas}
                  </button>
                  <button
                    type="button"
                    onClick={() => simulateKitchenSensorEvent('flame_off')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40 font-semibold"
                  >
                    ✅ {t.settings.simStoveOff}
                  </button>
                </div>
                {lastSensorEvent && (
                  <p className="text-xs font-mono text-zinc-500">
                    最近事件：{lastSensorEvent.event} ({lastSensorEvent.source})
                  </p>
                )}
              </div>
            </div>
          </details>
          )}
        </div>
      </div>
    </div>
  );
};

export default CookingGuardSettingsView;
