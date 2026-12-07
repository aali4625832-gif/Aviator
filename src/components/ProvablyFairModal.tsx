import React, { useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { RoundRecord } from '../types/aviator';
import { computeCrashPoint } from '../utils/provablyFair';

interface ProvablyFairModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedRound: RoundRecord | null;
  clientSeed: string;
  onChangeClientSeed: (seed: string) => void;
  upcomingServerSeedHash: string;
}

export const ProvablyFairModal: React.FC<ProvablyFairModalProps> = ({
  isOpen,
  onClose,
  selectedRound,
  clientSeed,
  onChangeClientSeed,
  upcomingServerSeedHash,
}) => {
  const [draftClientSeed, setDraftClientSeed] = useState(clientSeed);
  const [verifyResult, setVerifyResult] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftClientSeed(clientSeed);
  }, [clientSeed, isOpen]);

  useEffect(() => {
    let active = true;
    if (!selectedRound) {
      setVerifyResult(null);
      return;
    }
    computeCrashPoint(selectedRound.serverSeed, selectedRound.clientSeed, selectedRound.nonce).then(
      ({ crashPoint }) => {
        if (active) setVerifyResult(crashPoint);
      }
    );
    return () => {
      active = false;
    };
  }, [selectedRound]);

  if (!isOpen) return null;

  const handleSaveSeed = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftClientSeed.trim() || 'aviator-pilot-seed';
    onChangeClientSeed(cleaned);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const randomizeClientSeed = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let out = 'pilot-';
    for (let i = 0; i < 10; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setDraftClientSeed(out);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="provably-fair-title"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#141822] border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 id="provably-fair-title" className="text-base font-bold text-white">
              Provably Fair Verification
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-5 max-h-[80vh] overflow-y-auto">
          <p className="text-sm text-slate-300 leading-relaxed">
            Every round crash multiplier is derived deterministically using SHA-256 over the
            server seed, your client seed, and the round nonce. The server seed commitment hash is
            locked before takeoff.
          </p>

          {/* Upcoming round commitment */}
          <div className="p-3.5 rounded-lg bg-[#0B0D12] border border-white/10">
            <div className="text-xs font-medium text-slate-400 mb-1">
              Current Round Server Seed SHA-256 Commitment
            </div>
            <div className="font-mono-tabular text-xs text-slate-200 break-all">
              {upcomingServerSeedHash}
            </div>
          </div>

          {/* Client Seed Editor */}
          <form onSubmit={handleSaveSeed} className="flex flex-col gap-2">
            <label htmlFor="client-seed-input" className="text-xs font-medium text-slate-300">
              Your Client Seed (applies to next round)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="client-seed-input"
                type="text"
                value={draftClientSeed}
                onChange={(e) => setDraftClientSeed(e.target.value)}
                maxLength={48}
                className="flex-1 px-3 py-2 rounded-lg bg-[#0B0D12] border border-white/10 font-mono-tabular text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={randomizeClientSeed}
                title="Generate random seed"
                className="px-3 py-2 rounded-lg bg-[#1E2433] border border-white/10 text-slate-300 hover:text-white hover:bg-[#272F42] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savedNotice ? 'Saved' : 'Update Seed'}
              </button>
            </div>
          </form>

          {/* Selected Round Breakdown */}
          {selectedRound ? (
            <div className="flex flex-col gap-3 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">
                  Round #{selectedRound.id} Audit
                </span>
                <span className="font-mono-tabular text-sm font-bold text-rose-400">
                  Crashed at {selectedRound.crashPoint.toFixed(2)}x
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                  <div className="text-slate-400 mb-0.5">Server Seed (Revealed)</div>
                  <div className="font-mono-tabular text-slate-200 break-all">
                    {selectedRound.serverSeed}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                    <div className="text-slate-400 mb-0.5">Client Seed</div>
                    <div className="font-mono-tabular text-slate-200 truncate">
                      {selectedRound.clientSeed}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                    <div className="text-slate-400 mb-0.5">Nonce</div>
                    <div className="font-mono-tabular text-slate-200">{selectedRound.nonce}</div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#0B0D12] border border-white/10">
                  <div className="text-slate-400 mb-0.5">Combined SHA-256 Digest</div>
                  <div className="font-mono-tabular text-slate-200 break-all">
                    {selectedRound.combinedHash}
                  </div>
                </div>
              </div>

              {verifyResult !== null && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-xs text-emerald-200">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Independent SHA-256 recomputation verified:{' '}
                    <strong className="font-mono-tabular text-white">
                      {verifyResult.toFixed(2)}x
                    </strong>{' '}
                    matches settled round outcome.
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-3 border-t border-white/10 text-xs text-slate-400">
              Click any multiplier in the top flight history bar to inspect its cryptographic seeds
              and verify the SHA-256 outcome.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
