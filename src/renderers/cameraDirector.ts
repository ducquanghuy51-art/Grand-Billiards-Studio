/**
 * Championship Camera Director (4 Live Modes + Broadcast Auto-Track + 0.35x Slow-Mo Replay + Title Tour)
 *
 * Modes:
 *  - 'eye_level' : Pro Eye-Level down-the-cue view
 *  - 'orbit_3d'  : Free 360-degree 3/4 Arena Orbit & Zoom
 *  - 'overhead'  : Tactical Overhead (auto-rotates 90° on portrait mobile screens to fill vertical display!)
 *  - 'broadcast' : Matchroom/UMB Television Gantry auto-tracking ball motion & close-up 0.35x Slow-Mo Replay
 *
 * Uses frame-rate independent exponential damping (`THREE.MathUtils.damp`) and pre-allocated scratch vectors (zero GC).
 */

import * as THREE from 'three';
import { BallState } from '../core/physicsEngine';
import { TableGeometrySpec } from '../core/tableGeometry';

export type CameraModeId = 'eye_level' | 'orbit_3d' | 'overhead' | 'broadcast';

export const CAMERA_MODE_LABELS: Record<CameraModeId, { label: string; short: string }> = {
  eye_level: { label: 'Góc Cơ Thủ', short: 'Cơ Thủ' },
  orbit_3d: { label: '3D Tự Do', short: '3D Orbit' },
  overhead: { label: 'Từ Trên Xuống', short: 'Trên Cao' },
  broadcast: { label: 'Truyền Hình', short: 'TV Cam' },
};

export class CameraDirector {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraModeId = 'orbit_3d';
  public orbitYaw = -Math.PI * 0.5; // Side-on championship 3/4 view initially
  public orbitPitch = 0.68;
  public orbitDistance = 2.85;

  private isPortrait = false;
  private aspect = 16 / 9;
  private titleTime = 0;
  private trauma = 0;

  // Pre-allocated zero-GC scratch vectors
  private readonly desiredPos = new THREE.Vector3(0, 1.9, 2.4);
  private readonly desiredLook = new THREE.Vector3(0, 0.04, 0);
  private readonly currentLook = new THREE.Vector3(0, 0.04, 0);
  private readonly desiredUp = new THREE.Vector3(0, 1, 0);
  private readonly currentUp = new THREE.Vector3(0, 1, 0);

  constructor(width: number, height: number) {
    this.aspect = Math.max(0.3, width / Math.max(1, height));
    this.isPortrait = height > width * 1.05;
    this.camera = new THREE.PerspectiveCamera(42, this.aspect, 0.05, 40);
    this.camera.position.set(0, 1.95, 2.45);
    this.camera.lookAt(0, 0, 0);
  }

  public resize(width: number, height: number): void {
    this.aspect = Math.max(0.3, width / Math.max(1, height));
    this.isPortrait = height > width * 1.05;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  public setMode(mode: CameraModeId): void {
    this.mode = mode;
    if (mode === 'orbit_3d') {
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch, 0.25, 1.38);
    }
  }

  public addImpactTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public adjustOrbit(deltaYaw: number, deltaPitch: number): void {
    this.orbitYaw += deltaYaw;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + deltaPitch, 0.18, 1.44);
  }

  public adjustZoom(delta: number): void {
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + delta, 1.25, 5.2);
  }

  public snapToGameplay(table: TableGeometrySpec, cueBall: BallState | undefined, aimAngle: number): void {
    this.computeTargetPose(false, false, false, 0, table, cueBall, [], aimAngle);
    this.camera.position.copy(this.desiredPos);
    this.currentLook.copy(this.desiredLook);
    this.currentUp.copy(this.desiredUp);
    this.camera.up.copy(this.currentUp);
    this.camera.lookAt(this.currentLook);
  }

  public update(
    dt: number,
    isTitleMode: boolean,
    isShooting: boolean,
    isReplay: boolean,
    table: TableGeometrySpec,
    cueBall: BallState | undefined,
    balls: BallState[],
    aimAngle: number
  ): void {
    this.titleTime += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.8);

    this.computeTargetPose(
      isTitleMode,
      isShooting,
      isReplay,
      this.titleTime,
      table,
      cueBall,
      balls,
      aimAngle
    );

    // Smooth exponential damping
    const posLambda = isTitleMode ? 2.5 : isReplay ? 6.5 : 7.5;
    const lookLambda = isTitleMode ? 3.0 : 9.0;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredPos.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredPos.y, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredPos.z, posLambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this.desiredLook.x, lookLambda, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this.desiredLook.y, lookLambda, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this.desiredLook.z, lookLambda, dt);

    this.currentUp.x = THREE.MathUtils.damp(this.currentUp.x, this.desiredUp.x, 8, dt);
    this.currentUp.y = THREE.MathUtils.damp(this.currentUp.y, this.desiredUp.y, 8, dt);
    this.currentUp.z = THREE.MathUtils.damp(this.currentUp.z, this.desiredUp.z, 8, dt);
    this.currentUp.normalize();

    this.camera.up.copy(this.currentUp);
    this.camera.lookAt(this.currentLook);

    // Subtle micro-trauma shake on explosive break impacts
    if (this.trauma > 0.01) {
      const shake = this.trauma * this.trauma * 0.018;
      this.camera.position.x += (Math.sin(this.titleTime * 47) * shake);
      this.camera.position.y += (Math.cos(this.titleTime * 53) * shake);
    }
  }

  private computeTargetPose(
    isTitleMode: boolean,
    isShooting: boolean,
    isReplay: boolean,
    time: number,
    table: TableGeometrySpec,
    cueBall: BallState | undefined,
    balls: BallState[],
    aimAngle: number
  ): void {
    this.desiredUp.set(0, 1, 0);

    // 1. LIVE WORLD TITLE SCREEN CINEMATIC FLYOVER (frame table on right-center leaving calm left space for title lockup)
    if (isTitleMode) {
      const orbitAngle = Math.PI * 0.34 + Math.sin(time * 0.22) * 0.42;
      const radius = table.playLength * 1.12;
      const height = 1.25 + Math.sin(time * 0.31) * 0.14;
      this.desiredPos.set(
        Math.cos(orbitAngle) * radius,
        height,
        Math.sin(orbitAngle) * radius
      );
      // Offset look slightly left so the gleaming table & racked balls sit prominently right-of-center!
      this.desiredLook.set(-0.22, 0.02, 0.06);
      return;
    }

    // 2. SLOW-MOTION 0.35x CINEMATIC CLOSE-UP REPLAY
    if (isReplay && cueBall) {
      // Low dramatic telephoto-feel angle tracking the moving action
      const angle = aimAngle + 0.65;
      this.desiredPos.set(
        cueBall.x - Math.cos(angle) * 1.18,
        0.58,
        cueBall.z - Math.sin(angle) * 1.18
      );
      this.desiredLook.set(cueBall.x * 0.65, 0.03, cueBall.z * 0.65);
      return;
    }

    // 3. OVERHEAD TACTICAL 2D/3D VIEW (auto-orients long table axis vertically on portrait phones!)
    if (this.mode === 'overhead') {
      const margin = 1.24;
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const tanHalfFov = Math.tan(fovRad * 0.5);
      const tableTotalL = table.playLength + table.railWidth * 2;
      const tableTotalW = table.playWidth + table.railWidth * 2;

      let height: number;
      if (this.isPortrait) {
        // Rotate camera up along +X so long axis runs vertically up/down phone screen!
        const hForLength = (tableTotalL * 0.5 * margin) / tanHalfFov;
        const hForWidth = (tableTotalW * 0.5 * margin) / (tanHalfFov * this.aspect);
        height = Math.max(hForLength, hForWidth);
        this.desiredPos.set(0, height, 0.001);
        this.desiredLook.set(0, 0, 0);
        this.desiredUp.set(1, 0, 0);
      } else {
        const hForWidth = (tableTotalW * 0.5 * margin) / tanHalfFov;
        const hForLength = (tableTotalL * 0.5 * margin) / (tanHalfFov * this.aspect);
        height = Math.max(hForWidth, hForLength);
        this.desiredPos.set(0, height, 0.001);
        this.desiredLook.set(0, 0, 0);
        this.desiredUp.set(0, 0, -1);
      }
      return;
    }

    // 4. PRO EYE-LEVEL BEHIND THE CUE
    if (this.mode === 'eye_level' && cueBall && !cueBall.pocketed) {
      if (isShooting) {
        // Rise gracefully slightly during shot so player watches balls travel cleanly
        const backDist = 1.45;
        this.desiredPos.set(
          cueBall.x - Math.cos(aimAngle) * backDist,
          0.72,
          cueBall.z - Math.sin(aimAngle) * backDist
        );
        this.desiredLook.set(
          cueBall.x * 0.5 + Math.cos(aimAngle) * 0.4,
          0.03,
          cueBall.z * 0.5 + Math.sin(aimAngle) * 0.4
        );
      } else {
        const backDist = this.isPortrait ? 1.15 : 0.92;
        this.desiredPos.set(
          cueBall.x - Math.cos(aimAngle) * backDist,
          0.34,
          cueBall.z - Math.sin(aimAngle) * backDist
        );
        this.desiredLook.set(
          cueBall.x + Math.cos(aimAngle) * 0.85,
          0.04,
          cueBall.z + Math.sin(aimAngle) * 0.85
        );
      }
      return;
    }

    // 5. BROADCAST TELEVISION AUTO-TRACK CAMERA
    if (this.mode === 'broadcast') {
      // Compute moving balls centroid to gently pan TV camera with the action
      let focusX = 0;
      let focusZ = 0;
      if (isShooting && balls.length > 0) {
        let weightSum = 0;
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.pocketed) continue;
          const spd = Math.hypot(b.vx, b.vz);
          if (spd > 0.15) {
            focusX += b.x * spd;
            focusZ += b.z * spd;
            weightSum += spd;
          }
        }
        if (weightSum > 0.01) {
          focusX = THREE.MathUtils.clamp(focusX / weightSum, -table.halfLength * 0.7, table.halfLength * 0.7);
          focusZ = THREE.MathUtils.clamp(focusZ / weightSum, -table.halfWidth * 0.7, table.halfWidth * 0.7);
        }
      } else if (cueBall && !cueBall.pocketed) {
        focusX = cueBall.x * 0.32;
        focusZ = cueBall.z * 0.32;
      }

      const scaleFactor = table.playLength / 2.54;
      if (this.isPortrait) {
        // Portrait broadcast gantry from head end looking down table
        this.desiredPos.set(-table.halfLength * 1.48, 1.95 * scaleFactor, focusZ * 0.55);
        this.desiredLook.set(focusX * 0.45 + 0.25, 0.02, focusZ * 0.4);
      } else {
        // Classic Matchroom side-elevated TV angle
        this.desiredPos.set(
          focusX * 0.45 - 0.35,
          1.78 * scaleFactor,
          table.halfWidth * 2.75 + 0.55
        );
        this.desiredLook.set(focusX * 0.5, 0.02, focusZ * 0.3);
      }
      return;
    }

    // 6. DEFAULT: 3D ARENA ORBIT 3/4 VIEW (aspect-aware so portrait phones show the whole table comfortably!)
    const aspectBoost = this.isPortrait ? Math.min(2.15, 1.05 / Math.max(0.45, this.aspect)) : 1.0;
    const distScale = (table.playLength / 2.54) * aspectBoost;
    const dist = this.orbitDistance * distScale;
    const effectivePitch = this.isPortrait ? Math.max(this.orbitPitch, 0.86) : this.orbitPitch;
    const horiz = Math.cos(effectivePitch) * dist;
    const y = Math.sin(effectivePitch) * dist;
    const targetX = cueBall && !cueBall.pocketed && !isShooting ? cueBall.x * 0.14 : 0;
    const targetZ = cueBall && !cueBall.pocketed && !isShooting ? cueBall.z * 0.14 : 0;

    this.desiredPos.set(
      targetX + Math.cos(this.orbitYaw) * horiz,
      Math.max(0.32, y),
      targetZ + Math.sin(this.orbitYaw) * horiz
    );
    this.desiredLook.set(targetX, 0.03, targetZ);
  }
}
