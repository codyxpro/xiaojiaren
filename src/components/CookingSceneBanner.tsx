import React, { useId } from 'react';
import type { CookTaskId } from '../contexts/CookingGuardContext';
import soupImg from '../assets/cooking/soup.webp';
import stewImg from '../assets/cooking/stew.webp';
import boilImg from '../assets/cooking/boil.webp';
import fryImg from '../assets/cooking/fry.webp';

interface CookingSceneBannerProps {
  taskId: CookTaskId;
  active?: boolean;
  urgent?: boolean;
  progressPercent?: number;
  badgeText?: string;
  compact?: boolean;
  altLabel?: string;
}

interface SceneConfig {
  src: string;
  burnerLeftPct: number;
  burnerTopPct: number;
  burnerWidthPct: number;
  steamLeftPct: number;
  steamTopPct: number;
  steamWidthPct: number;
  isSpout?: boolean;
}

const SCENES: Record<CookTaskId, SceneConfig> = {
  soup: {
    src: soupImg,
    burnerLeftPct: 50,
    burnerTopPct: 80.5,
    burnerWidthPct: 19,
    steamLeftPct: 50,
    steamTopPct: 30,
    steamWidthPct: 24,
  },
  stew: {
    src: stewImg,
    burnerLeftPct: 50,
    burnerTopPct: 80.5,
    burnerWidthPct: 19,
    steamLeftPct: 50,
    steamTopPct: 29,
    steamWidthPct: 22,
  },
  boil: {
    src: boilImg,
    burnerLeftPct: 50,
    burnerTopPct: 82,
    burnerWidthPct: 16.5,
    steamLeftPct: 65,
    steamTopPct: 40,
    steamWidthPct: 10,
    isSpout: true,
  },
  fry: {
    src: fryImg,
    burnerLeftPct: 50,
    burnerTopPct: 79.5,
    burnerWidthPct: 19,
    steamLeftPct: 49,
    steamTopPct: 40,
    steamWidthPct: 24,
  },
};

// 13 realistic gas jets arranged around a 3D elliptical burner rim
const RING_JETS = [
  { x: 16, y: 61, rot: -42, sx: 0.72, sy: 0.72, delay: '0.05s' },
  { x: 24, y: 67, rot: -32, sx: 0.85, sy: 0.88, delay: '0.28s' },
  { x: 35, y: 71, rot: -20, sx: 0.96, sy: 1.02, delay: '0.14s' },
  { x: 47, y: 74, rot: -10, sx: 1.04, sy: 1.12, delay: '0.42s' },
  { x: 60, y: 75, rot: -3, sx: 1.08, sy: 1.16, delay: '0.18s' },
  { x: 74, y: 76, rot: 0, sx: 1.1, sy: 1.2, delay: '0.35s' },
  { x: 88, y: 75, rot: 3, sx: 1.08, sy: 1.16, delay: '0.09s' },
  { x: 101, y: 74, rot: 10, sx: 1.04, sy: 1.12, delay: '0.48s' },
  { x: 113, y: 71, rot: 20, sx: 0.96, sy: 1.02, delay: '0.24s' },
  { x: 124, y: 67, rot: 32, sx: 0.85, sy: 0.88, delay: '0.39s' },
  { x: 132, y: 61, rot: 42, sx: 0.72, sy: 0.72, delay: '0.12s' },
];

const CookingSceneBanner: React.FC<CookingSceneBannerProps> = ({
  taskId,
  active = false,
  urgent = false,
  progressPercent,
  badgeText,
  compact = false,
  altLabel,
}) => {
  const uid = useId().replace(/:/g, '');
  const scene = SCENES[taskId] || SCENES.soup;
  const outerGradId = `bannerFlameOuter-${uid}`;
  const innerGradId = `bannerFlameInner-${uid}`;
  const rimGlowId = `bannerRimGlow-${uid}`;
  const hasProgress = typeof progressPercent === 'number' && Number.isFinite(progressPercent);
  const clampedPct = hasProgress ? Math.min(100, Math.max(0, progressPercent)) : 0;

  return (
    <div
      className={`relative w-full aspect-[1024/403] rounded-2xl overflow-hidden shadow-lg select-none border transition-all duration-500 ${
        urgent
          ? 'border-red-500/80 shadow-red-500/30 ring-2 ring-red-500/40'
          : active
            ? 'border-amber-500/60 shadow-amber-500/20'
            : 'border-amber-500/25 shadow-black/30'
      }`}
    >
      {/* Crossfading photorealistic Taiwanese home cooking scenes */}
      {(Object.keys(SCENES) as CookTaskId[]).map((id) => (
        <img
          key={id}
          src={SCENES[id].src}
          alt={id === taskId ? altLabel || '小灶神料理爐火情境' : ''}
          aria-hidden={id !== taskId}
          draggable={false}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            id === taskId ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
      ))}

      {/* Subtle warm edge vignette so banner melts cleanly into dark/light app themes */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(to bottom, rgba(12,10,20,0.22) 0%, rgba(12,10,20,0) 24%, rgba(12,10,20,0) 76%, rgba(12,10,20,0.38) 100%)',
        }}
      />

      {/* Ambient burner light reflection onto the cast-iron grate & pot underside */}
      <div
        aria-hidden="true"
        className={`absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-full blur-md sm:blur-lg mix-blend-screen transition-all duration-500 ${
          active ? 'animate-flame-glow' : 'opacity-70'
        }`}
        style={{
          left: `${scene.burnerLeftPct}%`,
          top: `${scene.burnerTopPct - 2}%`,
          width: `${scene.burnerWidthPct * (active ? 1.55 : 1.15)}%`,
          height: `${active ? 22 : 14}%`,
          background: urgent
            ? 'radial-gradient(ellipse at center, rgba(255,145,45,0.88) 0%, rgba(239,68,68,0.52) 48%, transparent 78%)'
            : active
              ? 'radial-gradient(ellipse at center, rgba(96,215,255,0.85) 0%, rgba(56,189,248,0.48) 46%, rgba(245,158,11,0.12) 68%, transparent 80%)'
              : 'radial-gradient(ellipse at center, rgba(56,189,248,0.55) 0%, rgba(37,99,235,0.22) 55%, transparent 78%)',
        }}
      />

      {/* Live 3D elliptical ring of dynamic gas jets right on the burner cap */}
      <svg
        viewBox="0 0 148 92"
        aria-hidden="true"
        className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 mix-blend-screen overflow-visible"
        style={{
          left: `${scene.burnerLeftPct}%`,
          top: `${scene.burnerTopPct - (active ? 1.5 : 0.4)}%`,
          width: `${scene.burnerWidthPct}%`,
          height: '28%',
        }}
      >
        <defs>
          <linearGradient id={outerGradId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={urgent ? '#dc2626' : '#1d4ed8'} />
            <stop offset="52%" stopColor={urgent ? '#f97316' : '#0ea5e9'} />
            <stop offset="100%" stopColor={urgent ? '#fde047' : '#a5f3fc'} />
          </linearGradient>
          <linearGradient id={innerGradId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={urgent ? '#fef08a' : '#e0f2fe'} />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
          <radialGradient id={rimGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={urgent ? '#fb923c' : '#38bdf8'} stopOpacity="0.95" />
            <stop offset="70%" stopColor={urgent ? '#ef4444' : '#2563eb'} stopOpacity="0.35" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Base incandescent gas ring */}
        <ellipse
          cx="74"
          cy="68"
          rx={active ? 58 : 48}
          ry={active ? 11 : 7}
          fill={`url(#${rimGlowId})`}
          className={active ? 'animate-flame-glow' : ''}
        />

        {/* Individual licking gas jets */}
        <g>
          {RING_JETS.map((jet, idx) => {
            const stateScaleY = urgent ? 1.18 : active ? 0.96 : 0.52;
            const stateScaleX = urgent ? 1.15 : active ? 1.0 : 0.78;
            return (
              <g
                key={idx}
                transform={`translate(${jet.x} ${jet.y}) rotate(${jet.rot}) scale(${jet.sx * stateScaleX} ${jet.sy * stateScaleY})`}
              >
                <g
                  className={urgent ? 'animate-flame-flicker-fast' : 'animate-flame-flicker'}
                  style={{ animationDelay: jet.delay }}
                >
                  {/* Outer flame tongue */}
                  <path
                    d="M -6 0 C -9 -14, -4 -28, 0 -38 C 4 -28, 9 -14, 6 0 C 3 4, -3 4, -6 0 Z"
                    fill={`url(#${outerGradId})`}
                    opacity={active ? 0.96 : 0.82}
                  />
                  {/* Hot bright inner core */}
                  <path
                    d="M -2.7 0 C -4 -9, -1.8 -17, 0 -22 C 1.8 -17, 4 -9, 2.7 0 Z"
                    fill={`url(#${innerGradId})`}
                    className="animate-flame-core"
                    style={{ animationDelay: jet.delay }}
                  />
                </g>
              </g>
            );
          })}
        </g>

        {/* Tiny dancing ember sparks when active or urgent */}
        {active && (
          <g>
            <circle
              cx="38"
              cy="46"
              r={urgent ? 2.4 : 1.7}
              fill={urgent ? '#fde047' : '#bae6fd'}
              className="animate-flame-spark-1"
            />
            <circle
              cx="112"
              cy="48"
              r={urgent ? 2.6 : 1.8}
              fill={urgent ? '#fb923c' : '#7dd3fc'}
              className="animate-flame-spark-2"
            />
          </g>
        )}
      </svg>

      {/* Soft rising steam wisps above the pot / kettle spout / skillet */}
      <div
        aria-hidden="true"
        className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 overflow-visible"
        style={{
          left: `${scene.steamLeftPct}%`,
          top: `${scene.steamTopPct}%`,
          width: `${scene.steamWidthPct}%`,
          height: scene.isSpout ? '32%' : '36%',
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`absolute bottom-0 rounded-full blur-md sm:blur-lg ${
              urgent ? 'animate-steam-plume-fast' : 'animate-steam-plume'
            }`}
            style={{
              left: `${scene.isSpout ? 45 + i * 8 : 30 + i * 20}%`,
              width: scene.isSpout ? '52%' : '38%',
              height: '62%',
              background: urgent
                ? 'radial-gradient(circle, rgba(255,245,235,0.68) 0%, rgba(255,220,200,0.22) 55%, transparent 78%)'
                : 'radial-gradient(circle, rgba(255,255,255,0.55) 0%, rgba(255,250,240,0.18) 55%, transparent 78%)',
              animationDelay: `${i * (urgent ? 0.65 : 1.05)}s`,
              opacity: active ? 1 : 0.65,
            }}
          />
        ))}
      </div>

      {/* Subtle status badge pill (top-left) */}
      {badgeText && !compact && (
        <div
          className={`absolute top-2 left-2.5 px-2.5 py-0.5 rounded-full text-[0.6875rem] sm:text-xs font-bold backdrop-blur-md border flex items-center gap-1.5 shadow-sm ${
            urgent
              ? 'bg-red-600/80 border-red-300/60 text-white animate-pulse'
              : active
                ? 'bg-black/55 border-amber-400/60 text-amber-200'
                : 'bg-black/45 border-white/20 text-white/90'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              urgent ? 'bg-yellow-200' : active ? 'bg-sky-300 animate-pulse' : 'bg-sky-400/85'
            }`}
          />
          <span>{badgeText}</span>
        </div>
      )}

      {/* Optional countdown progress strip along bottom border when running */}
      {active && hasProgress && (
        <div className="absolute bottom-0 inset-x-0 h-1 sm:h-1.5 bg-black/45">
          <div
            className={`h-full transition-all duration-1000 ${
              urgent
                ? 'bg-gradient-to-r from-red-500 via-orange-400 to-yellow-300'
                : 'bg-gradient-to-r from-sky-400 via-amber-400 to-orange-500'
            }`}
            style={{ width: `${clampedPct}%` }}
          />
        </div>
      )}
    </div>
  );
};

export default CookingSceneBanner;
