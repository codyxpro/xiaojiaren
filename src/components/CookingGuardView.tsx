import React, { useEffect, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { formatCountdown, useCookingGuard } from '../contexts/CookingGuardContext';
import { COOKING_LANGUAGES, type CookingLanguage } from '../utils/cookingGuardI18n';
import CookingGuardSettingsView from './CookingGuardSettingsView';
import CookingFlameAnimation from './CookingFlameAnimation';
import CookingSceneBanner from './CookingSceneBanner';

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

interface CookingGuardViewProps {
  onGoHome: () => void;
}

const CookingGuardView: React.FC<CookingGuardViewProps> = ({ onGoHome }) => {
  const { openGuide } = useApp();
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
    setEnableMidwayReminder,
    midwayMinutes,
    setMidwayMinutes,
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
    sensorStatus,
    isTestingVoice,
    previewNotice,
    handleStartGuard,
    handleConfirmStoveOff,
    handleExtendMinutes,
    handlePreviewVoice,
  } = useCookingGuard();

  const [viewMode, setViewMode] = useState<'main' | 'settings'>('main');
  const [dimSecondsLeft, setDimSecondsLeft] = useState<number | null>(null);

  // Auto power-save screen dim timer: lowers brightness to 30% after inactivity while guarding
  useEffect(() => {
    if (!isRunning || viewMode !== 'main' || isDimmed || alarmReason || autoDimDelaySeconds <= 0) {
      setDimSecondsLeft(null);
      return;
    }

    let deadline = Date.now() + autoDimDelaySeconds * 1000;
    setDimSecondsLeft(autoDimDelaySeconds);

    const resetTimer = () => {
      deadline = Date.now() + autoDimDelaySeconds * 1000;
      setDimSecondsLeft(autoDimDelaySeconds);
    };

    const tickId = window.setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      if (left <= 0) {
        window.clearInterval(tickId);
        setDimSecondsLeft(0);
        setIsDimmed(true);
      } else {
        setDimSecondsLeft(left);
      }
    }, 500);

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'keydown'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    return () => {
      window.clearInterval(tickId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [isRunning, viewMode, isDimmed, alarmReason, autoDimDelaySeconds, setIsDimmed]);

  if (viewMode === 'settings') {
    return (
      <CookingGuardSettingsView
        onBack={() => setViewMode('main')}
      />
    );
  }

  const totalSec = Math.max(60, targetMinutes * 60);
  const progress = isRunning ? Math.min(100, Math.max(0, Math.round((remainingSeconds / totalSec) * 100))) : 100;

  const isScreenDimmed = isDimmed && isRunning && !alarmReason;

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-background text-content relative">
      {/* Pure OLED Black Power-Save Dim Screen (~30% brightness) matching standalone 小灶神 */}
      {isScreenDimmed && (
        <button
          type="button"
          onClick={() => setIsDimmed(false)}
          aria-label="輕觸螢幕任意處恢復正常亮度"
          className="fixed inset-0 z-[90] bg-black flex flex-col items-center justify-center gap-4 p-6 cursor-pointer animate-fade-in"
        >
          <div className="flex flex-col items-center gap-4 opacity-40 brightness-90 transition-opacity duration-700 max-w-sm">
            <CookingFlameAnimation
              size="lg"
              active
              urgent={remainingSeconds <= 60}
              progressPercent={progress}
              statusLabel="開火中"
            />

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-zinc-900 border border-zinc-700/80 text-sm font-semibold text-amber-300">
              <span className={`w-2 h-2 rounded-full ${remainingSeconds <= 60 ? 'bg-red-400 animate-pulse' : 'bg-amber-400'}`} />
              <span>🔥 {activeTask.label}</span>
              <span>{t.runningTitle}</span>
            </div>

            <p className={`text-6xl sm:text-7xl font-mono font-extrabold tabular-nums tracking-wider leading-none ${
              remainingSeconds <= 60 ? 'text-red-400 animate-pulse' : 'text-amber-400'
            }`}>
              {formatCountdown(remainingSeconds)}
            </p>

            <p className="text-xs text-zinc-300 text-center leading-relaxed px-2">
              🌙 螢幕已調暗至約 30% 亮度（持續倒數與偵測移動，勿按電源鍵鎖屏）
            </p>

            <span className="mt-1 px-5 py-2 rounded-full bg-zinc-950 border border-zinc-700 text-xs text-zinc-300">
              輕觸螢幕任意處恢復正常亮度
            </span>
          </div>
        </button>
      )}

      {/* Normal Main View Content */}
      <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden bg-background text-content">

      {/* Top Header */}
      <header className="shrink-0 px-3 sm:px-5 pt-[max(0.4rem,env(safe-area-inset-top))] sm:pt-2 pb-1.5 sm:pb-2 border-b border-zinc-200 dark:border-zinc-800 bg-surface/90 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-amber-500 to-red-500 flex items-center justify-center text-white text-base sm:text-lg shadow-lg shrink-0 ${isRunning ? 'animate-pulse' : ''}`}>
            🔥
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-content truncate leading-tight">{t.title}</h1>
            <p className="hidden sm:block text-xs text-zinc-500 dark:text-zinc-400 truncate">{t.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('settings')}
            className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-800 dark:text-amber-200 transition-colors"
          >
            ⚙️ {t.settingsBtn}
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
          >
            🏠 {t.homeBtn}
          </button>
        </div>
      </header>

      {/* Main Content — unified container width so banner, Step 1/2 cards, CTA, and footer align flush edge-to-edge */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-1.5 sm:py-3 custom-scrollbar">
        <div className="min-h-full w-full max-w-[min(100%,calc(23dvh*2.54))] sm:max-w-[min(100%,calc(25dvh*2.54),520px)] md:max-w-[660px] lg:max-w-[760px] mx-auto flex flex-col justify-center gap-2 sm:gap-2.5 lg:gap-3">
          {completionMessage && !isRunning && (
            <div
              role="status"
              className="p-2 sm:p-2.5 rounded-2xl bg-emerald-500/15 border-2 border-emerald-500/45 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-bold text-center animate-fade-in-up"
            >
              {completionMessage}
            </div>
          )}

          {!isRunning ? (
            <>
              {/* Full-width panoramic cooking scene — flush left & right with Step 1/2 cards and CTA button */}
              <div className="w-full shrink-0">
                <CookingSceneBanner
                  taskId={selectedTaskId}
                  active={false}
                  altLabel={`${activeTask.label} — ${t.title}`}
                />
              </div>

              {/* Step 1 + Step 2: compact stack on mobile, flush side-by-side on tablet/desktop */}
              <div className="grid grid-cols-1 md:grid-cols-[1.08fr_1fr] gap-2 sm:gap-2.5 lg:gap-3 items-stretch">
                {/* Step 1: 2x2 task cards — zero label truncation */}
                <section className="p-2.5 sm:p-3 lg:p-3.5 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-1.5 sm:gap-2 shadow-sm">
                  <h2 className="text-xs sm:text-sm font-bold text-content">{t.step1}</h2>
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2 flex-1">
                    {taskPresets.map((p) => {
                      const active = selectedTaskId === p.id;
                      const label = p.customLabel ? p.label : t.presets[p.id];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedTaskId(p.id)}
                          className={`px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl border-2 text-left transition-all flex items-center gap-2 ${
                            active
                              ? 'bg-amber-500/15 border-amber-500 shadow-sm'
                              : 'bg-background border-zinc-200 dark:border-zinc-800 hover:border-amber-500/45'
                          }`}
                        >
                          <span className="text-lg sm:text-xl shrink-0">{p.icon}</span>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-content whitespace-nowrap leading-tight">{label}</p>
                            <p className={`text-xs mt-0.5 leading-none ${active ? 'text-amber-600 dark:text-amber-300 font-semibold' : 'text-zinc-500 dark:text-zinc-400'}`}>
                              {active ? `✓ ${p.defaultMinutes} ${t.minutesUnit}` : `${p.defaultMinutes} ${t.minutesUnit}`}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Step 2: Compact horizontal time adjuster with sound preview + 4 symmetric quick chips */}
                <section className="p-2.5 sm:p-3 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-1.5 sm:gap-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-bold text-content">{t.step2}</h2>
                    <button
                      type="button"
                      disabled={isTestingVoice}
                      onClick={() => void handlePreviewVoice()}
                      className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-background hover:bg-amber-500/15 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50 transition-colors shrink-0 disabled:opacity-50 disabled:cursor-wait"
                      title={t.settings.previewVoiceBtn}
                    >
                      {isTestingVoice ? '⏳ 播放中...' : `🔊 ${t.settings.previewVoiceBtn}`}
                    </button>
                  </div>
                  {previewNotice && (
                    <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400 text-right -mt-1">
                      {previewNotice}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetMinutes(targetMinutes - 1)}
                      className="w-14 sm:w-16 h-10 sm:h-11 rounded-xl bg-background hover:bg-amber-500/15 border border-amber-500/40 hover:border-amber-400 text-2xl font-extrabold text-amber-500 dark:text-amber-300 leading-none transition-colors shrink-0 flex items-center justify-center"
                      aria-label="-1"
                    >
                      −
                    </button>
                    <div className="flex items-baseline justify-center gap-1 min-w-0">
                      <span className="text-3xl sm:text-4xl font-mono font-extrabold text-amber-600 dark:text-amber-400 tabular-nums leading-none">
                        {targetMinutes}
                      </span>
                      <span className="text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400">
                        {t.minutesUnit}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTargetMinutes(targetMinutes + 1)}
                      className="w-14 sm:w-16 h-10 sm:h-11 rounded-xl bg-background hover:bg-amber-500/15 border border-amber-500/40 hover:border-amber-400 text-2xl font-extrabold text-amber-500 dark:text-amber-300 leading-none transition-colors shrink-0 flex items-center justify-center"
                      aria-label="+1"
                    >
                      ＋
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[5, 10, 15, 30].map((m) => {
                      const active = targetMinutes === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTargetMinutes(m)}
                          className={`py-1 sm:py-1.5 rounded-xl text-xs font-semibold border transition-colors text-center ${
                            active
                              ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                              : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50'
                          }`}
                        >
                          {m} {t.minutesUnit}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Compact Interval Reminder Bar — 1-tap toggle & frequency flush with banner & cards */}
              <section className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-surface border border-zinc-200 dark:border-zinc-800 shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 shrink-0 min-w-0">
                  <span className="text-sm shrink-0">🔔</span>
                  <span className="text-xs sm:text-sm font-bold text-content whitespace-nowrap">
                    間隔提醒
                  </span>
                  {enableMidwayReminder && ![1, 2, 3, 5, 10].includes(midwayMinutes) && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                      每{midwayMinutes}分
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEnableMidwayReminder(false)}
                    className={`px-2 sm:px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                      !enableMidwayReminder
                        ? 'bg-zinc-600 border-zinc-600 text-white shadow-sm'
                        : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50'
                    }`}
                  >
                    關
                  </button>
                  {[1, 2, 3, 5, 10].map((m) => {
                    const active = enableMidwayReminder && midwayMinutes === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setEnableMidwayReminder(true);
                          setMidwayMinutes(m);
                        }}
                        className={`${m === 10 ? 'hidden sm:inline-flex' : 'inline-flex'} items-center px-2 sm:px-2.5 py-1 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                            : 'bg-background border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50'
                        }`}
                      >
                        {m}{t.minutesUnit.replace('鐘', '')}
                      </button>
                    );
                  })}
                  <div className="hidden md:flex items-center gap-1 pl-1 ml-0.5 border-l border-zinc-200 dark:border-zinc-700/80">
                    <button
                      type="button"
                      onClick={() => {
                        setEnableMidwayReminder(true);
                        setMidwayMinutes(Math.max(1, midwayMinutes - 1));
                      }}
                      aria-label="減少間隔提醒分鐘"
                      className="w-7 h-7 rounded-lg bg-background hover:bg-amber-500/15 border border-amber-500/40 text-sm font-extrabold text-amber-500 dark:text-amber-300 leading-none flex items-center justify-center"
                    >
                      −
                    </button>
                    <span className="min-w-[2.25rem] text-center text-xs font-mono font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                      {enableMidwayReminder ? `${midwayMinutes}分` : '--'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEnableMidwayReminder(true);
                        setMidwayMinutes(Math.min(60, midwayMinutes + 1));
                      }}
                      aria-label="增加間隔提醒分鐘"
                      className="w-7 h-7 rounded-lg bg-background hover:bg-amber-500/15 border border-amber-500/40 text-sm font-extrabold text-amber-500 dark:text-amber-300 leading-none flex items-center justify-center"
                    >
                      ＋
                    </button>
                  </div>
                </div>
              </section>

              {sensorStatus === 'connected' && (
                <div className="flex justify-center text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                    🔌 感測器已連線
                  </span>
                </div>
              )}

              {/* Desktop & Tablet inline CTA + compact meta row + safety disclaimer */}
              <div className="hidden md:block space-y-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleStartGuard()}
                  className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 hover:from-amber-400 hover:to-red-400 text-white text-base sm:text-lg font-extrabold shadow-lg shadow-orange-500/30 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                >
                  <span>🔥</span>
                  <span>{t.startBtn}</span>
                  <span className="opacity-80 text-sm font-semibold">· {targetMinutes} {t.minutesUnit}</span>
                </button>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="select-none">v{APP_VERSION} · © 2026 Cody老爹與AI協作</span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={t.settings.languageLabel}
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as CookingLanguage)}
                      className="px-2 py-1 rounded-lg bg-surface border border-zinc-300 dark:border-zinc-700 text-xs text-content outline-none focus:border-amber-500 cursor-pointer"
                    >
                      {COOKING_LANGUAGES.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.flag} {item.nativeLabel}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => openGuide('cooking')}
                      className="px-2.5 py-1 rounded-lg bg-surface hover:bg-zinc-200/70 dark:hover:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-content transition-colors shrink-0"
                    >
                      📖 圖文操作說明
                    </button>
                  </div>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center leading-snug">
                  ⚠️ {t.safetyDisclaimer}
                </p>
              </div>
            </>
          ) : (
            /* Active Guard Running View */
            <section className={`max-w-2xl w-full mx-auto p-3.5 sm:p-5 rounded-3xl bg-surface border-2 shadow-xl space-y-2.5 sm:space-y-3 text-center animate-fade-in-up transition-colors ${
              remainingSeconds <= 60 ? 'border-red-500/80 shadow-red-500/20' : 'border-amber-500/60'
            }`}>
              <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-sm font-bold ${
                remainingSeconds <= 60
                  ? 'bg-red-500/15 border-red-500/50 text-red-700 dark:text-red-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200'
              }`}>
                <span className="animate-pulse">🔥</span>
                <span>{activeTask.icon} {activeTask.label}</span>
              </div>

              <div className="w-full max-w-[540px] mx-auto">
                <CookingSceneBanner
                  taskId={activeTask.id}
                  active
                  urgent={remainingSeconds <= 60}
                  progressPercent={progress}
                  badgeText={t.runningTitle}
                  altLabel={`${activeTask.label} — ${t.runningTitle}`}
                />
              </div>

              <div className="space-y-0.5">
                <p className="text-xs text-zinc-500 font-medium">{t.remainingLabel}</p>
                <p className={`text-5xl sm:text-6xl font-mono font-extrabold tabular-nums tracking-tight leading-none ${
                  remainingSeconds <= 60
                    ? 'text-red-600 dark:text-red-400 animate-pulse'
                    : 'text-amber-600 dark:text-amber-400'
                }`}>
                  {formatCountdown(remainingSeconds)}
                </p>
                <p className="text-xs text-zinc-500 pt-0.5">{t.elapsed(formatCountdown(elapsedSeconds))}</p>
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

              <button
                type="button"
                onClick={() => setIsDimmed(true)}
                className="px-4 py-1.5 rounded-xl text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
              >
                🌙 {t.dimModeBtn}
                {autoDimDelaySeconds > 0
                  ? `（${dimSecondsLeft !== null ? `${dimSecondsLeft} 秒後降至 30%` : `${t.settings.autoDimSec(autoDimDelaySeconds)}後降至 30%`}）`
                  : '（30% 亮度）'}
              </button>

              {/* Desktop inline running controls aligned cleanly inside the card */}
              <div className="hidden md:block space-y-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmStoveOff}
                    className="col-span-2 min-h-[52px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-base sm:text-lg font-extrabold shadow-lg transition-colors"
                  >
                    ✅ {t.confirmOffBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExtendMinutes(5)}
                    className="min-h-[52px] rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-800 dark:text-amber-200 text-base font-bold transition-colors"
                  >
                    {t.extend5Btn}
                  </button>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center leading-snug">
                  ⚠️ {t.safetyDisclaimer}
                </p>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Pinned Bottom Action Bar on Mobile ONLY (compact for zero-scroll single-page fit) */}
      <footer className="md:hidden shrink-0 px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] bg-surface/92 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-[640px] mx-auto space-y-1">
          {!isRunning ? (
            <button
              type="button"
              onClick={() => handleStartGuard()}
              className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 hover:from-amber-400 hover:to-red-400 text-white text-base font-extrabold shadow-lg shadow-orange-500/30 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
            >
              <span>🔥</span>
              <span>{t.startBtn}</span>
              <span className="opacity-85 text-xs font-semibold">· {targetMinutes} {t.minutesUnit}</span>
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleConfirmStoveOff}
                className="col-span-2 min-h-[50px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-base font-extrabold shadow-lg transition-colors"
              >
                ✅ {t.confirmOffBtn}
              </button>
              <button
                type="button"
                onClick={() => handleExtendMinutes(5)}
                className="min-h-[50px] rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-800 dark:text-amber-200 text-base font-bold transition-colors"
              >
                {t.extend5Btn}
              </button>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <select
              aria-label={t.settings.languageLabel}
              value={language}
              onChange={(e) => setLanguage(e.target.value as CookingLanguage)}
              className="max-w-[68%] truncate px-2 py-0.5 rounded-lg bg-background border border-zinc-300 dark:border-zinc-700 text-xs text-content outline-none"
            >
              {COOKING_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.flag} {item.nativeLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => openGuide('cooking')}
              className="px-2.5 py-0.5 rounded-lg bg-background border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-content shrink-0"
            >
              📖 說明
            </button>
          </div>
          <p className="text-[0.6875rem] text-zinc-500 dark:text-zinc-400 text-center leading-tight">
            ⚠️ {t.safetyDisclaimer}
          </p>
        </div>
      </footer>
      </div>
    </div>
  );
};

export default CookingGuardView;
