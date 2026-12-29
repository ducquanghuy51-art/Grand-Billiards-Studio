import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Crosshair,
  FastForward,
  Hand,
  Pause,
  Play,
  Sparkles,
  User,
} from 'lucide-react';
import { HudSnapshot } from '../core/gameSession';

interface BroadcastHUDProps {
  hud: HudSnapshot;
  isPaused: boolean;
  onUseExtension: () => void;
  onDeclarePushOut: () => void;
  onConfirmBallInHand: () => void;
  onStartReplay: () => void;
  onStopReplay: () => void;
}

const MODE_BADGE_LABELS: Record<string, string> = {
  pool_8ball: '8-BALL WPA',
  pool_9ball: '9-BALL MATCHROOM',
  pool_10ball: '10-BALL PRO',
  carom_3cushion: 'CAROM 3 BĂNG',
  carom_libre: 'CAROM LIBRE',
  snooker_6red: 'SNOOKER 6 ĐỎ',
  snooker_15red: 'SNOOKER 15 ĐỎ',
  shot_lab: 'SHOT LAB',
};

const SHOT_CLOCK_MAX = 35;

export const BroadcastHUD: React.FC<BroadcastHUDProps> = ({
  hud,
  isPaused,
  onUseExtension,
  onDeclarePushOut,
  onConfirmBallInHand,
  onStartReplay,
  onStopReplay,
}) => {
  const { players, ruleState, config } = hud;
  const p0 = players[0];
  const p1 = players[1];
  const activeIdx = ruleState.activePlayer;
  const isCarom = config.mode === 'carom_3cushion' || config.mode === 'carom_libre';
  const isSnooker = config.mode === 'snooker_6red' || config.mode === 'snooker_15red';
  const is8Ball = config.mode === 'pool_8ball';
  const is9or10 = config.mode === 'pool_9ball' || config.mode === 'pool_10ball';
  const isShotLab = config.mode === 'shot_lab';

  const lowClock = config.shotClockEnabled && !isShotLab && hud.shotClockRemaining <= 5;
  const warnClock = config.shotClockEnabled && !isShotLab && hud.shotClockRemaining <= 12 && !lowClock;
  const clockRatio = Math.max(0, Math.min(1, hud.shotClockRemaining / SHOT_CLOCK_MAX));

  const renderPlayerTelemetry = (playerIdx: 0 | 1) => {
    const p = players[playerIdx];
    const alignEnd = playerIdx === 1;

    if (is8Ball) {
      const grp = p.group;
      if (!grp) {
        return (
          <div className={`flex items-center gap-1.5 ${alignEnd ? 'justify-end' : ''}`}>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-400">
              <span className="w-1.5 h-1.5 rounded-full bg-stone-500/70" />
              Bàn Mở
            </span>
          </div>
        );
      }
      const kind = grp === 'solids' ? 'solid' : 'stripe';
      const groupBalls = hud.ballsSummary.filter((b) => b.kind === kind);
      return (
        <div
          className={`flex items-center gap-1.5 ${alignEnd ? 'justify-end flex-row-reverse' : ''}`}
          aria-label={grp === 'solids' ? 'Bi trơn còn lại' : 'Bi sọc còn lại'}
        >
          <span className="text-[9.5px] font-semibold tracking-wide text-stone-400 whitespace-nowrap">
            {grp === 'solids' ? 'Trơn' : 'Sọc'}
          </span>
          <div className="flex items-center gap-1">
            {groupBalls.map((b) => (
              <span
                key={b.id}
                className={`relative w-3 h-3 rounded-full transition-opacity ${
                  b.pocketed
                    ? 'opacity-18 ring-1 ring-white/15'
                    : 'ring-1 ring-white/40 shadow-[inset_-1px_-1px_2px_rgba(0,0,0,0.6)]'
                }`}
                style={{
                  background:
                    b.kind === 'stripe'
                      ? `linear-gradient(180deg, #f8f4e8 24%, ${b.colorHex} 24%, ${b.colorHex} 76%, #f8f4e8 76%)`
                      : b.colorHex,
                }}
              >
                {!b.pocketed && (
                  <span className="absolute top-[2px] left-[2.5px] w-1 h-1 rounded-full bg-white/75" />
                )}
              </span>
            ))}
          </div>
        </div>
      );
    }

    if (isCarom) {
      const target = Math.max(1, ruleState.caromTargetPoints);
      const pct = Math.min(100, Math.round((p.frameScore / target) * 100));
      return (
        <div className={`flex items-center gap-2 ${alignEnd ? 'justify-end flex-row-reverse' : ''}`}>
          <div className="w-14 sm:w-20 h-1.5 rounded-full bg-white/10 overflow-hidden shrink-0">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: playerIdx === 0 ? '#f59e0b' : '#38bdf8',
              }}
            />
          </div>
          <span className="text-[10px] font-mono-num text-stone-300 whitespace-nowrap">
            <span className="text-stone-400">Series</span>{' '}
            <strong className="text-white">{p.currentRun}</strong>
            <span className="text-stone-600 mx-1">·</span>
            <span className="text-stone-400">HR</span>{' '}
            <strong className="text-amber-300">{p.highRun}</strong>
          </span>
        </div>
      );
    }

    if (isSnooker) {
      return (
        <div className={`flex items-center gap-2 text-[10px] font-mono-num ${alignEnd ? 'justify-end' : ''}`}>
          <span className="text-stone-400">
            Break <strong className="text-amber-300">{p.currentRun}</strong>
          </span>
          <span className="text-stone-600">·</span>
          <span className="text-stone-400">
            Cao nhất <strong className="text-stone-200">{p.highRun}</strong>
          </span>
        </div>
      );
    }

    if (is9or10) {
      return (
        <div className={`flex items-center gap-1 ${alignEnd ? 'justify-end' : ''}`}>
          {Array.from({ length: Math.min(ruleState.raceTo, 7) }).map((_, i) => {
            const won = i < p.framesWon;
            return (
              <span
                key={i}
                className={`w-2 h-2 rotate-45 rounded-[1px] border ${
                  won
                    ? playerIdx === 0
                      ? 'bg-amber-400 border-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.65)]'
                      : 'bg-sky-400 border-sky-300 shadow-[0_0_6px_rgba(56,189,248,0.65)]'
                    : 'bg-white/6 border-white/15'
                }`}
              />
            );
          })}
        </div>
      );
    }

    return (
      <span className="text-[10px] text-stone-400">
        {playerIdx === 0 ? 'Luyện tập tự do' : 'Chế độ mô phỏng'}
      </span>
    );
  };

  const renderPlayerWing = (playerIdx: 0 | 1) => {
    const p = players[playerIdx];
    const isActive = activeIdx === playerIdx;
    const isRight = playerIdx === 1;
    const accent = playerIdx === 0 ? '#f59e0b' : '#38bdf8';

    return (
      <div
        className={`relative flex-1 min-w-0 flex items-center gap-2 sm:gap-3 px-2.5 sm:px-4 py-1.5 sm:py-2 overflow-hidden transition-colors ${
          isRight ? 'flex-row-reverse text-right' : 'text-left'
        }`}
        style={
          isActive
            ? {
                backgroundImage: isRight
                  ? 'linear-gradient(270deg, rgba(56, 189, 248, 0.14) 0%, rgba(56, 189, 248, 0.03) 60%, transparent 100%)'
                  : 'linear-gradient(90deg, rgba(245, 158, 11, 0.15) 0%, rgba(245, 158, 11, 0.03) 60%, transparent 100%)',
              }
            : undefined
        }
      >
        {/* Active-Player Luminous Bottom Edge Bar */}
        {isActive && (
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px]"
            style={{
              background: isRight
                ? 'linear-gradient(270deg, #38bdf8 0%, rgba(56,189,248,0.12) 100%)'
                : 'linear-gradient(90deg, #f59e0b 0%, rgba(245,158,11,0.12) 100%)',
            }}
          />
        )}

        {/* Bespoke Player Crest Medallion */}
        <div
          className={`relative w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 border transition-all ${
            isActive
              ? playerIdx === 0
                ? 'border-amber-400/80 bg-amber-400/15 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.28)]'
                : 'border-sky-400/80 bg-sky-400/15 text-sky-200 shadow-[0_0_14px_rgba(56,189,248,0.28)]'
              : 'border-white/12 bg-white/[0.04] text-stone-500'
          }`}
        >
          {p.isAI ? (
            <Cpu className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          ) : (
            <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          )}
          {/* Subtle active status jewel */}
          {isActive && (
            <span
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#090d16]"
              style={{ backgroundColor: accent }}
            />
          )}
        </div>

        {/* Name, Turn Badge & Live Ball / Break Telemetry */}
        <div className="min-w-0 flex-1">
          <div
            className={`flex items-center gap-1.5 min-w-0 ${
              isRight ? 'justify-end' : 'justify-start'
            }`}
          >
            {isRight && isActive && (
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-400/16 border border-sky-400/35 text-[9px] font-bold tracking-wider text-sky-200 whitespace-nowrap shrink-0">
                <Play className="w-2 h-2 fill-current" />
                LƯỢT ĐÁNH
              </span>
            )}
            <span
              className={`text-xs sm:text-sm font-bold tracking-tight truncate ${
                isActive ? 'text-white' : 'text-stone-400'
              }`}
            >
              {p.name}
            </span>
            {!isRight && isActive && (
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-400/16 border border-amber-400/35 text-[9px] font-bold tracking-wider text-amber-200 whitespace-nowrap shrink-0">
                <Play className="w-2 h-2 fill-current" />
                LƯỢT ĐÁNH
              </span>
            )}
          </div>
          <div className="hidden sm:block mt-1">{renderPlayerTelemetry(playerIdx)}</div>
        </div>
      </div>
    );
  };

  const ballInHandZoneText =
    ruleState.ballInHandZone === 'baulk_d'
      ? 'Trong cung chữ D'
      : ruleState.ballInHandZone === 'kitchen'
        ? 'Sau vạch đầu bàn'
        : 'Tự do trên mặt bàn';

  return (
    <div className="fixed inset-x-0 top-0 z-20 pointer-events-none safe-top safe-left safe-right px-2 sm:px-4 pt-2">
      {/* =====================================================================
          1. FLAGSHIP CHAMPIONSHIP BROADCAST SCOREBOARD RIBBON
      ===================================================================== */}
      <div className="mx-auto max-w-4xl">
        <div
          className="relative w-full min-w-0 flex items-stretch rounded-xl border border-amber-300/18 shadow-[0_14px_40px_rgba(0,0,0,0.68)] overflow-hidden pointer-events-auto"
          style={{ backgroundColor: 'rgba(8, 12, 20, 0.94)' }}
        >
          {/* Top champagne metallic specular hairline */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/45 to-transparent" />

          {/* Left Wing: Player 1 */}
          {renderPlayerWing(0)}

          {/* Center Championship Score & Shot Clock Monolith */}
          <div
            className="relative flex flex-col justify-center px-2.5 sm:px-5 py-1.5 border-x border-white/10 shrink-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(19, 25, 38, 0.96) 0%, rgba(10, 14, 22, 0.98) 100%)',
            }}
          >
            <div className="flex items-center justify-center gap-2.5 sm:gap-4">
              {/* P1 Score */}
              <span
                className={`font-display text-2xl sm:text-[34px] font-bold font-mono-num leading-none ${
                  activeIdx === 0 ? 'text-amber-300' : 'text-white'
                }`}
              >
                {isSnooker || isCarom ? p0.frameScore : p0.framesWon}
              </span>

              {/* Mode Crest + Race / Shot Clock */}
              <div className="flex flex-col items-center">
                <span className="text-[8.5px] sm:text-[10px] font-bold tracking-[0.14em] text-amber-300/95 whitespace-nowrap leading-none">
                  {MODE_BADGE_LABELS[config.mode]}
                </span>
                {!isShotLab ? (
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="text-[9px] sm:text-[10px] text-stone-400 font-mono-num whitespace-nowrap leading-none">
                      {isSnooker || isCarom
                        ? `Ván ${p0.framesWon}-${p1.framesWon} (${ruleState.raceTo})`
                        : `Chạm ${ruleState.raceTo}`}
                    </span>
                    {config.shotClockEnabled && (
                      <span
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] sm:text-[10.5px] font-bold font-mono-num leading-none ${
                          lowClock
                            ? 'bg-red-500/20 text-red-300 border border-red-400/40'
                            : warnClock
                              ? 'bg-amber-500/18 text-amber-200 border border-amber-400/30'
                              : 'bg-white/6 text-stone-200 border border-white/10'
                        }`}
                        aria-label={`Đồng hồ bấm giờ ${hud.shotClockRemaining} giây`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {hud.shotClockRemaining}s
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-[9.5px] text-sky-300/90 mt-1 whitespace-nowrap leading-none">
                    Phòng Tập Tự Do
                  </span>
                )}
              </div>

              {/* P2 Score */}
              <span
                className={`font-display text-2xl sm:text-[34px] font-bold font-mono-num leading-none ${
                  activeIdx === 1 ? 'text-sky-300' : 'text-white'
                }`}
              >
                {isSnooker || isCarom ? p1.frameScore : p1.framesWon}
              </span>
            </div>

            {/* Live Shot Clock Micro-Progress Bar along bottom edge of center monolith */}
            {config.shotClockEnabled && !isShotLab && (
              <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-white/8 overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${Math.round(clockRatio * 100)}%`,
                    backgroundColor: lowClock ? '#ef4444' : warnClock ? '#f59e0b' : '#34d399',
                  }}
                />
              </div>
            )}
          </div>

          {/* Right Wing: Player 2 */}
          {renderPlayerWing(1)}
        </div>
      </div>

      {/* =====================================================================
          2. LUXURY TACTICAL NOTIFICATION & ACTION STAGE
      ===================================================================== */}
      <div className="mx-auto max-w-4xl mt-2 flex flex-col items-center gap-1.5">
        {/* Compact Discipline Status Strip (Paused / 9-10 Ball Sequence / Carom 3-Cushion / Snooker / Call Pocket / Action Pills) */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {/* Paused Status Pill */}
          <AnimatePresence>
            {isPaused && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-400/55 text-[11px] font-bold tracking-wider text-amber-200 shadow-lg"
                style={{ backgroundColor: 'rgba(26, 20, 8, 0.95)' }}
              >
                <span className="w-4 h-4 rounded-full bg-amber-400/20 flex items-center justify-center">
                  <Pause className="w-2.5 h-2.5 text-amber-300" />
                </span>
                <span>ĐANG TẠM DỪNG</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 9-Ball / 10-Ball Realistic Shaded Ball Sequence */}
          {is9or10 && (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/12 shadow-lg"
              style={{ backgroundColor: 'rgba(9, 13, 21, 0.92)' }}
            >
              <span className="text-[10px] font-semibold text-stone-400 mr-0.5">Thứ tự</span>
              {hud.ballsSummary
                .filter((b) => b.id !== 'cue')
                .sort((a, b) => a.number - b.number)
                .map((b) => {
                  const isNext = hud.legalTargetIds.includes(b.id);
                  const darkBall = b.number === 8 || b.number === 2 || b.number === 4 || b.number === 7;
                  return (
                    <span
                      key={b.id}
                      className={`relative w-4 h-4 rounded-full inline-flex items-center justify-center text-[8.5px] font-bold font-mono-num transition-transform ${
                        b.pocketed
                          ? 'opacity-18 scale-90'
                          : isNext
                            ? 'ring-2 ring-amber-400 scale-110 shadow-[0_0_10px_rgba(251,191,36,0.65)]'
                            : 'ring-1 ring-white/20'
                      }`}
                      style={{
                        backgroundColor: b.number === 8 ? '#1c2028' : b.colorHex,
                        color: darkBall ? '#ffffff' : '#111317',
                      }}
                    >
                      {b.number}
                    </span>
                  );
                })}
            </div>
          )}

          {/* Carom 3-Cushion Illuminated Diamond Stepper */}
          {config.mode === 'carom_3cushion' && (
            <div
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1 rounded-full border border-amber-400/30 shadow-lg"
              style={{ backgroundColor: 'rgba(10, 15, 24, 0.93)' }}
            >
              {[1, 2, 3].map((step) => {
                const reached = hud.liveCushionCount >= step;
                return (
                  <React.Fragment key={step}>
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-mono-num font-bold transition-colors ${
                        reached ? 'text-amber-300' : 'text-stone-500'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rotate-45 rounded-[1px] border ${
                          reached
                            ? 'bg-amber-400 border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                            : 'bg-white/8 border-white/20'
                        }`}
                      />
                      <span>Băng {step}</span>
                    </span>
                    {step < 3 && (
                      <span
                        className={`w-3 h-px ${
                          hud.liveCushionCount >= step ? 'bg-amber-400/60' : 'bg-white/12'
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
              <span className="w-3 h-px bg-white/12" />
              <span
                className={`text-[10.5px] font-mono-num font-bold ${
                  hud.liveCushionCount >= 3 ? 'text-emerald-300' : 'text-stone-400'
                }`}
              >
                {hud.liveCushionCount >= 3 ? 'ĐỦ 3 BĂNG!' : 'GHI ĐIỂM'}
              </span>
            </div>
          )}

          {/* Snooker Glossy Sphere Target Readout */}
          {isSnooker && (
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/12 shadow-lg text-[11px]"
              style={{ backgroundColor: 'rgba(9, 13, 21, 0.92)' }}
            >
              <span
                className="w-3.5 h-3.5 rounded-full ring-1 ring-white/35 shadow-inner shrink-0"
                style={{
                  background: ruleState.snookerFreeBall
                    ? 'radial-gradient(circle at 32% 28%, #fef08a 0%, #eab308 75%)'
                    : ruleState.snookerTarget === 'red'
                      ? 'radial-gradient(circle at 32% 28%, #f87171 0%, #b91c1c 78%)'
                      : 'conic-gradient(#eab308, #16a34a, #2563eb, #f472b6, #18181b, #eab308)',
                }}
              />
              <span className="text-stone-400">Mục tiêu:</span>
              <span className="font-bold text-amber-200">
                {ruleState.snookerFreeBall
                  ? 'FREE BALL (Chọn tự do)'
                  : ruleState.snookerTarget === 'red'
                    ? `Bi Đỏ (Còn ${hud.ballsSummary.filter((b) => !b.pocketed && b.kind === 'snooker_red').length})`
                    : ruleState.snookerTarget === 'color'
                      ? 'Bi Màu (2–7đ)'
                      : `Dọn Bi Màu (${ruleState.snookerNextColorNumber}đ)`}
              </span>
            </div>
          )}

          {/* Sculpted Call Pocket Tactical Badge */}
          {ruleState.callPocketRequired &&
            hud.phase === 'aiming' &&
            (is8Ball || config.mode === 'pool_10ball') && (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border shadow-lg text-[11px] font-medium transition-colors ${
                  ruleState.calledPocketId !== null
                    ? 'border-emerald-400/45 text-emerald-200'
                    : 'border-amber-400/35 text-amber-200'
                }`}
                style={{
                  backgroundColor:
                    ruleState.calledPocketId !== null
                      ? 'rgba(8, 22, 16, 0.93)'
                      : 'rgba(20, 16, 8, 0.93)',
                }}
              >
                {ruleState.calledPocketId !== null ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-stone-300">Lỗ đã chọn:</span>
                    <strong className="text-emerald-200">
                      {hud.table.pockets[ruleState.calledPocketId]?.label}
                    </strong>
                  </>
                ) : (
                  <>
                    <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Chạm vào lỗ trên bàn để chỉ lỗ</span>
                  </>
                )}
              </div>
            )}

          {/* Shot Clock Extension +30s Pill */}
          {config.shotClockEnabled &&
            !isShotLab &&
            hud.phase === 'aiming' &&
            !players[activeIdx].isAI &&
            players[activeIdx].extensionAvailable &&
            hud.shotClockRemaining <= 15 && (
              <button
                type="button"
                onClick={onUseExtension}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#e8bf60] to-[#c99531] hover:from-[#efc970] hover:to-[#d4a03a] px-3.5 py-1 text-[11px] font-bold text-stone-950 shadow-[0_6px_18px_rgba(217,168,65,0.35)] transition-all cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Gia hạn +30s</span>
              </button>
            )}

          {/* 9-Ball Push-Out Pill */}
          {ruleState.pushOutAvailable && hud.phase === 'aiming' && !players[activeIdx].isAI && (
            <button
              type="button"
              onClick={onDeclarePushOut}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-sky-400/50 bg-[#0b1b2e]/95 hover:bg-[#122a45] px-3.5 py-1 text-[11px] font-semibold text-sky-200 shadow-lg transition-colors cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5 text-sky-300" />
              <span>Đẩy Push-Out</span>
            </button>
          )}

          {/* Slow-Mo 0.35x Replay Pill */}
          {hud.phase === 'replay' ? (
            <button
              type="button"
              onClick={onStopReplay}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-red-400/55 bg-[#240e12]/95 hover:bg-[#34141a] px-3.5 py-1 text-[11px] font-bold text-red-200 shadow-lg cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-red-400" />
              <span>QUAY CHẬM 0.35x ({Math.round(hud.replayProgress * 100)}%) · Thoát</span>
            </button>
          ) : (
            hud.isDramaticShotAvailable &&
            hud.canReplayLastShot &&
            hud.phase === 'aiming' && (
              <button
                type="button"
                onClick={onStartReplay}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-[#1c1609]/95 hover:bg-[#2a200d] px-3.5 py-1 text-[11px] font-semibold text-amber-200 shadow-lg transition-colors cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current text-amber-300" />
                <span>Xem lại Quay Chậm 0.35x</span>
              </button>
            )
          )}
        </div>

        {/* ===================================================================
            SHOWPIECE BALL-IN-HAND LUXURY COMMAND BANNER ("Kéo đặt Bi Cái")
        =================================================================== */}
        <AnimatePresence>
          {hud.phase === 'ball_in_hand' && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative pointer-events-auto flex items-center gap-2 sm:gap-3.5 rounded-2xl border border-emerald-400/45 pl-2 sm:pl-3.5 pr-1.5 sm:pr-2 py-1.5 sm:py-2 shadow-[0_18px_46px_rgba(0,0,0,0.72),0_0_28px_rgba(16,185,129,0.16)] overflow-hidden max-w-[calc(100vw-116px)] sm:max-w-[90vw]"
              style={{
                background:
                  'linear-gradient(135deg, rgba(8, 22, 18, 0.96) 0%, rgba(9, 14, 22, 0.96) 100%)',
              }}
            >
              {/* Top emerald luminous specular line */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300/75 to-transparent" />

              {/* Sculpted Cue-Ball Placement Medallion */}
              <div className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-xl border border-emerald-400/35 bg-emerald-500/12 flex items-center justify-center shrink-0">
                <span
                  className="w-4.5 h-4.5 sm:w-6 sm:h-6 rounded-full shadow-md ring-1 ring-emerald-300/60 flex items-center justify-center"
                  style={{
                    background:
                      'radial-gradient(circle at 34% 28%, #ffffff 0%, #ede6d6 68%, #b3a790 100%)',
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600/90" />
                </span>
                <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-emerald-500 text-stone-950 flex items-center justify-center shadow">
                  <Hand className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
                </span>
              </div>

              {/* Crisp 2-Tier Instruction Copy */}
              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[11px] sm:text-sm font-bold tracking-wider text-emerald-200 truncate">
                    <span className="sm:hidden">ĐẶT BI CÁI</span>
                    <span className="hidden sm:inline">ĐẶT BI CÁI TRONG TAY</span>
                  </span>
                  <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-emerald-400/14 border border-emerald-400/30 text-[9.5px] font-semibold text-emerald-300 whitespace-nowrap">
                    {ballInHandZoneText}
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-stone-300 leading-tight mt-0.5 truncate">
                  <span className="sm:hidden">Kéo bi trắng trên bàn</span>
                  <span className="hidden sm:inline">
                    Kéo bi trắng trực tiếp trên bàn ({ballInHandZoneText.toLowerCase()}) rồi xác nhận
                  </span>
                </p>
              </div>

              {/* Tactile Confirmation CTA */}
              <button
                type="button"
                onClick={onConfirmBallInHand}
                className="inline-flex items-center gap-1 sm:gap-1.5 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 hover:from-emerald-300 hover:to-emerald-500 text-stone-950 px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold shadow-[0_6px_18px_rgba(16,185,129,0.38)] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-300"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                <span>Xác Nhận</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ===================================================================
            CINEMATIC CHAMPIONSHIP CALLOUT CHIRON BANNER
        =================================================================== */}
        <AnimatePresence mode="wait">
          {hud.lastCallout && hud.phase !== 'shooting' && (
            <motion.div
              key={hud.lastCallout}
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full border border-amber-300/40 shadow-[0_12px_32px_rgba(0,0,0,0.65)] overflow-hidden max-w-[calc(100vw-116px)] sm:max-w-[80vw]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(14, 12, 8, 0.94) 0%, rgba(28, 21, 9, 0.96) 50%, rgba(14, 12, 8, 0.94) 100%)',
              }}
            >
              <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/75 to-transparent" />
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-display text-[11px] sm:text-sm font-bold tracking-[0.06em] sm:tracking-[0.08em] text-amber-100 truncate">
                {hud.lastCallout}
              </span>
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
