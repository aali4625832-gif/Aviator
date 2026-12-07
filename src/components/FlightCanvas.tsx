import React, { useEffect, useRef } from 'react';
import { CashoutToast, FlightPhase } from '../types/aviator';

interface FlightCanvasProps {
  phase: FlightPhase;
  multiplier: number;
  elapsedFlightSec: number;
  crashElapsedSec: number;
  countdownSec: number;
  totalCountdownSec: number;
  roundId: number;
  toasts: CashoutToast[];
}

function drawAviatorPlane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  propPhase: number,
  scale = 1
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.scale(scale, scale);

  const red = '#EF4444';
  const darkRed = '#B91C1C';
  const darkCutout = '#0B0E14';

  // Tail fin
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-34, -2);
  ctx.lineTo(-42, -20);
  ctx.lineTo(-28, -20);
  ctx.lineTo(-18, -4);
  ctx.closePath();
  ctx.fill();

  // Rear tail wheel
  ctx.strokeStyle = red;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-30, 3);
  ctx.lineTo(-33, 9);
  ctx.stroke();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.arc(-33, 10, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Main landing gear struts & front wheel
  ctx.strokeStyle = red;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(6, 7);
  ctx.lineTo(13, 19);
  ctx.moveTo(16, 6);
  ctx.lineTo(13, 19);
  ctx.stroke();

  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.arc(13, 20, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = darkCutout;
  ctx.beginPath();
  ctx.arc(13, 20, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Main fuselage
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.quadraticCurveTo(-20, -10, 12, -10);
  ctx.quadraticCurveTo(28, -9, 32, -1);
  ctx.quadraticCurveTo(30, 8, 12, 9);
  ctx.quadraticCurveTo(-18, 9, -36, 0);
  ctx.closePath();
  ctx.fill();

  // Cockpit cutout & windshield
  ctx.fillStyle = darkCutout;
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(2, -15, 11, -8);
  ctx.closePath();
  ctx.fill();

  // Racing cutout stripe on fuselage
  ctx.fillStyle = darkCutout;
  ctx.beginPath();
  ctx.moveTo(-24, -1);
  ctx.lineTo(18, -2);
  ctx.lineTo(17, 1.2);
  ctx.lineTo(-22, 1.5);
  ctx.closePath();
  ctx.fill();

  // Upper biplane wing
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-8, -19);
  ctx.lineTo(20, -19);
  ctx.lineTo(24, -14);
  ctx.lineTo(-4, -14);
  ctx.closePath();
  ctx.fill();

  // Biplane wing struts
  ctx.strokeStyle = darkRed;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-2, -14);
  ctx.lineTo(-5, -5);
  ctx.moveTo(16, -14);
  ctx.lineTo(13, -5);
  ctx.stroke();

  // Lower wing
  ctx.fillStyle = '#F87171';
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  ctx.lineTo(16, 3);
  ctx.lineTo(10, 11);
  ctx.lineTo(-11, 9);
  ctx.closePath();
  ctx.fill();

  // Nose spinner cone
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(32, -3.5);
  ctx.lineTo(39, 0);
  ctx.lineTo(32, 3.5);
  ctx.closePath();
  ctx.fill();

  // Spinning red propeller blur + blade
  const blade = Math.cos(propPhase);
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(35, 0, 2.2, 19, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FCA5A5';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(35, -18 * blade);
  ctx.lineTo(35, 18 * blade);
  ctx.stroke();

  ctx.restore();
}

export const FlightCanvas: React.FC<FlightCanvasProps> = ({
  phase,
  multiplier,
  elapsedFlightSec,
  crashElapsedSec,
  countdownSec,
  totalCountdownSec,
  toasts,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const crashStartTimeRef = useRef<number | null>(null);
  const stateRef = useRef({
    phase,
    multiplier,
    elapsedFlightSec,
    crashElapsedSec,
    countdownSec,
  });

  stateRef.current = {
    phase,
    multiplier,
    elapsedFlightSec,
    crashElapsedSec,
    countdownSec,
  };

  useEffect(() => {
    if (phase === 'CRASHED') {
      crashStartTimeRef.current = performance.now();
    } else {
      crashStartTimeRef.current = null;
    }
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let animId = 0;
    let width = container.clientWidth;
    let height = container.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!container || !canvas) return;
      width = container.clientWidth;
      height = container.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const render = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const {
        phase: curPhase,
        multiplier: curMult,
        elapsedFlightSec: curElapsed,
        crashElapsedSec: curCrashElapsed,
      } = stateRef.current;

      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 10 || height <= 10) {
        animId = requestAnimationFrame(render);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const padLeft = width < 640 ? 22 : 28;
      const padBottom = width < 640 ? 22 : 26;
      const originX = padLeft;
      const originY = Math.max(40, height - padBottom);
      const plotW = Math.max(120, width - padLeft - 16);
      const plotH = Math.max(120, height - padBottom - 16);

      // 1. Deep charcoal base
      ctx.fillStyle = '#090B10';
      ctx.fillRect(0, 0, width, height);

      // 2. Rotating sunburst beams from bottom-left origin
      ctx.save();
      ctx.beginPath();
      ctx.rect(originX, 0, width - originX, originY);
      ctx.clip();

      const beamCount = 24;
      const sunSpin = now * 0.00004;
      const maxRadius = Math.hypot(width, height) * 1.2;
      for (let i = 0; i < beamCount; i += 2) {
        const a1 = sunSpin + (i * Math.PI * 2) / beamCount;
        const a2 = a1 + Math.PI / beamCount;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(originX + Math.cos(a1) * maxRadius, originY + Math.sin(a1) * maxRadius);
        ctx.lineTo(originX + Math.cos(a2) * maxRadius, originY + Math.sin(a2) * maxRadius);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. Ambient radial glow during active flight (matches green->purple->magenta tiers)
      if (curPhase === 'FLYING') {
        const glowColor =
          curMult >= 10
            ? 'rgba(219, 39, 119, 0.34)'
            : curMult >= 2
            ? 'rgba(124, 58, 237, 0.34)'
            : 'rgba(22, 163, 74, 0.36)';
        const glowGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.45,
          10,
          width * 0.5,
          height * 0.45,
          Math.max(width, height) * 0.46
        );
        glowGrad.addColorStop(0, glowColor);
        glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 4. Clean axis hairlines + scrolling blue/white dots (no text clutter)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(originX, 8);
      ctx.lineTo(originX, originY);
      ctx.lineTo(width - 8, originY);
      ctx.stroke();

      const scrollOffset = curPhase === 'FLYING' ? curElapsed * 28 : 0;

      // Left axis blue dots
      const yDotSpacing = 44;
      const yShift = scrollOffset % yDotSpacing;
      ctx.fillStyle = '#38BDF8';
      for (let py = 18 + yShift; py < originY - 8; py += yDotSpacing) {
        ctx.beginPath();
        ctx.arc(originX * 0.5, py, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bottom axis subtle dots
      const xDotSpacing = 56;
      const xShift = scrollOffset % xDotSpacing;
      ctx.fillStyle = 'rgba(203, 213, 225, 0.42)';
      for (let px = width - 24 - xShift; px > originX + 12; px -= xDotSpacing) {
        ctx.beginPath();
        ctx.arc(px, originY + padBottom * 0.5, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Flight curve & aircraft
      if (curPhase === 'FLYING') {
        const t = Number.isFinite(curElapsed) ? Math.max(0, curElapsed) : 0;
        const baseProgress = Math.max(0, 1 - Math.exp(-t / 4.2));
        const cruiseWaveX = t > 2 ? Math.sin(t * 1.15) * 0.03 * Math.min(1, (t - 2) / 4) : 0;
        const cruiseWaveY = t > 2 ? Math.sin(t * 1.8) * 0.045 * Math.min(1, (t - 2) / 4) : 0;

        const targetX = originX + plotW * (0.06 + 0.72 * baseProgress + cruiseWaveX);
        const targetY = originY - plotH * (0.05 + 0.72 * Math.pow(baseProgress, 1.18) + cruiseWaveY);

        const cpX = originX + (targetX - originX) * 0.58;
        const cpY = originY - (originY - targetY) * 0.14;

        // Sharp vertical cutoff fill under the crimson trajectory
        const areaGrad = ctx.createLinearGradient(0, targetY, 0, originY);
        areaGrad.addColorStop(0, 'rgba(239, 68, 68, 0.48)');
        areaGrad.addColorStop(0.7, 'rgba(225, 29, 72, 0.22)');
        areaGrad.addColorStop(1, 'rgba(225, 29, 72, 0.08)');

        ctx.fillStyle = areaGrad;
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.quadraticCurveTo(cpX, cpY, targetX, targetY);
        ctx.lineTo(targetX, originY);
        ctx.closePath();
        ctx.fill();

        // Crisp glowing red curve stroke
        ctx.save();
        ctx.shadowColor = 'rgba(239, 68, 68, 0.75)';
        ctx.shadowBlur = 10;
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.quadraticCurveTo(cpX, cpY, targetX, targetY);
        ctx.stroke();
        ctx.restore();

        const angle = Math.max(-0.46, Math.min(-0.12, Math.atan2(targetY - cpY, targetX - cpX)));
        const planeScale = width < 640 ? 0.86 : 1.08;
        drawAviatorPlane(ctx, targetX + 18, targetY - 10, angle, now * 0.036, planeScale);
      } else if (curPhase === 'CRASHED') {
        // Plane blasts away top-right and curve clears immediately (matching video 00:15)
        const rawCrashT = Number.isFinite(curCrashElapsed) ? Math.max(0, curCrashElapsed) : 0;
        const baseProgress = Math.max(0, 1 - Math.exp(-rawCrashT / 4.2));
        const startX = originX + plotW * (0.06 + 0.72 * baseProgress);
        const startY = originY - plotH * (0.05 + 0.72 * Math.pow(baseProgress, 1.18));

        const flyT = crashStartTimeRef.current
          ? Math.max(0, (now - crashStartTimeRef.current) / 1000)
          : 0;

        if (flyT < 0.7) {
          const dist = Math.pow(flyT, 1.25) * 1400;
          const px = startX + 18 + Math.cos(-0.42) * dist;
          const py = startY - 10 + Math.sin(-0.42) * dist;
          if (px < width + 120 && py > -120) {
            const planeScale = width < 640 ? 0.86 : 1.08;
            drawAviatorPlane(ctx, px, py, -0.42, now * 0.04, planeScale);
          }
        }
      } else {
        // WAITING phase: plane sits neatly at bottom-left corner with spinning propeller
        const planeScale = width < 640 ? 0.86 : 1.05;
        drawAviatorPlane(ctx, originX + 46, originY - 26, -0.1, now * 0.025, planeScale);
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, []);

  const progressPct = Math.max(0, Math.min(100, (countdownSec / totalCountdownSec) * 100));

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[230px] sm:h-[280px] lg:h-[320px] rounded-xl overflow-hidden border border-white/10 bg-[#090B10]"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Cashout celebration toasts */}
      <div className="pointer-events-none absolute top-3.5 right-4 flex flex-col items-end gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-emerald-950/90 border border-emerald-500/40 text-emerald-100 shadow-lg backdrop-blur-sm"
          >
            <span className="text-xs font-medium text-emerald-300">
              Bet {toast.slotId} cashed out
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-white">
              {toast.multiplier.toFixed(2)}x
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-emerald-400">
              +₹{toast.payout.toFixed(2)}
            </span>
          </div>
        ))}
      </div>

      {/* Center Readout Overlay matching reference video */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        {phase === 'WAITING' && (
          <div className="flex flex-col items-center max-w-xs w-full">
            {/* Spinning Crimson Propeller Icon */}
            <svg
              viewBox="0 0 80 80"
              className="w-12 h-12 sm:w-16 sm:h-16 mb-2 text-rose-500 animate-spin"
              style={{ animationDuration: '1.1s' }}
              fill="none"
            >
              <path
                d="M18 22C24 14 32 10 40 10M62 58C56 66 48 70 40 70"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.7"
              />
              <path
                d="M25 28C29 22 34 19 40 19M55 52C51 58 46 61 40 61"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.45"
              />
              <path
                d="M40 35C44 21 47 11 40 11C33 11 36 21 40 35ZM40 45C36 59 33 69 40 69C47 69 44 59 40 45Z"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <circle cx="40" cy="40" r="4.5" stroke="currentColor" strokeWidth="2.8" fill="#090B10" />
            </svg>

            <div className="text-sm sm:text-base font-medium tracking-wide text-slate-100 uppercase mb-3">
              Waiting for next round
            </div>

            <div className="w-40 sm:w-48 h-1.5 rounded-full bg-rose-950/60 overflow-hidden">
              <div
                className="h-full bg-rose-500 rounded-full transition-[width] duration-75 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {phase === 'FLYING' && (
          <div className="flex flex-col items-center">
            <div
              className="font-extrabold tracking-tight tabular-nums leading-none text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)]"
              style={{ fontSize: 'clamp(3.25rem, 6.5vw, 5rem)' }}
            >
              {multiplier.toFixed(2)}x
            </div>
          </div>
        )}

        {phase === 'CRASHED' && (
          <div className="flex flex-col items-center">
            <div className="text-lg sm:text-xl font-medium tracking-wide text-slate-200 uppercase mb-1.5">
              Flew Away!
            </div>
            <div
              className="font-extrabold tracking-tight tabular-nums leading-none text-rose-500 drop-shadow-[0_4px_24px_rgba(239,68,68,0.35)]"
              style={{ fontSize: 'clamp(3.25rem, 6.5vw, 5rem)' }}
            >
              {multiplier.toFixed(2)}x
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
