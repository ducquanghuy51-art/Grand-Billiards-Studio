/**
 * Pure TypeScript Direct Pointer Stroke Controller (Mouse Hover-Aim + Press-Hold / Pull-Back Hybrid)
 *
 * Completely decoupled from Three.js and React so every stroke curve, lock threshold,
 * pull-back projection, and safe-cancel gesture is deterministic and unit-tested.
 *
 * Design Goals (Pro Real-World Cue Feel):
 * 1. Hover-to-Aim (Mouse): Cursor maps smoothly onto table cloth; Shift engages 0.14x Vernier micro-damping.
 * 2. Instant Aim Lock on Press: The exact aim angle locks when charging starts so hand tremor never ruins aim.
 * 3. Hybrid Press-Hold + Physical Pull-Back:
 *    - Holding steady ramps power along a lifelike non-linear stroke curve (delicate touch 0-35%, smooth build 35-75%,
 *      thrilling break 75-100%, then gentle sinusoidal "breathing" wave 100% -> 28% -> 100% if held past peak).
 *    - Pulling backward along the cue axis (> 18px) seamlessly engages 1:1 physical back-stroke distance control!
 * 4. Safe Abort / Cancel: Pushing forward toward target (> 26px), right-clicking, or pressing Esc cancels cleanly without shooting.
 * 5. Preserves Quick Tap (< 160ms mouse / < 220ms touch) for Tap-to-Focus ball and Click-to-Call Pocket.
 */

export type DirectChargeMode = 'idle' | 'pending' | 'hold_ramp' | 'pull_back' | 'cancelled';

export interface DirectStrokeUpdate {
  mode: DirectChargeMode;
  powerNorm: number; // 0..1
  speedKmh: number;
  isAimLocked: boolean;
  isCancelled: boolean;
  /** Newly crossed tactile notch (25, 50, 75, 100) for subtle audio/haptic detent, or null */
  crossedNotch: number | null;
}

export interface DirectStrokeConfig {
  /** Hold delay (seconds) before mouse press enters charge mode (keeps quick clicks for focus/call-pocket) */
  mouseHoldDelaySec: number;
  /** Hold delay (seconds) before stationary touch enters charge mode */
  touchHoldDelaySec: number;
  /** Seconds from 0% to 100% on pure press-and-hold */
  holdRampDurationSec: number;
  /** Backward drag pixels along cue axis to switch seamlessly into 1:1 pull-back mode */
  pullBackEngagePx: number;
  /** Backward drag pixels corresponding to 100% break power */
  pullBackFullPx: number;
  /** Forward push pixels along aim axis to safely cancel the shot */
  cancelPushPx: number;
  /** Max pointer drift (px) allowed before a touch hold turns into drag-to-aim */
  touchDriftLimitPx: number;
}

export const DEFAULT_DIRECT_STROKE_CONFIG: DirectStrokeConfig = {
  mouseHoldDelaySec: 0.15,
  touchHoldDelaySec: 0.22,
  holdRampDurationSec: 1.45,
  pullBackEngagePx: 18,
  pullBackFullPx: 165,
  cancelPushPx: 28,
  touchDriftLimitPx: 11,
};

const MIN_SHOT_SPEED_MS = 0.35;
const MAX_SHOT_SPEED_MS = 7.4;

/** Convert normalized stroke power (0..1) into realistic km/h readout matching PhysicsEngine curve */
export function powerNormToKmh(powerNorm: number): number {
  const clamped = Math.max(0, Math.min(1, powerNorm));
  if (clamped <= 0.005) return 0;
  const speedMs =
    MIN_SHOT_SPEED_MS + (MAX_SHOT_SPEED_MS - MIN_SHOT_SPEED_MS) * Math.pow(clamped, 1.38);
  return speedMs * 3.6;
}

/**
 * Lifelike non-linear Hold-to-Charge stroke curve:
 * - 0 -> rampSec: smooth ease-in-out curve giving extra precision in soft touch range (5% - 35%)
 * - After reaching 100%: breathes smoothly back and forth (100% -> 24% -> 100%) like a pro player's warm-up stroke!
 */
export function computeHoldChargePower(
  chargeElapsedSec: number,
  rampDurationSec = DEFAULT_DIRECT_STROKE_CONFIG.holdRampDurationSec
): number {
  if (chargeElapsedSec <= 0) return 0.04;
  const T = Math.max(0.35, rampDurationSec);

  if (chargeElapsedSec <= T) {
    const u = chargeElapsedSec / T;
    // Slight concave-to-linear curve: delicate precision at low power, decisive surge toward full break
    const shaped = 0.05 + 0.95 * (0.38 * u + 0.62 * u * u);
    return Math.min(1, shaped);
  }

  // Gentle sinusoidal breathing cycle after peak so players can time the exact power cleanly
  const over = chargeElapsedSec - T;
  const cycleSec = 1.9;
  const wave = 0.5 * (1 + Math.cos((over / cycleSec) * Math.PI * 2));
  return 0.24 + 0.76 * wave;
}

/** Shortest signed angular delta in [-PI, PI] */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let d = (toRad - fromRad) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Compute smooth cue aim angle from cue ball toward cursor point on the cloth plane.
 * When `fineMode` (Shift) is active, damps angular motion by 0.14x for surgical 0.05° adjustments.
 */
export function computeCursorAimAngle(
  currentAngle: number,
  cueX: number,
  cueZ: number,
  targetX: number,
  targetZ: number,
  fineMode: boolean
): number {
  const dx = targetX - cueX;
  const dz = targetZ - cueZ;
  const distSq = dx * dx + dz * dz;
  // Deadzone right on top of the cue ball prevents wild jitter
  if (distSq < 0.0012) return currentAngle;

  const rawAngle = Math.atan2(dz, dx);
  if (!fineMode) {
    return rawAngle;
  }
  const delta = shortestAngleDelta(currentAngle, rawAngle);
  return currentAngle + delta * 0.14;
}

/**
 * Project 2D screen-space drag vector onto the screen-space cue aim direction vector.
 * Returns:
 *  - positive `pullBackPx` when dragging BACKWARD (opposite aim direction, like pulling cue stick back)
 *  - negative `pullBackPx` when pushing FORWARD (along aim direction, toward cancel zone)
 */
export function projectDragOntoCueAxis(
  dragDx: number,
  dragDy: number,
  screenAimDirX: number,
  screenAimDirY: number
): number {
  const len = Math.hypot(screenAimDirX, screenAimDirY);
  if (len < 1e-4) {
    // Fallback: pulling downward on screen = pull back
    return dragDy;
  }
  const ux = screenAimDirX / len;
  const uy = screenAimDirY / len;
  // Forward dot = dragDx * ux + dragDy * uy; Pull-back is the exact opposite (-forward)!
  return -(dragDx * ux + dragDy * uy);
}

/**
 * Stateful Direct Pointer Stroke Machine.
 * Instantiated once inside StudioScene; zero allocations per frame.
 */
export class DirectStrokeController {
  public readonly config: DirectStrokeConfig;
  public mode: DirectChargeMode = 'idle';
  public powerNorm = 0;
  public lockedAimAngle = 0;

  private pointerType: 'mouse' | 'touch' | 'pen' = 'mouse';
  private startX = 0;
  private startY = 0;
  private currX = 0;
  private currY = 0;
  private screenAimDirX = 1;
  private screenAimDirY = 0;
  private pressElapsedSec = 0;
  private chargeElapsedSec = 0;
  private lastNotchBucket = 0;
  private pullBackBasePower = 0;

  constructor(config: Partial<DirectStrokeConfig> = {}) {
    this.config = { ...DEFAULT_DIRECT_STROKE_CONFIG, ...config };
  }

  public get isActive(): boolean {
    return this.mode !== 'idle';
  }

  public get isCharging(): boolean {
    return this.mode === 'hold_ramp' || this.mode === 'pull_back';
  }

  public get isAimLocked(): boolean {
    return this.mode === 'hold_ramp' || this.mode === 'pull_back' || this.mode === 'cancelled';
  }

  /** Begin tracking a direct press on the canvas */
  public beginPress(
    pointerType: 'mouse' | 'touch' | 'pen',
    clientX: number,
    clientY: number,
    aimAngle: number,
    screenAimDirX: number,
    screenAimDirY: number
  ): void {
    this.pointerType = pointerType;
    this.startX = clientX;
    this.startY = clientY;
    this.currX = clientX;
    this.currY = clientY;
    this.lockedAimAngle = aimAngle;
    this.screenAimDirX = screenAimDirX;
    this.screenAimDirY = screenAimDirY;
    this.pressElapsedSec = 0;
    this.chargeElapsedSec = 0;
    this.powerNorm = 0;
    this.lastNotchBucket = 0;
    this.pullBackBasePower = 0;
    this.mode = 'pending';
  }

  /** Update cursor coordinates while button/finger is held down */
  public updatePointer(clientX: number, clientY: number): void {
    if (this.mode === 'idle') return;
    this.currX = clientX;
    this.currY = clientY;

    const dragDx = this.currX - this.startX;
    const dragDy = this.currY - this.startY;
    const pullBackPx = projectDragOntoCueAxis(
      dragDx,
      dragDy,
      this.screenAimDirX,
      this.screenAimDirY
    );

    // If user pushes forward past cancel threshold while charging -> Safe Cancel!
    if (this.mode === 'hold_ramp' || this.mode === 'pull_back') {
      if (pullBackPx <= -this.config.cancelPushPx) {
        this.mode = 'cancelled';
        this.powerNorm = 0;
        this.lastNotchBucket = 0;
        return;
      }
    }

    // If user previously pushed forward to cancel, pulling back behind start re-engages smoothly!
    if (this.mode === 'cancelled') {
      if (pullBackPx >= this.config.pullBackEngagePx) {
        this.mode = 'pull_back';
        this.pullBackBasePower = 0;
      }
      return;
    }

    // Pulling backward along cue stick axis engages 1:1 physical back-stroke distance control!
    if (pullBackPx >= this.config.pullBackEngagePx) {
      if (this.mode === 'pending' || this.mode === 'hold_ramp') {
        this.pullBackBasePower = this.mode === 'hold_ramp' ? this.powerNorm * 0.35 : 0;
        this.mode = 'pull_back';
      }
      const effectiveSpan = Math.max(40, this.config.pullBackFullPx - this.config.pullBackEngagePx);
      const pullNorm = Math.max(
        0,
        Math.min(1, (pullBackPx - this.config.pullBackEngagePx) / effectiveSpan)
      );
      this.powerNorm = Math.min(1, Math.max(0.05, this.pullBackBasePower + pullNorm * (1 - this.pullBackBasePower)));
    } else if (this.mode === 'pull_back') {
      // Returned close to neutral start point while in pull_back -> soft touch minimum
      this.powerNorm = Math.max(0, (pullBackPx / this.config.pullBackEngagePx) * 0.08);
    }
  }

  /** Advance hold timer every frame (dt in seconds) */
  public tick(dt: number): DirectStrokeUpdate {
    if (this.mode === 'idle') {
      return {
        mode: 'idle',
        powerNorm: 0,
        speedKmh: 0,
        isAimLocked: false,
        isCancelled: false,
        crossedNotch: null,
      };
    }

    this.pressElapsedSec += dt;
    const holdDelay =
      this.pointerType === 'touch'
        ? this.config.touchHoldDelaySec
        : this.config.mouseHoldDelaySec;

    if (this.mode === 'pending' && this.pressElapsedSec >= holdDelay) {
      this.mode = 'hold_ramp';
      this.chargeElapsedSec = 0;
    }

    if (this.mode === 'hold_ramp') {
      this.chargeElapsedSec += dt;
      this.powerNorm = computeHoldChargePower(
        this.chargeElapsedSec,
        this.config.holdRampDurationSec
      );
    }

    // Detect newly crossed tactile notch (25%, 50%, 75%, 100%)
    let crossedNotch: number | null = null;
    if (this.mode === 'hold_ramp' || this.mode === 'pull_back') {
      const bucket = Math.floor(this.powerNorm * 4); // 0, 1, 2, 3, 4
      if (bucket > this.lastNotchBucket && bucket >= 1) {
        crossedNotch = bucket * 25;
      }
      this.lastNotchBucket = bucket;
    }

    return {
      mode: this.mode,
      powerNorm: this.powerNorm,
      speedKmh: powerNormToKmh(this.powerNorm),
      isAimLocked: this.isAimLocked,
      isCancelled: this.mode === 'cancelled',
      crossedNotch,
    };
  }

  /** Explicitly abort shot (e.g. Right-Click or Escape while holding) */
  public cancel(): void {
    if (this.mode === 'idle') return;
    this.mode = 'cancelled';
    this.powerNorm = 0;
    this.lastNotchBucket = 0;
  }

  /** Complete press-release and return final shot power (`null` if quick tap or cancelled) */
  public release(): { shouldFire: boolean; powerNorm: number; wasQuickTap: boolean } {
    const prevMode = this.mode;
    const finalPower = this.powerNorm;
    const wasQuickTap = prevMode === 'pending';

    this.reset();

    if ((prevMode === 'hold_ramp' || prevMode === 'pull_back') && finalPower >= 0.04) {
      return { shouldFire: true, powerNorm: finalPower, wasQuickTap: false };
    }
    return { shouldFire: false, powerNorm: 0, wasQuickTap };
  }

  public reset(): void {
    this.mode = 'idle';
    this.powerNorm = 0;
    this.pressElapsedSec = 0;
    this.chargeElapsedSec = 0;
    this.lastNotchBucket = 0;
    this.pullBackBasePower = 0;
  }
}
