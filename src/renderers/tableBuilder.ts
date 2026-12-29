/**
 * Bespoke Championship 3D Billiards Table Builder
 * Automatically morphs high-craft architectural geometry across all 3 international standards:
 *  - Pool 9ft (K-55 beveled cushions, sculpted hardwood/carbon rail caps, curved beveled cast-metal
 *    corner & side pocket irons, pebbled saddle-leather liners & drop baskets, brass ball-return gully
 *    rails & foot tray, inlaid mother-of-pearl diamonds in brass bezels, turned LatheGeometry pedestals)
 *  - Carom 10ft (seamless continuous 45° mitered K-55 cushions, rounded architectural corner blocks
 *    with brushed metallic corner shields, heated-slate apron emblem, 8x4 diamond sights)
 *  - Snooker 12ft (rounded cloth-wrapped jaw knuckles, curved brass snooker pocket rail hoops,
 *    pebbled leather corner shields, 6 classic turned Crucible fluted legs, Baulk D worsted cloth)
 *
 * Includes multi-bay overhead broadcast light canopy, engraved championship brass apron nameplates,
 * woven luxury arena carpet floor, and baked ambient occlusion table & leg ground shadows.
 * Tracks every BufferGeometry, Material, and Texture for deterministic GPU disposal.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TableGeometrySpec } from '../core/tableGeometry';
import { VenueThemeSpec, hslToCss } from '../themes/venueThemes';
import {
  ArenaFloorTextureBundle,
  ClothTextureBundle,
  LeatherTextureBundle,
  RailTextureBundle,
  createArenaFloorTextures,
  createBrassNameplateTexture,
  createClothTextures,
  createContactShadowTexture,
  createLeatherTextures,
  createRailTextures,
  createTableGroundShadowTexture,
} from './proceduralAssets';

export interface BuiltTableRig {
  group: THREE.Group;
  clothPlane: THREE.Mesh;
  clothBundle: ClothTextureBundle;
  railBundle: RailTextureBundle;
  pocketClickTargets: THREE.Mesh[];
  dispose: () => void;
}

/** Scale ExtrudeGeometry UVs cleanly so wood/carbon/cloth textures map in natural real-world scale */
function scaleGeometryUV(geo: THREE.BufferGeometry, scaleU: number, scaleV: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
  }
  uv.needsUpdate = true;
}

/** Extrude a 2D (u, y) cross-section along Z, centered at z = 0 */
function createCenteredExtrusion(
  shape: THREE.Shape,
  length: number,
  uvScaleU = 1.6,
  uvScaleV = 1.6
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    steps: 1,
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.translate(0, 0, -length * 0.5);
  scaleGeometryUV(geo, uvScaleU, uvScaleV);
  geo.computeVertexNormals();
  return geo;
}

export function buildChampionshipTable(
  table: TableGeometrySpec,
  theme: VenueThemeSpec,
  maxAnisotropy: number,
  showBalklineZones = false
): BuiltTableRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];
  const pocketClickTargets: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    extraTextures.push(t);
    return t;
  };

  const clothBundle = createClothTextures(table, theme, maxAnisotropy, showBalklineZones);
  const railBundle = createRailTextures(theme, maxAnisotropy);
  const leatherBundle: LeatherTextureBundle = createLeatherTextures(maxAnisotropy);
  const floorBundle: ArenaFloorTextureBundle = createArenaFloorTextures(theme, maxAnisotropy);
  const nameplateTex = trackTex(createBrassNameplateTexture(table, theme, maxAnisotropy));
  const tableShadowTex = trackTex(createTableGroundShadowTexture());
  const legShadowTex = trackTex(createContactShadowTexture());

  const halfL = table.halfLength;
  const halfW = table.halfWidth;
  const railW = table.railWidth;
  const cushH = table.cushionHeight;
  const railOverhang = 0.014;
  const railHeight = cushH + 0.013;
  const cushionThick = 0.045;
  const totalOuterL = table.playLength + (railW + railOverhang) * 2;
  const totalOuterW = table.playWidth + (railW + railOverhang) * 2;
  const apronL = table.playLength + railW * 1.82;
  const apronW = table.playWidth + railW * 1.82;

  // ---- HIGH-CRAFT PBR MATERIALS ----
  const feltSheenColor = new THREE.Color(hslToCss(theme.feltHsl, 22, -6));

  const feltMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: clothBundle.colorMap,
      bumpMap: clothBundle.bumpMap,
      bumpScale: 0.0024,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.48,
      sheenRoughness: 0.76,
      sheenColor: feltSheenColor,
    })
  );

  const cushionClothMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hslToCss(theme.feltHsl, -2, 2)),
      bumpMap: clothBundle.bumpMap,
      bumpScale: 0.002,
      roughness: 0.84,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.70,
      sheenColor: feltSheenColor,
    })
  );

  const isCarbon = theme.railStyle === 'matte_carbon';
  const isSilver = theme.railStyle === 'brushed_silver';

  const railWoodMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: railBundle.colorMap,
      bumpMap: railBundle.bumpMap,
      bumpScale: isCarbon ? 0.0022 : 0.0028,
      roughnessMap: railBundle.roughnessMap,
      roughness: isCarbon ? 0.42 : isSilver ? 0.28 : 0.22,
      metalness: isSilver ? 0.78 : isCarbon ? 0.14 : 0.04,
      clearcoat: isCarbon ? 0.55 : isSilver ? 0.45 : 1.0,
      clearcoatRoughness: isCarbon ? 0.18 : 0.08,
      envMapIntensity: 1.25,
    })
  );

  const apronWoodMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hslToCss(theme.railHsl, -3, -4)),
      map: railBundle.colorMap,
      bumpMap: railBundle.bumpMap,
      bumpScale: 0.002,
      roughness: isCarbon ? 0.46 : 0.34,
      metalness: isSilver ? 0.62 : 0.06,
      clearcoat: isCarbon ? 0.25 : 0.55,
      clearcoatRoughness: 0.18,
    })
  );

  const recessedPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hslToCss(theme.railHsl, -9, -8)),
      roughness: 0.58,
      metalness: isSilver ? 0.42 : 0.08,
    })
  );

  const shadowRevealMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0b0c,
      roughness: 0.82,
      metalness: 0.12,
    })
  );

  const metalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(theme.metalAccentHex),
      roughness: Math.max(0.14, theme.metalRoughness - 0.03),
      metalness: 0.94,
      clearcoat: 0.4,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
    })
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1e24,
      roughness: 0.38,
      metalness: 0.78,
    })
  );

  const leatherMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: leatherBundle.colorMap,
      bumpMap: leatherBundle.bumpMap,
      bumpScale: 0.0045,
      roughnessMap: leatherBundle.roughnessMap,
      roughness: 0.62,
      metalness: 0.04,
      clearcoat: 0.18,
      clearcoatRoughness: 0.45,
    })
  );

  const pocketVoidMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x040507,
    })
  );

  const basketNetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: table.standard === 'snooker' ? 0x1e1916 : 0x151210,
      map: leatherBundle.colorMap,
      bumpMap: leatherBundle.bumpMap,
      bumpScale: 0.005,
      roughness: 0.84,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const sightMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(theme.sightColorHex),
      roughness: 0.10,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    })
  );

  const nameplateMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: nameplateTex,
      emissive: new THREE.Color(theme.metalAccentHex),
      emissiveMap: nameplateTex,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.72,
      clearcoat: 0.5,
      clearcoatRoughness: 0.12,
    })
  );

  // =========================================================================
  // 1. SLATE BED & PLAYFIELD CLOTH (exact y = 0 top surface)
  // =========================================================================
  const clothGeo = trackGeo(new THREE.PlaneGeometry(table.playLength + 0.04, table.playWidth + 0.04));
  const clothPlane = new THREE.Mesh(clothGeo, feltMat);
  clothPlane.rotation.x = -Math.PI / 2;
  clothPlane.position.y = 0;
  clothPlane.receiveShadow = true;
  clothPlane.name = 'table_cloth';
  group.add(clothPlane);

  // =========================================================================
  // 2. MULTI-TIERED ARCHITECTURAL CABINET APRON, MOLDINGS & ENGRAVED PLAQUES
  // =========================================================================
  const cabinetHeight = 0.215;

  // Recessed shadow reveal directly beneath rail overhang (creates architectural floating rail line)
  const revealGeo = trackGeo(new THREE.BoxGeometry(apronL - 0.025, 0.026, apronW - 0.025));
  const revealMesh = new THREE.Mesh(revealGeo, shadowRevealMat);
  revealMesh.position.y = -0.022;
  group.add(revealMesh);

  // Primary structural slate-frame hardwood apron
  const mainApronH = 0.175;
  const mainApronGeo = trackGeo(new THREE.BoxGeometry(apronL, mainApronH, apronW));
  const mainApron = new THREE.Mesh(mainApronGeo, apronWoodMat);
  mainApron.position.y = -0.032 - mainApronH * 0.5;
  mainApron.castShadow = true;
  mainApron.receiveShadow = true;
  group.add(mainApron);

  // Stepped lower architectural apron plinth lip
  const lowerSkirtGeo = trackGeo(new THREE.BoxGeometry(apronL - 0.045, 0.024, apronW - 0.045));
  const lowerSkirt = new THREE.Mesh(lowerSkirtGeo, recessedPanelMat);
  lowerSkirt.position.y = -cabinetHeight + 0.008;
  group.add(lowerSkirt);

  // Dual brushed-brass / chrome waist trim bands framing the apron panels
  const upperBandGeo = trackGeo(new THREE.BoxGeometry(apronL + 0.008, 0.011, apronW + 0.008));
  const upperBand = new THREE.Mesh(upperBandGeo, metalMat);
  upperBand.position.y = -0.042;
  group.add(upperBand);

  const lowerBandGeo = trackGeo(new THREE.BoxGeometry(apronL + 0.010, 0.013, apronW + 0.010));
  const lowerBand = new THREE.Mesh(lowerBandGeo, metalMat);
  lowerBand.position.y = -0.196;
  group.add(lowerBand);

  // Routed recessed decorative apron panels on both long sides (left & right of centered brass plaque)
  const sidePanelLen = apronL * 0.30;
  const sidePanelGeo = trackGeo(new THREE.BoxGeometry(sidePanelLen, 0.092, 0.012));
  const sidePanelFrameGeo = trackGeo(new THREE.BoxGeometry(sidePanelLen + 0.014, 0.104, 0.006));
  const panelOffsetX = apronL * 0.27;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const frame = new THREE.Mesh(sidePanelFrameGeo, metalMat);
      frame.position.set(sx * panelOffsetX, -0.119, sz * (apronW * 0.5 + 0.002));
      group.add(frame);

      const panel = new THREE.Mesh(sidePanelGeo, recessedPanelMat);
      panel.position.set(sx * panelOffsetX, -0.119, sz * (apronW * 0.5 + 0.001));
      group.add(panel);
    }
  }

  // Routed decorative panel on short head apron (-X) and foot apron (+X)
  const endPanelLen = apronW * 0.56;
  const endPanelGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.092, endPanelLen));
  const endPanelFrameGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.104, endPanelLen + 0.014));
  for (const sx of [-1, 1]) {
    // Pool foot apron (+X) gets an authentic recessed ball-return tray alcove instead of a solid panel!
    if (table.standard === 'pool' && sx === 1) continue;
    const eFrame = new THREE.Mesh(endPanelFrameGeo, metalMat);
    eFrame.position.set(sx * (apronL * 0.5 + 0.002), -0.119, 0);
    group.add(eFrame);

    const ePanel = new THREE.Mesh(endPanelGeo, recessedPanelMat);
    ePanel.position.set(sx * (apronL * 0.5 + 0.001), -0.119, 0);
    group.add(ePanel);
  }

  // Centered Engraved Championship Brass Nameplate Plaque on BOTH front (+Z) and rear (-Z) aprons
  const plaqueW = 0.34;
  const plaqueH = 0.098;
  const plaqueBezelGeo = trackGeo(new THREE.BoxGeometry(plaqueW + 0.016, plaqueH + 0.014, 0.010));
  const plaqueFaceGeo = trackGeo(new THREE.PlaneGeometry(plaqueW, plaqueH));
  for (const sz of [-1, 1]) {
    const bezel = new THREE.Mesh(plaqueBezelGeo, metalMat);
    bezel.position.set(0, -0.119, sz * (apronW * 0.5 + 0.003));
    group.add(bezel);

    const face = new THREE.Mesh(plaqueFaceGeo, nameplateMat);
    face.position.set(0, -0.119, sz * (apronW * 0.5 + 0.0086));
    if (sz < 0) face.rotation.y = Math.PI;
    group.add(face);
  }

  // Pool Foot-End Integrated Tournament Ball-Return Tray Window (+X apron)
  if (table.standard === 'pool') {
    const trayW = 0.44;
    const trayH = 0.105;
    const trayFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.018, trayH + 0.016, trayW + 0.018)),
      metalMat
    );
    trayFrame.position.set(apronL * 0.5 + 0.002, -0.122, 0);
    group.add(trayFrame);

    const trayRecess = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.022, trayH - 0.012, trayW - 0.012)),
      shadowRevealMat
    );
    trayRecess.position.set(apronL * 0.5 + 0.0025, -0.122, 0);
    group.add(trayRecess);

    // Subtle interior ball-return chrome guide bars visible inside tray window
    const barGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, trayW - 0.03, 8));
    barGeo.rotateX(Math.PI / 2);
    for (const by of [-0.152, -0.138]) {
      const bar = new THREE.Mesh(barGeo, metalMat);
      bar.position.set(apronL * 0.5 + 0.009, by, 0);
      group.add(bar);
    }
  }

  // Heavy structural under-chassis longitudinal & transverse cross-beams
  const beamMat = recessedPanelMat;
  const longBeamGeo = trackGeo(new THREE.BoxGeometry(apronL * 0.74, 0.065, 0.075));
  for (const bz of [-halfW * 0.68, halfW * 0.68]) {
    const beam = new THREE.Mesh(longBeamGeo, beamMat);
    beam.position.set(0, -cabinetHeight - 0.022, bz);
    group.add(beam);
  }
  const crossBeamGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.065, apronW * 0.74));
  for (const bx of [-halfL * 0.68, 0, halfL * 0.68]) {
    const beam = new THREE.Mesh(crossBeamGeo, beamMat);
    beam.position.set(bx, -cabinetHeight - 0.022, 0);
    group.add(beam);
  }

  // =========================================================================
  // 3. SCULPTED TURNED PEDESTAL LEGS (LatheGeometry + Brass Collars & Levelers)
  // =========================================================================
  const legTotalH = table.tableHeight - cabinetHeight;
  const footH = 0.042;
  const shaftH = legTotalH - footH;

  // Turned adjustable brass floor leveler footpad (y = 0 .. footH)
  const footPoints: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.0),
    new THREE.Vector2(0.082, 0.0),
    new THREE.Vector2(0.084, 0.012),
    new THREE.Vector2(0.074, 0.024),
    new THREE.Vector2(0.058, 0.034),
    new THREE.Vector2(0.056, footH),
    new THREE.Vector2(0.002, footH),
  ];
  const footLatheGeo = trackGeo(new THREE.LatheGeometry(footPoints, 28));

  // Sculpted hardwood / carbon turned championship pedestal profile (y = 0 .. shaftH)
  const isSnooker = table.standard === 'snooker';
  const shaftPoints: THREE.Vector2[] = isSnooker
    ? [
        // Classic Victorian / Crucible turned baluster leg
        new THREE.Vector2(0.054, 0.0),
        new THREE.Vector2(0.066, shaftH * 0.06),
        new THREE.Vector2(0.052, shaftH * 0.14),
        new THREE.Vector2(0.058, shaftH * 0.24),
        new THREE.Vector2(0.074, shaftH * 0.44),
        new THREE.Vector2(0.078, shaftH * 0.56),
        new THREE.Vector2(0.066, shaftH * 0.72),
        new THREE.Vector2(0.058, shaftH * 0.80),
        new THREE.Vector2(0.078, shaftH * 0.88),
        new THREE.Vector2(0.092, shaftH * 0.96),
        new THREE.Vector2(0.094, shaftH),
      ]
    : [
        // Modern Championship Diamond / Brunswick tapered architectural pedestal
        new THREE.Vector2(0.056, 0.0),
        new THREE.Vector2(0.072, shaftH * 0.08),
        new THREE.Vector2(0.066, shaftH * 0.16),
        new THREE.Vector2(0.058, shaftH * 0.30),
        new THREE.Vector2(0.066, shaftH * 0.55),
        new THREE.Vector2(0.080, shaftH * 0.80),
        new THREE.Vector2(0.074, shaftH * 0.86),
        new THREE.Vector2(0.096, shaftH * 0.94),
        new THREE.Vector2(0.100, shaftH),
      ];
  const legShaftGeo = trackGeo(new THREE.LatheGeometry(shaftPoints, 28));

  // Brushed brass decorative leg cuff rings (lower ankle + upper neck)
  const lowerCuffGeo = trackGeo(new THREE.TorusGeometry(0.067, 0.0085, 10, 28));
  lowerCuffGeo.rotateX(Math.PI / 2);
  const upperCuffGeo = trackGeo(new THREE.TorusGeometry(0.081, 0.0095, 10, 28));
  upperCuffGeo.rotateX(Math.PI / 2);

  // Soft radial contact shadow disc directly beneath each brass foot
  const legShadowGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.32));
  legShadowGeo.rotateX(-Math.PI / 2);
  const legShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: legShadowTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
  );

  const legXs =
    table.standard === 'snooker'
      ? [-halfL * 0.78, 0, halfL * 0.78]
      : [-halfL * 0.72, halfL * 0.72];
  const legZs = [-halfW * 0.72, halfW * 0.72];

  for (const lx of legXs) {
    for (const lz of legZs) {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, -table.tableHeight, lz);

      const footMesh = new THREE.Mesh(footLatheGeo, metalMat);
      footMesh.castShadow = true;
      footMesh.receiveShadow = true;
      legGroup.add(footMesh);

      const shaftMesh = new THREE.Mesh(legShaftGeo, apronWoodMat);
      shaftMesh.position.y = footH;
      shaftMesh.castShadow = true;
      shaftMesh.receiveShadow = true;
      legGroup.add(shaftMesh);

      const lCuff = new THREE.Mesh(lowerCuffGeo, metalMat);
      lCuff.position.y = footH + shaftH * 0.14;
      legGroup.add(lCuff);

      const uCuff = new THREE.Mesh(upperCuffGeo, metalMat);
      uCuff.position.y = footH + shaftH * 0.85;
      legGroup.add(uCuff);

      const lShadow = new THREE.Mesh(legShadowGeo, legShadowMat);
      lShadow.position.y = 0.003;
      legGroup.add(lShadow);

      group.add(legGroup);
    }
  }

  // =========================================================================
  // 4. EXTRUDED BEVELED K-55 CUSHION NOSES & SCULPTED HARDWOOD RAIL CAPS
  // =========================================================================
  // Authentic K-55 rubber cushion cross-section (u = 0 is EXACT inner playing boundary!)
  const cushionShape = new THREE.Shape();
  cushionShape.moveTo(0.011, 0.0);
  cushionShape.lineTo(cushionThick, 0.0);
  cushionShape.lineTo(cushionThick, cushH);
  cushionShape.lineTo(0.013, cushH);
  cushionShape.lineTo(0.0025, cushH * 0.80);
  cushionShape.lineTo(0.0, cushH * 0.68); // Exact ball-equator impact apex!
  cushionShape.lineTo(0.0025, cushH * 0.54);
  cushionShape.closePath();

  // Sculpted luxury hardwood / carbon rail cap cross-section with beveled outer wrist-rest & under-overhang
  const railOuterU = railW + railOverhang;
  const railCapShape = new THREE.Shape();
  railCapShape.moveTo(cushionThick - 0.002, -0.022);
  railCapShape.lineTo(railW + 0.002, -0.022);
  railCapShape.lineTo(railOuterU, -0.006);
  railCapShape.lineTo(railOuterU, railHeight - 0.012);
  railCapShape.lineTo(railW - 0.014, railHeight); // Sculpted outer wrist chamfer
  railCapShape.lineTo(cushionThick + 0.009, railHeight); // Flat top deck for diamond sights
  railCapShape.lineTo(cushionThick - 0.002, cushH + 0.001); // Inner featherstrip bevel
  railCapShape.closePath();

  // Hairline metallic accent pinstripe along outer rail overhang shoulder
  const outerPinShape = new THREE.Shape();
  outerPinShape.moveTo(railOuterU - 0.001, railHeight * 0.24);
  outerPinShape.lineTo(railOuterU + 0.0022, railHeight * 0.24);
  outerPinShape.lineTo(railOuterU + 0.0022, railHeight * 0.38);
  outerPinShape.lineTo(railOuterU - 0.001, railHeight * 0.38);
  outerPinShape.closePath();

  // Fine featherstrip seam accent separating cloth cushion from wooden rail cap
  const featherShape = new THREE.Shape();
  featherShape.moveTo(cushionThick + 0.005, railHeight - 0.002);
  featherShape.lineTo(cushionThick + 0.010, railHeight - 0.002);
  featherShape.lineTo(cushionThick + 0.010, railHeight + 0.0008);
  featherShape.lineTo(cushionThick + 0.005, railHeight + 0.0008);
  featherShape.closePath();

  const addSegmentedRail = (
    isLong: boolean,
    sideSign: number,
    segments: Array<[number, number]>,
    woodOverlap = 0.012
  ) => {
    for (const [start, end] of segments) {
      const len = Math.abs(end - start);
      const mid = (start + end) * 0.5;
      if (len <= 0.01) continue;

      const rotY = isLong
        ? sideSign < 0
          ? Math.PI / 2
          : -Math.PI / 2
        : sideSign > 0
          ? 0
          : Math.PI;
      const baseX = isLong ? mid : sideSign * halfL;
      const baseZ = isLong ? sideSign * halfW : mid;

      // Cloth-wrapped beveled K-55 rubber cushion
      const cGeo = trackGeo(createCenteredExtrusion(cushionShape, len, 3.2, 3.2));
      const cMesh = new THREE.Mesh(cGeo, cushionClothMat);
      cMesh.position.set(baseX, 0, baseZ);
      cMesh.rotation.y = rotY;
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      group.add(cMesh);

      // Sculpted beveled hardwood / carbon rail cap
      const wLen = len + woodOverlap;
      const wGeo = trackGeo(createCenteredExtrusion(railCapShape, wLen, 1.35, 1.35));
      const wMesh = new THREE.Mesh(wGeo, railWoodMat);
      wMesh.position.set(baseX, 0, baseZ);
      wMesh.rotation.y = rotY;
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      group.add(wMesh);

      // Brushed brass/chrome outer shoulder pinstripe
      const pGeo = trackGeo(createCenteredExtrusion(outerPinShape, wLen, 1, 1));
      const pMesh = new THREE.Mesh(pGeo, metalMat);
      pMesh.position.set(baseX, 0, baseZ);
      pMesh.rotation.y = rotY;
      group.add(pMesh);

      // Hairline recessed featherstrip inlay along top rail inner edge
      const fGeo = trackGeo(createCenteredExtrusion(featherShape, len + 0.002, 1, 1));
      const fMesh = new THREE.Mesh(fGeo, isSilver ? darkMetalMat : metalMat);
      fMesh.position.set(baseX, 0, baseZ);
      fMesh.rotation.y = rotY;
      group.add(fMesh);
    }
  };

  if (table.hasPockets) {
    const cornerGap = table.standard === 'snooker' ? 0.086 : 0.104;
    const sideGap = table.standard === 'snooker' ? 0.070 : 0.086;

    // Long rails (2 segments each: left of side pocket & right of side pocket)
    const longSegs: Array<[number, number]> = [
      [-halfL + cornerGap, -sideGap],
      [sideGap, halfL - cornerGap],
    ];
    addSegmentedRail(true, -1, longSegs, 0.008);
    addSegmentedRail(true, 1, longSegs, 0.008);

    // Short rails (1 segment each between corner pockets)
    const shortSegs: Array<[number, number]> = [[-halfW + cornerGap, halfW - cornerGap]];
    addSegmentedRail(false, -1, shortSegs, 0.008);
    addSegmentedRail(false, 1, shortSegs, 0.008);

    // =======================================================================
    // 5. SCULPTED BEVELED CAST-METAL CORNER & SIDE POCKET IRONS + LEATHER DROPS
    // =======================================================================
    const sampleCorner = table.pockets.find((p) => p.isCorner)!;
    const sampleSide = table.pockets.find((p) => !p.isCorner)!;

    const castDepth = railHeight + 0.0185;
    const castY = -0.020;
    const castI = cushionThick - 0.002;
    const castO = railOuterU + 0.001;
    const cornerRadiusOut = 0.036;

    // Build ONE shared beveled curved Corner Casting geometry (canonical Top-Right: +X, -Z)
    const buildCornerCastingGeo = (): THREE.ExtrudeGeometry => {
      const gSpan = cornerGap + 0.012;
      const pc = Math.abs(sampleCorner.x) - halfL; // pocket center offset outside inner corner
      const pr = sampleCorner.dropRadius + 0.011;
      const dy = castI - pc;
      const xInt = pc - Math.sqrt(Math.max(0.0001, pr * pr - dy * dy));
      const startAng = Math.atan2(castI - pc, xInt - pc);
      const endAng = Math.atan2(xInt - pc, castI - pc);

      const s = new THREE.Shape();
      s.moveTo(-gSpan, castI);
      s.lineTo(xInt, castI);
      // Sweep CW around outer side of the circular pocket mouth
      s.absarc(pc, pc, pr, startAng, endAng, true);
      s.lineTo(castI, -gSpan);
      s.lineTo(castO, -gSpan);
      s.lineTo(castO, castO - cornerRadiusOut);
      // Smooth rounded outer corner bend
      s.absarc(castO - cornerRadiusOut, castO - cornerRadiusOut, cornerRadiusOut, 0, Math.PI / 2, false);
      s.lineTo(-gSpan, castO);
      s.closePath();

      const geo = new THREE.ExtrudeGeometry(s, {
        depth: castDepth,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: 0.0026,
        bevelSize: 0.0026,
        bevelSegments: 3,
        curveSegments: 20,
      });
      geo.rotateX(-Math.PI / 2); // Shape (+x, +y) -> World (+x, 0, -y), Extrude +Z -> World +Y!
      geo.computeVertexNormals();
      return geo;
    };

    // Build ONE shared beveled curved Side Pocket Bridge Casting (canonical Top: z = -halfW)
    const buildSideCastingGeo = (): THREE.ExtrudeGeometry => {
      const sSpan = sideGap + 0.016;
      const pcY = Math.abs(sampleSide.z) - halfW;
      const pr = sampleSide.dropRadius + 0.011;
      const dy = castI - pcY;
      const xInt = Math.sqrt(Math.max(0.0001, pr * pr - dy * dy));
      const startAng = Math.atan2(dy, -xInt);
      const endAng = Math.atan2(dy, xInt);

      const s = new THREE.Shape();
      s.moveTo(-sSpan, castI);
      s.lineTo(-xInt, castI);
      s.absarc(0, pcY, pr, startAng, endAng, true);
      s.lineTo(sSpan, castI);
      s.lineTo(sSpan, castO);
      s.lineTo(-sSpan, castO);
      s.closePath();

      const geo = new THREE.ExtrudeGeometry(s, {
        depth: castDepth,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: 0.0026,
        bevelSize: 0.0026,
        bevelSegments: 3,
        curveSegments: 20,
      });
      geo.rotateX(-Math.PI / 2);
      geo.computeVertexNormals();
      return geo;
    };

    const cornerCastGeo = trackGeo(buildCornerCastingGeo());
    const sideCastGeo = trackGeo(buildSideCastingGeo());
    const rivetGeo = trackGeo(new THREE.SphereGeometry(0.0042, 10, 8));
    rivetGeo.scale(1, 0.38, 1);

    // Shared drop-basket lower brass collar ring & seamless dark pocket drop well geometries
    const cornerHoleGeo = trackGeo(new THREE.CircleGeometry(sampleCorner.dropRadius + 0.0125, 28));
    const sideHoleGeo = trackGeo(new THREE.CircleGeometry(sampleSide.dropRadius + 0.0125, 28));
    const snookerKnuckleGeo =
      table.jawStyle === 'rounded'
        ? trackGeo(new THREE.CylinderGeometry(0.023, 0.021, cushH, 16))
        : null;
    const snookerKnuckleCapGeo =
      table.jawStyle === 'rounded'
        ? trackGeo(new THREE.SphereGeometry(0.0225, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5))
        : null;
    if (snookerKnuckleCapGeo) snookerKnuckleCapGeo.scale(1, 0.25, 1);

    for (const pocket of table.pockets) {
      // 1. Deep void drop circle flush at y = 0.0018
      const holeMesh = new THREE.Mesh(pocket.isCorner ? cornerHoleGeo : sideHoleGeo, pocketVoidMat);
      holeMesh.rotation.x = -Math.PI / 2;
      holeMesh.position.set(pocket.x, 0.0018, pocket.z);
      group.add(holeMesh);

      // 2. Sculpted pebbled-leather pocket drop basket hanging beneath slate (with brushed brass rim collar)
      const basketDepth = table.standard === 'snooker' ? 0.23 : 0.20;
      const basketGeo = trackGeo(
        new THREE.CylinderGeometry(
          pocket.dropRadius * 1.06,
          pocket.dropRadius * 0.68,
          basketDepth,
          20,
          1,
          true
        )
      );
      const basketMesh = new THREE.Mesh(basketGeo, basketNetMat);
      basketMesh.position.set(pocket.x, -basketDepth * 0.5 - 0.002, pocket.z);
      group.add(basketMesh);

      // Closed dark bottom cap inside basket so low angles never see hollow sky through pocket
      const basketBottomGeo = trackGeo(new THREE.CircleGeometry(pocket.dropRadius * 0.68, 16));
      const basketBottom = new THREE.Mesh(basketBottomGeo, shadowRevealMat);
      basketBottom.rotation.x = Math.PI / 2;
      basketBottom.position.set(pocket.x, -basketDepth - 0.002, pocket.z);
      group.add(basketBottom);

      // Brushed brass decorative fringe ring near bottom of drop basket
      const basketRingGeo = trackGeo(new THREE.TorusGeometry(pocket.dropRadius * 0.82, 0.0045, 8, 22));
      basketRingGeo.rotateX(Math.PI / 2);
      const basketRing = new THREE.Mesh(basketRingGeo, metalMat);
      basketRing.position.set(pocket.x, -basketDepth * 0.72, pocket.z);
      group.add(basketRing);

      // 3. Pebbled saddle-leather curved pocket mouth shield liner hugging outer wall of pocket opening
      const linerArc = pocket.isCorner ? Math.PI * 1.25 : Math.PI * 1.06;
      const linerGeo = trackGeo(
        new THREE.CylinderGeometry(
          pocket.dropRadius + 0.010,
          pocket.dropRadius + 0.010,
          railHeight + 0.002,
          22,
          1,
          true,
          0,
          linerArc
        )
      );
      const linerMesh = new THREE.Mesh(linerGeo, leatherMat);
      const outAngle = Math.atan2(pocket.x, pocket.z);
      linerMesh.rotation.y = outAngle - linerArc * 0.5;
      linerMesh.position.set(pocket.x, railHeight * 0.5 - 0.001, pocket.z);
      group.add(linerMesh);

      // Stitched padded saddle-leather top rim collar around the pocket mouth
      const lipArc = pocket.isCorner ? Math.PI * 1.20 : Math.PI * 1.02;
      const lipGeo = trackGeo(
        new THREE.TorusGeometry(pocket.dropRadius + 0.010, 0.0085, 10, 22, lipArc)
      );
      const lipMesh = new THREE.Mesh(lipGeo, leatherMat);
      lipMesh.rotation.x = Math.PI / 2;
      const sx = Math.sign(pocket.x);
      const sz = Math.sign(pocket.z);
      if (pocket.isCorner) {
        lipMesh.rotation.z = Math.atan2(sz, sx) - lipArc * 0.5;
      } else {
        lipMesh.rotation.z = sz > 0 ? -0.01 * Math.PI : Math.PI - 0.01 * Math.PI;
      }
      lipMesh.position.set(pocket.x, railHeight + 0.0015, pocket.z);
      group.add(lipMesh);

      // 4. Sculpted beveled Cast-Metal Corner / Side Pocket Iron + Mounting Rivets
      if (pocket.isCorner) {
        const castMesh = new THREE.Mesh(cornerCastGeo, metalMat);
        castMesh.position.set(sx * halfL, castY, sz * halfW);
        // Exact non-mirroring 90-degree rotations around Y for all 4 corners!
        if (sx > 0 && sz < 0) castMesh.rotation.y = 0;
        else if (sx < 0 && sz < 0) castMesh.rotation.y = Math.PI / 2;
        else if (sx < 0 && sz > 0) castMesh.rotation.y = Math.PI;
        else castMesh.rotation.y = -Math.PI / 2;
        castMesh.castShadow = true;
        castMesh.receiveShadow = true;
        group.add(castMesh);

        // Two polished mounting rivets seated cleanly on the casting wings
        const rivetY = railHeight + 0.004;
        const rLong = new THREE.Mesh(rivetGeo, sightMat);
        rLong.position.set(
          sx * (halfL - cornerGap + 0.018),
          rivetY,
          sz * (halfW + railW * 0.64)
        );
        group.add(rLong);

        const rShort = new THREE.Mesh(rivetGeo, sightMat);
        rShort.position.set(
          sx * (halfL + railW * 0.64),
          rivetY,
          sz * (halfW - cornerGap + 0.018)
        );
        group.add(rShort);

        // Classic Snooker gleaming curved brass corner pocket hoop (Crucible signature detail!)
        if (table.standard === 'snooker') {
          const hoopGeo = trackGeo(
            new THREE.TorusGeometry(pocket.dropRadius + 0.022, 0.0045, 8, 22, Math.PI * 1.05)
          );
          const hoopMesh = new THREE.Mesh(hoopGeo, metalMat);
          hoopMesh.rotation.x = Math.PI / 2;
          hoopMesh.rotation.z = Math.atan2(sz, sx) - Math.PI * 0.525;
          hoopMesh.position.set(pocket.x, railHeight + 0.011, pocket.z);
          group.add(hoopMesh);
        }
      } else {
        const sideMesh = new THREE.Mesh(sideCastGeo, metalMat);
        sideMesh.position.set(0, castY, sz * halfW);
        sideMesh.rotation.y = sz < 0 ? 0 : Math.PI;
        sideMesh.castShadow = true;
        sideMesh.receiveShadow = true;
        group.add(sideMesh);

        // Pair of flush brass mounting rivets on side pocket bridge wings
        const rivetY = railHeight + 0.004;
        for (const rx of [-sideGap + 0.012, sideGap - 0.012]) {
          const rSide = new THREE.Mesh(rivetGeo, sightMat);
          rSide.position.set(rx, rivetY, sz * (halfW + railW * 0.68));
          group.add(rSide);
        }

        // Classic Snooker side pocket brass rail loop
        if (table.standard === 'snooker') {
          const hoopGeo = trackGeo(
            new THREE.TorusGeometry(pocket.dropRadius + 0.021, 0.0042, 8, 20, Math.PI * 0.96)
          );
          const hoopMesh = new THREE.Mesh(hoopGeo, metalMat);
          hoopMesh.rotation.x = Math.PI / 2;
          hoopMesh.rotation.z = sz > 0 ? 0.02 * Math.PI : Math.PI + 0.02 * Math.PI;
          hoopMesh.position.set(pocket.x, railHeight + 0.011, pocket.z);
          group.add(hoopMesh);
        }
      }

      // 5. Snooker visible rounded cloth-wrapped jaw knuckles
      if (table.jawStyle === 'rounded' && snookerKnuckleGeo && snookerKnuckleCapGeo) {
        for (const jaw of pocket.jaws) {
          const kn = new THREE.Mesh(snookerKnuckleGeo, cushionClothMat);
          kn.position.set(jaw.x, cushH * 0.5, jaw.z);
          kn.castShadow = true;
          kn.receiveShadow = true;
          group.add(kn);

          const cap = new THREE.Mesh(snookerKnuckleCapGeo, cushionClothMat);
          cap.position.set(jaw.x, cushH - 0.001, jaw.z);
          group.add(cap);
        }
      }

      // 6. Invisible interactive target disc for Call Pocket clicking
      const clickGeo = trackGeo(
        new THREE.CylinderGeometry(pocket.mouthRadius * 1.15, pocket.mouthRadius * 1.15, 0.04, 16)
      );
      const clickMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
      const clickMesh = new THREE.Mesh(clickGeo, clickMat);
      clickMesh.position.set(pocket.x, 0.03, pocket.z);
      clickMesh.userData = { pocketId: pocket.id, pocketLabel: pocket.label };
      group.add(clickMesh);
      pocketClickTargets.push(clickMesh);
    }

    // Pool Under-Cabinet Brushed-Brass Ball-Return Gully Rails (visible subtly from low cinematic angles)
    if (table.standard === 'pool') {
      const gullyGeo = trackGeo(new THREE.CylinderGeometry(0.010, 0.010, apronL * 0.86, 10));
      gullyGeo.rotateZ(Math.PI / 2);
      for (const gz of [-halfW * 0.84, halfW * 0.84]) {
        const gully = new THREE.Mesh(gullyGeo, metalMat);
        gully.position.set(0.04, -cabinetHeight - 0.038, gz);
        // Subtle downhill pitch toward foot-end ball return box (+X)
        gully.rotation.z = -0.025;
        group.add(gully);
      }
    }
  } else {
    // =======================================================================
    // CAROM 10FT POCKETLESS: SEAMLESS MITERED RAILS & SCULPTED ROUNDED CORNERS
    // =======================================================================
    addSegmentedRail(true, -1, [[-halfL, halfL]], 0.004);
    addSegmentedRail(true, 1, [[-halfL, halfL]], 0.004);
    addSegmentedRail(false, -1, [[-halfW, halfW]], 0.004);
    addSegmentedRail(false, 1, [[-halfW, halfW]], 0.004);

    // Seamless green cloth-wrapped mitered cushion corner blocks filling [0..cushionThick]
    const cushionCornerGeo = trackGeo(new THREE.BoxGeometry(cushionThick, cushH, cushionThick));

    // Sculpted rounded outer corner hardwood blocks starting cleanly OUTSIDE the cushion seam!
    const rOut = 0.038;
    const cornerO = railOuterU;
    const cornerI = cushionThick - 0.002;
    const cornerBlockShape = new THREE.Shape();
    cornerBlockShape.moveTo(0, cornerI);
    cornerBlockShape.lineTo(cornerI, cornerI);
    cornerBlockShape.lineTo(cornerI, 0);
    cornerBlockShape.lineTo(cornerO, 0);
    cornerBlockShape.lineTo(cornerO, cornerO - rOut);
    cornerBlockShape.absarc(cornerO - rOut, cornerO - rOut, rOut, 0, Math.PI / 2, false);
    cornerBlockShape.lineTo(0, cornerO);
    cornerBlockShape.closePath();

    const caromCornerGeo = trackGeo(
      new THREE.ExtrudeGeometry(cornerBlockShape, {
        depth: railHeight + 0.018,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.0022,
        bevelSegments: 3,
        curveSegments: 16,
      })
    );
    caromCornerGeo.rotateX(-Math.PI / 2);
    scaleGeometryUV(caromCornerGeo, 1.4, 1.4);
    caromCornerGeo.computeVertexNormals();

    // Brushed metallic L-shaped corner shield inlay wrapping the outer curve of each Carom corner
    const shieldW = 0.036;
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(cornerO - shieldW, cornerO - shieldW);
    shieldShape.lineTo(cornerO + 0.002, cornerO - shieldW);
    shieldShape.lineTo(cornerO + 0.002, cornerO - rOut);
    shieldShape.absarc(cornerO - rOut, cornerO - rOut, rOut + 0.002, 0, Math.PI / 2, false);
    shieldShape.lineTo(cornerO - shieldW, cornerO + 0.002);
    shieldShape.closePath();

    const caromShieldGeo = trackGeo(
      new THREE.ExtrudeGeometry(shieldShape, {
        depth: railHeight + 0.0195,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: 0.0022,
        bevelSize: 0.002,
        bevelSegments: 2,
        curveSegments: 16,
      })
    );
    caromShieldGeo.rotateX(-Math.PI / 2);
    caromShieldGeo.computeVertexNormals();

    const caromCorners: Array<{ sx: number; sz: number; rotY: number }> = [
      { sx: 1, sz: -1, rotY: 0 },
      { sx: -1, sz: -1, rotY: Math.PI / 2 },
      { sx: -1, sz: 1, rotY: Math.PI },
      { sx: 1, sz: 1, rotY: -Math.PI / 2 },
    ];
    for (const c of caromCorners) {
      const cushCorner = new THREE.Mesh(cushionCornerGeo, cushionClothMat);
      cushCorner.position.set(
        c.sx * (halfL + cushionThick * 0.5),
        cushH * 0.5,
        c.sz * (halfW + cushionThick * 0.5)
      );
      cushCorner.castShadow = true;
      cushCorner.receiveShadow = true;
      group.add(cushCorner);

      const cMesh = new THREE.Mesh(caromCornerGeo, railWoodMat);
      cMesh.position.set(c.sx * halfL, -0.020, c.sz * halfW);
      cMesh.rotation.y = c.rotY;
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      group.add(cMesh);

      const sMesh = new THREE.Mesh(caromShieldGeo, metalMat);
      sMesh.position.set(c.sx * halfL, -0.020, c.sz * halfW);
      sMesh.rotation.y = c.rotY;
      group.add(sMesh);
    }
  }

  // =========================================================================
  // 6. INLAID MOTHER-OF-PEARL DIAMOND SIGHTS IN FLUSH BRASS BEZELS
  // =========================================================================
  if (table.diamondSights.length > 0) {
    const bezelGeo = trackGeo(new THREE.OctahedronGeometry(0.0118, 0));
    bezelGeo.scale(1.42, 0.16, 0.92);

    const sightGeo = trackGeo(new THREE.OctahedronGeometry(0.0092, 0));
    sightGeo.scale(1.42, 0.22, 0.92);

    for (const s of table.diamondSights) {
      const rotY = s.side === 'head' || s.side === 'foot' ? Math.PI / 2 : 0;

      const bezel = new THREE.Mesh(bezelGeo, metalMat);
      bezel.position.set(s.x, railHeight + 0.0002, s.z);
      bezel.rotation.y = rotY;
      group.add(bezel);

      const pearl = new THREE.Mesh(sightGeo, sightMat);
      pearl.position.set(s.x, railHeight + 0.0011, s.z);
      pearl.rotation.y = rotY;
      group.add(pearl);
    }
  }

  // =========================================================================
  // 7. MULTI-BAY OVERHEAD BROADCAST LIGHT CANOPY (suspended safely at y = 4.2m)
  // =========================================================================
  const canopyGroup = new THREE.Group();
  const canopyY = 4.2;
  const canopyL = table.playLength * 0.86;
  const canopyW = table.playWidth * 0.54;

  const canopyFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13161c,
      roughness: 0.36,
      metalness: 0.72,
    })
  );
  const diffuserMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(theme.keyLightHex),
    })
  );

  // Anodized matte main housing
  const canopyFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(canopyL, 0.09, canopyW)),
    canopyFrameMat
  );
  canopyFrame.position.y = canopyY;
  canopyGroup.add(canopyFrame);

  // Brushed brass perimeter trim rail around the overhead canopy
  const canopyTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(canopyL + 0.016, 0.016, canopyW + 0.016)),
    metalMat
  );
  canopyTrim.position.y = canopyY - 0.036;
  canopyGroup.add(canopyTrim);

  // 3 recessed studio broadcast LED diffuser bays separated by louver baffles
  const bayL = (canopyL - 0.24) / 3;
  const bayGeo = trackGeo(new THREE.PlaneGeometry(bayL, canopyW * 0.80));
  for (let i = -1; i <= 1; i++) {
    const bay = new THREE.Mesh(bayGeo, diffuserMat);
    bay.rotation.x = Math.PI / 2;
    bay.position.set(i * (bayL + 0.06), canopyY - 0.047, 0);
    canopyGroup.add(bay);
  }

  // 4 slim braided steel suspension cables
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 1.8, 8));
  for (const rx of [-canopyL * 0.38, canopyL * 0.38]) {
    for (const rz of [-canopyW * 0.32, canopyW * 0.32]) {
      const rod = new THREE.Mesh(rodGeo, metalMat);
      rod.position.set(rx, canopyY + 0.94, rz);
      canopyGroup.add(rod);
    }
  }
  group.add(canopyGroup);

  // =========================================================================
  // 8. LUXURY WOVEN ARENA CARPET FLOOR, BAKED TABLE SHADOW & DOUBLE BRASS RING
  // =========================================================================
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorBundle.colorMap,
      bumpMap: floorBundle.bumpMap,
      bumpScale: 0.003,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const floorGeo = trackGeo(new THREE.CircleGeometry(15, 64));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -table.tableHeight;
  floor.receiveShadow = true;
  group.add(floor);

  // Baked soft grounded ambient-occlusion shadow pool directly under the heavy slate table
  const groundShadowGeo = trackGeo(
    new THREE.PlaneGeometry(totalOuterL * 1.24, totalOuterW * 1.32)
  );
  const groundShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tableShadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  const groundShadow = new THREE.Mesh(groundShadowGeo, groundShadowMat);
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.y = -table.tableHeight + 0.002;
  group.add(groundShadow);

  // Refined Double-Ring Inlaid Metallic Tournament Arena Perimeter Surround
  const ringScale = Math.max(totalOuterL, 3.0) * 0.88;
  const arenaRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.metalAccentHex),
      roughness: 0.32,
      metalness: 0.76,
      transparent: true,
      opacity: 0.38,
    })
  );
  const innerRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(ringScale, ringScale + 0.024, 96)),
    arenaRingMat
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = -table.tableHeight + 0.004;
  group.add(innerRing);

  const outerRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(ringScale + 0.085, ringScale + 0.097, 96)),
    arenaRingMat
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = -table.tableHeight + 0.004;
  group.add(outerRing);

  // Batch only immobile opaque parts with identical material and shadow flags.
  // Leave raycast targets, cloth, hidden parts and transparent sorting untouched.
  const batches = new Map<string, THREE.Mesh[]>();
  group.updateMatrixWorld(true);
  group.traverseVisible(obj => {
    if (!(obj instanceof THREE.Mesh) || obj === clothPlane || pocketClickTargets.includes(obj)
      || Array.isArray(obj.material) || obj.material.transparent || !obj.material.visible
      || obj.children.length || obj.matrixWorld.determinant() <= 0) return;
    const key = [obj.material.uuid, obj.castShadow, obj.receiveShadow, obj.renderOrder,
      !!obj.geometry.index, Object.keys(obj.geometry.attributes).sort().join(',')].join(':');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(obj);
  });
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    const merged = mergeGeometries(parts, false);
    parts.forEach(part => part.dispose());
    if (!merged) continue;
    const first = meshes[0];
    const combined = new THREE.Mesh(trackGeo(merged), first.material);
    combined.castShadow = first.castShadow;
    combined.receiveShadow = first.receiveShadow;
    combined.renderOrder = first.renderOrder;
    meshes.forEach(mesh => mesh.removeFromParent());
    group.add(combined);
  }
  group.updateMatrixWorld(true);
  group.traverse(obj => { obj.matrixAutoUpdate = false; obj.matrixWorldAutoUpdate = false; });
  // Depth-test the carpet after the opaque table instead of shading covered pixels.
  floor.renderOrder = 2;

  return {
    group,
    clothPlane,
    clothBundle,
    railBundle,
    pocketClickTargets,
    dispose: () => {
      clothBundle.dispose();
      railBundle.dispose();
      leatherBundle.dispose();
      floorBundle.dispose();
      extraTextures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
