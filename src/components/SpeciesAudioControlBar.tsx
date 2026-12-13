import React, { useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  RotateCw,
  Loader2,
  Volume2
} from 'lucide-react';
import { Language } from '../types';
import type { AiSpeechSpeed, AiVoiceSnapshot } from '../services/aiVoicePlayer';

interface SpeciesAudioControlBarProps {
  speciesId: string;
  currentLang: Language;
  voiceSnap: AiVoiceSnapshot;
  onPlayStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSeekBy: (deltaSec: number) => void;
  onSeekTo: (targetSec: number) => void;
  onChangeSpeed: (speed: AiSpeechSpeed) => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

const SPEED_CYCLE: AiSpeechSpeed[] = [0.85, 1, 1.15];

/**
 * Ultra-slim, minimal media control bar docked cleanly directly above the
 * Species Detail bottom navigation bar (and safely above the AdMob banner + Android nav bar).
 * Provides Play / Pause / Resume, Stop, Back 10s, Forward 10s, interactive progress scrub,
 * and 1-tap natural speed control in a compact ~42px footprint.
 */
export const SpeciesAudioControlBar: React.FC<SpeciesAudioControlBarProps> = ({
  speciesId,
  currentLang,
  voiceSnap,
  onPlayStart,
  onPause,
  onResume,
  onStop,
  onSeekBy,
  onSeekTo,
  onChangeSpeed
}) => {
  const [dragSec, setDragSec] = useState<number | null>(null);
  const isDraggingRef = useRef(false);
  const latestDragSecRef = useRef<number | null>(null);

  const normalizedSpeciesId = (speciesId || '').trim().toLowerCase();
  const normalizedActiveId = (voiceSnap.activeSpeciesId || '').trim().toLowerCase();
  const isThisSpecies =
    (normalizedActiveId !== '' && normalizedActiveId === normalizedSpeciesId) ||
    (voiceSnap.activeSpeciesId === null && voiceSnap.activeSnippetId !== null);

  const isPlaying = isThisSpecies && voiceSnap.status === 'playing';
  const isPaused = isThisSpecies && voiceSnap.status === 'paused';
  const isConnecting = isThisSpecies && voiceSnap.status === 'connecting';
  const isActive = isPlaying || isPaused || isConnecting;

  const liveSec = isActive ? Math.max(0, voiceSnap.currentTimeSec || 0) : 0;
  const durationSec = isActive ? Math.max(0, voiceSnap.durationSec || 0) : 0;
  const displayedSec = dragSec !== null ? dragSec : liveSec;
  const canStepSeek = isPlaying || isPaused;
  const canScrub = canStepSeek && durationSec > 0;

  const handlePrimaryPlayPause = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isPlaying) {
      onPause();
    } else if (isPaused) {
      onResume();
    } else if (isConnecting) {
      onStop();
    } else {
      onPlayStart();
    }
  };

  const handleCycleSpeed = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const idx = SPEED_CYCLE.indexOf(voiceSnap.speechRateMultiplier);
    const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    onChangeSpeed(next);
  };

  const beginDrag = () => {
    if (!canScrub) return;
    isDraggingRef.current = true;
  };

  const commitDrag = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const target = latestDragSecRef.current;
    latestDragSecRef.current = null;
    setDragSec(null);
    if (target !== null && Number.isFinite(target)) {
      onSeekTo(target);
    }
  };

  const statusText = isConnecting
    ? currentLang === 'mr'
      ? 'तयार होत आहे...'
      : currentLang === 'hi'
      ? 'तैयार हो रहा है...'
      : 'Loading...'
    : isActive
    ? durationSec > 0
      ? `${formatClock(displayedSec)} / ${formatClock(durationSec)}`
      : formatClock(displayedSec)
    : currentLang === 'mr'
    ? 'आवाज गाइड'
    : currentLang === 'hi'
    ? 'ऑडियो गाइड'
    : 'Voice Guide';

  const speedLabel =
    voiceSnap.speechRateMultiplier === 1 ? '1x' : `${voiceSnap.speechRateMultiplier}x`;

  return (
    <div
      role="region"
      aria-label={
        currentLang === 'mr'
          ? 'ऑडिओ नियंत्रण पट्टी'
          : currentLang === 'hi'
          ? 'ऑडियो नियंत्रण पट्टी'
          : 'Audio playback controls'
      }
      className="slim-audio-bar print:hidden w-full bg-[#072016]/96 border-t border-emerald-400/20 shadow-[0_-2px_10px_rgba(0,0,0,0.32)]"
    >
      {/* Interactive ultra-slim progress scrubber along the top edge */}
      <div className="w-full px-0 leading-none flex items-center">
        <input
          type="range"
          min={0}
          max={durationSec > 0 ? Math.ceil(durationSec * 10) / 10 : 100}
          step={0.5}
          value={durationSec > 0 ? Math.min(durationSec, Math.max(0, displayedSec)) : 0}
          disabled={!canScrub}
          onPointerDown={beginDrag}
          onTouchStart={beginDrag}
          onPointerUp={commitDrag}
          onPointerCancel={commitDrag}
          onTouchEnd={commitDrag}
          onTouchCancel={commitDrag}
          onChange={(e) => {
            const val = parseFloat(e.target.value);
            if (!Number.isFinite(val)) return;
            if (isDraggingRef.current) {
              latestDragSecRef.current = val;
              setDragSec(val);
            } else {
              onSeekTo(val);
            }
          }}
          aria-label={
            currentLang === 'mr'
              ? 'ऑडिओ प्रगती'
              : currentLang === 'hi'
              ? 'ऑडियो प्रगति'
              : 'Audio progress'
          }
          className="slim-audio-range w-full block cursor-pointer disabled:cursor-default"
        />
      </div>

      {/* Compact single-row transport bar (minimal vertical space) */}
      <div className="w-full max-w-4xl mx-auto h-[38px] px-2.5 sm:px-4 flex items-center justify-between gap-2">
        {/* Left: Status dot + live elapsed/duration time */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isPlaying
                ? 'bg-emerald-400 animate-pulse'
                : isPaused
                ? 'bg-amber-300'
                : isConnecting
                ? 'bg-sky-300 animate-pulse'
                : 'bg-emerald-400/45'
            }`}
          />
          {!isActive && <Volume2 className="w-3.5 h-3.5 text-emerald-300/80 shrink-0" />}
          <span className="text-[11px] font-semibold tracking-tight text-emerald-100/90 tabular-nums truncate">
            {statusText}
          </span>
        </div>

        {/* Center: Compact media transport cluster (-10s | Play/Pause | +10s | Stop) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Back 10 seconds */}
          <button
            type="button"
            disabled={!canStepSeek}
            onClick={(e) => {
              e.stopPropagation();
              onSeekBy(-10);
            }}
            aria-label={
              currentLang === 'mr'
                ? '१० सेकंद मागे'
                : currentLang === 'hi'
                ? '10 सेकंड पीछे'
                : 'Back 10 seconds'
            }
            title={
              currentLang === 'mr'
                ? '१० सेकंद मागे'
                : currentLang === 'hi'
                ? '10 सेकंड पीछे'
                : 'Back 10s'
            }
            className="h-7 px-1.5 rounded-lg inline-flex items-center justify-center gap-0.5 text-emerald-100 hover:bg-white/10 active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-transform cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[10px] font-bold tabular-nums leading-none">10</span>
          </button>

          {/* Primary Play / Pause button */}
          <button
            type="button"
            onClick={handlePrimaryPlayPause}
            aria-label={
              isPlaying
                ? currentLang === 'mr'
                  ? 'थांबवा (पॉझ)'
                  : currentLang === 'hi'
                  ? 'रोकें (पॉज़)'
                  : 'Pause'
                : isPaused
                ? currentLang === 'mr'
                  ? 'पुन्हा सुरू करा'
                  : currentLang === 'hi'
                  ? 'फिर से चलाएँ'
                  : 'Resume'
                : currentLang === 'mr'
                ? 'ऐका'
                : currentLang === 'hi'
                ? 'सुनें'
                : 'Play'
            }
            className={`h-8 w-8 rounded-full inline-flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer shrink-0 ${
              isPlaying
                ? 'bg-emerald-400 text-[#041B0F]'
                : isPaused
                ? 'bg-amber-300 text-[#1A1202]'
                : 'bg-emerald-500/90 hover:bg-emerald-400 text-[#041B0F]'
            }`}
          >
            {isConnecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-[0.5px]" />
            )}
          </button>

          {/* Forward 10 seconds */}
          <button
            type="button"
            disabled={!canStepSeek}
            onClick={(e) => {
              e.stopPropagation();
              onSeekBy(10);
            }}
            aria-label={
              currentLang === 'mr'
                ? '१० सेकंद पुढे'
                : currentLang === 'hi'
                ? '10 सेकंड आगे'
                : 'Forward 10 seconds'
            }
            title={
              currentLang === 'mr'
                ? '१० सेकंद पुढे'
                : currentLang === 'hi'
                ? '10 सेकंड आगे'
                : 'Forward 10s'
            }
            className="h-7 px-1.5 rounded-lg inline-flex items-center justify-center gap-0.5 text-emerald-100 hover:bg-white/10 active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-transform cursor-pointer"
          >
            <span className="text-[10px] font-bold tabular-nums leading-none">10</span>
            <RotateCw className="w-3.5 h-3.5 shrink-0" />
          </button>

          {/* Stop button */}
          <button
            type="button"
            disabled={!isActive}
            onClick={(e) => {
              e.stopPropagation();
              onStop();
            }}
            aria-label={
              currentLang === 'mr'
                ? 'पूर्ण थांबवा'
                : currentLang === 'hi'
                ? 'बंद करें'
                : 'Stop'
            }
            title={
              currentLang === 'mr'
                ? 'पूर्ण थांबवा'
                : currentLang === 'hi'
                ? 'बंद करें'
                : 'Stop'
            }
            className={`h-7 w-7 rounded-lg inline-flex items-center justify-center active:scale-95 transition-transform cursor-pointer disabled:opacity-35 disabled:pointer-events-none ${
              isActive
                ? 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/35 border border-rose-400/30'
                : 'text-emerald-100/60'
            }`}
          >
            <Square className="w-3 h-3 fill-current" />
          </button>
        </div>

        {/* Right: Minimal 1-tap Speed cycle (0.85x / 1x / 1.15x) */}
        <div className="flex items-center justify-end flex-1 min-w-0">
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={
              currentLang === 'mr'
                ? 'बोलण्याचा वेग बदला'
                : currentLang === 'hi'
                ? 'बोलने की गति बदलें'
                : 'Change playback speed'
            }
            className="h-6 px-2 rounded-md bg-white/8 hover:bg-white/16 border border-white/14 text-[11px] font-bold text-emerald-200 tabular-nums active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            {speedLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
