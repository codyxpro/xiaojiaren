import React, { useId } from 'react';

interface CookingFlameAnimationProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  active?: boolean;
  urgent?: boolean;
  statusLabel?: string;
  progressPercent?: number;
}

const SIZE_CLASSES: Record<NonNullable<CookingFlameAnimationProps['size']>, { box: string; svg: string }> = {
  sm: { box: 'w-24 h-20', svg: 'w-20 h-16' },
  md: { box: 'w-36 h-36', svg: 'w-32 h-24' },
  lg: { box: 'w-44 h-44 sm:w-48 sm:h-48', svg: 'w-36 h-28 sm:w-40 sm:h-32' },
  xl: { box: 'w-56 h-56', svg: 'w-44 h-36' },
};

const GAS_JETS: Array<{
  cx: number;
  cy: number;
  scaleX: number;
  scaleY: number;
  rotate: number;
  delay: string;
}> = [
  { cx: 44, cy: 84, scaleX: 0.72, scaleY: 0.76, rotate: -28, delay: '0s' },
  { cx: 56, cy: 78, scaleX: 0.86, scaleY: 0.94, rotate: -14, delay: '0.22s' },
  { cx: 70, cy: 75, scaleX: 1.0, scaleY: 1.08, rotate: -4, delay: '0.45s' },
  { cx: 90, cy: 74, scaleX: 1.12, scaleY: 1.18, rotate: 0, delay: '0.12s' },
  { cx: 110, cy: 75, scaleX: 1.0, scaleY: 1.08, rotate: 4, delay: '0.35s' },
  { cx: 124, cy: 78, scaleX: 0.86, scaleY: 0.94, rotate: 14, delay: '0.58s' },
  { cx: 136, cy: 84, scaleX: 0.72, scaleY: 0.76, rotate: 28, delay: '0.18s' },
];

const CookingFlameAnimation: React.FC<CookingFlameAnimationProps> = ({
  size = 'lg',
  active = true,
  urgent = false,
  statusLabel,
  progressPercent,
}) => {
  const uid = useId().replace(/:/g, '');
  const blueFlameGradId = `gasBlue-${uid}`;
  const coreFlameGradId = `gasCore-${uid}`;
  const tipFlameGradId = `gasTip-${uid}`;
  const stoveBodyGradId = `stoveBody-${uid}`;
  const burnerGradId = `burnerCap-${uid}`;
  const ringGradId = `ringGrad-${uid}`;

  const { box: containerClass, svg: svgClass } = SIZE_CLASSES[size];
  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const hasRing = typeof progressPercent === 'number' && Number.isFinite(progressPercent);
  const clampedPct = hasRing ? Math.min(100, Math.max(0, progressPercent)) : 100;
  const dashOffset = circumference * (1 - clampedPct / 100);

  return (
    <div
      className={`relative mx-auto flex items-center justify-center ${containerClass} select-none`}
      aria-hidden="true"
    >
      {/* Ambient Stove Glow */}
      <div
        className={`absolute inset-3 rounded-full blur-2xl transition-colors duration-500 ${
          urgent
            ? 'bg-gradient-to-t from-red-600/45 via-orange-500/35 to-transparent animate-flame-glow'
            : active
              ? 'bg-gradient-to-t from-sky-500/30 via-amber-500/25 to-transparent animate-flame-glow'
              : 'bg-gradient-to-t from-sky-500/15 via-purple-500/10 to-transparent'
        }`}
      />

      {/* Circular Countdown Progress Ring */}
      {hasRing && (
        <svg viewBox="0 0 192 192" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
          <defs>
            <linearGradient id={ringGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={urgent ? '#ef4444' : '#38bdf8'} />
              <stop offset="50%" stopColor={urgent ? '#f97316' : '#f59e0b'} />
              <stop offset="100%" stopColor={urgent ? '#facc15' : '#ef4444'} />
            </linearGradient>
          </defs>
          <circle
            cx="96"
            cy="96"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.12"
            strokeWidth="7"
          />
          <circle
            cx="96"
            cy="96"
            r={radius}
            fill="none"
            stroke={`url(#${ringGradId})`}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        </svg>
      )}

      {/* Gas Stove & Multi-Jet Animated Flame */}
      <svg
        viewBox="0 0 180 144"
        className={`relative ${svgClass} overflow-visible ${
          urgent
            ? 'drop-shadow-[0_6px_22px_rgba(239,68,68,0.5)]'
            : active
              ? 'drop-shadow-[0_6px_18px_rgba(14,165,233,0.32)]'
              : 'opacity-85'
        }`}
      >
        <defs>
          <linearGradient id={blueFlameGradId} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor={urgent ? '#ef4444' : '#fb923c'} />
            <stop offset="38%" stopColor={urgent ? '#f97316' : '#38bdf8'} />
            <stop offset="100%" stopColor={urgent ? '#b91c1c' : '#2563eb'} />
          </linearGradient>
          <linearGradient id={coreFlameGradId} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor={urgent ? '#fdba74' : '#bae6fd'} />
            <stop offset="100%" stopColor={urgent ? '#f97316' : '#60a5fa'} />
          </linearGradient>
          <linearGradient id={tipFlameGradId} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor={urgent ? '#dc2626' : '#f97316'} />
          </linearGradient>
          <linearGradient id={stoveBodyGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id={burnerGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>

        {/* Rising Heat Sparks & Gentle Steam Wisps */}
        {active && (
          <>
            <path
              d="M66 38 Q60 28 66 18"
              stroke={urgent ? '#fca5a5' : '#e0f2fe'}
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
              className="animate-steam-rise"
            />
            <path
              d="M90 32 Q96 22 90 10"
              stroke={urgent ? '#fed7aa' : '#e0f2fe'}
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              className="animate-steam-rise"
              style={{ animationDelay: '0.8s' }}
            />
            <path
              d="M114 38 Q120 28 114 18"
              stroke={urgent ? '#fca5a5' : '#e0f2fe'}
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
              className="animate-steam-rise"
              style={{ animationDelay: '1.5s' }}
            />
            <circle cx="76" cy="24" r="2.2" fill="#fde047" className="animate-flame-spark-1" />
            <circle cx="104" cy="20" r="2" fill={urgent ? '#ef4444' : '#fb923c'} className="animate-flame-spark-2" />
            <circle cx="90" cy="14" r="2" fill={urgent ? '#fde047' : '#7dd3fc'} className="animate-flame-spark-1" style={{ animationDelay: '0.45s' }} />
          </>
        )}

        {/* Stove Top Deck */}
        <path
          d="M16 114 L32 96 L148 96 L164 114 Z"
          fill={`url(#${stoveBodyGradId})`}
          stroke="#475569"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="16"
          y="114"
          width="148"
          height="18"
          rx="5"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="1.5"
        />

        {/* Stove Front Knob & Status LED */}
        <circle cx="140" cy="123" r="5.5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.4" />
        <line
          x1="140"
          y1="123"
          x2={active ? '143.5' : '140'}
          y2={active ? '119.5' : '117.5'}
          stroke={active ? '#fbbf24' : '#64748b'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle
          cx="38"
          cy="123"
          r="3"
          fill={urgent ? '#ef4444' : active ? '#22c55e' : '#64748b'}
          className={active ? 'animate-pulse' : ''}
        />
        {statusLabel && (
          <text x="46" y="126.5" fill="#cbd5e1" fontSize="8.2" fontWeight="700" fontFamily="sans-serif">
            {statusLabel.slice(0, 12)}
          </text>
        )}

        {/* Recessed Burner Pan */}
        <ellipse cx="90" cy="100" rx="54" ry="9" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />

        {/* Left & Right Cast-Iron Grates */}
        <path
          d="M34 100 L44 82 L60 82 L56 88 L48 88 L42 100 Z"
          fill="#475569"
          stroke="#64748b"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path
          d="M146 100 L136 82 L120 82 L124 88 L132 88 L138 100 Z"
          fill="#475569"
          stroke="#64748b"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Ring of Animated Gas Jets */}
        {active ? (
          GAS_JETS.map((jet, idx) => (
            <g
              key={idx}
              transform={`translate(${jet.cx}, ${jet.cy}) rotate(${jet.rotate}) scale(${jet.scaleX}, ${jet.scaleY})`}
            >
              <g
                className={urgent ? 'animate-flame-flicker-fast' : 'animate-flame-flicker'}
                style={{ animationDelay: jet.delay }}
              >
                <path
                  d="M0 -42 C8 -26, 13 -12, 10 0 C7 7, -7 7, -10 0 C-13 -12, -8 -26, 0 -42 Z"
                  fill={`url(#${blueFlameGradId})`}
                />
                <path
                  d="M0 -44 C4 -34, 6 -27, 4 -21 C2 -18, -2 -18, -4 -21 C-6 -27, -4 -34, 0 -44 Z"
                  fill={`url(#${tipFlameGradId})`}
                  opacity="0.92"
                />
                <path
                  className="animate-flame-core"
                  style={{ animationDelay: jet.delay }}
                  d="M0 -24 C4 -14, 6 -6, 4 0 C2 3, -2 3, -4 0 C-6 -6, -4 -14, 0 -24 Z"
                  fill={`url(#${coreFlameGradId})`}
                />
              </g>
            </g>
          ))
        ) : (
          /* Gentle low pilot flames when idle */
          GAS_JETS.filter((_, idx) => idx % 2 === 1).map((jet, idx) => (
            <g
              key={idx}
              transform={`translate(${jet.cx}, ${jet.cy + 4}) rotate(${jet.rotate}) scale(${jet.scaleX * 0.45}, ${jet.scaleY * 0.35})`}
              opacity="0.7"
            >
              <path
                d="M0 -34 C8 -22, 12 -10, 9 0 C6 6, -6 6, -9 0 C-12 -10, -8 -22, 0 -34 Z"
                fill="#38bdf8"
                className="animate-flame-core"
                style={{ animationDelay: jet.delay }}
              />
            </g>
          ))
        )}

        {/* Gas Burner Crown & Cap */}
        <ellipse cx="90" cy="95" rx="34" ry="7.5" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
        <path
          d="M58 94 C58 88, 122 88, 122 94 L126 98 C126 103, 54 103, 54 98 Z"
          fill={`url(#${burnerGradId})`}
          stroke="#94a3b8"
          strokeWidth="1"
        />
        <ellipse cx="90" cy="90" rx="28" ry="4.5" fill="#475569" stroke="#94a3b8" strokeWidth="0.9" />
      </svg>
    </div>
  );
};

export default CookingFlameAnimation;
