import React, { useEffect, useRef } from 'react';
import { useApp } from '../contexts/AppContext';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
export const APP_BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';

interface ChangelogEntry {
  version: string;
  date: string;
  tag: string;
  items: string[];
}

const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: 'v1.0.4',
    date: '2026-12-19',
    tag: '手機排版修正',
    items: [
      '修復手機首頁歡迎畫面上下被頂列與麥克風列遮擋的問題（改為 my-auto 防裁切置中＋緊湊手機版圖示與間距）。',
      '微調手機版底部麥克風按鈕尺寸與輸入框提示文字，整體更清爽不重複。',
    ],
  },
  {
    version: 'v1.0.3',
    date: '2026-12-19',
    tag: '署名微調',
    items: [
      '頁尾與更新日誌署名更新為「© 2026 Cody老爹與AI協作」。',
    ],
  },
  {
    version: 'v1.0.2',
    date: '2026-12-19',
    tag: '署名更新',
    items: [
      '更新首頁與更新日誌作者署名為「Cody老爹與AI協作 2026」。',
    ],
  },
  {
    version: 'v1.0.1',
    date: '2026-12-19',
    tag: '版本管理',
    items: [
      '固定每筆歷史版本號，建立自動化版本遞增與更新日誌維護流程。',
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-19',
    tag: '公開測試版',
    items: [
      '📷 新增「照片／短影片即時分析」：支援最多 3 張照片（自動壓縮減肥）或 15 秒內短影片（含聲音），原檔不儲存於本機、大影片分析完立即刪除，僅保留文字結果供記憶。',
      '📍 升級路名與鄰里精準定位：結合 OpenStreetMap Nominatim + Photon，查「附近美食／店家」優先聚焦步行 500 公尺～1 公里內，並隱藏門牌巷弄保護隱私。',
      '🔥 推出「小灶神」（煮食看火守護）獨立模式：搭配 4 款台灣居家料理動態爐火橫幅（煮湯火鍋、燉滷砂鍋、燒開水茶席、煎煮炒菜），手機版一屏免下拉操作。',
      '🌐 台灣外籍看護六大語系優化：支援繁體中文、印尼語、越南語、菲律賓語、英語、泰語；設定與家人真實錄音完全獨立儲存於本機。',
      '🎙️ 語音體驗與角色升級：8 種說話性格（含長輩陪伴、幼兒保母、善於說故事的姐姐）、30 種聲線、自動聽說完預設、斷線自動重連，並支援語音說「我關火了」解除小灶神。',
      '🧠 跨裝置記憶備份（不含 API Key）、全站 A-/100%/A+ 字體縮放、原創溫馨提醒鐘琴與公開測試免責聲明。',
      '📱 手機版排版全面改善：修復頂列 Logo 遮擋、聲線卡片免內層捲動全顯、圖文操作說明全螢幕閱讀模式。',
    ],
  },
];

interface ChangelogModalProps {
  open: boolean;
  onClose: () => void;
}

const ChangelogModal: React.FC<ChangelogModalProps> = ({ open, onClose }) => {
  const { settings, openGuide } = useApp();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for light-dismiss when clicking backdrop
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let startedOnBackdrop = false;

    const isBackdropClick = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      startedOnBackdrop = e.target === dialog && isBackdropClick(e);
    };
    const onUp = (e: PointerEvent) => {
      if (startedOnBackdrop && e.target === dialog && isBackdropClick(e)) {
        dialog.close();
      }
      startedOnBackdrop = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="changelog-modal-title"
      onClose={onClose}
      className="modal-sheet w-[calc(100%-1.5rem)] max-w-xl max-h-[85dvh] m-auto p-0 rounded-2xl bg-surface text-content border border-zinc-200 dark:border-zinc-700/80 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 px-5 pt-4 pb-3 border-b border-zinc-200 dark:border-zinc-800 bg-background/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-lg shrink-0 shadow">
            🏠
          </div>
          <div className="min-w-0">
            <h1 id="changelog-modal-title" className="text-base font-bold text-content truncate leading-tight">
              關於 {settings.appName || '小家人'} ＆ 更新日誌
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              v{APP_VERSION}
              {APP_BUILD_DATE ? ` · 建置於 ${APP_BUILD_DATE}` : ''} · © 2026 Cody老爹與AI協作
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="關閉更新日誌"
          className="p-1.5 rounded-lg text-zinc-500 hover:text-content hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors shrink-0"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4 custom-scrollbar min-h-0 text-sm leading-relaxed">
        <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-xs text-purple-800 dark:text-purple-200 leading-relaxed">
          💡 <strong>公開測試小提醒：</strong>若沒看到下方列出的最新功能，請下拉重新整理頁面或清除瀏覽器快取後再試；回報問題時可一併提供版號 <strong>v{APP_VERSION}</strong>。
        </div>

        {CHANGELOG_ENTRIES.map((entry) => (
          <section key={entry.version} className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 text-xs font-mono font-bold">
                {entry.version}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                {entry.tag}
              </span>
              <span className="text-xs text-zinc-500 font-mono">{entry.date}</span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
              {entry.items.map((item, i) => (
                <li
                  key={i}
                  className="p-2.5 rounded-xl bg-background/80 border border-zinc-200/80 dark:border-zinc-800/80 leading-relaxed"
                >
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center pt-1 leading-relaxed">
          所有個人資料與 API Key 皆僅存於您本機瀏覽器。獨立開發測試專案，與 Google 或其他第三方無官方從屬關係。
        </p>
      </div>

      {/* Footer */}
      <div className="shrink-0 px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-background/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            dialogRef.current?.close();
            openGuide('overview');
          }}
          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/15 text-blue-700 dark:text-blue-200 border border-blue-500/35 hover:bg-blue-500/25 transition-colors"
        >
          📖 圖文操作說明
        </button>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-content transition-colors"
        >
          關閉
        </button>
      </div>
    </dialog>
  );
};

export default ChangelogModal;
