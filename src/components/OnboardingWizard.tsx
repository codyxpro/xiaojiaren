import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { loadFamilyMemory, saveFamilyMemory } from '../utils/familyMemory';
import { parseApiKeys, testGeminiAllKeysConnection } from '../utils/liveHelpers';
import {
  TAIWAN_QUICK_LOCATIONS,
  UserLocation,
  applyManualLocation,
  detectCurrentLocation,
  loadUserLocation,
  saveUserLocation,
} from '../utils/locationUtils';
import {
  GEMINI_VOICES,
  XIAOJIAREN_PERSONAS,
  XiaoJiaRenVoiceConfig,
  findVoiceOption,
  loadXiaoJiaRenVoiceConfig,
  saveXiaoJiaRenVoiceConfig,
} from '../utils/voices';
import { requestMicrophoneStream } from '../utils/audioUtils';
import {
  ApiKeyIllustration,
  PwaInstallIllustration,
  WelcomeIllustration,
} from './GuideIllustrations';

const TOTAL_STEPS = 5;

const STEP_LABELS = ['歡迎', 'API Key', '聲音性格', '位置與收音', '完成'] as const;

const OnboardingWizard: React.FC = () => {
  const {
    settings,
    updateSettings,
    isOnboardingOpen,
    closeOnboarding,
    openGuide,
    bumpSyncRevision,
  } = useApp();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);

  // Step 1: Nicknames (user + AI)
  const [nickname, setNickname] = useState('');
  const [assistantNickname, setAssistantNickname] = useState('小家人');

  // Step 2: API Key
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Step 3: Voice & Persona
  const [voiceConfig, setVoiceConfig] = useState<XiaoJiaRenVoiceConfig>(() => loadXiaoJiaRenVoiceConfig());

  // Step 4: Location & Mic quick check
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [manualLoc, setManualLoc] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const [micStatus, setMicStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [micVolume, setMicVolume] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number>(0);

  const stopMicCheck = () => {
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current && micCtxRef.current.state !== 'closed') {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setMicVolume(0);
  };

  // Sync dialog open/close with native showModal()/close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOnboardingOpen) {
      const mem = loadFamilyMemory();
      setNickname(mem.userNickname || '');
      setAssistantNickname(settings.appName || '小家人');
      setApiKeyInput(settings.apiKeys.gemini || '');
      setVoiceConfig(loadXiaoJiaRenVoiceConfig());
      setLocation(loadUserLocation());
      setKeyTestResult(null);
      setLocError(null);
      setMicError(null);
      setMicStatus('idle');
      setStep(0);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      stopMicCheck();
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOnboardingOpen]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => stopMicCheck();
  }, []);

  const persistCurrentData = () => {
    const mem = loadFamilyMemory();
    saveFamilyMemory({ ...mem, userNickname: nickname.trim() });
    updateSettings({
      appName: assistantNickname.trim() || '小家人',
      apiKeys: { ...settings.apiKeys, gemini: apiKeyInput.trim() },
    });
    saveXiaoJiaRenVoiceConfig(voiceConfig);
    bumpSyncRevision();
  };

  const handleFinish = (openGuideAfter = false) => {
    stopMicCheck();
    persistCurrentData();
    closeOnboarding(true);
    if (openGuideAfter) {
      openGuide('overview');
    }
  };

  const handleSkipAll = () => {
    stopMicCheck();
    closeOnboarding(true);
  };

  const handleNext = () => {
    if (step !== 3) stopMicCheck();
    if (step === 0) {
      const mem = loadFamilyMemory();
      saveFamilyMemory({ ...mem, userNickname: nickname.trim() });
      updateSettings({ appName: assistantNickname.trim() || '小家人' });
      bumpSyncRevision();
    } else if (step === 1) {
      updateSettings({ apiKeys: { ...settings.apiKeys, gemini: apiKeyInput.trim() } });
    } else if (step === 2) {
      saveXiaoJiaRenVoiceConfig(voiceConfig);
      bumpSyncRevision();
    } else if (step === 3) {
      stopMicCheck();
    }
    setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  };

  const handleBack = () => {
    stopMicCheck();
    setStep((s) => Math.max(0, s - 1));
  };

  const handleTestKey = async () => {
    setIsTestingKey(true);
    setKeyTestResult(null);
    updateSettings({ apiKeys: { ...settings.apiKeys, gemini: apiKeyInput.trim() } });
    const res = await testGeminiAllKeysConnection(apiKeyInput.trim(), settings.geminiAnalysisModel);
    setKeyTestResult(res);
    setIsTestingKey(false);
  };

  const handlePasteApiKey = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData('text');
    if (!pasted || !/[\r\n]/.test(pasted)) return;
    e.preventDefault();
    const normalized = parseApiKeys(pasted).join(', ');
    setApiKeyInput(normalized);
  };

  const handleDetectLoc = async () => {
    setIsLocating(true);
    setLocError(null);
    try {
      const loc = await detectCurrentLocation();
      setLocation(loc);
      bumpSyncRevision();
    } catch (err: any) {
      setLocError(err?.message || '無法取得位置，請改用下方快速選取。');
    } finally {
      setIsLocating(false);
    }
  };

  const handleSelectCity = async (city: string) => {
    const trimmed = city.trim();
    if (!trimmed) return;
    setIsLocating(true);
    setLocError(null);
    try {
      const loc = await applyManualLocation(trimmed);
      setLocation(loc);
      setManualLoc('');
      bumpSyncRevision();
    } finally {
      setIsLocating(false);
    }
  };

  const handleClearLoc = () => {
    saveUserLocation(null);
    setLocation(null);
    bumpSyncRevision();
  };

  const handleStartMicCheck = async () => {
    if (micStatus === 'testing') {
      stopMicCheck();
      setMicStatus('idle');
      return;
    }
    setMicError(null);
    setMicStatus('testing');
    try {
      const stream = await requestMicrophoneStream(settings.selectedMicrophoneId || undefined);
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      micCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!micStreamRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const norm = sum / data.length / 255;
        setMicVolume(norm);
        micRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err: any) {
      stopMicCheck();
      setMicStatus('error');
      setMicError(err?.message || '無法取得麥克風權限，請確認瀏覽器網站設定已允許麥克風。');
    }
  };

  const featuredVoices = GEMINI_VOICES.filter((v) => v.featured);
  const parsedKeyCount = parseApiKeys(apiKeyInput).length;
  const selectedPersona = XIAOJIAREN_PERSONAS.find((p) => p.id === voiceConfig.personaId) || XIAOJIAREN_PERSONAS[0];
  const selectedVoiceOpt = findVoiceOption(voiceConfig.voiceName);

  return (
    <dialog
      ref={dialogRef}
      closedby="closerequest"
      aria-labelledby="onboarding-title"
      onCancel={(e) => {
        e.preventDefault();
        handleSkipAll();
      }}
      className="modal-sheet w-[calc(100%-1.5rem)] max-w-xl max-h-[92dvh] m-auto p-0 rounded-2xl bg-surface text-content border border-zinc-200 dark:border-zinc-700/80 shadow-2xl overflow-hidden"
    >
      {/* Header + Progress Bar */}
      <div className="shrink-0 px-5 pt-4 pb-3 border-b border-zinc-200 dark:border-zinc-800 bg-background/60">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] font-semibold text-primary tracking-wide">
              新手引導設定 · 步驟 {step + 1} / {TOTAL_STEPS}
            </p>
            <h1 id="onboarding-title" className="text-base sm:text-lg font-bold text-content">
              {step === 0 && `歡迎來到「${settings.appName}」`}
              {step === 1 && '連接你的 Gemini API Key'}
              {step === 2 && '挑選喜歡的聲音與性格'}
              {step === 3 && '設定所在位置與測試麥克風'}
              {step === 4 && '設定完成！準備開始聊天'}
            </h1>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSkipAll}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
              aria-label="略過並回到首頁"
            >
              🏠 回首頁
            </button>
            <button
              type="button"
              onClick={handleSkipAll}
              aria-label="略過並關閉新手設定"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-content hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Stepper Progress */}
        <div className="flex items-center gap-1.5" aria-label="設定進度">
          {STEP_LABELS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                stopMicCheck();
                setStep(idx);
              }}
              className="flex-1 flex flex-col items-center gap-1 group"
              aria-current={idx === step ? 'step' : undefined}
            >
              <span
                className={`h-1.5 w-full rounded-full transition-all ${
                  idx < step
                    ? 'bg-emerald-500'
                    : idx === step
                      ? 'bg-gradient-to-r from-purple-500 to-pink-500'
                      : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              />
              <span
                className={`text-[10px] truncate transition-colors ${
                  idx === step
                    ? 'text-primary font-bold'
                    : idx < step
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-zinc-500'
                }`}
              >
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Step Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4 custom-scrollbar min-h-0">
        {step === 0 && (
          <div className="space-y-4 animate-fade-in-up">
            <div className="flex justify-center">
              <WelcomeIllustration />
            </div>

            <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed text-center">
              只需 <strong>2 分鐘</strong>完成幾個簡單設定，就能像打電話一樣跟你的專屬 AI 家人自然聊天、查天氣、記住生活點滴。
            </p>

            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { icon: '🔒', title: '本機私密', desc: '資料只存這台裝置' },
                { icon: '🎙️', title: '即時語音', desc: '30 種自然聲線' },
                { icon: '🧠', title: '長期記憶', desc: '越聊越懂你' },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="p-2.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-0.5"
                >
                  <div className="text-xl">{feat.icon}</div>
                  <p className="text-xs font-bold text-content">{feat.title}</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{feat.desc}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label htmlFor="wizard-assistant-name" className="text-xs font-semibold text-content block">
                  你想叫小家人什麼暱稱？（AI 名字）
                </label>
                <input
                  id="wizard-assistant-name"
                  type="text"
                  autoFocus
                  value={assistantNickname}
                  onChange={(e) => setAssistantNickname(e.target.value)}
                  placeholder="預設：小家人（例：小寶、阿福）"
                  className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm text-content focus:border-primary outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="wizard-nickname" className="text-xs font-semibold text-content block">
                  希望{assistantNickname.trim() || '小家人'}怎麼稱呼你？（選填）
                </label>
                <input
                  id="wizard-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="例如：老爸、媽媽、Jerry"
                  className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm text-content focus:border-primary outline-none"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
              🛡️ <strong>隱私承諾：</strong>本 APP 沒有後端伺服器，你的金鑰、對話紀錄、記憶與知識庫文件<strong>只儲存在你自己的設備上</strong>，不會上傳給開發者或他人。
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 animate-fade-in-up">
            <ApiKeyIllustration />

            <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <p className="font-bold text-content">取得免費 Gemini API Key 的 3 個步驟：</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  點擊開啟{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary font-semibold underline hover:opacity-80"
                  >
                    Google AI Studio 申請頁面 ↗
                  </a>{' '}
                  並登入 Google 帳號
                </li>
                <li>點選右上角 <strong>「Create API key」</strong> 建立金鑰</li>
                <li>複製 <code className="px-1 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 font-mono text-[11px]">AIza...</code> 開頭的金鑰，貼到下方欄位</li>
              </ol>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wizard-api-key" className="text-xs font-semibold text-content block">
                貼上你的 Google Gemini API Key
              </label>
              <div className="relative">
                <input
                  id="wizard-api-key"
                  type={showKey ? 'text' : 'password'}
                  autoFocus
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  onPaste={handlePasteApiKey}
                  placeholder="AIza...（支援逗號或換行貼上多組備援 Key）"
                  className="w-full bg-background dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl pl-3.5 pr-16 py-2.5 text-sm text-content focus:border-primary outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs rounded-lg text-zinc-500 hover:text-content hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
                >
                  {showKey ? '隱藏' : '顯示'}
                </button>
              </div>
              {parsedKeyCount > 0 && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  已偵測 {parsedKeyCount} 組金鑰（尾碼 ...{parseApiKeys(apiKeyInput)[0].slice(-4)}）
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={!apiKeyInput.trim() || isTestingKey}
              onClick={() => void handleTestKey()}
              className="w-full py-2.5 rounded-xl text-xs font-semibold border border-primary/40 bg-primary/15 text-primary hover:bg-primary/25 transition-colors disabled:opacity-40"
            >
              {isTestingKey ? '⏳ 正在測試連線...' : '🔌 立即測試 API Key 連線'}
            </button>

            {keyTestResult && (
              <div
                role="status"
                className={`p-3 rounded-xl text-xs border leading-relaxed ${
                  keyTestResult.success
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300'
                }`}
              >
                {keyTestResult.success ? '✅ ' : '⚠️ '}
                {keyTestResult.message}
              </div>
            )}

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              💡 暫時還沒有 Key？可以先按右下角「下一步」略過，逛完介面後再到右上角「⚙️ 系統」補填即可。
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 animate-fade-in-up">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-content">1. 選擇小家人的說話性格</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {XIAOJIAREN_PERSONAS.map((p) => {
                  const active = voiceConfig.personaId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setVoiceConfig((prev) => ({ ...prev, personaId: p.id }))}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-purple-500/20 border-purple-500/70 text-content ring-1 ring-purple-500/30'
                          : 'bg-background/70 border-zinc-200 dark:border-zinc-800 hover:border-purple-500/40'
                      }`}
                    >
                      <span className="text-lg shrink-0">{p.icon}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{p.label}</p>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">{p.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-content">2. 挑選精選語音聲線（共 30 種可於主畫面再換）</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {featuredVoices.map((v) => {
                  const active = voiceConfig.voiceName === v.name;
                  return (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => setVoiceConfig((prev) => ({ ...prev, voiceName: v.name }))}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-purple-500/20 border-purple-500/70 font-semibold ring-1 ring-purple-500/30'
                          : 'bg-background/70 border-zinc-200 dark:border-zinc-800 hover:border-purple-500/40'
                      }`}
                    >
                      <span className="text-sm">{v.gender === '女聲' ? '👩' : '👨'}</span>
                      <div className="min-w-0">
                        <p className="text-xs truncate">{v.label}</p>
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{v.style}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <div className="text-xs">
                  <p className="font-semibold text-content">🇹🇼 國台語混合理解</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">說話常夾雜台語時建議開啟</p>
                </div>
                <input
                  type="checkbox"
                  checked={voiceConfig.understandTaigiMix === true}
                  onChange={(e) => setVoiceConfig((prev) => ({ ...prev, understandTaigiMix: e.target.checked }))}
                  className="w-4 h-4 accent-purple-600 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <div className="text-xs">
                  <p className="font-semibold text-content">✋ 長話專講模式（適合長輩）</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">想講多久都可以，按「我說完了」才回應，不怕搶話</p>
                </div>
                <input
                  type="checkbox"
                  checked={(voiceConfig.turnDetectMode ?? 'manual') === 'manual'}
                  onChange={(e) =>
                    setVoiceConfig((prev) => ({
                      ...prev,
                      turnDetectMode: e.target.checked ? 'manual' : 'auto',
                      turnDetectDefaultV2: true,
                    }))
                  }
                  className="w-4 h-4 accent-purple-600 cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 animate-fade-in-up">
            {/* Location */}
            <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-content">📍 設定常用地區（查詢天氣與附近美食用）</span>
                {location && (
                  <button
                    type="button"
                    onClick={handleClearLoc}
                    className="text-[11px] text-zinc-500 hover:text-red-500"
                  >
                    清除
                  </button>
                )}
              </div>

              {location && (
                <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-300">
                  ✅ 已設定位置：<strong>{location.label}</strong>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {TAIWAN_QUICK_LOCATIONS.map((city) => (
                  <button
                    key={city}
                    type="button"
                    disabled={isLocating}
                    onClick={() => void handleSelectCity(city)}
                    className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                      location?.label === city
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                        : 'bg-surface border-zinc-300 dark:border-zinc-700 hover:border-purple-500/50'
                    }`}
                  >
                    {city}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isLocating}
                  onClick={() => void handleDetectLoc()}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-purple-500/15 text-purple-700 dark:text-purple-200 border border-purple-500/35 hover:bg-purple-500/25 shrink-0 disabled:opacity-50"
                >
                  {isLocating ? '定位中...' : '📡 自動定位'}
                </button>
                <input
                  type="text"
                  value={manualLoc}
                  onChange={(e) => setManualLoc(e.target.value)}
                  placeholder="或輸入其他地點..."
                  className="flex-1 min-w-0 bg-surface border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-content outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={!manualLoc.trim() || isLocating}
                  onClick={() => void handleSelectCity(manualLoc)}
                  className="px-3 py-1.5 rounded-lg text-xs bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 disabled:opacity-40 shrink-0"
                >
                  套用
                </button>
              </div>
              {locError && <p className="text-[11px] text-red-500">{locError}</p>}
            </div>

            {/* Mic Quick Test */}
            <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-content">🎤 快速測試麥克風權限</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">先授權並確認收音音量條會跳動</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleStartMicCheck()}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                    micStatus === 'testing'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/40'
                      : 'bg-primary text-white hover:bg-primary/90'
                  }`}
                >
                  {micStatus === 'testing' ? '停止測試' : '開始測試'}
                </button>
              </div>

              <div className="h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden border border-zinc-300 dark:border-zinc-700">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-purple-500 to-pink-500 transition-all duration-75"
                  style={{ width: `${Math.min(100, micVolume * 320)}%` }}
                />
              </div>

              {micStatus === 'testing' && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  ✅ 麥克風已啟動！請試著說句「你好」，看到色條跳動就代表正常。
                </p>
              )}
              {micError && (
                <p role="alert" className="text-[11px] text-red-500">
                  ⚠️ {micError}
                </p>
              )}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 animate-fade-in-up">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-500/15 via-indigo-500/10 to-emerald-500/15 border border-purple-500/30 space-y-2.5">
              <p className="text-sm font-bold text-content">
                🎉 {nickname.trim() ? `${nickname.trim()}，` : ''}你的專屬「{settings.appName}」已準備就緒！
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded-lg bg-background/70">
                  <span className="text-zinc-500 block text-[11px]">Gemini API Key</span>
                  <span className={parsedKeyCount > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                    {parsedKeyCount > 0 ? `✅ 已設定 (${parsedKeyCount} 組)` : '尚未填入（稍後可補）'}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-background/70">
                  <span className="text-zinc-500 block text-[11px]">聲音與性格</span>
                  <span className="font-semibold text-content truncate block">
                    {selectedPersona.icon} {selectedPersona.label} · {selectedVoiceOpt?.label || voiceConfig.voiceName}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-background/70">
                  <span className="text-zinc-500 block text-[11px]">所在位置</span>
                  <span className="font-semibold text-content truncate block">
                    {location ? `📍 ${location.label}` : '未設定（可隨時點位置）'}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-background/70">
                  <span className="text-zinc-500 block text-[11px]">對話偵測</span>
                  <span className="font-semibold text-content truncate block">
                    {(voiceConfig.turnDetectMode ?? 'manual') === 'manual' ? '✋ 長話專講' : '🎙️ 自動聽說完'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-content">📲 小技巧：加入手機桌面當作獨立 APP</p>
              <PwaInstallIllustration />
            </div>

            <button
              type="button"
              onClick={() => handleFinish(true)}
              className="w-full py-2 rounded-xl text-xs font-semibold border border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 transition-colors"
            >
              📖 順便瀏覽「圖文並茂操作說明」
            </button>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="shrink-0 px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-background/60 flex items-center justify-between gap-2">
        {step === 0 ? (
          <button
            type="button"
            onClick={handleSkipAll}
            className="px-3 py-2 text-xs text-zinc-500 hover:text-content rounded-lg transition-colors"
          >
            略過設定
          </button>
        ) : (
          <button
            type="button"
            onClick={handleBack}
            className="px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-xl transition-colors"
          >
            ← 上一步
          </button>
        )}

        <div className="flex items-center gap-2">
          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 rounded-xl shadow-md transition-all"
            >
              {step === 0 ? '開始設定 →' : step === 1 && !apiKeyInput.trim() ? '先略過，下一步 →' : '下一步 →'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleFinish(false)}
              className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-purple-600 hover:from-emerald-500 hover:to-purple-500 rounded-xl shadow-md transition-all"
            >
              🚀 開始和小家人聊天
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};

export default OnboardingWizard;
