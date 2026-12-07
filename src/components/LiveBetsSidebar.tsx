import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MyBetRecord, PlayerBetRow, RoundRecord } from '../types/aviator';

interface LiveBetsSidebarProps {
  livePlayers: PlayerBetRow[];
  myBets: MyBetRecord[];
  history: RoundRecord[];
  onInspectRound: (round: RoundRecord) => void;
}

type SidebarTab = 'all' | 'my' | 'top';

const ROW_HEIGHT = 36;
const OVERSCAN = 8;

export const LiveBetsSidebar: React.FC<LiveBetsSidebarProps> = ({
  livePlayers,
  myBets,
  history,
  onInspectRound,
}) => {
  const [activeTab, setActiveTab] = useState<SidebarTab>('all');
  const [scrollTop, setScrollTop] = useState<number>(0);
  const [viewportHeight, setViewportHeight] = useState<number>(400);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setViewportHeight(el.clientHeight || 400);

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setViewportHeight(entry.contentRect.height);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { totalStake, cashedCount } = useMemo(() => {
    let stakeSum = 0;
    let cashed = 0;
    for (let i = 0; i < livePlayers.length; i++) {
      stakeSum += livePlayers[i].stake;
      if (livePlayers[i].cashedOutAt !== null) cashed++;
    }
    return { totalStake: stakeSum, cashedCount: cashed };
  }, [livePlayers]);

  // Sort top rounds by crashPoint descending
  const topRounds = useMemo(
    () => [...history].sort((a, b) => b.crashPoint - a.crashPoint).slice(0, 15),
    [history]
  );

  const topUserWins = useMemo(
    () =>
      [...myBets]
        .filter((b) => b.won)
        .sort((a, b) => b.payout - a.payout)
        .slice(0, 8),
    [myBets]
  );

  const totalHeight = livePlayers.length * ROW_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(livePlayers.length, startIndex + visibleCount);
  const visiblePlayers = livePlayers.slice(startIndex, endIndex);

  const handleTabChange = (tab: SidebarTab) => {
    setActiveTab(tab);
    setScrollTop(0);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  };

  return (
    <aside className="flex flex-col rounded-xl bg-[#141822] border border-white/10 overflow-hidden h-[360px] lg:h-[425px]">
      {/* Segmented Navigation Tabs */}
      <div className="p-2.5 border-b border-white/10">
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D12] border border-white/10"
          role="tablist"
          aria-label="Live bets feed tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => handleTabChange('all')}
            className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'all'
                ? 'bg-[#222838] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All Bets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'my'}
            onClick={() => handleTabChange('my')}
            className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'my'
                ? 'bg-[#222838] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            My Bets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'top'}
            onClick={() => handleTabChange('top')}
            className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'top'
                ? 'bg-[#222838] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Top
          </button>
        </div>

        {/* Summary strip */}
        {activeTab === 'all' && (
          <div className="flex items-center justify-between mt-2 px-1 text-xs text-slate-400 font-mono-tabular">
            <span>
              {livePlayers.length.toLocaleString('en-IN')} Bets · {cashedCount.toLocaleString('en-IN')} Cashed
            </span>
            <span className="text-slate-200 font-semibold">
              ₹{totalStake.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        )}
        {activeTab === 'my' && (
          <div className="flex items-center justify-between mt-3 px-1 text-xs text-slate-400 font-mono-tabular">
            <span>{myBets.length} Rounds Played</span>
            <span>
              {myBets.filter((b) => b.won).length} Wins
            </span>
          </div>
        )}
        {activeTab === 'top' && (
          <div className="flex items-center justify-between mt-3 px-1 text-xs text-slate-400 font-mono-tabular">
            <span>Session High Multipliers</span>
            <span>{topRounds.length} Recorded</span>
          </div>
        )}
      </div>

      {/* Table Column Header */}
      {activeTab === 'all' && (
        <div className="grid grid-cols-[1.5fr_0.9fr_0.75fr_1fr] gap-2 px-3.5 py-2 text-[11px] font-medium text-slate-500 border-b border-white/5">
          <span>Player</span>
          <span className="text-right">Bet</span>
          <span className="text-right">Mult</span>
          <span className="text-right">Cash Out</span>
        </div>
      )}

      {activeTab === 'my' && (
        <div className="grid grid-cols-[1fr_0.9fr_0.8fr_1fr] gap-2 px-3.5 py-2 text-[11px] font-medium text-slate-500 border-b border-white/5">
          <span>Round</span>
          <span className="text-right">Stake</span>
          <span className="text-right">Result</span>
          <span className="text-right">Payout</span>
        </div>
      )}

      {/* Scrollable Feed Body */}
      <div
        ref={scrollRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto divide-y divide-white/[0.04]"
      >
        {activeTab === 'all' && (
          <div style={{ height: totalHeight, position: 'relative' }}>
            <div
              style={{
                position: 'absolute',
                top: startIndex * ROW_HEIGHT,
                left: 0,
                right: 0,
              }}
              className="divide-y divide-white/[0.04]"
            >
              {visiblePlayers.map((row) => {
                const hasCashed = row.cashedOutAt !== null;
                return (
                  <div
                    key={row.id}
                    style={{ height: ROW_HEIGHT }}
                    className={`grid grid-cols-[1.5fr_0.9fr_0.75fr_1fr] gap-2 items-center px-3.5 text-xs transition-colors ${
                      row.isUser
                        ? hasCashed
                          ? 'bg-emerald-500/15'
                          : 'bg-sky-500/10'
                        : hasCashed
                        ? 'bg-emerald-500/[0.07]'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: row.avatarColor }}
                      >
                        {row.avatarInitials}
                      </span>
                      <span
                        className={`truncate ${
                          row.isUser ? 'font-semibold text-white' : 'text-slate-300'
                        }`}
                      >
                        {row.playerName}
                      </span>
                    </div>

                    <span className="text-right font-mono-tabular text-slate-300">
                      ₹{row.stake.toLocaleString('en-IN')}
                    </span>

                    <span
                      className={`text-right font-mono-tabular font-semibold ${
                        hasCashed
                          ? (row.cashedOutAt ?? 0) >= 10
                            ? 'text-amber-400'
                            : (row.cashedOutAt ?? 0) >= 2
                            ? 'text-violet-300'
                            : 'text-sky-300'
                          : 'text-slate-600'
                      }`}
                    >
                      {hasCashed ? `${row.cashedOutAt!.toFixed(2)}x` : '-'}
                    </span>

                    <span
                      className={`text-right font-mono-tabular font-semibold ${
                        hasCashed ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    >
                      {hasCashed && row.payout !== null
                        ? `₹${row.payout.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '-'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'my' && (
          <>
            {myBets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <p className="text-sm font-medium text-slate-300 mb-1">No bets placed yet</p>
                <p className="text-xs text-slate-500">
                  Place a bet on either console to track your round history here.
                </p>
              </div>
            ) : (
              myBets.map((bet) => (
                <div
                  key={bet.id}
                  className={`grid grid-cols-[1fr_0.9fr_0.8fr_1fr] gap-2 items-center px-3.5 py-2.5 text-xs ${
                    bet.won ? 'bg-emerald-500/[0.06]' : ''
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-mono-tabular font-medium text-slate-200">
                      #{bet.roundId}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono-tabular">
                      {new Date(bet.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>

                  <span className="text-right font-mono-tabular text-slate-300">
                    ₹{bet.stake.toFixed(2)}
                  </span>

                  <span
                    className={`text-right font-mono-tabular font-semibold ${
                      bet.won ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {bet.won && bet.cashedOutAt
                      ? `${bet.cashedOutAt.toFixed(2)}x`
                      : `${bet.crashPoint.toFixed(2)}x`}
                  </span>

                  <span
                    className={`text-right font-mono-tabular font-semibold ${
                      bet.won ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    {bet.won ? `+₹${bet.payout.toFixed(2)}` : `-₹${bet.stake.toFixed(2)}`}
                  </span>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === 'top' && (
          <div className="p-3.5 flex flex-col gap-4">
            {topUserWins.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">Your Biggest Wins</h3>
                <div className="divide-y divide-white/[0.05] rounded-lg border border-white/10 bg-[#0B0D12]">
                  {topUserWins.map((win) => (
                    <div
                      key={win.id}
                      className="flex items-center justify-between px-3 py-2 text-xs font-mono-tabular"
                    >
                      <span className="text-slate-400">#{win.roundId} · ₹{win.stake.toFixed(0)}</span>
                      <span className="text-amber-400 font-semibold">
                        {win.cashedOutAt?.toFixed(2)}x
                      </span>
                      <span className="text-emerald-400 font-semibold">
                        +₹{win.payout.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold text-slate-300 mb-2">Highest Flight Multipliers</h3>
              <div className="divide-y divide-white/[0.05] rounded-lg border border-white/10 bg-[#0B0D12]">
                {topRounds.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onInspectRound(r)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-mono-tabular hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
                  >
                    <span className="text-slate-400">Round #{r.id}</span>
                    <span
                      className={`font-bold ${
                        r.crashPoint >= 10
                          ? 'text-amber-400'
                          : r.crashPoint >= 2
                          ? 'text-violet-300'
                          : 'text-sky-300'
                      }`}
                    >
                      {r.crashPoint.toFixed(2)}x
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
