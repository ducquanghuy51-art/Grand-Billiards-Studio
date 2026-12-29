/**
 * Shot History, Time-Travel Undo/Redo, Slow-Mo 0.35x Replay Buffer,
 * and localStorage Career Statistics & Autosave Manager.
 * Pure TypeScript (safe storage guards so Node tests run cleanly without window).
 */

import { BallState, Quaternion4, ShotInput, cloneBalls } from './physicsEngine';
import { GameModeId, TableStandard } from './tableGeometry';
import { PlayerMatchState, RuleState } from './rules/ruleInterface';

export interface ReplayBallFrame {
  id: string;
  x: number;
  y: number;
  z: number;
  quat: Quaternion4;
  pocketed: boolean;
  dropProgress: number;
}

export interface ReplaySnapshotFrame {
  time: number;
  balls: ReplayBallFrame[];
}

export interface ShotRecord {
  id: number;
  timestamp: number;
  playerName: string;
  playerId: 0 | 1;
  mode: GameModeId;
  shotInput: ShotInput;
  speedKmh: number;
  cushionsHit: number;
  cushionsBeforeSecond: number;
  pocketedCount: number;
  pointsAwarded: number;
  foul: boolean;
  summary: string;
  callout: string | null;
  /** Exact table & rule snapshot BEFORE this shot (for Time-Travel & Retry Exact Shot) */
  preBalls: BallState[];
  preRuleState: RuleState;
  prePlayers: [PlayerMatchState, PlayerMatchState];
  /** Recorded motion frames for 0.35x Slow-Mo Replay */
  replayFrames: ReplaySnapshotFrame[];
}

export interface CareerStats {
  matchesPlayed: number;
  matchesWon: number;
  shotsTaken: number;
  ballsPocketed: number;
  caromHighRun: number;
  snookerHighestBreak: number;
  threeCushionScored: number;
}

export interface SavedSessionSnapshot {
  mode: GameModeId;
  sandboxStandard: TableStandard;
  balls: BallState[];
  ruleState: RuleState;
  players: [PlayerMatchState, PlayerMatchState];
  savedAt: number;
}

const STATS_STORAGE_KEY = 'grand_billiards_studio_career_v1';
const AUTOSAVE_STORAGE_KEY = 'grand_billiards_studio_autosave_v1';

export const DEFAULT_CAREER_STATS: CareerStats = {
  matchesPlayed: 0,
  matchesWon: 0,
  shotsTaken: 0,
  ballsPocketed: 0,
  caromHighRun: 0,
  snookerHighestBreak: 0,
  threeCushionScored: 0,
};

function safeGetStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadCareerStats(): CareerStats {
  const storage = safeGetStorage();
  if (!storage) return { ...DEFAULT_CAREER_STATS };
  try {
    const raw = storage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAREER_STATS };
    return { ...DEFAULT_CAREER_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CAREER_STATS };
  }
}

export function saveCareerStats(stats: CareerStats): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore quota errors
  }
}

export function loadSavedSession(): SavedSessionSnapshot | null {
  const storage = safeGetStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSessionSnapshot;
  } catch {
    return null;
  }
}

export function saveActiveSession(snapshot: SavedSessionSnapshot): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}

export function clearSavedSession(): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function captureReplayFrame(time: number, balls: BallState[]): ReplaySnapshotFrame {
  return {
    time,
    balls: balls.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      z: b.z,
      quat: { ...b.quat },
      pocketed: b.pocketed,
      dropProgress: b.dropProgress,
    })),
  };
}

export class ShotHistoryManager {
  private records: ShotRecord[] = [];
  private redoStack: ShotRecord[] = [];
  private nextId = 1;
  private readonly maxRecords = 60;

  public clear(): void {
    this.records = [];
    this.redoStack = [];
    this.nextId = 1;
  }

  public getRecords(): readonly ShotRecord[] {
    return this.records;
  }

  public getLastRecord(): ShotRecord | null {
    return this.records.length > 0 ? this.records[this.records.length - 1] : null;
  }

  public canUndo(): boolean {
    return this.records.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public pushRecord(entry: Omit<ShotRecord, 'id' | 'timestamp'>): ShotRecord {
    const record: ShotRecord = {
      ...entry,
      id: this.nextId++,
      timestamp: Date.now(),
      preBalls: cloneBalls(entry.preBalls),
      preRuleState: { ...entry.preRuleState },
      prePlayers: [{ ...entry.prePlayers[0] }, { ...entry.prePlayers[1] }],
    };
    this.records.push(record);
    this.redoStack = [];
    if (this.records.length > this.maxRecords) {
      // Drop replay frames from very old records to stay memory-lean
      this.records.shift();
    }
    // Keep replay frames only on the 5 most recent shots to cap memory footprint
    if (this.records.length > 5) {
      this.records[this.records.length - 6].replayFrames = [];
    }
    return record;
  }

  /** Step back 1 shot and return its pre-shot snapshot */
  public undo(): ShotRecord | null {
    const rec = this.records.pop();
    if (!rec) return null;
    this.redoStack.push(rec);
    return rec;
  }

  /** Re-apply undone shot record (returns record whose shot can be re-inspected) */
  public redo(): ShotRecord | null {
    const rec = this.redoStack.pop();
    if (!rec) return null;
    this.records.push(rec);
    return rec;
  }

  /** Jump directly back to any historical shot index (Time-Travel) */
  public travelToRecordId(recordId: number): ShotRecord | null {
    const idx = this.records.findIndex((r) => r.id === recordId);
    if (idx === -1) return null;
    const target = this.records[idx];
    // Trim records from idx onward so timeline restarts cleanly from that exact state
    this.records = this.records.slice(0, idx);
    this.redoStack = [target];
    return target;
  }
}
