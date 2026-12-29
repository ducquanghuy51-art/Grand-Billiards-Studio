/**
 * Official Matchroom 9-Ball & Pro 10-Ball Rules
 * - 9-Ball: Diamond rack (1 at apex, 9 in center), always hit lowest-numbered ball first,
 *   Push-Out option immediately after a legal break, Early 9-Ball combination/carom win.
 * - 10-Ball: 10-ball triangle rack (1 at apex, 10 in center), lowest ball first,
 *   mandatory Call Shot for scoring & 10-ball win (early fluke 10 spots back).
 */

import { BallState, ShotTelemetry } from '../physicsEngine';
import { TableGeometrySpec } from '../tableGeometry';
import { buildPoolBall } from './pool8Ball';
import {
  BilliardsRuleSet,
  PlayerMatchState,
  RuleShotEvaluation,
  RuleState,
  findOpenSpot,
} from './ruleInterface';

export class Pool9And10BallRules implements BilliardsRuleSet {
  public readonly mode: 'pool_9ball' | 'pool_10ball';
  public readonly displayName: string;
  public readonly shortName: string;
  public readonly subtitle: string;
  private readonly moneyBallNum: 9 | 10;

  constructor(variant: 'pool_9ball' | 'pool_10ball') {
    this.mode = variant;
    this.moneyBallNum = variant === 'pool_9ball' ? 9 : 10;
    if (variant === 'pool_9ball') {
      this.displayName = 'Pool 9-Ball (Chuẩn Matchroom)';
      this.shortName = '9-Ball';
      this.subtitle = 'Chạm bi nhỏ nhất · Push-Out · Sớm Bi 9';
    } else {
      this.displayName = 'Pool 10-Ball (Chuyên Nghiệp)';
      this.shortName = '10-Ball';
      this.subtitle = 'Tam giác 10 bi · Gọi Lỗ (Call Shot)';
    }
  }

  public createInitialRack(table: TableGeometrySpec): BallState[] {
    const balls: BallState[] = [];
    balls.push(buildPoolBall(0, table.headStringX - 0.14, 0, table));

    const R = table.ballRadius;
    const spacing = R * 2.012;
    const rowDx = spacing * Math.sqrt(3) * 0.5;

    if (this.mode === 'pool_9ball') {
      // Official 9-ball diamond rack: 1 at apex, 9 at dead center, 2 at back apex
      const rows: number[][] = [
        [1],
        [3, 4],
        [5, 9, 6],
        [7, 8],
        [2],
      ];
      rows.forEach((rowNums, rowIdx) => {
        const count = rowNums.length;
        rowNums.forEach((num, colIdx) => {
          const x = table.footSpotX + rowIdx * rowDx;
          const z = (colIdx - (count - 1) * 0.5) * spacing;
          balls.push(buildPoolBall(num, x, z, table));
        });
      });
    } else {
      // Official 10-ball triangle rack: 1 at apex, 10 at center of row 3, 2 & 3 on back corners
      const rows: number[][] = [
        [1],
        [4, 5],
        [6, 10, 7],
        [2, 8, 9, 3],
      ];
      rows.forEach((rowNums, rowIdx) => {
        const count = rowNums.length;
        rowNums.forEach((num, colIdx) => {
          const x = table.footSpotX + rowIdx * rowDx;
          const z = (colIdx - (count - 1) * 0.5) * spacing;
          balls.push(buildPoolBall(num, x, z, table));
        });
      });
    }

    return balls;
  }

  public createInitialRuleState(raceTo: number, callPocketEnabled: boolean): RuleState {
    const is10 = this.mode === 'pool_10ball';
    return {
      mode: this.mode,
      activePlayer: 0,
      isBreakShot: true,
      tableOpen: false,
      ballInHand: false,
      ballInHandZone: 'none',
      pushOutAvailable: false,
      pushOutDeclared: false,
      callPocketRequired: is10 ? true : callPocketEnabled,
      calledBallId: null,
      calledPocketId: null,
      snookerTarget: 'red',
      snookerNextColorNumber: 2,
      snookerFreeBall: false,
      caromTargetPoints: 0,
      caromActiveCueBallId: 'carom_white',
      statusHeadline: is10 ? 'Cú Phá Bi 10-Ball' : 'Cú Phá Bi 9-Ball',
      statusDetail: `Bắt buộc chạm bi số 1 đầu tiên. ${is10 ? 'Áp dụng luật Gọi Lỗ.' : 'Hỗ trợ Push-Out sau cú phá.'}`,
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

  public getLegalTargetBallIds(balls: BallState[]): string[] {
    const lowest = this.findLowestObjectBall(balls);
    return lowest ? [lowest.id] : [];
  }

  private findLowestObjectBall(balls: BallState[]): BallState | null {
    let best: BallState | null = null;
    for (const b of balls) {
      if (b.pocketed || b.id === 'cue') continue;
      if (!best || b.number < best.number) {
        best = b;
      }
    }
    return best;
  }

  public evaluateShot(
    balls: BallState[],
    telemetry: ShotTelemetry,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState],
    table: TableGeometrySpec
  ): RuleShotEvaluation {
    const shooter = ruleState.activePlayer;
    const shooterState = players[shooter];

    // Note: find lowest ball BEFORE this shot by including balls pocketed during this shot!
    const preShotObjects = balls.filter(
      (b) => b.id !== 'cue' && (!b.pocketed || telemetry.pocketedBallIds.includes(b.id))
    );
    let lowestPreShot: BallState | null = null;
    for (const b of preShotObjects) {
      if (!lowestPreShot || b.number < lowestPreShot.number) {
        lowestPreShot = b;
      }
    }

    const pocketedObjects = telemetry.pocketedDetails
      .filter((d) => d.ballId !== 'cue')
      .map((d) => ({ detail: d, ball: balls.find((b) => b.id === d.ballId)! }))
      .filter((x) => Boolean(x.ball));

    const moneyBallEntry = pocketedObjects.find((x) => x.ball.number === this.moneyBallNum);
    const scratched = telemetry.cueBallScratched;
    const ballsToRespot: Array<{ ballId: string; x: number; z: number }> = [];

    if (scratched) {
      const spot = findOpenSpot(balls, table.headStringX - 0.14, 0, table, 'cue');
      ballsToRespot.push({ ballId: 'cue', x: spot.x, z: spot.z });
    }

    const wasBreak = ruleState.isBreakShot;
    const wasPushOut = ruleState.pushOutDeclared;
    ruleState.isBreakShot = false;
    ruleState.pushOutDeclared = false;
    ruleState.pushOutAvailable = false;

    // 1. PUSH-OUT SHOT (9-Ball / 10-Ball tactical shot right after break)
    if (wasPushOut) {
      if (scratched) {
        if (moneyBallEntry) {
          const spot = findOpenSpot(balls, table.footSpotX, 0, table, moneyBallEntry.ball.id);
          ballsToRespot.push({ ballId: moneyBallEntry.ball.id, x: spot.x, z: spot.z });
        }
        return {
          scored: false,
          pointsAwarded: 0,
          foul: true,
          foulReason: 'Rơi bi cái khi đẩy Push-Out — Đối thủ đặt bi tự do.',
          foulPenaltyPoints: 0,
          keepTurn: false,
          ballInHand: true,
          ballInHandZone: 'anywhere',
          ballsToRespot,
          frameOver: false,
          frameWinner: null,
          callout: 'LỖI PUSH-OUT · BALL IN HAND',
          summary: 'Bi cái rơi lỗ trong cú Push-Out.',
        };
      }
      if (moneyBallEntry) {
        const spot = findOpenSpot(balls, table.footSpotX, 0, table, moneyBallEntry.ball.id);
        ballsToRespot.push({ ballId: moneyBallEntry.ball.id, x: spot.x, z: spot.z });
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
        callout: 'PUSH-OUT HỢP LỆ',
        summary: 'Cú đẩy chiến thuật Push-Out hoàn tất — chuyển lượt cho đối thủ.',
      };
    }

    // 2. FOUL EVALUATION
    let foul = false;
    let foulReason: string | null = null;
    if (scratched) {
      foul = true;
      foulReason = 'Bi cái rơi lỗ (Scratch).';
    } else if (telemetry.firstContactBallId === null) {
      foul = true;
      foulReason = 'Không chạm bi mục tiêu nào.';
    } else if (lowestPreShot && telemetry.firstContactBallId !== lowestPreShot.id) {
      foul = true;
      foulReason = `Bắt buộc chạm bi số ${lowestPreShot.number} nhỏ nhất đầu tiên.`;
    } else if (pocketedObjects.length === 0 && !telemetry.anyRailAfterContact) {
      foul = true;
      foulReason = 'Không vào bi và không chạm băng sau va chạm.';
    }

    // On foul, if 9/10-ball was pocketed it spots back on foot spot
    if (foul) {
      if (moneyBallEntry) {
        const spot = findOpenSpot(balls, table.footSpotX, 0, table, moneyBallEntry.ball.id);
        ballsToRespot.push({ ballId: moneyBallEntry.ball.id, x: spot.x, z: spot.z });
      }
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
        summary: foulReason ?? 'Phạm lỗi — đối thủ đặt bi tự do.',
      };
    }

    // 3. LEGAL SHOT: CHECK MONEY BALL (9 or 10)
    if (moneyBallEntry) {
      // In 10-Ball: 10 on the break or uncalled fluke 10 spots back; 9-Ball wins immediately (Golden Break / Early 9!)
      if (this.mode === 'pool_10ball' && wasBreak) {
        const spot = findOpenSpot(balls, table.footSpotX, 0, table, moneyBallEntry.ball.id);
        ballsToRespot.push({ ballId: moneyBallEntry.ball.id, x: spot.x, z: spot.z });
        return {
          scored: true,
          pointsAwarded: pocketedObjects.length,
          foul: false,
          foulReason: null,
          foulPenaltyPoints: 0,
          keepTurn: true,
          ballInHand: false,
          ballInHandZone: 'none',
          ballsToRespot,
          frameOver: false,
          frameWinner: null,
          callout: 'BI 10 KHI PHÁ · ĐẶT LẠI CHẤM',
          summary: 'Luật 10-Ball: Bi 10 rơi khi phá được đặt lại chấm cuối bàn, giữ lượt đánh.',
        };
      }

      const wrongCalledPocket =
        this.mode === 'pool_10ball' &&
        ruleState.calledPocketId !== null &&
        moneyBallEntry.detail.pocketId !== ruleState.calledPocketId;

      if (wrongCalledPocket) {
        const spot = findOpenSpot(balls, table.footSpotX, 0, table, moneyBallEntry.ball.id);
        ballsToRespot.push({ ballId: moneyBallEntry.ball.id, x: spot.x, z: spot.z });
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
          callout: 'BI 10 SAI LỖ CHỈ ĐỊNH · ĐẶT LẠI',
          summary: 'Bi 10 rơi sai lỗ gọi nên được đặt lại chấm, chuyển lượt.',
        };
      }

      const winBanner = wasBreak
        ? `GOLDEN BREAK BI ${this.moneyBallNum}!`
        : preShotObjects.length > 1
          ? `ĂN SỚM BI ${this.moneyBallNum} · THẮNG VÁN!`
          : `THẮNG VÁN ${this.shortName.toUpperCase()}!`;
      return {
        scored: true,
        pointsAwarded: pocketedObjects.length,
        foul: false,
        foulReason: null,
        foulPenaltyPoints: 0,
        keepTurn: true,
        ballInHand: false,
        ballInHandZone: 'none',
        ballsToRespot: [],
        frameOver: true,
        frameWinner: shooter,
        callout: winBanner,
        summary: `${shooterState.name} ăn hợp lệ bi số ${this.moneyBallNum} và thắng ván!`,
      };
    }

    // Enable Push-Out for the next shot immediately after a legal break
    if (wasBreak) {
      ruleState.pushOutAvailable = true;
    }

    const pottedCount = pocketedObjects.length;
    const validCallScore =
      this.mode !== 'pool_10ball' ||
      wasBreak ||
      ruleState.calledPocketId === null ||
      pocketedObjects.some((p) => p.detail.pocketId === ruleState.calledPocketId);

    const scored = pottedCount > 0 && validCallScore;
    return {
      scored,
      pointsAwarded: scored ? pottedCount : 0,
      foul: false,
      foulReason: null,
      foulPenaltyPoints: 0,
      keepTurn: scored,
      ballInHand: false,
      ballInHandZone: 'none',
      ballsToRespot: [],
      frameOver: false,
      frameWinner: null,
      callout: wasBreak && scored ? `PHÁ VÀO ${pottedCount} BI · HỖ TRỢ PUSH-OUT` : null,
      summary: scored
        ? `${shooterState.name} ăn ${pottedCount} bi hợp lệ — tiếp tục lượt.`
        : wasBreak
          ? 'Phá bi hợp lệ — Đối thủ có thể chọn đẩy Push-Out.'
          : 'Đổi lượt thi đấu.',
    };
  }
}
