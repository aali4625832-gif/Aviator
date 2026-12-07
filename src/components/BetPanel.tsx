import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { BetSlotState, FlightPhase } from '../types/aviator';

interface BetPanelProps {
  slot: BetSlotState;
  phase: FlightPhase;
  multiplier: number;
  balance: number;
  onUpdateSlot: (slotId: 1 | 2, patch: Partial<BetSlotState>) => void;
  onPlaceOrQueueBet: (slotId: 1 | 2) => void;
  onCancelBet: (slotId: 1 | 2) => void;
  onCashOut: (slotId: 1 | 2) => void;
}

const PRESET_AMOUNTS = [10, 50, 100, 500];

export const BetPanel: React.FC<BetPanelProps> = ({
  slot,
  phase,
  multiplier,
  balance,
  onUpdateSlot,
  onPlaceOrQueueBet,
  onCancelBet,
  onCashOut,
}) => {
  const isLocked = slot.status === 'queued' || slot.status === 'active';
  const livePayout = slot.activeStake * multiplier;
  const [inputText, setInputText] = useState(slot.stake.toFixed(2));
  const [isEditing, setIsEditing] = useState(false);
  const [autoText, setAutoText] = useState(slot.autoCashOutAt.toFixed(2));
  const [isEditingAuto, setIsEditingAuto] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setInputText(slot.stake.toFixed(2));
    }
  }, [slot.stake, isEditing]);

  useEffect(() => {
    if (!isEditingAuto) {
      setAutoText(slot.autoCashOutAt.toFixed(2));
    }
  }, [slot.autoCashOutAt, isEditingAuto]);

  const adjustStake = (delta: number) => {
    if (isLocked) return;
    const next = Math.max(1, Math.min(100000, Number((slot.stake + delta).toFixed(2))));
    onUpdateSlot(slot.slotId, { stake: next });
  };

  const handleStakeChange = (raw: string) => {
    if (isLocked) return;
    setInputText(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      const clamped = Math.max(1, Math.min(100000, Math.round(parsed * 100) / 100));
      onUpdateSlot(slot.slotId, { stake: clamped });
    }
  };

  const handleStakeBlur = () => {
    setIsEditing(false);
    const parsed = parseFloat(inputText);
    const finalVal = Number.isNaN(parsed)
      ? slot.stake
      : Math.max(1, Math.min(100000, Math.round(parsed * 100) / 100));
    onUpdateSlot(slot.slotId, { stake: finalVal });
    setInputText(finalVal.toFixed(2));
  };

  const handleAutoCashOutChange = (raw: string) => {
    if (raw !== '' && !/^\d*\.?\d{0,2}$/.test(raw)) return;
    setAutoText(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && parsed >= 1.01) {
      const clamped = Math.min(1000, Math.round(parsed * 100) / 100);
      onUpdateSlot(slot.slotId, { autoCashOutAt: clamped });
    }
  };

  const handleAutoCashOutBlur = () => {
    setIsEditingAuto(false);
    const parsed = parseFloat(autoText);
    const finalVal = Number.isNaN(parsed)
      ? slot.autoCashOutAt
      : Math.max(1.01, Math.min(1000, Math.round(parsed * 100) / 100));
    onUpdateSlot(slot.slotId, { autoCashOutAt: finalVal });
    setAutoText(finalVal.toFixed(2));
  };

  // Determine main CTA state matching Spribe Aviator betting card
  let ctaLabel = 'BET';
  let ctaAmount = `${slot.stake.toFixed(2)}`;
  let ctaUnit: string | null = 'INR';
  let ctaSubNote: string | null = null;
  let ctaClass =
    'bg-[#28A828] hover:bg-[#2EB82E] active:scale-[0.99] text-white border border-[#6BE86B]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_10px_rgba(0,0,0,0.4)]';
  let ctaDisabled = false;
  let ctaAction = () => onPlaceOrQueueBet(slot.slotId);

  if (slot.status === 'active' && phase === 'FLYING') {
    ctaLabel = 'CASH OUT';
    ctaAmount = `${livePayout.toFixed(2)}`;
    ctaUnit = 'INR';
    ctaClass =
      'bg-[#E08A14] hover:bg-[#EB961E] active:scale-[0.99] text-white border border-[#FFD166]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_0_24px_rgba(245,158,11,0.3)]';
    ctaAction = () => onCashOut(slot.slotId);
  } else if (slot.status === 'queued') {
    ctaLabel = 'CANCEL';
    ctaAmount = phase === 'WAITING' ? `${slot.activeStake.toFixed(2)}` : '';
    ctaUnit = phase === 'WAITING' ? 'INR' : null;
    ctaSubNote = phase === 'WAITING' ? null : 'Waiting for next round';
    ctaClass =
      'bg-[#D92332] hover:bg-[#E62E3D] active:scale-[0.99] text-white border border-[#FF7A85]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]';
    ctaAction = () => onCancelBet(slot.slotId);
  } else if (slot.status === 'cashed_out' && phase === 'FLYING') {
    ctaLabel = 'CASHED OUT';
    ctaAmount = `+${(slot.payout ?? 0).toFixed(2)}`;
    ctaUnit = 'INR';
    ctaClass = 'bg-[#173620] text-emerald-300 border border-emerald-500/35 cursor-default';
    ctaDisabled = true;
    ctaAction = () => {};
  } else if (balance < slot.stake) {
    ctaLabel = 'LOW BALANCE';
    ctaAmount = `${slot.stake.toFixed(2)}`;
    ctaUnit = 'INR';
    ctaClass = 'bg-[#25262B] text-slate-400 border border-white/10 cursor-not-allowed';
    ctaDisabled = true;
  }

  return (
    <div className="flex flex-col gap-2 p-2.5 sm:p-3 rounded-2xl bg-[#1B1C20] border border-white/[0.07]">
      {/* Centered Bet | Auto Pill Switch */}
      <div className="flex justify-center">
        <div
          className="inline-grid grid-cols-2 w-48 p-0.5 rounded-full bg-[#0F1013] border border-white/[0.05]"
          role="tablist"
          aria-label={`Panel ${slot.slotId} mode`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={slot.mode === 'bet'}
            onClick={() => onUpdateSlot(slot.slotId, { mode: 'bet' })}
            className={`py-0.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              slot.mode === 'bet'
                ? 'bg-[#2C2D33] text-white'
                : 'text-[#8C8F96] hover:text-slate-200'
            }`}
          >
            Bet
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={slot.mode === 'auto'}
            onClick={() => onUpdateSlot(slot.slotId, { mode: 'auto' })}
            className={`py-0.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              slot.mode === 'auto'
                ? 'bg-[#2C2D33] text-white'
                : 'text-[#8C8F96] hover:text-slate-200'
            }`}
          >
            Auto
          </button>
        </div>
      </div>

      {/* Main Side-by-Side Body: Left Stake + 2x2 Presets | Right Large CTA */}
      <div className="grid grid-cols-[132px_1fr] sm:grid-cols-[148px_1fr] gap-2 sm:gap-2.5 items-stretch">
        <div className="flex flex-col gap-1.5">
          {/* Dark Pill Stepper */}
          <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-full bg-[#0B0C0E] border border-white/10 focus-within:border-white/25">
            <button
              type="button"
              disabled={isLocked || slot.stake <= 1}
              onClick={() => adjustStake(-1)}
              aria-label="Decrease stake"
              className="w-6 h-6 flex items-center justify-center rounded-full border border-[#6E7178] text-[#A2A5AD] hover:border-white hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Minus className="w-3 h-3 stroke-[2.5]" />
            </button>

            <input
              type="text"
              inputMode="decimal"
              disabled={isLocked}
              value={inputText}
              onFocus={() => setIsEditing(true)}
              onChange={(e) => handleStakeChange(e.target.value)}
              onBlur={handleStakeBlur}
              aria-label={`Stake amount for Bet ${slot.slotId}`}
              className="w-full min-w-0 bg-transparent text-center font-mono-tabular text-sm font-bold text-white focus:outline-none disabled:opacity-65"
            />

            <button
              type="button"
              disabled={isLocked}
              onClick={() => adjustStake(1)}
              aria-label="Increase stake"
              className="w-6 h-6 flex items-center justify-center rounded-full border border-[#6E7178] text-[#A2A5AD] hover:border-white hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>

          {/* 2x2 Quick Preset Pills */}
          <div className="grid grid-cols-2 gap-1">
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={isLocked}
                onClick={() => onUpdateSlot(slot.slotId, { stake: amt })}
                className={`py-0.5 rounded-full font-mono-tabular text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  slot.stake === amt
                    ? 'bg-[#25272E] text-white border border-white/15'
                    : 'bg-[#121317] text-[#9DA1A9] border border-white/[0.04] hover:bg-[#1E2027] hover:text-white'
                }`}
              >
                {amt.toFixed(2)}
              </button>
            ))}
          </div>
        </div>

        {/* Big Action Button */}
        <button
          type="button"
          disabled={ctaDisabled}
          onClick={ctaAction}
          className={`flex flex-col items-center justify-center min-h-[66px] px-3 py-2 rounded-[16px] transition-all duration-150 cursor-pointer ${ctaClass}`}
        >
          <span className="text-base sm:text-lg font-semibold tracking-wide leading-tight whitespace-nowrap">
            {ctaLabel}
          </span>
          {ctaAmount && (
            <span className="font-mono-tabular text-base sm:text-lg font-medium leading-tight whitespace-nowrap mt-0.5">
              {ctaAmount}{' '}
              {ctaUnit && <span className="font-sans text-sm sm:text-base font-normal opacity-95">{ctaUnit}</span>}
            </span>
          )}
          {ctaSubNote && (
            <span className="text-[11px] font-medium opacity-90 whitespace-nowrap mt-0.5">
              {ctaSubNote}
            </span>
          )}
        </button>
      </div>

      {/* Auto Mode Controls */}
      {slot.mode === 'auto' && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/[0.07]">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={slot.autoBet}
              onClick={() => onUpdateSlot(slot.slotId, { autoBet: !slot.autoBet })}
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                slot.autoBet ? 'bg-[#28A828]' : 'bg-[#32343C]'
              }`}
            >
              <span
                className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                  slot.autoBet ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
              Auto Bet
            </span>
          </label>

          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <button
                type="button"
                role="switch"
                aria-checked={slot.autoCashOutEnabled}
                onClick={() =>
                  onUpdateSlot(slot.slotId, { autoCashOutEnabled: !slot.autoCashOutEnabled })
                }
                className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                  slot.autoCashOutEnabled ? 'bg-[#E08A14]' : 'bg-[#32343C]'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                    slot.autoCashOutEnabled ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
              <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
                Auto Cash Out
              </span>
            </label>

            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0B0C0E] border border-white/10 w-20 focus-within:border-white/25">
              <input
                type="text"
                inputMode="decimal"
                disabled={!slot.autoCashOutEnabled}
                value={autoText}
                onFocus={() => setIsEditingAuto(true)}
                onChange={(e) => handleAutoCashOutChange(e.target.value)}
                onBlur={handleAutoCashOutBlur}
                aria-label={`Auto cash out multiplier for Bet ${slot.slotId}`}
                className="w-full bg-transparent text-right font-mono-tabular text-xs font-semibold text-white focus:outline-none disabled:opacity-45"
              />
              <span className="text-xs font-mono-tabular text-slate-400">x</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
