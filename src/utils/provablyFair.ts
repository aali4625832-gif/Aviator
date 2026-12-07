import { PlayerBetRow } from '../types/aviator';

export function generateRandomHex(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Computes a deterministic Provably Fair crash point from Server Seed, Client Seed, and Nonce.
 * Uses standard 3% house edge (3/100 instant 1.00x risk + heavy-tail inverse distribution).
 */
export async function computeCrashPoint(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): Promise<{ crashPoint: number; combinedHash: string }> {
  const combinedHash = await sha256Hex(`${serverSeed}:${clientSeed}:${nonce}`);

  // 1 in 33 chance (~3% house edge) for instant 1.00x takeoff crash
  const edgeCheck = parseInt(combinedHash.slice(0, 8), 16);
  if (edgeCheck % 33 === 0) {
    return { crashPoint: 1.0, combinedHash };
  }

  // Use next 52 bits for uniform float in [0, 1)
  const slice52 = combinedHash.slice(8, 21); // 13 hex chars = 52 bits
  const intVal = parseInt(slice52, 16);
  const maxVal = Math.pow(2, 52);
  const r = intVal / maxVal;

  // Classic crash formula: 0.99 / (1 - r)
  const raw = 0.99 / (1 - r);
  const clamped = Math.min(1000, Math.max(1.01, Math.floor(raw * 100) / 100));

  return { crashPoint: clamped, combinedHash };
}

/**
 * Multiplier as a function of elapsed flight seconds.
 * Smooth exponential climb matching real Aviator pacing.
 */
export function multiplierAtTime(elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) return 1.0;
  return Math.max(1.0, Math.exp(0.068 * elapsedSeconds));
}

export function timeForMultiplier(multiplier: number): number {
  if (multiplier <= 1.0) return 0;
  return Math.log(multiplier) / 0.068;
}

const MASK_PREFIXES = [
  'a', 'r', 'v', 's', 'k', 'm', 'p', 'd', 'n', 't', 'z', 'h', 'b', 'g', 'j', 'l',
  'ra', 'vi', 'ak', 'sa', 'ro', 'pr', 'an', 'ka', 'de', 'ma', 'ni', 'su', 'ar', 'ha'
];

const HANDLE_ROOTS = [
  'rahul', 'vikram', 'rohan', 'arjun', 'kiran', 'deepak', 'aman', 'kabir',
  'priya', 'neha', 'zoya', 'sasha', 'anita', 'maya', 'riya', 'tara',
  'king', 'lucky', 'pilot', 'boss', 'flyer', 'ace', 'tiger', 'falcon',
  'dev', 'omar', 'tariq', 'lucas', 'elena', 'liam', 'noah', 'sidd'
];

const AVATAR_COLORS = [
  '#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed',
  '#0891b2', '#db2777', '#4f46e5', '#0d9488', '#ea580c'
];

const SMALL_STAKES = [10, 10, 15, 20, 20, 25, 30, 40, 50, 50, 75, 100, 100, 150];

function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateRealisticName(rng: () => number): { name: string; initials: string } {
  if (rng() < 0.65) {
    const prefix = MASK_PREFIXES[Math.floor(rng() * MASK_PREFIXES.length)];
    const suffix = rng() < 0.45 ? String(Math.floor(rng() * 10)) : String(10 + Math.floor(rng() * 90));
    const name = `${prefix}***${suffix}`;
    const initials = (prefix[0] + (prefix[1] || suffix[0])).toUpperCase();
    return { name, initials };
  }
  const root = HANDLE_ROOTS[Math.floor(rng() * HANDLE_ROOTS.length)];
  const sep = rng() < 0.35 ? '_' : rng() < 0.65 ? '' : '.';
  const num = rng() < 0.5 ? String(Math.floor(1 + rng() * 99)).padStart(2, '0') : String(100 + Math.floor(rng() * 899));
  const styledRoot = rng() < 0.4 ? root[0].toUpperCase() + root.slice(1) : root;
  const name = `${styledRoot}${sep}${num}`;
  const initials = root.slice(0, 2).toUpperCase();
  return { name, initials };
}

function generateRealisticStake(rng: () => number): number {
  const bucket = rng();
  if (bucket < 0.87) {
    return SMALL_STAKES[Math.floor(rng() * SMALL_STAKES.length)];
  }
  if (bucket < 0.97) {
    return Math.round((150 + rng() * 600) / 50) * 50;
  }
  if (bucket < 0.993) {
    return Math.round((800 + rng() * 2200) / 100) * 100;
  }
  return Math.round((3500 + rng() * 7000) / 500) * 500;
}

export function generateSimulatedPlayers(roundId: number): PlayerBetRow[] {
  const rng = createSeededRng(roundId * 2654435761 + Math.floor(Math.random() * 100000));
  const count = 5800 + Math.floor(rng() * 3401); // 5,800 to 9,200 bets
  const players: PlayerBetRow[] = new Array(count);
  let totalStake = 0;

  for (let idx = 0; idx < count; idx++) {
    const { name, initials } = generateRealisticName(rng);
    const stake = generateRealisticStake(rng);
    totalStake += stake;

    // Realistic target cashout distribution starting from 1.05x
    const roll = rng();
    let targetCashOut = 1.45;
    if (roll < 0.38) {
      targetCashOut = Number((1.05 + roll * 1.45).toFixed(2));
    } else if (roll < 0.80) {
      targetCashOut = Number((1.6 + (roll - 0.38) * 4.5).toFixed(2));
    } else if (roll < 0.95) {
      targetCashOut = Number((3.5 + (roll - 0.80) * 19).toFixed(2));
    } else {
      targetCashOut = Number((7.0 + (roll - 0.95) * 130).toFixed(2));
    }

    players[idx] = {
      id: `sim-${roundId}-${idx}`,
      playerName: name,
      avatarInitials: initials,
      avatarColor: AVATAR_COLORS[Math.floor(rng() * AVATAR_COLORS.length)],
      stake,
      targetCashOut,
      cashedOutAt: null,
      payout: null,
    };
  }

  // Keep total stake naturally around ₹10,00,000 - ₹14,80,000
  let guard = 0;
  while (totalStake > 1480000 && guard < count) {
    const pick = Math.floor(rng() * count);
    if (players[pick].stake > 500) {
      const replacement = SMALL_STAKES[Math.floor(rng() * SMALL_STAKES.length)];
      totalStake -= players[pick].stake - replacement;
      players[pick].stake = replacement;
    }
    guard++;
  }
  guard = 0;
  while (totalStake < 1020000 && guard < count) {
    const pick = Math.floor(rng() * count);
    if (players[pick].stake <= 150) {
      const upgrade = Math.round((600 + rng() * 2400) / 100) * 100;
      totalStake += upgrade - players[pick].stake;
      players[pick].stake = upgrade;
    }
    guard++;
  }

  // Ensure the top visible rows have a lively mix of small/medium bets + 1-2 bigger bets
  let bigPlaced = 0;
  for (let i = 10; i < count && bigPlaced < 2; i++) {
    if (players[i].stake >= 3500) {
      const swapIdx = 1 + Math.floor(rng() * 7);
      if (players[swapIdx].stake < 1000) {
        const tmp = players[swapIdx];
        players[swapIdx] = players[i];
        players[i] = tmp;
        bigPlaced++;
      }
    }
  }

  return players;
}
