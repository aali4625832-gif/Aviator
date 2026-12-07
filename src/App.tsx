import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Volume2, VolumeX } from 'lucide-react';
import { BetPanel } from './components/BetPanel';
import { FlightCanvas } from './components/FlightCanvas';
import { LiveBetsSidebar } from './components/LiveBetsSidebar';
import { ProvablyFairModal } from './components/ProvablyFairModal';
import {
  BetSlotState,
  CashoutToast,
  FlightPhase,
  MyBetRecord,
  PlayerBetRow,
  RoundRecord,
} from './types/aviator';
import {
  computeCrashPoint,
  generateRandomHex,
  generateSimulatedPlayers,
  multiplierAtTime,
  sha256Hex,
  timeForMultiplier,
} from './utils/provablyFair';
import { soundEngine } from './utils/soundEngine';

const WAITING_DURATION_SEC = 10.0;
const CRASH_PAUSE_MS = 2600;
const INITIAL_BALANCE = 5000;
const STORAGE_BALANCE_KEY = 'aviator_balance_v1';
const STORAGE_MY_BETS_KEY = 'aviator_my_bets_v1';
const STORAGE_CLIENT_SEED_KEY = 'aviator_client_seed_v1';

function loadSavedBalance(): number {
  try {
    const raw = localStorage.getItem(STORAGE_BALANCE_KEY);
    if (raw !== null) {
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed) && parsed >= 0) return Math.round(parsed * 100) / 100;
    }
  } catch {
    // Ignore storage access errors
  }
  return INITIAL_BALANCE;
}

function loadSavedMyBets(): MyBetRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_MY_BETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, 60);
    }
  } catch {
    // Ignore
  }
  return [];
}

function loadSavedClientSeed(): string {
  try {
    const raw = localStorage.getItem(STORAGE_CLIENT_SEED_KEY);
    if (raw && raw.trim().length > 0) return raw.trim();
  } catch {
    // Ignore
  }
  return 'pilot-7f3a9c2e';
}

function createInitialSlot(slotId: 1 | 2): BetSlotState {
  return {
    slotId,
    mode: 'bet',
    stake: 10,
    autoBet: false,
    autoCashOutEnabled: false,
    autoCashOutAt: 2.0,
    status: 'idle',
    activeStake: 0,
    cashedOutMultiplier: null,
    payout: null,
  };
}

export default function App() {
  const [balance, setBalance] = useState<number>(loadSavedBalance);
  const [phase, setPhase] = useState<FlightPhase>('WAITING');
  const [roundId, setRoundId] = useState<number>(1042);
  const [multiplier, setMultiplier] = useState<number>(1.0);
  const [elapsedFlightSec, setElapsedFlightSec] = useState<number>(0);
  const [crashElapsedSec, setCrashElapsedSec] = useState<number>(0);
  const [countdownSec, setCountdownSec] = useState<number>(WAITING_DURATION_SEC);

  const [slots, setSlots] = useState<[BetSlotState, BetSlotState]>([
    createInitialSlot(1),
    createInitialSlot(2),
  ]);
  const [livePlayers, setLivePlayers] = useState<PlayerBetRow[]>([]);
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const [myBets, setMyBets] = useState<MyBetRecord[]>(loadSavedMyBets);
  const [toasts, setToasts] = useState<CashoutToast[]>([]);

  const [clientSeed, setClientSeed] = useState<string>(loadSavedClientSeed);
  const [upcomingServerHash, setUpcomingServerHash] = useState<string>('');
  const [showFullHistory, setShowFullHistory] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [fairModalOpen, setFairModalOpen] = useState<boolean>(false);
  const [inspectedRound, setInspectedRound] = useState<RoundRecord | null>(null);

  // Refs for 60fps loop accuracy without stale closures
  const balanceRef = useRef(balance);
  const phaseRef = useRef(phase);
  const roundIdRef = useRef(roundId);
  const slotsRef = useRef(slots);
  const livePlayersRef = useRef(livePlayers);
  const clientSeedRef = useRef(clientSeed);
  const myBetsRef = useRef(myBets);

  balanceRef.current = balance;
  phaseRef.current = phase;
  roundIdRef.current = roundId;
  slotsRef.current = slots;
  livePlayersRef.current = livePlayers;
  clientSeedRef.current = clientSeed;
  myBetsRef.current = myBets;

  const upcomingSeedRef = useRef<{
    serverSeed: string;
    serverSeedHash: string;
    crashPoint: number;
    combinedHash: string;
    nonce: number;
  } | null>(null);

  const fullRosterRef = useRef<PlayerBetRow[]>([]);
  const revealedCountRef = useRef<number>(0);
  const flightAnimRef = useRef<number>(0);
  const waitIntervalRef = useRef<number | null>(null);
  const crashTimeoutRef = useRef<number | null>(null);

  // Persist user balance, bets, and client seed
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BALANCE_KEY, String(balance));
    } catch {
      // Ignore
    }
  }, [balance]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MY_BETS_KEY, JSON.stringify(myBets.slice(0, 60)));
    } catch {
      // Ignore
    }
  }, [myBets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CLIENT_SEED_KEY, clientSeed);
    } catch {
      // Ignore
    }
  }, [clientSeed]);

  const addToast = useCallback((toast: CashoutToast) => {
    setToasts((prev) => [...prev, toast]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 2800);
  }, []);

  const prepareNextRoundSeeds = useCallback(async (nextRoundNum: number) => {
    const serverSeed = generateRandomHex(32);
    const serverSeedHash = await sha256Hex(serverSeed);
    const seed = clientSeedRef.current;
    const { crashPoint, combinedHash } = await computeCrashPoint(serverSeed, seed, nextRoundNum);

    upcomingSeedRef.current = {
      serverSeed,
      serverSeedHash,
      crashPoint,
      combinedHash,
      nonce: nextRoundNum,
    };
    setUpcomingServerHash(serverSeedHash);
  }, []);

  // Seed initial realistic history on mount
  useEffect(() => {
    let mounted = true;
    const seedInitialHistory = async () => {
      const initialRounds: RoundRecord[] = [];
      const baseRound = 1026;
      for (let i = 0; i < 16; i++) {
        const id = baseRound + i;
        const sSeed = generateRandomHex(32);
        const sHash = await sha256Hex(sSeed);
        const { crashPoint, combinedHash } = await computeCrashPoint(
          sSeed,
          clientSeedRef.current,
          id
        );
        initialRounds.unshift({
          id,
          crashPoint,
          serverSeed: sSeed,
          serverSeedHash: sHash,
          clientSeed: clientSeedRef.current,
          nonce: id,
          combinedHash,
          timestamp: Date.now() - (16 - i) * 14000,
        });
      }
      if (mounted) {
        setHistory(initialRounds);
      }
    };
    seedInitialHistory();
    prepareNextRoundSeeds(1042);

    return () => {
      mounted = false;
    };
  }, [prepareNextRoundSeeds]);

  const syncUserRowInFeed = useCallback(
    (slotId: 1 | 2, stake: number, cashedOutAt: number | null, payout: number | null) => {
      const rowId = `user-slot-${slotId}`;
      setLivePlayers((prev) => {
        const filtered = prev.filter((p) => p.id !== rowId);
        const userRow: PlayerBetRow = {
          id: rowId,
          playerName: `You (Bet ${slotId})`,
          avatarInitials: 'YOU',
          avatarColor: '#e11d48',
          stake,
          targetCashOut: cashedOutAt ?? 999,
          cashedOutAt,
          payout,
          isUser: true,
        };
        return [userRow, ...filtered];
      });
    },
    []
  );

  const removeUserRowFromFeed = useCallback((slotId: 1 | 2) => {
    const rowId = `user-slot-${slotId}`;
    setLivePlayers((prev) => prev.filter((p) => p.id !== rowId));
  }, []);

  const performCashOut = useCallback(
    (slotId: 1 | 2, exactMultiplier: number) => {
      const idx = slotId - 1;
      const slot = slotsRef.current[idx];
      if (!slot || slot.status !== 'active' || phaseRef.current !== 'FLYING') return;

      const mult = Math.max(1.01, Math.floor(exactMultiplier * 100) / 100);
      const payout = Math.round(slot.activeStake * mult * 100) / 100;
      const profit = Math.round((payout - slot.activeStake) * 100) / 100;

      // Credit balance immediately
      const nextBalance = Math.round((balanceRef.current + payout) * 100) / 100;
      balanceRef.current = nextBalance;
      setBalance(nextBalance);

      // Update slot state
      setSlots((prev) => {
        const next: [BetSlotState, BetSlotState] = [...prev] as [BetSlotState, BetSlotState];
        next[idx] = {
          ...next[idx],
          status: 'cashed_out',
          cashedOutMultiplier: mult,
          payout,
        };
        slotsRef.current = next;
        return next;
      });

      syncUserRowInFeed(slotId, slot.activeStake, mult, payout);

      addToast({
        id: `${Date.now()}-${slotId}`,
        slotId,
        multiplier: mult,
        payout,
        profit,
      });

      const record: MyBetRecord = {
        id: `my-${roundIdRef.current}-${slotId}-${Date.now()}`,
        roundId: roundIdRef.current,
        timestamp: Date.now(),
        stake: slot.activeStake,
        cashedOutAt: mult,
        crashPoint: mult,
        payout,
        profit,
        won: true,
      };
      setMyBets((prev) => [record, ...prev].slice(0, 60));
    },
    [addToast, syncUserRowInFeed]
  );

  const handlePlaceOrQueueBet = useCallback(
    (slotId: 1 | 2) => {
      const idx = slotId - 1;
      const slot = slotsRef.current[idx];
      if (!slot || slot.status === 'queued' || slot.status === 'active') return;
      if (balanceRef.current < slot.stake) return;

      const nextBal = Math.round((balanceRef.current - slot.stake) * 100) / 100;
      balanceRef.current = nextBal;
      setBalance(nextBal);

      setSlots((prev) => {
        const next: [BetSlotState, BetSlotState] = [...prev] as [BetSlotState, BetSlotState];
        next[idx] = {
          ...next[idx],
          status: 'queued',
          activeStake: slot.stake,
          cashedOutMultiplier: null,
          payout: null,
        };
        slotsRef.current = next;
        return next;
      });

      if (phaseRef.current === 'WAITING') {
        syncUserRowInFeed(slotId, slot.stake, null, null);
      }
    },
    [syncUserRowInFeed]
  );

  const handleCancelBet = useCallback(
    (slotId: 1 | 2) => {
      const idx = slotId - 1;
      const slot = slotsRef.current[idx];
      if (!slot || slot.status !== 'queued') return;

      const refund = slot.activeStake;
      const nextBal = Math.round((balanceRef.current + refund) * 100) / 100;
      balanceRef.current = nextBal;
      setBalance(nextBal);

      setSlots((prev) => {
        const next: [BetSlotState, BetSlotState] = [...prev] as [BetSlotState, BetSlotState];
        next[idx] = {
          ...next[idx],
          status: 'idle',
          activeStake: 0,
        };
        slotsRef.current = next;
        return next;
      });

      removeUserRowFromFeed(slotId);
    },
    [removeUserRowFromFeed]
  );

  const handleUpdateSlot = useCallback((slotId: 1 | 2, patch: Partial<BetSlotState>) => {
    setSlots((prev) => {
      const idx = slotId - 1;
      const next: [BetSlotState, BetSlotState] = [...prev] as [BetSlotState, BetSlotState];
      next[idx] = { ...next[idx], ...patch };
      slotsRef.current = next;
      return next;
    });
  }, []);

  // Forward declarations via refs so WAITING -> FLYING -> CRASHED -> WAITING loops cleanly
  const startWaitingPhaseRef = useRef<(nextRoundNumber: number) => void>(() => {});

  const startFlyingPhase = useCallback(async () => {
    const activeRoundId = roundIdRef.current;

    if (!upcomingSeedRef.current || upcomingSeedRef.current.nonce !== activeRoundId) {
      await prepareNextRoundSeeds(activeRoundId);
    }
    const seedBundle = upcomingSeedRef.current!;
    const targetCrash = seedBundle.crashPoint;

    // Ensure full round roster is active before takeoff
    if (fullRosterRef.current.length > 0 && revealedCountRef.current < fullRosterRef.current.length) {
      revealedCountRef.current = fullRosterRef.current.length;
      setLivePlayers((prev) => {
        const userRows = prev.filter((p) => p.isUser);
        return [...userRows, ...fullRosterRef.current];
      });
    }

    // Activate all queued bets
    setSlots((prev) => {
      const next = prev.map((s) =>
        s.status === 'queued'
          ? { ...s, status: 'active' as const }
          : { ...s, status: 'idle' as const, activeStake: 0, cashedOutMultiplier: null, payout: null }
      ) as [BetSlotState, BetSlotState];
      slotsRef.current = next;
      return next;
    });

    phaseRef.current = 'FLYING';
    setPhase('FLYING');
    setMultiplier(1.0);
    setElapsedFlightSec(0);
    soundEngine.playTakeoff();

    const startTime = performance.now();
    let lastFeedUpdate = 0;

    const step = (now: number) => {
      const elapsedSec = Math.max(0, (now - startTime) / 1000);
      const currentMult = multiplierAtTime(elapsedSec);

      // Update simulated players cashing out along the climb (throttled for 2,000-10,000 rows)
      if (now - lastFeedUpdate >= 150) {
        lastFeedUpdate = now;
        setLivePlayers((prev) => {
          let changed = false;
          const updated = prev.map((p) => {
            if (!p.isUser && p.cashedOutAt === null && currentMult >= p.targetCashOut && p.targetCashOut < targetCrash) {
              changed = true;
              const cMult = p.targetCashOut;
              return {
                ...p,
                cashedOutAt: cMult,
                payout: Math.round(p.stake * cMult * 100) / 100,
              };
            }
            return p;
          });
          return changed ? updated : prev;
        });
      }

      // Check Auto Cash Out on active user slots
      for (const slot of slotsRef.current) {
        if (
          slot.status === 'active' &&
          slot.autoCashOutEnabled &&
          currentMult >= slot.autoCashOutAt &&
          slot.autoCashOutAt <= targetCrash
        ) {
          performCashOut(slot.slotId, slot.autoCashOutAt);
        }
      }

      if (currentMult >= targetCrash) {
        // Round Crashed!
        const finalElapsed = timeForMultiplier(targetCrash);
        setMultiplier(targetCrash);
        setElapsedFlightSec(finalElapsed);
        setCrashElapsedSec(finalElapsed);
        phaseRef.current = 'CRASHED';
        setPhase('CRASHED');
        soundEngine.playCrash();

        // Settle any losing active user bets
        const losingRecords: MyBetRecord[] = [];
        setSlots((prev) => {
          const next = prev.map((s) => {
            if (s.status === 'active') {
              losingRecords.push({
                id: `my-${activeRoundId}-${s.slotId}-${Date.now()}`,
                roundId: activeRoundId,
                timestamp: Date.now(),
                stake: s.activeStake,
                cashedOutAt: null,
                crashPoint: targetCrash,
                payout: 0,
                profit: -s.activeStake,
                won: false,
              });
              return { ...s, status: 'idle' as const, activeStake: 0 };
            }
            return s;
          }) as [BetSlotState, BetSlotState];
          slotsRef.current = next;
          return next;
        });

        if (losingRecords.length > 0) {
          setMyBets((prev) => [...losingRecords, ...prev].slice(0, 60));
        }

        const completedRecord: RoundRecord = {
          id: activeRoundId,
          crashPoint: targetCrash,
          serverSeed: seedBundle.serverSeed,
          serverSeedHash: seedBundle.serverSeedHash,
          clientSeed: clientSeedRef.current,
          nonce: seedBundle.nonce,
          combinedHash: seedBundle.combinedHash,
          timestamp: Date.now(),
        };
        setHistory((prev) => [completedRecord, ...prev].slice(0, 50));

        // Schedule next WAITING phase
        crashTimeoutRef.current = window.setTimeout(() => {
          startWaitingPhaseRef.current(activeRoundId + 1);
        }, CRASH_PAUSE_MS);
        return;
      }

      setMultiplier(currentMult);
      setElapsedFlightSec(elapsedSec);
      flightAnimRef.current = requestAnimationFrame(step);
    };

    flightAnimRef.current = requestAnimationFrame(step);
  }, [performCashOut, prepareNextRoundSeeds]);

  const startWaitingPhase = useCallback(
    (nextRoundNum: number) => {
      if (waitIntervalRef.current) clearInterval(waitIntervalRef.current);
      if (flightAnimRef.current) cancelAnimationFrame(flightAnimRef.current);

      roundIdRef.current = nextRoundNum;
      setRoundId(nextRoundNum);
      phaseRef.current = 'WAITING';
      setPhase('WAITING');
      setMultiplier(1.0);
      setCountdownSec(WAITING_DURATION_SEC);

      // Prepare new simulated roster + cryptographic seed commitment (gradually stream in during WAITING)
      const simRoster = generateSimulatedPlayers(nextRoundNum);
      fullRosterRef.current = simRoster;
      const initialSliceCount = Math.min(simRoster.length, 140 + Math.floor(Math.random() * 120));
      revealedCountRef.current = initialSliceCount;
      setLivePlayers(simRoster.slice(simRoster.length - initialSliceCount));
      prepareNextRoundSeeds(nextRoundNum);

      // Reset finished cashed_out slots to idle & trigger Auto Bet if enabled
      setSlots((prev) => {
        const next = prev.map((s) => {
          if (s.status === 'cashed_out') {
            return { ...s, status: 'idle' as const, activeStake: 0, cashedOutMultiplier: null, payout: null };
          }
          return s;
        }) as [BetSlotState, BetSlotState];
        slotsRef.current = next;
        return next;
      });

      // Keep queued user bets visible in the live feed, or execute Auto Bet
      window.setTimeout(() => {
        for (const s of slotsRef.current) {
          if (s.status === 'queued') {
            syncUserRowInFeed(s.slotId, s.activeStake, null, null);
          } else if (s.status === 'idle' && s.mode === 'auto' && s.autoBet && balanceRef.current >= s.stake) {
            handlePlaceOrQueueBet(s.slotId);
          }
        }
      }, 40);

      const waitStart = performance.now();
      let lastRosterTick = 0;
      waitIntervalRef.current = window.setInterval(() => {
        const now = performance.now();
        const elapsed = (now - waitStart) / 1000;
        const remaining = Math.max(0, WAITING_DURATION_SEC - elapsed);
        setCountdownSec(remaining);

        // Stream incoming player bets organically every ~180ms during countdown
        if (now - lastRosterTick >= 180 && revealedCountRef.current < fullRosterRef.current.length) {
          lastRosterTick = now;
          const roster = fullRosterRef.current;
          const progress = Math.min(1, elapsed / (WAITING_DURATION_SEC - 0.4));
          const eased = Math.pow(progress, 0.85);
          const jitterStep = 25 + Math.floor(Math.random() * 110);
          const targetCount =
            progress >= 1
              ? roster.length
              : Math.min(
                  roster.length,
                  Math.max(revealedCountRef.current + jitterStep, Math.floor(roster.length * (0.03 + 0.97 * eased)))
                );

          if (targetCount > revealedCountRef.current) {
            revealedCountRef.current = targetCount;
            const visibleSlice = roster.slice(roster.length - targetCount);
            setLivePlayers((prev) => {
              const userRows = prev.filter((p) => p.isUser);
              return userRows.length > 0 ? [...userRows, ...visibleSlice] : visibleSlice;
            });
          }
        }

        if (remaining <= 0) {
          if (waitIntervalRef.current) {
            clearInterval(waitIntervalRef.current);
            waitIntervalRef.current = null;
          }
          startFlyingPhase();
        }
      }, 50);
    },
    [handlePlaceOrQueueBet, prepareNextRoundSeeds, startFlyingPhase, syncUserRowInFeed]
  );

  startWaitingPhaseRef.current = startWaitingPhase;

  // Kick off game loop & unlock ambient music on first interaction
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockAndStartMusic();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    soundEngine.startBackgroundMusic();
    startWaitingPhase(1042);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (waitIntervalRef.current) clearInterval(waitIntervalRef.current);
      if (crashTimeoutRef.current) clearTimeout(crashTimeoutRef.current);
      if (flightAnimRef.current) cancelAnimationFrame(flightAnimRef.current);
      soundEngine.stopBackgroundMusic();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
  };

  const displayedHistory = showFullHistory ? history.slice(0, 32) : history.slice(0, 16);

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D12] text-slate-100">
      {/* Top Bar: Clean 3-Zone Contract */}
      <header className="w-full border-b border-white/10 bg-[#10131C]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title & Sound Toggle */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-rose-500 whitespace-nowrap shrink-0">
              Aviator
            </span>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/5 border border-white/10 text-xs sm:text-sm font-medium text-slate-300 hover:text-white hover:border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              <span className="hidden sm:inline">{isMuted ? 'Muted' : 'Sound'}</span>
            </button>
          </div>

          {/* Zone 2: Concise Single-Line Controls */}
          <nav className="flex items-center gap-5 sm:gap-7 text-xs sm:text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => {
                setInspectedRound(history[0] ?? null);
                setFairModalOpen(true);
              }}
              className="hidden sm:inline-block hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Provably Fair
            </button>

            <a
              href="/aviator.html"
              download="aviator-game.html"
              className="hidden md:inline-block hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Download HTML
            </a>
          </nav>

          {/* Zone 3: Balance Readout */}
          <div className="font-mono-tabular font-semibold text-sm sm:text-base text-emerald-400 whitespace-nowrap shrink-0">
            ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </header>

      {/* Main Arena Workspace */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto p-3 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 items-start">
        {/* Left Sidebar on Desktop, Below on Mobile */}
        <div className="order-2 lg:order-1">
          <LiveBetsSidebar
            livePlayers={livePlayers}
            myBets={myBets}
            history={history}
            onInspectRound={(round) => {
              setInspectedRound(round);
              setFairModalOpen(true);
            }}
          />
        </div>

        {/* Center-Right Stage: History Strip + Flight Canvas + Dual Bet Consoles */}
        <section className="order-1 lg:order-2 flex flex-col gap-3 min-w-0">
          {/* Recent Multipliers Strip */}
          <div className="rounded-xl bg-[#141822] border border-white/10 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <div
                className={`flex items-center gap-1.5 min-w-0 flex-1 ${
                  showFullHistory ? 'flex-wrap' : 'overflow-x-auto no-scrollbar'
                }`}
              >
                {displayedHistory.map((item) => {
                  const tone =
                    item.crashPoint >= 10
                      ? 'text-amber-300 bg-[#251E12] border-amber-500/25 hover:border-amber-400/50'
                      : item.crashPoint >= 2
                      ? 'text-violet-300 bg-[#1B182B] border-violet-500/25 hover:border-violet-400/50'
                      : 'text-sky-300 bg-[#111A26] border-sky-500/20 hover:border-sky-400/45';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setInspectedRound(item);
                        setFairModalOpen(true);
                      }}
                      title={`Inspect Round #${item.id} SHA-256 proof`}
                      className={`px-2.5 py-1 rounded-md border font-mono-tabular text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${tone}`}
                    >
                      {item.crashPoint.toFixed(2)}x
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowFullHistory((v) => !v)}
                aria-label={showFullHistory ? 'Collapse round history' : 'Expand round history'}
                className="p-1.5 rounded-md bg-[#0B0D12] border border-white/10 text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                {showFullHistory ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Primary Flight Stage */}
          <FlightCanvas
            phase={phase}
            multiplier={multiplier}
            elapsedFlightSec={elapsedFlightSec}
            crashElapsedSec={crashElapsedSec}
            countdownSec={countdownSec}
            totalCountdownSec={WAITING_DURATION_SEC}
            roundId={roundId}
            toasts={toasts}
          />

          {/* Dual Independent Betting Consoles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BetPanel
              slot={slots[0]}
              phase={phase}
              multiplier={multiplier}
              balance={balance}
              onUpdateSlot={handleUpdateSlot}
              onPlaceOrQueueBet={handlePlaceOrQueueBet}
              onCancelBet={handleCancelBet}
              onCashOut={(id) => performCashOut(id, multiplier)}
            />
            <BetPanel
              slot={slots[1]}
              phase={phase}
              multiplier={multiplier}
              balance={balance}
              onUpdateSlot={handleUpdateSlot}
              onPlaceOrQueueBet={handlePlaceOrQueueBet}
              onCancelBet={handleCancelBet}
              onCashOut={(id) => performCashOut(id, multiplier)}
            />
          </div>
        </section>
      </main>

      {/* Modals */}
      <ProvablyFairModal
        isOpen={fairModalOpen}
        onClose={() => setFairModalOpen(false)}
        selectedRound={inspectedRound}
        clientSeed={clientSeed}
        onChangeClientSeed={(seed) => setClientSeed(seed)}
        upcomingServerSeedHash={upcomingServerHash}
      />
    </div>
  );
}
