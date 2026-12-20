import React, { useEffect, useRef, useState } from 'react';

interface MicWaveformBarProps {
  analyser: AnalyserNode | null;
  isActive: boolean;
  micPassingRef?: React.MutableRefObject<boolean>;
  accent?: 'purple' | 'emerald';
  compact?: boolean;
}

/**
 * Live 60fps microphone waveform bar visualizer powered by Web Audio AnalyserNode.
 * Displays raw microphone input levels so users can immediately confirm pickup.
 */
const MicWaveformBar: React.FC<MicWaveformBarProps> = ({
  analyser,
  isActive,
  micPassingRef,
  accent = 'purple',
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasSignal, setHasSignal] = useState(false);
  const [flatlineHint, setFlatlineHint] = useState(false);

  useEffect(() => {
    if (!isActive || !analyser) {
      setHasSignal(false);
      setFlatlineHint(false);
      return;
    }

    const canvas = canvasRef.current;
    if (!ctxAvailable(canvas)) return;
    const ctx = canvas!.getContext('2d')!;
    const bufferLength = analyser.fftSize;
    const timeData = new Uint8Array(bufferLength);
    const barCount = compact ? 28 : 36;
    const smoothedBars = new Float32Array(barCount);

    let rafId = 0;
    let lastNonZeroAt = Date.now();
    let prevHasSignal = false;
    let prevFlatline = false;

    const palette =
      accent === 'emerald'
        ? { activeStart: '#10b981', activeEnd: '#34d399', idle: 'rgba(16, 185, 129, 0.25)' }
        : { activeStart: '#a855f7', activeEnd: '#ec4899', idle: 'rgba(168, 85, 247, 0.28)' };

    const draw = () => {
      const width = canvas!.width;
      const height = canvas!.height;
      ctx.clearRect(0, 0, width, height);

      analyser.getByteTimeDomainData(timeData);

      // Compute peak & RMS from raw time-domain samples (center = 128)
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < bufferLength; i++) {
        const centered = (timeData[i] - 128) / 128;
        sumSq += centered * centered;
        const abs = Math.abs(centered);
        if (abs > peak) peak = abs;
      }
      const rms = Math.sqrt(sumSq / bufferLength);
      const now = Date.now();

      if (rms > 0.0012 || peak > 0.004) {
        lastNonZeroAt = now;
      }

      // Reflect actual mic gate status when provided so users know voice is truly being sent
      const passing = micPassingRef ? Boolean(micPassingRef.current) : rms > 0.004;
      if (passing !== prevHasSignal) {
        prevHasSignal = passing;
        setHasSignal(passing);
      }

      const isFlatline = now - lastNonZeroAt > 4000;
      if (isFlatline !== prevFlatline) {
        prevFlatline = isFlatline;
        setFlatlineHint(isFlatline);
      }

      const gap = 3;
      const totalGap = gap * (barCount - 1);
      const barWidth = Math.max(2, (width - totalGap) / barCount);
      const step = Math.max(1, Math.floor(bufferLength / barCount));
      const midY = height / 2;

      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, palette.activeStart);
      grad.addColorStop(1, palette.activeEnd);

      for (let i = 0; i < barCount; i++) {
        let localPeak = 0;
        const baseIdx = i * step;
        for (let j = 0; j < step && baseIdx + j < bufferLength; j++) {
          const val = Math.abs((timeData[baseIdx + j] - 128) / 128);
          if (val > localPeak) localPeak = val;
        }

        // Gentle boost so normal speaking voice fills the waveform comfortably
        const targetNorm = Math.min(1, Math.pow(localPeak * 4.5, 0.78));
        smoothedBars[i] = smoothedBars[i] * 0.62 + targetNorm * 0.38;

        const barHeight = Math.max(3, smoothedBars[i] * (height - 4));
        const x = i * (barWidth + gap);
        const y = midY - barHeight / 2;

        ctx.fillStyle = passing || smoothedBars[i] > 0.09 ? grad : palette.idle;
        ctx.beginPath();
        const radius = Math.min(barWidth / 2, barHeight / 2);
        ctx.roundRect(x, y, barWidth, barHeight, radius);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analyser, isActive, micPassingRef, accent, compact]);

  if (!isActive) return null;

  return (
    <div
      className={`flex flex-col gap-1 ${compact ? 'w-auto items-start px-0 shrink-0' : 'w-full items-center px-4 sm:px-6 pt-2.5'}`}
      aria-live="polite"
    >
      <div
        className={`${compact ? 'w-[146px] sm:w-[230px] rounded-full px-2 py-0.5 sm:px-2.5 sm:py-1 gap-1.5 sm:gap-2' : 'w-full max-w-md rounded-xl px-3 py-1.5 gap-2.5'} border flex items-center backdrop-blur-sm transition-colors ${
          hasSignal
            ? accent === 'emerald'
              ? 'bg-emerald-500/12 border-emerald-500/40'
              : 'bg-purple-500/12 border-purple-500/40'
            : 'bg-background/60 dark:bg-zinc-900/65 border-zinc-300/70 dark:border-zinc-700/70'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
            hasSignal
              ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
              : flatlineHint
                ? 'bg-amber-400 animate-pulse'
                : 'bg-zinc-400 dark:bg-zinc-500'
          }`}
        />
        <canvas
          ref={canvasRef}
          width={compact ? 150 : 280}
          height={compact ? 18 : 30}
          className={`flex-1 min-w-0 ${compact ? 'h-[16px] sm:h-[18px]' : 'h-[26px]'}`}
          aria-label="即時麥克風收音音波"
        />
        <span className="text-xs font-medium shrink-0 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
          {compact ? (
            <>
              <span className="sm:hidden">{hasSignal ? '收音' : flatlineHint ? '無訊號' : '待機'}</span>
              <span className="hidden sm:inline">{hasSignal ? '收音正常' : flatlineHint ? '無麥克風訊號' : '待機收音中'}</span>
            </>
          ) : (
            hasSignal ? '收音正常' : flatlineHint ? '無麥克風訊號' : '待機收音中'
          )}
        </span>
      </div>
      {flatlineHint && (
        <p className="text-xs text-amber-600 dark:text-amber-300 text-center leading-tight">
          未偵測到麥克風音量，請確認裝置未靜音或切換「設定 → 麥克風輸入裝置」
        </p>
      )}
    </div>
  );
};

function ctxAvailable(canvas: HTMLCanvasElement | null): boolean {
  return Boolean(canvas && canvas.getContext('2d'));
}

export default MicWaveformBar;
