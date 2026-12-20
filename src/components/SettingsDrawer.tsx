import React, { useEffect, useRef, useState } from 'react';
import { THEME_PRESETS, useApp } from '../contexts/AppContext';
import { KnowledgeProfile, ProfileDocument, ThemePreset } from '../types';
import { parseFileToText } from '../utils/fileParser';
import { parseApiKeys, testGeminiAllKeysConnection, testGeminiLiveConnection } from '../utils/liveHelpers';
import { getActiveMicOwners } from '../utils/micCoordinator';
import { downloadPortableMemoryBackup, importPortableMemoryBackup } from '../utils/familyMemory';
import MicrophoneTester from './MicrophoneTester';
import FontScaleControl from './FontScaleControl';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_BACKUP_FILE_SIZE = 2 * 1024 * 1024; // 2MB

const ApiKeyInput: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder }) => {
  const [isVisible, setIsVisible] = useState(false);
  const parsedKeys = parseApiKeys(value);

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData('text');
    if (!pasted || !/[\r\n]/.test(pasted)) return;
    e.preventDefault();
    const normalized = parseApiKeys(pasted).join(', ');
    const inputEl = e.currentTarget;
    const start = inputEl.selectionStart ?? value.length;
    const end = inputEl.selectionEnd ?? value.length;
    const prefix = value.slice(0, start);
    const suffix = value.slice(end);
    const sepBefore = prefix.trim() && !/[,;\s]$/.test(prefix) ? ', ' : '';
    const sepAfter = suffix.trim() && !/^[,;\s]/.test(suffix) ? ', ' : '';
    onChange(`${prefix}${sepBefore}${normalized}${sepAfter}${suffix}`);
  };

  return (
    <div className="space-y-1">
      <div className="relative group/input">
        <input
          type={isVisible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={handlePaste}
          className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2 pr-16 text-sm text-content focus:border-primary outline-none transition-all placeholder:text-zinc-500"
          placeholder={placeholder}
        />
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 bg-surface/90 dark:bg-zinc-900/85 px-1 rounded-md">
          <button
            type="button"
            onClick={() => setIsVisible(!isVisible)}
            aria-label={isVisible ? '隱藏 API Key' : '顯示 API Key'}
            className="p-1.5 text-zinc-500 hover:text-content rounded"
          >
            {isVisible ? (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            )}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="清除 API Key"
              className="p-1.5 text-zinc-500 hover:text-red-500 rounded"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>
      {parsedKeys.length > 0 && (
        <div className="flex items-center justify-between text-xs px-0.5 text-zinc-500 dark:text-zinc-400">
          <span className={parsedKeys.length > 1 ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
            {parsedKeys.length > 1
              ? `✅ 已載入 ${parsedKeys.length} 組 Key（遇限流自動輪替）`
              : '已載入 1 組 Key（可貼上多行自動合併）'}
          </span>
          <span className="font-mono">...{parsedKeys[0].slice(-4)}</span>
        </div>
      )}
    </div>
  );
};

const SettingsDrawer: React.FC = () => {
  const {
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
    openOnboarding,
    openGuide,
    bumpSyncRevision,
  } = useApp();

  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [showMicTester, setShowMicTester] = useState(false);

  // API connection tests
  const [isTestingText, setIsTestingText] = useState(false);
  const [textTestResult, setTextTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isTestingLive, setIsTestingLive] = useState(false);
  const [liveTestResult, setLiveTestResult] = useState<{ success: boolean; workingModel?: string; message: string } | null>(null);

  // Knowledge base state
  const [isCreatingProfile, setIsCreatingProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [editingProfileId, setEditingProfileId] = useState<string | null>(() => settings.currentProfileId || 'default');
  const [isParsing, setIsParsing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Cross-device memory backup (no API Key)
  const backupImportRef = useRef<HTMLInputElement>(null);
  const [includeHistoryInBackup, setIncludeHistoryInBackup] = useState(true);
  const [backupStatus, setBackupStatus] = useState<{ success: boolean; message: string } | null>(null);

  // IME-safe assistant nickname editing
  const [nameDraft, setNameDraft] = useState(settings.appName || '小家人');
  const isComposingNameRef = useRef(false);

  useEffect(() => {
    if (!isComposingNameRef.current) {
      setNameDraft(settings.appName || '小家人');
    }
  }, [settings.appName]);

  const commitNameDraft = () => {
    const nextName = nameDraft.trim() || '小家人';
    setNameDraft(nextName);
    if (nextName !== settings.appName) {
      updateSettings({ appName: nextName });
      setBackupStatus({ success: true, message: `🏷️ 已將暱稱改為「${nextName}」（語音通話中請重新連線生效）` });
    }
  };

  useEffect(() => {
    if (!isSettingsOpen || settingsTab !== 'settings') return;
    const getDevices = async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        let devices = await navigator.mediaDevices.enumerateDevices();
        let inputs = devices.filter((d) => d.kind === 'audioinput');
        const hasLabels = inputs.some((d) => Boolean(d.label));
        if (!hasLabels && getActiveMicOwners().length === 0) {
          const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          tempStream.getTracks().forEach((t) => t.stop());
          devices = await navigator.mediaDevices.enumerateDevices();
          inputs = devices.filter((d) => d.kind === 'audioinput');
        }
        setAudioInputs(inputs);
      } catch {
        // Ignore if user denied mic permission yet
      }
    };
    void getDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', getDevices);
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', getDevices);
  }, [isSettingsOpen, settingsTab]);

  if (!isSettingsOpen) return null;

  const handleCreateProfile = () => {
    if (!newProfileName.trim()) return;
    const created: KnowledgeProfile = {
      id: Date.now().toString(),
      name: newProfileName.trim(),
      description: '自訂知識庫檔案',
      documents: [],
    };
    addProfile(created);
    setNewProfileName('');
    setIsCreatingProfile(false);
    setEditingProfileId(created.id);
  };

  const handleExportBackup = () => {
    try {
      const fileName = downloadPortableMemoryBackup({
        assistantName: settings.appName,
        includeChatHistory: includeHistoryInBackup,
      });
      setBackupStatus({
        success: true,
        message: `已下載「${fileName}」（不含 API Key，可安全傳到手機／電腦匯入）。`,
      });
    } catch (err: any) {
      setBackupStatus({
        success: false,
        message: `匯出失敗：${err?.message || '未知錯誤'}`,
      });
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_FILE_SIZE) {
        throw new Error('備份檔超過 2MB 上限');
      }
      const text = await file.text();
      const res = importPortableMemoryBackup(text);
      if (res.restoredAssistantName) {
        updateSettings({ appName: res.restoredAssistantName });
      }
      bumpSyncRevision();
      setBackupStatus({
        success: true,
        message: `匯入成功：新增 ${res.addedMemories} 條記憶、${res.addedEpisodes} 筆摘要${
          res.addedMessages > 0 ? `、${res.addedMessages} 則對話` : ''
        }（已忽略且未覆蓋 API Key）。`,
      });
    } catch (err: any) {
      setBackupStatus({
        success: false,
        message: `匯入失敗：${err?.message || '檔案格式錯誤'}`,
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0 || !editingProfileId) return;

    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        alert(`檔案 ${file.name} 超過 10MB 上限 (${(file.size / 1024 / 1024).toFixed(1)}MB)`);
        continue;
      }
      setIsParsing(true);
      try {
        const text = await parseFileToText(file);
        if (!text.trim()) {
          alert(`檔案 ${file.name} 內容為空或無法讀取文字。`);
          continue;
        }
        const doc: ProfileDocument = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          content: text,
          type: file.name.split('.').pop() || 'txt',
          dateAdded: Date.now(),
        };
        addDocumentToProfile(editingProfileId, doc);
      } catch (err: any) {
        alert(`上傳失敗 (${file.name}): ${err?.message || '未知錯誤'}`);
      } finally {
        setIsParsing(false);
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={() => setSettingsOpen(false)}
      />

      {/* Responsive Bottom Sheet (Mobile) / Right Drawer (Tablet & Desktop) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="系統與知識庫設定"
        className="
          glass fixed bottom-0 left-0 right-0 h-[90dvh] rounded-t-2xl z-50
          sm:top-0 sm:bottom-0 sm:left-auto sm:h-full sm:w-[400px] sm:rounded-none sm:rounded-l-2xl
          flex flex-col shadow-2xl animate-fade-in-up
        "
      >
        {/* Mobile drag pill */}
        <div className="sm:hidden w-full flex justify-center pt-3 pb-1 shrink-0" onClick={() => setSettingsOpen(false)}>
          <div className="w-12 h-1.5 rounded-full bg-zinc-400/60 dark:bg-zinc-600/60" />
        </div>

        {/* Drawer Header */}
        <div className="px-4 py-3 sm:pt-[max(1rem,env(safe-area-inset-top))] border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="flex items-center gap-2.5 text-left min-w-0 rounded-xl p-0.5 -m-0.5 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50 transition-colors"
            title="回到首頁"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white shadow shrink-0">
              🏠
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-content truncate">{settings.appName} 設定</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">API Key、語音裝置、外觀與知識庫</p>
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
              aria-label="回到首頁"
            >
              🏠 回首頁
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="關閉設定"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-content hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Primary Tab Switcher */}
        <div className="px-4 pt-3 pb-2 shrink-0">
          <div className="flex p-1 bg-zinc-200/75 dark:bg-black/25 rounded-xl border border-zinc-300/70 dark:border-white/10">
            <button
              type="button"
              onClick={() => setSettingsTab('settings')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                settingsTab === 'settings'
                  ? 'bg-surface text-content shadow-sm dark:bg-zinc-700 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-content'
              }`}
            >
              ⚙️ 系統設定
            </button>
            <button
              type="button"
              onClick={() => setSettingsTab('profiles')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                settingsTab === 'profiles'
                  ? 'bg-surface text-content shadow-sm dark:bg-zinc-700 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-content'
              }`}
            >
              📂 知識庫管理 ({profiles.reduce((sum, p) => sum + p.documents.length, 0)} 檔)
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4 pt-2 pb-[max(4rem,calc(env(safe-area-inset-bottom)+3rem))] space-y-5 custom-scrollbar min-h-0"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {settingsTab === 'settings' ? (
            <>
              {/* 0. Quick Guide & Onboarding Links */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openOnboarding()}
                  className="p-2.5 rounded-xl bg-purple-500/12 hover:bg-purple-500/20 border border-purple-500/35 text-xs font-semibold text-purple-800 dark:text-purple-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>🧭</span>
                  <span>新手設定精靈</span>
                </button>
                <button
                  type="button"
                  onClick={() => openGuide('overview')}
                  className="p-2.5 rounded-xl bg-blue-500/12 hover:bg-blue-500/20 border border-blue-500/35 text-xs font-semibold text-blue-800 dark:text-blue-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>📖</span>
                  <span>圖文操作說明</span>
                </button>
              </div>

              {/* 1. Gemini API Key & Models */}
              <div className="space-y-3 p-3.5 rounded-xl bg-surface/75 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-content">🔑 Gemini API 設定</span>
                  <span className="text-[0.6875rem] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                    必要設定
                  </span>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 block">Google Gemini API Key（支援多組逗號分隔輪替）</span>
                  <ApiKeyInput
                    value={settings.apiKeys.gemini}
                    onChange={(val) => updateSettings({ apiKeys: { ...settings.apiKeys, gemini: val } })}
                    placeholder="AIza... (多組請以逗號或換行貼上)"
                  />
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 block">即時語音模型 (Live API)</span>
                  <select
                    value={settings.geminiLiveModel}
                    onChange={(e) => updateSettings({ geminiLiveModel: e.target.value })}
                    className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2 text-xs text-content focus:border-primary outline-none"
                  >
                    <optgroup label="Gemini 3.8 Live（最新推薦）">
                      <option value="gemini-3.8-live">Gemini 3.8 Live ⚡ 即時語音（推薦）</option>
                      <option value="gemini-3.8-live-extended-thinking">Gemini 3.8 Live 🧠 深度推理</option>
                    </optgroup>
                    <optgroup label="備援模型（若 3.8 無法連線時切換）">
                      <option value="gemini-3.1-flash-live-preview">Gemini 3.1 Flash Live Preview</option>
                      <option value="gemini-2.5-flash-native-audio-preview-12-2025">Gemini 2.5 Flash Native Audio</option>
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    disabled={isTestingLive}
                    onClick={async () => {
                      setIsTestingLive(true);
                      setLiveTestResult(null);
                      const res = await testGeminiLiveConnection(settings.apiKeys.gemini, settings.geminiLiveModel);
                      setLiveTestResult(res);
                      setIsTestingLive(false);
                    }}
                    className="w-full py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-zinc-700 bg-background hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-content transition-colors disabled:opacity-50"
                  >
                    {isTestingLive ? '測試即時語音連線中...' : '測試即時語音連線 (Test Live API)'}
                  </button>
                  {liveTestResult && (
                    <div
                      className={`text-xs px-2.5 py-1.5 rounded-lg border space-y-1 ${
                        liveTestResult.success
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                      }`}
                    >
                      <p>{liveTestResult.message}</p>
                      {!liveTestResult.success && liveTestResult.workingModel && (
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings({ geminiLiveModel: liveTestResult.workingModel });
                            setLiveTestResult({ success: true, message: `已切換至可用模型：${liveTestResult.workingModel}` });
                          }}
                          className="px-2 py-1 rounded bg-primary/20 text-primary border border-primary/40 font-medium"
                        >
                          一鍵切換至 {liveTestResult.workingModel}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 block">文字對話與記憶整理模型</span>
                  <select
                    value={settings.geminiAnalysisModel}
                    onChange={(e) => updateSettings({ geminiAnalysisModel: e.target.value })}
                    className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2 text-xs text-content focus:border-primary outline-none"
                  >
                    <optgroup label="Gemini 4 系列">
                      <option value="gemini-4-hydrogen">Gemini 4 Hydrogen 🚀 最新主力（免費額度）</option>
                      <option value="gemini-4-neon">Gemini 4 Neon 🔥 高效均衡（付費）</option>
                      <option value="gemini-4-carbon">Gemini 4 Carbon ⭐ 深度推理（付費）</option>
                    </optgroup>
                    <optgroup label="Gemini 3 系列（穩定・免費額度）">
                      <option value="gemini-3.8-flash">Gemini 3.8 Flash ⚡ 高速主力</option>
                      <option value="gemini-3.6-flash">Gemini 3.6 Flash 🚀 穩定均衡</option>
                      <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite 💨 極速省量</option>
                      <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite ⚡ 輕量備援</option>
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    disabled={isTestingText}
                    onClick={async () => {
                      setIsTestingText(true);
                      setTextTestResult(null);
                      const res = await testGeminiAllKeysConnection(settings.apiKeys.gemini, settings.geminiAnalysisModel);
                      setTextTestResult(res);
                      setIsTestingText(false);
                    }}
                    className="w-full py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-zinc-700 bg-background hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-content transition-colors disabled:opacity-50"
                  >
                    {isTestingText ? '測試全部 API Key 中...' : '測試全部 API Key 連線'}
                  </button>
                  {textTestResult && (
                    <div
                      className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                        textTestResult.success
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {textTestResult.message}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Audio & Microphone */}
              <div className="space-y-3 p-3.5 rounded-xl bg-surface/75 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-content">🎤 麥克風與收音設定</span>
                  <button
                    type="button"
                    onClick={() => setShowMicTester(true)}
                    className="text-xs px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 hover:bg-purple-500/25 font-medium"
                  >
                    測試麥克風／喇叭
                  </button>
                </div>

                <div className="space-y-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 block">麥克風來源</span>
                  <select
                    value={settings.selectedMicrophoneId}
                    onChange={(e) => updateSettings({ selectedMicrophoneId: e.target.value })}
                    className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2 text-xs text-content focus:border-primary outline-none"
                  >
                    <option value="">系統預設麥克風</option>
                    {audioInputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Mic ${d.deviceId.slice(0, 6)}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">基礎麥克風靈敏度 (Noise Gate)</span>
                    <span className="font-mono text-zinc-500">{(settings.noiseThreshold ?? 0.002).toFixed(3)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.1"
                    step="0.002"
                    value={settings.noiseThreshold ?? 0.002}
                    onChange={(e) => updateSettings({ noiseThreshold: parseFloat(e.target.value) })}
                    className="w-full accent-purple-600 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-zinc-500">
                    <span>高靈敏（預設 0.002）</span>
                    <span>抗吵雜</span>
                  </div>
                </div>
              </div>

              {/* 3. Appearance & Personalization */}
              <div className="space-y-3 p-3.5 rounded-xl bg-surface/75 border border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-bold text-content block">🎨 外觀與名稱設定</span>

                <div className="space-y-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 block">小家人暱稱／應用程式名稱（AI 會以此自稱）</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onCompositionStart={() => { isComposingNameRef.current = true; }}
                      onCompositionEnd={(e) => {
                        isComposingNameRef.current = false;
                        setNameDraft(e.currentTarget.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isComposingNameRef.current) {
                          e.preventDefault();
                          commitNameDraft();
                        }
                      }}
                      onBlur={() => {
                        if (!isComposingNameRef.current) commitNameDraft();
                      }}
                      placeholder="預設：小家人（例：小寶、阿福、小管家）"
                      className="flex-1 min-w-0 bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content focus:border-primary outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitNameDraft}
                      className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 shrink-0 transition-colors"
                    >
                      儲存
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 block">色彩主題</span>
                  <button
                    type="button"
                    onClick={() => updateSettings({ themeMode: 'system' })}
                    className={`w-full py-2 rounded-lg border text-xs font-medium transition-all ${
                      settings.themeMode === 'system'
                        ? 'border-primary bg-primary/15 text-primary dark:text-white'
                        : 'border-zinc-300 dark:border-zinc-700 bg-background text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    🖥️ 跟隨系統深淺模式
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.entries(THEME_PRESETS) as [ThemePreset, (typeof THEME_PRESETS)[ThemePreset]][]).map(
                      ([key, preset]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            updateSettings({
                              themeMode: 'preset',
                              themePreset: key,
                              customColors: { ...preset.colors },
                            })
                          }
                          className={`p-2 rounded-lg border flex items-center gap-2 text-xs transition-all ${
                            settings.themeMode === 'preset' && settings.themePreset === key
                              ? 'border-primary bg-primary/15 text-content font-semibold'
                              : 'border-zinc-300 dark:border-zinc-700 bg-background text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: preset.colors.primary }}
                          />
                          <span className="truncate">{preset.name}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">介面字體大小（點擊 % 可重設）</span>
                    <FontScaleControl compact />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400 block">字型風格</span>
                    <div className="flex gap-1.5">
                      {(['sans', 'serif', 'mono'] as const).map((ft) => (
                        <button
                          key={ft}
                          type="button"
                          onClick={() => updateSettings({ fontFamily: ft })}
                          className={`flex-1 py-1.5 rounded-lg border text-xs transition-colors ${
                            settings.fontFamily === ft
                              ? 'bg-primary/15 border-primary text-content font-semibold'
                              : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:border-zinc-400'
                          }`}
                        >
                          {ft === 'sans' ? '黑體' : ft === 'serif' ? '明體' : '等寬'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Cross-Device Memory Backup (Strictly excludes API Key) */}
              <div className="space-y-2.5 p-3.5 rounded-xl bg-surface/75 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-content">💾 跨裝置記憶備份</span>
                  <span className="text-[0.6875rem] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold">
                    不含 API Key
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  匯出長期記憶、前情提要、小家人暱稱、聲音性格與位置（可選含最近對話），傳到新手機或電腦匯入即可無縫延續。<strong>金鑰永遠不會被寫入備份檔</strong>。
                </p>
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeHistoryInBackup}
                    onChange={(e) => setIncludeHistoryInBackup(e.target.checked)}
                    className="w-4 h-4 accent-purple-600 cursor-pointer"
                  />
                  <span>一併包含最近對話紀錄（最多 60 則）</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border border-emerald-500/35 transition-colors"
                  >
                    📥 匯出記憶檔
                  </button>
                  <button
                    type="button"
                    onClick={() => backupImportRef.current?.click()}
                    className="py-2 rounded-lg text-xs font-semibold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-800 dark:text-indigo-200 border border-indigo-500/35 transition-colors"
                  >
                    📤 匯入記憶檔
                  </button>
                </div>
                <input
                  ref={backupImportRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
                {backupStatus && (
                  <p
                    role="status"
                    className={`text-xs px-2.5 py-1.5 rounded-lg border leading-relaxed ${
                      backupStatus.success
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {backupStatus.success ? '✅ ' : '⚠️ '}
                    {backupStatus.message}
                  </p>
                )}
              </div>
            </>
          ) : (
            /* Tab 2: 知識庫管理 */
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/25 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                💡 在這裡建立家庭資料夾並上傳 PDF、Word（.docx/.doc）、Excel/CSV、Txt/Markdown 等文件後，可至主畫面上方「🧠 記憶」面板勾選掛載給小家人即時查閱。
              </div>

              {!isCreatingProfile ? (
                <button
                  type="button"
                  onClick={() => setIsCreatingProfile(true)}
                  className="w-full py-2.5 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl text-zinc-600 dark:text-zinc-300 hover:text-primary hover:border-primary hover:bg-primary/5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                >
                  ＋ 建立新知識庫分類
                </button>
              ) : (
                <div className="p-3 bg-surface border border-zinc-300 dark:border-zinc-700 rounded-xl space-y-2">
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="例：家庭健康手冊、小孩課表..."
                    autoFocus
                    className="w-full bg-background border border-zinc-300 dark:border-zinc-600 rounded-lg px-3 py-1.5 text-xs text-content outline-none focus:border-primary"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCreatingProfile(false)}
                      className="px-2.5 py-1 text-xs text-zinc-500 hover:text-content"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateProfile}
                      className="px-3 py-1 text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white rounded-lg"
                    >
                      建立
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {profiles.map((p) => {
                  const isEditing = editingProfileId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl border transition-all ${
                        isEditing
                          ? 'border-purple-500/60 bg-purple-500/5'
                          : 'border-zinc-200 dark:border-zinc-800 bg-surface/60'
                      }`}
                    >
                      <div
                        className="p-3 flex items-center justify-between gap-2 cursor-pointer"
                        onClick={() => setEditingProfileId(isEditing ? null : p.id)}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-content truncate">{p.name}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {p.documents.length} 份參考文件 · {isEditing ? '點擊收合' : '點擊展開管理'}
                          </p>
                        </div>
                        <span className="text-xs text-zinc-500 shrink-0">{isEditing ? '▲' : '▼'}</span>
                      </div>

                      {isEditing && (
                        <div className="px-3 pb-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={p.name}
                              onChange={(e) => updateProfile(p.id, { name: e.target.value })}
                              className="flex-1 bg-background border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-content outline-none focus:border-primary"
                            />
                            {p.id !== 'default' && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`確定要刪除「${p.name}」知識庫及其檔案嗎？`)) {
                                    deleteProfile(p.id);
                                    setEditingProfileId('default');
                                  }
                                }}
                                className="px-2 py-1 text-xs text-red-500 hover:bg-red-500/10 rounded"
                              >
                                刪除
                              </button>
                            )}
                          </div>

                          <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                            {p.documents.length === 0 ? (
                              <p className="text-xs text-zinc-500 italic text-center py-2">尚無上傳文件</p>
                            ) : (
                              p.documents.map((doc) => (
                                <div
                                  key={doc.id}
                                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-background border border-zinc-200 dark:border-zinc-800"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium text-content truncate">{doc.name}</p>
                                    <p className="text-[0.6875rem] text-zinc-500">{doc.content.length.toLocaleString()} 字</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeDocumentFromProfile(p.id, doc.id)}
                                    className="text-zinc-500 hover:text-red-500 p-1 shrink-0"
                                    title="移除文件"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ))
                            )}
                          </div>

                          <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={isParsing}
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full py-2 border border-dashed border-purple-500/40 rounded-lg text-xs font-medium text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 transition-colors disabled:opacity-50"
                          >
                            {isParsing ? '⏳ 正在解析文件文字...' : '📤 上傳文件 (PDF / Word / Excel / Txt)'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>

      {showMicTester && (
        <MicrophoneTester
          onClose={() => setShowMicTester(false)}
          onGoHome={() => {
            setShowMicTester(false);
            setSettingsOpen(false);
          }}
        />
      )}
    </>
  );
};

export default SettingsDrawer;
