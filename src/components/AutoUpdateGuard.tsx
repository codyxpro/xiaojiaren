import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCookingGuard } from '../contexts/CookingGuardContext';
import { subscribeMicLeases } from '../utils/micCoordinator';

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const AUTO_RELOAD_KEY = 'xjr_auto_reloaded_ver';
const JUST_UPDATED_KEY = 'xjr_just_updated_to';

interface VersionManifest {
  version?: string;
  buildDate?: string;
  buildId?: string;
}

const isUserTyping = (): boolean => {
  const el = document.activeElement;
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    const type = el.type?.toLowerCase();
    if (type === 'button' || type === 'submit' || type === 'checkbox' || type === 'radio' || type === 'file') {
      return false;
    }
    return Boolean(el.value && el.value.trim().length > 0);
  }
  return false;
};

/**
 * Lightweight, zero-backend smart auto-update guard.
 * - Polls /version.json on load, when returning from background, and every 15 minutes.
 * - Automatically reloads ONLY when idle (not in voice chat, not running Cooking Guard,
 *   not alarming, and not typing) with a per-version sessionStorage loop guard.
 * - Shows a non-blocking banner if an update arrives during active use.
 */
const AutoUpdateGuard: React.FC = () => {
  const { isRunning: isCookingRunning, alarmReason } = useCookingGuard();
  const [micActive, setMicActive] = useState(false);
  const [pendingVersion, setPendingVersion] = useState<string | null>(null);
  const [justUpdatedVersion, setJustUpdatedVersion] = useState<string | null>(null);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  const isBusy = isCookingRunning || Boolean(alarmReason) || micActive;
  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;
  const checkingRef = useRef(false);
  const reloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribeMicLeases((owners) => {
      setMicActive(owners.length > 0);
    });
  }, []);

  // Show a brief confirmation pill right after an automatic update reload
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    try {
      const updated = window.sessionStorage.getItem(JUST_UPDATED_KEY);
      if (updated) {
        window.sessionStorage.removeItem(JUST_UPDATED_KEY);
        setJustUpdatedVersion(updated);
        const timer = window.setTimeout(() => setJustUpdatedVersion(null), 4800);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const performReload = useCallback((targetVersion: string) => {
    try {
      window.sessionStorage.setItem(AUTO_RELOAD_KEY, targetVersion);
      window.sessionStorage.setItem(JUST_UPDATED_KEY, targetVersion);
    } catch {
      // Ignore storage restrictions
    }
    window.location.reload();
  }, []);

  const scheduleAutoReloadIfSafe = useCallback(
    (remoteVersion: string) => {
      let alreadyAttempted = false;
      try {
        alreadyAttempted = window.sessionStorage.getItem(AUTO_RELOAD_KEY) === remoteVersion;
      } catch {
        alreadyAttempted = false;
      }
      if (alreadyAttempted) return;
      if (isBusyRef.current || isUserTyping()) return;

      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
      }
      reloadTimerRef.current = window.setTimeout(() => {
        if (!isBusyRef.current && !isUserTyping()) {
          performReload(remoteVersion);
        }
      }, 650);
    },
    [performReload]
  );

  const checkForUpdate = useCallback(async () => {
    if (!import.meta.env.PROD || checkingRef.current) return;
    checkingRef.current = true;
    try {
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker
          .getRegistration()
          .then((reg) => reg?.update())
          .catch(() => {});
      }

      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as VersionManifest;
      const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
      if (!remoteVersion || remoteVersion === __APP_VERSION__) {
        setPendingVersion(null);
        return;
      }

      setPendingVersion(remoteVersion);
      setDismissedBanner(false);
      scheduleAutoReloadIfSafe(remoteVersion);
    } catch {
      // Offline or transient network issue — ignore silently
    } finally {
      checkingRef.current = false;
    }
  }, [scheduleAutoReloadIfSafe]);

  // Trigger check on initial load (after brief settle), visibility resume, focus, and interval
  useEffect(() => {
    if (!import.meta.env.PROD) return;

    const initialTimer = window.setTimeout(() => {
      void checkForUpdate();
    }, 3000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };

    const onFocus = () => {
      void checkForUpdate();
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    }, CHECK_INTERVAL_MS);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkForUpdate]);

  // As soon as active voice chat / cooking timer finishes, auto-reload pending update safely
  useEffect(() => {
    if (!pendingVersion || isBusy) return;
    scheduleAutoReloadIfSafe(pendingVersion);
  }, [pendingVersion, isBusy, scheduleAutoReloadIfSafe]);

  if (justUpdatedVersion && !pendingVersion) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="shrink-0 z-40 px-4 py-1.5 bg-emerald-500/15 border-b border-emerald-500/35 text-emerald-700 dark:text-emerald-200 text-xs font-medium text-center"
      >
        ✨ 已自動更新至最新版本 v{justUpdatedVersion}（個人資料與設定皆完整保留）
      </div>
    );
  }

  if (!pendingVersion || dismissedBanner) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="shrink-0 z-40 px-3.5 sm:px-4 py-1.5 bg-indigo-500/15 border-b border-indigo-500/35 flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <span className="text-content font-medium">
        {isBusy
          ? `🎉 發現新版本 v${pendingVersion}，聊完／關火後將自動更新`
          : `🎉 發現新版本 v${pendingVersion}，點擊即可更新到最新功能`}
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => performReload(pendingVersion)}
          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-colors"
        >
          立即更新
        </button>
        <button
          type="button"
          onClick={() => setDismissedBanner(true)}
          aria-label="暫時關閉更新提示"
          className="p-1 text-zinc-500 hover:text-content"
        >
          ✕
        </button>
      </div>
    </div>
  );
};

export default AutoUpdateGuard;
