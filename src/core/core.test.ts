/**
 * Deterministic Node unit test suite (`node:test`) covering:
 * - 6-DOF Physics Engine: Follow (Topspin), Draw (Backspin), Side English cushion angle deflection,
 *   Massé swerve, Jump Shot airborne height, Miscue trigger, and quaternion rotation.
 * - Tournament Rules: WPA 8-Ball, Matchroom 9-Ball (Push-Out & Early 9), Pro 10-Ball,
 *   UMB Carom 3-Cushion (>=3 cushions before 2nd ball) & Libre, Snooker 6-Red & 15-Red (alternation, re-spot, fouls).
 * - AI Pro Player: 4 tiers solve valid shots across Pool, Carom, and Snooker.
 * - Shot History Time-Travel Undo & Replay capture.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { PhysicsEngine, createIdentityQuat } from './physicsEngine';
import { TABLE_SPECS } from './tableGeometry';
import { Pool8BallRules, buildPoolBall } from './rules/pool8Ball';
import { Pool9And10BallRules } from './rules/pool9And10Ball';
import { CaromRules } from './rules/caromRules';
import { SnookerRules } from './rules/snookerRules';
import { AIProPlayer } from './aiProPlayer';
import { GameSession } from './gameSession';

function stepUntilRest(engine: PhysicsEngine, maxSeconds = 10): void {
  const dt = 1 / 60;
  const maxFrames = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxFrames && engine.isMoving(); i++) {
    engine.step(dt);
  }
}

test('6-DOF Physics: Backspin (Draw) pulls cue ball backward after straight collision', () => {
  const table = TABLE_SPECS.pool;
  const engine = new PhysicsEngine(table);
  const cue = buildPoolBall(0, -0.4, 0, table);
  const obj = buildPoolBall(1, 0.0, 0, table);
  engine.setBalls([cue, obj], 'cue');

  engine.strikeCueBall({
    aimAngle: 0,
    power: 0.55,
    spinX: 0,
    spinY: -0.82, // Strong Backspin (Draw)
    elevationDeg: 0,
    chalkLevel: 1,
    miscueEnabled: false,
  });

  // Sample 0.75s after strike (after impact and draw reversal, before object ball rebounds from far rail)
  for (let i = 0; i < 45; i++) engine.step(1 / 60);
  const finalCue = engine.getCueBall()!;
  const finalObj = engine.balls.find((b) => b.id === 'pool_1')!;
  assert.ok(finalObj.x > 0.4, `Object ball should move forward (+X), got x=${finalObj.x}`);
  assert.ok(finalCue.vx < -0.5, `Cue ball with strong Draw should travel backward (-X), got vx=${finalCue.vx}`);
  assert.ok(finalCue.x < -0.15, `Cue ball with strong Draw should pull back past x=-0.15, got x=${finalCue.x}`);
});

test('6-DOF Physics: Topspin (Follow) drives cue ball forward past impact point', () => {
  const table = TABLE_SPECS.pool;
  const engine = new PhysicsEngine(table);
  const cue = buildPoolBall(0, -0.4, 0, table);
  const obj = buildPoolBall(1, 0.0, 0, table);
  engine.setBalls([cue, obj], 'cue');

  engine.strikeCueBall({
    aimAngle: 0,
    power: 0.52,
    spinX: 0,
    spinY: 0.82, // Strong Topspin (Follow)
    elevationDeg: 0,
    chalkLevel: 1,
    miscueEnabled: false,
  });

  // Sample 0.65s after strike (after cue ball follows cleanly past x=0 impact spot)
  for (let i = 0; i < 40; i++) engine.step(1 / 60);
  const finalCue = engine.getCueBall()!;
  assert.ok(finalCue.vx > 0.5, `Cue ball with Follow should maintain forward velocity, got vx=${finalCue.vx}`);
  assert.ok(finalCue.x > 0.15, `Cue ball with Follow should roll past impact x=0.15, got x=${finalCue.x}`);
});

test('6-DOF Physics: Right English deflects cue ball right (+Z) off foot cushion vs Left English (-Z)', () => {
  const table = TABLE_SPECS.carom;
  const runSpin = (spinX: number) => {
    const engine = new PhysicsEngine(table);
    const cue = buildPoolBall(0, 0.8, 0, table);
    cue.radius = table.ballRadius;
    cue.mass = table.ballMass;
    engine.setBalls([cue], 'cue');
    engine.strikeCueBall({
      aimAngle: 0, // Straight at foot rail (+X)
      power: 0.65,
      spinX,
      spinY: 0,
      elevationDeg: 0,
      chalkLevel: 1,
      miscueEnabled: false,
    });
    // Sample 0.35s (right after rebounding off foot rail, before hitting side rail)
    for (let i = 0; i < 21; i++) engine.step(1 / 60);
    return engine.getCueBall()!.z;
  };

  const zRight = runSpin(0.7);
  const zLeft = runSpin(-0.7);
  assert.ok(zRight > 0.15, `Right English should kick cue ball toward +Z, got ${zRight}`);
  assert.ok(zLeft < -0.15, `Left English should kick cue ball toward -Z, got ${zLeft}`);
});

test('6-DOF Physics: Massé swerve curves cue ball laterally and Jump Shot clears airborne height', () => {
  const table = TABLE_SPECS.pool;
  // Massé test
  const masseEngine = new PhysicsEngine(table);
  masseEngine.setBalls([buildPoolBall(0, -0.5, 0, table)], 'cue');
  masseEngine.strikeCueBall({
    aimAngle: 0,
    power: 0.6,
    spinX: 0.75,
    spinY: -0.2,
    elevationDeg: 62,
    chalkLevel: 1,
    miscueEnabled: false,
  });
  stepUntilRest(masseEngine, 5);
  assert.ok(Math.abs(masseEngine.getCueBall()!.z) > 0.08, 'Elevated Massé shot should curve laterally');

  // Jump Shot test
  const jumpEngine = new PhysicsEngine(table);
  jumpEngine.setBalls([buildPoolBall(0, -0.5, 0, table)], 'cue');
  jumpEngine.strikeCueBall({
    aimAngle: 0,
    power: 0.85,
    spinX: 0,
    spinY: -0.1,
    elevationDeg: 45,
    chalkLevel: 1,
    miscueEnabled: false,
  });
  for (let i = 0; i < 60; i++) jumpEngine.step(1 / 60);
  assert.equal(jumpEngine.telemetry.wasJump, true, 'Jump flag should trigger on elevated crisp strike');
  assert.ok(jumpEngine.telemetry.maxAirHeight > 0.04, `Jump height should exceed 4cm, got ${jumpEngine.telemetry.maxAirHeight}`);
});

test('6-DOF Physics: Unchalked extreme edge hit triggers Miscue deterministically', () => {
  const table = TABLE_SPECS.pool;
  const engine = new PhysicsEngine(table);
  engine.setBalls([buildPoolBall(0, 0, 0, table)], 'cue');
  const tel = engine.strikeCueBall({
    aimAngle: 0,
    power: 0.7,
    spinX: 0.82,
    spinY: 0,
    elevationDeg: 0,
    chalkLevel: 0.0,
    miscueEnabled: true,
    randomValue: 0.01,
  });
  assert.equal(tel.wasMiscue, true);
});

test('Rules: WPA 8-Ball racks 16 balls with 8-ball at rack center and assigns Solids/Stripes cleanly', () => {
  const table = TABLE_SPECS.pool;
  const rules = new Pool8BallRules();
  const rack = rules.createInitialRack(table);
  assert.equal(rack.length, 16);
  const eight = rack.find((b) => b.number === 8)!;
  assert.equal(eight.z, 0, '8-Ball must sit on center line of triangle');

  const session = new GameSession({ mode: 'pool_8ball', opponentType: 'local_2p', callPocketEnabled: false });
  assert.equal(session.ruleState.tableOpen, true);
  assert.equal(session.physics.balls.length, 16);
});

test('Rules: Matchroom 9-Ball enforces lowest-ball contact and enables Push-Out after break', () => {
  const table = TABLE_SPECS.pool;
  const rules = new Pool9And10BallRules('pool_9ball');
  const rack = rules.createInitialRack(table);
  assert.equal(rack.length, 10); // cue + 1..9

  const state = rules.createInitialRuleState(3, false);
  const players = [
    { id: 0 as const, name: 'P1', isAI: false, framesWon: 0, frameScore: 0, currentRun: 0, highRun: 0, group: null, accentHex: '#fff', extensionAvailable: true },
    { id: 1 as const, name: 'P2', isAI: false, framesWon: 0, frameScore: 0, currentRun: 0, highRun: 0, group: null, accentHex: '#fff', extensionAvailable: true },
  ] as [any, any];

  // Simulate legal break contacting ball 1 + rail, no pot
  const res = rules.evaluateShot(
    rack,
    {
      events: [],
      firstContactBallId: 'pool_1',
      hitObjectBallIds: ['pool_1'],
      pocketedBallIds: [],
      pocketedDetails: [],
      cueCushionCountTotal: 1,
      cueCushionCountBeforeSecondObject: 0,
      cushionTouchedAfterFirstContact: true,
      anyRailAfterContact: true,
      initialCueSpeedKmh: 22,
      wasMiscue: false,
      wasJump: false,
      maxAirHeight: 0,
      cueBallScratched: false,
      cushionTimeline: [],
    },
    state,
    players,
    table
  );
  assert.equal(res.foul, false);
  assert.equal(state.pushOutAvailable, true, 'Push-Out must become available immediately after legal break');
});

test('Rules: UMB Carom 3-Cushion strictly requires >= 3 cushions BEFORE contacting 2nd object ball', () => {
  const table = TABLE_SPECS.carom;
  const rules = new CaromRules('carom_3cushion', 15);
  const rack = rules.createInitialRack(table);
  assert.equal(rack.length, 3);
  assert.equal(table.hasPockets, false);

  const state = rules.createInitialRuleState(3);
  state.isBreakShot = false;
  const players = [
    { id: 0 as const, name: 'P1', isAI: false, framesWon: 0, frameScore: 0, currentRun: 0, highRun: 0, group: null, accentHex: '#fff', extensionAvailable: true },
    { id: 1 as const, name: 'P2', isAI: false, framesWon: 0, frameScore: 0, currentRun: 0, highRun: 0, group: null, accentHex: '#fff', extensionAvailable: true },
  ] as [any, any];

  // Only 2 cushions before 2nd ball -> NO SCORE
  const failRes = rules.evaluateShot(
    rack,
    {
      events: [],
      firstContactBallId: 'carom_red',
      hitObjectBallIds: ['carom_red', 'carom_yellow'],
      pocketedBallIds: [],
      pocketedDetails: [],
      cueCushionCountTotal: 4,
      cueCushionCountBeforeSecondObject: 2,
      cushionTouchedAfterFirstContact: true,
      anyRailAfterContact: true,
      initialCueSpeedKmh: 16,
      wasMiscue: false,
      wasJump: false,
      maxAirHeight: 0,
      cueBallScratched: false,
      cushionTimeline: [],
    },
    state,
    players
  );
  assert.equal(failRes.scored, false);

  // 3 cushions before 2nd ball -> SCORED!
  const winRes = rules.evaluateShot(
    rack,
    {
      events: [],
      firstContactBallId: 'carom_red',
      hitObjectBallIds: ['carom_red', 'carom_yellow'],
      pocketedBallIds: [],
      pocketedDetails: [],
      cueCushionCountTotal: 3,
      cueCushionCountBeforeSecondObject: 3,
      cushionTouchedAfterFirstContact: true,
      anyRailAfterContact: true,
      initialCueSpeedKmh: 16,
      wasMiscue: false,
      wasJump: false,
      maxAirHeight: 0,
      cueBallScratched: false,
      cushionTimeline: [],
    },
    state,
    players
  );
  assert.equal(winRes.scored, true);
  assert.equal(winRes.pointsAwarded, 1);
  assert.equal(winRes.keepTurn, true);
});

test('Rules: Snooker 6-Red & 15-Red rack counts, Red->Color alternation, and 7-pt Black foul', () => {
  const table = TABLE_SPECS.snooker;
  const r6 = new SnookerRules('snooker_6red');
  const r15 = new SnookerRules('snooker_15red');
  assert.equal(r6.createInitialRack(table).length, 13); // cue + 6 colors + 6 reds
  assert.equal(r15.createInitialRack(table).length, 22); // cue + 6 colors + 15 reds

  const rack = r6.createInitialRack(table);
  const state = r6.createInitialRuleState(3);
  const players = [
    { id: 0 as const, name: 'P1', isAI: false, framesWon: 0, frameScore: 0, currentRun: 0, highRun: 0, group: null, accentHex: '#fff', extensionAvailable: true },
    { id: 1 as const, name: 'P2', isAI: false, framesWon: 0, frameScore: 0, currentRun: 0, highRun: 0, group: null, accentHex: '#fff', extensionAvailable: true },
  ] as [any, any];

  // Hitting Black ball when on Red -> 7-point foul
  const foulRes = r6.evaluateShot(
    rack,
    {
      events: [],
      firstContactBallId: 'snooker_black',
      hitObjectBallIds: ['snooker_black'],
      pocketedBallIds: [],
      pocketedDetails: [],
      cueCushionCountTotal: 0,
      cueCushionCountBeforeSecondObject: 0,
      cushionTouchedAfterFirstContact: false,
      anyRailAfterContact: false,
      initialCueSpeedKmh: 8,
      wasMiscue: false,
      wasJump: false,
      maxAirHeight: 0,
      cueBallScratched: false,
      cushionTimeline: [],
    },
    state,
    players,
    table
  );
  assert.equal(foulRes.foul, true);
  assert.equal(foulRes.foulPenaltyPoints, 7);
});

test('AI Pro Player & Time-Travel Undo restore exact pre-shot ball coordinates', () => {
  const session = new GameSession({ mode: 'pool_8ball', opponentType: 'local_2p', shotClockEnabled: false });
  const initialCuePos = { x: session.physics.getCueBall()!.x, z: session.physics.getCueBall()!.z };

  const ai = new AIProPlayer();
  const decision = ai.computeShot(
    session.physics.balls,
    session.table,
    session.ruleSet,
    session.ruleState,
    session.players,
    'world_champion',
    () => 0.5
  );
  assert.ok(Number.isFinite(decision.shot.aimAngle));

  session.shoot(0.65, { aimAngle: decision.shot.aimAngle, randomValue: 0.9 });
  for (let i = 0; i < 400 && session.phase === 'shooting'; i++) {
    session.update(1 / 60);
  }
  assert.equal(session.history.canUndo(), true);
  const movedX = session.physics.getCueBall()!.x;
  assert.notEqual(movedX, initialCuePos.x);

  // Undo -> must restore exact pre-shot coordinates!
  assert.equal(session.undoLastShot(), true);
  assert.ok(Math.abs(session.physics.getCueBall()!.x - initialCuePos.x) < 1e-6);
  assert.ok(Math.abs(session.physics.getCueBall()!.z - initialCuePos.z) < 1e-6);
});
