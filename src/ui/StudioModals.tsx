import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Crosshair,
  History,
  Home,
  Palette,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { AI_DIFFICULTIES, AIDifficulty } from '../core/aiProPlayer';
import { HudSnapshot, MatchConfig } from '../core/gameSession';
import { ShotRecord } from '../core/shotHistory';
import { TableStandard } from '../core/tableGeometry';
import {
  CUE_SKINS,
  CueSkinId,
  CustomAppearanceState,
  VENUE_THEMES,
  VenueThemeId,
  hslToCss,
} from '../themes/venueThemes';
import { PWAInstallButton } from './PWAInstallButton';
import { MODE_OPTIONS } from './TitleScreen';

/* ===================== UNIFIED FLAGSHIP STUDIO DIALOG SHELL ===================== */

interface StudioDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  maxWidthClass?: string;
  closeAriaLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const StudioDialog: React.FC<StudioDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = 'max-w-2xl',
  closeAriaLabel = 'Đóng hộp thoại',
  footer,
  children,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060b]/82 p-3 sm:p-5 pointer-events-auto"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidthClass} max-h-[88dvh] flex flex-col rounded-2xl border border-amber-300/20 bg-[#0a0f18] shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden`}
            style={{
              backgroundImage:
                'radial-gradient(ellipse 75% 36% at 50% 0%, rgba(217, 168, 65, 0.10), transparent 72%)',
            }}
          >
            {/* Top champagne specular hairline */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/45 to-transparent" />

            {/* Unified Luxury Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/8">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl border border-amber-400/30 bg-amber-400/10 flex items-center justify-center text-amber-300 shrink-0 shadow-inner">
                  {icon}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-white truncate leading-tight">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-[11px] text-stone-400 truncate mt-0.5">{subtitle}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg border border-white/8 bg-white/[0.03] text-stone-400 hover:text-white hover:border-white/20 hover:bg-white/10 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                aria-label={closeAriaLabel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto studio-scroll p-5">{children}</div>

            {/* Grounded Footer */}
            {footer && (
              <div className="px-5 py-3.5 border-t border-white/8 bg-[#070b11] flex items-center justify-end gap-2.5">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/** Luxury custom toggle switch replacing raw native browser checkboxes */
const StudioToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
      checked
        ? 'border-amber-400/35 bg-[#131926] text-stone-100'
        : 'border-white/8 bg-[#0e141f] text-stone-300 hover:border-white/18'
    }`}
  >
    <span className="text-xs font-medium leading-snug">{label}</span>
    <span
      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors ${
        checked
          ? 'bg-amber-400 border-amber-300'
          : 'bg-stone-800 border-white/15'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transform transition-transform mt-[2px] ${
          checked ? 'translate-x-[17px]' : 'translate-x-[2px]'
        }`}
      />
    </span>
  </button>
);

const SectionHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex items-center gap-2 mb-2.5">
    <span className="w-1 h-3.5 rounded-full bg-amber-400/80" />
    <span className="text-xs font-semibold tracking-wide text-amber-200/95">{children}</span>
  </div>
);

/* ===================== 1. MATCH & MODE CONFIG MODAL ===================== */

interface MatchConfigModalProps {
  sensitivity: number;
  onSensitivity: (v: number) => void;
  open: boolean;
  currentConfig: MatchConfig;
  showBalklineZones: boolean;
  careerStats: HudSnapshot['careerStats'];
  onClose: () => void;
  onApplyAndStart: (config: MatchConfig, showBalkline: boolean) => void;
}

export const MatchConfigModal: React.FC<MatchConfigModalProps> = ({
  open,
  currentConfig,
  showBalklineZones,
  careerStats,
  onClose,
  onApplyAndStart, sensitivity, onSensitivity,
}) => {
  const [draft, setDraft] = useState<MatchConfig>(currentConfig);
  const [balkline, setBalkline] = useState(showBalklineZones);

  React.useEffect(() => {
    if (open) {
      setDraft(currentConfig);
      setBalkline(showBalklineZones);
    }
  }, [open, currentConfig, showBalklineZones]);

  return (
    <StudioDialog
      open={open}
      onClose={onClose}
      title="Thể Loại & Luật Thi Đấu"
      subtitle="Bàn 3D và luật thi đấu tự động chuyển đổi chuẩn WPA · Matchroom · UMB · Crucible"
      icon={<Sliders className="w-4 h-4" />}
      closeAriaLabel="Đóng cấu hình trận đấu"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-white/12 text-xs font-semibold text-stone-300 hover:text-white hover:bg-white/6 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onApplyAndStart(draft, balkline)}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] text-stone-950 text-xs font-bold shadow-[0_6px_20px_rgba(217,168,65,0.28)] transition-all cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Áp Dụng & Bắt Đầu Ván Mới</span>
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <label className="flex items-center gap-4 text-sm text-amber-200">Độ nhạy ngắm · {Math.round(sensitivity*100)}%
          <input className="min-w-0 flex-1 h-10 accent-amber-400" type="range" min="0.25" max="2" step="0.05" value={sensitivity} onChange={e=>onSensitivity(Number(e.target.value))}/>
        </label>
        <div>
          <SectionHeading>Thể loại thi đấu quốc tế</SectionHeading>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MODE_OPTIONS.map((m) => {
              const active = draft.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, mode: m.id }))}
                  className={`text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400/85 bg-gradient-to-b from-amber-500/18 to-amber-500/6 text-amber-100 shadow-[0_0_18px_rgba(217,168,65,0.14)]'
                      : 'border-white/8 bg-[#101622] text-stone-300 hover:border-white/22 hover:bg-[#141c2b]'
                  }`}
                >
                  <div className="text-xs font-bold leading-tight">{m.title}</div>
                  <div className="text-[10px] text-stone-400 mt-1">{m.spec}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Shot Lab table standard selector */}
        {draft.mode === 'shot_lab' && (
          <div>
            <SectionHeading>Chuẩn bàn Phòng Tập Shot Lab</SectionHeading>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['pool', 'Bàn Pool 9ft (6 Lỗ)'],
                  ['carom', 'Bàn Carom 10ft (Không Lỗ)'],
                  ['snooker', 'Bàn Snooker (Lỗ Bo Tròn)'],
                ] as [TableStandard, string][]
              ).map(([std, label]) => (
                <button
                  key={std}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, sandboxStandard: std }))}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    draft.sandboxStandard === std
                      ? 'border-amber-400/85 bg-amber-500/15 text-amber-200'
                      : 'border-white/8 bg-[#101622] text-stone-300 hover:border-white/20'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 2. Opponent & Race To */}
        {draft.mode !== 'shot_lab' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <SectionHeading>Chế độ đối kháng</SectionHeading>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, opponentType: 'ai' }))}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    draft.opponentType === 'ai'
                      ? 'border-amber-400/85 bg-amber-500/15 text-amber-100'
                      : 'border-white/8 bg-[#101622] text-stone-300 hover:border-white/20'
                  }`}
                >
                  Đấu với AI
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, opponentType: 'local_2p' }))}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    draft.opponentType === 'local_2p'
                      ? 'border-amber-400/85 bg-amber-500/15 text-amber-100'
                      : 'border-white/8 bg-[#101622] text-stone-300 hover:border-white/20'
                  }`}
                >
                  2 Người chơi
                </button>
              </div>
            </div>

            <div>
              <SectionHeading>Thể thức chạm ván (Race To)</SectionHeading>
              <div className="grid grid-cols-4 gap-2">
                {[1, 3, 5, 7].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, raceTo: r }))}
                    className={`py-2.5 rounded-xl border text-xs font-bold font-mono-num transition-all cursor-pointer ${
                      draft.raceTo === r
                        ? 'border-amber-400/85 bg-amber-500/15 text-amber-200'
                        : 'border-white/8 bg-[#101622] text-stone-300 hover:border-white/20'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 4 AI Tiers */}
        {draft.mode !== 'shot_lab' && draft.opponentType === 'ai' && (
          <div>
            <SectionHeading>Cấp độ AI (4 hạng thi đấu)</SectionHeading>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(AI_DIFFICULTIES) as AIDifficulty[]).map((diff) => {
                const spec = AI_DIFFICULTIES[diff];
                const active = draft.aiDifficulty === diff;
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, aiDifficulty: diff }))}
                    className={`text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'border-sky-400/85 bg-sky-500/14 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.12)]'
                        : 'border-white/8 bg-[#101622] text-stone-300 hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-bold">{spec.label}</div>
                    <div className="text-[10px] text-stone-400 mt-0.5 line-clamp-2">
                      {spec.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Pro Rules Toggles */}
        <div className="pt-1">
          <SectionHeading>Tùy chọn luật chuyên nghiệp</SectionHeading>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <StudioToggleRow
              label="Đồng hồ Shot Clock 35s (+Gia hạn)"
              checked={draft.shotClockEnabled}
              onChange={(v) => setDraft((d) => ({ ...d, shotClockEnabled: v }))}
            />
            <StudioToggleRow
              label="Luật Chỉ Lỗ (Call Pocket 8/10-Ball)"
              checked={draft.callPocketEnabled}
              onChange={(v) => setDraft((d) => ({ ...d, callPocketEnabled: v }))}
            />
            <StudioToggleRow
              label="Mô phỏng Tạch cơ (Miscue thiếu lơ)"
              checked={draft.miscueEnabled}
              onChange={(v) => setDraft((d) => ({ ...d, miscueEnabled: v }))}
            />
            <StudioToggleRow
              label="Hiện vùng góc Balkline (Libre)"
              checked={balkline}
              onChange={setBalkline}
            />
          </div>
        </div>

        {/* Career Stats Strip */}
        <div className="rounded-xl border border-white/8 bg-[#0e141f] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400 font-mono-num">
          <span>
            Sự nghiệp: <strong className="text-stone-200">{careerStats.matchesWon}/{careerStats.matchesPlayed}</strong> thắng ·{' '}
            <strong className="text-stone-200">{careerStats.ballsPocketed}</strong> bi vào lỗ · Carom HR{' '}
            <strong className="text-amber-300">{careerStats.caromHighRun}</strong> · Snooker Best{' '}
            <strong className="text-sky-300">{careerStats.snookerHighestBreak}</strong>
          </span>
          <PWAInstallButton compact />
        </div>
      </div>
    </StudioDialog>
  );
};

/* ===================== 2. VENUE & FULL-SPECTRUM HSL + CUE CUSTOMIZER ===================== */

interface VenueCustomizerModalProps {
  open: boolean;
  appearance: CustomAppearanceState;
  onClose: () => void;
  onChangeAppearance: (next: CustomAppearanceState) => void;
}

export const VenueCustomizerModal: React.FC<VenueCustomizerModalProps> = ({
  open,
  appearance,
  onClose,
  onChangeAppearance,
}) => {
  return (
    <StudioDialog
      open={open}
      onClose={onClose}
      title="Đấu Trường, Màu Nỉ & Bộ Sưu Tập Cơ"
      subtitle="Chuyển đổi không gian giải đấu quốc tế, pha màu toàn phổ HSL và thay đổi cây cơ chế tác riêng"
      icon={<Palette className="w-4 h-4" />}
      closeAriaLabel="Đóng tùy chỉnh đấu trường"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] text-stone-950 text-xs font-bold shadow-[0_6px_20px_rgba(217,168,65,0.28)] transition-all cursor-pointer"
        >
          Hoàn Tất
        </button>
      }
    >
      <div className="space-y-5">
        {/* 4 Championship Venue Presets */}
        <div>
          <SectionHeading>4 Đấu Trường Chủ Đề Quốc Tế</SectionHeading>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(Object.keys(VENUE_THEMES) as VenueThemeId[]).map((vid) => {
              const v = VENUE_THEMES[vid];
              const active = appearance.venueId === vid && !appearance.useCustomHsl;
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() =>
                    onChangeAppearance({
                      ...appearance,
                      venueId: vid,
                      useCustomHsl: false,
                      customFeltHsl: { ...v.feltHsl },
                      customRailHsl: { ...v.railHsl },
                    })
                  }
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400/85 bg-gradient-to-b from-amber-500/16 to-amber-500/5 shadow-[0_0_18px_rgba(217,168,65,0.14)]'
                      : 'border-white/8 bg-[#101622] hover:border-white/22 hover:bg-[#141c2b]'
                  }`}
                >
                  <div className="flex flex-col gap-1 shrink-0">
                    <span
                      className="w-9 h-5 rounded-md border border-white/25 shadow-inner"
                      style={{ backgroundColor: hslToCss(v.feltHsl) }}
                    />
                    <span
                      className="w-9 h-2.5 rounded border border-white/20"
                      style={{ backgroundColor: hslToCss(v.railHsl) }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span className="truncate">{v.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-stone-400 truncate mt-0.5">{v.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full-Spectrum HSL Customizer */}
        <div className="p-4 rounded-xl border border-white/8 bg-[#0e141f] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-100">
              Pha Màu Toàn Phổ HSL (Vải Nỉ Simonis & Thành Gỗ)
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={appearance.useCustomHsl}
              onClick={() =>
                onChangeAppearance({ ...appearance, useCustomHsl: !appearance.useCustomHsl })
              }
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                appearance.useCustomHsl
                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                  : 'border-white/12 bg-white/5 text-stone-400 hover:text-stone-200'
              }`}
            >
              <span>{appearance.useCustomHsl ? 'Đang bật HSL' : 'Tùy biến HSL'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Cloth HSL */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-stone-300">
                <span>Màu Vải Nỉ</span>
                <span
                  className="w-11 h-4 rounded-md border border-white/25"
                  style={{ backgroundColor: hslToCss(appearance.customFeltHsl) }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={appearance.customFeltHsl.h}
                onChange={(e) =>
                  onChangeAppearance({
                    ...appearance,
                    useCustomHsl: true,
                    customFeltHsl: { ...appearance.customFeltHsl, h: Number(e.target.value) },
                  })
                }
                aria-label="Sắc độ vải nỉ Hue"
                className="w-full h-2 rounded-lg appearance-none cursor-pointer"
                style={{
                  background:
                    'linear-gradient(90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff3b30)',
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={15}
                  max={92}
                  value={appearance.customFeltHsl.s}
                  onChange={(e) =>
                    onChangeAppearance({
                      ...appearance,
                      useCustomHsl: true,
                      customFeltHsl: { ...appearance.customFeltHsl, s: Number(e.target.value) },
                    })
                  }
                  aria-label="Độ bão hòa vải nỉ"
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <input
                  type="range"
                  min={14}
                  max={46}
                  value={appearance.customFeltHsl.l}
                  onChange={(e) =>
                    onChangeAppearance({
                      ...appearance,
                      useCustomHsl: true,
                      customFeltHsl: { ...appearance.customFeltHsl, l: Number(e.target.value) },
                    })
                  }
                  aria-label="Độ sáng vải nỉ"
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Rail HSL */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-stone-300">
                <span>Màu Thành Gỗ / Khung</span>
                <span
                  className="w-11 h-4 rounded-md border border-white/25"
                  style={{ backgroundColor: hslToCss(appearance.customRailHsl) }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={appearance.customRailHsl.h}
                onChange={(e) =>
                  onChangeAppearance({
                    ...appearance,
                    useCustomHsl: true,
                    customRailHsl: { ...appearance.customRailHsl, h: Number(e.target.value) },
                  })
                }
                aria-label="Sắc độ thành gỗ Hue"
                className="w-full h-2 rounded-lg appearance-none cursor-pointer"
                style={{
                  background:
                    'linear-gradient(90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff3b30)',
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={5}
                  max={75}
                  value={appearance.customRailHsl.s}
                  onChange={(e) =>
                    onChangeAppearance({
                      ...appearance,
                      useCustomHsl: true,
                      customRailHsl: { ...appearance.customRailHsl, s: Number(e.target.value) },
                    })
                  }
                  aria-label="Độ bão hòa thành gỗ"
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <input
                  type="range"
                  min={8}
                  max={38}
                  value={appearance.customRailHsl.l}
                  onChange={(e) =>
                    onChangeAppearance({
                      ...appearance,
                      useCustomHsl: true,
                      customRailHsl: { ...appearance.customRailHsl, l: Number(e.target.value) },
                    })
                  }
                  aria-label="Độ sáng thành gỗ"
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 5 Custom Procedural Cue Skins */}
        <div>
          <SectionHeading>Bộ Sưu Tập 5 Cây Cơ Chế Tác Riêng</SectionHeading>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(Object.keys(CUE_SKINS) as CueSkinId[]).map((cid) => {
              const skin = CUE_SKINS[cid];
              const active = appearance.cueSkinId === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => onChangeAppearance({ ...appearance, cueSkinId: cid })}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    active
                      ? 'border-amber-400/85 bg-gradient-to-b from-amber-500/16 to-amber-500/5 shadow-[0_0_16px_rgba(217,168,65,0.14)]'
                      : 'border-white/8 bg-[#101622] hover:border-white/22'
                  }`}
                >
                  <div className="h-2.5 w-full rounded-full overflow-hidden flex border border-white/15 mb-2">
                    <span className="w-[46%]" style={{ backgroundColor: skin.shaftHex }} />
                    <span className="w-[6%]" style={{ backgroundColor: skin.metalRingHex }} />
                    <span className="w-[24%]" style={{ backgroundColor: skin.forearmHex }} />
                    <span className="w-[24%]" style={{ backgroundColor: skin.wrapHex }} />
                  </div>
                  <div className="text-[11px] font-bold text-white leading-tight">{skin.name}</div>
                  <div className="text-[10px] text-stone-400 mt-0.5 line-clamp-2">
                    {skin.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </StudioDialog>
  );
};

/* ===================== 3. UNIFIED SHOT LOG & TIME-TRAVEL MODAL ===================== */

interface ShotLogDrawerProps {
  open: boolean;
  records: readonly ShotRecord[];
  onClose: () => void;
  onTravelToShot: (recordId: number) => void;
  onReplayLast: () => void;
  canReplayLast: boolean;
}

export const ShotLogDrawer: React.FC<ShotLogDrawerProps> = ({
  open,
  records,
  onClose,
  onTravelToShot,
  onReplayLast,
  canReplayLast,
}) => {
  return (
    <StudioDialog
      open={open}
      onClose={onClose}
      title="Lịch Sử Cơ Đấu & Time-Travel"
      subtitle="Xem lại thông số từng cú đánh hoặc tua ngược về chính xác vị trí bi trước cú đánh"
      icon={<History className="w-4 h-4" />}
      maxWidthClass="max-w-lg"
      closeAriaLabel="Đóng lịch sử cơ đấu"
      footer={
        <>
          {canReplayLast && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayLast();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-400/40 bg-amber-500/14 text-amber-200 hover:bg-amber-500/24 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Quay chậm 0.35x</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] text-stone-950 text-xs font-bold transition-all cursor-pointer"
          >
            Đóng
          </button>
        </>
      }
    >
      <div className="space-y-2.5">
        {records.length === 0 ? (
          <div className="rounded-xl border border-white/8 bg-[#0e141f] text-center py-12 px-4">
            <History className="w-8 h-8 text-stone-600 mx-auto mb-2.5" />
            <p className="text-xs font-medium text-stone-300">Chưa có cú đánh nào trong ván này</p>
            <p className="text-[11px] text-stone-500 mt-1">
              Thực hiện cú phá bi đầu tiên để ghi nhận tốc độ, số băng và tua lại thế bi.
            </p>
          </div>
        ) : (
          [...records].reverse().map((rec) => (
            <div
              key={rec.id}
              className="p-3.5 rounded-xl border border-white/8 bg-[#101622] hover:border-white/18 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] font-bold font-mono-num text-stone-300">
                    #{rec.id}
                  </span>
                  <span className="text-xs font-bold text-white truncate">{rec.playerName}</span>
                </div>
                <span className="text-[11px] font-bold font-mono-num text-amber-300 shrink-0">
                  {rec.speedKmh.toFixed(1)} km/h
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-stone-400">
                <span>{rec.cushionsHit} băng</span>
                <span className="text-stone-600">·</span>
                <span
                  className={
                    rec.pointsAwarded > 0
                      ? 'text-emerald-400 font-semibold'
                      : rec.foul
                        ? 'text-red-400 font-semibold'
                        : 'text-stone-400'
                  }
                >
                  {rec.pointsAwarded > 0 ? `+${rec.pointsAwarded}đ` : rec.foul ? 'Phạm lỗi' : '0đ'}
                </span>
                <span className="text-stone-600">·</span>
                <span>
                  {new Date(rec.timestamp).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>

              <p className="text-[11px] text-stone-300 leading-relaxed">{rec.summary}</p>

              <button
                type="button"
                onClick={() => {
                  onTravelToShot(rec.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/12 border border-sky-400/25 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 hover:text-sky-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Tua ngược về đúng thế bi này</span>
              </button>
            </div>
          ))
        )}
      </div>
    </StudioDialog>
  );
};

/* ===================== 4. UNIFIED CUE BALL SPIN & ELEVATION MODAL ===================== */

interface SpinControlModalProps {
  open: boolean;
  spinX: number;
  spinY: number;
  elevationDeg: number;
  chalkLevel: number;
  miscueEnabled: boolean;
  onSpinChange: (spinX: number, spinY: number, elevationDeg: number) => void;
  onChalkCue: () => void;
  onClose: () => void;
}

export const SpinControlModal: React.FC<SpinControlModalProps> = ({
  open,
  spinX,
  spinY,
  elevationDeg,
  chalkLevel,
  miscueEnabled,
  onSpinChange,
  onChalkCue,
  onClose,
}) => {
  const spinPadRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateSpinFromPointer = (clientX: number, clientY: number) => {
    const pad = spinPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const r = rect.width * 0.5;
    let nx = (clientX - cx) / r;
    let ny = -(clientY - cy) / r;
    const mag = Math.hypot(nx, ny);
    if (mag > 0.85) {
      nx = (nx / mag) * 0.85;
      ny = (ny / mag) * 0.85;
    }
    onSpinChange(nx, ny, elevationDeg);
  };

  const spinRadius = Math.hypot(spinX, spinY);
  const inMiscueDanger = spinRadius > 0.65 || (chalkLevel < 0.3 && spinRadius > 0.42);
  const chalkPct = Math.round(chalkLevel * 100);

  return (
    <StudioDialog
      open={open}
      onClose={onClose}
      title="Điểm Chạm Áp Phê & Độ Cao Cơ"
      subtitle="Chọn điểm chạm xoáy Lê, Kéo, Áp phê & góc nâng cơ"
      icon={<Crosshair className="w-4 h-4" />}
      maxWidthClass="max-w-md"
      closeAriaLabel="Đóng bảng Áp phê"
      footer={
        <>
          <button
            type="button"
            onClick={() => onSpinChange(0, 0, 0)}
            className="px-4 py-2 rounded-lg border border-white/12 text-xs font-semibold text-stone-300 hover:text-white hover:bg-white/6 transition-colors cursor-pointer"
          >
            Đặt lại tâm (0, 0)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] text-stone-950 text-xs font-bold shadow-[0_6px_20px_rgba(217,168,65,0.28)] transition-all cursor-pointer"
          >
            Xác Nhận
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Precision Interactive Cue Ball Pad */}
        <div className="flex flex-col items-center">
          <div
            ref={spinPadRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateSpinFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              e.stopPropagation();
              updateSpinFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              draggingRef.current = false;
              e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            className="relative w-44 h-44 rounded-full cursor-crosshair shadow-[0_14px_40px_rgba(0,0,0,0.65)] ring-4 ring-white/8"
            style={{
              background:
                'radial-gradient(circle at 35% 28%, #ffffff 0%, #f1eadb 64%, #b9ad95 100%)',
            }}
          >
            <div className="absolute inset-4 rounded-full border border-dashed border-stone-500/45 pointer-events-none" />
            <div className="absolute inset-1.5 rounded-full border-2 border-red-500/45 pointer-events-none" />
            <div className="absolute left-1/2 top-4 bottom-4 w-px bg-stone-500/35 pointer-events-none" />
            <div className="absolute top-1/2 left-4 right-4 h-px bg-stone-500/35 pointer-events-none" />

            <div
              className={`absolute top-1/2 left-1/2 w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white shadow-md pointer-events-none ${
                inMiscueDanger ? 'bg-red-600' : 'bg-sky-600'
              }`}
              style={{
                transform: `translate(${spinX * 74}px, ${-spinY * 74}px)`,
              }}
            />
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 w-full">
            <div className="rounded-xl border border-white/8 bg-[#101622] px-3 py-2 text-center">
              <div className="text-[10px] text-stone-400">Xoáy dọc</div>
              <div className="text-xs font-bold font-mono-num text-white mt-0.5">
                {spinY > 0.12 ? 'Lê (Follow)' : spinY < -0.12 ? 'Kéo (Draw)' : 'Tâm dọc'}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-[#101622] px-3 py-2 text-center">
              <div className="text-[10px] text-stone-400">Xoáy ngang</div>
              <div className="text-xs font-bold font-mono-num text-white mt-0.5">
                {spinX > 0.12 ? 'Áp phê Phải' : spinX < -0.12 ? 'Áp phê Trái' : 'Tâm ngang'}
              </div>
            </div>
          </div>

          {inMiscueDanger && miscueEnabled && (
            <div className="mt-2.5 w-full rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-red-300">
                Vùng mép bi — nên thoa lơ ({chalkPct}%) để tránh Tạch cơ!
              </span>
              <button
                type="button"
                onClick={onChalkCue}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Thoa lơ</span>
              </button>
            </div>
          )}
        </div>

        {/* Cue Elevation Slider (0° - 75° for Massé & Jump Shots) */}
        <div className="rounded-xl border border-white/8 bg-[#0e141f] p-3.5">
          <div className="flex items-center justify-between text-xs mb-2">
            <label htmlFor="cue-elevation-slider" className="text-stone-200 font-semibold">
              Nâng đuôi cơ (Massé / Nhảy Bi)
            </label>
            <span className="font-mono-num text-amber-300 font-bold">
              {Math.round(elevationDeg)}°
            </span>
          </div>
          <input
            id="cue-elevation-slider"
            type="range"
            min={0}
            max={75}
            step={1}
            value={elevationDeg}
            onChange={(e) => onSpinChange(spinX, spinY, Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>0° Phẳng</span>
            <span>45° Nhảy Bi</span>
            <span>75° Massé</span>
          </div>
        </div>
      </div>
    </StudioDialog>
  );
};

/* ===================== 5. FRAME OVER / MATCH OVER MODAL ===================== */

interface StatusModalProps {
  kind: 'paused' | 'frame_over' | 'match_over' | null;
  hud: HudSnapshot;
  onResume: () => void;
  onNextFrame: () => void;
  onRematch: () => void;
  onReturnTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  kind,
  hud,
  onResume,
  onNextFrame,
  onRematch,
  onReturnTitle,
}) => {
  const isOpen = kind === 'frame_over' || kind === 'match_over';
  const winnerIdx =
    kind === 'match_over' ? hud.ruleState.matchWinner : hud.ruleState.frameWinner;
  const winnerName = winnerIdx !== null ? hud.players[winnerIdx].name : '';

  return (
    <StudioDialog
      open={isOpen}
      onClose={kind === 'frame_over' ? onNextFrame : onResume}
      title={
        kind === 'match_over'
          ? `${winnerName} Vô Địch Trận Đấu!`
          : `${winnerName} Thắng Ván Này!`
      }
      subtitle={hud.lastShotSummary || 'Tổng kết kết quả thi đấu'}
      icon={<Trophy className="w-4 h-4" />}
      maxWidthClass="max-w-md"
      closeAriaLabel="Đóng thông báo kết quả"
      footer={
        <>
          <button
            type="button"
            onClick={onReturnTitle}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/12 text-xs font-semibold text-stone-300 hover:text-white hover:bg-white/6 transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Trang Chủ</span>
          </button>
          {kind === 'frame_over' ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextFrame}
              className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] text-stone-950 text-xs font-bold shadow-[0_6px_20px_rgba(217,168,65,0.28)] cursor-pointer"
            >
              Đánh Ván Tiếp Theo
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRematch}
              className="px-5 py-2 rounded-lg bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] text-stone-950 text-xs font-bold shadow-[0_6px_20px_rgba(217,168,65,0.28)] cursor-pointer"
            >
              Tái Đấu Trận Mới
            </button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 font-mono-num">
        <div className="p-4 rounded-xl bg-[#101622] border border-white/8 text-center">
          <div className="text-[11px] text-stone-400">{hud.players[0].name}</div>
          <div className="font-display text-3xl font-bold text-white mt-1">
            {hud.players[0].framesWon} ván
          </div>
          <div className="text-[10px] text-amber-300 mt-1">
            High Run: {hud.players[0].highRun}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#101622] border border-white/8 text-center">
          <div className="text-[11px] text-stone-400">{hud.players[1].name}</div>
          <div className="font-display text-3xl font-bold text-white mt-1">
            {hud.players[1].framesWon} ván
          </div>
          <div className="text-[10px] text-sky-300 mt-1">
            High Run: {hud.players[1].highRun}
          </div>
        </div>
      </div>
    </StudioDialog>
  );
};
