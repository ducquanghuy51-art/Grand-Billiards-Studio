import React, { useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  Grid,
  History,
  Home,
  Maximize2,
  MousePointerClick,
  MoveVertical,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  Sliders,
  Sparkles,
  Target,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot } from '../core/gameSession';
import { AimAssistLevel } from '../renderers/aimGuide3D';
import { CAMERA_MODE_LABELS, CameraModeId } from '../renderers/cameraDirector';

interface ProControlsOverlayProps {
  hud: HudSnapshot;
  isPaused: boolean;
  muted: boolean;
  cameraMode: CameraModeId;
  aimAssist: AimAssistLevel;
  directStrokeEnabled: boolean;
  spinX: number;
  spinY: number;
  elevationDeg: number;
  showDiamondGrid: boolean;
  powerFillRef: React.RefObject<HTMLDivElement | null>;
  powerLabelRef: React.RefObject<HTMLSpanElement | null>;
  speedLabelRef: React.RefObject<HTMLSpanElement | null>;
  directBadgeRef: React.RefObject<HTMLDivElement | null>;
  directBadgeTextRef: React.RefObject<HTMLSpanElement | null>;
  directBadgeSubRef: React.RefObject<HTMLSpanElement | null>;
  onTogglePause: () => void;
  onRematch: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onToggleDirectStroke: () => void;
  onPullPreview: (powerNorm: number) => void;
  onPullFire: (powerNorm: number) => void;
  onFineAimDelta: (deltaRad: number) => void;
  onOpenSpinModal: () => void;
  onChalkCue: () => void;
  onCameraChange: (mode: CameraModeId) => void;
  onAimAssistChange: (level: AimAssistLevel) => void;
  onToggleDiamondGrid: () => void;
  onUndo: () => void;
  onOpenShotLog: () => void;
  onOpenVenueModal: () => void;
  onOpenMatchModal: () => void;
  onShotLabDrill: (drill: 'draw' | 'follow' | 'carom_3c' | 'masse' | 'jump') => void;
}

const CAMERA_MODES: ReadonlyArray<{
  id: CameraModeId;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'eye_level', Icon: Eye },
  { id: 'orbit_3d', Icon: Compass },
  { id: 'overhead', Icon: Maximize2 },
  { id: 'broadcast', Icon: Tv },
];

const AIM_ASSIST_TIERS: ReadonlyArray<{
  id: AimAssistLevel;
  short: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pro', short: 'Pro', label: 'Đường đi: Pro (Tia ngắn)', Icon: Target },
  { id: 'club', short: 'CLB', label: 'Đường đi: Câu Lạc Bộ', Icon: Crosshair },
  { id: 'standard', short: 'Chuẩn', label: 'Đường đi: Chuẩn (Đầy đủ)', Icon: Route },
];

const RAIL_BG = 'rgba(8, 12, 19, 0.90)';

/** Sleek CSS hover tooltip for razor-thin icon buttons (desktop pointer devices) */
const SideTooltip: React.FC<{ text: string; side: 'right' | 'left' | 'top' }> = ({ text, side }) => {
  const posClass =
    side === 'right'
      ? 'left-full ml-2 top-1/2 -translate-y-1/2'
      : side === 'left'
        ? 'right-full mr-2 top-1/2 -translate-y-1/2'
        : 'bottom-full mb-2 left-1/2 -translate-x-1/2';

  return (
    <span
      role="tooltip"
      className={`hidden sm:block pointer-events-none absolute ${posClass} z-40 px-2 py-1 rounded-md border border-white/12 bg-[#0a0f18] text-[10.5px] font-medium text-stone-100 whitespace-nowrap shadow-xl opacity-0 group-hover:opacity-100 transition-opacity duration-100`}
    >
      {text}
    </span>
  );
};

export const ProControlsOverlay: React.FC<ProControlsOverlayProps> = ({
  hud,
  isPaused,
  muted,
  cameraMode,
  aimAssist,
  directStrokeEnabled,
  spinX,
  spinY,
  elevationDeg,
  showDiamondGrid,
  powerFillRef,
  powerLabelRef,
  speedLabelRef,
  directBadgeRef,
  directBadgeTextRef,
  directBadgeSubRef,
  onTogglePause,
  onRematch,
  onReturnTitle,
  onToggleMute,
  onToggleDirectStroke,
  onPullPreview,
  onPullFire,
  onFineAimDelta,
  onOpenSpinModal,
  onChalkCue,
  onCameraChange,
  onAimAssistChange,
  onToggleDiamondGrid,
  onUndo,
  onOpenShotLog,
  onOpenVenueModal,
  onOpenMatchModal,
  onShotLabDrill,
}) => {
  const [pullCancelled, setPullCancelled] = useState(false);

  // Tactile power pull state (refs avoid React re-renders during drag)
  const pullTrackRef = useRef<HTMLDivElement | null>(null);
  const pullingRef = useRef(false);
  const pullStartYRef = useRef(0);
  const pullCurrentPowerRef = useRef(0);
  const pullPointerIdRef = useRef<number | null>(null);

  // Vernier fine-aim wheel drag state
  const vernierRef = useRef<HTMLDivElement | null>(null);
  const vernierDraggingRef = useRef(false);
  const vernierLastYRef = useRef(0);

  const canInteract =
    !isPaused && hud.phase === 'aiming' && !hud.players[hud.ruleState.activePlayer].isAI;
  const isCaromOrLab =
    hud.config.mode === 'carom_3cushion' ||
    hud.config.mode === 'carom_libre' ||
    hud.config.mode === 'shot_lab';

  // ---- TACTILE POWER PULL HANDLERS ----
  const cancelPull = () => {
    if (!pullingRef.current) return;
    pullingRef.current = false;
    pullPointerIdRef.current = null;
    pullCurrentPowerRef.current = 0;
    setPullCancelled(false);
    onPullPreview(0);
  };
  React.useEffect(() => {
    if (!canInteract) { cancelPull(); vernierDraggingRef.current = false; }
    window.addEventListener('blur', cancelPull);
    return () => window.removeEventListener('blur', cancelPull);
  }, [canInteract]);

  const handlePullDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract || !e.isPrimary) return;
    e.stopPropagation();
    pullingRef.current = true;
    pullPointerIdRef.current = e.pointerId;
    pullStartYRef.current = e.clientY;
    pullCurrentPowerRef.current = 0;
    setPullCancelled(false);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePullMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pullingRef.current || pullPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const trackH = pullTrackRef.current?.clientHeight || 165;
    const dy = e.clientY - pullStartYRef.current;
    if (dy < -12) {
      pullCurrentPowerRef.current = 0;
      setPullCancelled(true);
      onPullPreview(0);
      return;
    }
    setPullCancelled(false);
    const norm = Math.max(0, Math.min(1, dy / (trackH * 0.85)));
    pullCurrentPowerRef.current = norm;
    onPullPreview(norm);
  };

  const handlePullUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pullingRef.current || pullPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    e.currentTarget.releasePointerCapture(e.pointerId);
    pullingRef.current = false;
    pullPointerIdRef.current = null;
    const finalPower = pullCurrentPowerRef.current;
    pullCurrentPowerRef.current = 0;
    setPullCancelled(false);
    if (canInteract && finalPower >= 0.04) {
      onPullFire(finalPower);
    } else {
      onPullPreview(0);
    }
  };

  // ---- VERNIER FINE-AIM WHEEL (0.05° precision) ----
  const handleVernierDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract || !e.isPrimary) return;
    e.stopPropagation();
    vernierDraggingRef.current = true;
    vernierLastYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleVernierMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!vernierDraggingRef.current) return;
    e.stopPropagation();
    const dy = e.clientY - vernierLastYRef.current;
    vernierLastYRef.current = e.clientY;
    onFineAimDelta(dy * 0.00087);
  };

  const handleVernierUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!vernierDraggingRef.current) return;
    e.stopPropagation();
    vernierDraggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const stopCanvasPointer = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  const chalkPct = Math.round(hud.chalkLevel * 100);
  const hasActiveSpin = Math.hypot(spinX, spinY) > 0.08 || elevationDeg > 4;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none safe-left safe-right safe-bottom">
      {/* =====================================================================
          RAZOR-THIN LEFT VERTICAL ICON RAIL (Always Visible):
          Top Pod    -> Spin Cue Ball + Chalk Ritual
          Bottom Pod -> Camera View Icon Tabs + Aim Path Icon Tabs
      ===================================================================== */}
      <aside
        aria-label="Thanh góc nhìn và đường đi bên trái"
        onPointerDown={stopCanvasPointer}
        className="fixed left-1.5 sm:left-3 top-[96px] sm:top-[82px] bottom-2.5 sm:bottom-3.5 z-20 flex flex-col justify-between items-start gap-2 pointer-events-none"
      >
        {/* LEFT TOP POD: SLIM SPIN & CHALK CAPSULE */}
        <div
          className="pointer-events-auto rounded-xl border border-white/10 p-1 shadow-xl flex flex-col items-center gap-1"
          style={{ backgroundColor: RAIL_BG }}
        >
          {/* Spin Button (Opens unified SpinControlModal) */}
          <button
            type="button"
            onClick={onOpenSpinModal}
            aria-label="Chỉnh Áp phê và Độ cao cơ"
            title="Chỉnh Áp phê & Nâng đuôi cơ"
            className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
              hasActiveSpin
                ? 'bg-amber-400/15 ring-1 ring-amber-400/50'
                : 'hover:bg-white/10'
            }`}
          >
            <span
              className="relative w-6 h-6 sm:w-7 sm:h-7 rounded-full border border-amber-300/65 shadow flex items-center justify-center transition-transform active:scale-95"
              style={{
                background:
                  'radial-gradient(circle at 35% 30%, #ffffff 0%, #ede6d6 68%, #b3a790 100%)',
              }}
            >
              <span
                className="w-2 h-2 rounded-full bg-red-600 ring-[1.5px] ring-white shadow"
                style={{
                  transform: `translate(${spinX * 8}px, ${-spinY * 8}px)`,
                }}
              />
              {elevationDeg > 5 && (
                <span className="absolute -bottom-1.5 px-1 rounded bg-[#0a0f18] border border-amber-400/55 text-[7px] font-bold font-mono-num text-amber-300 leading-tight">
                  {Math.round(elevationDeg)}°
                </span>
              )}
            </span>
            <SideTooltip text="Áp phê & Độ cao cơ" side="right" />
          </button>

          <div className="w-5 h-px bg-white/8" />

          {/* Chalk Button */}
          <button
            type="button"
            onClick={onChalkCue}
            aria-label={`Thoa lơ đầu cơ (hiện tại ${chalkPct}%)`}
            title={`Thoa lơ đầu cơ (${chalkPct}%) [K]`}
            className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
              chalkPct < 35
                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/70'
                : 'text-sky-200 hover:bg-white/10'
            }`}
          >
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[#1f6ad1] border border-sky-300/45 flex items-center justify-center">
              <Sparkles className="w-2.5 h-2.5 text-sky-100" />
            </span>
            <span className="w-5 h-[3px] rounded-full bg-stone-800 overflow-hidden">
              <span
                className="block h-full transition-all"
                style={{
                  width: `${chalkPct}%`,
                  backgroundColor: chalkPct < 35 ? '#f59e0b' : '#38bdf8',
                }}
              />
            </span>
            <SideTooltip text={`Thoa lơ đầu cơ · ${chalkPct}% [K]`} side="right" />
          </button>
        </div>

        {/* LEFT BOTTOM POD: RAZOR-THIN ICON VERTICAL TABS (GÓC NHÌN + ĐƯỜNG ĐI) */}
        <div className="pointer-events-auto flex flex-col items-start gap-1.5">
          {/* Group 1: Góc Nhìn (Camera View Icon Tabs) */}
          <div
            role="group"
            aria-label="Chọn góc nhìn camera"
            className="rounded-xl border border-white/10 p-1 shadow-xl flex flex-col items-center gap-0.5"
            style={{ backgroundColor: RAIL_BG }}
          >
            {CAMERA_MODES.map(({ id, Icon }) => {
              const active = cameraMode === id;
              const label = CAMERA_MODE_LABELS[id].short;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Góc nhìn: ${label}`}
                  title={`Góc nhìn: ${label}`}
                  onClick={() => onCameraChange(id)}
                  className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'bg-amber-400 text-stone-950 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                      : 'text-stone-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <SideTooltip text={`Góc nhìn · ${label}`} side="right" />
                </button>
              );
            })}
          </div>

          {/* Group 2: Đường Đi (Aim Guide Icon Tabs + Optional Diamond Grid) */}
          <div
            role="group"
            aria-label="Chọn đường đi và hỗ trợ ngắm"
            className="rounded-xl border border-white/10 p-1 shadow-xl flex flex-col items-center gap-0.5"
            style={{ backgroundColor: RAIL_BG }}
          >
            {AIM_ASSIST_TIERS.map(({ id, short, label, Icon }) => {
              const active = aimAssist === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  aria-label={label}
                  title={label}
                  onClick={() => onAimAssistChange(id)}
                  className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    active
                      ? 'bg-sky-500/22 text-sky-200 border-sky-400/50 shadow-[0_0_10px_rgba(56,189,248,0.22)]'
                      : 'text-stone-400 border-transparent hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="text-[7px] sm:text-[7.5px] font-bold leading-none tracking-tight whitespace-nowrap">
                    {short}
                  </span>
                  <SideTooltip text={label} side="right" />
                </button>
              );
            })}

            {isCaromOrLab && (
              <>
                <div className="w-5 h-px bg-white/8 my-0.5" />
                <button
                  type="button"
                  aria-pressed={showDiamondGrid}
                  aria-label="Bật tắt lưới nút số Carom"
                  title="Lưới nút số (Diamond System)"
                  onClick={onToggleDiamondGrid}
                  className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    showDiamondGrid
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                      : 'text-stone-300 border-transparent hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <SideTooltip text="Lưới nút số Carom" side="right" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* =====================================================================
          RAZOR-THIN RIGHT VERTICAL ICON RAIL (Always Visible):
          Top Pod    -> Group 1 (Đánh Lại / Lịch Sử) + Group 2 (Đấu Trường / Thể Loại)
          Bottom Pod -> Slim Unified Stroke Tab (Mode + Vernier Fine-Aim + Power Pull)
      ===================================================================== */}
      <aside
        aria-label="Thanh thao tác và kéo lực bên phải"
        onPointerDown={stopCanvasPointer}
        className="fixed right-1.5 sm:right-3 top-[96px] sm:top-[82px] bottom-2.5 sm:bottom-3.5 z-20 flex flex-col justify-between items-end gap-2 pointer-events-none"
      >
        {/* RIGHT UPPER POD: 2 RAZOR-THIN GROUPED ICON TAB STRIPS */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          {/* Action Group 1: Đánh Lại & Lịch Sử */}
          <div
            role="group"
            aria-label="Hoàn tác và lịch sử cú đánh"
            className="rounded-xl border border-white/10 p-1 shadow-xl flex flex-col items-center gap-0.5"
            style={{ backgroundColor: RAIL_BG }}
          >
            <button
              type="button"
              onClick={onUndo}
              disabled={!hud.canUndo}
              aria-label="Đánh lại thế bi vừa rồi"
              title="Đánh lại thế bi vừa rồi (Undo)"
              className="group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-stone-200 hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <SideTooltip text="Đánh lại (Undo)" side="left" />
            </button>
            <div className="w-5 h-px bg-white/8" />
            <button
              type="button"
              onClick={onOpenShotLog}
              aria-label="Lịch sử cú đánh"
              title="Lịch sử cú đánh & Tua thế bi"
              className="group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-sky-300 hover:bg-white/10 hover:text-sky-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <History className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <SideTooltip text="Lịch sử & Time-Travel" side="left" />
            </button>
          </div>

          {/* Action Group 2: Đấu Trường & Thể Loại */}
          <div
            role="group"
            aria-label="Tùy chỉnh đấu trường và thể loại thi đấu"
            className="rounded-xl border border-white/10 p-1 shadow-xl flex flex-col items-center gap-0.5"
            style={{ backgroundColor: RAIL_BG }}
          >
            <button
              type="button"
              onClick={onOpenVenueModal}
              aria-label="Đấu trường và màu sắc"
              title="Đấu trường, pha màu HSL & Bộ cơ"
              className="group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-amber-300/90 hover:bg-white/10 hover:text-amber-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <SideTooltip text="Đấu trường & Bộ cơ" side="left" />
            </button>
            <div className="w-5 h-px bg-white/8" />
            <button
              type="button"
              onClick={onOpenMatchModal}
              aria-label="Thể loại và cấu hình trận đấu"
              title="Thể loại thi đấu & Cấu hình luật"
              className="group relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-amber-200 bg-amber-500/14 border border-amber-400/35 hover:bg-amber-500/24 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Sliders className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <SideTooltip text="Thể loại & Luật chơi" side="left" />
            </button>
          </div>
        </div>

        {/* RIGHT LOWER POD: RAZOR-SLIM UNIFIED VERTICAL STROKE TAB */}
        <div
          role="group"
          aria-label="Tab kéo lực và vi chỉnh góc ngắm"
          className="pointer-events-auto w-[54px] sm:w-[60px] rounded-xl border border-white/12 p-1 shadow-2xl flex flex-col gap-1"
          style={{ backgroundColor: RAIL_BG }}
        >
          {/* Mode Toggle Icon (Direct Pointer Shoot vs Pull-Bar Mode) */}
          <button
            type="button"
            onClick={onToggleDirectStroke}
            aria-pressed={directStrokeEnabled}
            aria-label={directStrokeEnabled ? 'Chế độ Đánh Trực Tiếp' : 'Chế độ Kéo Thanh Lực'}
            title={
              directStrokeEnabled
                ? 'Đánh Trực Tiếp: Rê chuột ngắm, nhấn giữ hoặc kéo ngược nạp lực, thả để đánh'
                : 'Kéo Thanh Lực: Xoay màn hình để ngắm, kéo thanh bên dưới để đánh'
            }
            className={`group relative w-full h-7 sm:h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
              directStrokeEnabled
                ? 'bg-emerald-500/18 text-emerald-300 border-emerald-400/45 hover:bg-emerald-500/28'
                : 'bg-amber-500/14 text-amber-200 border-amber-400/35 hover:bg-amber-500/24'
            }`}
          >
            {directStrokeEnabled ? (
              <MousePointerClick className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <MoveVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
            <SideTooltip
              text={directStrokeEnabled ? 'Đang bật: Đánh Trực Tiếp' : 'Đang bật: Kéo Thanh Lực'}
              side="left"
            />
          </button>

          {/* Slim Dual-Column Precision Instrument: Vernier Fine-Aim + Tactile Power Pull */}
          <div className="flex items-stretch gap-1 w-full">
            {/* Slim Vernier Fine-Aim Strip (0.05° per pixel) */}
            <div
              ref={vernierRef}
              onPointerDown={handleVernierDown}
              onPointerMove={handleVernierMove}
              onPointerUp={handleVernierUp}
              onPointerCancel={handleVernierUp}
              aria-label="Bánh xe vi chỉnh góc ngắm 0.05 độ"
              title="Vuốt lên/xuống để vi chỉnh góc ngắm 0.05°"
              className={`w-[15px] sm:w-[17px] h-[146px] sm:h-[188px] rounded-lg border border-white/12 flex flex-col items-center justify-between py-1.5 cursor-ns-resize transition-opacity shrink-0 ${
                canInteract ? 'opacity-95 hover:border-amber-400/50' : 'opacity-35 pointer-events-none'
              }`}
              style={{
                backgroundColor: 'rgba(13, 18, 27, 0.94)',
                backgroundImage:
                  'repeating-linear-gradient(180deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 1px, transparent 1px, transparent 7px)',
              }}
            >
              <Crosshair className="w-2.5 h-2.5 text-amber-300 shrink-0" />
              <span className="text-[6.5px] font-mono-num leading-none text-amber-300/80 select-none">
                .05°
              </span>
            </div>

            {/* Slim Tactile Cue Power Pull Track */}
            <div
              ref={pullTrackRef}
              onPointerDown={handlePullDown}
              onPointerMove={handlePullMove}
              onPointerUp={handlePullUp}
              onPointerCancel={cancelPull}
              onLostPointerCapture={cancelPull}
              aria-label="Thanh kéo lực đánh cơ"
              title="Kéo xuống để rút cơ, thả để đánh, kéo lên trên để hủy"
              className={`relative flex-1 min-w-0 h-[146px] sm:h-[188px] rounded-lg border-[1.5px] overflow-hidden flex flex-col items-center justify-between py-1.5 cursor-ns-resize transition-opacity ${
                pullCancelled
                  ? 'border-red-400'
                  : canInteract
                    ? 'border-amber-400/55 opacity-100'
                    : 'border-white/10 opacity-40 pointer-events-none'
              }`}
              style={{ backgroundColor: 'rgba(12, 16, 24, 0.95)' }}
            >
              {/* Subtle Calibration Hairlines (25% / 50% / 75%) */}
              <div className="absolute inset-x-1 top-5 bottom-8 pointer-events-none flex flex-col justify-evenly">
                <div className="h-px bg-white/10" />
                <div className="h-px bg-white/16" />
                <div className="h-px bg-white/10" />
              </div>

              {/* Top Cancel Indicator */}
              <span
                className={`relative z-10 text-[7px] font-bold tracking-wider select-none ${
                  pullCancelled ? 'text-red-300' : 'text-stone-400'
                }`}
              >
                {pullCancelled ? 'HỦY' : 'LỰC'}
              </span>

              {/* Dynamic Power Fill (mutated via DOM ref -> zero React re-renders!) */}
              <div
                ref={powerFillRef}
                className="absolute inset-x-[3px] top-4 bottom-1 rounded origin-top pointer-events-none"
                style={{
                  transform: 'scaleY(0)',
                  background:
                    'linear-gradient(180deg, #34d399 0%, #f59e0b 55%, #ef4444 100%)',
                  opacity: 0.88,
                }}
              />

              {/* Live Percentage & km/h Readout (updated via DOM ref) */}
              <div className="relative z-10 flex flex-col items-center pointer-events-none select-none">
                <span
                  ref={powerLabelRef}
                  className="font-mono-num text-[9.5px] sm:text-[10px] font-bold text-white leading-tight"
                >
                  0%
                </span>
                <span
                  ref={speedLabelRef}
                  className="font-mono-num text-[6.5px] sm:text-[7px] text-stone-300 leading-tight whitespace-nowrap"
                >
                  0 km/h
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* =====================================================================
          BOTTOM-CENTER FLOATING UTILITY CAPSULE:
          Pause/Resume Toggle · Restart Match · Main Screen · Audio Mute
      ===================================================================== */}
      <nav
        aria-label="Điều khiển nhanh trận đấu"
        onPointerDown={stopCanvasPointer}
        className="fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-auto rounded-full border border-white/12 px-1.5 py-1 shadow-2xl flex items-center gap-1"
        style={{ backgroundColor: RAIL_BG }}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          aria-pressed={isPaused}
          aria-label={isPaused ? 'Tiếp tục trận đấu' : 'Tạm dừng trận đấu'}
          title={isPaused ? 'Tiếp tục [P]' : 'Tạm dừng [P]'}
          className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
            isPaused
              ? 'bg-amber-400 text-stone-950 shadow-[0_0_12px_rgba(245,158,11,0.4)] hover:bg-amber-300'
              : 'text-stone-200 hover:bg-white/10 hover:text-white'
          }`}
        >
          {isPaused ? (
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
          ) : (
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          )}
          <SideTooltip text={isPaused ? 'Tiếp tục [P]' : 'Tạm dừng [P]'} side="top" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onRematch();
          }}
          aria-label="Chơi lại từ đầu"
          title="Chơi lại từ đầu"
          className="group relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-stone-200 hover:bg-white/10 hover:text-amber-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <SideTooltip text="Chơi lại từ đầu" side="top" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onReturnTitle();
          }}
          aria-label="Về màn hình chính"
          title="Về màn hình chính"
          className="group relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-stone-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <SideTooltip text="Trang chủ" side="top" />
        </button>

        <div className="w-px h-4 bg-white/12 mx-0.5" />

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-pressed={muted}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          title={muted ? 'Bật âm thanh [M]' : 'Tắt âm thanh [M]'}
          className={`group relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
            muted
              ? 'bg-red-500/18 text-red-400 hover:bg-red-500/28'
              : 'text-stone-200 hover:bg-white/10 hover:text-white'
          }`}
        >
          {muted ? (
            <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          )}
          <SideTooltip text={muted ? 'Bật âm thanh [M]' : 'Tắt âm thanh [M]'} side="top" />
        </button>
      </nav>

      {/* =====================================================================
          TRANSIENT DIRECT-STROKE TELEMETRY & SHOT LAB DRILLS (Cleared above bottom capsule)
      ===================================================================== */}
      <div
        ref={directBadgeRef}
        data-testid="direct-charge-badge"
        className="fixed bottom-14 sm:bottom-16 left-1/2 z-20 pointer-events-none flex flex-col items-center rounded-lg border px-3.5 py-1.5 shadow-xl transition-opacity duration-75"
        style={{
          opacity: 0,
          transform: 'translate(-50%, 6px)',
          backgroundColor: 'rgba(9, 13, 20, 0.94)',
          borderColor: 'rgba(52, 211, 153, 0.5)',
        }}
      >
        <span
          ref={directBadgeTextRef}
          className="font-mono-num text-xs sm:text-sm font-bold tracking-wide text-emerald-300 whitespace-nowrap"
        >
          KHÓA GÓC · 0% · 0 km/h
        </span>
        <span
          ref={directBadgeSubRef}
          className="text-[10px] text-stone-400 whitespace-nowrap mt-0.5"
        >
          Thả để đánh · Đẩy tới / Chuột phải để hủy
        </span>
      </div>

      {/* SHOT LAB QUICK DRILL STRIP (visible only in Shot Lab mode) */}
      {hud.config.mode === 'shot_lab' && (
        <div
          onPointerDown={stopCanvasPointer}
          className="fixed bottom-14 sm:bottom-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-400/30 pointer-events-auto max-w-[calc(100vw-130px)] sm:max-w-[70vw] overflow-x-auto"
          style={{ backgroundColor: 'rgba(11, 16, 24, 0.93)' }}
        >
          <span className="text-[11px] font-semibold text-amber-300 whitespace-nowrap mr-1">
            Bài tập:
          </span>
          {(
            [
              ['draw', 'Cú Kéo (Draw)'],
              ['follow', 'Cú Lê (Follow)'],
              ['carom_3c', 'Thế 3 Băng'],
              ['masse', 'Cú Massé Cong'],
              ['jump', 'Cú Nhảy Bi'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onShotLabDrill(id)}
              className="px-2.5 py-1 rounded bg-white/8 hover:bg-amber-500/20 border border-white/10 text-[11px] font-medium text-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
