/**
 * StudioScene — Imperative Three.js WebGL2 Studio Engine
 *
 * Strictly decoupled from React reconciliation:
 * - Mounted ONCE inside an isolated <div ref> container
 * - Detects Software WebGL (`isSoftwareGl`) via GPU renderer string & paces frames with `afterDraw(tick)`
 * - ACESFilmicToneMapping + SRGBColorSpace + PCFSoftShadowMap + Overhead Softbox PMREM
 * - Procedural 1024px Phenolic Aramith balls with MeshPhysicalMaterial (clearcoat 1.0, clearcoatRoughness 0.03)
 * - Grounded AO Contact Shadow discs beneath every ball
 * - Dynamic chalk & friction burn marks stamped onto the live 2K Simonis cloth texture
 * - Full interactive raycasting: Drag-to-Aim, Orbit-Drag, Tap-to-Focus on balls, Click-to-Call Pocket, Ball-in-Hand / Shot Lab Drag
 * - Complete GPU resource disposal on mode switch, theme change, and unmount
 */

import * as THREE from 'three';
import { BilliardsFoleyEngine } from '../audio/billiardsFoley';
import {
  DirectChargeMode,
  DirectStrokeController,
  computeCursorAimAngle,
} from '../core/directStrokeController';
import { GameSession, HudSnapshot, MatchConfig } from '../core/gameSession';
import { BallState, PhysicsEvent } from '../core/physicsEngine';
import { TableStandard } from '../core/tableGeometry';
import {
  CustomAppearanceState,
  VenueThemeSpec,
  resolveVenueTheme,
} from '../themes/venueThemes';
import { AimAssistLevel, AimGuide3D } from './aimGuide3D';
import { CameraDirector, CameraModeId } from './cameraDirector';
import { CueAndChalkRig } from './cueAndChalkMesh';
import {
  createBallMicroRoughnessMap,
  createBallTexture,
  createContactShadowTexture,
  createOverheadSoftboxPMREM,
} from './proceduralAssets';
import { BuiltTableRig, buildChampionshipTable } from './tableBuilder';

interface BallVisualNode {
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  texture: THREE.CanvasTexture;
  material: THREE.MeshPhysicalMaterial;
}

export interface PullPreviewMeta {
  directMode: DirectChargeMode;
  isAimLocked: boolean;
  isCancelled: boolean;
}

export interface StudioSceneOptions {
  container: HTMLDivElement;
  initialConfig?: Partial<MatchConfig>;
  initialAppearance: CustomAppearanceState;
  onHudUpdate: (snap: HudSnapshot) => void;
  onPullPowerPreview?: (powerNorm: number, speedKmh: number, meta?: PullPreviewMeta) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class StudioScene {
  public readonly session: GameSession;
  public readonly foley = new BilliardsFoleyEngine();
  public readonly cameraDirector: CameraDirector;

  private readonly container: HTMLDivElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly isSoftwareGl: boolean;
  private readonly maxAnisotropy: number;

  // Lighting rig
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private envMapTexture: THREE.Texture | null = null;

  // Scene assemblies
  private tableRig: BuiltTableRig | null = null;
  private readonly ballGroup = new THREE.Group();
  private ballSharedGeo: THREE.SphereGeometry | null = null;
  private ballMicroRoughnessTex: THREE.CanvasTexture;
  private contactShadowGeo: THREE.PlaneGeometry;
  private contactShadowTex: THREE.CanvasTexture;
  private contactShadowMat: THREE.MeshBasicMaterial;
  private readonly ballNodes = new Map<string, BallVisualNode>();
  private readonly cueRig: CueAndChalkRig;
  private readonly aimGuide: AimGuide3D;

  // Appearance & settings
  private appearance: CustomAppearanceState;
  private resolvedTheme: VenueThemeSpec;
  private currentTableStandard: TableStandard;
  public aimAssistLevel: AimAssistLevel = 'standard';
  public showDiamondGrid = false;
  public showBalklineZones = false;
  public directStrokeEnabled = true;

  // Lifecycle & interaction state
  public isTitleScreen = true;
  public isPaused = false;
  private disposed = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private pullPowerNorm = 0;
  private readonly directStroke = new DirectStrokeController();
  private prevDirectCancelled = false;

  // Pointer & keyboard interaction (zero per-frame GC)
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcPointer = new THREE.Vector2();
  private readonly clothHitPoint = new THREE.Vector3();
  private readonly clothMathPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly projVecA = new THREE.Vector3();
  private readonly projVecB = new THREE.Vector3();
  private readonly keysHeld = new Set<string>();
  private activePointerId: number | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private pointerLastPos = { x: 0, y: 0 };
  private pointerMovedDist = 0;
  private pointerMode: 'none' | 'aim' | 'orbit' | 'drag_ball' | 'direct_charge' | 'touch_pending' = 'none';
  private draggedBallId: string | null = null;
  private keyChargePower = 0;
  private isKeyCharging = false;
  private onPullPowerPreview?: (powerNorm: number, speedKmh: number, meta?: PullPreviewMeta) => void;
  private resizeObserver: ResizeObserver | null = null;

  constructor(opts: StudioSceneOptions) {
    this.container = opts.container;
    this.appearance = { ...opts.initialAppearance };
    this.resolvedTheme = resolveVenueTheme(this.appearance);
    this.onPullPowerPreview = opts.onPullPowerPreview;
    this.isSoftwareGl = detectSoftwareWebGL();
    if (this.isSoftwareGl && document.documentElement.classList.contains('native')) {
      throw new Error('GPU WebGL2 không khả dụng. Hãy cập nhật Android System WebView và mở lại ứng dụng.');
    }

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'billiards-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.isSoftwareGl
      ? 1
      : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.cameraDirector = new CameraDirector(width, height);
    this.cueRig = new CueAndChalkRig(this.appearance.cueSkinId, this.maxAnisotropy);
    this.aimGuide = new AimGuide3D();
    this.ballMicroRoughnessTex = createBallMicroRoughnessMap();

    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    this.contactShadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.scene.add(this.ballGroup);
    this.scene.add(this.cueRig.cuePivot);
    this.scene.add(this.cueRig.chalkCubeMesh);
    this.scene.add(this.cueRig.dustPoints);
    this.scene.add(this.aimGuide.group);

    this.setupLighting();

    this.session = new GameSession(opts.initialConfig, {
      onHudUpdate: opts.onHudUpdate,
      onPhysicsEvent: (ev) => this.handlePhysicsEvent(ev),
      onShotClockTick: (sec) => this.foley.playShotClockTick(sec),
      onApplause: () => this.foley.playArenaApplause(),
    });

    this.currentTableStandard = this.session.table.standard;
    this.rebuildEnvironmentAndTable();
    this.rebuildBallMeshes();
    this.syncBallTransforms();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraDirector.camera);
    }

    this.attachEvents();
    this.lastTimestamp = performance.now();
    // Present initial frame immediately so the 3D table is visible without blank-frame delay
    this.cameraDirector.update(
      0.016,
      this.isTitleScreen,
      false,
      false,
      this.session.table,
      this.session.physics.getCueBall(),
      this.session.physics.balls,
      this.session.aimAngle
    );
    this.renderer.render(this.scene, this.cameraDirector.camera);
    this.scheduleNextFrame();
  }

  // A fixed directional light's depth map is camera-independent. Check all
  // dynamic casters after Three updates their world matrices, before shadow pass.
  private casters: {mesh: THREE.Mesh; world: THREE.Matrix4; visible: boolean}[] = [];
  private refreshCasters() {
    this.idleValid = false;
    this.casters.length = 0;
    this.scene.traverse(node => {
      if (node instanceof THREE.Mesh && node.castShadow) {
        this.casters.push({mesh:node, world:new THREE.Matrix4(), visible:false});
      }
    });
    this.keyLight.shadow.needsUpdate = true;
  }
  private readonly checkShadows = () => {
    const shadow = this.keyLight.shadow;
    for (let i=0; i<this.casters.length; i++) {
      const item = this.casters[i];
      let node: THREE.Object3D | null = item.mesh;
      while (node && node.visible) node = node.parent;
      const visible = node === null;
      if (visible !== item.visible || (visible && !item.world.equals(item.mesh.matrixWorld))) {
        item.world.copy(item.mesh.matrixWorld);
        item.visible = visible;
        shadow.needsUpdate = true;
      }
    }
  };

  private setupLighting(): void {
    this.scene.background = new THREE.Color(this.resolvedTheme.arenaBgHex);
    this.scene.fog = new THREE.FogExp2(this.resolvedTheme.arenaBgHex, 0.075);

    this.hemiLight = new THREE.HemisphereLight(
      this.resolvedTheme.hemiSkyHex,
      this.resolvedTheme.hemiGroundHex,
      0.85
    );
    this.hemiLight.position.set(0, 6, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      this.resolvedTheme.keyLightHex,
      this.resolvedTheme.keyLightIntensity
    );
    this.keyLight.position.set(0.35, 4.6, 0.55);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 9.0;
    const d = 2.4;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.015;
    this.scene.add(this.keyLight);
    if (!this.isSoftwareGl) {
      this.keyLight.shadow.autoUpdate = false;
      this.scene.onBeforeRender = this.checkShadows;
    }

    this.rimLight = new THREE.DirectionalLight(0xc8dcff, 0.72);
    this.rimLight.position.set(-2.5, 2.8, -2.4);
    this.scene.add(this.rimLight);

    // Subtle warm opposing raking fill light to reveal beveled lacquer rails, brass apron plaques & turned legs
    this.fillLight = new THREE.DirectionalLight(0xffe6c2, 0.42);
    this.fillLight.position.set(2.4, 1.85, 2.8);
    this.scene.add(this.fillLight);
  }

  private rebuildEnvironmentAndTable(): void {
    this.resolvedTheme = resolveVenueTheme(this.appearance);

    // Update scene mood & lights
    this.scene.background = new THREE.Color(this.resolvedTheme.arenaBgHex);
    this.scene.fog = new THREE.FogExp2(this.resolvedTheme.arenaBgHex, 0.072);
    this.keyLight.color.set(this.resolvedTheme.keyLightHex);
    this.keyLight.intensity = this.resolvedTheme.keyLightIntensity;
    this.hemiLight.color.set(this.resolvedTheme.hemiSkyHex);
    this.hemiLight.groundColor.set(this.resolvedTheme.hemiGroundHex);

    // Rebuild Overhead Softbox PMREM Environment Map
    if (this.envMapTexture) {
      this.envMapTexture.dispose();
    }
    this.envMapTexture = createOverheadSoftboxPMREM(this.renderer, this.resolvedTheme);
    this.scene.environment = this.envMapTexture;

    // Rebuild 3D table geometry
    if (this.tableRig) {
      this.scene.remove(this.tableRig.group);
      this.tableRig.dispose();
    }
    this.tableRig = buildChampionshipTable(
      this.session.table,
      this.resolvedTheme,
      this.maxAnisotropy,
      this.showBalklineZones && this.session.config.mode === 'carom_libre'
    );
    this.scene.add(this.tableRig.group);
    this.refreshCasters();

    // Place 3D Chalk Cube flush on rail deck
    this.cueRig.placeChalkOnTableCorner(
      this.session.table.halfLength,
      this.session.table.halfWidth,
      this.session.table.railWidth,
      this.session.table.cushionHeight + 0.013
    );

    // Update Diamond Grid overlay
    this.aimGuide.rebuildDiamondGrid(
      this.session.table,
      this.showDiamondGrid
    );
  }

  private rebuildBallMeshes(): void {
    // Dispose previous ball nodes
    for (const node of this.ballNodes.values()) {
      this.ballGroup.remove(node.mesh);
      this.ballGroup.remove(node.shadow);
      node.texture.dispose();
      node.material.dispose();
    }
    this.ballNodes.clear();

    if (this.ballSharedGeo) {
      this.ballSharedGeo.dispose();
    }
    const R = this.session.table.ballRadius;
    this.ballSharedGeo = new THREE.SphereGeometry(R, 40, 28);

    for (const ball of this.session.physics.balls) {
      const texture = createBallTexture(ball, this.maxAnisotropy);
      const material = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: texture,
        roughnessMap: this.ballMicroRoughnessTex,
        roughness: 1.0, // Driven by ballMicroRoughnessTex (~0.025..0.065 real phenolic polish!)
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.022,
        ior: 1.56,
        reflectivity: 1.0,
        specularIntensity: 1.0,
        envMapIntensity: 1.48,
      });

      const mesh = new THREE.Mesh(this.ballSharedGeo, material);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = true;
      mesh.userData = { ballId: ball.id };
      this.ballGroup.add(mesh);

      const shadow = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
      shadow.scale.setScalar(R * 2.55);
      this.ballGroup.add(shadow);

      this.ballNodes.set(ball.id, { mesh, shadow, texture, material });
    }
    this.refreshCasters();
  }

  private handlePhysicsEvent(ev: PhysicsEvent): void {
    this.foley.playPhysicsEvent(ev);
    if (ev.type === 'cue_hit' || ev.type === 'pocket_drop' || (ev.type === 'ball_ball' && ev.speed > 0.6)) {
      this.onImpact?.(ev.type);
    }

    // Stamp authentic subtle chalk/burn mark on live Simonis cloth on strong strikes & jumps!
    if (this.tableRig) {
      if (ev.type === 'cue_hit' && ev.speed > 4.2) {
        this.tableRig.clothBundle.stampMark(ev.x, ev.z, 'burn', Math.min(1, ev.speed / 7));
      } else if (ev.type === 'cue_hit' && ev.speed > 2.0) {
        this.tableRig.clothBundle.stampMark(ev.x, ev.z, 'chalk', 0.45);
      } else if (ev.type === 'miscue') {
        this.tableRig.clothBundle.stampMark(ev.x, ev.z, 'chalk', 0.9);
      }
    }

    // Subtle camera trauma on explosive breaks
    if (ev.type === 'ball_ball' && ev.speed > 4.5) {
      this.cameraDirector.addImpactTrauma(Math.min(0.45, (ev.speed - 4.0) * 0.12));
    }
  }

  // ---- PUBLIC CONTROL API FOR REACT SHELL ----

  public enterGameplay(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.foley.unlock();
    }
    this.isTitleScreen = false;
    this.isPaused = false;
    this.cameraDirector.snapToGameplay(
      this.session.table,
      this.session.physics.getCueBall(),
      this.session.aimAngle
    );
    this.renderer.render(this.scene, this.cameraDirector.camera);
  }

  public returnToTitle(): void {
    this.isTitleScreen = true;
    this.isPaused = false;
  }

  public setPaused(paused: boolean): void {
    this.idleValid = false;
    this.isPaused = paused;
    if (paused) {
      this.onBlur();
      this.setPullPowerPreview(0);
      this.foley.updateRollingSpeed(0);
      this.keysHeld.clear();
    }
  }

  public startNewMatch(config: Partial<MatchConfig>): void {
    this.foley.unlock();
    this.session.startNewMatch(config);
    const nextStd = this.session.table.standard;
    this.currentTableStandard = nextStd;
    // Auto-enable Diamond Grid option cleanly only if user turned it on, rebuild table whenever mode switches
    this.rebuildEnvironmentAndTable();
    this.rebuildBallMeshes();
    this.syncBallTransforms();
    if (!this.isTitleScreen) {
      this.cameraDirector.snapToGameplay(
        this.session.table,
        this.session.physics.getCueBall(),
        this.session.aimAngle
      );
    }
    this.renderer.render(this.scene, this.cameraDirector.camera);
  }

  public nextFrame(): void {
    this.session.setupFreshFrame(false);
    this.rebuildBallMeshes();
    this.syncBallTransforms();
  }

  public applyAppearance(next: CustomAppearanceState): void {
    const prevCue = this.appearance.cueSkinId;
    this.appearance = { ...next };
    if (prevCue !== next.cueSkinId) {
      this.cueRig.setSkin(next.cueSkinId);
    }
    this.rebuildEnvironmentAndTable();
  }

  public setCameraMode(mode: CameraModeId): void {
    this.cameraDirector.setMode(mode);
  }

  public setAimAssistLevel(level: AimAssistLevel): void {
    this.aimAssistLevel = level;
  }

  public setDirectStrokeEnabled(enabled: boolean): void {
    this.directStrokeEnabled = enabled;
    if (!enabled) {
      this.directStroke.reset();
      this.onPullPowerPreview?.(0, 0, {
        directMode: 'idle',
        isAimLocked: false,
        isCancelled: false,
      });
    }
  }

  public cancelActiveDirectStroke(): boolean {
    if (!this.directStroke.isActive) return false;
    this.directStroke.cancel();
    this.foley.playStrokeCancel();
    this.onPullPowerPreview?.(0, 0, {
      directMode: 'cancelled',
      isAimLocked: true,
      isCancelled: true,
    });
    return true;
  }

  public setDiamondGridVisible(visible: boolean): void {
    this.showDiamondGrid = visible;
    this.aimGuide.rebuildDiamondGrid(this.session.table, visible);
  }

  public setBalklineVisible(visible: boolean): void {
    this.showBalklineZones = visible;
    if (this.session.config.mode === 'carom_libre') {
      this.rebuildEnvironmentAndTable();
    }
  }

  public setSpinAndElevation(spinX: number, spinY: number, elevationDeg: number): void {
    this.session.spinX = spinX;
    this.session.spinY = spinY;
    this.session.elevationDeg = elevationDeg;
  }

  public adjustAimFine(deltaRad: number): void {
    if (this.session.phase !== 'aiming') return;
    this.session.aimAngle += deltaRad;
  }

  public setPullPowerPreview(powerNorm: number): void {
    this.pullPowerNorm = Math.max(0, Math.min(1, powerNorm));
    const speedKmh = (0.35 + (7.4 - 0.35) * Math.pow(Math.max(0.02, this.pullPowerNorm), 1.38)) * 3.6;
    this.onPullPowerPreview?.(this.pullPowerNorm, this.pullPowerNorm > 0.01 ? speedKmh : 0);
  }

  public firePullShot(powerNorm: number): void {
    this.foley.unlock();
    this.pullPowerNorm = 0;
    this.onPullPowerPreview?.(0, 0);
    if (powerNorm < 0.03 || this.isPaused || this.isTitleScreen || this.hidden || this.lost) return;
    if (this.session.shoot(powerNorm)) {
      this.cueRig.triggerStrikeAnimation(powerNorm);
      // Haptic feedback proportional to power on supported mobile devices
      if (!this.onImpact && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(Math.round(12 + powerNorm * 34));
      }
    }
  }

  public performChalkRitual(): void {
    this.foley.playChalkRitual();
    this.session.chalkCue();
    const cue = this.session.physics.getCueBall();
    if (cue && !cue.pocketed) {
      this.cueRig.triggerChalkEffect(cue.x, cue.y, cue.z);
    }
  }

  /** Reset table rack in Shot Lab or place specific practice drill */
  public setupShotLabDrill(drill: 'draw' | 'follow' | 'carom_3c' | 'masse' | 'jump'): void {
    const table = this.session.table;
    const balls = this.session.physics.balls;
    const cue = this.session.physics.getCueBall();
    if (!cue) return;

    // Hide all non-essential balls off-table (pocketed) except cue + 1-2 practice balls
    balls.forEach((b) => {
      if (b.id !== cue.id) {
        b.pocketed = true;
        b.dropProgress = 1;
      }
    });
    cue.pocketed = false;
    cue.dropProgress = 0;
    cue.y = cue.radius;
    cue.vx = cue.vy = cue.vz = cue.wx = cue.wy = cue.wz = 0;

    const target1 = balls.find((b) => b.id !== cue.id);
    const target2 = balls.find((b) => b.id !== cue.id && b.id !== target1?.id);

    if (drill === 'draw' || drill === 'follow') {
      cue.x = -0.35;
      cue.z = 0;
      if (target1) {
        target1.pocketed = false;
        target1.dropProgress = 0;
        target1.x = 0.35;
        target1.z = 0;
        target1.y = target1.radius;
      }
      this.session.aimAngle = 0;
      this.session.spinX = 0;
      this.session.spinY = drill === 'draw' ? -0.75 : 0.75;
      this.session.elevationDeg = 0;
    } else if (drill === 'carom_3c') {
      cue.x = -table.halfLength * 0.5;
      cue.z = 0.22;
      if (target1) {
        target1.pocketed = false;
        target1.dropProgress = 0;
        target1.x = table.halfLength * 0.5;
        target1.z = 0.0;
        target1.y = target1.radius;
      }
      if (target2) {
        target2.pocketed = false;
        target2.dropProgress = 0;
        target2.x = -table.halfLength * 0.45;
        target2.z = -0.25;
        target2.y = target2.radius;
      }
      this.session.aimAngle = Math.atan2(-0.26, table.halfLength);
      this.session.spinX = 0.55;
      this.session.spinY = 0.25;
      this.session.elevationDeg = 0;
    } else if (drill === 'masse' || drill === 'jump') {
      cue.x = -0.55;
      cue.z = 0;
      if (target1) {
        // Blocker ball directly in front!
        target1.pocketed = false;
        target1.dropProgress = 0;
        target1.x = -0.18;
        target1.z = 0;
        target1.y = target1.radius;
      }
      if (target2) {
        // Target ball behind blocker!
        target2.pocketed = false;
        target2.dropProgress = 0;
        target2.x = 0.42;
        target2.z = drill === 'masse' ? 0.14 : 0;
        target2.y = target2.radius;
      }
      this.session.aimAngle = drill === 'masse' ? -0.22 : 0;
      this.session.spinX = drill === 'masse' ? 0.78 : 0;
      this.session.spinY = -0.15;
      this.session.elevationDeg = drill === 'masse' ? 62 : 45;
    }
    this.syncBallTransforms();
  }

  // ---- MAIN LOOP WITH SOFTWARE-WEBGL `afterDraw()` GUARD ----

  // Only reuse a fully stationary picture. Continue polling input and advancing
  // the simulation/shot clock at every animation frame, even on a cache hit.
  private idleValid = false;
  private idleIndex = 0;
  private readonly idleValues = new Float64Array(512);
  private idleChanged = false;
  private remember(value: number) {
    const index = this.idleIndex++;
    if (this.idleValues[index] !== value) {
      this.idleValues[index] = value;
      this.idleChanged = true;
    }
  }
  private sameIdleFrame(): boolean {
    const s = this.session, rig = this.cueRig;
    if (this.isTitleScreen || s.phase !== 'aiming' || this.directStroke.isActive ||
        this.activePointerId !== null || this.pullPowerNorm || this.isKeyCharging ||
        rig.dustPoints.visible || this.keysHeld.size || !rig.cuePivot.visible) {
      this.idleValid = false;
      return false;
    }
    this.idleChanged = !this.idleValid;
    this.idleIndex = 0;
    const cam = this.cameraDirector.camera;
    this.remember(cam.position.x); this.remember(cam.position.y); this.remember(cam.position.z);
    this.remember(cam.quaternion.x); this.remember(cam.quaternion.y);
    this.remember(cam.quaternion.z); this.remember(cam.quaternion.w);
    for (let i=0; i<16; i++) this.remember(cam.projectionMatrix.elements[i]);
    this.remember(s.aimAngle); this.remember(s.spinX); this.remember(s.spinY);
    this.remember(s.elevationDeg); this.remember(s.chalkLevel);
    this.remember(s.ruleState.activePlayer);
    this.remember(this.showDiamondGrid ? 1 : 0);
    this.remember(rig.cueStickGroup.position.x);
    this.remember(rig.cueStickGroup.position.y);
    this.remember(rig.cueStickGroup.position.z);
    if (this.idlePocket !== s.ruleState.calledPocketId || this.idleAssist !== this.aimAssistLevel) {
      this.idlePocket = s.ruleState.calledPocketId;
      this.idleAssist = this.aimAssistLevel;
      this.idleChanged = true;
    }
    const balls = s.physics.balls;
    this.remember(balls.length);
    for (let i=0; i<balls.length; i++) {
      const b = balls[i];
      this.remember(b.x); this.remember(b.y); this.remember(b.z);
      this.remember(b.quat.x); this.remember(b.quat.y);
      this.remember(b.quat.z); this.remember(b.quat.w);
      this.remember(b.pocketed ? 1 : 0); this.remember(b.dropProgress);
    }
    this.idleValid = true;
    return !this.idleChanged;
  }
  private idlePocket: unknown;
  private idleAssist?: AimAssistLevel;
  private readonly nextTick = () => this.tick();
  private scheduleNextFrame(): void {
    if (this.disposed || this.hidden || this.lost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(this.nextTick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed || this.hidden || this.lost) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.disposed || this.hidden || this.lost) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.isPaused) {
      this.processKeyboardInput(dt);
      if (!this.isTitleScreen) {
        this.session.update(dt);
      }
      this.foley.updateRollingSpeed(
        this.session.phase === 'shooting' ? this.session.physics.getTotalRollingSpeed() : 0
      );
      this.syncBallTransforms();

      const cueBall = this.session.physics.getCueBall();
      const canHumanAim =
        !this.isTitleScreen &&
        this.session.phase === 'aiming' &&
        !this.session.players[this.session.ruleState.activePlayer].isAI &&
        Boolean(cueBall && !cueBall.pocketed);

      // Update Direct Pointer Stroke Controller (Mouse Hold/Pull & Touch Hold/Pull)
      let directPower = 0;
      let directAimLocked = false;
      let directCancelled = false;
      if (this.directStroke.isActive) {
        if (!canHumanAim) {
          this.directStroke.reset();
          this.prevDirectCancelled = false;
          this.onPullPowerPreview?.(0, 0, {
            directMode: 'idle',
            isAimLocked: false,
            isCancelled: false,
          });
        } else {
          const prevMode = this.directStroke.mode;
          const directDt = Math.min(Math.max(rawDt, 0.001), 0.25);
          const ds = this.directStroke.tick(directDt);
          directPower = ds.powerNorm;
          directAimLocked = ds.isAimLocked;
          directCancelled = ds.isCancelled;

          // Promote touch_pending -> direct_charge once hold threshold engages
          if (this.pointerMode === 'touch_pending' && ds.mode === 'hold_ramp') {
            this.pointerMode = 'direct_charge';
            if (!this.onImpact && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(12);
            }
          }

          // Lock aim rock-solid while direct charging!
          if (ds.isAimLocked) {
            this.session.aimAngle = this.directStroke.lockedAimAngle;
          }

          if (ds.crossedNotch !== null) {
            this.foley.playStrokeNotch(ds.crossedNotch);
            if (!this.onImpact && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(7);
            }
          }

          if (ds.isCancelled && !this.prevDirectCancelled) {
            this.foley.playStrokeCancel();
          }
          this.prevDirectCancelled = ds.isCancelled;

          if (ds.mode !== 'pending' || prevMode !== 'pending') {
            this.onPullPowerPreview?.(ds.powerNorm, ds.speedKmh, {
              directMode: ds.mode,
              isAimLocked: ds.isAimLocked,
              isCancelled: ds.isCancelled,
            });
          }
        }
      } else {
        this.prevDirectCancelled = false;
      }

      const canShowCue =
        !this.isTitleScreen &&
        (this.session.phase === 'aiming' || this.session.phase === 'ai_thinking') &&
        Boolean(cueBall && !cueBall.pocketed);

      const effectivePull = this.isKeyCharging
        ? this.keyChargePower
        : this.directStroke.isCharging
          ? directPower
          : this.pullPowerNorm;
      if (cueBall) {
        this.cueRig.update(
          dt,
          canShowCue,
          cueBall.x,
          cueBall.y,
          cueBall.z,
          cueBall.radius,
          this.session.aimAngle,
          this.session.spinX,
          this.session.spinY,
          this.session.elevationDeg,
          effectivePull,
          this.session.chalkLevel
        );
      }

      this.aimGuide.update(
        !this.isTitleScreen && this.session.phase === 'aiming',
        this.aimAssistLevel,
        cueBall,
        this.session.physics.balls,
        this.session.table,
        this.session.aimAngle,
        this.session.spinX,
        this.session.spinY,
        this.session.ruleState.calledPocketId
      );

      this.aimGuide.updatePowerGauge(
        canHumanAim,
        cueBall,
        this.session.aimAngle,
        effectivePull,
        directAimLocked || this.isKeyCharging,
        directCancelled
      );

      this.cameraDirector.update(
        dt,
        this.isTitleScreen,
        this.session.phase === 'shooting',
        this.session.phase === 'replay',
        this.session.table,
        cueBall,
        this.session.physics.balls,
        this.session.aimAngle
      );
    }

    if (!this.sameIdleFrame()) this.renderer.render(this.scene, this.cameraDirector.camera);
    this.scheduleNextFrame();
  }

  private syncBallTransforms(): void {
    const balls = this.session.physics.balls;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      const node = this.ballNodes.get(b.id);
      if (!node) continue;

      const visible = !b.pocketed || b.dropProgress < 0.98;
      node.mesh.visible = visible;
      node.shadow.visible = !b.pocketed;

      if (visible) {
        node.mesh.position.set(b.x, b.y, b.z);
        node.mesh.quaternion.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w);
      }
      if (!b.pocketed) {
        const airHeight = Math.max(0, b.y - b.radius);
        node.shadow.position.set(b.x, 0.0014, b.z);
        // Contact shadow softens & widens slightly when cue ball jumps into the air!
        const s = b.radius * (2.55 + airHeight * 6.5);
        node.shadow.scale.setScalar(s);
      }
    }
  }

  // ---- POINTER & KEYBOARD INPUT HANDLERS ----

  private processKeyboardInput(dt: number): void {
    if (this.isTitleScreen || this.session.phase !== 'aiming') return;
    const fine = this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight');
    const turnSpeed = fine ? 0.12 : 1.15;

    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
      this.session.aimAngle -= turnSpeed * dt;
    }
    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
      this.session.aimAngle += turnSpeed * dt;
    }
    if (this.cameraDirector.mode === 'orbit_3d') {
      if (this.keysHeld.has('KeyQ')) this.cameraDirector.adjustOrbit(-1.2 * dt, 0);
      if (this.keysHeld.has('KeyE')) this.cameraDirector.adjustOrbit(1.2 * dt, 0);
    }
    if (this.isKeyCharging) {
      this.keyChargePower = Math.min(1, this.keyChargePower + dt * 0.85);
      const speedKmh = (0.35 + (7.4 - 0.35) * Math.pow(Math.max(0.02, this.keyChargePower), 1.38)) * 3.6;
      this.onPullPowerPreview?.(this.keyChargePower, speedKmh);
    }
  }

  private updateRaycasterFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndcPointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.ndcPointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(this.ndcPointer, this.cameraDirector.camera);
  }

  /** Project 3D cue aim unit vector into 2D screen-space CSS pixel direction (zero GC) */
  private computeScreenAimDirection(cueBall: BallState, aimAngle: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.projVecA.set(cueBall.x, cueBall.y, cueBall.z).project(this.cameraDirector.camera);
    this.projVecB
      .set(cueBall.x + Math.cos(aimAngle) * 0.35, cueBall.y, cueBall.z + Math.sin(aimAngle) * 0.35)
      .project(this.cameraDirector.camera);

    const sx = (this.projVecB.x - this.projVecA.x) * rect.width * 0.5;
    const sy = -(this.projVecB.y - this.projVecA.y) * rect.height * 0.5;
    const len = Math.hypot(sx, sy);
    if (len < 1e-3) return { x: 0, y: -1 };
    return { x: sx / len, y: sy / len };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.isTitleScreen || this.isPaused) return;
    this.foley.unlock();

    // Right-click while already charging a direct shot -> instant safe cancel!
    if (e.button === 2 && this.directStroke.isActive) {
      e.preventDefault();
      this.cancelActiveDirectStroke();
      return;
    }

    if (this.activePointerId !== null) {
      if (e.pointerType === 'touch') {
        this.directStroke.reset();
        this.setPullPowerPreview(0);
        this.pointerMode = 'orbit';
        this.pointerMovedDist = 10;
      }
      return;
    }
    this.activePointerId = e.pointerId;
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.pointerLastPos = { x: e.clientX, y: e.clientY };
    this.pointerMovedDist = 0;

    // Right click or Alt+drag -> orbit 3D camera
    if (e.button === 2 || e.altKey) {
      this.pointerMode = 'orbit';
      return;
    }

    // Check Ball-in-Hand or Shot Lab ball dragging
    if (this.session.phase === 'ball_in_hand' || this.session.config.mode === 'shot_lab') {
      this.updateRaycasterFromClient(e.clientX, e.clientY);
      const ballMeshes = Array.from(this.ballNodes.values())
        .filter((n) => n.mesh.visible)
        .map((n) => n.mesh);
      const hits = this.raycaster.intersectObjects(ballMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.ballId as string;
        if (
          this.session.config.mode === 'shot_lab' ||
          hitId === this.session.getActiveCueBallId()
        ) {
          this.pointerMode = 'drag_ball';
          this.draggedBallId = hitId;
          return;
        }
      }
      if (this.session.phase === 'ball_in_hand') {
        // Clicking directly on cloth places cue ball there immediately
        if (this.raycaster.ray.intersectPlane(this.clothMathPlane, this.clothHitPoint)) {
          this.session.moveBallTo(
            this.session.getActiveCueBallId(),
            this.clothHitPoint.x,
            this.clothHitPoint.z
          );
          this.pointerMode = 'drag_ball';
          this.draggedBallId = this.session.getActiveCueBallId();
          return;
        }
      }
    }

    const canHumanAim =
      this.session.phase === 'aiming' &&
      !this.session.players[this.session.ruleState.activePlayer].isAI;
    const cueBall = this.session.physics.getCueBall();

    // Direct Pointer Shoot Mode:
    // - Mouse: hover aims, Left Press & Hold (or Pull Back) locks aim & builds power, Release fires!
    // - Touch: drag aims, Hold still (>=220ms) or Pull Back engages direct charge, Release fires!
    if (this.directStrokeEnabled && canHumanAim && cueBall && !cueBall.pocketed && e.button === 0) {
      const pType: 'mouse' | 'touch' | 'pen' =
        e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
      const screenDir = this.computeScreenAimDirection(cueBall, this.session.aimAngle);
      this.directStroke.beginPress(
        pType,
        e.clientX,
        e.clientY,
        this.session.aimAngle,
        screenDir.x,
        screenDir.y
      );
      this.pointerMode = pType === 'touch' ? 'touch_pending' : 'direct_charge';
      return;
    }

    // Classic mode / watching shot fallback: drag to aim or orbit
    this.pointerMode = this.session.phase === 'aiming' ? 'aim' : 'orbit';
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    // 1. Desktop Mouse HOVER-TO-AIM (no button held): cue smoothly follows cursor on the table cloth!
    if (this.activePointerId === null) {
      if (
        this.directStrokeEnabled &&
        e.pointerType === 'mouse' &&
        e.target === this.renderer.domElement &&
        !this.isTitleScreen &&
        !this.isPaused &&
        this.session.phase === 'aiming' &&
        !this.session.players[this.session.ruleState.activePlayer].isAI
      ) {
        const cueBall = this.session.physics.getCueBall();
        if (cueBall && !cueBall.pocketed) {
          this.clothMathPlane.constant = -cueBall.radius;
          this.updateRaycasterFromClient(e.clientX, e.clientY);
          if (this.raycaster.ray.intersectPlane(this.clothMathPlane, this.clothHitPoint)) {
            this.session.aimAngle = computeCursorAimAngle(
              this.session.aimAngle,
              cueBall.x,
              cueBall.z,
              this.clothHitPoint.x,
              this.clothHitPoint.z,
              e.shiftKey
            );
          }
          this.clothMathPlane.constant = 0;
        }
      }
      return;
    }

    if (this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.pointerLastPos.x;
    const dy = e.clientY - this.pointerLastPos.y;
    this.pointerLastPos = { x: e.clientX, y: e.clientY };
    this.pointerMovedDist += Math.hypot(dx, dy);

    if (this.pointerMode === 'drag_ball' && this.draggedBallId) {
      this.updateRaycasterFromClient(e.clientX, e.clientY);
      if (this.raycaster.ray.intersectPlane(this.clothMathPlane, this.clothHitPoint)) {
        this.session.moveBallTo(this.draggedBallId, this.clothHitPoint.x, this.clothHitPoint.z);
      }
      return;
    }

    if (this.pointerMode === 'orbit') {
      this.cameraDirector.adjustOrbit(dx * 0.006, dy * 0.005);
      return;
    }

    // Touch hybrid: if finger slides sideways before hold engages -> smooth drag-to-aim!
    if (this.pointerMode === 'touch_pending') {
      if (this.pointerMovedDist > this.directStroke.config.touchDriftLimitPx) {
        this.directStroke.reset();
        this.pointerMode = 'aim';
        const fineScale = e.shiftKey ? 0.0008 : 0.0052;
        this.session.aimAngle += dx * fineScale * (e.pointerType === 'touch' ? this.sensitivity : 1);
      } else {
        this.directStroke.updatePointer(e.clientX, e.clientY);
      }
      return;
    }

    // Direct press-hold / pull-back charge tracking
    if (this.pointerMode === 'direct_charge') {
      this.directStroke.updatePointer(e.clientX, e.clientY);
      return;
    }

    if (this.pointerMode === 'aim' && this.session.phase === 'aiming') {
      const fineScale = e.shiftKey ? 0.0008 : 0.0052;
      this.session.aimAngle += dx * fineScale * (e.pointerType === 'touch' ? this.sensitivity : 1);
      // Gentle vertical drag adjusts orbit pitch slightly when in orbit_3d mode
      if (this.cameraDirector.mode === 'orbit_3d' && Math.abs(dy) > Math.abs(dx) * 1.6) {
        this.cameraDirector.adjustOrbit(0, dy * 0.003);
      }
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.renderer.domElement.releasePointerCapture?.(e.pointerId);

    const wasDirect =
      this.pointerMode === 'direct_charge' || this.pointerMode === 'touch_pending';

    let allowQuickTapFocus = this.pointerMovedDist < 8 && this.session.phase === 'aiming';

    if (wasDirect && this.directStroke.isActive) {
      const result = this.directStroke.release();
      this.onPullPowerPreview?.(0, 0, {
        directMode: 'idle',
        isAimLocked: false,
        isCancelled: false,
      });

      if (result.shouldFire) {
        allowQuickTapFocus = false;
        this.firePullShot(result.powerNorm);
      } else {
        allowQuickTapFocus = result.wasQuickTap && this.pointerMovedDist < 8 && this.session.phase === 'aiming';
      }
    }

    // Quick Tap (< 8px travel): Tap-to-Focus on any ball OR Click-to-Call Pocket!
    if (allowQuickTapFocus) {
      this.updateRaycasterFromClient(e.clientX, e.clientY);
      const ballMeshes = Array.from(this.ballNodes.values())
        .filter((n) => n.mesh.visible)
        .map((n) => n.mesh);
      const ballHits = this.raycaster.intersectObjects(ballMeshes, false);
      if (ballHits.length > 0) {
        const hitId = ballHits[0].object.userData.ballId as string;
        if (hitId && hitId !== this.session.getActiveCueBallId()) {
          this.session.focusOnBall(hitId);
        }
      } else if (this.tableRig && this.tableRig.pocketClickTargets.length > 0) {
        const pocketHits = this.raycaster.intersectObjects(this.tableRig.pocketClickTargets, false);
        if (pocketHits.length > 0) {
          const pid = pocketHits[0].object.userData.pocketId as number;
          this.session.setCalledPocket(pid);
        }
      }
    }

    this.activePointerId = null;
    this.pointerMode = 'none';
    this.draggedBallId = null;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.isTitleScreen) return;
    if (this.cameraDirector.mode === 'orbit_3d') {
      this.cameraDirector.adjustZoom(e.deltaY * 0.0022);
    }
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysHeld.add(e.code);

    if (this.isTitleScreen || this.isPaused) return;
    if (e.code === 'Space' && !e.repeat && this.session.phase === 'aiming') {
      e.preventDefault();
      this.foley.unlock();
      this.isKeyCharging = true;
      this.keyChargePower = 0.14;
    } else if (e.code === 'Digit1') {
      this.setCameraMode('eye_level');
    } else if (e.code === 'Digit2') {
      this.setCameraMode('orbit_3d');
    } else if (e.code === 'Digit3') {
      this.setCameraMode('overhead');
    } else if (e.code === 'Digit4') {
      this.setCameraMode('broadcast');
    } else if (e.code === 'KeyK') {
      this.performChalkRitual();
    } else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey || this.session.config.mode === 'shot_lab')) {
      this.session.undoLastShot();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
    if (e.code === 'Space' && this.isKeyCharging) {
      this.isKeyCharging = false;
      const pow = this.keyChargePower;
      this.keyChargePower = 0;
      this.firePullShot(pow);
    }
  };

  private readonly onBlur = (): void => {
    this.keysHeld.clear();
    this.isKeyCharging = false;
    this.keyChargePower = 0;
    if (this.directStroke.isActive) {
      this.directStroke.reset();
      this.onPullPowerPreview?.(0, 0, {
        directMode: 'idle',
        isAimLocked: false,
        isCancelled: false,
      });
    }
    this.activePointerId = null;
    this.pointerMode = 'none';
    this.draggedBallId = null;
  };

  public sensitivity = 1;
  public onImpact?: (kind: string) => void;
  private hidden = false;
  private lost = false;
  private stopLoop() {
    if (this.isSoftwareGl) clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);
    this.onBlur();
    this.setPullPowerPreview(0);
    this.foley.updateRollingSpeed(0);
  }
  public setHidden(value: boolean) {
    if (value === this.hidden || this.disposed) return;
    this.idleValid = false;
    this.hidden = value;
    if (value) this.stopLoop();
    else if (!this.lost) {
      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    }
  }
  private readonly onWebGLContextLost = (e: Event): void => {
    e.preventDefault();
    this.idleValid = false;
    this.lost = true;
    this.stopLoop();
    window.dispatchEvent(new Event('studio-lost'));
  };
  private readonly onRestored = () => {
    if (this.disposed || !this.lost) return;
    // Three has reinitialized the GL state. PMREM is a GPU-only render target.
    this.envMapTexture?.dispose();
    this.envMapTexture = createOverheadSoftboxPMREM(this.renderer, this.resolvedTheme);
    this.scene.environment = this.envMapTexture;
    this.lastTimestamp = performance.now();
    this.keyLight.shadow.needsUpdate = true;
    this.lost = false;
    window.dispatchEvent(new Event('studio-restored'));
    if (!this.hidden) this.scheduleNextFrame();
  };

  private attachEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onBlur);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextrestored', this.onRestored);
    dom.addEventListener('webglcontextlost', this.onWebGLContextLost);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        this.idleValid = false;
        this.cameraDirector.resize(w, h);
        const ratio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
        if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
        this.renderer.setSize(w, h);
      }
    });
    this.resizeObserver.observe(this.container);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onBlur);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextrestored', this.onRestored);
    dom.removeEventListener('webglcontextlost', this.onWebGLContextLost);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.resizeObserver?.disconnect();

    this.tableRig?.dispose();
    for (const node of this.ballNodes.values()) {
      node.texture.dispose();
      node.material.dispose();
    }
    this.ballNodes.clear();
    this.ballSharedGeo?.dispose();
    this.ballMicroRoughnessTex.dispose();
    this.contactShadowGeo.dispose();
    this.contactShadowTex.dispose();
    this.contactShadowMat.dispose();
    this.cueRig.dispose();
    this.aimGuide.dispose();
    this.envMapTexture?.dispose();
    this.foley.dispose();

    this.renderer.dispose();
    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }
}
