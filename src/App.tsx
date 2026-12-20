import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import { CookingGuardProvider } from './contexts/CookingGuardContext';
import ChatView from './components/ChatView';
import SettingsDrawer from './components/SettingsDrawer';
import OnboardingWizard from './components/OnboardingWizard';
import UserGuideModal from './components/UserGuideModal';
import AutoUpdateGuard from './components/AutoUpdateGuard';

const CookingGuardView = lazy(() => import('./components/CookingGuardView'));

const AppShell: React.FC = () => {
  const { settings } = useApp();
  const [activeView, setActiveView] = useState<'chat' | 'cooking'>('chat');
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  };

  const fontFamilyClass =
    {
      sans: 'font-sans',
      serif: 'font-serif',
      mono: 'font-mono',
    }[settings.fontFamily] || 'font-sans';

  return (
    <div
      className={`flex flex-col h-screen supports-[height:100dvh]:h-dvh bg-background text-content overflow-hidden selection:bg-primary/25 text-sm ${fontFamilyClass}`}
    >
      <AutoUpdateGuard />
      {installPrompt && (
        <div className="shrink-0 z-30 px-4 py-1.5 bg-purple-600/15 border-b border-purple-500/30 flex items-center justify-between gap-2 text-xs">
          <span className="text-content font-medium truncate">📱 可將「{settings.appName}」安裝至手機桌面當作獨立 App 使用</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallPwa}
              className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold transition-colors"
            >
              立即安裝
            </button>
            <button
              type="button"
              onClick={() => setInstallPrompt(null)}
              className="p-1 text-zinc-500 hover:text-content"
              aria-label="關閉安裝提示"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col relative min-w-0 overflow-hidden bg-background">
        {activeView === 'cooking' ? (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-sm text-zinc-500">
                🔥 正在載入小灶神...
              </div>
            }
          >
            <CookingGuardView onGoHome={() => setActiveView('chat')} />
          </Suspense>
        ) : (
          <ChatView onOpenCookingGuard={() => setActiveView('cooking')} />
        )}
      </main>

      <SettingsDrawer />
      <OnboardingWizard />
      <UserGuideModal />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <CookingGuardProvider>
        <AppShell />
      </CookingGuardProvider>
    </AppProvider>
  );
}

export default App;
