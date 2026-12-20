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
  { id: 'tips', icon: '💡', label: '實用小撇步' },
  { id: 'cooking', icon: '🔥', label: '小灶神' },
  { id: 'apikey', icon: '🔑', label: 'API Key' },
  { id: 'voice', icon: '🎙️', label: '語音聊天' },
  { id: 'memory', icon: '🧠', label: '記憶知識庫' },
  { id: 'location', icon: '📍', label: '在地查詢' },
  { id: 'pwa', icon: '📱', label: '手機安裝' },
  { id: 'privacy', icon: '🔒', label: '隱私與FAQ' },
];

interface TipGroup {
  icon: string;
  title: string;
  badge: string;
  colorClass: string;
  tip: string;
  examples: string[];
}

const TIP_GROUPS: TipGroup[] = [
  {
    icon: '🗺️',
    title: '找地址・導航・看店家實景照',
    badge: '免 API Key',
    colorClass: 'border-emerald-500/35 bg-emerald-500/8',
    tip: '小家人回答出現完整台灣地址時，泡泡底下會自動冒出「地圖／實景照」「導航」「圖片」按鈕（手機直開 Google Maps App）。到「📍 位置」開啟「＋語音導航工具」後，就能直接說「導航去…」。',
    examples: [
      '幫我找板橋車站附近好吃的牛肉麵，附上完整地址',
      '這附近步行 10 分鐘內有什麼適合長輩吃的小吃？',
      '導航去大庭牛肉麵',
    ],
  },
  {
    icon: '📷',
    title: '拍照片・錄短影片問問題（原檔不存）',
    badge: '保護隱私',
    colorClass: 'border-teal-500/35 bg-teal-500/8',
    tip: '點輸入框左側 📷 可選最多 3 張照片（自動壓縮減肥）或 15 秒內短影片（含聲音）。原檔不寫入本機，大影片分析完立即刪除，只保留文字結果供「📌 記住」存檔。證件、銀行卡請勿上傳。',
    examples: [
      '（拍藥袋）幫我整理早晚飯後怎麼吃、有哪些注意事項',
      '（拍家電燈號）這個燈一直閃是什麼意思？請白話說明',
      '（錄 10 秒短片）幫我聽看看這個家電異音正常嗎？',
    ],
  },
  {
    icon: '🔥',
    title: '一句話操控「小灶神」煮食守護',
    badge: '獨立雙核',
    colorClass: 'border-amber-500/40 bg-amber-500/8',
    tip: '支援同時講「總分鐘＋每幾分鐘提醒」，也相容舊詞「看火／顧火」。提醒響起時會自動壓低小家人通話音量避免撞聲；10 秒無操作自動進入純黑 OLED 30% 省電暗屏。',
    examples: [
      '幫我煮豬腳 10 分鐘，每隔兩分鐘提醒',
      '改成每 3 分鐘提醒一次',
      '關閉中途提醒',
      '還有幾分鐘？',
      '延長 5 分鐘',
      '我關火了',
    ],
  },
  {
    icon: '📚',
    title: '查百科參考圖（地標／動植物／歷史）',
    badge: '合法授權',
    colorClass: 'border-blue-500/35 bg-blue-500/8',
    tip: '到「📍 位置」勾選「啟用進階百科參考圖（Wikimedia Commons）」，每則回答下方會多出「📚 百科參考圖」按鈕，自動顯示作者與 CC 授權來源（小巷小吃實景仍建議點 Google 地圖）。',
    examples: [
      '介紹一下林本源園邸的歷史特色',
      '台北 101 的建築設計有什麼亮點？',
    ],
  },
  {
    icon: '🚗',
    title: '開車／Apple CarPlay 搭配密技',
    badge: '免持陪伴',
    colorClass: 'border-indigo-500/35 bg-indigo-500/8',
    tip: '出發前將手機固定架上並連上車機藍牙／CarPlay，點麥克風即可透過車內喇叭聊天查天氣新聞。停靠時點「🧭 導航」，Google Maps 路線直接投射到 CarPlay 螢幕！建議用 iPhone「捷徑」設定喊 Siri 一鍵打開小家人。',
    examples: [
      '幫我查今天台北到台中的國道天氣與注意事項',
      '幫我查離這裡最近的中油加油站地址',
    ],
  },
  {
    icon: '👨‍👩‍👧',
    title: '長輩陪伴・幼兒說故事・外籍看護',
    badge: '全家適用',
    colorClass: 'border-pink-500/35 bg-pink-500/8',
    tip: '點「🎙️ 聲音設定」切換「長輩陪伴」並勾選「國台語混合理解」最貼近長輩；切換「幼兒保母(5歲以下)」或「說故事姐姐」可完整講述睡前故事。小灶神另內建繁中、印尼、越、菲、英、泰六語系獨立介面。',
    examples: [
      '說一個小兔子找月亮的溫馨睡前故事給我孫子聽',
      '台語的「吃飽了沒」和「路上小心」怎麼說？',
    ],
  },
  {
    icon: '📄',
    title: 'AI 智慧彙整報告（匯出 Word / PDF / MD）',
    badge: '去除閒聊',
    colorClass: 'border-indigo-500/35 bg-indigo-500/8',
    tip: '聊完或查完資料後，點頂列「📄 AI彙整匯出」或單則回覆的「📄 彙整匯出」，AI 會先去除寒暄離題、跨輪歸納出重點摘要、比較表格與建議，再匯出成 Word (.doc)、A4 列印存 PDF 或 Markdown (.md)。',
    examples: [
      '幫我蒐集並比較板橋適合長輩散步的 5 個景點、交通與注意事項，用表格整理',
      '幫我整理台灣高股息重點比較表，含特色與風險提醒',
    ],
  },
  {
    icon: '🧠',
    title: '長期記憶・即時「幫我記住」・跨裝置搬家',
    badge: '只存本機',
    colorClass: 'border-purple-500/35 bg-purple-500/8',
    tip: '對麥克風或打字直接說「幫我記住：…」，當下立刻自動分類寫入「🧠 記憶」面板！也可按「📌 記住」或從「⚙️ 系統 → 知識庫」掛載 PDF/Word/Excel/CSV。匯出 .json 備份嚴格不含 API Key。',
    examples: [
      '幫我記住：媽媽不吃香菜，每週三早上九點要回診',
      '整理一下這份健康檢查 PDF 需要注意的紅字項目',
    ],
  },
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
  const [copiedExample, setCopiedExample] = useState<string | null>(null);

  const handleCopyExample = (text: string) => {
    const clean = text.replace(/^（[^）]+）/, '').trim();
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(clean).then(() => {
        setCopiedExample(text);
        window.setTimeout(() => setCopiedExample((cur) => (cur === text ? null : cur)), 1800);
      }).catch(() => {});
    }
  };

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
                { n: '3', c: 'bg-purple-500', title: '🎙️ 聲音', desc: '挑選 30 種 AI 聲線、6 種專用角色（溫暖家人、俐落秘書、沉穩顧問、長輩陪伴、幼兒保母、說故事姐姐）、國台語混合理解與防打斷模式。' },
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

        {activeTab === 'tips' && (
          <div className="space-y-3.5 animate-fade-in-up">
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-purple-500/12 via-pink-500/10 to-amber-500/12 border border-purple-500/30 text-sm text-content leading-relaxed space-y-2.5">
              <p>
                💡 <strong>一秒上手小撇步：</strong>下方整理了小家人與小灶神最實用的情境教學。<strong>點擊任一句範例</strong>即可複製到剪貼簿，直接貼到對話框或對麥克風照著唸就能玩！
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/xiaojiaren-tips-guide.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm"
                >
                  📄 開啟圖文網頁版手冊 ↗
                </a>
                <a
                  href="/xiaojiaren-tips-guide.pdf"
                  download="小家人與小灶神-圖文小撇步手冊.pdf"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors shadow-sm"
                >
                  📥 下載 PDF（可傳 LINE）
                </a>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3">
              {TIP_GROUPS.map((group) => (
                <section
                  key={group.title}
                  className={`p-3.5 sm:p-4 rounded-2xl border ${group.colorClass} space-y-2.5`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-content flex items-center gap-1.5">
                      <span>{group.icon}</span>
                      <span>{group.title}</span>
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-background/80 border border-zinc-300/70 dark:border-zinc-700/80 text-xs font-medium text-zinc-700 dark:text-zinc-300 shrink-0">
                      {group.badge}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {group.tip}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.examples.map((ex) => {
                      const isCopied = copiedExample === ex;
                      return (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => handleCopyExample(ex)}
                          className={`px-3 py-1.5 rounded-xl text-left text-xs font-medium border transition-all ${
                            isCopied
                              ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-800 dark:text-emerald-200'
                              : 'bg-background/85 dark:bg-zinc-900/75 border-zinc-300/80 dark:border-zinc-700 text-content hover:border-primary/60'
                          }`}
                          title="點擊複製例句"
                        >
                          {isCopied ? '✅ 已複製例句！' : `「${ex}」`}
                        </button>
                      );
                    })}
                  </div>
                </section>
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
                <p className="font-bold text-content text-sm">🔥 兩種啟動方式＋語音設提醒</p>
                <ul className="list-disc list-inside space-y-1 text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <li>點主畫面頂列 <strong>「🔥 小灶神」</strong>，提供煮湯／燉滷／燒開水／煎炒 4 款動態料理爐火橫幅。</li>
                  <li>直接對小家人說：<strong>「幫我煮豬腳 10 分鐘，每隔兩分鐘提醒」</strong>、<strong>「改成每 3 分鐘提醒」</strong>、<strong>「關閉中途提醒」</strong>、<strong>「還有幾分鐘？」</strong>、<strong>「延長 5 分鐘」</strong>、<strong>「我關火了」</strong>。</li>
                  <li>切回聊天頁仍<strong>背景獨立倒數</strong>，播放提醒時會自動壓低小家人通話音量（音量避讓），不撞聲也不會被斷線影響！</li>
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-background/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <p className="font-bold text-content text-sm">🌙 間隔溫馨提醒 ＆ 30% 省電暗屏</p>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  可於<strong>小灶神首頁「🔔 間隔提醒」快捷列</strong>一鍵切換 <strong>關 / 1 / 2 / 3 / 5 / 10 分鐘</strong>（或進設定自訂 <strong>1～60 分鐘</strong>），並自訂無操作 <strong>5 / 10 / 30 / 60 秒</strong>後自動進入<strong>純黑 OLED 約 30% 亮度暗屏</strong>（仍持續顯示圓環爐火與倒數，輕點任意處立即恢復，警報響起自動亮屏）。
                </p>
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
                  點主畫面上方 <strong>「🎙️ 聲音」</strong>，可切換 6 種專用角色（溫暖家人、俐落秘書、沉穩顧問、長輩陪伴、幼兒保母(5歲以下)、說故事姐姐）及 30 種男女聲線，各角色採用獨立專屬提示詞互不干擾。家中長輩若習慣夾雜台語，記得勾選 <strong>「國台語混合理解」</strong>！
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
                  <li><strong>即時語音／文字記住</strong>：對話中直接說或輸入 <strong>「幫我記住：…」</strong>，系統會當下自動分類寫入記憶面板。</li>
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
              <h2 className="text-base font-bold text-content">路名精準定位・Google 地圖・實景照</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  '「這裡今天天氣怎麼樣？要帶傘嗎？」',
                  '「附近步行範圍內有什麼適合長輩吃的小吃？附上地址」',
                  '「導航去大庭牛肉麵」（需開啟語音導航工具）',
                  '「幫我查今天的最新台灣新聞重點」',
                ].map((q) => (
                  <div key={q} className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 font-medium">
                    {q}
                  </div>
                ))}
              </div>
              <ul className="list-disc list-inside space-y-1.5 leading-relaxed">
                <li><strong>精準路名與隱私兼顧：</strong>透過 OpenStreetMap Nominatim + Photon 解析到路名與鄰里（如「板橋・金華街」），自動去除巷／弄／門牌保護隱私，並優先搜尋步行 500 公尺～1 公里內美食店家。</li>
                <li><strong>自動產生按鈕（預設）：</strong>AI 回答出現台灣地址時，自動附上 <strong>「🗺️ 地圖／實景照」</strong>、<strong>「🧭 導航」</strong>（自動帶入 GPS 起點）、<strong>「🖼️ 圖片」</strong> 按鈕，手機直開 Google Maps App、零版權風險。</li>
                <li><strong>選用功能（於「📍 位置」切換）：</strong>可加開 <strong>「＋語音『導航去…』工具」</strong> 及 <strong>Wikimedia Commons 百科參考圖</strong>（適用地標、動植物、歷史，附作者與授權標註）。</li>
              </ul>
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
