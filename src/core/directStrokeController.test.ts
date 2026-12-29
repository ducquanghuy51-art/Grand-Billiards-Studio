/**
 * Deterministic unit tests for DirectStrokeController (Hover-Aim + Press-Hold / Pull-Back Hybrid)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DirectStrokeController,
  computeCursorAimAngle,
  computeHoldChargePower,
  projectDragOntoCueAxis,
} from './directStrokeController';

test('Quick click (< 150ms) does not fire and reports wasQuickTap=true for ball focus / call pocket', () => {
  const ctrl = new DirectStrokeController();
  ctrl.beginPress('mouse', 400, 300, 0.5, 1, 0);
  const step = ctrl.tick(0.08);
  assert.equal(step.mode, 'pending');
  assert.equal(step.powerNorm, 0);

  const res = ctrl.release();
  assert.equal(res.shouldFire, false);
  assert.equal(res.wasQuickTap, true);
});

test('Press-and-hold ramps power smoothly along non-linear curve, emits tactile notches, and breathes past peak', () => {
  const ctrl = new DirectStrokeController();
  ctrl.beginPress('mouse', 400, 300, 0.25, 1, 0);

  // Engage hold_ramp after 0.16s
  const engage = ctrl.tick(0.16);
  assert.equal(engage.mode, 'hold_ramp');
  assert.equal(engage.isAimLocked, true);

  // Mid-charge (~0.8s into ramp) should build meaningfully and cross 25/50% notches
  const notches: number[] = [];
  for (let i = 0; i < 45; i++) {
    const u = ctrl.tick(0.02);
    if (u.crossedNotch !== null) notches.push(u.crossedNotch);
  }
  assert.ok(ctrl.powerNorm > 0.45 && ctrl.powerNorm < 0.95, `Expected mid-high power, got ${ctrl.powerNorm}`);
  assert.ok(notches.includes(25) && notches.includes(50), `Expected 25 & 50 notches, got ${notches}`);

  // Holding past peak (1.45s + 0.95s = half breathing cycle) breathes smoothly downward instead of freezing at 100%
  const peakPower = computeHoldChargePower(1.45, 1.45);
  const breatheLow = computeHoldChargePower(1.45 + 0.95, 1.45);
  assert.ok(peakPower >= 0.99);
  assert.ok(breatheLow < 0.4, `Expected power to breathe back down, got ${breatheLow}`);

  const release = ctrl.release();
  assert.equal(release.shouldFire, true);
  assert.ok(release.powerNorm > 0.45);
});

test('Pulling backward along cue stick axis engages 1:1 physical pull-back distance control', () => {
  const ctrl = new DirectStrokeController();
  // Aiming right (+1, 0) on screen -> pulling LEFT (-dx) is backward!
  ctrl.beginPress('mouse', 500, 300, 0, 1, 0);
  ctrl.updatePointer(420, 300); // 80px backward along cue axis
  const u = ctrl.tick(0.016);
  assert.equal(u.mode, 'pull_back');
  assert.ok(u.powerNorm > 0.35 && u.powerNorm < 0.65, `Expected ~42% pull power, got ${u.powerNorm}`);

  // Pull further back to 100%
  ctrl.updatePointer(300, 300); // 200px backward
  assert.ok(ctrl.powerNorm >= 0.98, `Expected max pull power, got ${ctrl.powerNorm}`);

  // Verify projection helper directly
  assert.equal(projectDragOntoCueAxis(-50, 0, 1, 0), 50);
  assert.equal(projectDragOntoCueAxis(50, 0, 1, 0), -50);
});

test('Pushing forward toward target or explicit cancel aborts shot safely without firing', () => {
  const ctrl = new DirectStrokeController();
  ctrl.beginPress('mouse', 500, 300, 0, 1, 0);
  ctrl.tick(0.5); // Build hold power
  assert.ok(ctrl.powerNorm > 0.2);

  // Push 40px forward along aim direction (+1, 0)
  ctrl.updatePointer(540, 300);
  const u = ctrl.tick(0.016);
  assert.equal(u.mode, 'cancelled');
  assert.equal(u.isCancelled, true);
  assert.equal(u.powerNorm, 0);

  const rel = ctrl.release();
  assert.equal(rel.shouldFire, false);
  assert.equal(rel.wasQuickTap, false);
});

test('Cursor aim maps directly to table coordinates and Shift damps angular change to 0.14x', () => {
  const direct = computeCursorAimAngle(0, 0, 0, 0, 1, false);
  assert.ok(Math.abs(direct - Math.PI / 2) < 1e-6);

  const fine = computeCursorAimAngle(0, 0, 0, 0, 1, true);
  assert.ok(Math.abs(fine - (Math.PI / 2) * 0.14) < 1e-6);
});
