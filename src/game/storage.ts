import { DifficultyId, ScoreRecord, ShipId } from './types';

const SCORES_KEY = 'sky_striker_scores_v1';
const MUTE_KEY = 'sky_striker_muted_v1';
const AUTOFIRE_KEY = 'sky_striker_autofire_v1';

export function loadScoreRecords(): ScoreRecord[] {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 5);
  } catch {
    return [];
  }
}

export function getBestScore(): number {
  const records = loadScoreRecords();
  return records.length > 0 ? records[0].score : 0;
}

export function saveScoreRecord(entry: {
  score: number;
  wave: number;
  shipId: ShipId;
  difficulty: DifficultyId;
  kills: number;
  maxCombo: number;
}): { records: ScoreRecord[]; isNewBest: boolean } {
  const existing = loadScoreRecords();
  const prevBest = existing.length > 0 ? existing[0].score : 0;
  const isNewBest = entry.score > 0 && entry.score > prevBest;

  if (entry.score <= 0) {
    return { records: existing, isNewBest: false };
  }

  const now = new Date();
  const dateLabel = `${now.getMonth() + 1}/${now.getDate()}`;
  const record: ScoreRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    score: Math.floor(entry.score),
    wave: entry.wave,
    shipId: entry.shipId,
    difficulty: entry.difficulty,
    kills: entry.kills,
    maxCombo: entry.maxCombo,
    date: dateLabel,
  };

  const next = [...existing, record]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  try {
    window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  return { records: next, isNewBest };
}

export function loadMutedPref(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMutedPref(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function loadAutoFirePref(): boolean {
  try {
    const val = window.localStorage.getItem(AUTOFIRE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function saveAutoFirePref(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTOFIRE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}
