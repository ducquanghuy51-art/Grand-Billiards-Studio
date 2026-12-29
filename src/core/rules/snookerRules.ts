/**
 * Official Championship Snooker Rules (6-Red Quick & 15-Red World Championship)
 * - Alternating Red (1 pt) -> Color (Yellow 2, Green 3, Brown 4, Blue 5, Pink 6, Black 7)
 * - Automatic color ball re-spotting while reds remain
 * - Final color clearance sequence (Yellow -> Green -> Brown -> Blue -> Pink -> Black)
 * - Foul penalty scoring (4–7 points awarded to opponent based on highest ball involved)
 * - Free Ball detection after opponent foul when shooter is snookered
 * - Break Counter with Half-Century (50+) and Century Break (100+) callouts
 */

import { BallKind, BallState, ShotTelemetry, createIdentityQuat } from '../physicsEngine';
import { TableGeometrySpec } from '../tableGeometry';
import {
  BilliardsRuleSet,
  PlayerMatchState,
  RuleShotEvaluation,
  RuleState,
  findOpenSpot,
} from './ruleInterface';

interface ColorSpotDef {
  id: string;
  kind: BallKind;
  points: number;
  colorHex: string;
  label: string;
  getSpot: (t: TableGeometrySpec) => { x: number; z: number };
}

export const SNOOKER_COLORS: ColorSpotDef[] = [
  {
    id: 'snooker_yellow',
    kind: 'snooker_yellow',
    points: 2,
    colorHex: '#f1c40f',
    label: 'Bi Vàng (2đ)',
    getSpot: (t) => ({ x: t.headStringX, z: t.baulkDRadius }),
  },
  {
    id: 'snooker_green',
    kind: 'snooker_green',
    points: 3,
    colorHex: '#137a3a',
    label: 'Bi Xanh Lá (3đ)',
    getSpot: (t) => ({ x: t.headStringX, z: -t.baulkDRadius }),
  },
  {
    id: 'snooker_brown',
    kind: 'snooker_brown',
    points: 4,
    colorHex: '#734222',
    label: 'Bi Nâu (4đ)',
    getSpot: (t) => ({ x: t.headStringX, z: 0 }),
  },
  {
    id: 'snooker_blue',
    kind: 'snooker_blue',
    points: 5,
    colorHex: '#1754b5',
    label: 'Bi Xanh Dương (5đ)',
    getSpot: (t) => ({ x: t.centerSpotX, z: 0 }),
  },
  {
    id: 'snooker_pink',
    kind: 'snooker_pink',
    points: 6,
    colorHex: '#e87fa2',
    label: 'Bi Hồng (6đ)',
    getSpot: (t) => ({ x: t.pinkSpotX, z: 0 }),
  },
  {
    id: 'snooker_black',
    kind: 'snooker_black',
    points: 7,
    colorHex: '#14161a',
    label: 'Bi Đen (7đ)',
    getSpot: (t) => ({ x: t.blackSpotX, z: 0 }),
  },
];

export class SnookerRules implements BilliardsRuleSet {
  public readonly mode: 'snooker_6red' | 'snooker_15red';
  public readonly displayName: string;
  public readonly shortName: string;
  public readonly subtitle: string;
  private readonly redCount: 6 | 15;

  constructor(variant: 'snooker_6red' | 'snooker_15red') {
    this.mode = variant;
    this.redCount = variant === 'snooker_6red' ? 6 : 15;
    if (variant === 'snooker_6red') {
      this.displayName = 'Snooker 6 Bi Đỏ (Nhanh)';
      this.shortName = 'Snooker 6R';
      this.subtitle = 'Họng lỗ bo tròn · Đỏ/Màu luân phiên · Break';
    } else {
      this.displayName = 'Snooker 15 Bi Đỏ (Vô Địch)';
      this.shortName = 'Snooker 15R';
      this.subtitle = 'Chuẩn Crucible · Tối đa 147 Break · Free Ball';
    }
  }

  public createInitialRack(table: TableGeometrySpec): BallState[] {
    const balls: BallState[] = [];
    const R = table.ballRadius;

    // Cue ball inside Baulk D-Zone
    balls.push({
      id: 'cue',
      number: 0,
      kind: 'cue',
      colorHex: '#f8f5ed',
      label: 'Bi Cái',
      x: table.headStringX - table.baulkDRadius * 0.48,
      y: R,
      z: table.baulkDRadius * 0.35,
      vx: 0,
      vy: 0,
      vz: 0,
      wx: 0,
      wy: 0,
      wz: 0,
      quat: createIdentityQuat(),
      radius: R,
      mass: table.ballMass,
      pocketed: false,
      pocketId: null,
      dropProgress: 0,
      points: 0,
    });

    // 6 Colored balls on their official spots
    for (const def of SNOOKER_COLORS) {
      const pos = def.getSpot(table);
      balls.push({
        id: def.id,
        number: def.points,
        kind: def.kind,
        colorHex: def.colorHex,
        label: def.label,
        x: pos.x,
        y: R,
        z: pos.z,
        vx: 0,
        vy: 0,
        vz: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        quat: createIdentityQuat(),
        radius: R,
        mass: table.ballMass,
        pocketed: false,
        pocketId: null,
        dropProgress: 0,
        points: def.points,
      });
    }

    // Pyramid of Reds directly behind Pink spot (small 2mm gap)
    const rows = this.redCount === 6 ? 3 : 5;
    const spacing = R * 2.015;
    const rowDx = spacing * Math.sqrt(3) * 0.5;
    const apexX = table.pinkSpotX + R * 2.18;
    let redIdx = 1;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col <= row; col++) {
        const x = apexX + row * rowDx;
        const z = (col - row * 0.5) * spacing;
        balls.push({
          id: `snooker_red_${redIdx}`,
          number: 1,
          kind: 'snooker_red',
          colorHex: '#b81822',
          label: `Bi Đỏ ${redIdx}`,
          x,
          y: R,
          z,
          vx: 0,
          vy: 0,
          vz: 0,
          wx: 0,
          wy: 0,
          wz: 0,
          quat: createIdentityQuat(),
          radius: R,
          mass: table.ballMass,
          pocketed: false,
          pocketId: null,
          dropProgress: 0,
          points: 1,
        });
        redIdx++;
      }
    }

    return balls;
  }

  public createInitialRuleState(raceTo: number): RuleState {
    return {
      mode: this.mode,
      activePlayer: 0,
      isBreakShot: true,
      tableOpen: false,
      ballInHand: false,
      ballInHandZone: 'none',
      pushOutAvailable: false,
      pushOutDeclared: false,
      callPocketRequired: false,
      calledBallId: null,
      calledPocketId: null,
      snookerTarget: 'red',
      snookerNextColorNumber: 2,
      snookerFreeBall: false,
      caromTargetPoints: 0,
      caromActiveCueBallId: 'carom_white',
      statusHeadline: `Khai Cuộc Snooker ${this.redCount} Bi Đỏ`,
      statusDetail: 'Mục tiêu: Đánh Bi Đỏ (1đ) trước, sau đó luân phiên Bi Màu (2–7đ).',
      calloutBanner: null,
      frameOver: false,
      frameWinner: null,
      matchOver: false,
      matchWinner: null,
      raceTo,
    };
  }

  public getActiveCueBallId(): string {
    return 'cue';
  }

  public getLegalTargetBallIds(balls: BallState[], ruleState: RuleState): string[] {
    const alive = balls.filter((b) => !b.pocketed && b.id !== 'cue');
    if (ruleState.snookerFreeBall) {
      // Free ball allows hitting any object ball on the table as nominated ball
      return alive.map((b) => b.id);
    }
    if (ruleState.snookerTarget === 'red') {
      const reds = alive.filter((b) => b.kind === 'snooker_red');
      if (reds.length > 0) return reds.map((b) => b.id);
    }
    if (ruleState.snookerTarget === 'color') {
      const colors = alive.filter((b) => b.kind !== 'snooker_red');
      if (colors.length > 0) return colors.map((b) => b.id);
    }
    // Clearance sequence: lowest value color ball remaining (2 -> 7)
    const nextColor = alive.find((b) => b.points === ruleState.snookerNextColorNumber);
    if (nextColor) return [nextColor.id];
    const sorted = [...alive].sort((a, b) => a.points - b.points);
    return sorted.length > 0 ? [sorted[0].id] : [];
  }

  private getColorRespot(ball: BallState, balls: BallState[], table: TableGeometrySpec): { x: number; z: number } {
    const def = SNOOKER_COLORS.find((c) => c.id === ball.id);
    const ideal = def ? def.getSpot(table) : { x: table.centerSpotX, z: 0 };
    return findOpenSpot(balls, ideal.x, ideal.z, table, ball.id);
  }

  /** Detect if cue ball has no unobstructed direct center-to-edge line to any target ball (Snookered -> Free Ball) */
  private isCueSnookered(balls: BallState[], targetIds: string[]): boolean {
    const cue = balls.find((b) => b.id === 'cue');
    if (!cue || cue.pocketed || targetIds.length === 0) return false;
    const obstacles = balls.filter((b) => !b.pocketed && b.id !== 'cue' && !targetIds.includes(b.id));
    for (const tid of targetIds) {
      const target = balls.find((b) => b.id === tid);
      if (!target || target.pocketed) continue;
      const dx = target.x - cue.x;
      const dz = target.z - cue.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) return false;
      const ux = dx / len;
      const uz = dz / len;
      let blocked = false;
      for (const obs of obstacles) {
        const ox = obs.x - cue.x;
        const oz = obs.z - cue.z;
        const proj = ox * ux + oz * uz;
        if (proj <= 0 || proj >= len) continue;
        const perp = Math.abs(ox * -uz + oz * ux);
        if (perp < cue.radius + obs.radius * 0.95) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return false;
    }
    return true;
  }

  public evaluateShot(
    balls: BallState[],
    telemetry: ShotTelemetry,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState],
    table: TableGeometrySpec
  ): RuleShotEvaluation {
    const shooter = ruleState.activePlayer;
    const opponent: 0 | 1 = shooter === 0 ? 1 : 0;
    const shooterState = players[shooter];

    ruleState.isBreakShot = false;
    const wasFreeBall = ruleState.snookerFreeBall;
    ruleState.snookerFreeBall = false;

    const legalTargetIds = this.getLegalTargetBallIds(balls, ruleState);
    const pocketedObjects = telemetry.pocketedBallIds
      .filter((id) => id !== 'cue')
      .map((id) => balls.find((b) => b.id === id)!)
      .filter(Boolean);

    const remainingReds = balls.filter((b) => !b.pocketed && b.kind === 'snooker_red');
    const redsExistedBeforeShot =
      remainingReds.length > 0 || pocketedObjects.some((b) => b.kind === 'snooker_red');

    const scratched = telemetry.cueBallScratched;
    const firstBall = telemetry.firstContactBallId
      ? balls.find((b) => b.id === telemetry.firstContactBallId) ?? null
      : null;

    const ballsToRespot: Array<{ ballId: string; x: number; z: number }> = [];
    if (scratched) {
      const spot = findOpenSpot(
        balls,
        table.headStringX - table.baulkDRadius * 0.45,
        0,
        table,
        'cue'
      );
      ballsToRespot.push({ ballId: 'cue', x: spot.x, z: spot.z });
    }

    // Determine fouls
    let foul = false;
    let foulReason: string | null = null;
    let foulPenalty = 4;

    const raisePenalty = (pts: number) => {
      foulPenalty = Math.max(foulPenalty, Math.min(7, Math.max(4, pts)));
    };

    if (scratched) {
      foul = true;
      foulReason = 'Bi cái rơi lỗ (In-Off).';
      if (ruleState.snookerTarget === 'clearance') {
        raisePenalty(ruleState.snookerNextColorNumber);
      }
    }

    if (!firstBall) {
      foul = true;
      foulReason = foulReason ?? 'Đánh trượt hoàn toàn (Miss).';
      if (ruleState.snookerTarget === 'clearance') {
        raisePenalty(ruleState.snookerNextColorNumber);
      }
    } else if (!wasFreeBall && !legalTargetIds.includes(firstBall.id)) {
      foul = true;
      foulReason = foulReason ?? `Chạm sai mục tiêu (${firstBall.label}).`;
      raisePenalty(firstBall.points);
    }

    // Check illegal pots
    for (const pb of pocketedObjects) {
      if (ruleState.snookerTarget === 'red' && !wasFreeBall && pb.kind !== 'snooker_red') {
        foul = true;
        foulReason = foulReason ?? `Đưa nhầm ${pb.label} khi đang đánh Bi Đỏ.`;
        raisePenalty(pb.points);
      } else if (ruleState.snookerTarget === 'color' && pb.kind === 'snooker_red') {
        foul = true;
        foulReason = foulReason ?? 'Đưa nhầm Bi Đỏ khi đang đánh Bi Màu.';
        raisePenalty(4);
      } else if (ruleState.snookerTarget === 'color' && pocketedObjects.length > 1) {
        foul = true;
        foulReason = foulReason ?? 'Vào đồng thời nhiều bi màu.';
        raisePenalty(pb.points);
      } else if (
        ruleState.snookerTarget === 'clearance' &&
        !wasFreeBall &&
        pb.points !== ruleState.snookerNextColorNumber
      ) {
        foul = true;
        foulReason = foulReason ?? `Đánh sai thứ tự dọn bi màu (${pb.label}).`;
        raisePenalty(Math.max(pb.points, ruleState.snookerNextColorNumber));
      }
    }

    // Respot any pocketed colors if foul OR while reds remain (or on free ball)
    const mustRespotColors = foul || redsExistedBeforeShot || ruleState.snookerTarget === 'color';
    if (mustRespotColors) {
      for (const pb of pocketedObjects) {
        if (pb.kind !== 'snooker_red') {
          const pos = this.getColorRespot(pb, balls, table);
          ballsToRespot.push({ ballId: pb.id, x: pos.x, z: pos.z });
        }
      }
    }

    if (foul) {
      // Transition next player's target appropriately
      if (remainingReds.length > 0) {
        ruleState.snookerTarget = 'red';
      } else {
        ruleState.snookerTarget = 'clearance';
        ruleState.snookerNextColorNumber = this.findNextClearanceColor(balls, ballsToRespot);
      }
      // Check Free Ball for incoming player if they are snookered!
      const incomingTargets = this.getLegalTargetBallIds(balls, ruleState);
      if (!scratched && this.isCueSnookered(balls, incomingTargets)) {
        ruleState.snookerFreeBall = true;
      }
      return {
        scored: false,
        pointsAwarded: 0,
        foul: true,
        foulReason,
        foulPenaltyPoints: foulPenalty,
        keepTurn: false,
        ballInHand: scratched,
        ballInHandZone: scratched ? 'baulk_d' : 'none',
        ballsToRespot,
        frameOver: false,
        frameWinner: null,
        callout: ruleState.snookerFreeBall
          ? `LỖI +${foulPenalty}Đ · FREE BALL!`
          : `PHẠM LỖI · +${foulPenalty} ĐIỂM CHO ĐỐI THỦ`,
        summary: `${foulReason ?? 'Phạm lỗi'} (+${foulPenalty}đ cho đối thủ).`,
      };
    }

    // LEGAL SHOT
    if (pocketedObjects.length > 0) {
      let pts = 0;
      if (wasFreeBall) {
        pts = ruleState.snookerTarget === 'red' ? 1 : ruleState.snookerNextColorNumber;
      } else {
        for (const pb of pocketedObjects) pts += pb.points;
      }

      const newBreak = shooterState.currentRun + pts;
      let callout: string | null = null;
      if (newBreak >= 100 && shooterState.currentRun < 100) {
        callout = `CENTURY BREAK ${newBreak}!`;
      } else if (newBreak >= 50 && shooterState.currentRun < 50) {
        callout = `HALF-CENTURY ${newBreak}!`;
      } else if (pts >= 6) {
        callout = `+${pts} ĐIỂM (${pocketedObjects[0].label.split(' ')[1].toUpperCase()})`;
      }

      // Advance target phase
      if (ruleState.snookerTarget === 'red') {
        ruleState.snookerTarget = 'color';
      } else if (ruleState.snookerTarget === 'color') {
        if (remainingReds.length > 0) {
          ruleState.snookerTarget = 'red';
        } else {
          ruleState.snookerTarget = 'clearance';
          ruleState.snookerNextColorNumber = this.findNextClearanceColor(balls, ballsToRespot);
        }
      } else {
        // Clearance phase
        const nextNum = this.findNextClearanceColor(balls, ballsToRespot);
        ruleState.snookerNextColorNumber = nextNum;
      }

      // Check if table is completely cleared (all balls pocketed and none respotted)
      const remainingAfterRespot = balls.filter(
        (b) =>
          b.id !== 'cue' &&
          (!b.pocketed || ballsToRespot.some((r) => r.ballId === b.id))
      );

      if (remainingAfterRespot.length === 0) {
        const myFinal = shooterState.frameScore + pts;
        const oppFinal = players[opponent].frameScore;
        const winner: 0 | 1 = myFinal >= oppFinal ? shooter : opponent;
        return {
          scored: true,
          pointsAwarded: pts,
          foul: false,
          foulReason: null,
          foulPenaltyPoints: 0,
          keepTurn: false,
          ballInHand: false,
          ballInHandZone: 'none',
          ballsToRespot,
          frameOver: true,
          frameWinner: winner,
          callout: `DỌN BÀN SNOOKER! (${myFinal}–${oppFinal})`,
          summary: `Toàn bộ bi đã được dọn sạch. ${players[winner].name} thắng ván!`,
        };
      }

      return {
        scored: true,
        pointsAwarded: pts,
        foul: false,
        foulReason: null,
        foulPenaltyPoints: 0,
        keepTurn: true,
        ballInHand: false,
        ballInHandZone: 'none',
        ballsToRespot,
        frameOver: false,
        frameWinner: null,
        callout,
        summary: `${shooterState.name} ghi +${pts}đ (Break ${newBreak}). Tiếp theo: ${
          ruleState.snookerTarget === 'color'
            ? 'Bi Màu'
            : ruleState.snookerTarget === 'red'
              ? 'Bi Đỏ'
              : `Dọn Bi ${ruleState.snookerNextColorNumber}đ`
        }.`,
      };
    }

    // Safety / Miss without pot -> switch turn
    if (remainingReds.length > 0) {
      ruleState.snookerTarget = 'red';
    } else {
      ruleState.snookerTarget = 'clearance';
      ruleState.snookerNextColorNumber = this.findNextClearanceColor(balls, ballsToRespot);
    }

    return {
      scored: false,
      pointsAwarded: 0,
      foul: false,
      foulReason: null,
      foulPenaltyPoints: 0,
      keepTurn: false,
      ballInHand: false,
      ballInHandZone: 'none',
      ballsToRespot,
      frameOver: false,
      frameWinner: null,
      callout: null,
      summary: 'Chưa ghi điểm — chuyển lượt thi đấu.',
    };
  }

  private findNextClearanceColor(
    balls: BallState[],
    respotted: Array<{ ballId: string }>
  ): number {
    const aliveColors = balls.filter(
      (b) =>
        b.id !== 'cue' &&
        b.kind !== 'snooker_red' &&
        (!b.pocketed || respotted.some((r) => r.ballId === b.id))
    );
    if (aliveColors.length === 0) return 7;
    return Math.min(...aliveColors.map((b) => b.points));
  }
}
