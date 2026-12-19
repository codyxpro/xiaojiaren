import React, { useEffect, useState } from 'react';
import { formatCountdown, useCookingGuard } from '../contexts/CookingGuardContext';
import { COOKING_LANGUAGES } from '../utils/cookingGuardI18n';
import CookingGuardSettingsView from './CookingGuardSettingsView';
import CookingFlameAnimation from './CookingFlameAnimation';

interface CookingGuardViewProps {
  onGoHome: () => void;
}

const CookingGuardView: React.FC<CookingGuardViewProps> = ({ onGoHome }) => {
  const {
    language,
    setLanguage,
    t,
    taskPresets,
    selectedTaskId,
    setSelectedTaskId,
    activeTask,
    targetMinutes,
    setTargetMinutes,
    enableMidwayReminder,
    midwayMinutes,
    autoDimDelaySeconds,
    alarmReason,
    gpsStatus,
    gpsStatusText,
    voiceStatusText,
    isRunning,
    elapsedSeconds,
    remainingSeconds,
    isDimmed,
    setIsDimmed,
    completionMessage,
    customVoices,
    sensorStatus,
    handleStartGuard,
    handleConfirmStoveOff,
    handleExtendMinutes,
  } = useCookingGuard();

  const [viewMode, setViewMode] = useState<'main' | 'settings'>('main');

  // Auto power-save screen dim timer while actively guarding on this screen
  useEffect(() => {
    if (!isRunning || viewMode !== 'main' || isDimmed || alarmReason || autoDimDelaySeconds <= 0) {
      return;
    }

    let timerId = 0;
    const scheduleDim = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setIsDimmed(true);
      }, autoDimDelaySeconds * 1000);
    };

    scheduleDim();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'keydown'];
    events.forEach((evt) => window.addEventListener(evt, scheduleDim, { passive: true }));
    return () => {
      window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, scheduleDim));
    };
  }, [isRunning, viewMode, isDimmed, alarmReason, autoDimDelaySeconds, setIsDimmed]);

  if (viewMode === 'settings') {
    return (
      <CookingGuardSettingsView
        onBack={() => setViewMode('main')}
        onGoHome={onGoHome}
      />
    );
  }

  const totalSec = Math.max(60, targetMinutes * 60);
  const progress = isRunning ? Math.min(100, Math.max(0, Math.round((remainingSeconds / totalSec) * 100))) : 100;
  const customVoiceCount = Object.keys(customVoices).length;

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-background text-content relative">
      {/* Screen Dim Power-Save Overlay */}
      {isDimmed && isRunning && (
        <button
          type="button"
          onClick={() => setIsDimmed(false)}
          className="fixed inset-0 z-[90] bg-black/95 flex flex-col items-center justify-center gap-4 text-zinc-400 p-6"
        >
          <CookingFlameAnimation
            size="md"
            active
            urgent={remainingSeconds <= 60}
            progressPercent={progress}
          />
          <p className={`text-5xl font-mono font-bold tabular-nums ${remainingSeconds <= 60 ? 'text-red-400' : 'text-amber-400/85'}`}>
            {formatCountdown(remainingSeconds)}
          </p>
          <p className="text-sm">{activeTask.icon} {activeTask.label}</p>
          <p className="text-xs text-zinc-500 mt-4">{t.dimWakeHint}</p>
        </button>
      )}

      {/* Top Header */}
      <header className="shrink-0 px-4 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-zinc-200 dark:border-zinc-800 bg-surface/90 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-10 h-10 rounded-full bg-gradient-to-br from-amber-500 to-red-500 flex items-center justify-center text-white text-xl shadow-lg shrink-0 ${isRunning ? 'animate-pulse' : ''}`}>
            🔥
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-content truncate">{t.title}</h1>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{t.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('settings')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-800 dark:text-amber-200 transition-colors"
          >
            ⚙️ {t.settingsBtn}
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
          >
            🏠 {t.homeBtn}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 custom-scrollbar">
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Quick Language Strip */}
          {!isRunning && (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar" aria-label={t.settings.languageLabel}>
              {COOKING_LANGUAGES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLanguage(item.code)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-colors shrink-0 ${
                    language === item.code
                      ? 'bg-amber-500 text-white border-amber-500 font-semibold'
                      : 'bg-surface border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50'
                  }`}
                >
                  {item.flag} {item.nativeLabel}
                </button>
              ))}
            </div>
          )}

          {completionMessage && !isRunning && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-emerald-500/15 border-2 border-emerald-500/45 text-emerald-800 dark:text-emerald-200 text-sm font-bold text-center animate-fade-in-up"
            >
              {completionMessage}
            </div>
          )}

          {!isRunning ? (
            <>
              {/* Ambient idle gas stove pilot preview */}
              <div className="flex flex-col items-center justify-center py-1">
                <CookingFlameAnimation
                  size="md"
                  active={false}
                  statusLabel={t.title}
                />
              </div>

              {/* Step 1: Task Cards */}
              <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-3 shadow-sm">
                <h2 className="text-sm font-bold text-content">{t.step1}</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {taskPresets.map((p) => {
                    const active = selectedTaskId === p.id;
                    const label = p.customLabel ? p.label : t.presets[p.id];
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedTaskId(p.id)}
                        className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center gap-3 ${
                          active
                            ? 'bg-amber-500/15 border-amber-500 shadow-sm'
                            : 'bg-background border-zinc-200 dark:border-zinc-800 hover:border-amber-500/45'
                        }`}
                      >
                        <span className="text-2xl shrink-0">{p.icon}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-content truncate">{label}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {p.defaultMinutes} {t.minutesUnit}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 2: Time Adjuster */}
              <section className="p-4 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 space-y-3 shadow-sm">
                <h2 className="text-sm font-bold text-content">{t.step2}</h2>
                <div className="flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => setTargetMinutes(targetMinutes - 1)}
                    className="w-12 h-12 rounded-2xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xl font-bold transition-colors"
                    aria-label="-1"
                  >
                    −
                  </button>
                  <div className="text-center min-w-[110px]">
                    <p className="text-4xl font-mono font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                      {targetMinutes}
                    </p>
                    <p className="text-xs text-zinc-500">{t.minutesUnit}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTargetMinutes(targetMinutes + 1)}
                    className="w-12 h-12 rounded-2xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xl font-bold transition-colors"
                    aria-label="+1"
                  >
                    ＋
                  </button>
                </div>
                <div className="flex justify-center gap-2 flex-wrap">
                  {[3, 5, 10, 15, 30, 45].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTargetMinutes(m)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        targetMinutes === m
                          ? 'bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-200'
                          : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {m} {t.minutesUnit}
                    </button>
                  ))}
                </div>
              </section>

              {/* Status Summary Pills */}
              <div className="flex flex-wrap gap-1.5 text-[11px] justify-center">
                {enableMidwayReminder && (
                  <span className="px-2.5 py-1 rounded-full bg-surface border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                    🔔 {t.midwayHint(midwayMinutes)}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full bg-surface border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                  💌 家人錄音：{customVoiceCount}/4
                </span>
                {sensorStatus === 'connected' && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                    🔌 感測器已連線
                  </span>
                )}
              </div>

              {/* Start Big Button */}
              <button
                type="button"
                onClick={() => handleStartGuard()}
                className="w-full min-h-[64px] rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 hover:from-amber-400 hover:to-red-400 text-white text-xl font-extrabold shadow-xl shadow-orange-500/30 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
              >
                <span>🔥</span>
                <span>{t.startBtn}</span>
              </button>
            </>
          ) : (
            /* Active Guard Running View */
            <section className={`p-6 rounded-3xl bg-surface border-2 shadow-xl space-y-4 text-center animate-fade-in-up transition-colors ${
              remainingSeconds <= 60 ? 'border-red-500/80 shadow-red-500/20' : 'border-amber-500/60'
            }`}>
              <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-bold ${
                remainingSeconds <= 60
                  ? 'bg-red-500/15 border-red-500/50 text-red-700 dark:text-red-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200'
              }`}>
                <span className="animate-pulse">🔥</span>
                <span>{activeTask.icon} {activeTask.label}</span>
              </div>

              <CookingFlameAnimation
                size="lg"
                active
                urgent={remainingSeconds <= 60}
                progressPercent={progress}
                statusLabel={t.runningTitle}
              />

              <div className="space-y-1">
                <p className="text-xs text-zinc-500 font-medium">{t.remainingLabel}</p>
                <p className={`text-6xl sm:text-7xl font-mono font-extrabold tabular-nums tracking-tight ${
                  remainingSeconds <= 60
                    ? 'text-red-600 dark:text-red-400 animate-pulse'
                    : 'text-amber-600 dark:text-amber-400'
                }`}>
                  {formatCountdown(remainingSeconds)}
                </p>
                <p className="text-xs text-zinc-500">{t.elapsed(formatCountdown(elapsedSeconds))}</p>
              </div>

              {/* Progress Bar */}
              <div className="h-3 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500 transition-all duration-1000"
                  style={{ width: `${progress}%` }}
                />
              </div>

              {/* Live Status Badges */}
              <div className="flex flex-wrap justify-center gap-2 text-xs">
                <span
                  className={`px-3 py-1 rounded-full border font-medium ${
                    gpsStatus === 'moved'
                      ? 'bg-red-500/20 border-red-500 text-red-600 dark:text-red-300'
                      : gpsStatus === 'active'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-500'
                  }`}
                >
                  📍 {gpsStatusText || t.gpsOff}
                </span>
                {voiceStatusText && (
                  <span className="px-3 py-1 rounded-full border bg-purple-500/15 border-purple-500/35 text-purple-700 dark:text-purple-200 font-medium">
                    🎤 {voiceStatusText}
                  </span>
                )}
              </div>

              {/* Big Action Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmStoveOff}
                  className="min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-lg font-extrabold shadow-lg transition-colors"
                >
                  ✅ {t.confirmOffBtn}
                </button>
                <button
                  type="button"
                  onClick={() => handleExtendMinutes(5)}
                  className="min-h-[56px] rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-800 dark:text-amber-200 text-lg font-bold transition-colors"
                >
                  {t.extend5Btn}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsDimmed(true)}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
              >
                🌙 {t.dimModeBtn}{autoDimDelaySeconds > 0 ? `（${t.settings.autoDimSec(autoDimDelaySeconds)}）` : ''}
              </button>
            </section>
          )}

          {/* Safety Disclaimer */}
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center leading-relaxed px-2">
            ⚠️ {t.safetyDisclaimer}
          </p>
        </div>
      </div>
    </div>
  );
};

export default CookingGuardView;
