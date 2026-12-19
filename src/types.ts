export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  RECONNECTING = 'RECONNECTING',
  ERROR = 'ERROR',
}

export type ThemePreset = 'dark' | 'black' | 'ocean' | 'light' | 'aurora' | 'sakura' | 'ember' | 'twilight';

export interface AppSettings {
  appName: string;
  apiKeys: {
    gemini: string;
  };
  geminiAnalysisModel: string;
  geminiLiveModel: string;
  currentProfileId: string;
  selectedMicrophoneId: string;
  uiFontSize: 'sm' | 'md' | 'lg';
  fontScale: number;
  contentFontSize: 'sm' | 'md' | 'lg' | 'xl';
  fontFamily: 'sans' | 'serif' | 'mono';
  noiseThreshold: number;
  themeMode: 'preset' | 'custom' | 'system';
  themePreset: ThemePreset;
  customColors: {
    background: string;
    surface: string;
    primary: string;
    secondary: string;
    text: string;
    icon: string;
  };
}

export interface ProfileDocument {
  id: string;
  name: string;
  content: string;
  type: string;
  dateAdded: number;
}

export interface KnowledgeProfile {
  id: string;
  name: string;
  description: string;
  documents: ProfileDocument[];
}
