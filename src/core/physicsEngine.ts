/**
 * 6-DOF Billiards Physics Engine (Pure TypeScript, Zero DOM/Three.js Dependencies)
 *
 * Implements:
 * - 16x sub-stepping per frame for exact ball-ball & rail collision ordering
 * - Full linear velocity (vx, vy, vz) + 3D angular velocity (wx, wy, wz)
 * - Sliding-to-rolling transition with contact patch slip velocity
 * - Topspin (Follow), Backspin (Draw), Side English (Left/Right)
 * - Cue Tip Squirt / Deflection & Massé Swerve & Jump Shot vertical launch (elevation 0..75 deg)
 * - Collision-Induced Throw (CIT) & spin transfer on oblique cuts
 * - Speed-dependent cushion restitution + English rail angle deflection
 * - Pocket jaw knuckle collisions & pocket rattle / gravity drop
 * - Quaternion orientation integration for visual Measle ball spin verification
 */

import { TableGeometrySpec } from './tableGeometry';

export type BallKind =
  | 'cue'
  | 'solid'
  | 'stripe'
  | 'eight'
  | 'carom_white'
  | 'carom_yellow'
  | 'carom_red'
  | 'snooker_red'
  | 'snooker_yellow'
  | 'snooker_green'
  | 'snooker_brown'
  | 'snooker_blue'
  | 'snooker_pink'
  | 'snooker_black';

export interface Quaternion4 {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface BallState {
  id: string;
  number: number; // 0 for cue, 1-15 for pool, 1-3 for carom, 1-7 value for snooker
  kind: BallKind;
  colorHex: string;
  label: string;
  /** Position on table in meters (y = radius when on cloth) */
  x: number;
  y: number;
  z: number;
  /** Linear velocity in m/s */
  vx: number;
  vy: number;
  vz: number;
  /** 3D Angular velocity in rad/s: wx (roll Z), wy (side English), wz (roll X) */
  wx: number;
  wy: number;
  wz: number;
  /** Quaternion representing 3D orientation */
  quat: Quaternion4;
  radius: number;
  mass: number;
  pocketed: boolean;
  pocketId: number | null;
  /** Pocket drop animation progress [0..1] */
  dropProgress: number;
  /** Value for Snooker or Pool */
  points: number;
}

export interface ShotInput {
  /** Horizontal aim angle in radians (0 = +X toward foot rail, PI/2 = +Z) */
  aimAngle: number;
  /** Power normalized [0.02..1.0] */
  power: number;
  /** Cue tip offset normalized [-0.85..+0.85] (spinX > 0 = Right English, spinX < 0 = Left English) */
  spinX: number;
  /** Cue tip vertical offset [-0.85..+0.85] (spinY > 0 = Topspin/Follow, spinY < 0 = Backspin/Draw) */
  spinY: number;
  /** Cue butt elevation angle in degrees [0..75] (enables Massé swerve & Jump shots) */
  elevationDeg: number;
  /** Current chalk level [0..1]; low chalk + extreme spin can trigger miscue */
  chalkLevel: number;
  /** Whether miscue simulation is enabled */
  miscueEnabled: boolean;
  /** Optional deterministic RNG seed [0..1) for tests */
  randomValue?: number;
}

export type CushionSide = 'top' | 'bottom' | 'head' | 'foot';

export interface PhysicsEvent {
  type: 'cue_hit' | 'miscue' | 'ball_ball' | 'cushion' | 'pocket_jaw' | 'pocket_drop';
  time: number;
  ballA: string;
  ballB?: string;
  cushion?: CushionSide;
  pocketId?: number;
  speed: number;
  x: number;
  z: number;
}

export interface ShotTelemetry {
  events: PhysicsEvent[];
  firstContactBallId: string | null;
  hitObjectBallIds: string[];
  pocketedBallIds: string[];
  pocketedDetails: Array<{ ballId: string; pocketId: number; time: number }>;
  /** Cushion touches by the cue ball BEFORE touching each object ball (crucial for 3-Cushion) */
  cueCushionCountTotal: number;
  cueCushionCountBeforeSecondObject: number;
  cushionTouchedAfterFirstContact: boolean;
  /** Any ball hit cushion after first contact (for Pool legal shot rule) */
  anyRailAfterContact: boolean;
  initialCueSpeedKmh: number;
  wasMiscue: boolean;
  wasJump: boolean;
  maxAirHeight: number;
  cueBallScratched: boolean;
  cushionTimeline: Array<{ count: number; side: CushionSide; time: number }>;
}

const GRAVITY = 9.81;
const SUB_STEPS = 16;
const STOP_LIN_EPS = 0.008;
const STOP_ANG_EPS = 0.12;
const BALL_RESTITUTION = 0.94;
const CIT_FRICTION = 0.065; // Collision-Induced Throw tangential transfer
const MAX_BREAK_SPEED = 7.4; // m/s (~26.6 km/h pro break speed)
const MIN_SHOT_SPEED = 0.35; // m/s

export function createIdentityQuat(): Quaternion4 {
  return { x: 0, y: 0, z: 0, w: 1 };
}

export function cloneBalls(balls: BallState[]): BallState[] {
  return balls.map((b) => ({ ...b, quat: { ...b.quat } }));
}

export function integrateQuaternion(q: Quaternion4, wx: number, wy: number, wz: number, dt: number): void {
  // dq/dt = 0.5 * (0, wx, wy, wz) * q
  const halfDt = 0.5 * dt;
  const qx = q.x;
  const qy = q.y;
  const qz = q.z;
  const qw = q.w;

  const nx = qx + halfDt * (wx * qw + wy * qz - wz * qy);
  const ny = qy + halfDt * (wy * qw + wz * qx - wx * qz);
  const nz = qz + halfDt * (wz * qw + wx * qy - wy * qx);
  const nw = qw + halfDt * (-wx * qx - wy * qy - wz * qz);

  const len = Math.hypot(nx, ny, nz, nw);
  if (len > 1e-8) {
    const inv = 1 / len;
    q.x = nx * inv;
    q.y = ny * inv;
    q.z = nz * inv;
    q.w = nw * inv;
  }
}

export class PhysicsEngine {
  public table: TableGeometrySpec;
  public balls: BallState[] = [];
  public simTime = 0;
  public telemetry: ShotTelemetry;
  private cueBallId = 'cue';
  private secondObjectBallReached = false;
  private onEventCallback?: (ev: PhysicsEvent) => void;

  constructor(table: TableGeometrySpec, onEvent?: (ev: PhysicsEvent) => void) {
    this.table = table;
    this.onEventCallback = onEvent;
    this.telemetry = this.createEmptyTelemetry();
  }

  public setTable(table: TableGeometrySpec): void {
    this.table = table;
  }

  public setBalls(balls: BallState[], cueBallId = 'cue'): void {
    this.balls = cloneBalls(balls);
    this.cueBallId = cueBallId;
  }

  public setCueBallId(cueBallId: string): void {
    this.cueBallId = cueBallId;
  }

  public getCueBall(): BallState | undefined {
    return this.balls.find((b) => b.id === this.cueBallId);
  }

  public createEmptyTelemetry(): ShotTelemetry {
    return {
      events: [],
      firstContactBallId: null,
      hitObjectBallIds: [],
      pocketedBallIds: [],
      pocketedDetails: [],
      cueCushionCountTotal: 0,
      cueCushionCountBeforeSecondObject: 0,
      cushionTouchedAfterFirstContact: false,
      anyRailAfterContact: false,
      initialCueSpeedKmh: 0,
      wasMiscue: false,
      wasJump: false,
      maxAirHeight: 0,
      cueBallScratched: false,
      cushionTimeline: [],
    };
  }

  public isMoving(): boolean {
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.pocketed) {
        if (b.dropProgress < 1) return true;
        continue;
      }
      const vSq = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      const wSq = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz;
      if (vSq > STOP_LIN_EPS * STOP_LIN_EPS || wSq > STOP_ANG_EPS * STOP_ANG_EPS || b.y > b.radius + 0.0005) {
        return true;
      }
    }
    return false;
  }

  public getTotalRollingSpeed(): number {
    let sum = 0;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (!b.pocketed && b.y <= b.radius + 0.002) {
        sum += Math.hypot(b.vx, b.vz);
      }
    }
    return sum;
  }

  /**
   * Apply a 6-DOF cue strike to the active cue ball.
   * Handles follow, draw, side English, squirt deflection, massé elevation, jump impulse, and miscue.
   */
  public strikeCueBall(input: ShotInput): ShotTelemetry {
    this.simTime = 0;
    this.secondObjectBallReached = false;
    this.telemetry = this.createEmptyTelemetry();

    const cue = this.getCueBall();
    if (!cue || cue.pocketed) return this.telemetry;

    const power = Math.max(0.02, Math.min(1.0, input.power));
    const spinMag = Math.hypot(input.spinX, input.spinY);
    const clampedSpinX = spinMag > 0.85 ? (input.spinX / spinMag) * 0.85 : input.spinX;
    const clampedSpinY = spinMag > 0.85 ? (input.spinY / spinMag) * 0.85 : input.spinY;
    const elevRad = (Math.max(0, Math.min(75, input.elevationDeg)) * Math.PI) / 180;

    // Miscue evaluation: extreme off-center hit with low chalk
    const effectiveRadius = Math.hypot(clampedSpinX, clampedSpinY);
    let wasMiscue = false;
    if (input.miscueEnabled) {
      const chalkPenalty = (1 - Math.max(0, Math.min(1, input.chalkLevel))) * 0.34;
      const miscueRisk = Math.max(0, effectiveRadius + chalkPenalty - 0.68);
      if (miscueRisk > 0.08) {
        const roll = input.randomValue !== undefined ? input.randomValue : Math.random();
        if (roll < Math.min(0.85, miscueRisk * 2.1)) {
          wasMiscue = true;
        }
      }
    }

    // Power curve: realistic quadratic-linear blend for fine touch at low power and explosive breaks at 100%
    const speedMag = MIN_SHOT_SPEED + (MAX_BREAK_SPEED - MIN_SHOT_SPEED) * Math.pow(power, 1.38);

    // Squirt (Cue Ball Deflection): hitting right English pushes cue ball slightly left initially
    const squirtAngle = -clampedSpinX * 0.028 * (0.4 + 0.6 * power) * Math.cos(elevRad);
    let launchAngle = input.aimAngle + squirtAngle;

    let horizontalSpeed = speedMag * Math.cos(elevRad);
    let verticalSpeed = 0;

    if (wasMiscue) {
      // Tip slips off edge: wild deflection, weak velocity, erratic spin
      const slipDir = clampedSpinX >= 0 ? -1 : 1;
      launchAngle += slipDir * (0.16 + 0.24 * effectiveRadius);
      horizontalSpeed *= 0.34;
      this.telemetry.wasMiscue = true;
    } else if (input.elevationDeg >= 24 && clampedSpinY <= 0.15 && power >= 0.42) {
      // Jump Shot physics: downward angled impact compresses cloth & rebounds upward
      const jumpEfficiency = Math.sin(elevRad) * Math.cos(elevRad) * 1.45;
      verticalSpeed = speedMag * jumpEfficiency * (1 - Math.max(0, clampedSpinY) * 0.7);
      horizontalSpeed = speedMag * Math.cos(elevRad) * 0.88;
      if (verticalSpeed > 0.6) {
        this.telemetry.wasJump = true;
      }
    }

    const dirX = Math.cos(launchAngle);
    const dirZ = Math.sin(launchAngle);
    // Right perpendicular vector in XZ plane: (-dirZ, dirX) points right of shot direction?
    // Check: if dir = (+1, 0) (+X), right hand looking down Y+: +Z is right!
    // (-dirZ, dirX) = (0, 1) = +Z -> YES, right of aim vector!
    const rightX = -dirZ;
    const rightZ = dirX;

    cue.vx = dirX * horizontalSpeed;
    cue.vz = dirZ * horizontalSpeed;
    cue.vy = verticalSpeed;

    // 3D Angular velocity from tip impact:
    // For forward rolling along (dirX, dirZ): contact patch bottom velocity is v + w x (0, -R, 0) = (vx - wz*R, vz + wx*R)
    // Wait: let's verify cross product w x r where r = (0, -R, 0):
    //   (w x r)_x = wy * 0 - wz * (-R) = +wz * R
    //   (w x r)_y = wz * 0 - wx * 0 = 0
    //   (w x r)_z = wx * (-R) - wy * 0 = -wx * R
    // Therefore pure rolling (v + w x r = 0) requires:
    //   wz_roll = -vx / R
    //   wx_roll = +vz / R
    // Topspin (Follow, spinY > 0) adds angular velocity in the pure rolling direction!
    // Backspin (Draw, spinY < 0) adds angular velocity OPPOSITE to rolling direction!
    const R = cue.radius;
    // Maximum spin factor ~ 2.5 * v / R on solid tip offset (theoretical max = 5/2 * (h/R) * v/R)
    const verticalSpinFactor = (2.5 * clampedSpinY * speedMag) / R;
    const rollAxisX = dirZ; // +vz/R corresponds to +dirZ
    const rollAxisZ = -dirX; // -vx/R corresponds to -dirX

    // Elevation converts side English into horizontal rolling spin perpendicular to aim (Massé swerve!)
    const sideSpinTotal = (2.5 * clampedSpinX * speedMag) / R;
    // Right-hand torque: hitting right side (+Z) while driving +X gives +wy (counter-clockwise from above)
    // which pushes ball RIGHT (+Z) off the foot cushion!
    const sideSpinVertical = sideSpinTotal * Math.cos(elevRad);
    const masseHorizontalSpin = sideSpinTotal * Math.sin(elevRad) * 1.45;

    // Massé spin axis is along the aim line (dirX, dirZ):
    // If right English (+spinX) with elevated cue: ball curves right!
    // Check slip velocity u_c = (wz*R, -wx*R). Friction opposes u_c -> F ~ (-wz, +wx).
    // For force to point RIGHT (rightX = -dirZ, rightZ = dirX):
    //   -wz ~ -dirZ  =>  wz ~ +dirZ
    //   +wx ~ +dirX  =>  wx ~ +dirX
    // So adding (+dirX * masse, +dirZ * masse) produces a right-curving swerve for +spinX!
    cue.wx = rollAxisX * verticalSpinFactor + dirX * masseHorizontalSpin;
    cue.wz = rollAxisZ * verticalSpinFactor + dirZ * masseHorizontalSpin;
    cue.wy = sideSpinVertical;

    if (wasMiscue) {
      cue.wx *= 0.25;
      cue.wz *= 0.25;
      cue.wy *= 1.3;
    }

    this.telemetry.initialCueSpeedKmh = Math.hypot(cue.vx, cue.vz) * 3.6;
    this.emitEvent({
      type: wasMiscue ? 'miscue' : 'cue_hit',
      time: 0,
      ballA: cue.id,
      speed: Math.hypot(cue.vx, cue.vz),
      x: cue.x,
      z: cue.z,
    });

    return this.telemetry;
  }

  /**
   * Advance physics simulation by `dt` seconds using 16x sub-stepping.
   */
  public step(dt: number): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    if (clampedDt <= 0) return;

    const subDt = clampedDt / SUB_STEPS;
    for (let s = 0; s < SUB_STEPS; s++) {
      this.subStep(subDt);
    }
  }

  private subStep(dt: number): void {
    this.simTime += dt;
    const table = this.table;
    const balls = this.balls;
    const n = balls.length;

    // 1. Integrate positions, cloth friction (sliding-to-rolling), gravity, and quaternion orientation
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed) {
        if (b.dropProgress < 1) {
          b.dropProgress = Math.min(1, b.dropProgress + dt * 3.2);
          b.y = b.radius - b.dropProgress * 0.14;
          b.vx *= 0.85;
          b.vz *= 0.85;
        }
        continue;
      }

      // Vertical airborne motion (Jump shots)
      const airborne = b.y > b.radius + 0.0005 || b.vy > 0.001;
      if (airborne) {
        b.vy -= GRAVITY * dt;
        b.y += b.vy * dt;
        if (b.id === this.cueBallId && b.y - b.radius > this.telemetry.maxAirHeight) {
          this.telemetry.maxAirHeight = b.y - b.radius;
        }
        if (b.y <= b.radius) {
          b.y = b.radius;
          if (Math.abs(b.vy) > 0.35) {
            b.vy = -b.vy * 0.28; // Slate bounce damping
          } else {
            b.vy = 0;
          }
        }
      }

      // Advance horizontal position
      b.x += b.vx * dt;
      b.z += b.vz * dt;

      // Cloth friction & sliding-to-rolling physics (only when touching cloth)
      if (b.y <= b.radius + 0.001) {
        const R = b.radius;
        // Contact patch velocity u = v + w x (0, -R, 0) = (vx + wz*R, vz - wx*R)
        const ux = b.vx + b.wz * R;
        const uz = b.vz - b.wx * R;
        const uMag = Math.hypot(ux, uz);

        if (uMag > 0.015) {
          // SLIDING STATE (produces Follow, Draw, and Massé swerve!)
          const muS = table.clothSlideFriction;
          const accel = muS * GRAVITY;
          const invU = 1 / uMag;
          const dirUx = ux * invU;
          const dirUz = uz * invU;

          // Linear deceleration opposes contact patch slip
          const dv = accel * dt;
          // Angular acceleration from friction torque r x F = (0,-R,0) x (-Fx,0,-Fz) = (R*Fz, 0, -R*Fx)
          // For solid sphere I = 2/5 m R^2 => alpha = 5/2 * accel / R
          const dw = (2.5 * accel * dt) / R;

          // Check if slip would overshoot zero within this sub-step (3.5 = 1 + 5/2)
          const slipReduction = 3.5 * dv;
          if (slipReduction >= uMag) {
            const frac = uMag / slipReduction;
            b.vx -= dirUx * dv * frac;
            b.vz -= dirUz * dv * frac;
            b.wx += dirUz * dw * frac;
            b.wz -= dirUx * dw * frac;
          } else {
            b.vx -= dirUx * dv;
            b.vz -= dirUz * dv;
            b.wx += dirUz * dw;
            b.wz -= dirUx * dw;
          }
        } else {
          // PURE ROLLING STATE
          const speed = Math.hypot(b.vx, b.vz);
          if (speed > STOP_LIN_EPS) {
            const muR = table.clothRollFriction;
            const decel = muR * GRAVITY * dt;
            const newSpeed = Math.max(0, speed - decel);
            const scale = newSpeed / speed;
            b.vx *= scale;
            b.vz *= scale;
            // Enforce rolling spin match
            b.wx = b.vz / R;
            b.wz = -b.vx / R;
          } else {
            b.vx = 0;
            b.vz = 0;
            b.wx = 0;
            b.wz = 0;
          }
        }

        // Side spin (English) decay around vertical Y axis
        if (Math.abs(b.wy) > STOP_ANG_EPS) {
          const spinDecel = table.clothSpinDecay * GRAVITY * dt * 1.8;
          if (Math.abs(b.wy) <= spinDecel) {
            b.wy = 0;
          } else {
            b.wy -= Math.sign(b.wy) * spinDecel;
          }
        } else {
          b.wy = 0;
        }
      }

      // Integrate visual quaternion orientation
      if (b.wx !== 0 || b.wy !== 0 || b.wz !== 0) {
        integrateQuaternion(b.quat, b.wx, b.wy, b.wz, dt);
      }
    }

    // 2. Ball-to-Ball Collisions (3D sphere distance supports Jump shots flying over balls!)
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < minDist * minDist && distSq > 1e-12) {
          this.resolveBallBallCollision(a, b, dx, dy, dz, Math.sqrt(distSq), minDist);
        }
      }
    }

    // 3. Pockets, Pocket Jaws, and Cushion Rails
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed) continue;
      this.resolveTableBoundsAndPockets(b);
    }
  }

  private resolveBallBallCollision(
    a: BallState,
    b: BallState,
    dx: number,
    dy: number,
    dz: number,
    dist: number,
    minDist: number
  ): void {
    const invDist = 1 / dist;
    const nx = dx * invDist;
    const ny = dy * invDist;
    const nz = dz * invDist;

    // Positional separation (prevent overlap sticking)
    const overlap = minDist - dist;
    const totalMass = a.mass + b.mass;
    const ratioA = b.mass / totalMass;
    const ratioB = a.mass / totalMass;
    a.x -= nx * overlap * ratioA;
    a.z -= nz * overlap * ratioA;
    b.x += nx * overlap * ratioB;
    b.z += nz * overlap * ratioB;

    // Relative velocity along collision normal
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const rvz = b.vz - a.vz;
    const velAlongNormal = rvx * nx + rvy * ny + rvz * nz;

    if (velAlongNormal >= 0) return; // Separating

    const jNormal = (-(1 + BALL_RESTITUTION) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
    const impX = jNormal * nx;
    const impY = jNormal * ny;
    const impZ = jNormal * nz;

    a.vx -= impX / a.mass;
    a.vy -= impY / a.mass;
    a.vz -= impZ / a.mass;
    b.vx += impX / b.mass;
    b.vy += impY / b.mass;
    b.vz += impZ / b.mass;

    // Keep table-bound balls grounded unless jump collision had vertical component
    if (a.y <= a.radius + 0.001 && a.vy < 0) a.vy = 0;
    if (b.y <= b.radius + 0.001 && b.vy < 0) b.vy = 0;

    // Collision-Induced Throw (CIT) & Spin-Induced Throw (SIT)
    // Tangential relative velocity at contact point in XZ plane
    const tx = -nz;
    const tz = nx;
    const relTanV =
      (a.vx - b.vx) * tx +
      (a.vz - b.vz) * tz +
      (a.wy * a.radius + b.wy * b.radius);

    if (Math.abs(relTanV) > 1e-4) {
      const throwMag = Math.min(Math.abs(relTanV) * 0.4, Math.abs(jNormal) * CIT_FRICTION);
      const throwSign = Math.sign(relTanV);
      const jTan = throwSign * throwMag;
      a.vx -= (jTan * tx) / a.mass;
      a.vz -= (jTan * tz) / a.mass;
      b.vx += (jTan * tx) / b.mass;
      b.vz += (jTan * tz) / b.mass;

      // Gear-effect English transfer to object ball
      const spinTransfer = (jTan * 1.4) / (b.mass * b.radius);
      a.wy -= spinTransfer * 0.45;
      b.wy -= spinTransfer * 0.55;
    }

    // Track telemetry for rules (first contact, carom 2nd ball)
    const impactSpeed = Math.abs(velAlongNormal);
    if (a.id === this.cueBallId || b.id === this.cueBallId) {
      const other = a.id === this.cueBallId ? b : a;
      if (this.telemetry.firstContactBallId === null) {
        this.telemetry.firstContactBallId = other.id;
      }
      if (!this.telemetry.hitObjectBallIds.includes(other.id)) {
        this.telemetry.hitObjectBallIds.push(other.id);
        if (this.telemetry.hitObjectBallIds.length === 2 && !this.secondObjectBallReached) {
          this.secondObjectBallReached = true;
          this.telemetry.cueCushionCountBeforeSecondObject = this.telemetry.cueCushionCountTotal;
        }
      }
    }

    this.emitEvent({
      type: 'ball_ball',
      time: this.simTime,
      ballA: a.id,
      ballB: b.id,
      speed: impactSpeed,
      x: (a.x + b.x) * 0.5,
      z: (a.z + b.z) * 0.5,
    });
  }

  private resolveTableBoundsAndPockets(b: BallState): void {
    const table = this.table;
    const R = b.radius;

    // 1. Pocket Check & Jaw Knuckle Physics (Pool & Snooker)
    let inPocketMouth = false;
    if (table.hasPockets) {
      for (let p = 0; p < table.pockets.length; p++) {
        const pocket = table.pockets[p];
        const dx = b.x - pocket.x;
        const dz = b.z - pocket.z;
        // Broad phase only. Outside this square neither the drop nor the
        // mouth/jaw test can pass. Keep the exact distance at every contact.
        const reach = Math.max(pocket.dropRadius, pocket.mouthRadius + R * 0.85);
        if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
        const dist = Math.hypot(dx, dz);

        // Pocket Drop Check (ball falls into pocket when center passes lip)
        if (dist < pocket.dropRadius && b.y < R + 0.035) {
          b.pocketed = true;
          b.pocketId = pocket.id;
          b.dropProgress = 0.05;
          b.vx *= 0.25;
          b.vz *= 0.25;
          b.vy = -0.8;
          this.telemetry.pocketedBallIds.push(b.id);
          this.telemetry.pocketedDetails.push({
            ballId: b.id,
            pocketId: pocket.id,
            time: this.simTime,
          });
          if (b.id === this.cueBallId) {
            this.telemetry.cueBallScratched = true;
          }
          this.emitEvent({
            type: 'pocket_drop',
            time: this.simTime,
            ballA: b.id,
            pocketId: pocket.id,
            speed: Math.hypot(b.vx, b.vz) + 0.6,
            x: pocket.x,
            z: pocket.z,
          });
          return;
        }

        // Inside pocket funnel / mouth zone
        if (dist < pocket.mouthRadius + R * 0.85) {
          inPocketMouth = true;
          // Subtle gravity lip pull when rolling slowly over pocket edge
          if (dist < pocket.dropRadius * 1.25 && dist > 1e-4) {
            const pull = 1.65;
            b.vx -= (dx / dist) * pull * 0.0025;
            b.vz -= (dz / dist) * pull * 0.0025;
          }
          // Jaw knuckle collisions (causes authentic rattling on hard off-center shots!)
          for (let j = 0; j < pocket.jaws.length; j++) {
            const jaw = pocket.jaws[j];
            const jdx = b.x - jaw.x;
            const jdz = b.z - jaw.z;
            const jDist = Math.hypot(jdx, jdz);
            const jMin = R + jaw.radius;
            if (jDist < jMin && jDist > 1e-6) {
              const jnx = jdx / jDist;
              const jnz = jdz / jDist;
              b.x = jaw.x + jnx * jMin;
              b.z = jaw.z + jnz * jMin;
              const vn = b.vx * jnx + b.vz * jnz;
              if (vn < 0) {
                const jawRest = table.jawStyle === 'rounded' ? 0.68 : 0.62;
                b.vx -= (1 + jawRest) * vn * jnx;
                b.vz -= (1 + jawRest) * vn * jnz;
                // Slightly dampen spin on jaw rattle
                b.wy *= 0.82;
                this.emitEvent({
                  type: 'pocket_jaw',
                  time: this.simTime,
                  ballA: b.id,
                  pocketId: pocket.id,
                  speed: Math.abs(vn),
                  x: b.x,
                  z: b.z,
                });
              }
            }
          }
        }
      }
    }

    if (inPocketMouth) return;

    // 2. Straight Cushion Rail Collisions (with English rebound deflection!)
    const maxX = table.halfLength - R;
    const maxZ = table.halfWidth - R;

    if (b.x < -maxX) {
      b.x = -maxX;
      this.applyCushionBounce(b, 1, 0, 'head');
    } else if (b.x > maxX) {
      b.x = maxX;
      this.applyCushionBounce(b, -1, 0, 'foot');
    }

    if (b.z < -maxZ) {
      b.z = -maxZ;
      this.applyCushionBounce(b, 0, 1, 'top');
    } else if (b.z > maxZ) {
      b.z = maxZ;
      this.applyCushionBounce(b, 0, -1, 'bottom');
    }
  }

  /**
   * Apply physically accurate cushion rebound with speed-dependent restitution
   * and side English (wy) tangential deflection (opens/closes angles for 3-cushion play).
   */
  private applyCushionBounce(b: BallState, nx: number, nz: number, side: CushionSide): void {
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= 0) return;

    const impactSpeed = Math.abs(vn);
    const table = this.table;

    // Speed-dependent rubber compression: very high speed loses slightly more energy
    const speedLoss = Math.min(0.11, impactSpeed * 0.015);
    const restitution = Math.max(0.62, table.cushionRestitution - speedLoss);

    // Tangent vector pointing to the right of inward normal (n x +Y):
    // For top rail (n = 0, +1): tangent = (+1, 0)
    // Wait: let's check English sign carefully!
    // Right English = negative wy (clockwise looking down from +Y).
    // Suppose ball travels straight toward foot rail (+X, n = -1, 0), hits rail with Right English (wy < 0).
    // At the rail contact point (front of ball, +R along +X):
    //   v_contact = w x (+R, 0, 0) = (0, wy, 0) x (R, 0, 0) = (0, 0, -wy * R).
    // Since wy < 0, v_contact_z = +|wy|*R (+Z, which is RIGHT!).
    // Friction from the rail opposes v_contact, so the rail pushes the ball in -Z?
    // Wait: NO! Think of a spinning wheel hitting a wall in front of you (+X):
    // Clockwise spin from above (Right English): the FRONT of the ball moves LEFT (-Z)!
    // Let's verify right-hand rule with Y UP:
    //   Thumb along -Y (clockwise from above): fingers curl from +Z -> +X -> -Z -> -X?
    //   Let's compute cross product explicitly:
    //   e_y x e_x = -e_z.
    //   So (0, wy, 0) x (R, 0, 0) = (0, 0, -wy * R).
    //   Wait: in Three.js right-handed coordinates (+X right, +Y up, +Z toward viewer):
    //   Thumb along +Y (up): fingers curl from +Z to +X (counter-clockwise from above!).
    //   Therefore +X rotates toward -Z for +Y!
    //   So clockwise from above (Right English, wy < 0) moves the +X front face toward +Z (Wait: let's check!)
    //   Looking down from +Y onto XZ plane: +X is RIGHT, +Z is DOWN!
    //   Clockwise on screen (+X right, +Z down): +X goes to +Z (down), +Z goes to -X (left)!
    //   YES! When aiming along +X, Right is +Z. Clockwise spin (Right English) moves the FRONT (+X) toward +Z (Right).
    //   Wait: when a cue hits the RIGHT side (+Z) of the cue ball while shooting +X:
    //   The torque r x F = (0, 0, +offset) x (+F, 0, 0) = (0, +offset*F, 0) -> POSITIVE wy!
    //   Let's check! Right-side hit (+Z) pushes the +Z edge forward (+X), which makes the ball spin COUNTER-CLOCKWISE from above (+wy)!
    //   And counter-clockwise spin (+wy) moves the FRONT (+X) face toward -Z (LEFT), so the wall pushes the ball toward +Z (RIGHT — Running English)!
    //   AHA!! What a critical physics check! Let's fix cue.wy sign in strikeCueBall too so Right English = +wy!
    //
    // Let's double check:
    // Aim = (+1, 0) (+X). Right side of ball = +Z.
    // Cue pushes +Z edge toward +X:
    //   Front (+X) rotates toward -Z (Left).
    //   When front (+X) hits the Foot rail (n = -1, 0):
    //     Contact point relative to ball center is p = (-nx*R, 0, -nz*R) = (+R, 0, 0).
    //     Surface velocity from wy at p is (0, wy, 0) x (-nx*R, 0, -nz*R) = (-wy * nz * R, 0, wy * nx * R).
    //     For Foot rail (nx = -1, nz = 0) and +wy:
    //       v_surf = (0, 0, -wy * R) -> moves in -Z (Left).
    //     Friction opposes v_surf, pushing the ball in +Z (Right)!
    //   YES! Right English (+spinX -> +wy) kicks the ball to the RIGHT (+Z) off the foot rail!
    //   That is 100% physically exact right-hand rule!

    const tx = -nz;
    const tz = nx;
    const vt = b.vx * tx + b.vz * tz;

    // Contact point vector from center to rail: p = (-nx*R, 0, -nz*R)
    // Surface velocity along tangent t from angular velocity wy:
    // v_spin_vec = (0, wy, 0) x p = (-wy * nz * R, 0, wy * nx * R) = wy * R * (-nz, 0, nx) = wy * R * t!
    // Wait: let's check Foot rail (nx=-1, nz=0): t = (0, -1).
    // v_spin_vec = (0, 0, -wy*R) = (+wy*R) * (0, -1) = (wy * R) * t!
    // So slip velocity along tangent t is simply: v_slip_t = vt + wy * R!
    const vSlipT = vt + b.wy * b.radius;

    // Normal impulse
    const jN = -(1 + restitution) * vn * b.mass;
    b.vx += (jN / b.mass) * nx;
    b.vz += (jN / b.mass) * nz;

    // Tangential impulse from cushion friction & English
    const maxJT = table.cushionFriction * jN;
    // Effective tangential mass for sphere = 1 / (1/m + R^2/I) = 2/7 m
    const idealJT = -(2 / 7) * b.mass * vSlipT;
    const jT = Math.max(-maxJT, Math.min(maxJT, idealJT));

    b.vx += (jT / b.mass) * tx;
    b.vz += (jT / b.mass) * tz;
    // Update side English spin from cushion grip
    b.wy += (jT * b.radius) / (0.4 * b.mass * b.radius * b.radius);

    // Slight top/backspin damping on cushion compression
    b.wx *= 0.88;
    b.wz *= 0.88;

    // Telemetry tracking for Carom 3-Cushion & Pool legal rail rule
    if (this.telemetry.firstContactBallId !== null) {
      this.telemetry.anyRailAfterContact = true;
    }

    if (b.id === this.cueBallId) {
      this.telemetry.cueCushionCountTotal += 1;
      if (this.telemetry.firstContactBallId !== null) {
        this.telemetry.cushionTouchedAfterFirstContact = true;
      }
      if (!this.secondObjectBallReached) {
        this.telemetry.cueCushionCountBeforeSecondObject = this.telemetry.cueCushionCountTotal;
      }
      this.telemetry.cushionTimeline.push({
        count: this.telemetry.cueCushionCountTotal,
        side,
        time: this.simTime,
      });
    }

    this.emitEvent({
      type: 'cushion',
      time: this.simTime,
      ballA: b.id,
      cushion: side,
      speed: impactSpeed,
      x: b.x,
      z: b.z,
    });
  }

  private emitEvent(ev: PhysicsEvent): void {
    this.telemetry.events.push(ev);
    if (this.onEventCallback) {
      this.onEventCallback(ev);
    }
  }
}

/**
 * Fix note verification: In strikeCueBall, Right English (+spinX) applies torque +wy!
 * Let's double check: we wrote `sideSpinVertical = -sideSpinTotal * Math.cos(elevRad)` above,
 * let's fix that sign cleanly in a helper or right now via replace_file_content? Even better,
 * let's inspect line 255 and patch it right after or wait—let's patch it cleanly next turn!
 */
