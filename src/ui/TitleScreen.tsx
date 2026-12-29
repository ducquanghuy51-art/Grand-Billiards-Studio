import React from 'react';
import { Play, Sliders, Trophy } from 'lucide-react';
import { CareerStats } from '../core/shotHistory';
import { GameModeId } from '../core/tableGeometry';
import { PWAInstallButton } from './PWAInstallButton';

interface ModeQuickOption {
  id: GameModeId;
  title: string;
  spec: string;
  shortTag: string;
}

export const MODE_OPTIONS: ModeQuickOption[] = [
  { id: 'pool_8ball', title: 'Pool 8-Ball', spec: 'WPA · 6 Lỗ', shortTag: '6 Lỗ · Trơn & Sọc' },
  { id: 'pool_9ball', title: 'Pool 9-Ball', spec: 'Matchroom · Push-Out', shortTag: '9 Bi · Kim Cương' },
  { id: 'pool_10ball', title: 'Pool 10-Ball', spec: 'Pro · Call Shot', shortTag: '10 Bi · Chỉ Lỗ' },
  { id: 'carom_3cushion', title: 'Carom 3 Băng', spec: 'UMB · Không Lỗ', shortTag: '3 Bi · Đủ 3 Băng' },
  { id: 'carom_libre', title: 'Carom Libre', spec: 'Bida Phăng · High Run', shortTag: '3 Bi · Tự Do' },
  { id: 'snooker_6red', title: 'Snooker 6 Đỏ', spec: 'Nhanh · Lỗ Bo Tròn', shortTag: '6 Đỏ · 6 Màu' },
  { id: 'snooker_15red', title: 'Snooker 15 Đỏ', spec: 'Crucible · 147 Break', shortTag: '15 Đỏ · Chuẩn 12ft' },
  { id: 'shot_lab', title: 'Phòng Tập Lab', spec: 'Sandbox · Retry Shot', shortTag: 'Tự Do · Kỹ Thuật' },
];

/**
 * Handcrafted miniature overhead billiard-table & ball-formation SVG diagrams.
 * Gives instant visual clarity for every discipline without heavy text clutter.
 */
const ModeIllustration: React.FC<{ mode: GameModeId; active: boolean }> = ({ mode, active }) => {
  const isCarom = mode === 'carom_3cushion' || mode === 'carom_libre';
  const isSnooker = mode === 'snooker_6red' || mode === 'snooker_15red';
  const isBluePool = mode === 'pool_9ball' || mode === 'pool_10ball';
  const isLab = mode === 'shot_lab';

  const feltColor = isCarom
    ? '#1a498f'
    : isBluePool
      ? '#1b5f8c'
      : isSnooker
        ? '#145a39'
        : isLab
          ? '#162738'
          : '#166544';

  const railColor = isCarom ? '#1b212d' : isLab ? '#233144' : '#3a2216';
  const borderStroke = active ? '#f0c35e' : 'rgba(255,255,255,0.16)';

  return (
    <svg
      viewBox="0 0 112 52"
      className="w-full h-11 sm:h-12 block"
      aria-hidden="true"
    >
      {/* Outer Wooden / Metallic Table Frame */}
      <rect
        x="2"
        y="3"
        width="108"
        height="46"
        rx="6"
        fill={railColor}
        stroke={borderStroke}
        strokeWidth="1.2"
      />
      {/* Inner Cloth Bed */}
      <rect x="7" y="8" width="98" height="36" rx="2.5" fill={feltColor} />

      {/* Subtle Overhead Softbox Reflection */}
      <ellipse cx="56" cy="26" rx="34" ry="12" fill="rgba(255,255,255,0.06)" />

      {/* Pockets (for Pool & Snooker only — Carom has ZERO pockets!) */}
      {!isCarom && !isLab && (
        <g fill="#070a0f">
          <circle cx="8" cy="9" r={isSnooker ? 2.5 : 3.4} />
          <circle cx="56" cy="8" r={isSnooker ? 2.2 : 3.0} />
          <circle cx="104" cy="9" r={isSnooker ? 2.5 : 3.4} />
          <circle cx="8" cy="43" r={isSnooker ? 2.5 : 3.4} />
          <circle cx="56" cy="44" r={isSnooker ? 2.2 : 3.0} />
          <circle cx="104" cy="43" r={isSnooker ? 2.5 : 3.4} />
        </g>
      )}

      {/* Baulk / Headstring Line */}
      <line
        x1="31"
        y1="8.5"
        x2="31"
        y2="43.5"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="0.7"
      />

      {/* Snooker Baulk D-Arc */}
      {isSnooker && (
        <path
          d="M 31 19 A 7 7 0 0 0 31 33"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="0.8"
        />
      )}

      {/* === 1. POOL 8-BALL: 15-Ball Triangle with Black 8-Ball Center === */}
      {mode === 'pool_8ball' && (
        <g>
          {/* Cue Ball */}
          <circle cx="26" cy="26" r="3" fill="#f7f4ec" stroke="rgba(0,0,0,0.35)" strokeWidth="0.5" />
          {/* Aim whisper */}
          <line x1="29.5" y1="26" x2="66" y2="26" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" strokeDasharray="2 2" />
          {/* 5-row triangle rack */}
          <circle cx="70" cy="26" r="2.7" fill="#eab308" />
          <circle cx="74.8" cy="23.2" r="2.7" fill="#2563eb" />
          <circle cx="74.8" cy="28.8" r="2.7" fill="#dc2626" />
          <circle cx="79.6" cy="20.4" r="2.7" fill="#9333ea" />
          <circle cx="79.6" cy="26" r="2.9" fill="#111318" stroke="#f8fafc" strokeWidth="0.6" />
          <circle cx="79.6" cy="26" r="1.1" fill="#ffffff" />
          <circle cx="79.6" cy="31.6" r="2.7" fill="#f97316" />
          <circle cx="84.4" cy="17.6" r="2.7" fill="#16a34a" />
          <circle cx="84.4" cy="23.2" r="2.7" fill="#f8fafc" stroke="#eab308" strokeWidth="1" />
          <circle cx="84.4" cy="28.8" r="2.7" fill="#7f1d1d" />
          <circle cx="84.4" cy="34.4" r="2.7" fill="#f8fafc" stroke="#2563eb" strokeWidth="1" />
        </g>
      )}

      {/* === 2. POOL 9-BALL: Diamond Rack with Gold 9-Ball Center === */}
      {mode === 'pool_9ball' && (
        <g>
          <circle cx="26" cy="26" r="3" fill="#f7f4ec" />
          <line x1="29.5" y1="26" x2="66" y2="26" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" strokeDasharray="2 2" />
          {/* 1-2-3-2-1 Diamond */}
          <circle cx="69" cy="26" r="2.7" fill="#eab308" />
          <circle cx="74" cy="23" r="2.7" fill="#2563eb" />
          <circle cx="74" cy="29" r="2.7" fill="#dc2626" />
          <circle cx="79" cy="20" r="2.7" fill="#9333ea" />
          <circle cx="79" cy="26" r="3.1" fill="#facc15" stroke="#ffffff" strokeWidth="0.9" />
          <circle cx="79" cy="32" r="2.7" fill="#f97316" />
          <circle cx="84" cy="23" r="2.7" fill="#16a34a" />
          <circle cx="84" cy="29" r="2.7" fill="#7f1d1d" />
          <circle cx="89" cy="26" r="2.7" fill="#18181b" />
        </g>
      )}

      {/* === 3. POOL 10-BALL: 4-Row Triangle with Royal Blue 10-Ball === */}
      {mode === 'pool_10ball' && (
        <g>
          <circle cx="26" cy="26" r="3" fill="#f7f4ec" />
          <line x1="29.5" y1="26" x2="66" y2="26" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" strokeDasharray="2 2" />
          <circle cx="70" cy="26" r="2.7" fill="#eab308" />
          <circle cx="75" cy="23.1" r="2.7" fill="#2563eb" />
          <circle cx="75" cy="28.9" r="2.7" fill="#dc2626" />
          <circle cx="80" cy="20.2" r="2.7" fill="#9333ea" />
          <circle cx="80" cy="26" r="3.1" fill="#f8fafc" stroke="#2563eb" strokeWidth="1.2" />
          <circle cx="80" cy="31.8" r="2.7" fill="#f97316" />
          <circle cx="85" cy="17.3" r="2.7" fill="#16a34a" />
          <circle cx="85" cy="23.1" r="2.7" fill="#7f1d1d" />
          <circle cx="85" cy="28.9" r="2.7" fill="#18181b" />
          <circle cx="85" cy="34.7" r="2.7" fill="#facc15" />
        </g>
      )}

      {/* === 4. CAROM 3-CUSHION: Pocketless Table + Glowing 3-Rail Rebound Path === */}
      {mode === 'carom_3cushion' && (
        <g>
          {/* 3-Cushion Golden Trajectory */}
          <polyline
            points="27,31 82,25 104,17 56,9 9,23 36,19"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="1.25"
            strokeDasharray="2.5 1.8"
            strokeLinejoin="round"
          />
          {/* Cushion hit sparks */}
          <circle cx="104" cy="17" r="1.6" fill="#fde68a" />
          <circle cx="56" cy="9" r="1.6" fill="#fde68a" />
          <circle cx="9" cy="23" r="1.6" fill="#fde68a" />
          {/* 3 Large Carom Balls */}
          <circle cx="27" cy="31" r="3.4" fill="#f8f6f0" />
          <circle cx="36" cy="19" r="3.4" fill="#facc15" />
          <circle cx="82" cy="25" r="3.4" fill="#dc2626" />
        </g>
      )}

      {/* === 5. CAROM LIBRE: Pocketless Table + Corner Balklines & Clustered Series === */}
      {mode === 'carom_libre' && (
        <g>
          {/* Corner Balkline Triangles */}
          <line x1="7" y1="18" x2="21" y2="8" stroke="rgba(255,255,255,0.28)" strokeWidth="0.7" />
          <line x1="105" y1="34" x2="91" y2="44" stroke="rgba(255,255,255,0.28)" strokeWidth="0.7" />
          {/* Soft Free-Play Curve */}
          <path
            d="M 32 28 Q 58 18 76 23 Q 85 26 81 33"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.2"
            strokeDasharray="2.5 1.8"
          />
          <circle cx="32" cy="28" r="3.4" fill="#f8f6f0" />
          <circle cx="76" cy="23" r="3.4" fill="#dc2626" />
          <circle cx="81" cy="33" r="3.4" fill="#facc15" />
        </g>
      )}

      {/* === 6. SNOOKER 6-RED: Compact 6-Red Triangle + Colors === */}
      {mode === 'snooker_6red' && (
        <g>
          <circle cx="26" cy="23" r="2.2" fill="#f8f6f0" />
          {/* Baulk colors */}
          <circle cx="31" cy="33" r="2.1" fill="#eab308" />
          <circle cx="31" cy="19" r="2.1" fill="#16a34a" />
          <circle cx="31" cy="26" r="2.1" fill="#92400e" />
          {/* Blue, Pink, Black */}
          <circle cx="56" cy="26" r="2.1" fill="#2563eb" />
          <circle cx="71" cy="26" r="2.1" fill="#f472b6" />
          <circle cx="96" cy="26" r="2.1" fill="#111318" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
          {/* 6-Red Mini Pyramid */}
          <circle cx="76.5" cy="26" r="2" fill="#dc2626" />
          <circle cx="80.5" cy="23.8" r="2" fill="#dc2626" />
          <circle cx="80.5" cy="28.2" r="2" fill="#dc2626" />
          <circle cx="84.5" cy="21.6" r="2" fill="#dc2626" />
          <circle cx="84.5" cy="26" r="2" fill="#dc2626" />
          <circle cx="84.5" cy="30.4" r="2" fill="#dc2626" />
        </g>
      )}

      {/* === 7. SNOOKER 15-RED: Full Crucible 15-Red Pyramid + Colors === */}
      {mode === 'snooker_15red' && (
        <g>
          <circle cx="26" cy="23" r="2.1" fill="#f8f6f0" />
          <circle cx="31" cy="33" r="2" fill="#eab308" />
          <circle cx="31" cy="19" r="2" fill="#16a34a" />
          <circle cx="31" cy="26" r="2" fill="#92400e" />
          <circle cx="54" cy="26" r="2" fill="#2563eb" />
          <circle cx="67" cy="26" r="2" fill="#f472b6" />
          <circle cx="98" cy="26" r="2" fill="#111318" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
          {/* 15-Red Full Pyramid (5 rows) */}
          {[
            [72, 26],
            [75.4, 24], [75.4, 28],
            [78.8, 22], [78.8, 26], [78.8, 30],
            [82.2, 20], [82.2, 24], [82.2, 28], [82.2, 32],
            [85.6, 18], [85.6, 22], [85.6, 26], [85.6, 30], [85.6, 34],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="1.75" fill="#dc2626" />
          ))}
        </g>
      )}

      {/* === 8. SHOT LAB: Blueprint Grid + Curved Massé / Spin Vector === */}
      {mode === 'shot_lab' && (
        <g>
          {/* Blueprint Grid Lines */}
          <line x1="56" y1="8" x2="56" y2="44" stroke="rgba(56,189,248,0.18)" strokeWidth="0.6" />
          <line x1="7" y1="26" x2="105" y2="26" stroke="rgba(56,189,248,0.18)" strokeWidth="0.6" />
          {/* Curved Massé / Spin Trajectory */}
          <path
            d="M 25 32 Q 55 12 83 27"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.4"
            strokeDasharray="2.5 1.8"
          />
          {/* Target Ghost Ring */}
          <circle cx="83" cy="27" r="4.5" fill="none" stroke="#f59e0b" strokeWidth="1" strokeDasharray="2 1.5" />
          <circle cx="83" cy="27" r="2.7" fill="#dc2626" />
          {/* Cue Ball with Spin Crosshair */}
          <circle cx="25" cy="32" r="3.2" fill="#f8f6f0" />
          <circle cx="26" cy="30.8" r="1" fill="#ef4444" />
        </g>
      )}
    </svg>
  );
};

interface TitleScreenProps {
  selectedMode: GameModeId;
  careerStats: CareerStats;
  onSelectMode: (mode: GameModeId) => void;
  onStartPlay: () => void;
  onOpenMatchConfig: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMode,
  careerStats,
  onSelectMode,
  onStartPlay,
  onOpenMatchConfig,
}) => {
  const winRate =
    careerStats.matchesPlayed > 0
      ? Math.round((careerStats.matchesWon / careerStats.matchesPlayed) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none safe-top safe-bottom safe-left safe-right">
      {/* Asymmetric calm studio scrim on the left leaving the live 3D table radiant on the right */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(100deg, rgba(6, 9, 15, 0.95) 0%, rgba(6, 9, 15, 0.84) 46%, rgba(6, 9, 15, 0.25) 76%, rgba(6, 9, 15, 0.08) 100%)',
        }}
      />

      {/* Top subtle championship crest bar */}
      <div className="relative z-10 flex items-center justify-between px-5 sm:px-9 pt-3.5 sm:pt-5">
        <div className="flex items-center gap-2.5 text-[11px] sm:text-xs tracking-wider text-amber-200/85 font-medium">
          <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
          <span>GIẢI VÔ ĐỊCH QUỐC TẾ</span>
          <span aria-hidden="true" className="text-stone-600">/</span>
          <span className="text-stone-400">VẬT LÝ 6-DOF</span>
        </div>
        <div className="pointer-events-auto">
          <PWAInstallButton compact />
        </div>
      </div>

      {/* Main Left Hero Lockup & Illustrated Discipline Selector */}
      <div className="discipline relative z-10 flex flex-col justify-center px-5 sm:px-9 py-2 max-w-[660px] overflow-y-auto studio-scroll">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 540 116"
          className="w-full max-w-[390px] sm:max-w-[430px] h-auto mb-2 overflow-visible"
          role="img"
          aria-label="Grand Billiards Studio 3D Championship Edition"
        >
          <defs>
            <linearGradient id="goldBar" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f3d485" />
              <stop offset="55%" stopColor="#d4a238" />
              <stop offset="100%" stopColor="#8a621c" />
            </linearGradient>
          </defs>
          <polygon
            points="20,12 33,25 20,38 7,25"
            fill="none"
            stroke="url(#goldBar)"
            strokeWidth="2.4"
          />
          <circle cx="20" cy="25" r="4.5" fill="#f3d485" />
          <text
            x="46"
            y="31"
            fill="#e8c87a"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="13.5"
            fontWeight="600"
            letterSpacing="3.4"
          >
            CHAMPIONSHIP EDITION
          </text>
          <text
            x="6"
            y="80"
            fill="#f7f4ec"
            fontFamily="Barlow Condensed, sans-serif"
            fontSize="56"
            fontWeight="700"
            letterSpacing="1.2"
          >
            GRAND BILLIARDS
          </text>
          <text
            x="8"
            y="108"
            fill="#d9b15f"
            fontFamily="Barlow Condensed, sans-serif"
            fontSize="26"
            fontWeight="600"
            letterSpacing="5.5"
          >
            STUDIO 3D
          </text>
          <rect x="155" y="96" width="160" height="2.4" fill="url(#goldBar)" opacity="0.8" />
        </svg>

        <p className="text-xs sm:text-sm text-stone-300/95 leading-relaxed max-w-lg mb-3.5">
          Chọn thể thức thi đấu bên dưới — bàn 3D, kích thước bi và luật quốc tế tự động biến đổi trực tiếp ngay trên sân.
        </p>

        {/* Illustrated Visual Mode Grid — Zero cramped/truncated text */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 mb-4 pointer-events-auto"
          role="radiogroup"
          aria-label="Chọn thể loại thi đấu"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = selectedMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectMode(opt.id)}
                className={`group relative text-left p-2 rounded-xl border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  active
                    ? 'border-amber-400/90 bg-gradient-to-b from-[#251e10]/95 to-[#121620]/95 shadow-[0_0_24px_rgba(217,168,65,0.20)]'
                    : 'border-white/10 bg-[#0b1018]/92 hover:border-white/28 hover:bg-[#111826]/95'
                }`}
              >
                {/* Top golden specular hairline on active card */}
                {active && (
                  <span className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent" />
                )}

                {/* Visual Miniature Table & Rack Illustration */}
                <div className="mb-1.5 rounded-lg overflow-hidden bg-[#070b11]/80 p-0.5">
                  <ModeIllustration mode={opt.id} active={active} />
                </div>

                {/* Clean 2-Line Typography (Never wraps awkwardly or clips!) */}
                <div className="px-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[11.5px] sm:text-xs font-bold leading-tight whitespace-nowrap ${
                        active ? 'text-amber-100' : 'text-stone-100 group-hover:text-white'
                      }`}
                    >
                      {opt.title}
                    </span>
                    {active && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 shadow-[0_0_8px_rgba(251,191,36,0.85)]" />
                    )}
                  </div>
                  <div className="text-[10px] text-stone-400 mt-0.5 leading-tight whitespace-nowrap">
                    {opt.shortTag}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={onStartPlay}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] active:from-[#c4912d] text-stone-950 font-bold px-6 sm:px-7 py-3 sm:py-3.5 text-sm sm:text-base shadow-[0_10px_28px_rgba(217,168,65,0.32)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current shrink-0" />
            <span>Vào Sân Thi Đấu</span>
          </button>

          <button
            type="button"
            onClick={onOpenMatchConfig}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#101622]/95 hover:bg-[#182132] hover:border-white/28 text-stone-100 font-semibold px-4 sm:px-5 py-3 sm:py-3.5 text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sliders className="w-4 h-4 shrink-0 text-amber-300" />
            <span>Cấu Hình Trận Đấu</span>
          </button>
        </div>

        {/* Quiet inline career summary */}
        {careerStats.shotsTaken > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-400 font-mono-num">
            <span>Thắng {winRate}%</span>
            <span aria-hidden="true">·</span>
            <span>Carom High Run {careerStats.caromHighRun}</span>
            <span aria-hidden="true">·</span>
            <span>Snooker Best {careerStats.snookerHighestBreak}</span>
          </div>
        )}
      </div>

      {/* Flat borderless control hint in bottom safe margin */}
      <div className="relative z-10 px-5 sm:px-9 pb-2.5 text-[10.5px] sm:text-xs text-stone-400 flex items-center justify-between gap-4">
        <span className="truncate">
          {matchMedia('(pointer: coarse)').matches ? 'Vuốt ngắm · Giữ hai ngón, kéo ngón đầu để xoay · Kéo lực về 0 để hủy' : 'Rê chuột ngắm · Giữ để nạp lực · Chuột phải xoay góc · Shift vi chỉnh'}
        </span>
        <span className="hidden sm:inline text-stone-500 whitespace-nowrap shrink-0">
          Enter / Space để bắt đầu
        </span>
      </div>
    </div>
  );
};
