/**
 * Official WPA 8-Ball Pool Rules
 * - 15 object balls: Solids (1–7), Stripes (9–15), and 8-Ball
 * - Proper triangle rack: 8-Ball in center (row 3), one Solid & one Stripe in back corners
 * - Open table after break until a legal called/pocketed ball establishes Solids vs Stripes
 * - Optional Call Pocket enforcement (always enforced on the 8-Ball when enabled)
 * - Ball-in-Hand anywhere on table after opponent foul (kitchen on break scratch)
 */

import { BallState, ShotTelemetry, createIdentityQuat } from '../physicsEngine';
import { TableGeometrySpec } from '../tableGeometry';
import {
  BilliardsRuleSet,
  POOL_BALL_COLORS,
  PlayerGroup,
  PlayerMatchState,
  RuleShotEvaluation,
  RuleState,
  findOpenSpot,
} from './ruleInterface';

export function buildPoolBall(
  num: number,
  x: number,
  z: number,
  table: TableGeometrySpec
): BallState {
  const kind =
    num === 0 ? 'cue' : num === 8 ? 'eight' : num <= 7 ? 'solid' : 'stripe';
  return {
    id: num === 0 ? 'cue' : `pool_${num}`,
    number: num,
    kind,
    colorHex: POOL_BALL_COLORS[num] ?? '#ffffff',
    label: num === 0 ? 'Bi Cái' : `Bi ${num}`,
    x,
    y: table.ballRadius,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    quat: createIdentityQuat(),
    radius: table.ballRadius,
    mass: table.ballMass,
    pocketed: false,
    pocketId: null,
    dropProgress: 0,
    points: 1,
  };
}

export class Pool8BallRules implements BilliardsRuleSet {
  public readonly mode = 'pool_8ball' as const;
  public readonly displayName = 'Pool 8-Ball (Chuẩn WPA)';
  public readonly shortName = '8-Ball';
  public readonly subtitle = 'Trơn / Sọc · Chỉ Lỗ · Ball-in-Hand';

  public createInitialRack(table: TableGeometrySpec): BallState[] {
    const balls: BallState[] = [];
    // Cue ball behind head string
    balls.push(buildPoolBall(0, table.headStringX - 0.14, 0, table));

    // Official WPA 8-ball triangle arrangement:
    // Row 0 (apex): 1
    // Row 1: 9, 2
    // Row 2: 3, 8, 10  (8-Ball exact center)
    // Row 3: 11, 4, 12, 5
    // Row 4: 6, 13, 7, 14, 15 (back corners are 6 Solid & 15 Stripe)
    const rackOrder = [1, 9, 2, 3, 8, 10, 11, 4, 12, 5, 6, 13, 7, 14, 15];
    const R = table.ballRadius;
    const spacing = R * 2.012;
    const rowDx = spacing * Math.sqrt(3) * 0.5;

    let idx = 0;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const num = rackOrder[idx++];
        const x = table.footSpotX + row * rowDx;
        const z = (col - row * 0.5) * spacing;
        balls.push(buildPoolBall(num, x, z, table));
      }
    }
    return balls;
  }

  public createInitialRuleState(raceTo: number, callPocketEnabled: boolean): RuleState {
    return {
      mode: this.mode,
      activePlayer: 0,
      isBreakShot: true,
      tableOpen: true,
      ballInHand: false,
      ballInHandZone: 'none',
      pushOutAvailable: false,
      pushOutDeclared: false,
      callPocketRequired: callPocketEnabled,
      calledBallId: null,
      calledPocketId: null,
      snookerTarget: 'red',
      snookerNextColorNumber: 2,
      snookerFreeBall: false,
      caromTargetPoints: 0,
      caromActiveCueBallId: 'carom_white',
      statusHeadline: 'Cú Phá Bi 8-Ball',
      statusDetail: 'Phá vỡ thế bi — bàn đang Mở (chưa chọn nhóm Trơn / Sọc).',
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

  public getLegalTargetBallIds(
    balls: BallState[],
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState]
  ): string[] {
    const active = players[ruleState.activePlayer];
    const alive = balls.filter((b) => !b.pocketed && b.id !== 'cue');
    if (ruleState.tableOpen || active.group === null) {
      return alive.filter((b) => b.kind !== 'eight').map((b) => b.id);
    }
    const groupKind = active.group === 'solids' ? 'solid' : 'stripe';
    const remainingGroup = alive.filter((b) => b.kind === groupKind);
    if (remainingGroup.length > 0) {
      return remainingGroup.map((b) => b.id);
    }
    return alive.filter((b) => b.kind === 'eight').map((b) => b.id);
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
    const opponentState = players[opponent];

    const pocketedObjects = telemetry.pocketedDetails
      .filter((d) => d.ballId !== 'cue')
      .map((d) => ({ detail: d, ball: balls.find((b) => b.id === d.ballId)! }))
      .filter((x) => Boolean(x.ball));

    const eightPocketed = pocketedObjects.find((x) => x.ball.kind === 'eight');
    const solidsPocketed = pocketedObjects.filter((x) => x.ball.kind === 'solid');
    const stripesPocketed = pocketedObjects.filter((x) => x.ball.kind === 'stripe');
    const scratched = telemetry.cueBallScratched;

    const ballsToRespot: Array<{ ballId: string; x: number; z: number }> = [];
    if (scratched) {
      const spot = findOpenSpot(balls, table.headStringX - 0.14, 0, table, 'cue');
      ballsToRespot.push({ ballId: 'cue', x: spot.x, z: spot.z });
    }

    // 1. BREAK SHOT RULES
    if (ruleState.isBreakShot) {
      ruleState.isBreakShot = false;

      if (eightPocketed) {
        if (scratched) {
          // Scratch + 8 on break = loss of frame
          return {
            scored: false,
            pointsAwarded: 0,
            foul: true,
            foulReason: 'Rơi bi cái cùng bi số 8 khi phá bi — Thua ván!',
            foulPenaltyPoints: 0,
            keepTurn: false,
            ballInHand: false,
            ballInHandZone: 'none',
            ballsToRespot,
            frameOver: true,
            frameWinner: opponent,
            callout: 'THUA VÁN · LỖI BI 8',
            summary: 'Lỗi rơi bi cái khi phá vào bi 8.',
          };
        }
        // Legal 8 on the break: Golden Break!
        return {
          scored: true,
          pointsAwarded: 1,
          foul: false,
          foulReason: null,
          foulPenaltyPoints: 0,
          keepTurn: true,
          ballInHand: false,
          ballInHandZone: 'none',
          ballsToRespot: [],
          frameOver: true,
          frameWinner: shooter,
          callout: 'GOLDEN BREAK · THẮNG VÁN!',
          summary: 'Cú phá bi số 8 tuyệt đỉnh!',
        };
      }

      if (scratched) {
        return {
          scored: false,
          pointsAwarded: 0,
          foul: true,
          foulReason: 'Rơi bi cái khi phá bi — Đối thủ đặt bi trong vùng Kitchen.',
          foulPenaltyPoints: 0,
          keepTurn: false,
          ballInHand: true,
          ballInHandZone: 'kitchen',
          ballsToRespot,
          frameOver: false,
          frameWinner: null,
          callout: 'LỖI PHÁ BI · BALL IN HAND',
          summary: 'Bi cái rơi lỗ trong cú phá bi.',
        };
      }

      if (telemetry.firstContactBallId === null) {
        return {
          scored: false,
          pointsAwarded: 0,
          foul: true,
          foulReason: 'Phá bi trượt hoàn toàn — Đối thủ được đặt bi tự do.',
          foulPenaltyPoints: 0,
          keepTurn: false,
          ballInHand: true,
          ballInHandZone: 'anywhere',
          ballsToRespot,
          frameOver: false,
          frameWinner: null,
          callout: 'LỖI TRƯỢT BI',
          summary: 'Bi cái không chạm bi mục tiêu.',
        };
      }

      // Table ALWAYS stays open after break in WPA 8-Ball
      const pottedAny = pocketedObjects.length > 0;
      return {
        scored: pottedAny,
        pointsAwarded: pocketedObjects.length,
        foul: false,
        foulReason: null,
        foulPenaltyPoints: 0,
        keepTurn: pottedAny,
        ballInHand: false,
        ballInHandZone: 'none',
        ballsToRespot: [],
        frameOver: false,
        frameWinner: null,
        callout: pottedAny ? `PHÁ VÀO ${pocketedObjects.length} BI · BÀN MỞ` : null,
        summary: pottedAny
          ? `Phá vào ${pocketedObjects.length} bi. Bàn vẫn Mở — đánh tiếp để chọn nhóm.`
          : 'Phá bi hợp lệ. Đến lượt đối thủ (Bàn Mở).',
      };
    }

    // 2. NORMAL PLAY
    const legalTargets = this.getLegalTargetBallIds(balls, ruleState, players);
    const shootingForEight =
      !ruleState.tableOpen &&
      shooterState.group !== null &&
      legalTargets.length === 1 &&
      legalTargets[0] === 'pool_8';

    // Determine foul conditions
    let foul = false;
    let foulReason: string | null = null;

    if (scratched) {
      foul = true;
      foulReason = 'Bi cái rơi lỗ (Scratch).';
    } else if (telemetry.firstContactBallId === null) {
      foul = true;
      foulReason = 'Bi cái không chạm bi nào.';
    } else if (!legalTargets.includes(telemetry.firstContactBallId)) {
      foul = true;
      foulReason = 'Chạm sai nhóm bi mục tiêu đầu tiên.';
    } else if (pocketedObjects.length === 0 && !telemetry.anyRailAfterContact) {
      foul = true;
      foulReason = 'Không vào bi và không có bi nào chạm băng sau va chạm.';
    }

    // 8-Ball pocketed resolution
    if (eightPocketed) {
      const wrongPocket =
        ruleState.callPocketRequired &&
        ruleState.calledPocketId !== null &&
        eightPocketed.detail.pocketId !== ruleState.calledPocketId;

      if (!shootingForEight || foul || wrongPocket) {
        const reason = !shootingForEight
          ? 'Vào bi số 8 sớm khi chưa hết nhóm bi — Thua ván!'
          : wrongPocket
            ? 'Bi số 8 rơi sai lỗ đã chỉ định — Thua ván!'
            : 'Phạm lỗi khi ăn bi số 8 — Thua ván!';
        return {
          scored: false,
          pointsAwarded: 0,
          foul: true,
          foulReason: reason,
          foulPenaltyPoints: 0,
          keepTurn: false,
          ballInHand: false,
          ballInHandZone: 'none',
          ballsToRespot,
          frameOver: true,
          frameWinner: opponent,
          callout: 'THUA VÁN · LỖI BI 8',
          summary: reason,
        };
      }

      // Clean 8-ball victory!
      return {
        scored: true,
        pointsAwarded: 1,
        foul: false,
        foulReason: null,
        foulPenaltyPoints: 0,
        keepTurn: true,
        ballInHand: false,
        ballInHandZone: 'none',
        ballsToRespot: [],
        frameOver: true,
        frameWinner: shooter,
        callout: 'CHẾN THẮNG VÁN 8-BALL!',
        summary: `${shooterState.name} ăn hợp lệ bi số 8 và giành chiến thắng ván đấu!`,
      };
    }

    if (foul) {
      return {
        scored: false,
        pointsAwarded: 0,
        foul: true,
        foulReason,
        foulPenaltyPoints: 0,
        keepTurn: false,
        ballInHand: true,
        ballInHandZone: 'anywhere',
        ballsToRespot,
        frameOver: false,
        frameWinner: null,
        callout: 'PHẠM LỖI · BALL IN HAND',
        summary: foulReason ?? 'Phạm lỗi — đối thủ được đặt bi tự do.',
      };
    }

    // Check Call Pocket if required
    const callMatches = (entry: { detail: { ballId: string; pocketId: number } }) => {
      if (!ruleState.callPocketRequired) return true;
      if (ruleState.calledPocketId === null) return true;
      return entry.detail.pocketId === ruleState.calledPocketId;
    };

    // Open table group assignment
    if (ruleState.tableOpen) {
      const validSolids = solidsPocketed.filter(callMatches);
      const validStripes = stripesPocketed.filter(callMatches);
      if (validSolids.length > 0 || validStripes.length > 0) {
        const chosenGroup: PlayerGroup =
          validSolids.length >= validStripes.length ? 'solids' : 'stripes';
        shooterState.group = chosenGroup;
        opponentState.group = chosenGroup === 'solids' ? 'stripes' : 'solids';
        ruleState.tableOpen = false;
        const label = chosenGroup === 'solids' ? 'BI TRƠN (1–7)' : 'BI SỌC (9–15)';
        return {
          scored: true,
          pointsAwarded: validSolids.length + validStripes.length,
          foul: false,
          foulReason: null,
          foulPenaltyPoints: 0,
          keepTurn: true,
          ballInHand: false,
          ballInHandZone: 'none',
          ballsToRespot: [],
          frameOver: false,
          frameWinner: null,
          callout: `CHỌN ${label}`,
          summary: `${shooterState.name} xác lập nhóm ${label} và tiếp tục lượt đánh.`,
        };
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
        ballsToRespot: [],
        frameOver: false,
        frameWinner: null,
        callout: null,
        summary: 'Không vào bi hợp lệ. Bàn vẫn Mở, đổi lượt.',
      };
    }

    // Closed table: check if shooter pocketed own group
    const myKind = shooterState.group === 'solids' ? 'solid' : 'stripe';
    const myPotted = pocketedObjects.filter((x) => x.ball.kind === myKind && callMatches(x));
    const scored = myPotted.length > 0;

    return {
      scored,
      pointsAwarded: myPotted.length,
      foul: false,
      foulReason: null,
      foulPenaltyPoints: 0,
      keepTurn: scored,
      ballInHand: false,
      ballInHandZone: 'none',
      ballsToRespot: [],
      frameOver: false,
      frameWinner: null,
      callout: myPotted.length >= 2 ? `CÚ ĐÚP ${myPotted.length} BI!` : null,
      summary: scored
        ? `${shooterState.name} đưa vào ${myPotted.length} bi nhóm mình.`
        : 'Đổi lượt thi đấu.',
    };
  }
}
