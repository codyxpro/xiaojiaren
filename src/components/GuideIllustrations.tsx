import React from 'react';

/**
 * Lightweight, offline-ready inline SVG illustrations for the Onboarding Wizard
 * and Illustrated User Guide. Zero external image requests.
 */

export const WelcomeIllustration: React.FC<{ className?: string }> = ({ className = 'w-full max-w-[260px] h-auto' }) => (
  <svg viewBox="0 0 280 156" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="wel-bg" x1="0" y1="0" x2="280" y2="156" gradientUnits="userSpaceOnUse">
        <stop stopColor="#a855f7" stopOpacity="0.24" />
        <stop offset="0.5" stopColor="#6366f1" stopOpacity="0.16" />
        <stop offset="1" stopColor="#ec4899" stopOpacity="0.22" />
      </linearGradient>
      <linearGradient id="wel-home" x1="104" y1="40" x2="176" y2="112" gradientUnits="userSpaceOnUse">
        <stop stopColor="#a855f7" />
        <stop offset="1" stopColor="#ec4899" />
      </linearGradient>
    </defs>
    <rect x="8" y="8" width="264" height="140" rx="24" fill="url(#wel-bg)" stroke="#a855f7" strokeOpacity="0.25" />
    {/* Voice rings */}
    <circle cx="140" cy="76" r="56" stroke="#a855f7" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="5 5" />
    <circle cx="140" cy="76" r="44" stroke="#ec4899" strokeOpacity="0.28" strokeWidth="1.5" />
    {/* Center badge */}
    <circle cx="140" cy="76" r="34" fill="url(#wel-home)" />
    {/* Cozy house icon */}
    <path d="M123 76L140 61L157 76" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M128 74V90C128 91.1 128.9 92 130 92H150C151.1 92 152 91.1 152 90V74" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M136 92V83H144V92" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    {/* Left & right audio bars */}
    <g fill="#c084fc">
      <rect x="52" y="68" width="5" height="16" rx="2.5" opacity="0.55" />
      <rect x="62" y="58" width="5" height="36" rx="2.5" opacity="0.8" />
      <rect x="72" y="64" width="5" height="24" rx="2.5" />
      <rect x="82" y="70" width="5" height="12" rx="2.5" opacity="0.65" />
    </g>
    <g fill="#f472b6">
      <rect x="193" y="70" width="5" height="12" rx="2.5" opacity="0.65" />
      <rect x="203" y="64" width="5" height="24" rx="2.5" />
      <rect x="213" y="58" width="5" height="36" rx="2.5" opacity="0.8" />
      <rect x="223" y="68" width="5" height="16" rx="2.5" opacity="0.55" />
    </g>
    {/* Shield badge */}
    <g transform="translate(198, 102)">
      <rect width="58" height="24" rx="12" fill="#10b981" fillOpacity="0.2" stroke="#10b981" strokeOpacity="0.55" />
      <text x="29" y="15.5" textAnchor="middle" fill="#10b981" fontSize="10" fontWeight="700">🔒 本機私密</text>
    </g>
    {/* Sparkles */}
    <circle cx="48" cy="34" r="3" fill="#f472b6" opacity="0.7" />
    <circle cx="232" cy="36" r="2.5" fill="#a855f7" opacity="0.75" />
    <path d="M74 116L76.5 110L79 116L85 118.5L79 121L76.5 127L74 121L68 118.5L74 116Z" fill="#c084fc" opacity="0.85" />
  </svg>
);

export const InterfaceOverviewIllustration: React.FC = () => (
  <svg viewBox="0 0 560 300" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto rounded-xl" role="img" aria-label="小家人主畫面各功能區域示意圖">
    <defs>
      <linearGradient id="ui-mic" x1="252" y1="194" x2="308" y2="250" gradientUnits="userSpaceOnUse">
        <stop stopColor="#a855f7" />
        <stop offset="1" stopColor="#ec4899" />
      </linearGradient>
    </defs>
    {/* App Frame */}
    <rect x="6" y="6" width="548" height="288" rx="18" fill="#131926" stroke="#475569" strokeWidth="1.5" />
    {/* Header bar */}
    <rect x="6" y="6" width="548" height="54" rx="18" fill="#1e2438" />
    <rect x="6" y="42" width="548" height="18" fill="#1e2438" />
    <line x1="6" y1="60" x2="554" y2="60" stroke="#334155" strokeWidth="1" />

    {/* Brand */}
    <circle cx="38" cy="33" r="14" fill="url(#ui-mic)" />
    <path d="M31 33.5L38 27L45 33.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M33.5 32.5V39.5H42.5V32.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <text x="60" y="31" fill="#f1f5f9" fontSize="12" fontWeight="700">小家人</text>
    <circle cx="63" cy="43" r="3" fill="#22c55e" />
    <text x="70" y="46" fill="#94a3b8" fontSize="8.5">點擊麥克風開始語音聊天</text>

    {/* Header Buttons */}
    <rect x="218" y="20" width="54" height="26" rx="7" fill="#312e81" stroke="#818cf8" />
    <text x="245" y="36.5" textAnchor="middle" fill="#e0e7ff" fontSize="9.5" fontWeight="600">🧠 記憶</text>

    <rect x="278" y="20" width="54" height="26" rx="7" fill="#064e3b" stroke="#34d399" />
    <text x="305" y="36.5" textAnchor="middle" fill="#d1fae5" fontSize="9.5" fontWeight="600">📍 位置</text>

    <rect x="338" y="20" width="60" height="26" rx="7" fill="#581c87" stroke="#c084fc" />
    <text x="368" y="36.5" textAnchor="middle" fill="#f3e8ff" fontSize="9.5" fontWeight="600">🎙️ 聲音</text>

    <rect x="404" y="20" width="54" height="26" rx="7" fill="#1e3a8a" stroke="#60a5fa" />
    <text x="431" y="36.5" textAnchor="middle" fill="#dbeafe" fontSize="9.5" fontWeight="600">📖 說明</text>

    <rect x="464" y="20" width="76" height="26" rx="7" fill="#78350f" stroke="#fbbf24" />
    <text x="502" y="36.5" textAnchor="middle" fill="#fef3c7" fontSize="9.5" fontWeight="600">⚙️ 系統／知識庫</text>

    {/* Chat bubbles */}
    <rect x="24" y="76" width="236" height="36" rx="12" fill="#1e293b" stroke="#334155" />
    <text x="38" y="98" fill="#e2e8f0" fontSize="10">早安呀！今天出門記得帶傘，下午會下雨 ☔</text>

    <rect x="348" y="122" width="188" height="30" rx="12" fill="#6b21a8" fillOpacity="0.45" stroke="#a855f7" strokeOpacity="0.6" />
    <text x="364" y="140.5" fill="#f3e8ff" fontSize="10">幫我記住：週五晚上 7 點聚餐</text>

    {/* Pin badge */}
    <rect x="266" y="126" width="74" height="22" rx="11" fill="#065f46" fillOpacity="0.65" stroke="#34d399" />
    <text x="303" y="140" textAnchor="middle" fill="#a7f3d0" fontSize="9">📌 點此記住</text>

    {/* Bottom Area */}
    <rect x="6" y="168" width="548" height="126" rx="18" fill="#1a2030" />
    <rect x="6" y="168" width="548" height="20" fill="#1a2030" />
    <line x1="6" y1="168" x2="554" y2="168" stroke="#334155" strokeWidth="1" />

    {/* Waveform bar */}
    <rect x="178" y="176" width="204" height="18" rx="9" fill="#0f172a" stroke="#a855f7" strokeOpacity="0.45" />
    <circle cx="192" cy="185" r="3" fill="#34d399" />
    <g fill="#c084fc">
      <rect x="206" y="182" width="3" height="6" rx="1.5" />
      <rect x="213" y="179" width="3" height="12" rx="1.5" />
      <rect x="220" y="181" width="3" height="8" rx="1.5" />
      <rect x="227" y="178" width="3" height="14" rx="1.5" />
      <rect x="234" y="181" width="3" height="8" rx="1.5" />
      <rect x="241" y="180" width="3" height="10" rx="1.5" />
      <rect x="248" y="183" width="3" height="4" rx="1.5" />
    </g>
    <text x="342" y="188.5" textAnchor="middle" fill="#cbd5e1" fontSize="8">收音正常</text>

    {/* Mic button */}
    <circle cx="280" cy="222" r="24" fill="url(#ui-mic)" />
    <rect x="275" y="212" width="10" height="14" rx="5" stroke="white" strokeWidth="2" />
    <path d="M271 221C271 225.97 275.03 230 280 230C284.97 230 289 225.97 289 221" stroke="white" strokeWidth="2" strokeLinecap="round" />
    <line x1="280" y1="230" x2="280" y2="234" stroke="white" strokeWidth="2" strokeLinecap="round" />

    {/* Manual finish button hint */}
    <rect x="322" y="212" width="96" height="22" rx="11" fill="#7c3aed" fillOpacity="0.85" />
    <text x="370" y="226" textAnchor="middle" fill="white" fontSize="8.5" fontWeight="600">✋ 我說完了・回應</text>

    {/* Text input */}
    <rect x="30" y="254" width="500" height="30" rx="10" fill="#0f172a" stroke="#475569" />
    <text x="46" y="272.5" fill="#64748b" fontSize="10">也可以直接打字傳訊息（離線或安靜場合超好用）...</text>
    <rect x="498" y="260" width="24" height="18" rx="6" fill="#9333ea" />
    <text x="510" y="272.5" textAnchor="middle" fill="white" fontSize="9">➤</text>

    {/* Numbered callout badges */}
    {[
      { n: '1', x: 222, y: 16, c: '#6366f1' },
      { n: '2', x: 282, y: 16, c: '#10b981' },
      { n: '3', x: 342, y: 16, c: '#a855f7' },
      { n: '4', x: 408, y: 16, c: '#3b82f6' },
      { n: '5', x: 468, y: 16, c: '#f59e0b' },
      { n: '6', x: 254, y: 204, c: '#ec4899' },
      { n: '7', x: 26, y: 252, c: '#14b8a6' },
    ].map((b) => (
      <g key={b.n}>
        <circle cx={b.x} cy={b.y} r="9" fill={b.c} stroke="#0f172a" strokeWidth="1.5" />
        <text x={b.x} y={b.y + 3.5} textAnchor="middle" fill="white" fontSize="9.5" fontWeight="700">{b.n}</text>
      </g>
    ))}
  </svg>
);

export const ApiKeyIllustration: React.FC = () => (
  <svg viewBox="0 0 460 118" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="取得並設定 Gemini API Key 流程圖">
    {/* Step 1 */}
    <rect x="6" y="10" width="132" height="98" rx="14" fill="#6366f1" fillOpacity="0.14" stroke="#818cf8" strokeOpacity="0.5" />
    <circle cx="72" cy="40" r="18" fill="#6366f1" fillOpacity="0.25" />
    <text x="72" y="46" textAnchor="middle" fontSize="18">🌐</text>
    <text x="72" y="74" textAnchor="middle" fill="currentColor" fontSize="11.5" fontWeight="700">1. 前往 AI Studio</text>
    <text x="72" y="91" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="9.5">Google 帳號登入</text>

    {/* Arrow */}
    <path d="M144 59H158M158 59L153 54M158 59L153 64" stroke="#a855f7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

    {/* Step 2 */}
    <rect x="164" y="10" width="132" height="98" rx="14" fill="#a855f7" fillOpacity="0.14" stroke="#c084fc" strokeOpacity="0.5" />
    <circle cx="230" cy="40" r="18" fill="#a855f7" fillOpacity="0.25" />
    <text x="230" y="46" textAnchor="middle" fontSize="18">🔑</text>
    <text x="230" y="74" textAnchor="middle" fill="currentColor" fontSize="11.5" fontWeight="700">2. 建立 API Key</text>
    <text x="230" y="91" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="9.5">複製 AIza... 金鑰</text>

    {/* Arrow */}
    <path d="M302 59H316M316 59L311 54M316 59L311 64" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

    {/* Step 3 */}
    <rect x="322" y="10" width="132" height="98" rx="14" fill="#10b981" fillOpacity="0.14" stroke="#34d399" strokeOpacity="0.5" />
    <circle cx="388" cy="40" r="18" fill="#10b981" fillOpacity="0.25" />
    <text x="388" y="46" textAnchor="middle" fontSize="18">🔒</text>
    <text x="388" y="74" textAnchor="middle" fill="currentColor" fontSize="11.5" fontWeight="700">3. 貼入本機儲存</text>
    <text x="388" y="91" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="9.5">僅存個人裝置不上傳</text>
  </svg>
);

export const MicVoiceIllustration: React.FC = () => (
  <svg viewBox="0 0 460 124" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="語音對話模式與防打斷示意圖">
    {/* Auto VAD card */}
    <rect x="8" y="10" width="214" height="104" rx="14" fill="#a855f7" fillOpacity="0.12" stroke="#a855f7" strokeOpacity="0.45" />
    <text x="24" y="34" fill="currentColor" fontSize="12" fontWeight="700">🎙️ 自動聽說完（日常聊天）</text>
    <g transform="translate(24, 48)">
      <rect width="74" height="24" rx="12" fill="#a855f7" fillOpacity="0.28" />
      <text x="37" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5">你說話...</text>
      <text x="86" y="15.5" fill="currentColor" opacity="0.6" fontSize="10">停 0.7s →</text>
      <rect x="134" y="0" width="52" height="24" rx="12" fill="#ec4899" fillOpacity="0.3" />
      <text x="160" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5">AI 回應</text>
    </g>
    <text x="24" y="96" fill="currentColor" opacity="0.72" fontSize="9.5">適合快速問答、天氣、像講電話般互動</text>

    {/* Manual card */}
    <rect x="238" y="10" width="214" height="104" rx="14" fill="#6366f1" fillOpacity="0.12" stroke="#818cf8" strokeOpacity="0.45" />
    <text x="254" y="34" fill="currentColor" fontSize="12" fontWeight="700">✋ 長話專講（手動按說完了）</text>
    <g transform="translate(254, 48)">
      <rect width="92" height="24" rx="12" fill="#6366f1" fillOpacity="0.28" />
      <text x="46" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5">邊想邊講不停頓</text>
      <text x="98" y="15.5" fill="currentColor" opacity="0.6" fontSize="10">→</text>
      <rect x="112" y="0" width="72" height="24" rx="12" fill="#7c3aed" />
      <text x="148" y="15.5" textAnchor="middle" fill="white" fontSize="9.5" fontWeight="600">按「我說完了」</text>
    </g>
    <text x="254" y="96" fill="currentColor" opacity="0.72" fontSize="9.5">不怕講到一半被搶話，長輩與長敘述首選</text>
  </svg>
);

export const MemoryKbIllustration: React.FC = () => (
  <svg viewBox="0 0 460 128" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="長期記憶與知識庫本地運作示意圖">
    {/* Left: Inputs */}
    <rect x="10" y="14" width="128" height="30" rx="9" fill="#ec4899" fillOpacity="0.15" stroke="#f472b6" strokeOpacity="0.5" />
    <text x="74" y="33" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="600">📌 對話點「記住」</text>

    <rect x="10" y="50" width="128" height="30" rx="9" fill="#a855f7" fillOpacity="0.15" stroke="#c084fc" strokeOpacity="0.5" />
    <text x="74" y="69" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="600">✨ 結束通話自動萃取</text>

    <rect x="10" y="86" width="128" height="30" rx="9" fill="#3b82f6" fillOpacity="0.15" stroke="#60a5fa" strokeOpacity="0.5" />
    <text x="74" y="105" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="600">📄 PDF / Word / Excel</text>

    {/* Lines */}
    <path d="M138 29C168 29 162 64 190 64" stroke="#f472b6" strokeWidth="1.8" strokeDasharray="4 3" />
    <path d="M138 65H190" stroke="#c084fc" strokeWidth="1.8" strokeDasharray="4 3" />
    <path d="M138 101C168 101 162 64 190 64" stroke="#60a5fa" strokeWidth="1.8" strokeDasharray="4 3" />

    {/* Center Vault */}
    <rect x="190" y="26" width="112" height="76" rx="16" fill="#10b981" fillOpacity="0.14" stroke="#34d399" strokeWidth="1.5" />
    <text x="246" y="58" textAnchor="middle" fontSize="22">🧠</text>
    <text x="246" y="79" textAnchor="middle" fill="currentColor" fontSize="10.5" fontWeight="700">本機記憶庫</text>
    <text x="246" y="93" textAnchor="middle" fill="currentColor" opacity="0.65" fontSize="8.5">localStorage 本地保存</text>

    {/* Arrow right */}
    <path d="M302 64H330M330 64L324 58M330 64L324 70" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

    {/* Right: Result */}
    <rect x="334" y="22" width="116" height="84" rx="14" fill="#6366f1" fillOpacity="0.14" stroke="#818cf8" strokeOpacity="0.5" />
    <text x="392" y="48" textAnchor="middle" fontSize="18">💬</text>
    <text x="392" y="68" textAnchor="middle" fill="currentColor" fontSize="10.5" fontWeight="700">更懂你的小家人</text>
    <text x="392" y="84" textAnchor="middle" fill="currentColor" opacity="0.7" fontSize="9">支援 .json 匯出備份</text>
    <text x="392" y="97" textAnchor="middle" fill="currentColor" opacity="0.7" fontSize="9">換手機也能一鍵搬家</text>
  </svg>
);

export const PrivacyIllustration: React.FC = () => (
  <svg viewBox="0 0 460 122" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="個人設備本地儲存與直連 AI 隱私架構圖">
    {/* Device Box */}
    <rect x="8" y="14" width="184" height="94" rx="16" fill="#10b981" fillOpacity="0.12" stroke="#34d399" strokeWidth="1.5" />
    <text x="100" y="39" textAnchor="middle" fill="currentColor" fontSize="12" fontWeight="700">📱 你的個人設備（唯一儲存處）</text>
    <text x="100" y="60" textAnchor="middle" fill="currentColor" opacity="0.78" fontSize="9.5">• API Key 與個人設定</text>
    <text x="100" y="76" textAnchor="middle" fill="currentColor" opacity="0.78" fontSize="9.5">• 長期記憶與對話紀錄</text>
    <text x="100" y="92" textAnchor="middle" fill="currentColor" opacity="0.78" fontSize="9.5">• 知識庫文件解析文字</text>

    {/* Direct link */}
    <path d="M196 56H284" stroke="#34d399" strokeWidth="2.2" />
    <path d="M284 56L277 50M284 56L277 62" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <text x="240" y="46" textAnchor="middle" fill="#10b981" fontSize="8.8" fontWeight="700">加密直連（無中繼站）</text>
    <rect x="206" y="68" width="68" height="22" rx="11" fill="#ef4444" fillOpacity="0.15" stroke="#f87171" strokeOpacity="0.55" />
    <text x="240" y="82.5" textAnchor="middle" fill="#ef4444" fontSize="8.5" fontWeight="700">無作者伺服器</text>

    {/* Google Gemini */}
    <rect x="288" y="14" width="164" height="94" rx="16" fill="#6366f1" fillOpacity="0.12" stroke="#818cf8" strokeWidth="1.5" />
    <text x="370" y="44" textAnchor="middle" fontSize="20">✨</text>
    <text x="370" y="66" textAnchor="middle" fill="currentColor" fontSize="11.5" fontWeight="700">Google Gemini API</text>
    <text x="370" y="83" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="9">僅在對話／整理記憶當下</text>
    <text x="370" y="96" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="9">使用你自己的 Key 運算</text>
  </svg>
);

export const PwaInstallIllustration: React.FC = () => (
  <svg viewBox="0 0 460 112" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="安裝小家人到手機主畫面示意圖">
    {/* iPhone */}
    <rect x="10" y="10" width="212" height="92" rx="14" fill="#6366f1" fillOpacity="0.12" stroke="#818cf8" strokeOpacity="0.45" />
    <text x="26" y="34" fill="currentColor" fontSize="11.5" fontWeight="700">🍎 iPhone / iPad (Safari)</text>
    <text x="26" y="56" fill="currentColor" opacity="0.82" fontSize="10">1. 點底部中央「分享」圖示 ⍐</text>
    <text x="26" y="74" fill="currentColor" opacity="0.82" fontSize="10">2. 滑動選「加入主畫面」➕</text>
    <text x="26" y="91" fill="currentColor" opacity="0.65" fontSize="9">桌面就會出現獨立「小家人」圖示</text>

    {/* Android */}
    <rect x="238" y="10" width="212" height="92" rx="14" fill="#10b981" fillOpacity="0.12" stroke="#34d399" strokeOpacity="0.45" />
    <text x="254" y="34" fill="currentColor" fontSize="11.5" fontWeight="700">🤖 Android (Chrome)</text>
    <text x="254" y="56" fill="currentColor" opacity="0.82" fontSize="10">1. 點右上角「⋮」選單（或安裝提示）</text>
    <text x="254" y="74" fill="currentColor" opacity="0.82" fontSize="10">2. 選「安裝應用程式」／加入主畫面</text>
    <text x="254" y="91" fill="currentColor" opacity="0.65" fontSize="9">全螢幕開啟，像原生 APP 一樣順手</text>
  </svg>
);

export const LocationIllustration: React.FC = () => (
  <svg viewBox="0 0 460 104" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="設定位置與在地查詢示意圖">
    <rect x="8" y="10" width="444" height="84" rx="14" fill="#10b981" fillOpacity="0.1" stroke="#34d399" strokeOpacity="0.4" />
    <circle cx="54" cy="52" r="24" fill="#10b981" fillOpacity="0.2" />
    <text x="54" y="59" textAnchor="middle" fontSize="24">📍</text>
    <text x="94" y="36" fill="currentColor" fontSize="12" fontWeight="700">設定所在地區 → 解鎖即時在地小幫手</text>
    <g transform="translate(94, 48)">
      <rect width="102" height="24" rx="12" fill="#10b981" fillOpacity="0.22" />
      <text x="51" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5">「這裡今天天氣？」</text>
      <rect x="110" y="0" width="112" height="24" rx="12" fill="#6366f1" fillOpacity="0.22" />
      <text x="166" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5">「附近推薦美食？」</text>
      <rect x="230" y="0" width="106" height="24" rx="12" fill="#a855f7" fillOpacity="0.22" />
      <text x="283" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5">「怎麼搭車去...？」</text>
    </g>
  </svg>
);

export const CookingGuardIllustration: React.FC = () => (
  <svg viewBox="0 0 460 128" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" role="img" aria-label="煮食看火守護整合示意圖">
    {/* Voice Trigger */}
    <rect x="8" y="14" width="128" height="44" rx="12" fill="#a855f7" fillOpacity="0.14" stroke="#c084fc" strokeOpacity="0.5" />
    <text x="72" y="33" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="700">🎙️ 一句話操控</text>
    <text x="72" y="48" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="8.5">「幫我燉肉 20 分鐘」</text>

    {/* One-tap Trigger */}
    <rect x="8" y="68" width="128" height="46" rx="12" fill="#10b981" fillOpacity="0.14" stroke="#34d399" strokeOpacity="0.5" />
    <text x="72" y="88" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="700">👆 大字按鈕啟動</text>
    <text x="72" y="103" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="8.5">煮湯 / 燉煮 / 燒水 / 炒菜</text>

    {/* Arrows to center */}
    <path d="M138 36L176 58" stroke="#c084fc" strokeWidth="1.8" strokeDasharray="4 3" />
    <path d="M138 91L176 70" stroke="#34d399" strokeWidth="1.8" strokeDasharray="4 3" />

    {/* Center Guard */}
    <rect x="176" y="20" width="120" height="88" rx="16" fill="#f59e0b" fillOpacity="0.16" stroke="#f59e0b" strokeWidth="1.5" />
    <text x="236" y="50" textAnchor="middle" fontSize="22">🔥</text>
    <text x="236" y="72" textAnchor="middle" fill="currentColor" fontSize="11" fontWeight="700">煮食看火守護</text>
    <text x="236" y="88" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="8.5">獨立設定・六語系</text>
    <text x="236" y="100" textAnchor="middle" fill="currentColor" opacity="0.72" fontSize="8.5">背景常駐倒數列</text>

    {/* Arrow right */}
    <path d="M298 64H324M324 64L318 58M324 64L318 70" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

    {/* Right: Alerts */}
    <rect x="328" y="14" width="124" height="100" rx="14" fill="#ef4444" fillOpacity="0.12" stroke="#f87171" strokeOpacity="0.5" />
    <text x="390" y="38" textAnchor="middle" fill="currentColor" fontSize="10.5" fontWeight="700">三層提醒保護</text>
    <text x="390" y="58" textAnchor="middle" fill="currentColor" opacity="0.82" fontSize="9">1. 家人真實錄音</text>
    <text x="390" y="75" textAnchor="middle" fill="currentColor" opacity="0.82" fontSize="9">2. 高鐵鐘琴+AI語音</text>
    <text x="390" y="92" textAnchor="middle" fill="currentColor" opacity="0.82" fontSize="9">3. GPS 離家／喊停</text>
    <text x="390" y="106" textAnchor="middle" fill="#ef4444" fontSize="8" fontWeight="700">警報防誤關二次確認</text>
  </svg>
);
