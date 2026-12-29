/**
 * Imperative Championship Match Session Orchestrator (Pure TypeScript)
 * Coordinates:
 *  - All 7 modes (Pool 8/9/10-Ball, Carom 3-Cushion/Libre, Snooker 6/15-Red, Shot Lab)
 *  - 6-DOF PhysicsEngine + RuleSet evaluation
 *  - 4-tier AIProPlayer with smooth timed aiming & stroke
 *  - Shot Clock (35s + 1 Extension per frame)
 *  - Chalk coverage & miscue toggle
 *  - Time-Travel Undo / Redo / Retry Exact Shot / 0.35x Slow-Mo Replay
 *  - Discrete HudSnapshot emission (zero 60Hz React state spam)
 */

import { AIDifficulty, AIProPlayer } from './aiProPlayer';
import {
  BallState,
  PhysicsEngine,
  PhysicsEvent,
  ShotInput,
  cloneBalls,
} from './physicsEngine';
import { CaromRules } from './rules/caromRules';
import { Pool8BallRules } from './rules/pool8Ball';
import { Pool9And10BallRules } from './rules/pool9And10Ball';
import {
  BilliardsRuleSet,
  PlayerMatchState,
  RuleState,
  findOpenSpot,
} from './rules/ruleInterface';
import { SnookerRules } from './rules/snookerRules';
import {
  CareerStats,
  ReplaySnapshotFrame,
  ShotHistoryManager,
  ShotRecord,
  captureReplayFrame,
  loadCareerStats,
  saveActiveSession,
  saveCareerStats,
} from './shotHistory';
import {
  GameModeId,
  TableGeometrySpec,
  TableStandard,
  getTableSpecForMode,
  isBehindHeadString,
  isInsideBaulkD,
} from './tableGeometry';

export type OpponentType = 'ai' | 'local_2p';
export type SessionPhase = 'aiming' | 'ball_in_hand' | 'shooting' | 'ai_thinking' | 'replay' | 'frame_over' | 'match_over';

export interface MatchConfig {
  mode: GameModeId;
  opponentType: OpponentType;
  aiDifficulty: AIDifficulty;
  raceTo: number;
  shotClockEnabled: boolean;
  shotClockSeconds: number;
  callPocketEnabled: boolean;
  miscueEnabled: boolean;
  sandboxStandard: TableStandard;
  player1Name: string;
  player2Name: string;
}

export interface HudSnapshot {
  phase: SessionPhase;
  config: MatchConfig;
  table: TableGeometrySpec;
  ruleState: RuleState;
  players: [PlayerMatchState, PlayerMatchState];
  activeCueBallId: string;
  legalTargetIds: string[];
  chalkLevel: number;
  shotClockRemaining: number;
  /** Live cushion counter during Carom shot */
  liveCushionCount: number;
  /** Remaining balls summary for HUD tray */
  ballsSummary: Array<{
    id: string;
    number: number;
    kind: string;
    colorHex: string;
    pocketed: boolean;
    points: number;
  }>;
  canUndo: boolean;
  canRedo: boolean;
  canReplayLastShot: boolean;
  replayProgress: number;
  shotRecords: readonly ShotRecord[];
  careerStats: CareerStats;
  lastCallout: string | null;
  lastShotSummary: string;
  /** Dramatic shot flag for broadcast camera & replay prompt */
  isDramaticShotAvailable: boolean;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mode: 'pool_8ball',
  opponentType: 'ai',
  aiDifficulty: 'club',
  raceTo: 3,
  shotClockEnabled: true,
  shotClockSeconds: 35,
  callPocketEnabled: true,
  miscueEnabled: true,
  sandboxStandard: 'pool',
  player1Name: 'Cơ Thủ 1',
  player2Name: 'AI Đấu Trường',
};

export function createRuleSet(mode: GameModeId, sandboxStandard: TableStandard = 'pool'): BilliardsRuleSet {
  switch (mode) {
    case 'pool_8ball':
      return new Pool8BallRules();
    case 'pool_9ball':
      return new Pool9And10BallRules('pool_9ball');
    case 'pool_10ball':
      return new Pool9And10BallRules('pool_10ball');
    case 'carom_3cushion':
      return new CaromRules('carom_3cushion', 15);
    case 'carom_libre':
      return new CaromRules('carom_libre', 25);
    case 'snooker_6red':
      return new SnookerRules('snooker_6red');
    case 'snooker_15red':
      return new SnookerRules('snooker_15red');
    case 'shot_lab':
      if (sandboxStandard === 'carom') return new CaromRules('carom_3cushion', 99);
      if (sandboxStandard === 'snooker') return new SnookerRules('snooker_6red');
      return new Pool8BallRules();
  }
}

export class GameSession {
  public config: MatchConfig;
  public table: TableGeometrySpec;
  public ruleSet: BilliardsRuleSet;
  public ruleState: RuleState;
  public players: [PlayerMatchState, PlayerMatchState];
  public physics: PhysicsEngine;
  public history = new ShotHistoryManager();
  public careerStats: CareerStats;
  public phase: SessionPhase = 'aiming';

  // Aim & cue settings owned by session (mutated smoothly without React re-renders)
  public aimAngle = 0;
  public spinX = 0;
  public spinY = 0;
  public elevationDeg = 0;
  public chalkLevel = 1.0;

  // Shot clock
  public shotClockRemaining = 35;
  private lastEmittedClockSec = 35;

  // Live shot recording & replay
  private preShotBalls: BallState[] = [];
  private preShotRuleState: RuleState | null = null;
  private preShotPlayers: [PlayerMatchState, PlayerMatchState] | null = null;
  private activeShotInput: ShotInput | null = null;
  private currentReplayFrames: ReplaySnapshotFrame[] = [];
  private replaySampleAccum = 0;
  private replayPlaybackTime = 0;
  private replayTargetFrames: ReplaySnapshotFrame[] = [];
  private liveCushionCount = 0;
  private isDramaticShotAvailable = false;

  // AI execution state
  private ai = new AIProPlayer();
  private aiDelayTimer = 0;
  private pendingAIShot: ShotInput | null = null;

  // Event callbacks
  private onHudUpdate?: (snap: HudSnapshot) => void;
  private onPhysicsEvent?: (ev: PhysicsEvent) => void;
  private onShotClockTick?: (secondsLeft: number) => void;
  private onApplause?: () => void;

  constructor(
    initialConfig: Partial<MatchConfig> = {},
    callbacks?: {
      onHudUpdate?: (snap: HudSnapshot) => void;
      onPhysicsEvent?: (ev: PhysicsEvent) => void;
      onShotClockTick?: (secondsLeft: number) => void;
      onApplause?: () => void;
    }
  ) {
    this.config = { ...DEFAULT_MATCH_CONFIG, ...initialConfig };
    this.onHudUpdate = callbacks?.onHudUpdate;
    this.onPhysicsEvent = callbacks?.onPhysicsEvent;
    this.onShotClockTick = callbacks?.onShotClockTick;
    this.onApplause = callbacks?.onApplause;
    this.careerStats = loadCareerStats();

    this.table = getTableSpecForMode(this.config.mode, this.config.sandboxStandard);
    this.ruleSet = createRuleSet(this.config.mode, this.config.sandboxStandard);
    this.physics = new PhysicsEngine(this.table, (ev) => this.handlePhysicsEvent(ev));
    this.players = this.createInitialPlayers();
    this.ruleState = this.ruleSet.createInitialRuleState(
      this.config.raceTo,
      this.config.callPocketEnabled
    );

    this.setupFreshFrame(true);
  }

  private createInitialPlayers(): [PlayerMatchState, PlayerMatchState] {
    const isAI = this.config.opponentType === 'ai' && this.config.mode !== 'shot_lab';
    const isCarom =
      this.config.mode === 'carom_3cushion' ||
      this.config.mode === 'carom_libre' ||
      (this.config.mode === 'shot_lab' && this.config.sandboxStandard === 'carom');

    const p2Name =
      this.config.mode === 'shot_lab'
        ? 'Phòng Tập'
        : isAI
          ? `AI ${this.config.aiDifficulty === 'world_champion' ? 'Vô Địch' : this.config.aiDifficulty === 'pro' ? 'Pro' : this.config.aiDifficulty === 'club' ? 'CLB' : 'Tập Sự'}`
          : !this.config.player2Name || this.config.player2Name === 'AI Đấu Trường'
            ? 'Cơ Thủ 2'
            : this.config.player2Name;

    return [
      {
        id: 0,
        name: this.config.player1Name || 'Cơ Thủ 1',
        isAI: false,
        framesWon: 0,
        frameScore: 0,
        currentRun: 0,
        highRun: 0,
        group: null,
        accentHex: isCarom ? '#f4f1ea' : '#e0b857',
        extensionAvailable: true,
      },
      {
        id: 1,
        name: p2Name,
        isAI,
        framesWon: 0,
        frameScore: 0,
        currentRun: 0,
        highRun: 0,
        group: null,
        accentHex: isCarom ? '#f4c524' : '#38bdf8',
        extensionAvailable: true,
      },
    ];
  }

  public startNewMatch(partialConfig?: Partial<MatchConfig>): void {
    if (partialConfig) {
      this.config = { ...this.config, ...partialConfig };
    }
    this.table = getTableSpecForMode(this.config.mode, this.config.sandboxStandard);
    this.ruleSet = createRuleSet(this.config.mode, this.config.sandboxStandard);
    this.physics.setTable(this.table);
    this.players = this.createInitialPlayers();
    this.history.clear();
    this.chalkLevel = 1.0;
    this.isDramaticShotAvailable = false;
    this.setupFreshFrame(true);
  }

  public setupFreshFrame(resetActivePlayer = false): void {
    const prevStarter = resetActivePlayer ? 0 : (this.ruleState.activePlayer === 0 ? 1 : 0);
    this.ruleState = this.ruleSet.createInitialRuleState(
      this.config.raceTo,
      this.config.callPocketEnabled
    );
    this.ruleState.activePlayer = prevStarter;
    this.players[0].frameScore = 0;
    this.players[0].currentRun = 0;
    this.players[0].group = null;
    this.players[0].extensionAvailable = true;
    this.players[1].frameScore = 0;
    this.players[1].currentRun = 0;
    this.players[1].group = null;
    this.players[1].extensionAvailable = true;

    const rack = this.ruleSet.createInitialRack(this.table);
    const cueId = this.ruleSet.getActiveCueBallId(this.ruleState);
    this.physics.setBalls(rack, cueId);

    this.spinX = 0;
    this.spinY = 0;
    this.elevationDeg = 0;
    this.liveCushionCount = 0;
    this.resetShotClock();
    this.autoAimAtNearestLegalTarget();

    if (this.players[this.ruleState.activePlayer].isAI) {
      this.beginAITurn();
    } else {
      this.phase = 'aiming';
    }
    this.emitHud();
  }

  public getActiveCueBallId(): string {
    return this.ruleSet.getActiveCueBallId(this.ruleState);
  }

  public getLegalTargetIds(): string[] {
    return this.ruleSet.getLegalTargetBallIds(this.physics.balls, this.ruleState, this.players);
  }

  public autoAimAtNearestLegalTarget(): void {
    const cue = this.physics.getCueBall();
    if (!cue || cue.pocketed) return;
    const legalIds = this.getLegalTargetIds();
    let best: BallState | null = null;
    let bestDist = Infinity;
    for (const id of legalIds) {
      const b = this.physics.balls.find((x) => x.id === id && !x.pocketed);
      if (!b) continue;
      const d = Math.hypot(b.x - cue.x, b.z - cue.z);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    if (best) {
      this.aimAngle = Math.atan2(best.z - cue.z, best.x - cue.x);
    } else {
      this.aimAngle = 0;
    }
  }

  public focusOnBall(ballId: string): boolean {
    const cue = this.physics.getCueBall();
    const target = this.physics.balls.find((b) => b.id === ballId && !b.pocketed);
    if (!cue || !target || target.id === cue.id) return false;
    this.aimAngle = Math.atan2(target.z - cue.z, target.x - cue.x);
    return true;
  }

  public chalkCue(): void {
    this.chalkLevel = 1.0;
    this.emitHud();
  }

  public declarePushOut(): void {
    if (!this.ruleState.pushOutAvailable || this.phase !== 'aiming') return;
    this.ruleState.pushOutDeclared = true;
    this.ruleState.pushOutAvailable = false;
    this.ruleState.statusHeadline = 'Đẩy Bi Chiến Thuật (Push-Out)';
    this.ruleState.statusDetail = 'Đánh bi cái tới vị trí thuận lợi — không cần chạm bi nhỏ nhất hay chạm băng.';
    this.emitHud();
  }

  public setCalledPocket(pocketId: number | null): void {
    this.ruleState.calledPocketId = pocketId;
    this.emitHud();
  }

  public useShotClockExtension(): boolean {
    const p = this.players[this.ruleState.activePlayer];
    if (!this.config.shotClockEnabled || !p.extensionAvailable || this.phase !== 'aiming') {
      return false;
    }
    p.extensionAvailable = false;
    this.shotClockRemaining += 30;
    this.lastEmittedClockSec = Math.ceil(this.shotClockRemaining);
    this.ruleState.calloutBanner = 'GIA HẠN +30 GIÂY';
    this.emitHud();
    return true;
  }

  /** Move cue ball during Ball-in-Hand or ANY ball in Shot Lab sandbox */
  public moveBallTo(ballId: string, x: number, z: number): boolean {
    const b = this.physics.balls.find((item) => item.id === ballId);
    if (!b) return false;
    const R = this.table.ballRadius;
    const minX = -this.table.halfLength + R * 1.15;
    const maxX = this.table.halfLength - R * 1.15;
    const minZ = -this.table.halfWidth + R * 1.15;
    const maxZ = this.table.halfWidth - R * 1.15;

    let nx = Math.max(minX, Math.min(maxX, x));
    let nz = Math.max(minZ, Math.min(maxZ, z));

    if (this.config.mode !== 'shot_lab' && this.phase === 'ball_in_hand') {
      if (this.ruleState.ballInHandZone === 'kitchen' && !isBehindHeadString(nx, this.table)) {
        nx = this.table.headStringX - R * 0.1;
      } else if (this.ruleState.ballInHandZone === 'baulk_d' && !isInsideBaulkD(nx, nz, this.table)) {
        // Project onto Baulk D semi-circle
        const dx = Math.min(0, nx - this.table.headStringX);
        const dist = Math.hypot(dx, nz);
        if (dist > this.table.baulkDRadius) {
          const s = (this.table.baulkDRadius - 0.005) / dist;
          nx = this.table.headStringX + dx * s;
          nz = nz * s;
        } else {
          nx = Math.min(this.table.headStringX, nx);
        }
      }
    }

    // Prevent overlap with other live balls
    for (const other of this.physics.balls) {
      if (other.id === b.id || other.pocketed) continue;
      const dist = Math.hypot(other.x - nx, other.z - nz);
      if (dist < R * 2.04) {
        const spot = findOpenSpot(this.physics.balls, nx, nz, this.table, b.id);
        nx = spot.x;
        nz = spot.z;
        break;
      }
    }

    b.x = nx;
    b.z = nz;
    b.y = b.radius;
    b.pocketed = false;
    b.dropProgress = 0;
    return true;
  }

  public confirmBallInHand(): void {
    if (this.phase !== 'ball_in_hand') return;
    this.ruleState.ballInHand = false;
    this.ruleState.ballInHandZone = 'none';
    this.phase = 'aiming';
    this.autoAimAtNearestLegalTarget();
    this.emitHud();
  }

  /** Execute a player or AI shot */
  public shoot(power: number, customInput?: Partial<ShotInput>): boolean {
    if (this.phase !== 'aiming' && this.phase !== 'ai_thinking') return false;
    const cue = this.physics.getCueBall();
    if (!cue || cue.pocketed) return false;

    const input: ShotInput = {
      aimAngle: customInput?.aimAngle ?? this.aimAngle,
      power: Math.max(0.03, Math.min(1, power)),
      spinX: customInput?.spinX ?? this.spinX,
      spinY: customInput?.spinY ?? this.spinY,
      elevationDeg: customInput?.elevationDeg ?? this.elevationDeg,
      chalkLevel: customInput?.chalkLevel ?? this.chalkLevel,
      miscueEnabled: customInput?.miscueEnabled ?? this.config.miscueEnabled,
      randomValue: customInput?.randomValue,
    };

    // Snapshot pre-shot state for Time-Travel & Shot Lab Retry
    this.preShotBalls = cloneBalls(this.physics.balls);
    this.preShotRuleState = { ...this.ruleState };
    this.preShotPlayers = [{ ...this.players[0] }, { ...this.players[1] }];
    this.activeShotInput = { ...input };
    this.currentReplayFrames = [captureReplayFrame(0, this.physics.balls)];
    this.replaySampleAccum = 0;
    this.liveCushionCount = 0;
    this.ruleState.calloutBanner = null;

    // Degrade chalk coverage slightly per shot (needs re-chalking every 3–4 shots)
    if (!this.players[this.ruleState.activePlayer].isAI) {
      const spinWear = 0.22 + Math.hypot(input.spinX, input.spinY) * 0.12;
      this.chalkLevel = Math.max(0, this.chalkLevel - spinWear);
    }

    this.physics.strikeCueBall(input);
    this.phase = 'shooting';
    this.careerStats.shotsTaken += 1;
    this.emitHud();
    return true;
  }

  /** Advance active simulation frame (called inside WebGL render loop, NO React spam) */
  public update(dt: number): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);

    if (this.phase === 'shooting') {
      this.physics.step(clampedDt);
      this.replaySampleAccum += clampedDt;
      if (this.replaySampleAccum >= 1 / 45) {
        this.replaySampleAccum = 0;
        this.currentReplayFrames.push(captureReplayFrame(this.physics.simTime, this.physics.balls));
      }

      if (!this.physics.isMoving()) {
        this.currentReplayFrames.push(captureReplayFrame(this.physics.simTime, this.physics.balls));
        this.resolveCompletedShot();
      }
      return;
    }

    if (this.phase === 'replay') {
      // 0.35x Slow-Motion Replay!
      this.replayPlaybackTime += clampedDt * 0.35;
      const frames = this.replayTargetFrames;
      if (frames.length === 0) {
        this.stopReplay();
        return;
      }
      const totalDuration = frames[frames.length - 1].time;
      if (this.replayPlaybackTime >= totalDuration) {
        this.applyReplayFrame(frames[frames.length - 1]);
        this.stopReplay();
        return;
      }
      // Interpolate between surrounding frames
      let idx = 0;
      while (idx < frames.length - 2 && frames[idx + 1].time < this.replayPlaybackTime) {
        idx++;
      }
      const f0 = frames[idx];
      const f1 = frames[idx + 1];
      const span = Math.max(1e-5, f1.time - f0.time);
      const t = Math.max(0, Math.min(1, (this.replayPlaybackTime - f0.time) / span));
      this.applyInterpolatedReplayFrame(f0, f1, t);
      return;
    }

    if (this.phase === 'ai_thinking') {
      this.aiDelayTimer -= clampedDt;
      if (this.aiDelayTimer <= 0 && this.pendingAIShot) {
        const shot = this.pendingAIShot;
        this.pendingAIShot = null;
        this.aimAngle = shot.aimAngle;
        this.spinX = shot.spinX;
        this.spinY = shot.spinY;
        this.elevationDeg = shot.elevationDeg;
        this.shoot(shot.power, shot);
      }
      return;
    }

    // Shot Clock countdown during human aiming / ball-in-hand (disabled in Shot Lab)
    if (
      (this.phase === 'aiming' || this.phase === 'ball_in_hand') &&
      this.config.shotClockEnabled &&
      this.config.mode !== 'shot_lab' &&
      !this.players[this.ruleState.activePlayer].isAI
    ) {
      this.shotClockRemaining = Math.max(0, this.shotClockRemaining - clampedDt);
      const sec = Math.ceil(this.shotClockRemaining);
      if (sec !== this.lastEmittedClockSec) {
        this.lastEmittedClockSec = sec;
        if (sec <= 5 && sec > 0) {
          this.onShotClockTick?.(sec);
        }
        this.emitHud();
      }
      if (this.shotClockRemaining <= 0) {
        this.handleShotClockViolation();
      }
    }
  }

  private handleShotClockViolation(): void {
    const shooter = this.ruleState.activePlayer;
    const opponent: 0 | 1 = shooter === 0 ? 1 : 0;
    this.players[shooter].currentRun = 0;
    this.ruleState.activePlayer = opponent;
    this.ruleState.calloutBanner = 'HẾT GIỜ SHOT CLOCK · ĐỔI LƯỢT';
    this.ruleState.statusHeadline = 'Vi phạm đồng hồ bấm giờ';
    this.ruleState.statusDetail = `${this.players[shooter].name} quá thời gian 35s — chuyển lượt cho ${this.players[opponent].name}.`;
    if (this.table.hasPockets && this.config.mode.startsWith('pool_')) {
      this.ruleState.ballInHand = true;
      this.ruleState.ballInHandZone = 'anywhere';
    }
    this.physics.setCueBallId(this.getActiveCueBallId());
    this.resetShotClock();
    if (this.players[opponent].isAI) {
      this.beginAITurn();
    } else {
      this.phase = this.ruleState.ballInHand ? 'ball_in_hand' : 'aiming';
    }
    this.emitHud();
  }

  private handlePhysicsEvent(ev: PhysicsEvent): void {
    if (ev.type === 'cushion' && ev.ballA === this.getActiveCueBallId()) {
      const nextCount = this.physics.telemetry.cueCushionCountTotal;
      if (nextCount !== this.liveCushionCount) {
        this.liveCushionCount = nextCount;
        // Emit discrete update only on Carom cushion count increment for real-time 3-Cushion HUD!
        if (this.config.mode === 'carom_3cushion' || this.config.mode === 'carom_libre') {
          this.emitHud();
        }
      }
    }
    this.onPhysicsEvent?.(ev);
  }

  private resolveCompletedShot(): void {
    const telemetry = this.physics.telemetry;
    const shooter = this.ruleState.activePlayer;
    const opponent: 0 | 1 = shooter === 0 ? 1 : 0;

    // Evaluate rules (Shot Lab skips match progression/fouls so player can freely practice!)
    const evalResult =
      this.config.mode === 'shot_lab'
        ? {
            scored: telemetry.pocketedBallIds.length > 0 || telemetry.hitObjectBallIds.length >= 2,
            pointsAwarded: telemetry.pocketedBallIds.filter((id) => id !== this.getActiveCueBallId()).length,
            foul: false,
            foulReason: null,
            foulPenaltyPoints: 0,
            keepTurn: true,
            ballInHand: false,
            ballInHandZone: 'none' as const,
            ballsToRespot: telemetry.cueBallScratched
              ? [{ ballId: 'cue', x: this.table.headStringX, z: 0 }]
              : [],
            frameOver: false,
            frameWinner: null,
            callout:
              this.config.sandboxStandard === 'carom' && telemetry.hitObjectBallIds.length >= 2
                ? `${telemetry.cueCushionCountBeforeSecondObject} BĂNG · CHẠM ĐỦ 2 BI`
                : telemetry.wasJump
                  ? 'CÚ NHẢY BI THÀNH CÔNG!'
                  : null,
            summary: `Tốc độ ${telemetry.initialCueSpeedKmh.toFixed(1)} km/h · ${telemetry.cueCushionCountTotal} băng · ${telemetry.pocketedBallIds.length} bi rơi lỗ.`,
          }
        : this.ruleSet.evaluateShot(
            this.physics.balls,
            telemetry,
            this.ruleState,
            this.players,
            this.table
          );

    // Respot any required balls (scratched cue, Snooker colors, early 10-ball)
    for (const r of evalResult.ballsToRespot) {
      const ball = this.physics.balls.find((b) => b.id === r.ballId);
      if (ball) {
        ball.pocketed = false;
        ball.pocketId = null;
        ball.dropProgress = 0;
        ball.x = r.x;
        ball.y = ball.radius;
        ball.z = r.z;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.wx = 0;
        ball.wy = 0;
        ball.wz = 0;
      }
    }

    // Update player scores, runs & career stats
    if (evalResult.scored && evalResult.pointsAwarded > 0) {
      this.players[shooter].frameScore += evalResult.pointsAwarded;
      this.players[shooter].currentRun += evalResult.pointsAwarded;
      if (this.players[shooter].currentRun > this.players[shooter].highRun) {
        this.players[shooter].highRun = this.players[shooter].currentRun;
      }
      if (!this.players[shooter].isAI) {
        if (this.table.hasPockets) {
          this.careerStats.ballsPocketed += telemetry.pocketedBallIds.filter((id) => id !== 'cue').length;
        }
        if (this.config.mode === 'carom_3cushion') {
          this.careerStats.threeCushionScored += evalResult.pointsAwarded;
          this.careerStats.caromHighRun = Math.max(
            this.careerStats.caromHighRun,
            this.players[shooter].currentRun
          );
        } else if (this.config.mode === 'carom_libre') {
          this.careerStats.caromHighRun = Math.max(
            this.careerStats.caromHighRun,
            this.players[shooter].currentRun
          );
        } else if (this.config.mode.startsWith('snooker_')) {
          this.careerStats.snookerHighestBreak = Math.max(
            this.careerStats.snookerHighestBreak,
            this.players[shooter].currentRun
          );
        }
      }
    } else {
      this.players[shooter].currentRun = 0;
    }

    if (evalResult.foul && evalResult.foulPenaltyPoints > 0) {
      this.players[opponent].frameScore += evalResult.foulPenaltyPoints;
    }

    // Determine if dramatic shot -> enable 0.35x Slow-Mo Replay highlight & applause
    const isDramatic =
      evalResult.frameOver ||
      telemetry.cueCushionCountTotal >= 3 ||
      telemetry.initialCueSpeedKmh >= 15 ||
      telemetry.pocketedBallIds.length >= 2 ||
      telemetry.wasJump;
    this.isDramaticShotAvailable = this.currentReplayFrames.length > 5 && isDramatic;

    if (evalResult.frameOver || evalResult.pointsAwarded >= 5 || (this.config.mode === 'carom_3cushion' && evalResult.scored)) {
      this.onApplause?.();
    }

    // Record shot into ShotHistory
    if (this.preShotRuleState && this.preShotPlayers && this.activeShotInput) {
      this.history.pushRecord({
        playerName: this.players[shooter].name,
        playerId: shooter,
        mode: this.config.mode,
        shotInput: this.activeShotInput,
        speedKmh: telemetry.initialCueSpeedKmh,
        cushionsHit: telemetry.cueCushionCountTotal,
        cushionsBeforeSecond: telemetry.cueCushionCountBeforeSecondObject,
        pocketedCount: telemetry.pocketedBallIds.filter((id) => id !== this.getActiveCueBallId()).length,
        pointsAwarded: evalResult.pointsAwarded,
        foul: evalResult.foul,
        summary: evalResult.summary,
        callout: evalResult.callout,
        preBalls: this.preShotBalls,
        preRuleState: this.preShotRuleState,
        prePlayers: this.preShotPlayers,
        replayFrames: this.currentReplayFrames,
      });
    }

    // Handle frame / match completion
    this.ruleState.calloutBanner = evalResult.callout;
    this.ruleState.statusDetail = evalResult.summary;
    this.ruleState.calledPocketId = null;

    if (evalResult.frameOver && evalResult.frameWinner !== null) {
      const winner = evalResult.frameWinner;
      this.players[winner].framesWon += 1;
      this.ruleState.frameOver = true;
      this.ruleState.frameWinner = winner;
      this.ruleState.statusHeadline = `${this.players[winner].name} Thắng Ván!`;

      if (this.players[winner].framesWon >= this.ruleState.raceTo) {
        this.ruleState.matchOver = true;
        this.ruleState.matchWinner = winner;
        this.phase = 'match_over';
        this.careerStats.matchesPlayed += 1;
        if (winner === 0) this.careerStats.matchesWon += 1;
      } else {
        this.phase = 'frame_over';
      }
      saveCareerStats(this.careerStats);
      this.emitHud();
      return;
    }

    // Turn transition
    if (!evalResult.keepTurn && this.config.mode !== 'shot_lab') {
      this.ruleState.activePlayer = opponent;
      this.players[opponent].currentRun = 0;
    }

    this.ruleState.caromActiveCueBallId =
      this.ruleState.activePlayer === 0 ? 'carom_white' : 'carom_yellow';
    this.physics.setCueBallId(this.getActiveCueBallId());

    this.ruleState.ballInHand = evalResult.ballInHand;
    this.ruleState.ballInHandZone = evalResult.ballInHandZone;
    this.ruleState.statusHeadline = evalResult.ballInHand
      ? `Đặt Bi Tự Do — ${this.players[this.ruleState.activePlayer].name}`
      : `Lượt ${this.players[this.ruleState.activePlayer].name}`;

    // Reset slight spin & elevation between shots for ergonomics
    this.spinX = 0;
    this.spinY = 0;
    this.elevationDeg = 0;
    this.resetShotClock();
    this.autoAimAtNearestLegalTarget();

    saveCareerStats(this.careerStats);
    saveActiveSession({
      mode: this.config.mode,
      sandboxStandard: this.config.sandboxStandard,
      balls: cloneBalls(this.physics.balls),
      ruleState: { ...this.ruleState },
      players: [{ ...this.players[0] }, { ...this.players[1] }],
      savedAt: Date.now(),
    });

    if (this.players[this.ruleState.activePlayer].isAI) {
      this.beginAITurn();
    } else {
      this.phase = this.ruleState.ballInHand ? 'ball_in_hand' : 'aiming';
    }

    this.emitHud();
  }

  private beginAITurn(): void {
    this.phase = 'ai_thinking';
    this.aiDelayTimer = 0.85;
    const decision = this.ai.computeShot(
      this.physics.balls,
      this.table,
      this.ruleSet,
      this.ruleState,
      this.players,
      this.config.aiDifficulty
    );
    if (decision.ballInHandPlacement) {
      this.moveBallTo(
        this.getActiveCueBallId(),
        decision.ballInHandPlacement.x,
        decision.ballInHandPlacement.z
      );
      this.ruleState.ballInHand = false;
      this.ruleState.ballInHandZone = 'none';
    }
    this.ruleState.calledBallId = decision.calledBallId;
    this.ruleState.calledPocketId = decision.calledPocketId;
    this.ruleState.statusHeadline = `${this.players[this.ruleState.activePlayer].name} đang ngắm...`;
    this.ruleState.statusDetail = decision.description;
    this.aimAngle = decision.shot.aimAngle;
    this.pendingAIShot = decision.shot;
  }

  public startSlowMoReplay(): boolean {
    const last = this.history.getLastRecord();
    if (!last || last.replayFrames.length < 2) return false;
    if (this.phase === 'shooting') return false;
    this.replayTargetFrames = last.replayFrames;
    this.replayPlaybackTime = 0;
    this.phase = 'replay';
    this.applyReplayFrame(this.replayTargetFrames[0]);
    this.emitHud();
    return true;
  }

  public stopReplay(): void {
    if (this.phase !== 'replay') return;
    if (this.replayTargetFrames.length > 0) {
      this.applyReplayFrame(this.replayTargetFrames[this.replayTargetFrames.length - 1]);
    }
    this.phase = this.ruleState.matchOver
      ? 'match_over'
      : this.ruleState.frameOver
        ? 'frame_over'
        : this.ruleState.ballInHand
          ? 'ball_in_hand'
          : 'aiming';
    this.emitHud();
  }

  private applyReplayFrame(frame: ReplaySnapshotFrame): void {
    for (const snap of frame.balls) {
      const b = this.physics.balls.find((item) => item.id === snap.id);
      if (!b) continue;
      b.x = snap.x;
      b.y = snap.y;
      b.z = snap.z;
      b.quat = { ...snap.quat };
      b.pocketed = snap.pocketed;
      b.dropProgress = snap.dropProgress;
    }
  }

  private applyInterpolatedReplayFrame(
    f0: ReplaySnapshotFrame,
    f1: ReplaySnapshotFrame,
    t: number
  ): void {
    for (let i = 0; i < f0.balls.length; i++) {
      const s0 = f0.balls[i];
      const s1 = f1.balls[i];
      const b = this.physics.balls.find((item) => item.id === s0.id);
      if (!b || !s1) continue;
      b.x = s0.x + (s1.x - s0.x) * t;
      b.y = s0.y + (s1.y - s0.y) * t;
      b.z = s0.z + (s1.z - s0.z) * t;
      b.pocketed = t < 0.5 ? s0.pocketed : s1.pocketed;
      b.dropProgress = s0.dropProgress + (s1.dropProgress - s0.dropProgress) * t;
      // Linear normalized quaternion lerp (nlerp)
      let dot =
        s0.quat.x * s1.quat.x +
        s0.quat.y * s1.quat.y +
        s0.quat.z * s1.quat.z +
        s0.quat.w * s1.quat.w;
      const sign = dot < 0 ? -1 : 1;
      const qx = s0.quat.x + (s1.quat.x * sign - s0.quat.x) * t;
      const qy = s0.quat.y + (s1.quat.y * sign - s0.quat.y) * t;
      const qz = s0.quat.z + (s1.quat.z * sign - s0.quat.z) * t;
      const qw = s0.quat.w + (s1.quat.w * sign - s0.quat.w) * t;
      const len = Math.hypot(qx, qy, qz, qw) || 1;
      b.quat = { x: qx / len, y: qy / len, z: qz / len, w: qw / len };
    }
  }

  /** Time-Travel Undo / Retry Exact Shot */
  public undoLastShot(): boolean {
    if (this.phase === 'shooting') return false;
    const rec = this.history.undo();
    if (!rec) return false;
    this.restoreRecordPreState(rec);
    return true;
  }

  public travelToShot(recordId: number): boolean {
    if (this.phase === 'shooting') return false;
    const rec = this.history.travelToRecordId(recordId);
    if (!rec) return false;
    this.restoreRecordPreState(rec);
    return true;
  }

  private restoreRecordPreState(rec: ShotRecord): void {
    this.ruleState = { ...rec.preRuleState };
    this.players = [{ ...rec.prePlayers[0] }, { ...rec.prePlayers[1] }];
    const cueId = this.getActiveCueBallId();
    this.physics.setBalls(rec.preBalls, cueId);
    this.aimAngle = rec.shotInput.aimAngle;
    this.spinX = rec.shotInput.spinX;
    this.spinY = rec.shotInput.spinY;
    this.elevationDeg = rec.shotInput.elevationDeg;
    this.ruleState.calloutBanner = 'TUA NGƯỢC THẾ BI';
    this.ruleState.statusHeadline = `Đã khôi phục cú đánh #${rec.id}`;
    this.phase = this.ruleState.ballInHand ? 'ball_in_hand' : 'aiming';
    this.resetShotClock();
    this.emitHud();
  }

  private resetShotClock(): void {
    this.shotClockRemaining = this.config.shotClockSeconds;
    this.lastEmittedClockSec = this.config.shotClockSeconds;
  }

  public getHudSnapshot(): HudSnapshot {
    const last = this.history.getLastRecord();
    const totalReplayDur =
      this.replayTargetFrames.length > 0
        ? this.replayTargetFrames[this.replayTargetFrames.length - 1].time
        : 1;
    return {
      phase: this.phase,
      config: { ...this.config },
      table: this.table,
      ruleState: { ...this.ruleState },
      players: [{ ...this.players[0] }, { ...this.players[1] }],
      activeCueBallId: this.getActiveCueBallId(),
      legalTargetIds: this.getLegalTargetIds(),
      chalkLevel: this.chalkLevel,
      shotClockRemaining: Math.ceil(this.shotClockRemaining),
      liveCushionCount: this.liveCushionCount,
      ballsSummary: this.physics.balls.map((b) => ({
        id: b.id,
        number: b.number,
        kind: b.kind,
        colorHex: b.colorHex,
        pocketed: b.pocketed,
        points: b.points,
      })),
      canUndo: this.history.canUndo(),
      canRedo: this.history.canRedo(),
      canReplayLastShot: Boolean(last && last.replayFrames.length > 4),
      replayProgress:
        this.phase === 'replay'
          ? Math.min(1, this.replayPlaybackTime / Math.max(0.01, totalReplayDur))
          : 0,
      shotRecords: [...this.history.getRecords()],
      careerStats: { ...this.careerStats },
      lastCallout: this.ruleState.calloutBanner,
      lastShotSummary: this.ruleState.statusDetail,
      isDramaticShotAvailable: this.isDramaticShotAvailable,
    };
  }

  private emitHud(): void {
    this.onHudUpdate?.(this.getHudSnapshot());
  }
}
