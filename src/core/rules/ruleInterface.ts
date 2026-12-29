/**
 * Shared Tournament Rule Interface for all international disciplines:
 * - Pool 8-Ball (WPA)
 * - Pool 9-Ball & 10-Ball (Matchroom / Pro)
 * - Carom 3-Cushion (UMB) & Carom Libre
 * - Snooker 6-Red & 15-Red (WPBSA)
 * - Shot Lab (Sandbox)
 */

import { BallState, ShotTelemetry } from '../physicsEngine';
import { GameModeId, TableGeometrySpec } from '../tableGeometry';

export type PlayerGroup = 'solids' | 'stripes' | null;

export interface PlayerMatchState {
  id: 0 | 1;
  name: string;
  isAI: boolean;
  /** Frames/racks won in the match race */
  framesWon: number;
  /** Points in current frame (Snooker points, Carom caroms, Pool balls pocketed) */
  frameScore: number;
  /** Current inning break / run */
  currentRun: number;
  /** Best run / highest break achieved in this match */
  highRun: number;
  /** Pool 8-ball group assignment */
  group: PlayerGroup;
  /** Accent color for broadcast HUD */
  accentHex: string;
  /** Remaining Shot Clock extension (1 per frame) */
  extensionAvailable: boolean;
}

export interface RuleState {
  mode: GameModeId;
  activePlayer: 0 | 1;
  isBreakShot: boolean;
  /** Pool 8-Ball open table */
  tableOpen: boolean;
  /** Ball-in-hand placement state */
  ballInHand: boolean;
  ballInHandZone: 'anywhere' | 'kitchen' | 'baulk_d' | 'none';
  /** Pool 9-Ball push-out availability right after legal break */
  pushOutAvailable: boolean;
  pushOutDeclared: boolean;
  /** Call pocket requirement (Pool 8-Ball optional / Pool 10-Ball mandatory) */
  callPocketRequired: boolean;
  calledBallId: string | null;
  calledPocketId: number | null;
  /** Snooker state */
  snookerTarget: 'red' | 'color' | 'clearance';
  snookerNextColorNumber: number; // 2=yellow, 3=green, 4=brown, 5=blue, 6=pink, 7=black
  snookerFreeBall: boolean;
  /** Carom state */
  caromTargetPoints: number;
  caromActiveCueBallId: 'carom_white' | 'carom_yellow';
  /** Status banner headline & detail */
  statusHeadline: string;
  statusDetail: string;
  /** Last shot award highlight (e.g. "CENTURY BREAK!", "3 BĂNG GHI ĐIỂM!", "FOUL +4") */
  calloutBanner: string | null;
  frameOver: boolean;
  frameWinner: 0 | 1 | null;
  matchOver: boolean;
  matchWinner: 0 | 1 | null;
  raceTo: number;
}

export interface RuleShotEvaluation {
  scored: boolean;
  pointsAwarded: number;
  foul: boolean;
  foulReason: string | null;
  foulPenaltyPoints: number;
  keepTurn: boolean;
  ballInHand: boolean;
  ballInHandZone: 'anywhere' | 'kitchen' | 'baulk_d' | 'none';
  ballsToRespot: Array<{ ballId: string; x: number; z: number }>;
  frameOver: boolean;
  frameWinner: 0 | 1 | null;
  callout: string | null;
  summary: string;
}

export interface BilliardsRuleSet {
  readonly mode: GameModeId;
  readonly displayName: string;
  readonly shortName: string;
  readonly subtitle: string;
  /** Create initial racked balls for a fresh frame */
  createInitialRack(table: TableGeometrySpec): BallState[];
  /** Initialize rule state for a fresh frame */
  createInitialRuleState(raceTo: number, callPocketEnabled: boolean): RuleState;
  /** Get active cue ball ID (in Carom, Player 0 uses White, Player 1 uses Yellow!) */
  getActiveCueBallId(ruleState: RuleState): string;
  /** Return IDs of legal target balls for current shooter (used by AI & aim guide) */
  getLegalTargetBallIds(balls: BallState[], ruleState: RuleState, players: [PlayerMatchState, PlayerMatchState]): string[];
  /** Evaluate shot telemetry after all balls come to rest */
  evaluateShot(
    balls: BallState[],
    telemetry: ShotTelemetry,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState],
    table: TableGeometrySpec
  ): RuleShotEvaluation;
}

/** Standard official Aramith ball color palette */
export const POOL_BALL_COLORS: Record<number, string> = {
  0: '#f7f4ec', // Cue ball
  1: '#f0c419', // Yellow
  2: '#1b4fb8', // Blue
  3: '#cc2424', // Red
  4: '#572485', // Purple
  5: '#e86117', // Orange
  6: '#176e38', // Green
  7: '#7d1c22', // Maroon
  8: '#141518', // Black 8
  9: '#f0c419',
  10: '#1b4fb8',
  11: '#cc2424',
  12: '#572485',
  13: '#e86117',
  14: '#176e38',
  15: '#7d1c22',
};

/** Helper to find a collision-free spot near (targetX, targetZ) on table */
export function findOpenSpot(
  balls: BallState[],
  targetX: number,
  targetZ: number,
  table: TableGeometrySpec,
  excludeId?: string
): { x: number; z: number } {
  const R = table.ballRadius;
  const minDist = R * 2.08;
  const clampX = (x: number) => Math.max(-table.halfLength + R * 1.4, Math.min(table.halfLength - R * 1.4, x));
  const clampZ = (z: number) => Math.max(-table.halfWidth + R * 1.4, Math.min(table.halfWidth - R * 1.4, z));

  const isFree = (cx: number, cz: number) => {
    for (const b of balls) {
      if (b.pocketed || b.id === excludeId) continue;
      if (Math.hypot(b.x - cx, b.z - cz) < minDist) return false;
    }
    return true;
  };

  const baseX = clampX(targetX);
  const baseZ = clampZ(targetZ);
  if (isFree(baseX, baseZ)) return { x: baseX, z: baseZ };

  // Shift along foot-to-head axis first (official rule), then spiral outward
  for (let step = 1; step <= 24; step++) {
    const cx = clampX(baseX + step * R * 0.65);
    if (isFree(cx, baseZ)) return { x: cx, z: baseZ };
    const cxBack = clampX(baseX - step * R * 0.65);
    if (isFree(cxBack, baseZ)) return { x: cxBack, z: baseZ };
  }
  for (let ring = 1; ring <= 14; ring++) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const cx = clampX(baseX + Math.cos(ang) * ring * R * 1.1);
      const cz = clampZ(baseZ + Math.sin(ang) * ring * R * 1.1);
      if (isFree(cx, cz)) return { x: cx, z: cz };
    }
  }
  return { x: baseX, z: baseZ };
}
