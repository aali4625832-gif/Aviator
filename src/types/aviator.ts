export type FlightPhase = 'WAITING' | 'FLYING' | 'CRASHED';

export interface RoundRecord {
  id: number;
  crashPoint: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  combinedHash: string;
  timestamp: number;
}

export interface BetSlotState {
  slotId: 1 | 2;
  mode: 'bet' | 'auto';
  stake: number;
  autoBet: boolean;
  autoCashOutEnabled: boolean;
  autoCashOutAt: number;
  status: 'idle' | 'queued' | 'active' | 'cashed_out';
  activeStake: number;
  cashedOutMultiplier: number | null;
  payout: number | null;
}

export interface PlayerBetRow {
  id: string;
  playerName: string;
  avatarInitials: string;
  avatarColor: string;
  stake: number;
  targetCashOut: number;
  cashedOutAt: number | null;
  payout: number | null;
  isUser?: boolean;
}

export interface MyBetRecord {
  id: string;
  roundId: number;
  timestamp: number;
  stake: number;
  cashedOutAt: number | null;
  crashPoint: number;
  payout: number;
  profit: number;
  won: boolean;
}

export interface CashoutToast {
  id: string;
  slotId: 1 | 2;
  multiplier: number;
  payout: number;
  profit: number;
}
