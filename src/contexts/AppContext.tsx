import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { AppSettings, KnowledgeProfile, ProfileDocument, ThemePreset } from '../types';

export type SettingsTab = 'settings' | 'profiles';

interface AppContextType {
  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => void;

  // Knowledge Base Management
  profiles: KnowledgeProfile[];
  addProfile: (profile: KnowledgeProfile) => void;
  updateProfile: (id: string, updates: Partial<KnowledgeProfile>) => void;
  deleteProfile: (id: string) => void;
  addDocumentToProfile: (profileId: string, doc: ProfileDocument) => void;
  removeDocumentFromProfile: (profileId: string, docId: string) => void;

  // Settings Drawer UI State
  isSettingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  settingsTab: SettingsTab;
  setSettingsTab: (tab: SettingsTab) => void;
  openSettingsDrawer: (tab?: SettingsTab) => void;

  // Onboarding Wizard & User Guide UI State
  isOnboardingOpen: boolean;
  onboardingCompleted: boolean;
  openOnboarding: () => void;
  closeOnboarding: (markCompleted?: boolean) => void;
  isGuideOpen: boolean;
  openGuide: (section?: string) => void;
  closeGuide: () => void;
  guideInitialSection: string;
  syncRevision: number;
  bumpSyncRevision: () => void;
}

const SETTINGS_STORAGE_KEY = 'xiaojiaren_settings_v1';
const PROFILES_STORAGE_KEY = 'xiaojiaren_profiles_v1';
const ONBOARDING_STORAGE_KEY = 'xiaojiaren_onboarding_done_v1';

const hexToRgb = (hex: string): string => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? `${parseInt(result[1], 16)} ${parseInt(result[2], 16)} ${parseInt(result[3], 16)}`
    : '113 113 122';
};

export const THEME_PRESETS: Record<ThemePreset, { name: string; colors: AppSettings['customColors'] }> = {
  dark: {
    name: '經典暗色',
    colors: { background: '#0F1219', surface: '#1A1D27', primary: '#A855F7', secondary: '#EC4899', text: '#E8ECF4', icon: '#94A3B8' },
  },
  black: {
    name: '曜石純黑',
    colors: { background: '#000000', surface: '#0A0A0A', primary: '#A855F7', secondary: '#F472B6', text: '#F5F5F5', icon: '#8A8A8A' },
  },
  ocean: {
    name: '深海湛藍',
    colors: { background: '#0B1622', surface: '#132238', primary: '#34D399', secondary: '#F472B6', text: '#E2E8F0', icon: '#94A3B8' },
  },
  light: {
    name: '霧白輕盈',
    colors: { background: '#F8FAFC', surface: '#FFFFFF', primary: '#7C3AED', secondary: '#EC4899', text: '#0F172A', icon: '#475569' },
  },
  aurora: {
    name: '極光幻彩',
    colors: { background: '#0C1222', surface: '#141E33', primary: '#22D3EE', secondary: '#A78BFA', text: '#E0F2FE', icon: '#8BA7C7' },
  },
  sakura: {
    name: '櫻花和風',
    colors: { background: '#1A1018', surface: '#261A24', primary: '#F9A8D4', secondary: '#FDE68A', text: '#FDF2F8', icon: '#C29CB0' },
  },
  ember: {
    name: '琥珀暖光',
    colors: { background: '#1A1008', surface: '#271C10', primary: '#F59E0B', secondary: '#EF4444', text: '#FEF3C7', icon: '#B9986E' },
  },
  twilight: {
    name: '暮光靛紫',
    colors: { background: '#0E0A1A', surface: '#1A1332', primary: '#C084FC', secondary: '#38BDF8', text: '#EDE9FE', icon: '#A795C7' },
  },
};

const defaultSettings: AppSettings = {
  appName: '小家人',
  apiKeys: { gemini: '' },
  geminiAnalysisModel: 'gemini-3.8-flash',
  geminiLiveModel: 'gemini-3.8-live',
  currentProfileId: 'default',
  selectedMicrophoneId: '',
  uiFontSize: 'md',
  fontScale: 100,
  contentFontSize: 'md',
  fontFamily: 'sans',
  noiseThreshold: 0.002,
  themeMode: 'preset',
  themePreset: 'twilight',
  customColors: THEME_PRESETS.twilight.colors,
};

const defaultProfile: KnowledgeProfile = {
  id: 'default',
  name: '家庭生活百科 (預設)',
  documents: [],
  description: '通用生活與個人檔案知識庫，可上傳文件讓小家人參考。',
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : {};
      const merged: AppSettings = { ...defaultSettings, ...parsed };
      if (!merged.appName?.trim()) merged.appName = '小家人';
      if (!merged.apiKeys || typeof merged.apiKeys !== 'object') {
        merged.apiKeys = { gemini: '' };
      } else if (typeof merged.apiKeys.gemini !== 'string') {
        merged.apiKeys = { gemini: '' };
      }
      if (!merged.customColors) merged.customColors = defaultSettings.customColors;
      if (typeof merged.fontScale !== 'number' || !Number.isFinite(merged.fontScale)) {
        merged.fontScale = merged.uiFontSize === 'lg' ? 110 : 100;
      } else {
        merged.fontScale = Math.min(150, Math.max(100, Math.round(merged.fontScale / 10) * 10));
      }

      const validAnalysisModels = [
        'gemini-4-carbon',
        'gemini-4-neon',
        'gemini-4-hydrogen',
        'gemini-3.8-flash',
        'gemini-3.6-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
      ];
      if (!merged.geminiAnalysisModel || !validAnalysisModels.includes(merged.geminiAnalysisModel)) {
        merged.geminiAnalysisModel = 'gemini-3.8-flash';
      }

      const validLiveModels = [
        'gemini-3.8-live',
        'gemini-3.8-live-extended-thinking',
        'gemini-3.1-flash-live-preview',
        'gemini-2.5-flash-native-audio-preview-12-2025',
      ];
      if (!merged.geminiLiveModel || !validLiveModels.includes(merged.geminiLiveModel)) {
        merged.geminiLiveModel = 'gemini-3.8-live';
      }

      return merged;
    } catch {
      return defaultSettings;
    }
  });

  const [profiles, setProfiles] = useState<KnowledgeProfile[]>(() => {
    try {
      const saved = localStorage.getItem(PROFILES_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [defaultProfile];
    } catch {
      return [defaultProfile];
    }
  });

  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('settings');
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [guideInitialSection, setGuideInitialSection] = useState('overview');
  const [syncRevision, setSyncRevision] = useState(0);

  const openSettingsDrawer = (tab: SettingsTab = 'settings') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const openOnboarding = () => {
    setSettingsOpen(false);
    setIsGuideOpen(false);
    setIsOnboardingOpen(true);
  };

  const closeOnboarding = (markCompleted = false) => {
    setIsOnboardingOpen(false);
    if (markCompleted) {
      setOnboardingCompleted(true);
      try {
        localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
      } catch {
        // ignore storage errors
      }
    }
  };

  const openGuide = (section = 'overview') => {
    setSettingsOpen(false);
    setIsOnboardingOpen(false);
    setGuideInitialSection(section);
    setIsGuideOpen(true);
  };

  const closeGuide = () => {
    setIsGuideOpen(false);
  };

  const bumpSyncRevision = () => {
    setSyncRevision((r) => r + 1);
  };

  // Auto-open onboarding wizard once for brand-new users who haven't set an API Key yet
  useEffect(() => {
    if (!onboardingCompleted && !settings.apiKeys.gemini.trim()) {
      const timer = window.setTimeout(() => {
        setIsOnboardingOpen(true);
      }, 350);
      return () => window.clearTimeout(timer);
    }
    // Intentionally run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
    if (settings.appName) {
      document.title = `${settings.appName} — 專屬 AI 語音與生活夥伴`;
    }
  }, [settings]);

  useEffect(() => {
    const clampedScale = Math.min(150, Math.max(100, Math.round((settings.fontScale || 100) / 10) * 10));
    document.documentElement.style.fontSize = `${clampedScale}%`;
  }, [settings.fontScale]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
    } catch (err) {
      console.warn('[AppContext] Failed to save profiles (storage quota may be full):', err);
    }
  }, [profiles]);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyColors = () => {
      let colors = settings.customColors;
      if (settings.themeMode === 'system') {
        const isDark = mediaQuery.matches;
        colors = isDark ? THEME_PRESETS.dark.colors : THEME_PRESETS.light.colors;
        root.classList.toggle('dark', isDark);
      } else if (settings.themeMode === 'preset') {
        colors = (THEME_PRESETS[settings.themePreset] || THEME_PRESETS.twilight).colors;
        root.classList.toggle('dark', settings.themePreset !== 'light');
      } else {
        const bg = (colors.background || '#0E0A1A').replace('#', '');
        const r = parseInt(bg.substring(0, 2), 16) || 0;
        const g = parseInt(bg.substring(2, 4), 16) || 0;
        const b = parseInt(bg.substring(4, 6), 16) || 0;
        const brightness = (r * 299 + g * 587 + b * 114) / 1000;
        root.classList.toggle('dark', brightness < 128);
      }

      root.style.setProperty('--color-background', hexToRgb(colors.background));
      root.style.setProperty('--color-surface', hexToRgb(colors.surface));
      root.style.setProperty('--color-primary', hexToRgb(colors.primary));
      root.style.setProperty('--color-secondary', hexToRgb(colors.secondary));
      root.style.setProperty('--color-accent', hexToRgb(colors.secondary));
      root.style.setProperty('--color-text', hexToRgb(colors.text || '#e4e4e7'));
      root.style.setProperty('--color-icon', hexToRgb(colors.icon || '#94a3b8'));

      const cleanBg = (colors.background || '#0E0A1A').replace('#', '');
      const bgLum =
        cleanBg.length === 6
          ? (0.299 * parseInt(cleanBg.substring(0, 2), 16) +
              0.587 * parseInt(cleanBg.substring(2, 4), 16) +
              0.114 * parseInt(cleanBg.substring(4, 6), 16)) /
            255
          : 0;
      const isLightBg = bgLum > 0.5;
      root.style.colorScheme = isLightBg ? 'light' : 'dark';
      root.style.setProperty('--color-muted', isLightBg ? '71 85 105' : '161 161 170');
      root.style.setProperty('--color-border', isLightBg ? '203 213 225' : '63 63 70');
      root.style.setProperty('--glass-bg', isLightBg ? 'rgba(255, 255, 255, 0.92)' : 'rgba(18, 22, 34, 0.85)');
      root.style.setProperty('--glass-border', isLightBg ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.12)');
      root.style.setProperty('--glass-highlight', isLightBg ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.06)');
      root.style.setProperty('--scrollbar-thumb', isLightBg ? '#94a3b8' : '#52525b');
    };

    applyColors();
    if (settings.themeMode === 'system') {
      mediaQuery.addEventListener('change', applyColors);
      return () => mediaQuery.removeEventListener('change', applyColors);
    }
  }, [settings.themeMode, settings.themePreset, settings.customColors]);

  const updateSettings = (newSettings: Partial<AppSettings>) => {
    setSettings((prev) => {
      const merged = { ...prev, ...newSettings };
      if (newSettings.themePreset && merged.themeMode === 'preset') {
        merged.customColors = THEME_PRESETS[newSettings.themePreset].colors;
      }
      return merged;
    });
  };

  const addProfile = (profile: KnowledgeProfile) => {
    setProfiles((prev) => [...prev, profile]);
    updateSettings({ currentProfileId: profile.id });
  };

  const updateProfile = (id: string, updates: Partial<KnowledgeProfile>) => {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
  };

  const deleteProfile = (id: string) => {
    if (id === 'default') return;
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    if (settings.currentProfileId === id) {
      updateSettings({ currentProfileId: 'default' });
    }
  };

  const addDocumentToProfile = (profileId: string, doc: ProfileDocument) => {
    setProfiles((prev) =>
      prev.map((p) => (p.id === profileId ? { ...p, documents: [...p.documents, doc] } : p))
    );
  };

  const removeDocumentFromProfile = (profileId: string, docId: string) => {
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === profileId ? { ...p, documents: p.documents.filter((d) => d.id !== docId) } : p
      )
    );
  };

  return (
    <AppContext.Provider
      value={{
        settings,
        updateSettings,
        profiles,
        addProfile,
        updateProfile,
        deleteProfile,
        addDocumentToProfile,
        removeDocumentFromProfile,
        isSettingsOpen,
        setSettingsOpen,
        settingsTab,
        setSettingsTab,
        openSettingsDrawer,
        isOnboardingOpen,
        onboardingCompleted,
        openOnboarding,
        closeOnboarding,
        isGuideOpen,
        openGuide,
        closeGuide,
        guideInitialSection,
        syncRevision,
        bumpSyncRevision,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
