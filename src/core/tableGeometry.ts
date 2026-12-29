/**
 * Official championship table geometry specifications for:
 *  - Pool (WPA 9-foot, 6 mitered pockets, 57.15mm balls)
 *  - Carom (UMB 10-foot pocketless, 8x4 Diamond Sights, 61.5mm balls)
 *  - Snooker (Championship scaled 6 rounded-jaw pockets, Baulk D-zone, 52.5mm balls)
 *
 * Coordinate system (meters, right-handed Y-up):
 *  - x: long axis [-halfLength, +halfLength]  (Head rail = -halfLength, Foot rail = +halfLength)
 *  - z: short axis [-halfWidth, +halfWidth]
 *  - y: vertical (0 = cloth surface, ball center rests at y = ballRadius)
 */

export type TableStandard = 'pool' | 'carom' | 'snooker';

export type GameModeId =
  | 'pool_8ball'
  | 'pool_9ball'
  | 'pool_10ball'
  | 'carom_3cushion'
  | 'carom_libre'
  | 'snooker_6red'
  | 'snooker_15red'
  | 'shot_lab';

export interface PocketSpec {
  id: number;
  label: string;
  x: number;
  z: number;
  dropRadius: number;
  mouthRadius: number;
  isCorner: boolean;
  /** Jaw bumper posts that cause realistic pocket rattling */
  jaws: Array<{ x: number; z: number; radius: number }>;
}

export interface DiamondSightSpec {
  x: number;
  z: number;
  side: 'top' | 'bottom' | 'head' | 'foot';
  index: number;
  diamondValue: number;
}

export interface TableGeometrySpec {
  standard: TableStandard;
  name: string;
  /** Playfield interior cushion-nose-to-cushion-nose length (X axis, meters) */
  playLength: number;
  /** Playfield interior cushion-nose-to-cushion-nose width (Z axis, meters) */
  playWidth: number;
  halfLength: number;
  halfWidth: number;
  /** Cushion rail frame thickness */
  railWidth: number;
  cushionHeight: number;
  /** Ball diameter & radius in meters */
  ballRadius: number;
  ballMass: number;
  /** Slate height above arena floor */
  tableHeight: number;
  /** Head string X coordinate (baulk line for Snooker, kitchen for Pool) */
  headStringX: number;
  /** Foot spot X coordinate (rack apex) */
  footSpotX: number;
  /** Center spot X coordinate */
  centerSpotX: number;
  /** Snooker D-Zone radius (0 for non-snooker) */
  baulkDRadius: number;
  /** Snooker pyramid spot & black spot */
  pinkSpotX: number;
  blackSpotX: number;
  /** Has pockets */
  hasPockets: boolean;
  /** Pocket jaw style */
  jawStyle: 'mitered' | 'rounded' | 'none';
  pockets: PocketSpec[];
  diamondSights: DiamondSightSpec[];
  /** Physics surface characteristics */
  clothSlideFriction: number;
  clothRollFriction: number;
  clothSpinDecay: number;
  cushionRestitution: number;
  cushionFriction: number;
}

function buildDiamondSights(
  halfLength: number,
  halfWidth: number,
  railWidth: number,
  standard: TableStandard
): DiamondSightSpec[] {
  const sights: DiamondSightSpec[] = [];
  const offset = railWidth * 0.48;
  // Standard 8 segments along length (7 interior diamonds on each long rail, plus corners for Carom)
  const longCount = 8;
  for (let i = 1; i < longCount; i++) {
    // Pool & Snooker skip middle pocket (i === 4)
    if (standard !== 'carom' && i === 4) continue;
    const x = -halfLength + (i / longCount) * (halfLength * 2);
    sights.push({
      x,
      z: -(halfWidth + offset),
      side: 'top',
      index: i,
      diamondValue: i * 10,
    });
    sights.push({
      x,
      z: halfWidth + offset,
      side: 'bottom',
      index: i,
      diamondValue: i * 10,
    });
  }
  // 4 segments along short rails (3 interior diamonds per short rail)
  const shortCount = 4;
  for (let j = 1; j < shortCount; j++) {
    const z = -halfWidth + (j / shortCount) * (halfWidth * 2);
    sights.push({
      x: -(halfLength + offset),
      z,
      side: 'head',
      index: j,
      diamondValue: j * 10,
    });
    sights.push({
      x: halfLength + offset,
      z,
      side: 'foot',
      index: j,
      diamondValue: j * 10,
    });
  }
  return sights;
}

function buildPoolPockets(halfLength: number, halfWidth: number): PocketSpec[] {
  const cornerDrop = 0.064;
  const sideDrop = 0.068;
  const cornerMouth = 0.088;
  const sideMouth = 0.085;
  const jawR = 0.022;
  const cOff = 0.020; // corner pocket center tucked slightly into rail
  const sOff = 0.026; // side pocket center tucked slightly outside rail

  const makeCornerJaws = (sx: number, sz: number) => [
    { x: sx * (halfLength - cornerMouth * 1.05), z: sz * (halfWidth + 0.008), radius: jawR },
    { x: sx * (halfLength + 0.008), z: sz * (halfWidth - cornerMouth * 1.05), radius: jawR },
  ];
  const makeSideJaws = (sz: number) => [
    { x: -sideMouth * 1.04, z: sz * (halfWidth + 0.008), radius: jawR },
    { x: sideMouth * 1.04, z: sz * (halfWidth + 0.008), radius: jawR },
  ];

  return [
    {
      id: 0,
      label: 'Góc Trên Trái',
      x: -(halfLength + cOff),
      z: -(halfWidth + cOff),
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(-1, -1),
    },
    {
      id: 1,
      label: 'Lỗ Giữa Trên',
      x: 0,
      z: -(halfWidth + sOff),
      dropRadius: sideDrop,
      mouthRadius: sideMouth,
      isCorner: false,
      jaws: makeSideJaws(-1),
    },
    {
      id: 2,
      label: 'Góc Trên Phải',
      x: halfLength + cOff,
      z: -(halfWidth + cOff),
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(1, -1),
    },
    {
      id: 3,
      label: 'Góc Dưới Trái',
      x: -(halfLength + cOff),
      z: halfWidth + cOff,
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(-1, 1),
    },
    {
      id: 4,
      label: 'Lỗ Giữa Dưới',
      x: 0,
      z: halfWidth + sOff,
      dropRadius: sideDrop,
      mouthRadius: sideMouth,
      isCorner: false,
      jaws: makeSideJaws(1),
    },
    {
      id: 5,
      label: 'Góc Dưới Phải',
      x: halfLength + cOff,
      z: halfWidth + cOff,
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(1, 1),
    },
  ];
}

function buildSnookerPockets(halfLength: number, halfWidth: number): PocketSpec[] {
  // Snooker has tight rounded jaws that reject off-center hard shots
  const cornerDrop = 0.050;
  const sideDrop = 0.052;
  const cornerMouth = 0.068;
  const sideMouth = 0.066;
  const jawR = 0.032; // Larger rounded knuckles
  const cOff = 0.022;
  const sOff = 0.028;

  const makeCornerJaws = (sx: number, sz: number) => [
    { x: sx * (halfLength - cornerMouth * 1.08), z: sz * (halfWidth + 0.004), radius: jawR },
    { x: sx * (halfLength + 0.004), z: sz * (halfWidth - cornerMouth * 1.08), radius: jawR },
  ];
  const makeSideJaws = (sz: number) => [
    { x: -sideMouth * 1.06, z: sz * (halfWidth + 0.004), radius: jawR },
    { x: sideMouth * 1.06, z: sz * (halfWidth + 0.004), radius: jawR },
  ];

  return [
    {
      id: 0,
      label: 'Lỗ Góc Baulk Trên',
      x: -(halfLength + cOff),
      z: -(halfWidth + cOff),
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(-1, -1),
    },
    {
      id: 1,
      label: 'Lỗ Giữa Trên',
      x: 0,
      z: -(halfWidth + sOff),
      dropRadius: sideDrop,
      mouthRadius: sideMouth,
      isCorner: false,
      jaws: makeSideJaws(-1),
    },
    {
      id: 2,
      label: 'Lỗ Góc Đen Trên',
      x: halfLength + cOff,
      z: -(halfWidth + cOff),
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(1, -1),
    },
    {
      id: 3,
      label: 'Lỗ Góc Baulk Dưới',
      x: -(halfLength + cOff),
      z: halfWidth + cOff,
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(-1, 1),
    },
    {
      id: 4,
      label: 'Lỗ Giữa Dưới',
      x: 0,
      z: halfWidth + sOff,
      dropRadius: sideDrop,
      mouthRadius: sideMouth,
      isCorner: false,
      jaws: makeSideJaws(1),
    },
    {
      id: 5,
      label: 'Lỗ Góc Đen Dưới',
      x: halfLength + cOff,
      z: halfWidth + cOff,
      dropRadius: cornerDrop,
      mouthRadius: cornerMouth,
      isCorner: true,
      jaws: makeCornerJaws(1, 1),
    },
  ];
}

export const TABLE_SPECS: Record<TableStandard, TableGeometrySpec> = {
  pool: (() => {
    // WPA 9-foot regulation: 2.54m x 1.27m (exact 2:1)
    const playLength = 2.54;
    const playWidth = 1.27;
    const halfLength = playLength / 2;
    const halfWidth = playWidth / 2;
    const railWidth = 0.145;
    return {
      standard: 'pool',
      name: 'Bàn Pool 9ft Chuẩn WPA',
      playLength,
      playWidth,
      halfLength,
      halfWidth,
      railWidth,
      cushionHeight: 0.044,
      ballRadius: 0.028575, // 57.15mm diameter
      ballMass: 0.17,
      tableHeight: 0.78,
      headStringX: -halfLength * 0.5,
      footSpotX: halfLength * 0.5,
      centerSpotX: 0,
      baulkDRadius: 0,
      pinkSpotX: 0,
      blackSpotX: 0,
      hasPockets: true,
      jawStyle: 'mitered',
      pockets: buildPoolPockets(halfLength, halfWidth),
      diamondSights: buildDiamondSights(halfLength, halfWidth, railWidth, 'pool'),
      clothSlideFriction: 0.20,
      clothRollFriction: 0.0155,
      clothSpinDecay: 0.88,
      cushionRestitution: 0.80,
      cushionFriction: 0.24,
    };
  })(),

  carom: (() => {
    // UMB Match Carom 10ft: 2.84m x 1.42m (exact 2:1), pocketless, heated fast Simonis 300 cloth
    const playLength = 2.84;
    const playWidth = 1.42;
    const halfLength = playLength / 2;
    const halfWidth = playWidth / 2;
    const railWidth = 0.16;
    return {
      standard: 'carom',
      name: 'Bàn Carom 10ft Chuẩn UMB',
      playLength,
      playWidth,
      halfLength,
      halfWidth,
      railWidth,
      cushionHeight: 0.048,
      ballRadius: 0.03075, // 61.5mm diameter (heavier, larger carom balls)
      ballMass: 0.21,
      tableHeight: 0.78,
      headStringX: -halfLength * 0.5,
      footSpotX: halfLength * 0.5,
      centerSpotX: 0,
      baulkDRadius: 0,
      pinkSpotX: 0,
      blackSpotX: 0,
      hasPockets: false,
      jawStyle: 'none',
      pockets: [],
      diamondSights: buildDiamondSights(halfLength, halfWidth, railWidth, 'carom'),
      clothSlideFriction: 0.175,
      clothRollFriction: 0.0125, // Fast heated carom cloth
      clothSpinDecay: 0.72,
      cushionRestitution: 0.85, // Lively Kleber/Artemis carom rubber
      cushionFriction: 0.30, // Strong English response on 3-cushion rails
    };
  })(),

  snooker: (() => {
    // Championship Snooker table: 3.569m x 1.778m (2:1 proportions, smaller 52.5mm balls)
    const playLength = 3.20; // Slightly scaled from 3.57m for optimal screen readability while keeping exact Snooker ball-to-table ratio
    const playWidth = 1.60;
    const halfLength = playLength / 2;
    const halfWidth = playWidth / 2;
    const railWidth = 0.155;
    return {
      standard: 'snooker',
      name: 'Bàn Snooker Vô Địch Crucible',
      playLength,
      playWidth,
      halfLength,
      halfWidth,
      railWidth,
      cushionHeight: 0.042,
      ballRadius: 0.0252, // Authentic smaller Snooker ball relative to table
      ballMass: 0.142,
      tableHeight: 0.82,
      headStringX: -halfLength + playLength * 0.206, // Baulk line
      footSpotX: halfLength * 0.5, // Pink / pyramid apex
      centerSpotX: 0, // Blue spot
      baulkDRadius: playWidth * 0.165, // Authentic Baulk D semi-circle
      pinkSpotX: halfLength * 0.5,
      blackSpotX: halfLength - playLength * 0.091,
      hasPockets: true,
      jawStyle: 'rounded',
      pockets: buildSnookerPockets(halfLength, halfWidth),
      diamondSights: [], // Snooker tables traditionally have clean rails without diamond sights
      clothSlideFriction: 0.21,
      clothRollFriction: 0.0145,
      clothSpinDecay: 0.85,
      cushionRestitution: 0.78,
      cushionFriction: 0.22,
    };
  })(),
};

export function getTableStandardForMode(mode: GameModeId): TableStandard {
  switch (mode) {
    case 'carom_3cushion':
    case 'carom_libre':
      return 'carom';
    case 'snooker_6red':
    case 'snooker_15red':
      return 'snooker';
    default:
      return 'pool';
  }
}

export function getTableSpecForMode(mode: GameModeId, sandboxStandard?: TableStandard): TableGeometrySpec {
  if (mode === 'shot_lab' && sandboxStandard) {
    return TABLE_SPECS[sandboxStandard];
  }
  return TABLE_SPECS[getTableStandardForMode(mode)];
}

/** Check if a coordinate (x, z) is inside the Snooker Baulk D-Zone */
export function isInsideBaulkD(x: number, z: number, table: TableGeometrySpec): boolean {
  if (table.baulkDRadius <= 0) return true;
  if (x > table.headStringX + 1e-4) return false;
  const dx = x - table.headStringX;
  const distSq = dx * dx + z * z;
  return distSq <= table.baulkDRadius * table.baulkDRadius + 1e-4;
}

/** Check if a coordinate is in the Pool kitchen (behind head string) */
export function isBehindHeadString(x: number, table: TableGeometrySpec): boolean {
  return x <= table.headStringX + 1e-4;
}
