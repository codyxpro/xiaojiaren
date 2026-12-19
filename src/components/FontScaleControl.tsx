import React from 'react';
import { useApp } from '../contexts/AppContext';

export const MIN_FONT_SCALE = 100;
export const MAX_FONT_SCALE = 150;
export const FONT_SCALE_STEP = 10;

interface FontScaleControlProps {
  compact?: boolean;
}

/**
 * Stepper control for adjusting global app font size (A-  100%  A+).
 * Updates the root HTML font-size percentage so all Tailwind rem-based typography scales uniformly.
 */
const FontScaleControl: React.FC<FontScaleControlProps> = ({ compact = false }) => {
  const { settings, updateSettings } = useApp();
  const scale = Math.min(
    MAX_FONT_SCALE,
    Math.max(MIN_FONT_SCALE, Math.round((settings.fontScale || MIN_FONT_SCALE) / FONT_SCALE_STEP) * FONT_SCALE_STEP)
  );

  const canDecrease = scale > MIN_FONT_SCALE;
  const canIncrease = scale < MAX_FONT_SCALE;

  const setScale = (next: number) => {
    const clamped = Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, next));
    updateSettings({ fontScale: clamped });
  };

  return (
    <div
      className={`inline-flex items-center ${compact ? 'gap-2' : 'gap-3'}`}
      role="group"
      aria-label="字體尺寸調整"
    >
      <button
        type="button"
        onClick={() => setScale(scale - FONT_SCALE_STEP)}
        disabled={!canDecrease}
        aria-label="縮小字體"
        title={canDecrease ? `縮小字體至 ${scale - FONT_SCALE_STEP}%` : '已達最小字體 (100%)'}
        className={`${
          compact ? 'min-w-[36px] h-8 px-2 text-xs' : 'min-w-[44px] h-10 px-2.5 text-sm'
        } rounded-lg border font-bold tracking-tight transition-colors select-none ${
          canDecrease
            ? 'border-zinc-400 dark:border-zinc-500/80 bg-surface dark:bg-zinc-800/70 text-content hover:border-primary hover:bg-primary/10 active:scale-95'
            : 'border-zinc-300/70 dark:border-zinc-700/70 bg-background/40 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
        }`}
      >
        A-
      </button>

      <button
        type="button"
        onClick={() => setScale(MIN_FONT_SCALE)}
        aria-live="polite"
        aria-label={`目前字體大小 ${scale}%，點擊重設為 100%`}
        title={scale === MIN_FONT_SCALE ? '目前為標準字體大小 (100%)' : '點擊重設回 100%'}
        className={`${
          compact ? 'min-w-[42px] text-xs' : 'min-w-[52px] text-base'
        } font-medium tabular-nums text-center text-content/90 hover:text-primary transition-colors`}
      >
        {scale}%
      </button>

      <button
        type="button"
        onClick={() => setScale(scale + FONT_SCALE_STEP)}
        disabled={!canIncrease}
        aria-label="放大字體"
        title={canIncrease ? `放大字體至 ${scale + FONT_SCALE_STEP}%` : '已達最大字體 (150%)'}
        className={`${
          compact ? 'min-w-[36px] h-8 px-2 text-xs' : 'min-w-[44px] h-10 px-2.5 text-sm'
        } rounded-lg border font-bold tracking-tight transition-colors select-none ${
          canIncrease
            ? 'border-zinc-400 dark:border-zinc-500/80 bg-surface dark:bg-zinc-800/70 text-content hover:border-primary hover:bg-primary/10 active:scale-95'
            : 'border-zinc-300/70 dark:border-zinc-700/70 bg-background/40 dark:bg-zinc-900/40 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
        }`}
      >
        A+
      </button>
    </div>
  );
};

export default FontScaleControl;
