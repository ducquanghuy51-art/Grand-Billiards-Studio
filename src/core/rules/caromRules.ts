/**
 * Official UMB Carom 3-Cushion (3 Băng) & Carom Libre (Bida Phăng) Rules
 * - Pocketless 10ft table with 3 large 61.5mm balls: White (Player 1 cue), Yellow (Player 2 cue), Red
 * - Official UMB break placement:
 *     Red on foot spot, Opponent Yellow on head spot, Shooter White offset 18cm to side on head string
 * - 3-Cushion: Score 1 point when active cue ball contacts BOTH other balls AND has contacted >= 3 cushions
 *   before contacting the second object ball.
 * - Libre: Score 1 point whenever active cue ball contacts both object balls; tracks High Run & optional Balkline corner zones.
 */

import { BallState, ShotTelemetry, createIdentityQuat } from '../physicsEngine';
import { TableGeometrySpec } from '../tableGeometry';
import {
  BilliardsRuleSet,
  PlayerMatchState,
  RuleShotEvaluation,
  RuleState,
} from './ruleInterface';

export class CaromRules implements BilliardsRuleSet {
  public readonly mode: 'carom_3cushion' | 'carom_libre';
  public readonly displayName: string;
  public readonly shortName: string;
  public readonly subtitle: string;
  private readonly targetPoints: number;

  constructor(variant: 'carom_3cushion' | 'carom_libre', targetPoints?: number) {
    this.mode = variant;
    if (variant === 'carom_3cushion') {
      this.displayName = 'Carom 3 Băng (Chuẩn UMB)';
      this.shortName = '3 Băng';
      this.subtitle = 'Bàn không lỗ · ≥3 băng trước bi 2 · Nút Số';
      this.targetPoints = targetPoints ?? 15;
    } else {
      this.displayName = 'Carom Tự Do — Libre';
      this.shortName = 'Libre';
      this.subtitle = 'Bida Phăng · Chuỗi Cơ Cao Điểm (High Run)';
      this.targetPoints = targetPoints ?? 25;
    }
  }

  public createInitialRack(table: TableGeometrySpec): BallState[] {
    const R = table.ballRadius;
    const makeCaromBall = (
      id: 'carom_white' | 'carom_yellow' | 'carom_red',
      num: number,
      colorHex: string,
      label: string,
      x: number,
      z: number
    ): BallState => ({
      id,
      number: num,
      kind: id,
      colorHex,
      label,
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

    // Official UMB break position:
    // - Red on foot spot (+halfLength * 0.5, 0)
    // - Yellow (Player 2 cue) on head spot (-halfLength * 0.5, 0)
    // - White (Player 1 cue) 0.18m to the side of head spot on head string
    return [
      makeCaromBall('carom_white', 0, '#f7f4ec', 'Bi Trắng (CĐ1)', table.headStringX, 0.18),
      makeCaromBall('carom_yellow', 1, '#f4c524', 'Bi Vàng (CĐ2)', table.headStringX, 0),
      makeCaromBall('carom_red', 2, '#cf2228', 'Bi Đỏ', table.footSpotX, 0),
    ];
  }

  public createInitialRuleState(raceTo: number): RuleState {
    const is3C = this.mode === 'carom_3cushion';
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
      caromTargetPoints: this.targetPoints,
      caromActiveCueBallId: 'carom_white',
      statusHeadline: is3C ? 'Đề-pa Carom 3 Băng' : 'Đề-pa Carom Libre',
      statusDetail: is3C
        ? `Bi Trắng chạm Bi Đỏ trước, ăn ≥3 băng rồi chạm Bi Vàng (Đích ${this.targetPoints} điểm).`
        : `Chạm cả Bi Đỏ & Bi Vàng để ghi điểm liên tiếp (Đích ${this.targetPoints} điểm).`,
      calloutBanner: null,
      frameOver: false,
      frameWinner: null,
      matchOver: false,
      matchWinner: null,
      raceTo,
    };
  }

  public getActiveCueBallId(ruleState: RuleState): string {
    return ruleState.activePlayer === 0 ? 'carom_white' : 'carom_yellow';
  }

  public getLegalTargetBallIds(balls: BallState[], ruleState: RuleState): string[] {
    const cueId = this.getActiveCueBallId(ruleState);
    if (ruleState.isBreakShot) {
      return ['carom_red'];
    }
    return balls.filter((b) => !b.pocketed && b.id !== cueId).map((b) => b.id);
  }

  public evaluateShot(
    _balls: BallState[],
    telemetry: ShotTelemetry,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState]
  ): RuleShotEvaluation {
    const shooter = ruleState.activePlayer;
    const shooterState = players[shooter];
    const wasBreak = ruleState.isBreakShot;
    ruleState.isBreakShot = false;

    const hitBoth = telemetry.hitObjectBallIds.length >= 2;
    const cushionsBeforeSecond = telemetry.cueCushionCountBeforeSecondObject;

    // On UMB Break Shot, first contact MUST be the Red ball
    if (wasBreak && telemetry.firstContactBallId !== 'carom_red') {
      return {
        scored: false,
        pointsAwarded: 0,
        foul: false,
        foulReason: 'Cú đề-pa phải chạm Bi Đỏ đầu tiên.',
        foulPenaltyPoints: 0,
        keepTurn: false,
        ballInHand: false,
        ballInHandZone: 'none',
        ballsToRespot: [],
        frameOver: false,
        frameWinner: null,
        callout: 'ĐỀ-PA CHƯA CHẠM BI ĐỎ',
        summary: 'Bi cái không chạm Bi Đỏ đầu tiên trong cú đề-pa — đổi lượt.',
      };
    }

    if (this.mode === 'carom_3cushion') {
      const valid3C = hitBoth && cushionsBeforeSecond >= 3;
      if (valid3C) {
        const nextScore = shooterState.frameScore + 1;
        const wonFrame = nextScore >= ruleState.caromTargetPoints;
        return {
          scored: true,
          pointsAwarded: 1,
          foul: false,
          foulReason: null,
          foulPenaltyPoints: 0,
          keepTurn: !wonFrame,
          ballInHand: false,
          ballInHandZone: 'none',
          ballsToRespot: [],
          frameOver: wonFrame,
          frameWinner: wonFrame ? shooter : null,
          callout: wonFrame
            ? `CHIẾN THẮNG 3 BĂNG (${nextScore} ĐIỂM)!`
            : `${cushionsBeforeSecond} BĂNG · GHI ĐIỂM!`,
          summary: `${shooterState.name} đi ${cushionsBeforeSecond} băng chính xác! (Series ${shooterState.currentRun + 1})`,
        };
      }

      const detail = hitBoth
        ? `Chạm đủ 2 bi nhưng mới đi ${cushionsBeforeSecond}/3 băng trước bi thứ 2.`
        : telemetry.hitObjectBallIds.length === 1
          ? `Chạm 1 bi và ${telemetry.cueCushionCountTotal} băng — chưa hoàn thành 3 băng.`
          : 'Không chạm bi mục tiêu — đổi lượt.';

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
        callout: hitBoth ? `THIẾU BĂNG (${cushionsBeforeSecond}/3)` : null,
        summary: detail,
      };
    }

    // CAROM LIBRE (Free Game)
    if (hitBoth) {
      const nextScore = shooterState.frameScore + 1;
      const nextRun = shooterState.currentRun + 1;
      const wonFrame = nextScore >= ruleState.caromTargetPoints;
      const callout = wonFrame
        ? `THẮNG VÁN LIBRE (${nextScore} ĐIỂM)!`
        : nextRun >= 5
          ? `HIGH RUN ${nextRun} ĐIỂM!`
          : 'GHI ĐIỂM CAROM!';
      return {
        scored: true,
        pointsAwarded: 1,
        foul: false,
        foulReason: null,
        foulPenaltyPoints: 0,
        keepTurn: !wonFrame,
        ballInHand: false,
        ballInHandZone: 'none',
        ballsToRespot: [],
        frameOver: wonFrame,
        frameWinner: wonFrame ? shooter : null,
        callout,
        summary: `${shooterState.name} chạm đủ 2 bi ghi điểm! (Series ${nextRun})`,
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
      summary: 'Chưa chạm đủ 2 bi mục tiêu — chuyển lượt.',
    };
  }
}
