import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  ApiKeyIllustration,
  CookingGuardIllustration,
  InterfaceOverviewIllustration,
  LocationIllustration,
  MemoryKbIllustration,
  MicVoiceIllustration,
  PrivacyIllustration,
  PwaInstallIllustration,
} from './GuideIllustrations';
import FontScaleControl from './FontScaleControl';

interface GuideSection {
  id: string;
  icon: string;
  label: string;
}

const GUIDE_SECTIONS: GuideSection[] = [
  { id: 'overview', icon: '🗺️', label: '介面總覽' },
  { id: 'cooking', icon: '🔥', label: '小灶神' },
  { id: 'apikey', icon: '🔑', label: 'API Key' },
  { id: 'voice', icon: '🎙️', label: '語音聊天' },
  { id: 'memory', icon: '🧠', label: '記憶知識庫' },
  { id: 'location', icon: '📍', label: '在地查詢' },
  { id: 'pwa', icon: '📱', label: '手機安裝' },
  { id: 'privacy', icon: '🔒', label: '隱私與FAQ' },
];

const MobileScrollIllustration: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="space-y-1">
    <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-background/50 p-2 custom-scrollbar">
      <div className="min-w-[460px] sm:min-w-0">{children}</div>
    </div>
    <p className="sm:hidden text-center text-xs text-zinc-500 dark:text-zinc-400">
      ← 左右滑動可放大檢視圖解 →
    </p>
  </div>
);

const UserGuideModal: React.FC = () => {
  const { settings, isGuideOpen, closeGuide, guideInitialSection, openOnboarding, openSettingsDrawer } = useApp();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<string>('overview');

  // Sync native modal dialog state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isGuideOpen) {
      setActiveTab(guideInitialSection || 'overview');
      if (!dialog.open) {
        dialog.showModal();
      }
      // Reset scroll to top on open
      requestAnimationFrame(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isGuideOpen, guideInitialSection]);

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleSelectTab = (id: string) => {
    setActiveTab(id);
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="user-guide-title"
      onClose={() => closeGuide()}
      className="modal-sheet w-full h-dvh max-w-none max-h-none m-0 sm:w-[calc(100%-2rem)] sm:max-w-4xl sm:h-auto sm:max-h-[90dvh] sm:m-auto p-0 rounded-none sm:rounded-2xl bg-surface text-content sm:border sm:border-zinc-200 dark:sm:border-zinc-700/80 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 px-3.5 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-2.5 sm:pb-3 border-b border-zinc-200 dark:border-zinc-800 bg-background/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-base sm:text-lg shrink-0 shadow">
              📖
            </div>
            <div className="min-w-0">
              <h1 id="user-guide-title" className="text-base sm:text-lg font-bold text-content truncate leading-tight">
                {settings.appName} 圖文操作說明
              </h1>
              <p className="hidden sm:block text-xs text-zinc-500 dark:text-zinc-400">
                點擊上方標籤切換章節 · 點視窗外或按 Esc 可關閉
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeGuide()}
            aria-label="關閉操作說明"
            className="p-2 rounded-lg text-zinc-500 hover:text-content hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Section Tabs: single horizontal scroll row on mobile to preserve reading space; wrapped on desktop */}
        <nav
          aria-label="說明書章節"
          className="flex overflow-x-auto sm:flex-wrap sm:overflow-visible gap-1.5 pb-1 sm:pb-0 custom-scrollbar -mx-1 px-1"
        >
          {GUIDE_SECTIONS.map((sec) => {
            const active = activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSelectTab(sec.id)}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-xs font-semibold whitespace-nowrap transition-all shrink-0 border ${
                  active
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : 'bg-surface/80 dark:bg-zinc-900/70 border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-primary/50'
                }`}
              >
                <span className="mr-1">{sec.icon}</span>
                {sec.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Body — generous text-sm readability on mobile */}
      <div
        ref={bodyRef}
        className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-5 space-y-4 custom-scrollbar min-h-0 text-sm leading-relaxed"
      >
        {activeTab === 'overview' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <InterfaceOverviewIllustration />
            </MobileScrollIllustration>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {[
                { n: '1', c: 'bg-indigo-500', title: '🧠 記憶', desc: '設定你的稱呼、背景備忘、長期記憶條目、掛載知識庫與匯出備份。' },
                { n: '2', c: 'bg-emerald-500', title: '📍 位置', desc: '支援路名與生活圈精度，方便小家人查詢步行範圍內的美食、天氣與交通。' },
                { n: '3', c: 'bg-purple-500', title: '🎙️ 聲音', desc: '挑選 30 種 AI 聲線、8 種說話性格（含長輩陪伴、幼兒保母、說故事姐姐）、國台語混合理解與防打斷模式。' },
                { n: '4', c: 'bg-blue-500', title: '📖 說明', desc: '隨時開啟這份圖文操作手冊，或從底部重新啟動新手設定精靈。' },
                { n: '5', c: 'bg-amber-500', title: '⚙️ 系統／知識庫', desc: '填入 Gemini API Key、測試麥克風與喇叭、調整字體（A- / 100% / A+）、更換主題與管理上傳文件。' },
                { n: '6', c: 'bg-pink-500', title: '大麥克風按鈕', desc: '點一下開始即時語音通話（亮紅燈），支援一句話啟動「🔥 小灶神」。' },
                { n: '7', c: 'bg-teal-500', title: '文字輸入框 ＆ 📷 照片／短影片分析', desc: '可打字聊天、指令操作小灶神，或點 📷 上傳最多 3 張照片／15 秒內短影片（含聲音）分析；原檔不儲存，僅保留文字結果供記憶。' },
              ].map((item) => (
                <div
                  key={item.n}
                  className="flex items-start gap-3 p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800"
                >
                  <span className={`w-6 h-6 rounded-full ${item.c} text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5`}>
                    {item.n}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-content">{item.title}</p>
                    <p className="text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'cooking' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <CookingGuardIllustration />
            </MobileScrollIllustration>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">🔥 兩種啟動方式（B + C 整合）</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <li>點主畫面頂列 <strong>「🔥 小灶神」</strong> 進入大字煮食看火守護頁面。</li>
                  <li>直接對小家人說或打字：<strong>「幫我燉肉 20 分鐘」</strong>、<strong>「還有幾分鐘？」</strong>、<strong>「延長 5 分鐘」</strong>、<strong>「我關火了」</strong>。</li>
                  <li>切回聊天頁仍會<strong>背景常駐倒數</strong>，頂部自動顯示「守護膠囊條」。</li>
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">🌐 六大語系＆獨立設定</p>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  支援 <strong>繁體中文、Bahasa Indonesia（印尼）、Tiếng Việt（越）、Filipino（菲）、English（英）、ไทย（泰）</strong>。語系、聲線、錄音與 GPS 距離設定<strong>完全獨立儲存於本機</strong>，不影響小家人主介面，也不會混入記憶備份檔！
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">💌 家人真實錄音提醒（IndexedDB）</p>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  在「⚙️ 小灶神設定」中可錄製或上傳 <strong>4 個提醒槽位</strong>（時間到、離家移動、中途提醒、關火回應，各上限 30 秒 / 10MB）。警報時優先播放家人真實聲音，其次才用 AI 語音或系統 TTS；只存在本機絕不上傳。
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">🛡️ 警報防誤關與麥克風協調</p>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  警報大響時，透過 AI 語音解除必須<strong>二次確認</strong>（防止電視聲誤解除）。小家人語音聊天或錄製提醒音時，會自動暫停背景語音喊停監聽，聊完自動恢復。
                </p>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
              ⚠️ <strong>安全提醒：</strong>手機鎖屏或省電模式可能暫停提醒與連線。本功能為輔助工具，實際廚房安全請務必搭配國家認證之獨立瓦斯遮斷閥、煙霧偵測器與實體定時器。
            </div>
          </div>
        )}

        {activeTab === 'apikey' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <ApiKeyIllustration />
            </MobileScrollIllustration>
            <div className="p-4 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <h2 className="text-base font-bold text-content">如何免費取得並填入 Gemini API Key？</h2>
              <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                <li>
                  開啟{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary font-semibold underline"
                  >
                    Google AI Studio API Key 頁面 ↗
                  </a>{' '}
                  並用你的 Google 帳號登入。
                </li>
                <li>點選右上角 <strong>「Create API key」</strong>（可建立免費額度金鑰）。</li>
                <li>複製產生的 <code className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 font-mono">AIza...</code> 字串。</li>
                <li>回到小家人右上角 <strong>「⚙️ 系統」</strong> → 貼入「Google Gemini API Key」欄位 → 按 <strong>「測試全部 API Key 連線」</strong> 確認亮綠燈。</li>
              </ol>
              <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/30">
                <p className="font-semibold text-purple-800 dark:text-purple-200">💡 進階技巧：多組 Key 自動輪替</p>
                <p className="mt-1 leading-relaxed">
                  如果有不同 Google Cloud 專案的多組 API Key，可用逗號或換行一起貼進欄位，遇到單組限流（429）時系統會自動切換到下一組。
                </p>
              </div>
              <button
                type="button"
                onClick={() => openSettingsDrawer('settings')}
                className="px-4 py-2 rounded-xl bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
              >
                前往系統設定填入 Key →
              </button>
            </div>
          </div>
        )}

        {activeTab === 'voice' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <MicVoiceIllustration />
            </MobileScrollIllustration>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">🛡️ 完整講完 vs 隨時插話</p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  <strong>完整講完（推薦）</strong>：小家人講故事或回覆時暫不聽環境音，避免電視聲或喇叭回音把話打斷。
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  <strong>隨時可插話</strong>：靠近麥克風連續大聲說話約 0.5 秒即可打斷並接話。
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">🔇 略過聲音 ＆ 📱 手機提醒</p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  說話途中若想提前結束播放，點下方 <strong>「略過聲音」</strong> 即可立刻停聲。
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  語音對話期間系統會啟用螢幕常亮（Wake Lock）防止休眠斷線；若切換 App 或鎖屏，回來後再點一次麥克風即可接續。
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5 sm:col-span-2">
                <p className="font-bold text-content text-sm">🇹🇼 國台語混合理解 ＆ 30 種聲線</p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  點主畫面上方 <strong>「🎙️ 聲音」</strong>，可切換 8 種性格（溫暖家人、活力摯友、沉穩知性、俐落秘書、溫柔叮嚀、長輩陪伴、幼兒保母(5歲以下)、善於說故事的姐姐）及 30 種男女聲線。家中長輩若習慣夾雜台語，記得勾選 <strong>「國台語混合理解」</strong>！
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'memory' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <MemoryKbIllustration />
            </MobileScrollIllustration>
            <div className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <p className="font-bold text-content text-sm">1. 三種讓小家人記住你的方式</p>
                <ul className="list-disc list-inside space-y-1 mt-1">
                  <li><strong>手動新增</strong>：打開「🧠 記憶」填入稱呼、生活備忘或分類條目（喜好禁忌、家人關係、固定提醒等）。</li>
                  <li><strong>一鍵釘選</strong>：在任何對話泡泡右下角點 <strong>「📌 記住」</strong> 立即存進記憶庫。</li>
                  <li><strong>自動萃取</strong>：掛斷語音或按「🔄 新對話」時，會自動整理本次對話重點與前情提要。</li>
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <p className="font-bold text-content text-sm">2. 上傳個人知識庫文件（支援 7 種格式）</p>
                <p>
                  前往 <strong>「⚙️ 系統」→「📂 知識庫管理」</strong>，可建立資料夾並上傳 <code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.pdf</code>、<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.docx</code>、<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.doc</code>、<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.xlsx</code>、<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.csv</code>、<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.txt</code>、<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">.md</code>（單檔上限 10MB）。
                </p>
                <p className="text-amber-700 dark:text-amber-300 mt-1">
                  ※ 上傳後記得回到 <strong>「🧠 記憶」</strong> 面板勾選要掛載的資料夾，小家人才會在對話時參考（不想傳給 AI 的檔案保持取消勾選即可）。
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <p className="font-bold text-content text-sm">3. 電腦 ↔ 手機轉移記憶</p>
                <p>
                  在「🧠 記憶」底部點 <strong>「📥 匯出備份」</strong> 會下載 <code className="font-mono">.json</code> 檔，傳到新裝置後點 <strong>「📤 匯入記憶」</strong> 就能無痛合併！
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'location' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <LocationIllustration />
            </MobileScrollIllustration>
            <div className="p-4 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <h2 className="text-base font-bold text-content">你可以這樣問小家人：</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  '「這裡今天天氣怎麼樣？要帶傘嗎？」',
                  '「附近有什麼適合長輩吃的小吃？」',
                  '「幫我查今天的最新台灣新聞重點」',
                  '「從桃園火車站怎麼搭車去台北 101？」',
                ].map((q) => (
                  <div key={q} className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 font-medium">
                    {q}
                  </div>
                ))}
              </div>
              <p className="leading-relaxed">
                若電腦瀏覽器的 GPS 定位受 VPN 或公司網路影響而偏移，系統會自動與裝置時區比對校正；也可以直接在「📍 位置」面板點選常用縣市或手動輸入行政區（如「桃園市桃園區」）。
              </p>
            </div>
          </div>
        )}

        {activeTab === 'pwa' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <PwaInstallIllustration />
            </MobileScrollIllustration>
            <div className="p-4 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <h2 className="text-base font-bold text-content">安裝成桌面 APP 有什麼好處？</h2>
              <ul className="list-disc list-inside space-y-1">
                <li>像原生 APP 一樣從手機主畫面一鍵開啟，全螢幕顯示更寬敞。</li>
                <li>減少誤觸瀏覽器返回鍵或分頁關閉導致通話中斷。</li>
                <li>桌面／平板 Chrome 也可從網址列右側「安裝」圖示直接安裝成獨立視窗。</li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'privacy' && (
          <div className="space-y-4 animate-fade-in-up">
            <MobileScrollIllustration>
              <PrivacyIllustration />
            </MobileScrollIllustration>
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-800 dark:text-emerald-200 leading-relaxed">
              <strong>資料存放說明：</strong>你的 API Key、對話紀錄、記憶庫、位置與知識庫解析文字<strong>全部只存在這台設備瀏覽器的 <code>localStorage</code></strong>。沒有開發者後端、沒有追蹤碼、不會彼此看到。唯有在進行對話／整理記憶時，瀏覽器會用你自己的 API Key 直連 Google Gemini API。
            </div>

            <div className="space-y-2.5 text-sm">
              <h2 className="text-base font-bold text-content">常見問題（FAQ）</h2>
              {[
                {
                  q: '點麥克風後沒有聲音或聽不到我說話？',
                  a: '請先點右上角「⚙️ 系統」→「測試麥克風／喇叭」，確認權限為「已允許」、說話時綠條有跳動，且手機未切到靜音模式或誤連藍牙耳機。',
                },
                {
                  q: '即時語音模型連線失敗或顯示 429 / 1007？',
                  a: '可能是免費額度暫時滿了或該模型暫不支援。請到「⚙️ 系統」點「測試即時語音連線」，若顯示其他可用備援模型可一鍵切換，或稍候 30 秒再試。',
                },
                {
                  q: '清除瀏覽器紀錄／網站資料會怎樣？',
                  a: '因為資料完全存在本機，清除網站資料會讓 API Key、記憶、知識庫、小灶神設定與家人錄音一起清空。建議重要記憶定期在「🧠 記憶」或「⚙️ 系統」匯出不含 API Key 的 .json 備份檔。',
                },
                {
                  q: '記憶備份檔會包含小灶神設定、錄音檔或 API Key 嗎？',
                  a: '都不會！跨裝置 .json 備份嚴格排除 API Key；小灶神的設定（cooking_guard_*）與家人錄音檔（IndexedDB）也完全獨立存放於本機裝置，不混入小家人備份檔。',
                },
                {
                  q: '可以給爸媽或家人使用嗎？怎麼分享？',
                  a: '直接把網址傳給家人即可！每位家人都在自己的手機上完成設定與輸入金鑰，大家的記憶與對話完全獨立不互通。',
                },
                {
                  q: '敏感或機密文件適合上傳到知識庫嗎？',
                  a: '檔案解析完全在本機進行；但只要勾選「掛載」給 AI 參考，對話時內容片段就會送到 Google Gemini API 運算。高度機密文件建議避免掛載（或確認您的付費 API 方案隱私條款）。',
                },
                {
                  q: '免責聲明與第三方服務說明',
                  a: '本應用為獨立開發之測試專案，與 Google 或其他第三方品牌無官方合作或背書關係。AI 語音與文字回覆僅供日常參考，不構成醫療診斷、用藥、法律或防災安全保證；小灶神亦不可取代實體定時器、煙霧偵測器與瓦斯安全閥。',
                },
              ].map((faq) => (
                <details
                  key={faq.q}
                  className="group rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 overflow-hidden"
                >
                  <summary className="px-3.5 py-2.5 font-semibold text-content cursor-pointer list-none flex items-center justify-between gap-2 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/40">
                    <span>{faq.q}</span>
                    <span className="text-zinc-500 transition-transform group-open:rotate-180 shrink-0">▼</span>
                  </summary>
                  <p className="px-3.5 pb-3 pt-1 text-zinc-600 dark:text-zinc-400 leading-relaxed border-t border-zinc-200/70 dark:border-zinc-800/70">
                    {faq.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer — compact single-row mobile controls with safe-area padding */}
      <div className="shrink-0 px-3.5 sm:px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-zinc-200 dark:border-zinc-800 bg-background/80 flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => openOnboarding()}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-200 border border-purple-500/35 hover:bg-purple-500/25 transition-colors shrink-0"
        >
          <span className="sm:hidden">🧭 新手精靈</span>
          <span className="hidden sm:inline">🧭 重新啟動新手設定精靈</span>
        </button>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <FontScaleControl compact />
          <button
            type="button"
            onClick={() => closeGuide()}
            className="px-3 sm:px-4 py-1.5 rounded-xl text-xs font-semibold bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors shrink-0"
          >
            <span className="sm:hidden">🏠 首頁</span>
            <span className="hidden sm:inline">🏠 回到首頁</span>
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default UserGuideModal;
