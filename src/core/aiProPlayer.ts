/**
 * 4-Tier Professional Billiards AI Solver
 * Tiers:
 *  - novice (Tập sự)
 *  - club (Câu lạc bộ)
 *  - pro (Chuyên nghiệp)
 *  - world_champion (Vô địch Thế giới)
 *
 * Computes ghost-ball cut angles, line-of-sight obstruction checks, spin position control,
 * pocket calling, Snooker Red/Color sequencing, and Carom Libre / 3-Cushion multi-rail solutions
 * using fast forward simulation rollouts.
 */

import { BallState, PhysicsEngine, ShotInput, cloneBalls } from './physicsEngine';
import { TableGeometrySpec } from './tableGeometry';
import { BilliardsRuleSet, PlayerMatchState, RuleState, findOpenSpot } from './rules/ruleInterface';

export type AIDifficulty = 'novice' | 'club' | 'pro' | 'world_champion';

export interface AIDifficultySpec {
  id: AIDifficulty;
  label: string;
  subtitle: string;
  /** Angular aim jitter in radians */
  aimNoiseRad: number;
  /** Power jitter fraction */
  powerNoise: number;
  /** Uses spin position control */
  usesPositionSpin: boolean;
  /** Carom search candidates */
  caromSamples: number;
}

export const AI_DIFFICULTIES: Record<AIDifficulty, AIDifficultySpec> = {
  novice: {
    id: 'novice',
    label: 'Tập Sự',
    subtitle: 'Đánh cơ bản, thỉnh thoảng lệch góc cắt',
    aimNoiseRad: 0.048,
    powerNoise: 0.14,
    usesPositionSpin: false,
    caromSamples: 14,
  },
  club: {
    id: 'club',
    label: 'Câu Lạc Bộ',
    subtitle: 'Góc cắt khá tốt, biết điều lực vừa phải',
    aimNoiseRad: 0.022,
    powerNoise: 0.08,
    usesPositionSpin: false,
    caromSamples: 26,
  },
  pro: {
    id: 'pro',
    label: 'Chuyên Nghiệp',
    subtitle: 'Điều bi kéo/lê chính xác, tính thế 3 băng',
    aimNoiseRad: 0.009,
    powerNoise: 0.04,
    usesPositionSpin: true,
    caromSamples: 42,
  },
  world_champion: {
    id: 'world_champion',
    label: 'Vô Địch Thế Giới',
    subtitle: 'Gần như tuyệt đối, điều bi & chạy đạn bậc thầy',
    aimNoiseRad: 0.0025,
    powerNoise: 0.018,
    usesPositionSpin: true,
    caromSamples: 60,
  },
};

export interface AIShotDecision {
  shot: ShotInput;
  calledBallId: string | null;
  calledPocketId: number | null;
  ballInHandPlacement?: { x: number; z: number };
  description: string;
}

function isSegmentClear(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  balls: BallState[],
  ignoreIds: string[],
  clearanceRadius: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return true;
  const ux = dx / len;
  const uz = dz / len;

  for (const b of balls) {
    if (b.pocketed || ignoreIds.includes(b.id)) continue;
    const ox = b.x - x1;
    const oz = b.z - z1;
    const proj = ox * ux + oz * uz;
    if (proj <= 0 || proj >= len) continue;
    const perp = Math.abs(ox * -uz + oz * ux);
    if (perp < clearanceRadius + b.radius * 0.96) return false;
  }
  return true;
}

export class AIProPlayer {
  public computeShot(
    balls: BallState[],
    table: TableGeometrySpec,
    ruleSet: BilliardsRuleSet,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState],
    difficulty: AIDifficulty,
    rng: () => number = Math.random
  ): AIShotDecision {
    const spec = AI_DIFFICULTIES[difficulty];
    const cueId = ruleSet.getActiveCueBallId(ruleState);
    const workingBalls = cloneBalls(balls);
    const cue = workingBalls.find((b) => b.id === cueId);

    // Handle Ball-in-Hand placement first
    let placement: { x: number; z: number } | undefined;
    if (ruleState.ballInHand && cue) {
      placement = this.chooseBallInHandPlacement(workingBalls, table, ruleSet, ruleState, players);
      cue.x = placement.x;
      cue.z = placement.z;
      cue.pocketed = false;
    }

    if (!cue) {
      return {
        shot: {
          aimAngle: 0,
          power: 0.5,
          spinX: 0,
          spinY: 0,
          elevationDeg: 0,
          chalkLevel: 1,
          miscueEnabled: false,
        },
        calledBallId: null,
        calledPocketId: null,
        ballInHandPlacement: placement,
        description: 'Cú đánh mặc định',
      };
    }

    // Break shot strategy
    if (ruleState.isBreakShot) {
      return this.computeBreakShot(cue, workingBalls, table, ruleState, spec, rng, placement);
    }

    // Carom 3-Cushion or Libre solver
    if (ruleState.mode === 'carom_3cushion' || ruleState.mode === 'carom_libre') {
      return this.computeCaromShot(cue, workingBalls, table, ruleState, spec, rng);
    }

    // Pocket Billiards (Pool 8/9/10 & Snooker 6/15)
    return this.computePocketShot(
      cue,
      workingBalls,
      table,
      ruleSet,
      ruleState,
      players,
      spec,
      rng,
      placement
    );
  }

  private chooseBallInHandPlacement(
    balls: BallState[],
    table: TableGeometrySpec,
    ruleSet: BilliardsRuleSet,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState]
  ): { x: number; z: number } {
    const legalIds = ruleSet.getLegalTargetBallIds(balls, ruleState, players);
    const cueId = ruleSet.getActiveCueBallId(ruleState);

    if (ruleState.ballInHandZone === 'baulk_d') {
      return findOpenSpot(
        balls,
        table.headStringX - table.baulkDRadius * 0.45,
        table.baulkDRadius * 0.25,
        table,
        cueId
      );
    }
    if (ruleState.ballInHandZone === 'kitchen') {
      return findOpenSpot(balls, table.headStringX - 0.16, 0, table, cueId);
    }

    // Anywhere on table: line up behind best legal target toward easiest pocket
    let bestPos = findOpenSpot(balls, table.headStringX, 0, table, cueId);
    let bestScore = -1e9;
    const R = table.ballRadius;

    for (const id of legalIds) {
      const obj = balls.find((b) => b.id === id && !b.pocketed);
      if (!obj) continue;
      for (const pocket of table.pockets) {
        const pdx = pocket.x - obj.x;
        const pdz = pocket.z - obj.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 0.05) continue;
        const ux = pdx / pDist;
        const uz = pdz / pDist;
        const desiredX = obj.x - ux * 0.42;
        const desiredZ = obj.z - uz * 0.42;
        if (
          Math.abs(desiredX) > table.halfLength - R * 2 ||
          Math.abs(desiredZ) > table.halfWidth - R * 2
        ) {
          continue;
        }
        const spot = findOpenSpot(balls, desiredX, desiredZ, table, cueId);
        const clear = isSegmentClear(obj.x, obj.z, pocket.x, pocket.z, balls, [cueId, obj.id], R);
        const score = (clear ? 100 : -50) - pDist * 20;
        if (score > bestScore) {
          bestScore = score;
          bestPos = spot;
        }
      }
    }
    return bestPos;
  }

  private computeBreakShot(
    cue: BallState,
    balls: BallState[],
    _table: TableGeometrySpec,
    ruleState: RuleState,
    spec: AIDifficultySpec,
    rng: () => number,
    placement?: { x: number; z: number }
  ): AIShotDecision {
    if (ruleState.mode === 'carom_3cushion' || ruleState.mode === 'carom_libre') {
      // Classic UMB break: cut Red on outer side with running English toward foot->side->head
      const red = balls.find((b) => b.id === 'carom_red')!;
      const baseAngle = Math.atan2(red.z - cue.z, red.x - cue.x);
      // Slight right/left cut depending on side
      const cutOffset = cue.z >= 0 ? -0.055 : 0.055;
      const noise = (rng() - 0.5) * spec.aimNoiseRad * 0.6;
      return {
        shot: {
          aimAngle: baseAngle + cutOffset + noise,
          power: ruleState.mode === 'carom_3cushion' ? 0.66 : 0.48,
          spinX: cue.z >= 0 ? 0.45 : -0.45,
          spinY: 0.25,
          elevationDeg: 0,
          chalkLevel: 1,
          miscueEnabled: false,
        },
        calledBallId: null,
        calledPocketId: null,
        ballInHandPlacement: placement,
        description: 'Cú đề-pa Carom chuẩn UMB',
      };
    }

    if (ruleState.mode === 'snooker_6red' || ruleState.mode === 'snooker_15red') {
      // Classic Snooker safety break: clip outer edge of red pack & return cue ball to baulk
      const reds = balls.filter((b) => !b.pocketed && b.kind === 'snooker_red');
      const outerRed = reds.reduce((acc, r) => (r.z > acc.z ? r : acc), reds[0]);
      const angle = Math.atan2(outerRed.z + outerRed.radius * 0.9 - cue.z, outerRed.x - cue.x);
      return {
        shot: {
          aimAngle: angle + (rng() - 0.5) * spec.aimNoiseRad,
          power: 0.54,
          spinX: 0.15,
          spinY: 0.1,
          elevationDeg: 0,
          chalkLevel: 1,
          miscueEnabled: false,
        },
        calledBallId: null,
        calledPocketId: null,
        ballInHandPlacement: placement,
        description: 'Cú khai cuộc an toàn Snooker',
      };
    }

    // Pool 8/9/10-Ball power break directly into apex ball #1
    const apex = balls.find((b) => b.number === 1 && !b.pocketed) ?? balls[1];
    const angle = Math.atan2(apex.z - cue.z, apex.x - cue.x);
    return {
      shot: {
        aimAngle: angle + (rng() - 0.5) * spec.aimNoiseRad * 0.5,
        power: 0.94,
        spinX: 0,
        spinY: 0.18,
        elevationDeg: 0,
        chalkLevel: 1,
        miscueEnabled: false,
      },
      calledBallId: null,
      calledPocketId: null,
      ballInHandPlacement: placement,
      description: 'Cú phá bi uy lực chuẩn giải đấu',
    };
  }

  private computePocketShot(
    cue: BallState,
    balls: BallState[],
    table: TableGeometrySpec,
    ruleSet: BilliardsRuleSet,
    ruleState: RuleState,
    players: [PlayerMatchState, PlayerMatchState],
    spec: AIDifficultySpec,
    rng: () => number,
    placement?: { x: number; z: number }
  ): AIShotDecision {
    const legalIds = ruleSet.getLegalTargetBallIds(balls, ruleState, players);
    const R = table.ballRadius;

    interface Candidate {
      score: number;
      aimAngle: number;
      power: number;
      spinX: number;
      spinY: number;
      ballId: string;
      pocketId: number;
    }

    let best: Candidate | null = null;

    for (const tid of legalIds) {
      const obj = balls.find((b) => b.id === tid && !b.pocketed);
      if (!obj) continue;

      for (const pocket of table.pockets) {
        // Target center slightly inside pocket mouth toward playfield for clean entry
        const aimPx = pocket.x * 0.965;
        const aimPz = pocket.z * 0.965;
        const dxOP = aimPx - obj.x;
        const dzOP = aimPz - obj.z;
        const distOP = Math.hypot(dxOP, dzOP);
        if (distOP < 0.03) continue;

        const uOPx = dxOP / distOP;
        const uOPz = dzOP / distOP;

        // Ghost ball contact point
        const ghostX = obj.x - uOPx * (R * 2);
        const ghostZ = obj.z - uOPz * (R * 2);

        const dxCG = ghostX - cue.x;
        const dzCG = ghostZ - cue.z;
        const distCG = Math.hypot(dxCG, dzCG);
        if (distCG < 0.02) continue;

        const uCGx = dxCG / distCG;
        const uCGz = dzCG / distCG;

        // Cut angle cosine (must be > 0.18, i.e., cut angle < ~79 degrees)
        const cutCos = uCGx * uOPx + uCGz * uOPz;
        if (cutCos < 0.22) continue;

        // Check paths clear
        const cuePathClear = isSegmentClear(cue.x, cue.z, ghostX, ghostZ, balls, [cue.id, obj.id], R * 0.95);
        const objPathClear = isSegmentClear(obj.x, obj.z, aimPx, aimPz, balls, [cue.id, obj.id], R * 0.92);
        if (!cuePathClear || !objPathClear) continue;

        // Score candidate: straighter cut + shorter distance + Snooker high-value color preference
        const snookerValueBonus = ruleState.snookerTarget === 'color' ? obj.points * 3.5 : 0;
        const pocketBonus = pocket.isCorner ? 4 : 0;
        const score = cutCos * 110 - distCG * 18 - distOP * 22 + snookerValueBonus + pocketBonus;

        // Compute ideal shot speed
        const totalDist = distCG + distOP;
        const basePower = Math.max(0.24, Math.min(0.84, 0.22 + totalDist * 0.16 + (1 - cutCos) * 0.28));

        // Position spin for Pro / World Champion
        let spinY = 0;
        if (spec.usesPositionSpin) {
          // Mild draw if object ball is close to rail, mild follow if straighter
          spinY = distOP < 0.45 ? -0.25 : 0.2;
        }

        if (!best || score > best.score) {
          best = {
            score,
            aimAngle: Math.atan2(dzCG, dxCG),
            power: basePower,
            spinX: 0,
            spinY,
            ballId: obj.id,
            pocketId: pocket.id,
          };
        }
      }
    }

    if (best) {
      const aimNoise = (rng() - 0.5) * 2 * spec.aimNoiseRad;
      const powNoise = (rng() - 0.5) * 2 * spec.powerNoise;
      return {
        shot: {
          aimAngle: best.aimAngle + aimNoise,
          power: Math.max(0.18, Math.min(0.95, best.power + powNoise)),
          spinX: best.spinX,
          spinY: best.spinY,
          elevationDeg: 0,
          chalkLevel: 1,
          miscueEnabled: false,
        },
        calledBallId: best.ballId,
        calledPocketId: best.pocketId,
        ballInHandPlacement: placement,
        description: `AI ngắm cắt lỗ ${table.pockets[best.pocketId]?.label ?? ''}`,
      };
    }

    // Fallback: Safety / contact shot directly toward closest legal target
    const fallbackTarget =
      balls.find((b) => legalIds.includes(b.id) && !b.pocketed) ??
      balls.find((b) => b.id !== cue.id && !b.pocketed);
    const angle = fallbackTarget
      ? Math.atan2(fallbackTarget.z - cue.z, fallbackTarget.x - cue.x)
      : 0;

    return {
      shot: {
        aimAngle: angle + (rng() - 0.5) * spec.aimNoiseRad,
        power: 0.48,
        spinX: 0,
        spinY: -0.1,
        elevationDeg: 0,
        chalkLevel: 1,
        miscueEnabled: false,
      },
      calledBallId: fallbackTarget?.id ?? null,
      calledPocketId: 0,
      ballInHandPlacement: placement,
      description: 'AI đánh chiến thuật an toàn',
    };
  }

  /**
   * Carom 3-Cushion & Libre solver using fast deterministic micro-rollouts
   * so AI genuinely finds 3-cushion diamond angles and Libre caroms!
   */
  private computeCaromShot(
    cue: BallState,
    balls: BallState[],
    table: TableGeometrySpec,
    ruleState: RuleState,
    spec: AIDifficultySpec,
    rng: () => number
  ): AIShotDecision {
    const others = balls.filter((b) => !b.pocketed && b.id !== cue.id);
    if (others.length < 2) {
      return {
        shot: {
          aimAngle: 0,
          power: 0.5,
          spinX: 0,
          spinY: 0,
          elevationDeg: 0,
          chalkLevel: 1,
          miscueEnabled: false,
        },
        calledBallId: null,
        calledPocketId: null,
        description: 'Cú đánh Carom',
      };
    }

    const is3C = ruleState.mode === 'carom_3cushion';
    const sim = new PhysicsEngine(table);

    let bestScore = -1e9;
    let bestShot: ShotInput = {
      aimAngle: Math.atan2(others[0].z - cue.z, others[0].x - cue.x),
      power: is3C ? 0.72 : 0.48,
      spinX: 0.35,
      spinY: 0.2,
      elevationDeg: 0,
      chalkLevel: 1,
      miscueEnabled: false,
    };

    const samplesPerBall = Math.max(8, Math.floor(spec.caromSamples / 2));
    const R = table.ballRadius;

    for (const target of others) {
      const baseAngle = Math.atan2(target.z - cue.z, target.x - cue.x);
      const dist = Math.hypot(target.x - cue.x, target.z - cue.z);
      const maxCut = Math.atan2(R * 1.92, Math.max(0.12, dist));

      for (let i = 0; i < samplesPerBall; i++) {
        const frac = (i / (samplesPerBall - 1)) * 2 - 1; // [-1..+1]
        const aimAngle = baseAngle + frac * maxCut * 0.92;
        const spinX = frac >= 0 ? -0.5 : 0.5; // Running English in direction of deflection
        const power = is3C ? 0.68 + Math.abs(frac) * 0.16 : 0.42 + Math.abs(frac) * 0.14;

        sim.setBalls(balls, cue.id);
        const candidate: ShotInput = {
          aimAngle,
          power,
          spinX,
          spinY: is3C ? 0.25 : 0.15,
          elevationDeg: 0,
          chalkLevel: 1,
          miscueEnabled: false,
        };
        sim.strikeCueBall(candidate);

        // Run up to 3.8s in fast 1/30s chunks
        for (let step = 0; step < 115 && sim.isMoving(); step++) {
          sim.step(1 / 30);
        }

        const tel = sim.telemetry;
        const hitBoth = tel.hitObjectBallIds.length >= 2;
        let score = 0;
        if (is3C) {
          if (hitBoth && tel.cueCushionCountBeforeSecondObject >= 3) {
            score = 1000 + tel.cueCushionCountBeforeSecondObject * 10;
          } else {
            const secondBall = others.find((o) => o.id !== target.id)!;
            const simCue = sim.getCueBall()!;
            const simSecond = sim.balls.find((b) => b.id === secondBall.id)!;
            const endDist = Math.hypot(simCue.x - simSecond.x, simCue.z - simSecond.z);
            score = tel.cueCushionCountTotal * 18 - endDist * 40 + (tel.firstContactBallId ? 25 : -100);
          }
        } else {
          if (hitBoth) {
            score = 1000 - tel.cueCushionCountTotal * 5;
          } else {
            const secondBall = others.find((o) => o.id !== target.id)!;
            const simCue = sim.getCueBall()!;
            const simSecond = sim.balls.find((b) => b.id === secondBall.id)!;
            const endDist = Math.hypot(simCue.x - simSecond.x, simCue.z - simSecond.z);
            score = -endDist * 60 + (tel.firstContactBallId ? 30 : -100);
          }
        }

        if (score > bestScore) {
          bestScore = score;
          bestShot = candidate;
        }
        if (score >= 995 && spec.id !== 'world_champion') break;
      }
      if (bestScore >= 995) break;
    }

    const noise = (rng() - 0.5) * 2 * spec.aimNoiseRad;
    const powNoise = (rng() - 0.5) * 2 * spec.powerNoise;
    return {
      shot: {
        ...bestShot,
        aimAngle: bestShot.aimAngle + noise,
        power: Math.max(0.2, Math.min(0.95, bestShot.power + powNoise)),
      },
      calledBallId: null,
      calledPocketId: null,
      description: is3C ? 'AI tính công thức Carom 3 Băng' : 'AI ngắm chạm 2 bi Libre',
    };
  }
}
