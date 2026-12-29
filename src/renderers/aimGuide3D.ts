/**
 * 3D Precision Aiming Guide & Carom Diamond Formula Grid
 *
 * 3 selectable assist levels:
 *  - 'pro'      : Off (no laser/ghost ball — pure cue stick sightline)
 *  - 'club'     : Short sightline + crisp contact point indicator
 *  - 'standard' : Full Ghost Ball sphere + object ball vector + spin-adjusted cue ball deflection/follow/draw curve + 1st cushion rebound
 *
 * Also supports a toggleable mathematical 8x4 Diamond Grid overlay on the cloth for Carom 3-Cushion & Shot Lab!
 */

import * as THREE from 'three';
import { BallState } from '../core/physicsEngine';
import { TableGeometrySpec } from '../core/tableGeometry';

export type AimAssistLevel = 'pro' | 'club' | 'standard';

export class AimGuide3D {
  public readonly group = new THREE.Group();
  private readonly primaryLine: THREE.Line;
  private readonly primaryGeo: THREE.BufferGeometry;
  private readonly ghostBallMesh: THREE.Mesh;
  private readonly objectPathLine: THREE.Line;
  private readonly objectPathGeo: THREE.BufferGeometry;
  private readonly cueDeflectLine: THREE.Line;
  private readonly cueDeflectGeo: THREE.BufferGeometry;
  private readonly cushionReboundLine: THREE.Line;
  private readonly cushionReboundGeo: THREE.BufferGeometry;
  private readonly contactRing: THREE.Mesh;
  private readonly calledPocketRing: THREE.Mesh;
  private readonly powerTrackRing: THREE.Mesh;
  private readonly powerArcGeo: THREE.BufferGeometry;
  private readonly powerArcMat: THREE.MeshBasicMaterial;
  private readonly powerArcMesh: THREE.Mesh;
  private readonly aimLockRing: THREE.Mesh;
  private readonly aimLockMat: THREE.MeshBasicMaterial;
  private diamondGridGroup: THREE.Group | null = null;

  private readonly materials: THREE.Material[] = [];
  private static readonly ARC_SEGMENTS = 48;

  constructor() {
    // 1. Primary cue sightline
    this.primaryGeo = new THREE.BufferGeometry();
    this.primaryGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const primaryMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
    });
    this.materials.push(primaryMat);
    this.primaryLine = new THREE.Line(this.primaryGeo, primaryMat);
    this.group.add(this.primaryLine);

    // 2. Translucent Ghost Ball sphere at exact impact contact point
    const ghostGeo = new THREE.SphereGeometry(1, 20, 14);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      depthWrite: false,
    });
    this.materials.push(ghostMat);
    this.ghostBallMesh = new THREE.Mesh(ghostGeo, ghostMat);
    this.group.add(this.ghostBallMesh);

    // Contact point ring on cloth directly under Ghost Ball
    const ringGeo = new THREE.RingGeometry(0.85, 1.05, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(ringMat);
    this.contactRing = new THREE.Mesh(ringGeo, ringMat);
    this.group.add(this.contactRing);

    // 3. Object ball predicted departure vector
    this.objectPathGeo = new THREE.BufferGeometry();
    this.objectPathGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const objMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    this.materials.push(objMat);
    this.objectPathLine = new THREE.Line(this.objectPathGeo, objMat);
    this.group.add(this.objectPathLine);

    // 4. Cue ball post-impact spin trajectory (6-point curve showing Follow / Draw / Tangent)
    this.cueDeflectGeo = new THREE.BufferGeometry();
    this.cueDeflectGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
    const cueDefMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.82,
    });
    this.materials.push(cueDefMat);
    this.cueDeflectLine = new THREE.Line(this.cueDeflectGeo, cueDefMat);
    this.group.add(this.cueDeflectLine);

    // 5. Cushion rebound line (includes side English angle opening/closing preview!)
    this.cushionReboundGeo = new THREE.BufferGeometry();
    this.cushionReboundGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const rebMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.72,
    });
    this.materials.push(rebMat);
    this.cushionReboundLine = new THREE.Line(this.cushionReboundGeo, rebMat);
    this.group.add(this.cushionReboundLine);

    // 6. Highlight ring for Called Pocket (Pool 8/10-Ball)
    const callGeo = new THREE.RingGeometry(0.052, 0.072, 28);
    callGeo.rotateX(-Math.PI / 2);
    const callMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(callMat);
    this.calledPocketRing = new THREE.Mesh(callGeo, callMat);
    this.calledPocketRing.visible = false;
    this.group.add(this.calledPocketRing);

    // 7. 3D Diegetic Radial Power Gauge encircling the cue ball (zero eye-travel while direct shooting!)
    const trackGeo = new THREE.RingGeometry(1.75, 2.28, 48);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0x090d14,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(trackMat);
    this.powerTrackRing = new THREE.Mesh(trackGeo, trackMat);
    this.powerTrackRing.visible = false;
    this.group.add(this.powerTrackRing);

    // Pre-allocated radial triangle strip for 0..360 deg swept power arc (updated via setDrawRange -> zero GC!)
    const segs = AimGuide3D.ARC_SEGMENTS;
    const arcPositions = new Float32Array(segs * 6 * 3);
    const rIn = 1.82;
    const rOut = 2.22;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const base = i * 18;
      // Triangle 1: (in0, out0, out1)
      arcPositions[base + 0] = c0 * rIn;
      arcPositions[base + 1] = 0;
      arcPositions[base + 2] = s0 * rIn;
      arcPositions[base + 3] = c0 * rOut;
      arcPositions[base + 4] = 0;
      arcPositions[base + 5] = s0 * rOut;
      arcPositions[base + 6] = c1 * rOut;
      arcPositions[base + 7] = 0;
      arcPositions[base + 8] = s1 * rOut;
      // Triangle 2: (in0, out1, in1)
      arcPositions[base + 9] = c0 * rIn;
      arcPositions[base + 10] = 0;
      arcPositions[base + 11] = s0 * rIn;
      arcPositions[base + 12] = c1 * rOut;
      arcPositions[base + 13] = 0;
      arcPositions[base + 14] = s1 * rOut;
      arcPositions[base + 15] = c1 * rIn;
      arcPositions[base + 16] = 0;
      arcPositions[base + 17] = s1 * rIn;
    }
    this.powerArcGeo = new THREE.BufferGeometry();
    this.powerArcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
    this.powerArcGeo.setDrawRange(0, 0);
    this.powerArcMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(this.powerArcMat);
    this.powerArcMesh = new THREE.Mesh(this.powerArcGeo, this.powerArcMat);
    this.powerArcMesh.visible = false;
    this.group.add(this.powerArcMesh);

    // Crisp Aim-Lock inner reticle ring around cue ball
    const lockGeo = new THREE.RingGeometry(1.36, 1.5, 36);
    lockGeo.rotateX(-Math.PI / 2);
    this.aimLockMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(this.aimLockMat);
    this.aimLockRing = new THREE.Mesh(lockGeo, this.aimLockMat);
    this.aimLockRing.visible = false;
    this.group.add(this.aimLockRing);

    // Keep all aim helper geometry hidden on frame 0 until update() positions & scales them
    this.primaryLine.visible = false;
    this.ghostBallMesh.visible = false;
    this.contactRing.visible = false;
    this.objectPathLine.visible = false;
    this.cueDeflectLine.visible = false;
    this.cushionReboundLine.visible = false;
  }

  /** Rebuild mathematical 8x4 Diamond Grid overlay on cloth (Carom / Shot Lab) */
  public rebuildDiamondGrid(table: TableGeometrySpec, visible: boolean): void {
    if (this.diamondGridGroup) {
      this.group.remove(this.diamondGridGroup);
      this.diamondGridGroup.traverse((obj) => {
        if (obj instanceof THREE.Line) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      this.diamondGridGroup = null;
    }
    if (!visible) return;

    const gridGroup = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.24,
    });
    const y = 0.0028;

    // 8 longitudinal divisions
    for (let i = 1; i < 8; i++) {
      const x = -table.halfLength + (i / 8) * table.playLength;
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, y, -table.halfWidth),
        new THREE.Vector3(x, y, table.halfWidth),
      ]);
      gridGroup.add(new THREE.Line(g, mat));
    }
    // 4 transverse divisions
    for (let j = 1; j < 4; j++) {
      const z = -table.halfWidth + (j / 4) * table.playWidth;
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-table.halfLength, y, z),
        new THREE.Vector3(table.halfLength, y, z),
      ]);
      gridGroup.add(new THREE.Line(g, mat));
    }

    this.diamondGridGroup = gridGroup;
    this.group.add(gridGroup);
  }

  /** Update aim lines imperatively every frame (zero heap allocations) */
  public update(
    visible: boolean,
    assistLevel: AimAssistLevel,
    cueBall: BallState | undefined,
    balls: BallState[],
    table: TableGeometrySpec,
    aimAngle: number,
    spinX: number,
    spinY: number,
    calledPocketId: number | null
  ): void {
    // Called pocket highlight
    if (calledPocketId !== null && table.hasPockets) {
      const p = table.pockets.find((pk) => pk.id === calledPocketId);
      if (p) {
        this.calledPocketRing.visible = true;
        this.calledPocketRing.position.set(p.x, 0.004, p.z);
      } else {
        this.calledPocketRing.visible = false;
      }
    } else {
      this.calledPocketRing.visible = false;
    }

    const showLines = visible && assistLevel !== 'pro' && Boolean(cueBall && !cueBall.pocketed);
    this.primaryLine.visible = showLines;
    this.ghostBallMesh.visible = false;
    this.contactRing.visible = false;
    this.objectPathLine.visible = false;
    this.cueDeflectLine.visible = false;
    this.cushionReboundLine.visible = false;

    if (!showLines || !cueBall) return;

    const R = cueBall.radius;
    const dx = Math.cos(aimAngle);
    const dz = Math.sin(aimAngle);
    const yLine = R;

    // 1. Cast swept sphere (radius 2*R) against all other live balls to find earliest ball hit
    let bestT = Infinity;
    let hitBall: BallState | null = null;
    const minDist = R * 2;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.pocketed || b.id === cueBall.id) continue;
      const fx = cueBall.x - b.x;
      const fz = cueBall.z - b.z;
      const bCoef = fx * dx + fz * dz;
      const cCoef = fx * fx + fz * fz - minDistSq;
      if (bCoef > 0 && cCoef > 0) continue; // Ball is behind ray
      const disc = bCoef * bCoef - cCoef;
      if (disc < 0) continue;
      const t = -bCoef - Math.sqrt(disc);
      if (t > 0.001 && t < bestT) {
        bestT = t;
        hitBall = b;
      }
    }

    // 2. Also intersect cushion rails (maxX, maxZ)
    const maxX = table.halfLength - R;
    const maxZ = table.halfWidth - R;
    let railT = Infinity;
    let railNx = 0;
    let railNz = 0;

    if (Math.abs(dx) > 1e-6) {
      const tx = dx > 0 ? (maxX - cueBall.x) / dx : (-maxX - cueBall.x) / dx;
      if (tx > 0 && tx < railT) {
        railT = tx;
        railNx = dx > 0 ? -1 : 1;
        railNz = 0;
      }
    }
    if (Math.abs(dz) > 1e-6) {
      const tz = dz > 0 ? (maxZ - cueBall.z) / dz : (-maxZ - cueBall.z) / dz;
      if (tz > 0 && tz < railT) {
        railT = tz;
        railNx = 0;
        railNz = dz > 0 ? -1 : 1;
      }
    }

    const hitIsBall = hitBall !== null && bestT < railT;
    let endT = hitIsBall ? bestT : railT;
    if (assistLevel === 'club') {
      endT = Math.min(endT, 0.85);
    }

    const gx = cueBall.x + dx * endT;
    const gz = cueBall.z + dz * endT;

    // Set primary sightline vertices
    const pArr = (this.primaryGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    pArr[0] = cueBall.x;
    pArr[1] = yLine;
    pArr[2] = cueBall.z;
    pArr[3] = gx;
    pArr[4] = yLine;
    pArr[5] = gz;
    this.primaryGeo.attributes.position.needsUpdate = true;

    // Contact dot / ring
    this.contactRing.visible = true;
    this.contactRing.scale.setScalar(R * 0.95);
    this.contactRing.position.set(gx, 0.0032, gz);

    if (assistLevel !== 'standard') return;

    // STANDARD PRO GUIDE: Ghost Ball + Object Vector + Spin-adjusted Cue Trajectory + Cushion Rebound
    if (hitIsBall && hitBall) {
      this.ghostBallMesh.visible = true;
      this.ghostBallMesh.scale.setScalar(R);
      this.ghostBallMesh.position.set(gx, R, gz);

      // Object ball departure direction: from Ghost Ball center -> Object Ball center
      const ox = hitBall.x - gx;
      const oz = hitBall.z - gz;
      const olen = Math.hypot(ox, oz) || 1;
      const uox = ox / olen;
      const uoz = oz / olen;
      const cutCos = Math.max(0.05, dx * uox + dz * uoz);
      let objPreviewLen = 0.35 + cutCos * 0.72;

      // Clamp predicted object ball vector cleanly to inner table cushion boundaries
      if (Math.abs(uox) > 1e-6) {
        const tx = uox > 0 ? (maxX - hitBall.x) / uox : (-maxX - hitBall.x) / uox;
        if (tx > 0) objPreviewLen = Math.min(objPreviewLen, tx);
      }
      if (Math.abs(uoz) > 1e-6) {
        const tz = uoz > 0 ? (maxZ - hitBall.z) / uoz : (-maxZ - hitBall.z) / uoz;
        if (tz > 0) objPreviewLen = Math.min(objPreviewLen, tz);
      }

      const oArr = (this.objectPathGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      oArr[0] = hitBall.x;
      oArr[1] = yLine;
      oArr[2] = hitBall.z;
      oArr[3] = hitBall.x + uox * objPreviewLen;
      oArr[4] = yLine;
      oArr[5] = hitBall.z + uoz * objPreviewLen;
      this.objectPathGeo.attributes.position.needsUpdate = true;
      this.objectPathLine.visible = true;

      // Cue ball post-impact path (tangent line curved by Follow/Draw spinY!)
      // Tangent component: v_after = d - (d . uo) * uo
      const tanX = dx - cutCos * uox;
      const tanZ = dz - cutCos * uoz;
      const cArr = (this.cueDeflectGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let k = 0; k < 6; k++) {
        const s = k / 5;
        // Blend from initial tangent direction into follow (+dx) or draw (-dx) as cloth friction grips spin!
        const bend = spinY * 0.58 * s * s;
        const px = gx + (tanX * 0.45 * s + dx * bend);
        const pz = gz + (tanZ * 0.45 * s + dz * bend);
        cArr[k * 3] = Math.max(-maxX, Math.min(maxX, px));
        cArr[k * 3 + 1] = yLine;
        cArr[k * 3 + 2] = Math.max(-maxZ, Math.min(maxZ, pz));
      }
      this.cueDeflectGeo.attributes.position.needsUpdate = true;
      this.cueDeflectLine.visible = true;
    } else {
      // Hitting cushion directly -> compute 1st cushion rebound including Side English (spinX)!
      const dot = dx * railNx + dz * railNz;
      let rx = dx - 2 * dot * railNx;
      let rz = dz - 2 * dot * railNz;
      // Tangent vector (-railNz, railNx): Right English (+spinX) kicks along -tangent!
      const tx = -railNz;
      const tz = railNx;
      const englishKick = -spinX * 0.46;
      rx += tx * englishKick;
      rz += tz * englishKick;
      const rLen = Math.hypot(rx, rz) || 1;
      rx /= rLen;
      rz /= rLen;

      const rebLen = 0.85;
      const rArr = (this.cushionReboundGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      rArr[0] = gx;
      rArr[1] = yLine;
      rArr[2] = gz;
      rArr[3] = Math.max(-maxX, Math.min(maxX, gx + rx * rebLen));
      rArr[4] = yLine;
      rArr[5] = Math.max(-maxZ, Math.min(maxZ, gz + rz * rebLen));
      this.cushionReboundGeo.attributes.position.needsUpdate = true;
      this.cushionReboundLine.visible = true;
    }
  }

  /** Update 3D diegetic power gauge ring directly around the cue ball (zero GC) */
  public updatePowerGauge(
    visible: boolean,
    cueBall: BallState | undefined,
    aimAngle: number,
    powerNorm: number,
    isAimLocked: boolean,
    isCancelled: boolean
  ): void {
    const active = visible && Boolean(cueBall && !cueBall.pocketed) && (powerNorm > 0.01 || isAimLocked || isCancelled);
    this.powerTrackRing.visible = active;
    this.powerArcMesh.visible = active && !isCancelled && powerNorm > 0.01;
    this.aimLockRing.visible = active && (isAimLocked || isCancelled);

    if (!active || !cueBall) return;

    const R = cueBall.radius;
    const y = 0.0036;

    this.powerTrackRing.position.set(cueBall.x, y, cueBall.z);
    this.powerTrackRing.scale.setScalar(R);

    this.aimLockRing.position.set(cueBall.x, y + 0.0004, cueBall.z);
    this.aimLockRing.scale.setScalar(R);
    this.aimLockMat.color.setHex(isCancelled ? 0xef4444 : 0xfbbf24);
    this.aimLockMat.opacity = isCancelled ? 0.92 : 0.72;

    if (!isCancelled && powerNorm > 0.01) {
      const clamped = Math.max(0, Math.min(1, powerNorm));
      const litSegs = Math.max(1, Math.round(clamped * AimGuide3D.ARC_SEGMENTS));
      this.powerArcGeo.setDrawRange(0, litSegs * 6);
      this.powerArcMesh.position.set(cueBall.x, y + 0.0006, cueBall.z);
      this.powerArcMesh.scale.setScalar(R);
      // Start sweep aligned neatly with aimAngle!
      this.powerArcMesh.rotation.y = -aimAngle;

      if (clamped < 0.42) {
        this.powerArcMat.color.setHex(0x34d399); // Emerald touch zone
      } else if (clamped < 0.78) {
        this.powerArcMat.color.setHex(0xf59e0b); // Championship amber medium-strong
      } else {
        this.powerArcMat.color.setHex(0xef4444); // Crimson break power
      }
    }
  }

  public dispose(): void {
    this.primaryGeo.dispose();
    this.ghostBallMesh.geometry.dispose();
    this.contactRing.geometry.dispose();
    this.objectPathGeo.dispose();
    this.cueDeflectGeo.dispose();
    this.cushionReboundGeo.dispose();
    this.calledPocketRing.geometry.dispose();
    this.powerTrackRing.geometry.dispose();
    this.powerArcGeo.dispose();
    this.aimLockRing.geometry.dispose();
    this.materials.forEach((m) => m.dispose());
    if (this.diamondGridGroup) {
      this.diamondGridGroup.traverse((obj) => {
        if (obj instanceof THREE.Line) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    }
  }
}
