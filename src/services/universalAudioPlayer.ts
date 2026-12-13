/**
 * UniversalAudioPlayer — Cross-Device Android WebView & Web Audio / TTS Engine
 *
 * Engineered for 100% reliable pronunciation & voice guide playback across ALL Android devices,
 * including older tablets like Samsung Galaxy Tab A7 Lite (SM-T220, Android 11–13 WebView)
 * as well as modern Android 14/15/16 phones and desktop browsers.
 *
 * Architecture:
 *  0. Synchronous User-Gesture Unlock:
 *     Single global reusable `window.__appAudio` (HTMLAudioElement) + `AudioContext` unlocked
 *     synchronously on first touchstart/pointerdown/click AND before every async play call.
 *  1. Tier 1 — Offline Cached Audio (Capacitor.convertFileSrc URI / IndexedDB FileReader Data URL /
 *     Bundled APK MP3/WAV). Automatically skips unsupported codecs (.ogg/.opus) on older WebViews.
 *  2. Tier 2 — Online HTTPS MP3 Stream Fallback (universal audio/mpeg over https:// when online
 *     & offline clip missing/unplayable; auto-caches locally for future offline use).
 *  3. Tier 3 — Smart Cross-Device TTS Fallback (safe runtime Capacitor TextToSpeech bridge +
 *     window.speechSynthesis with 500ms voiceschanged wait, mr-IN -> hi-IN -> en-IN -> voices[0]
 *     priority, cancel()-before-speak queue flush, rate=0.9, volume=1.0).
 *  4. Never Fails Silently:
 *     Emits localized, actionable error guidance if all 3 tiers fail (e.g. muted volume or
 *     missing offline TTS data), and provides a full Settings "Test Audio / ऑडिओ तपासा" diagnostic.
 */

import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Language } from '../types';
import {
  getOfflineVoiceClip,
  saveOfflineVoiceClip,
  hasOfflineVoiceClip,
  hydrateOfflineVoiceKeyIndex,
  isOfflineVoiceKeyIndexHydrated,
  hasOfflineVoiceClipSync,
  clearOfflineVoiceKeyIndex
} from './offlineVoiceVault';
import {
  NATIVE_MEDIA_UPDATED_EVENT,
  readNativeAudioFileBytes,
  getNativeAudioWebViewSrc,
  hasNativeAudioFileSync
} from './nativeStorage';
import { fetchCommunitySpeciesAudio } from './communitySpeciesAudio';
import { getAudioPackZipUrl, isStandaloneApkMode } from '../config/offlineMediaConfig';
import {
  AI_VOICE_PCM_SAMPLE_RATE,
  getWavAudioFormat,
  pcm16ToWavBytes,
  uint8ArrayToBase64,
  wavOrPcmToRawPcm
} from '../utils/wavAudioHelper';
import {
  formatTextForNarration,
  splitIntoFluentParagraphChunks,
  type MelodicPhrase
} from '../utils/botanicalSpeechHelper';
import {
  evaluateDeviceTtsQuality,
  isLegacyRoboticVoiceName,
  type TtsQualityBlockReason
} from '../utils/mobileTtsGuide';
import { forestSoundscape } from './forestSoundscape';

export type AiVoicePersona = 'Kore' | 'Puck' | 'Charon';
export type AiVoiceStatus = 'idle' | 'connecting' | 'playing' | 'paused' | 'awaiting_gesture';
export type AiVoiceEngine = 'ai_stream' | 'offline_ai_vault' | 'offline_speech' | null;
export type AiSpeechSpeed = 0.85 | 1 | 1.15;
export type AiBriefingMode = 'full' | 'quick';

export interface TtsQualityBlockInfo {
  reason: TtsQualityBlockReason;
  lang: Language;
  detectedEngineLabel: string;
  googleTtsInstalled: boolean;
  needsPlayStoreInstall: boolean;
  needsEngineSwitch: boolean;
  waitingForInstallResume: boolean;
}

export interface AiVoiceSnapshot {
  status: AiVoiceStatus;
  activeSpeciesId: string | null;
  activeSnippetId: string | null;
  activeParagraphIndex: number;
  engine: AiVoiceEngine;
  voicePersona: AiVoicePersona;
  autoPlayEnabled: boolean;
  speechRateMultiplier: AiSpeechSpeed;
  briefingMode: AiBriefingMode;
  isCurrentSavedOffline: boolean;
  quotaLimited: boolean;
  errorMessage: string | null;
  ttsQualityBlock: TtsQualityBlockInfo | null;
  currentTimeSec: number;
  durationSec: number;
  canSeek: boolean;
}

export interface AudioDiagnosticReport {
  mp3EngineOk: boolean;
  mp3DetailMr: string;
  mp3DetailHi: string;
  mp3DetailEn: string;
  ttsEngineOk: boolean;
  ttsQualityBlocked?: boolean;
  ttsBlockReason?: TtsQualityBlockReason | null;
  activeEngineLabel: string;
  activeVoiceLabel: string;
  detectedVoiceCount: number;
  hasMarathiVoice: boolean;
  hasHindiVoice: boolean;
  hasEnglishVoice: boolean;
  offlinePackSource: 'extracted_pack' | 'bundled_audio' | 'online_mp3' | 'tts_only';
  summaryMr: string;
  summaryHi: string;
  summaryEn: string;
}

type Listener = (snapshot: AiVoiceSnapshot) => void;

interface NativeTtsVoice {
  voiceURI?: string;
  name?: string;
  lang?: string;
  localService?: boolean;
}

interface RuntimeCapacitorTtsPlugin {
  speak: (options: {
    text: string;
    lang?: string;
    rate?: number;
    pitch?: number;
    volume?: number;
    category?: string;
    voice?: number;
  }) => Promise<void>;
  stop: () => Promise<void>;
  getSupportedVoices?: () => Promise<{ voices?: NativeTtsVoice[] }>;
}

declare global {
  interface Window {
    __appAudio?: HTMLAudioElement;
    __appAudioContext?: AudioContext;
  }
}

const AUTO_PLAY_KEY = 'pench_auto_voice_guide_v1';
const VOICE_PERSONA_KEY = 'pench_ai_voice_persona_v1';
const SPEECH_SPEED_KEY = 'pench_voice_speed_mult_v1';
const BRIEFING_MODE_KEY = 'pench_voice_briefing_mode_v1';
const PCM_SAMPLE_RATE = AI_VOICE_PCM_SAMPLE_RATE;
const FAVOURITE_VOICE: AiVoicePersona = 'Kore';
// Calibrated natural human documentary speed (~0.92x on recorded/streamed Kore audio at 1x)
const NATURAL_AUDIO_BASE_RATE = 0.92;
// Keep FileReader data: URLs safely below Chromium/Android WebView's 2MB kMaxURLChars limit
const MAX_SAFE_DATA_URL_BINARY_BYTES = 1_250_000;
const AUDIO_MISS_TTL_MS = 5 * 60 * 1000;

// Pure zero-amplitude 20-sample silent PCM WAV data URI used strictly to prime window.__appAudio on first user gesture (zero click/pop)
const SILENT_WAV_DATA_URI = `data:audio/wav;base64,${uint8ArrayToBase64(
  pcm16ToWavBytes(new Uint8Array(40), 8000)
)}`;

function getLocalizedAudioError(lang: Language): string {
  if (lang === 'mr') {
    return 'आवाज सुरू होऊ शकला नाही — कृपया डिव्हाइसचा मीडिया व्हॉल्यूम तपासा किंवा सेटिंग्जमधून ऑफलाइन ऑडिओ पॅक / TTS आवाज डाउनलोड करा.';
  }
  if (lang === 'hi') {
    return 'ऑडियो नहीं चल सका — कृपया डिवाइस का मीडिया वॉल्यूम जांचें या सेटिंग्स से ऑफ़लाइन ऑडियो पैक / TTS आवाज़ डाउनलोड करें।';
  }
  return 'Audio could not play — please check your device media volume or download offline voice data / audio pack in Settings.';
}

/**
 * Compatibility fetch timeout using standard AbortController (works on Android 11/12 WebViews
 * where AbortSignal.timeout is unavailable).
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch {}
  }, timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Converts a Blob into a base64 Data URL via FileReader (`data:audio/mpeg;base64,...`)
 * so older Android WebViews (SM-T220) play offline audio without `blob:` or `file://` errors.
 */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('FileReader did not produce a valid data URL'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Generates a short, pleasant 220ms confirmation chime WAV Blob (440Hz + 660Hz soft envelope)
 * for the Settings "Test Audio / ऑडिओ तपासा" diagnostic without requiring external files.
 */
function createDiagnosticChimeWavBlob(): Blob {
  const sampleRate = 22050;
  const durationSec = 0.24;
  const numSamples = Math.floor(sampleRate * durationSec);
  const pcm = new Uint8Array(numSamples * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.sin(Math.PI * (i / numSamples));
    const sample =
      (Math.sin(2 * Math.PI * 523.25 * t) * 0.55 + Math.sin(2 * Math.PI * 659.25 * t) * 0.35) *
      env *
      0.32;
    view.setInt16(i * 2, Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), true);
  }
  const wav = pcm16ToWavBytes(pcm, sampleRate);
  return new Blob([wav.slice().buffer], { type: 'audio/wav' });
}

/**
 * Safely resolves the native Capacitor TextToSpeech bridge at runtime without crashing
 * if the plugin is absent or unavailable on web/older runtimes.
 */
function getSafeNativeTtsPlugin(): RuntimeCapacitorTtsPlugin | null {
  try {
    if (!Capacitor.isNativePlatform()) return null;
  } catch {
    return null;
  }
  try {
    const winPlugin = (window as unknown as {
      Capacitor?: { Plugins?: { TextToSpeech?: RuntimeCapacitorTtsPlugin } };
    })?.Capacitor?.Plugins?.TextToSpeech;
    if (winPlugin && typeof winPlugin.speak === 'function') {
      return winPlugin;
    }
  } catch {}
  try {
    if (TextToSpeech && typeof TextToSpeech.speak === 'function') {
      return TextToSpeech as unknown as RuntimeCapacitorTtsPlugin;
    }
  } catch {}
  return null;
}

class UniversalAudioPlayerService {
  private audioCtx: AudioContext | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private htmlAudioUnlocked = false;
  private htmlAudioUnlocking = false;
  private htmlAudioPrimeToken = 0;
  private isHtmlAudioPlaying = false;
  private isHtmlAudioPaused = false;
  private activeObjectUrl: string | null = null;
  private abortController: AbortController | null = null;
  private offlinePauseTimer: ReturnType<typeof setTimeout> | null = null;
  private speechKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private ttsWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private progressTimer: ReturnType<typeof setInterval> | null = null;
  private nativeVoicesCache: NativeTtsVoice[] | null = null;
  private playbackToken = 0;
  private streamSessionId = 0;
  private nextStartTime = 0;
  private streamFinished = false;
  private activePcmPlayback: {
    kind: 'pcm' | 'decoded';
    pcm?: Uint8Array;
    streamChunks?: Uint8Array[];
    decoded?: AudioBuffer;
    sampleRate: number;
    speciesId: string | null;
    snippetId: string | null;
    engine: 'ai_stream' | 'offline_ai_vault';
    isSavedOffline: boolean;
    durationSec: number;
    startOffsetSec: number;
    ctxStartTime: number;
    playbackRate: number;
    isStreaming?: boolean;
    isPausedDuringStream?: boolean;
  } | null = null;
  private activeTtsSession: {
    mode: 'native' | 'web';
    speciesId: string | null;
    snippetId: string | null;
    lang: Language;
    isBotanicalName: boolean;
    chunks: MelodicPhrase[];
    chunkStartSecs: number[];
    totalDurationSec: number;
    currentChunkIdx: number;
    chunkStartedAtMs: number;
    pausedAtSec: number;
    nativeLocale?: string;
    nativeVoiceIndex?: number;
  } | null = null;
  private pcmMemoryCache = new Map<string, Uint8Array>();
  private bundledAudioMissCache = new Map<string, number>();
  private onlineMp3MissCache = new Map<string, number>();
  private livePreviewTtsCooldownUntil = 0;
  private bundledAudioAvailability: 'unknown' | 'available' | 'absent' = 'unknown';
  private githubRawAudioAvailability: 'unknown' | 'available' | 'absent' = 'unknown';
  private listeners = new Set<Listener>();
  private pendingReplayArgs: {
    speciesId: string;
    text: string;
    lang: Language;
    voiceName?: AiVoicePersona;
  } | null = null;
  private pendingAfterTtsUpgrade:
    | {
        kind: 'species';
        args: {
          speciesId: string;
          text: string;
          lang: Language;
          voiceName?: AiVoicePersona;
          isQuickMode?: boolean;
        };
      }
    | {
        kind: 'snippet';
        args: {
          snippetId: string;
          text: string;
          lang: Language;
          isBotanicalName?: boolean;
        };
      }
    | null = null;
  private ttsResumeRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private isCheckingTtsUpgrade = false;
  private gestureHookAttached = false;
  private activeLang: Language | null = null;
  private isNativeTtsSpeaking = false;
  private nativeStopPromise: Promise<void> | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private speechQueue: MelodicPhrase[] = [];
  private lastWebSpeechCancelAt = 0;

  private state: AiVoiceSnapshot = {
    status: 'idle',
    activeSpeciesId: null,
    activeSnippetId: null,
    activeParagraphIndex: -1,
    engine: null,
    voicePersona: this.readSavedPersona(),
    autoPlayEnabled: this.readSavedAutoPlay(),
    speechRateMultiplier: this.readSavedSpeechSpeed(),
    briefingMode: this.readSavedBriefingMode(),
    isCurrentSavedOffline: false,
    quotaLimited: false,
    errorMessage: null,
    ttsQualityBlock: null,
    currentTimeSec: 0,
    durationSec: 0,
    canSeek: false
  };

  constructor() {
    if (typeof window !== 'undefined') {
      // Pre-create the single reusable global HTMLAudioElement
      this.getSharedAudioElement();

      // Pre-warm IndexedDB Kore key index + device TTS voices so first tile click plays immediately
      void hydrateOfflineVoiceKeyIndex();
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices?.();
        } catch {}
      }

      const nativeTts = getSafeNativeTtsPlugin();
      if (nativeTts?.getSupportedVoices) {
        void nativeTts
          .getSupportedVoices()
          .then((res) => {
            if (Array.isArray(res?.voices)) {
              this.nativeVoicesCache = res.voices;
            }
          })
          .catch(() => {});
      }

      // Attach global first-interaction synchronous unlock listeners (critical for SM-T220 WebView)
      const firstGestureUnlock = () => {
        this.unlockAudio();
      };
      window.addEventListener('touchstart', firstGestureUnlock, { passive: true, capture: true, once: true });
      window.addEventListener('pointerdown', firstGestureUnlock, { passive: true, capture: true, once: true });
      window.addEventListener('click', firstGestureUnlock, { passive: true, capture: true, once: true });

      // Pre-probe bundled static Kore audio once on startup
      void this.probeBundledAudioAvailability();

      window.addEventListener(NATIVE_MEDIA_UPDATED_EVENT, (ev: Event) => {
        const detail = (ev as CustomEvent<{ kind?: string }>).detail;
        if (!detail?.kind || detail.kind === 'audio') {
          this.pcmMemoryCache.clear();
          this.bundledAudioMissCache.clear();
          this.onlineMp3MissCache.clear();
          this.bundledAudioAvailability = 'unknown';
          this.githubRawAudioAvailability = 'unknown';
          clearOfflineVoiceKeyIndex();
          void hydrateOfflineVoiceKeyIndex();
          void this.probeBundledAudioAvailability();
          if (this.state.ttsQualityBlock) {
            this.clearTtsQualityBlock();
          }
        }
      });

      // Native Android Activity.onResume hook (fires when user returns from Play Store / TTS Settings)
      window.__onPenchAndroidResume = () => {
        void this.handleReturnFromTtsUpgrade();
      };

      // Smart Auto-Pause when app is backgrounded or screen locks + Resume TTS re-check
      const handleAppBackground = () => {
        if (this.state.status === 'playing' || this.state.status === 'connecting') {
          this.stop();
        }
      };
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          handleAppBackground();
        } else {
          void this.handleReturnFromTtsUpgrade();
        }
      });
      window.addEventListener('pagehide', handleAppBackground);
    }
  }

  private getSharedAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!window.__appAudio) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.volume = 1.0;
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      window.__appAudio = audio;
    }
    return window.__appAudio;
  }

  private readSavedAutoPlay(): boolean {
    try {
      const raw = localStorage.getItem(AUTO_PLAY_KEY);
      if (raw === null) return true;
      return raw === 'true';
    } catch {
      return true;
    }
  }

  private readSavedSpeechSpeed(): AiSpeechSpeed {
    try {
      const raw = Number(localStorage.getItem(SPEECH_SPEED_KEY));
      if (raw === 0.85 || raw === 1 || raw === 1.15) return raw;
    } catch {}
    return 1;
  }

  private readSavedBriefingMode(): AiBriefingMode {
    try {
      const raw = localStorage.getItem(BRIEFING_MODE_KEY);
      if (raw === 'quick' || raw === 'full') return raw;
    } catch {}
    return 'full';
  }

  private readSavedPersona(): AiVoicePersona {
    try {
      localStorage.setItem(VOICE_PERSONA_KEY, FAVOURITE_VOICE);
    } catch {}
    return FAVOURITE_VOICE;
  }

  private emit() {
    const snap = { ...this.state };
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {}
    });
  }

  private setState(partial: Partial<AiVoiceSnapshot>) {
    const prevPlaying = this.state.status === 'playing';
    this.state = { ...this.state, ...partial };
    const nowPlaying = this.state.status === 'playing';
    if (prevPlaying !== nowPlaying) {
      forestSoundscape.setDucked(nowPlaying);
    }
    this.emit();
  }

  public getSnapshot(): AiVoiceSnapshot {
    return { ...this.state };
  }

  public clearError(): void {
    if (this.state.errorMessage || this.state.ttsQualityBlock) {
      this.pendingAfterTtsUpgrade = null;
      if (this.ttsResumeRetryTimer) {
        clearTimeout(this.ttsResumeRetryTimer);
        this.ttsResumeRetryTimer = null;
      }
      this.setState({ errorMessage: null, ttsQualityBlock: null });
    }
  }

  public clearTtsQualityBlock(): void {
    this.pendingAfterTtsUpgrade = null;
    if (this.ttsResumeRetryTimer) {
      clearTimeout(this.ttsResumeRetryTimer);
      this.ttsResumeRetryTimer = null;
    }
    if (this.state.ttsQualityBlock) {
      this.setState({ ttsQualityBlock: null });
    }
  }

  /**
   * Called right before opening Google Play Store (or Android TTS Settings) so that
   * when the user finishes installing/updating "Speech Recognition & Synthesis from Google"
   * and returns to the app, playback starts automatically.
   */
  public markAwaitingPlayStoreInstall(): void {
    if (!this.state.ttsQualityBlock) return;
    this.setState({
      ttsQualityBlock: {
        ...this.state.ttsQualityBlock,
        waitingForInstallResume: true
      }
    });
  }

  private async queryFreshDeviceVoices(): Promise<{
    nativeVoices: NativeTtsVoice[];
    webVoices: SpeechSynthesisVoice[];
  }> {
    this.nativeVoicesCache = null;
    const nativeTts = getSafeNativeTtsPlugin();
    let nativeVoices: NativeTtsVoice[] = [];
    if (nativeTts?.getSupportedVoices) {
      try {
        const res = await nativeTts.getSupportedVoices();
        if (Array.isArray(res?.voices)) {
          nativeVoices = res.voices;
          this.nativeVoicesCache = res.voices;
        }
      } catch {}
    }
    const webVoices = await this.waitForWebSpeechVoices(550);
    return { nativeVoices, webVoices };
  }

  private async replayPendingAfterTtsUpgrade(): Promise<void> {
    const pending = this.pendingAfterTtsUpgrade;
    this.pendingAfterTtsUpgrade = null;
    if (this.ttsResumeRetryTimer) {
      clearTimeout(this.ttsResumeRetryTimer);
      this.ttsResumeRetryTimer = null;
    }
    this.setState({ ttsQualityBlock: null, errorMessage: null });
    if (!pending) return;

    this.unlockAudio();
    if (pending.kind === 'species') {
      await this.speak(pending.args);
    } else {
      await this.speakSnippet(pending.args);
    }
  }

  /**
   * Re-checks TTS engine & voice quality after the user returns from Play Store / TTS Settings.
   * Automatically plays the pending sound as soon as Google Speech Services is installed & ready.
   */
  public async retryAfterTtsUpgrade(): Promise<boolean> {
    const block = this.state.ttsQualityBlock;
    if (!block) return false;
    const targetLang = block.lang;
    const isBotanical =
      this.pendingAfterTtsUpgrade?.kind === 'snippet' &&
      Boolean(this.pendingAfterTtsUpgrade.args.isBotanicalName);

    const { nativeVoices, webVoices } = await this.queryFreshDeviceVoices();
    const verdict = evaluateDeviceTtsQuality({
      lang: targetLang,
      isBotanicalName: isBotanical,
      nativeVoices,
      webVoices
    });

    if (verdict.allowed) {
      await this.replayPendingAfterTtsUpgrade();
      return true;
    }

    this.setState({
      ttsQualityBlock: {
        reason: verdict.reason || block.reason,
        lang: targetLang,
        detectedEngineLabel: verdict.detectedEngineLabel,
        googleTtsInstalled: verdict.googleTtsInstalled,
        needsPlayStoreInstall: verdict.needsPlayStoreInstall,
        needsEngineSwitch: verdict.needsEngineSwitch,
        waitingForInstallResume: block.waitingForInstallResume
      }
    });
    return false;
  }

  private async handleReturnFromTtsUpgrade(): Promise<void> {
    if (this.isCheckingTtsUpgrade) return;
    if (!this.state.ttsQualityBlock?.waitingForInstallResume) return;

    this.isCheckingTtsUpgrade = true;
    try {
      const ok = await this.retryAfterTtsUpgrade();
      if (!ok && this.state.ttsQualityBlock?.waitingForInstallResume) {
        // Android TTS service may take ~1s to rebind newly installed Google Speech Services voices
        if (this.ttsResumeRetryTimer) clearTimeout(this.ttsResumeRetryTimer);
        this.ttsResumeRetryTimer = setTimeout(() => {
          this.ttsResumeRetryTimer = null;
          if (this.state.ttsQualityBlock?.waitingForInstallResume) {
            void this.retryAfterTtsUpgrade();
          }
        }, 1300);
      }
    } finally {
      this.isCheckingTtsUpgrade = false;
    }
  }

  private getEffectiveAudioPlaybackRate(mult?: AiSpeechSpeed): number {
    const m = mult ?? this.state.speechRateMultiplier ?? 1;
    return Number(Math.max(0.72, Math.min(1.25, m * NATURAL_AUDIO_BASE_RATE)).toFixed(2));
  }

  private applyPreservesPitch(audio: HTMLAudioElement): void {
    try {
      const a = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      if ('preservesPitch' in a) a.preservesPitch = true;
      if ('webkitPreservesPitch' in a) a.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in a) a.mozPreservesPitch = true;
    } catch {}
  }

  private assemblePcmBytes(
    p: NonNullable<UniversalAudioPlayerService['activePcmPlayback']>
  ): Uint8Array {
    if (p.pcm && p.pcm.byteLength >= 200) {
      return p.pcm;
    }
    if (p.streamChunks && p.streamChunks.length > 0) {
      const totalLen = p.streamChunks.reduce((acc, c) => acc + c.byteLength, 0);
      if (totalLen >= 200) {
        const merged = new Uint8Array(totalLen);
        let off = 0;
        for (const c of p.streamChunks) {
          merged.set(c, off);
          off += c.byteLength;
        }
        return merged;
      }
    }
    return new Uint8Array(0);
  }

  private getLiveCurrentTimeSec(): number {
    const sharedAudio = this.getSharedAudioElement();
    if ((this.isHtmlAudioPlaying || this.isHtmlAudioPaused) && sharedAudio && sharedAudio.src) {
      return Number.isFinite(sharedAudio.currentTime) ? Math.max(0, sharedAudio.currentTime) : this.state.currentTimeSec;
    }
    if (this.activePcmPlayback) {
      const p = this.activePcmPlayback;
      if (this.state.status === 'playing' && this.audioCtx) {
        const elapsed = Math.max(
          0,
          p.startOffsetSec + Math.max(0, this.audioCtx.currentTime - p.ctxStartTime) * p.playbackRate
        );
        return p.durationSec > 0 ? Math.min(p.durationSec, elapsed) : elapsed;
      }
      return Math.max(0, p.startOffsetSec);
    }
    if (this.activeTtsSession) {
      const s = this.activeTtsSession;
      if (this.state.status === 'playing') {
        const chunkBase = s.chunkStartSecs[s.currentChunkIdx] ?? 0;
        const nextBase = s.chunkStartSecs[s.currentChunkIdx + 1] ?? s.totalDurationSec;
        const elapsedInChunk = Math.max(0, (Date.now() - s.chunkStartedAtMs) / 1000);
        return Math.min(Math.max(chunkBase, nextBase - 0.1), chunkBase + elapsedInChunk);
      }
      return Math.max(0, s.pausedAtSec);
    }
    return Math.max(0, this.state.currentTimeSec || 0);
  }

  private estimateTtsTimings(chunks: MelodicPhrase[], speedMult: number): {
    chunkStartSecs: number[];
    totalDurationSec: number;
  } {
    const charsPerSec = Math.max(8, 12.2 * Math.max(0.75, speedMult));
    const chunkStartSecs: number[] = [];
    let acc = 0;
    for (const c of chunks) {
      chunkStartSecs.push(acc);
      const estChunk = Math.max(1.6, (c.text?.length || 20) / charsPerSec + (c.pauseAfterMs || 0) / 1000);
      acc += estChunk;
    }
    return { chunkStartSecs, totalDurationSec: Math.max(1, acc) };
  }

  private stopProgressTracker(): void {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private startProgressTracker(): void {
    this.stopProgressTracker();
    if (typeof window === 'undefined') return;
    this.progressTimer = setInterval(() => {
      if (this.state.status !== 'playing') {
        this.stopProgressTracker();
        return;
      }

      // 1. HTMLAudioElement progress
      const sharedAudio = this.getSharedAudioElement();
      if (this.isHtmlAudioPlaying && sharedAudio && !sharedAudio.paused) {
        const cur = Number.isFinite(sharedAudio.currentTime) ? sharedAudio.currentTime : 0;
        const dur =
          Number.isFinite(sharedAudio.duration) && sharedAudio.duration > 0
            ? sharedAudio.duration
            : this.state.durationSec;
        if (Math.abs(cur - this.state.currentTimeSec) >= 0.15 || Math.abs(dur - this.state.durationSec) >= 0.25) {
          this.setState({ currentTimeSec: cur, durationSec: dur, canSeek: true });
        }
        return;
      }

      // 2. WebAudio PCM / Decoded AudioBuffer progress
      if (this.activePcmPlayback && this.audioCtx) {
        const p = this.activePcmPlayback;
        const elapsed = Math.max(
          0,
          p.startOffsetSec + Math.max(0, this.audioCtx.currentTime - p.ctxStartTime) * p.playbackRate
        );
        const clamped = p.durationSec > 0 ? Math.min(p.durationSec, elapsed) : elapsed;
        if (Math.abs(clamped - this.state.currentTimeSec) >= 0.15 || Math.abs(p.durationSec - this.state.durationSec) >= 0.25) {
          this.setState({ currentTimeSec: clamped, durationSec: p.durationSec, canSeek: p.durationSec > 0 });
        }
        return;
      }

      // 3. Tier 3 Native Android TTS / Web SpeechSynthesis estimated progress
      if (this.activeTtsSession) {
        const s = this.activeTtsSession;
        const chunkBase = s.chunkStartSecs[s.currentChunkIdx] ?? 0;
        const nextBase = s.chunkStartSecs[s.currentChunkIdx + 1] ?? s.totalDurationSec;
        const elapsedInChunk = Math.max(0, (Date.now() - s.chunkStartedAtMs) / 1000);
        const cur = Math.min(Math.max(chunkBase, nextBase - 0.15), chunkBase + elapsedInChunk);
        if (Math.abs(cur - this.state.currentTimeSec) >= 0.2) {
          this.setState({
            currentTimeSec: cur,
            durationSec: s.totalDurationSec,
            canSeek: s.chunks.length > 0
          });
        }
      }
    }, 250);
  }

  public setSpeechRateMultiplier(mult: AiSpeechSpeed) {
    const safe: AiSpeechSpeed = mult === 0.85 || mult === 1.15 ? mult : 1;
    try {
      localStorage.setItem(SPEECH_SPEED_KEY, String(safe));
    } catch {}
    const effectiveAudioRate = this.getEffectiveAudioPlaybackRate(safe);
    const wasPlaying = this.state.status === 'playing';
    this.setState({ speechRateMultiplier: safe });

    // 1. HTMLAudioElement: live pitch-preserved rate change
    const audio = this.getSharedAudioElement();
    if (audio && (this.isHtmlAudioPlaying || this.isHtmlAudioPaused)) {
      try {
        this.applyPreservesPitch(audio);
        audio.playbackRate = effectiveAudioRate;
      } catch {}
      return;
    }

    // 2. WebAudio PCM / DecodedBuffer: cleanly reschedule from live offset at new rate (zero gap/overlap)
    if (this.activePcmPlayback) {
      const p = this.activePcmPlayback;
      const liveSec = this.getLiveCurrentTimeSec();
      p.startOffsetSec = liveSec;
      p.playbackRate = effectiveAudioRate;
      if (wasPlaying) {
        this.seekTo(liveSec);
      }
      return;
    }

    // 3. Tier 3 TTS: recalculate timings and seamlessly restart current sentence at new speed
    if (this.activeTtsSession) {
      const s = this.activeTtsSession;
      const timings = this.estimateTtsTimings(s.chunks, safe);
      s.chunkStartSecs = timings.chunkStartSecs;
      s.totalDurationSec = timings.totalDurationSec;
      s.pausedAtSec = s.chunkStartSecs[s.currentChunkIdx] ?? 0;
      this.setState({ durationSec: s.totalDurationSec });
      if (wasPlaying) {
        this.seekTtsToChunk(s.currentChunkIdx, true);
      }
    }
  }

  public setBriefingMode(mode: AiBriefingMode) {
    const safe: AiBriefingMode = mode === 'quick' ? 'quick' : 'full';
    try {
      localStorage.setItem(BRIEFING_MODE_KEY, safe);
    } catch {}
    this.setState({ briefingMode: safe });
  }

  public isActiveFor(speciesId: string, lang: Language): boolean {
    return (
      this.state.activeSpeciesId === speciesId &&
      this.activeLang === lang &&
      (this.state.status === 'playing' ||
        this.state.status === 'paused' ||
        this.state.status === 'connecting')
    );
  }

  private stopActiveTtsOutputs(forceNativeStop = false): void {
    if (this.offlinePauseTimer) {
      clearTimeout(this.offlinePauseTimer);
      this.offlinePauseTimer = null;
    }
    if (this.speechKeepAliveTimer) {
      clearInterval(this.speechKeepAliveTimer);
      this.speechKeepAliveTimer = null;
    }
    if (this.ttsWatchdogTimer) {
      clearTimeout(this.ttsWatchdogTimer);
      this.ttsWatchdogTimer = null;
    }
    if (this.activeUtterance) {
      try {
        this.activeUtterance.onstart = null;
        this.activeUtterance.onend = null;
        this.activeUtterance.onerror = null;
      } catch {}
      this.activeUtterance = null;
    }
    const nativeTts = getSafeNativeTtsPlugin();
    if (nativeTts && (forceNativeStop || this.isNativeTtsSpeaking || this.activeTtsSession?.mode === 'native')) {
      this.isNativeTtsSpeaking = false;
      try {
        const stopTask = nativeTts
          .stop()
          .catch(() => {})
          .finally(() => {
            if (this.nativeStopPromise === stopTask) this.nativeStopPromise = null;
          });
        this.nativeStopPromise = stopTask;
      } catch {}
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        this.lastWebSpeechCancelAt = Date.now();
      } catch {}
    }
  }

  /**
   * Pauses active narration seamlessly across HTMLAudio, WebAudio PCM/Buffer (including mid-stream),
   * Capacitor Native Android TTS, and Web SpeechSynthesis without losing position.
   */
  public pause(): void {
    if (this.state.status !== 'playing') return;
    this.stopProgressTracker();

    // 1. HTMLAudioElement
    const sharedAudio = this.getSharedAudioElement();
    if (this.isHtmlAudioPlaying && sharedAudio) {
      this.isHtmlAudioPlaying = false;
      this.isHtmlAudioPaused = true;
      try {
        sharedAudio.pause();
      } catch {}
      const cur = Number.isFinite(sharedAudio.currentTime) ? sharedAudio.currentTime : this.state.currentTimeSec;
      const dur =
        Number.isFinite(sharedAudio.duration) && sharedAudio.duration > 0
          ? sharedAudio.duration
          : this.state.durationSec;
      this.setState({ status: 'paused', currentTimeSec: cur, durationSec: dur, canSeek: true });
      return;
    }

    // 2. WebAudio PCM / Decoded AudioBuffer (also works mid-stream while continuing to buffer!)
    if (this.activePcmPlayback) {
      const p = this.activePcmPlayback;
      const cur = this.getLiveCurrentTimeSec();
      p.startOffsetSec = cur;
      const assembled = this.assemblePcmBytes(p);
      if (assembled.byteLength >= 200) {
        p.pcm = assembled;
      }
      if (p.isStreaming) {
        p.isPausedDuringStream = true;
      }
      this.playbackToken += 1;
      this.activeSources.forEach((src) => {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {}
      });
      this.activeSources.clear();
      this.setState({
        status: 'paused',
        currentTimeSec: cur,
        durationSec: p.durationSec,
        canSeek: p.durationSec > 0 || Boolean(p.pcm && p.pcm.byteLength >= 200)
      });
      return;
    }

    // 3. Tier 3 TTS Session (Native Android or Web SpeechSynthesis)
    if (this.activeTtsSession) {
      const s = this.activeTtsSession;
      const cur = this.getLiveCurrentTimeSec();
      s.pausedAtSec = cur;
      this.playbackToken += 1;
      this.stopActiveTtsOutputs(s.mode === 'native');
      this.setState({
        status: 'paused',
        currentTimeSec: cur,
        durationSec: s.totalDurationSec,
        canSeek: s.chunks.length > 0
      });
    }
  }

  /**
   * Resumes paused narration right where it left off across all 3 playback engines.
   */
  public resume(): void {
    if (this.state.status !== 'paused') return;
    const ctx = this.unlockAudio();

    // 1. HTMLAudioElement
    const sharedAudio = this.getSharedAudioElement();
    if (this.isHtmlAudioPaused && sharedAudio && sharedAudio.src) {
      this.isHtmlAudioPaused = false;
      this.isHtmlAudioPlaying = true;
      try {
        this.applyPreservesPitch(sharedAudio);
        sharedAudio.playbackRate = this.getEffectiveAudioPlaybackRate();
        const playRes = sharedAudio.play();
        if (playRes && typeof playRes.catch === 'function') {
          playRes.catch(() => {
            this.isHtmlAudioPlaying = false;
            this.isHtmlAudioPaused = false;
            this.setState({ status: 'idle', activeSpeciesId: null, activeSnippetId: null, engine: null });
          });
        }
        this.setState({ status: 'playing' });
        this.startProgressTracker();
      } catch {}
      return;
    }

    // 2. WebAudio PCM / Decoded AudioBuffer (including resumed live streams)
    if (this.activePcmPlayback && ctx) {
      const p = this.activePcmPlayback;
      p.isPausedDuringStream = false;
      const token = ++this.playbackToken;
      if (p.kind === 'decoded' && p.decoded) {
        this.startDecodedBuffer(
          p.decoded,
          p.speciesId,
          p.snippetId,
          ctx,
          token,
          p.engine,
          p.isSavedOffline,
          p.startOffsetSec
        );
      } else {
        const pcmBytes = this.assemblePcmBytes(p);
        if (pcmBytes.byteLength >= 200) {
          p.pcm = pcmBytes;
          void this.playPcmViaAudioContext({
            pcm: pcmBytes,
            sampleRate: p.sampleRate,
            speciesId: p.speciesId,
            snippetId: p.snippetId,
            ctx,
            token,
            engine: p.engine,
            isSavedOffline: p.isSavedOffline,
            startOffsetSec: p.startOffsetSec,
            preserveStreamState: p.isStreaming
              ? { streamChunks: p.streamChunks, isStreaming: true }
              : undefined
          });
        }
      }
      return;
    }

    // 3. Tier 3 TTS Session
    if (this.activeTtsSession) {
      const token = ++this.playbackToken;
      void this.startTtsSessionFromIndex(this.activeTtsSession, this.activeTtsSession.currentChunkIdx, token);
    }
  }

  public togglePause(): void {
    if (this.state.status === 'playing') {
      this.pause();
    } else if (this.state.status === 'paused') {
      this.resume();
    }
  }

  /**
   * Jumps to an exact timestamp (in seconds) across HTMLAudio, WebAudio PCM/Buffer, or chunked TTS.
   */
  public seekTo(targetSec: number): void {
    if (this.state.status !== 'playing' && this.state.status !== 'paused') return;
    if (!Number.isFinite(targetSec)) return;
    const dur = this.state.durationSec || 0;
    const clamped = Math.max(0, dur > 0 ? Math.min(Math.max(0, dur - 0.15), targetSec) : Math.max(0, targetSec));
    const wasPlaying = this.state.status === 'playing';

    // 1. HTMLAudioElement
    const sharedAudio = this.getSharedAudioElement();
    if ((this.isHtmlAudioPlaying || this.isHtmlAudioPaused) && sharedAudio && sharedAudio.src) {
      try {
        const audioDur =
          Number.isFinite(sharedAudio.duration) && sharedAudio.duration > 0 ? sharedAudio.duration : dur;
        const safeT = Math.max(
          0,
          audioDur > 0 ? Math.min(Math.max(0, audioDur - 0.15), targetSec) : Math.max(0, targetSec)
        );
        sharedAudio.currentTime = safeT;
        this.setState({ currentTimeSec: safeT, durationSec: audioDur, canSeek: true });
      } catch {}
      return;
    }

    // 2. WebAudio PCM / Decoded AudioBuffer
    if (this.activePcmPlayback) {
      const p = this.activePcmPlayback;
      const pcmBytes = p.kind === 'pcm' ? this.assemblePcmBytes(p) : undefined;
      if (pcmBytes && pcmBytes.byteLength >= 200) {
        p.pcm = pcmBytes;
        p.durationSec = Math.max(p.durationSec, pcmBytes.byteLength / (p.sampleRate * 2));
      }
      const safeT = Math.max(
        0,
        p.durationSec > 0 ? Math.min(Math.max(0, p.durationSec - 0.15), targetSec) : Math.max(0, targetSec)
      );
      p.startOffsetSec = safeT;
      if (!wasPlaying) {
        this.setState({ currentTimeSec: safeT, durationSec: p.durationSec, canSeek: true });
        return;
      }
      const ctx = this.unlockAudio();
      if (!ctx) return;
      const token = ++this.playbackToken;
      this.activeSources.forEach((src) => {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {}
      });
      this.activeSources.clear();
      if (p.kind === 'decoded' && p.decoded) {
        this.startDecodedBuffer(p.decoded, p.speciesId, p.snippetId, ctx, token, p.engine, p.isSavedOffline, safeT);
      } else if (p.pcm && p.pcm.byteLength >= 200) {
        void this.playPcmViaAudioContext({
          pcm: p.pcm,
          sampleRate: p.sampleRate,
          speciesId: p.speciesId,
          snippetId: p.snippetId,
          ctx,
          token,
          engine: p.engine,
          isSavedOffline: p.isSavedOffline,
          startOffsetSec: safeT,
          preserveStreamState: p.isStreaming
            ? { streamChunks: p.streamChunks, isStreaming: true }
            : undefined
        });
      }
      return;
    }

    // 3. Tier 3 TTS Session
    if (this.activeTtsSession) {
      const s = this.activeTtsSession;
      let targetIdx = 0;
      for (let i = 0; i < s.chunkStartSecs.length; i++) {
        if (s.chunkStartSecs[i] <= clamped) {
          targetIdx = i;
        } else {
          break;
        }
      }
      this.seekTtsToChunk(targetIdx, wasPlaying);
    }
  }

  /**
   * Relative seek helper for -10s / +10s transport controls using live exact playback clock.
   */
  public seekBy(deltaSec: number): void {
    if (this.state.status !== 'playing' && this.state.status !== 'paused') return;
    const liveCur = this.getLiveCurrentTimeSec();
    if (this.activeTtsSession) {
      const s = this.activeTtsSession;
      const wasPlaying = this.state.status === 'playing';
      const targetSec = Math.max(0, Math.min(s.totalDurationSec, liveCur + deltaSec));
      let targetIdx = 0;
      for (let i = 0; i < s.chunkStartSecs.length; i++) {
        if (s.chunkStartSecs[i] <= targetSec) targetIdx = i;
        else break;
      }
      if (deltaSec < 0) {
        const chunkStart = s.chunkStartSecs[s.currentChunkIdx] ?? 0;
        if (targetIdx === s.currentChunkIdx && liveCur - chunkStart < 2.5 && s.currentChunkIdx > 0) {
          targetIdx = s.currentChunkIdx - 1;
        }
      } else if (deltaSec > 0 && targetIdx === s.currentChunkIdx && s.currentChunkIdx < s.chunks.length - 1) {
        targetIdx = s.currentChunkIdx + 1;
      }
      this.seekTtsToChunk(targetIdx, wasPlaying);
      return;
    }
    this.seekTo(liveCur + deltaSec);
  }

  private seekTtsToChunk(targetIdx: number, resumePlaying: boolean): void {
    if (!this.activeTtsSession) return;
    const s = this.activeTtsSession;
    const safeIdx = Math.max(0, Math.min(s.chunks.length - 1, targetIdx));
    s.currentChunkIdx = safeIdx;
    s.pausedAtSec = s.chunkStartSecs[safeIdx] ?? 0;

    if (!resumePlaying) {
      this.setState({
        currentTimeSec: s.pausedAtSec,
        activeParagraphIndex: s.chunks[safeIdx]?.paragraphIndex ?? 0
      });
      return;
    }

    // Cancel current utterance cleanly and restart from target chunk
    const token = ++this.playbackToken;
    this.stopActiveTtsOutputs(s.mode === 'native');
    void this.startTtsSessionFromIndex(s, safeIdx, token);
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setAutoPlayEnabled(enabled: boolean) {
    try {
      localStorage.setItem(AUTO_PLAY_KEY, String(enabled));
    } catch {}
    this.setState({ autoPlayEnabled: enabled });
    if (!enabled) {
      this.stop();
    }
  }

  public setVoicePersona(_persona: AiVoicePersona) {
    try {
      localStorage.setItem(VOICE_PERSONA_KEY, FAVOURITE_VOICE);
    } catch {}
    this.setState({ voicePersona: FAVOURITE_VOICE });
  }

  public async checkOfflineSaved(speciesId: string, lang: Language): Promise<boolean> {
    const nativeUri = await getNativeAudioWebViewSrc(speciesId, lang).catch(() => null);
    if (nativeUri) return true;
    const nativeBytes = await readNativeAudioFileBytes(speciesId, lang).catch(() => null);
    if (nativeBytes && nativeBytes.byteLength > 200) return true;
    return hasOfflineVoiceClip(speciesId, lang);
  }

  public async prefetchToOfflineVault(
    speciesId: string,
    _text: string,
    lang: Language,
    _voiceName?: AiVoicePersona
  ): Promise<boolean> {
    const already = await getOfflineVoiceClip(speciesId, lang, FAVOURITE_VOICE);
    if (already && already.byteLength > 200) return true;
    const bundled = await this.tryReadBundledStaticAudio(speciesId, lang);
    if (bundled && bundled.byteLength > 200) {
      await saveOfflineVoiceClip(speciesId, lang, FAVOURITE_VOICE, bundled).catch(() => {});
      if (this.state.activeSpeciesId === speciesId) {
        this.setState({ isCurrentSavedOffline: true });
      }
      return true;
    }
    const online = await this.tryFetchOnlineHttpsMp3(speciesId, lang).catch(() => null);
    if (online && online.byteLength > 200) {
      await saveOfflineVoiceClip(speciesId, lang, FAVOURITE_VOICE, online).catch(() => {});
      if (this.state.activeSpeciesId === speciesId) {
        this.setState({ isCurrentSavedOffline: true });
      }
      return true;
    }
    return false;
  }

  /**
   * Synchronous User-Gesture Unlock (Critical for SM-T220 Android 11–13 WebView):
   * - Resumes global AudioContext (with hardware-rate fallback if 24kHz is rejected)
   * - Calls `window.__appAudio.load()` on the shared HTMLAudioElement synchronously inside the tap
   * - Pre-warms `window.speechSynthesis.getVoices()`
   */
  public unlockAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices?.();
      } catch {}
    }

    // Unlock the single global HTMLAudioElement synchronously inside the user gesture
    const sharedAudio = this.getSharedAudioElement();
    if (
      sharedAudio &&
      !this.htmlAudioUnlocked &&
      !this.htmlAudioUnlocking &&
      !this.isHtmlAudioPlaying
    ) {
      this.htmlAudioUnlocking = true;
      const primeToken = ++this.htmlAudioPrimeToken;
      try {
        sharedAudio.muted = true;
        sharedAudio.src = SILENT_WAV_DATA_URI;
        sharedAudio.load();
        const primePromise = sharedAudio.play();
        if (primePromise && typeof primePromise.then === 'function') {
          primePromise
            .then(() => {
              this.htmlAudioUnlocking = false;
              this.htmlAudioUnlocked = true;
              if (primeToken === this.htmlAudioPrimeToken && !this.isHtmlAudioPlaying) {
                try {
                  sharedAudio.pause();
                } catch {}
                sharedAudio.muted = false;
                sharedAudio.volume = 1.0;
              }
            })
            .catch(() => {
              this.htmlAudioUnlocking = false;
              if (primeToken === this.htmlAudioPrimeToken && !this.isHtmlAudioPlaying) {
                sharedAudio.muted = false;
                sharedAudio.volume = 1.0;
              }
            });
        } else {
          this.htmlAudioUnlocking = false;
          sharedAudio.muted = false;
          sharedAudio.volume = 1.0;
          this.htmlAudioUnlocked = true;
        }
      } catch {
        this.htmlAudioUnlocking = false;
        try {
          if (primeToken === this.htmlAudioPrimeToken && !this.isHtmlAudioPlaying) {
            sharedAudio.muted = false;
            sharedAudio.volume = 1.0;
          }
        } catch {}
      }
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.audioCtx) {
      if (window.__appAudioContext && window.__appAudioContext.state !== 'closed') {
        this.audioCtx = window.__appAudioContext;
      } else {
        try {
          this.audioCtx = new AudioCtx({ sampleRate: PCM_SAMPLE_RATE });
        } catch {
          // Older Samsung tablets may reject custom sampleRate — fall back to hardware rate cleanly
          try {
            this.audioCtx = new AudioCtx();
          } catch {
            this.audioCtx = null;
          }
        }
        if (this.audioCtx) {
          window.__appAudioContext = this.audioCtx;
        }
      }
    }

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public stop() {
    this.playbackToken += 1;
    this.streamSessionId += 1;
    this.stopProgressTracker();
    this.pendingReplayArgs = null;
    this.activeLang = null;
    this.speechQueue = [];
    this.activePcmPlayback = null;
    this.activeTtsSession = null;
    this.isHtmlAudioPaused = false;

    if (this.activeUtterance) {
      try {
        this.activeUtterance.onstart = null;
        this.activeUtterance.onend = null;
        this.activeUtterance.onerror = null;
      } catch {}
      this.activeUtterance = null;
    }

    if (this.offlinePauseTimer) {
      clearTimeout(this.offlinePauseTimer);
      this.offlinePauseTimer = null;
    }

    if (this.speechKeepAliveTimer) {
      clearInterval(this.speechKeepAliveTimer);
      this.speechKeepAliveTimer = null;
    }

    if (this.ttsWatchdogTimer) {
      clearTimeout(this.ttsWatchdogTimer);
      this.ttsWatchdogTimer = null;
    }

    if (this.abortController) {
      try {
        this.abortController.abort();
      } catch {}
      this.abortController = null;
    }

    this.activeSources.forEach((src) => {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {}
    });
    this.activeSources.clear();

    const sharedAudio = this.getSharedAudioElement();
    if (sharedAudio && (this.isHtmlAudioPlaying || this.isHtmlAudioPaused || !sharedAudio.paused)) {
      this.isHtmlAudioPlaying = false;
      this.isHtmlAudioPaused = false;
      this.htmlAudioPrimeToken += 1;
      this.htmlAudioUnlocking = false;
      try {
        sharedAudio.onended = null;
        sharedAudio.onerror = null;
        sharedAudio.onpause = null;
        sharedAudio.onloadedmetadata = null;
        sharedAudio.ondurationchange = null;
        sharedAudio.pause();
        sharedAudio.currentTime = 0;
      } catch {}
    } else {
      this.isHtmlAudioPlaying = false;
      this.isHtmlAudioPaused = false;
    }
    this.revokeActiveObjectUrl();

    this.nextStartTime = 0;
    this.streamFinished = true;

    const nativeTts = getSafeNativeTtsPlugin();
    if (nativeTts && (this.isNativeTtsSpeaking || this.state.engine === 'offline_speech')) {
      this.isNativeTtsSpeaking = false;
      try {
        const stopTask = nativeTts
          .stop()
          .catch(() => {})
          .finally(() => {
            if (this.nativeStopPromise === stopTask) {
              this.nativeStopPromise = null;
            }
          });
        this.nativeStopPromise = stopTask;
      } catch {}
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const wasActive =
          window.speechSynthesis.speaking ||
          window.speechSynthesis.pending ||
          window.speechSynthesis.paused;
        window.speechSynthesis.cancel();
        if (wasActive) {
          this.lastWebSpeechCancelAt = Date.now();
        }
      } catch {}
    }

    this.setState({
      status: 'idle',
      activeSpeciesId: null,
      activeSnippetId: null,
      activeParagraphIndex: -1,
      engine: null,
      errorMessage: null,
      currentTimeSec: 0,
      durationSec: 0,
      canSeek: false
    });
  }

  private revokeActiveObjectUrl() {
    if (this.activeObjectUrl) {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch {}
      this.activeObjectUrl = null;
    }
  }

  /**
   * Strictly validates a raw MPEG Audio Layer III (MP3) frame header (without ID3 tag)
   * and confirms a second valid frame sync at the computed frame boundary.
   * Prevents raw 16-bit signed PCM clips starting with negative silence (0xFF 0xE0..0xFF)
   * from being misdetected as MP3 and emitting a short beep/chirp before stopping.
   */
  private isLikelyValidMp3Frame(bytes: Uint8Array, offset = 0): boolean {
    if (!bytes || offset + 4 > bytes.byteLength) return false;
    const b0 = bytes[offset];
    const b1 = bytes[offset + 1];
    const b2 = bytes[offset + 2];
    if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return false;

    const versionBits = (b1 >> 3) & 0x03; // 00=MPEG2.5, 01=reserved, 10=MPEG2, 11=MPEG1
    const layerBits = (b1 >> 1) & 0x03; // 01=Layer III (MP3); 00=reserved; 11=Layer I (0xFF 0xFF!)
    const bitrateIdx = (b2 >> 4) & 0x0f;
    const sampleRateIdx = (b2 >> 2) & 0x03;
    const padding = (b2 >> 1) & 0x01;

    if (versionBits === 1 || layerBits !== 1) return false;
    if (bitrateIdx === 0 || bitrateIdx === 15 || sampleRateIdx === 3) return false;

    const mpeg1Bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
    const mpeg2Bitrates = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
    const sampleRatesByVersion: Record<number, number[]> = {
      3: [44100, 48000, 32000], // MPEG1
      2: [22050, 24000, 16000], // MPEG2
      0: [11025, 12000, 8000] // MPEG2.5
    };

    const kbps = versionBits === 3 ? mpeg1Bitrates[bitrateIdx] : mpeg2Bitrates[bitrateIdx];
    const sr = sampleRatesByVersion[versionBits]?.[sampleRateIdx] || 0;
    if (!kbps || !sr) return false;

    const coeff = versionBits === 3 ? 144 : 72;
    const frameLen = Math.floor((coeff * kbps * 1000) / sr) + padding;
    if (frameLen < 24 || frameLen > 2880) return false;

    // Require a valid second MPEG Layer III frame header right at frameLen
    if (offset + frameLen + 4 <= bytes.byteLength) {
      const n0 = bytes[offset + frameLen];
      const n1 = bytes[offset + frameLen + 1];
      const n2 = bytes[offset + frameLen + 2];
      return (
        n0 === 0xff &&
        (n1 & 0xe0) === 0xe0 &&
        ((n1 >> 3) & 0x03) !== 1 &&
        ((n1 >> 1) & 0x03) === 1 &&
        ((n2 >> 4) & 0x0f) !== 0 &&
        ((n2 >> 4) & 0x0f) !== 15 &&
        ((n2 >> 2) & 0x03) !== 3
      );
    }
    return false;
  }

  private detectEncodedAudioMime(bytes: Uint8Array): string | null {
    if (!bytes || bytes.byteLength < 16) return null;
    // WAV: "RIFF....WAVE"
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x41 &&
      bytes[10] === 0x56 &&
      bytes[11] === 0x45
    ) {
      return 'audio/wav';
    }
    // MP3: ID3v2 tag ("ID3" with valid version byte < 0xFF) OR verified MPEG Layer III frame pair
    if (
      (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33 && bytes[3] < 0xff && bytes[4] < 0xff) ||
      this.isLikelyValidMp3Frame(bytes, 0)
    ) {
      return 'audio/mpeg';
    }
    // OGG / Opus: "OggS"
    if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
      return 'audio/ogg';
    }
    // MP4 / M4A: "ftyp" at offset 4
    if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      return 'audio/mp4';
    }
    // WebM: EBML header
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
      return 'audio/webm';
    }
    return null;
  }

  /**
   * Checks whether this WebView's HTMLAudioElement actually supports the codec.
   * Prevents silent MediaError failures on SM-T220 for .ogg/.opus/.webm files.
   */
  private isMimeSupportedByWebView(mime: string): boolean {
    const audio = this.getSharedAudioElement();
    if (!audio || typeof audio.canPlayType !== 'function') return true;
    const normalized = mime.toLowerCase();
    if (normalized === 'audio/mpeg' || normalized === 'audio/wav') return true;
    try {
      return audio.canPlayType(normalized) !== '';
    } catch {
      return false;
    }
  }

  /**
   * Plays any WebView-safe URL (`data:audio/mpeg;base64,...`, `https://...`, or
   * `Capacitor.convertFileSrc(...)`) on the single unlocked global `window.__appAudio`.
   * Returns `true` if playback started successfully, or `false` so the caller can
   * immediately fall back to the next tier (zero silent failures).
   */
  private async playSourceOnGlobalAudio(params: {
    src: string;
    speciesId: string | null;
    snippetId?: string | null;
    token: number;
    engine: 'ai_stream' | 'offline_ai_vault';
    isSavedOffline: boolean;
    objectUrlToRevoke?: string | null;
  }): Promise<boolean> {
    const {
      src,
      speciesId,
      snippetId = null,
      token,
      engine,
      isSavedOffline,
      objectUrlToRevoke = null
    } = params;
    const audio = this.getSharedAudioElement();
    if (!audio || token !== this.playbackToken) {
      if (objectUrlToRevoke) {
        try {
          URL.revokeObjectURL(objectUrlToRevoke);
        } catch {}
      }
      return false;
    }

    // Cancel any in-flight silent prime so it can never mute/pause real playback
    this.htmlAudioPrimeToken += 1;
    this.htmlAudioUnlocking = false;
    this.revokeActiveObjectUrl();
    if (objectUrlToRevoke) {
      this.activeObjectUrl = objectUrlToRevoke;
    }

    const effectiveRate = this.getEffectiveAudioPlaybackRate();

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finishStart = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(startTimeout);
        resolve(ok);
      };

      const startTimeout = setTimeout(() => {
        if (!settled) {
          this.isHtmlAudioPlaying = false;
          this.isHtmlAudioPaused = false;
          try {
            audio.onended = null;
            audio.onerror = null;
            audio.onpause = null;
            audio.onloadedmetadata = null;
            audio.ondurationchange = null;
            audio.pause();
          } catch {}
          if (objectUrlToRevoke && this.activeObjectUrl === objectUrlToRevoke) {
            this.revokeActiveObjectUrl();
          }
          finishStart(false);
        }
      }, 6500);

      const resetIdle = () => {
        this.isHtmlAudioPlaying = false;
        this.isHtmlAudioPaused = false;
        this.stopProgressTracker();
        audio.onended = null;
        audio.onerror = null;
        audio.onpause = null;
        audio.onloadedmetadata = null;
        audio.ondurationchange = null;
        if (objectUrlToRevoke && this.activeObjectUrl === objectUrlToRevoke) {
          this.revokeActiveObjectUrl();
        }
        if (token === this.playbackToken) {
          this.setState({
            status: 'idle',
            activeSpeciesId: null,
            activeSnippetId: null,
            activeParagraphIndex: -1,
            engine: null,
            currentTimeSec: 0,
            durationSec: 0,
            canSeek: false
          });
        }
      };

      const syncDurationFromAudio = () => {
        if (token === this.playbackToken && Number.isFinite(audio.duration) && audio.duration > 0) {
          this.setState({ durationSec: audio.duration, canSeek: true });
        }
      };

      try {
        audio.onended = null;
        audio.onerror = null;
        audio.onpause = null;
        audio.onloadedmetadata = null;
        audio.ondurationchange = null;
        audio.pause();
        audio.muted = false;
        audio.volume = 1.0;
        audio.src = src;
        this.applyPreservesPitch(audio);
        audio.playbackRate = effectiveRate;
        audio.load();

        audio.onloadedmetadata = syncDurationFromAudio;
        audio.ondurationchange = syncDurationFromAudio;

        audio.onended = () => {
          finishStart(true);
          resetIdle();
        };

        audio.onerror = () => {
          this.isHtmlAudioPlaying = false;
          this.isHtmlAudioPaused = false;
          audio.onended = null;
          audio.onerror = null;
          audio.onpause = null;
          audio.onloadedmetadata = null;
          audio.ondurationchange = null;
          if (objectUrlToRevoke && this.activeObjectUrl === objectUrlToRevoke) {
            this.revokeActiveObjectUrl();
          }
          if (!settled) {
            finishStart(false);
          } else {
            resetIdle();
          }
        };

        audio.onpause = () => {
          // Do not reset to idle when intentionally paused by user media controls
          if (this.isHtmlAudioPaused) return;
          if (settled && token === this.playbackToken && audio.ended) {
            resetIdle();
          }
        };

        this.isHtmlAudioPlaying = true;
        this.isHtmlAudioPaused = false;
        this.activePcmPlayback = null;
        this.activeTtsSession = null;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (token !== this.playbackToken) {
                try {
                  audio.pause();
                } catch {}
                this.isHtmlAudioPlaying = false;
                if (objectUrlToRevoke && this.activeObjectUrl === objectUrlToRevoke) {
                  this.revokeActiveObjectUrl();
                }
                finishStart(false);
                return;
              }
              this.htmlAudioUnlocked = true;
              const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
              this.setState({
                status: 'playing',
                activeSpeciesId: speciesId,
                activeSnippetId: snippetId,
                engine,
                isCurrentSavedOffline: isSavedOffline,
                quotaLimited: false,
                errorMessage: null,
                currentTimeSec: 0,
                durationSec: dur,
                canSeek: true
              });
              this.startProgressTracker();
              finishStart(true);
            })
            .catch(() => {
              this.isHtmlAudioPlaying = false;
              audio.onended = null;
              audio.onerror = null;
              audio.onpause = null;
              audio.onloadedmetadata = null;
              if (objectUrlToRevoke && this.activeObjectUrl === objectUrlToRevoke) {
                this.revokeActiveObjectUrl();
              }
              finishStart(false);
            });
        } else {
          this.htmlAudioUnlocked = true;
          const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
          this.setState({
            status: 'playing',
            activeSpeciesId: speciesId,
            activeSnippetId: snippetId,
            engine,
            isCurrentSavedOffline: isSavedOffline,
            quotaLimited: false,
            errorMessage: null,
            currentTimeSec: 0,
            durationSec: dur,
            canSeek: true
          });
          this.startProgressTracker();
          finishStart(true);
        }
      } catch {
        this.isHtmlAudioPlaying = false;
        if (objectUrlToRevoke && this.activeObjectUrl === objectUrlToRevoke) {
          this.revokeActiveObjectUrl();
        }
        finishStart(false);
      }
    });
  }

  private async playPcmViaAudioContext(params: {
    pcm: Uint8Array;
    sampleRate: number;
    speciesId: string | null;
    snippetId: string | null;
    ctx: AudioContext | null;
    token: number;
    engine: 'ai_stream' | 'offline_ai_vault';
    isSavedOffline: boolean;
    startOffsetSec?: number;
    preserveStreamState?: { streamChunks?: Uint8Array[]; isStreaming: boolean };
  }): Promise<boolean> {
    const {
      pcm,
      sampleRate,
      speciesId,
      snippetId,
      ctx,
      token,
      engine,
      isSavedOffline,
      startOffsetSec = 0,
      preserveStreamState
    } = params;
    if (!ctx || pcm.byteLength < 200 || token !== this.playbackToken) return false;
    try {
      if (ctx.state === 'suspended') {
        await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 200))]).catch(() => {});
      }
      if (token !== this.playbackToken || ctx.state !== 'running') return false;

      const totalDurationSec = pcm.byteLength / (sampleRate * 2);
      const safeOffsetSec = Math.max(0, Math.min(Math.max(0, totalDurationSec - 0.1), startOffsetSec));
      const byteStartRaw = Math.floor(safeOffsetSec * sampleRate) * 2;
      const byteStart = Math.max(0, Math.min(pcm.byteLength - 2, byteStartRaw - (byteStartRaw % 2)));
      const effectiveRate = this.getEffectiveAudioPlaybackRate();

      this.streamFinished = !preserveStreamState?.isStreaming;
      this.nextStartTime = ctx.currentTime + 0.02;
      this.activeTtsSession = null;
      this.isHtmlAudioPlaying = false;
      this.isHtmlAudioPaused = false;
      this.activePcmPlayback = {
        kind: 'pcm',
        pcm,
        streamChunks: preserveStreamState?.streamChunks,
        sampleRate,
        speciesId,
        snippetId,
        engine,
        isSavedOffline,
        durationSec: totalDurationSec,
        startOffsetSec: safeOffsetSec,
        ctxStartTime: this.nextStartTime,
        playbackRate: effectiveRate,
        isStreaming: Boolean(preserveStreamState?.isStreaming),
        isPausedDuringStream: false
      };

      this.setState({
        status: 'playing',
        activeSpeciesId: speciesId,
        activeSnippetId: snippetId,
        engine,
        isCurrentSavedOffline: isSavedOffline,
        quotaLimited: false,
        errorMessage: null,
        currentTimeSec: safeOffsetSec,
        durationSec: totalDurationSec,
        canSeek: totalDurationSec > 0
      });
      this.startProgressTracker();

      const SLICE_BYTES = sampleRate * 2 * 4;
      for (let offset = byteStart; offset < pcm.byteLength; offset += SLICE_BYTES) {
        const end = Math.min(offset + SLICE_BYTES, pcm.byteLength);
        const evenEnd = offset + ((end - offset) - ((end - offset) % 2));
        if (evenEnd > offset) {
          this.schedulePcmChunk(pcm.subarray(offset, evenEnd), ctx, token, sampleRate);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Plays raw bytes (MP3, M4A, WAV, or raw PCM16) reliably on BOTH modern phones and SM-T220:
   * - Small encoded audio (<= 1.25 MB, e.g. compact MP3 or short WAV) -> FileReader Data URL
   *   on `window.__appAudio` (zero `blob:` issues on older SM-T220 WebViews), falling back to
   *   Object URL + Web Audio API.
   * - Large encoded WAV/MP3 (> 1.25 MB, e.g. 60-120s 24kHz Kore WAV clips) -> avoids Chromium's
   *   2 MB `kMaxURLChars` Data URL cap by playing via `URL.createObjectURL(blob)` on
   *   `window.__appAudio` and falling back to zero-decode chunked PCM `AudioContext` playback!
   * - Unsupported codecs (.ogg/.opus/.webm on SM-T220) -> returns `false` so caller falls through cleanly.
   */
  private async playAudioBytesReliably(params: {
    speciesId: string | null;
    audioBytes: Uint8Array;
    ctx: AudioContext | null;
    token: number;
    engine: 'ai_stream' | 'offline_ai_vault';
    snippetId?: string | null;
    isSavedOffline?: boolean;
  }): Promise<boolean> {
    const {
      speciesId,
      audioBytes,
      ctx,
      token,
      engine,
      snippetId = null,
      isSavedOffline = true
    } = params;
    if (!audioBytes || audioBytes.byteLength < 200 || token !== this.playbackToken) return false;

    const detectedMime = this.detectEncodedAudioMime(audioBytes);
    const isPcm16Wav = detectedMime === 'audio/wav' && getWavAudioFormat(audioBytes) === 1;

    // 1. Encoded audio (MP3 / WAV / M4A / OGG / WebM)
    if (detectedMime) {
      // Skip unsupported OGG/WebM on older Samsung WebViews so we immediately fall through to Tier 2/3
      if (!this.isMimeSupportedByWebView(detectedMime)) {
        if (ctx) {
          try {
            if (ctx.state === 'suspended') {
              await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 150))]).catch(() => {});
            }
            if (token !== this.playbackToken || ctx.state !== 'running') return false;
            const decoded = await ctx.decodeAudioData(audioBytes.slice().buffer);
            if (token !== this.playbackToken) return false;
            return this.startDecodedBuffer(decoded, speciesId, snippetId, ctx, token, engine, isSavedOffline);
          } catch {
            return false;
          }
        }
        return false;
      }

      const blob = new Blob([audioBytes.slice().buffer], { type: detectedMime });
      const fitsSafeDataUrl = audioBytes.byteLength <= MAX_SAFE_DATA_URL_BINARY_BYTES;

      // 1A. Small clips (<= 1.25 MB): FileReader Data URL first (most reliable on older SM-T220 WebView)
      if (fitsSafeDataUrl) {
        try {
          const dataUrl = await blobToDataUrl(blob);
          if (token !== this.playbackToken) return false;
          const ok = await this.playSourceOnGlobalAudio({
            src: dataUrl,
            speciesId,
            snippetId,
            token,
            engine,
            isSavedOffline
          });
          if (ok) return true;
        } catch {}
      }

      // 1B. Large clips (> 1.25 MB) or Data URL fallback: Object URL (60 chars — bypasses Chromium 2MB URL cap!)
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        try {
          const objectUrl = URL.createObjectURL(blob);
          if (token !== this.playbackToken) {
            URL.revokeObjectURL(objectUrl);
            return false;
          }
          const ok = await this.playSourceOnGlobalAudio({
            src: objectUrl,
            speciesId,
            snippetId,
            token,
            engine,
            isSavedOffline,
            objectUrlToRevoke: objectUrl
          });
          if (ok) return true;
        } catch {}
      }

      // 1C. Standard PCM16 WAV: instant zero-decode chunked AudioContext playback (handles any clip length!)
      if (isPcm16Wav) {
        const { pcm, sampleRate } = wavOrPcmToRawPcm(audioBytes);
        const ok = await this.playPcmViaAudioContext({
          pcm,
          sampleRate,
          speciesId,
          snippetId,
          ctx,
          token,
          engine,
          isSavedOffline
        });
        if (ok) return true;
      }

      // 1D. Secondary path: Web Audio decodeAudioData
      if (ctx) {
        try {
          if (ctx.state === 'suspended') {
            await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 180))]).catch(() => {});
          }
          if (token !== this.playbackToken) return false;
          const decoded = await ctx.decodeAudioData(audioBytes.slice().buffer);
          if (token !== this.playbackToken) return false;
          return this.startDecodedBuffer(decoded, speciesId, snippetId, ctx, token, engine, isSavedOffline);
        } catch {
          return false;
        }
      }
      return false;
    }

    // 2. Raw PCM16 bytes: try Web Audio first, else wrap as WAV on window.__appAudio
    const { pcm, sampleRate } = wavOrPcmToRawPcm(audioBytes);
    const playedDirectPcm = await this.playPcmViaAudioContext({
      pcm,
      sampleRate,
      speciesId,
      snippetId,
      ctx,
      token,
      engine,
      isSavedOffline
    });
    if (playedDirectPcm) return true;

    // Wrap raw PCM as standard WAV and play on global window.__appAudio (Data URL for small, Object URL for large)
    try {
      const wavBytes = pcm16ToWavBytes(pcm, sampleRate);
      const wavBlob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
      if (wavBytes.byteLength <= MAX_SAFE_DATA_URL_BINARY_BYTES) {
        const dataUrl = await blobToDataUrl(wavBlob);
        if (token !== this.playbackToken) return false;
        const ok = await this.playSourceOnGlobalAudio({
          src: dataUrl,
          speciesId,
          snippetId,
          token,
          engine,
          isSavedOffline
        });
        if (ok) return true;
      }
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const objectUrl = URL.createObjectURL(wavBlob);
        if (token !== this.playbackToken) {
          URL.revokeObjectURL(objectUrl);
          return false;
        }
        return await this.playSourceOnGlobalAudio({
          src: objectUrl,
          speciesId,
          snippetId,
          token,
          engine,
          isSavedOffline,
          objectUrlToRevoke: objectUrl
        });
      }
      return false;
    } catch {
      return false;
    }
  }

  private startDecodedBuffer(
    decoded: AudioBuffer,
    speciesId: string | null,
    snippetId: string | null,
    ctx: AudioContext,
    token: number,
    engine: 'ai_stream' | 'offline_ai_vault',
    isSavedOffline: boolean,
    startOffsetSec = 0
  ): boolean {
    try {
      const effectiveRate = this.getEffectiveAudioPlaybackRate();
      const safeOffset = Math.max(0, Math.min(Math.max(0, decoded.duration - 0.1), startOffsetSec));
      const startAt = Math.max(ctx.currentTime + 0.02, 0);
      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = effectiveRate;
      source.connect(ctx.destination);
      this.activeSources.add(source);
      this.activeTtsSession = null;
      this.isHtmlAudioPlaying = false;
      this.isHtmlAudioPaused = false;
      this.activePcmPlayback = {
        kind: 'decoded',
        decoded,
        sampleRate: decoded.sampleRate,
        speciesId,
        snippetId,
        engine,
        isSavedOffline,
        durationSec: decoded.duration,
        startOffsetSec: safeOffset,
        ctxStartTime: startAt,
        playbackRate: effectiveRate
      };
      source.onended = () => {
        this.activeSources.delete(source);
        if (token !== this.playbackToken) return;
        if (this.activeSources.size === 0) {
          this.activePcmPlayback = null;
          this.stopProgressTracker();
          this.setState({
            status: 'idle',
            activeSpeciesId: null,
            activeSnippetId: null,
            activeParagraphIndex: -1,
            engine: null,
            currentTimeSec: 0,
            durationSec: 0,
            canSeek: false
          });
        }
      };
      this.setState({
        status: 'playing',
        activeSpeciesId: speciesId,
        activeSnippetId: snippetId,
        engine,
        isCurrentSavedOffline: isSavedOffline,
        quotaLimited: false,
        errorMessage: null,
        currentTimeSec: safeOffset,
        durationSec: decoded.duration,
        canSeek: decoded.duration > 0
      });
      this.startProgressTracker();
      source.start(startAt, safeOffset);
      return true;
    } catch {
      return false;
    }
  }

  private schedulePcmChunk(
    pcmBytes: Uint8Array,
    ctx: AudioContext,
    token: number,
    sampleRate: number = PCM_SAMPLE_RATE
  ) {
    if (token !== this.playbackToken) return;
    const sampleCount = Math.floor(pcmBytes.byteLength / 2);
    if (sampleCount <= 0) return;

    const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
    const channelData = audioBuffer.getChannelData(0);
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2);

    for (let i = 0; i < sampleCount; i++) {
      channelData[i] = view.getInt16(i * 2, true) / 32768;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    const effectiveRate = this.getEffectiveAudioPlaybackRate();
    source.playbackRate.value = effectiveRate;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration / effectiveRate;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (token !== this.playbackToken) return;
      if (this.streamFinished && this.activeSources.size === 0) {
        this.activePcmPlayback = null;
        this.stopProgressTracker();
        this.setState({
          status: 'idle',
          activeSpeciesId: null,
          activeSnippetId: null,
          activeParagraphIndex: -1,
          engine: null,
          currentTimeSec: 0,
          durationSec: 0,
          canSeek: false
        });
      }
    };

    source.start(startAt);
  }

  private isMissCached(cache: Map<string, number>, key: string): boolean {
    const ts = cache.get(key);
    if (!ts) return false;
    if (Date.now() - ts > AUDIO_MISS_TTL_MS) {
      cache.delete(key);
      return false;
    }
    return true;
  }

  private async probeBundledAudioAvailability(): Promise<void> {
    const sampleUrls = [
      './bundled-media/audio/dichanthium_annulatum.mp3',
      './bundled-media/audio/madhuca_longifolia.mp3',
      './bundled-media/audio/tectona_grandis.mp3',
      './bundled-media/audio/dichanthium_annulatum.wav'
    ];
    try {
      let hadTimeoutOrNetworkErr = false;
      const checks = await Promise.all(
        sampleUrls.map(async (url) => {
          try {
            const res = await fetchWithTimeout(url, { method: 'HEAD' }, 1200);
            if (!res.ok) return false;
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            return !ct.includes('text/html');
          } catch {
            hadTimeoutOrNetworkErr = true;
            return false;
          }
        })
      );
      if (checks.some(Boolean)) {
        this.bundledAudioAvailability = 'available';
      } else if (!hadTimeoutOrNetworkErr) {
        this.bundledAudioAvailability = 'absent';
      }
    } catch {
      // Leave as 'unknown' on transient startup error so playback can still check
    }
  }

  private async tryReadBundledStaticAudio(
    speciesId: string,
    lang: Language
  ): Promise<Uint8Array | null> {
    if (this.bundledAudioAvailability === 'absent') return null;

    const safeId = speciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const cacheKey = `${safeId}::${lang}`;
    if (this.isMissCached(this.bundledAudioMissCache, cacheKey)) return null;

    const candidates: string[] = [];
    if (lang === 'mr') {
      candidates.push(`./bundled-media/audio/${safeId}.m4a`);
      candidates.push(`./bundled-media/audio/${safeId}_mr.m4a`);
      candidates.push(`./bundled-media/audio/${safeId}.mp3`);
      candidates.push(`./bundled-media/audio/${safeId}_mr.mp3`);
      candidates.push(`./bundled-media/audio/${safeId}.wav`);
      candidates.push(`./bundled-media/audio/${safeId}_mr.wav`);
    } else {
      candidates.push(`./bundled-media/audio/${safeId}_${lang}.m4a`);
      candidates.push(`./bundled-media/audio/${safeId}_${lang}.mp3`);
      candidates.push(`./bundled-media/audio/${safeId}_${lang}.wav`);
    }

    let hadTransientError = false;
    const results = await Promise.all(
      candidates.map(async (url) => {
        try {
          const res = await fetchWithTimeout(url, {}, 1500);
          if (!res.ok) return null;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) return null;
          const buf = await res.arrayBuffer();
          return buf.byteLength > 200 ? new Uint8Array(buf) : null;
        } catch {
          hadTransientError = true;
          return null;
        }
      })
    );

    const hit = results.find((r) => r !== null) ?? null;
    if (hit) {
      this.bundledAudioAvailability = 'available';
      this.bundledAudioMissCache.delete(cacheKey);
      return hit;
    }

    if (!hadTransientError) {
      this.bundledAudioMissCache.set(cacheKey, Date.now());
    }
    return null;
  }

  /**
   * Tier 2 — Online Universal MP3/WAV Stream Fallback (HTTPS only, Google Play compliant):
   * Attempts to fetch Kore audio bytes from remote HTTPS sources (server pre-generated audio bank
   * on web, Firestore community audio store, and configured GitHub repo raw HTTPS audio folder)
   * and caches them locally in IndexedDB for 100% offline playback next time.
   */
  private async tryFetchOnlineHttpsMp3(
    speciesId: string,
    lang: Language
  ): Promise<Uint8Array | null> {
    const safeId = speciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const missKey = `${safeId}::${lang}`;
    if (this.isMissCached(this.onlineMp3MissCache, missKey)) return null;

    let hadTransientError = false;

    // 2A. Web preview / hosted server pre-generated Kore Audio Bank (zero Gemini quota!)
    if (!isStandaloneApkMode()) {
      try {
        const bankRes = await fetchWithTimeout(
          `/api/audio-bank/clip/${encodeURIComponent(lang)}/${encodeURIComponent(safeId)}`,
          {},
          3000
        );
        if (bankRes.ok) {
          const ct = (bankRes.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('text/html') && !ct.includes('application/json')) {
            const buf = await bankRes.arrayBuffer();
            if (buf.byteLength > 200) {
              this.onlineMp3MissCache.delete(missKey);
              return new Uint8Array(buf);
            }
          }
        }
      } catch {
        hadTransientError = true;
      }
    }

    // 2B. Community Firestore/Storage Kore audio clip (works on BOTH Web & Standalone APK!)
    try {
      const firestoreTimeoutMs = isStandaloneApkMode() ? 4500 : 1600;
      const communityBytes = await Promise.race([
        fetchCommunitySpeciesAudio(speciesId, lang),
        new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), firestoreTimeoutMs))
      ]);
      if (communityBytes === 'timeout') {
        hadTransientError = true;
      } else if (communityBytes && communityBytes.byteLength > 200) {
        this.onlineMp3MissCache.delete(missKey);
        return communityBytes;
      }
    } catch {
      hadTransientError = true;
    }

    // 2C. Universal HTTPS MP3/M4A/WAV stream from the configured GitHub repository CDN
    // (Never poison globally on a single species 404; rely on per-species onlineMp3MissCache)
    try {
      const packUrl = getAudioPackZipUrl();
      const repoMatch = packUrl.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\//i);
      const repoPath = repoMatch ? repoMatch[1] : 'umapaulzagde-sys/Pench-Atlas';
      const fileNames =
        lang === 'mr'
          ? [`${safeId}.m4a`, `${safeId}.mp3`, `${safeId}_mr.m4a`, `${safeId}_mr.mp3`, `${safeId}.wav`]
          : [`${safeId}_${lang}.m4a`, `${safeId}_${lang}.mp3`, `${safeId}_${lang}.wav`];

      for (const fileName of fileNames) {
        const httpsUrl = `https://raw.githubusercontent.com/${repoPath}/main/public/bundled-media/audio/${fileName}`;
        try {
          const res = await fetchWithTimeout(httpsUrl, { mode: 'cors' }, 2200);
          if (!res.ok) continue;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) continue;
          const buf = await res.arrayBuffer();
          if (buf.byteLength > 200) {
            this.githubRawAudioAvailability = 'available';
            this.onlineMp3MissCache.delete(missKey);
            return new Uint8Array(buf);
          }
        } catch {
          hadTransientError = true;
        }
      }
    } catch {
      hadTransientError = true;
    }

    // Never poison miss cache on transient network timeouts/aborts
    if (!hadTransientError) {
      this.onlineMp3MissCache.set(missKey, Date.now());
    }
    return null;
  }

  /**
   * Tier 2D — Web Preview Progressive Live Kore AI Voice Stream (strictly disabled in Standalone APK):
   * Calls `/api/encyclopedia/speak-stream` on the preview server with the exact locked `Kore`
   * voice. Starts playing in ~400–800ms via progressive Web Audio PCM chunks while collecting the
   * full clip and caching it permanently to both memory & IndexedDB (`offlineVoiceVault`) so every
   * subsequent play works instantaneously at 0ms even offline!
   */
  private async streamOrPlayLiveKorePreview(params: {
    cacheId: string;
    speciesId: string | null;
    snippetId?: string | null;
    text: string;
    lang: Language;
    memKey: string;
    ctx: AudioContext | null;
    token: number;
  }): Promise<boolean> {
    const { cacheId, speciesId, snippetId = null, text, lang, memKey, ctx, token } = params;
    if (isStandaloneApkMode()) return false;
    if (Date.now() < this.livePreviewTtsCooldownUntil) return false;

    const controller = new AbortController();
    this.abortController = controller;
    const timeoutId = setTimeout(() => {
      try {
        controller.abort();
      } catch {}
    }, 32_000);

    try {
      const resp = await fetch('/api/encyclopedia/speak-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          lang,
          voiceName: FAVOURITE_VOICE,
          cacheId
        }),
        signal: controller.signal
      });

      if (token !== this.playbackToken) return false;

      if (resp.status === 204 || !resp.ok) {
        const retrySec = Number(resp.headers.get('X-Retry-After-Sec') || 0);
        if (Number.isFinite(retrySec) && retrySec > 0) {
          this.livePreviewTtsCooldownUntil = Date.now() + Math.min(retrySec, 300) * 1000;
        }
        if (
          resp.headers.get('X-Voice-Reason') === 'daily_quota' ||
          resp.headers.get('X-Voice-Reason') === 'quota_cooldown'
        ) {
          this.setState({ quotaLimited: true });
        }
        return false;
      }

      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || ct.includes('application/json')) {
        return false;
      }

      const isRawPcmStream = (resp.headers.get('X-Audio-Format') || '').toLowerCase() === 'pcm-l16-24000-mono';

      // Fast Progressive Streaming Path: start playing Kore in ~400–800ms as PCM chunks arrive!
      if (isRawPcmStream && resp.body && ctx) {
        if (ctx.state === 'suspended') {
          await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 150))]).catch(() => {});
        }
        if (token !== this.playbackToken) return false;

        if (ctx.state === 'running') {
          const myStreamId = this.streamSessionId;
          const reader = resp.body.getReader();
          const collected: Uint8Array[] = [];
          let pendingBytes: Uint8Array<ArrayBufferLike> = new Uint8Array(0);
          let startedPlayback = false;
          // ~0.25s per chunk at 24kHz 16-bit mono = 12,000 bytes (instant start + silky smooth continuity)
          const MIN_STREAM_CHUNK = 12_000;
          this.streamFinished = false;
          this.nextStartTime = ctx.currentTime + 0.03;

          let totalStreamedBytes = 0;
          const flushChunkToAudio = (forceAll = false) => {
            if (myStreamId !== this.streamSessionId) return;
            const usableLen = pendingBytes.byteLength - (pendingBytes.byteLength % 2);
            if (usableLen === 0) return;
            if (!forceAll && usableLen < MIN_STREAM_CHUNK) return;

            const toSchedule = pendingBytes.subarray(0, usableLen);
            const remainder = pendingBytes.subarray(usableLen);
            pendingBytes = remainder.byteLength > 0 ? new Uint8Array(remainder) : new Uint8Array(0);
            totalStreamedBytes += usableLen;

            if (!startedPlayback) {
              if (token !== this.playbackToken) return;
              startedPlayback = true;
              const effectiveRate = this.getEffectiveAudioPlaybackRate();
              this.activeTtsSession = null;
              this.isHtmlAudioPlaying = false;
              this.isHtmlAudioPaused = false;
              this.activePcmPlayback = {
                kind: 'pcm',
                pcm: new Uint8Array(0),
                streamChunks: collected,
                sampleRate: PCM_SAMPLE_RATE,
                speciesId,
                snippetId,
                engine: 'ai_stream',
                isSavedOffline: false,
                durationSec: totalStreamedBytes / (PCM_SAMPLE_RATE * 2),
                startOffsetSec: 0,
                ctxStartTime: this.nextStartTime,
                playbackRate: effectiveRate,
                isStreaming: true,
                isPausedDuringStream: false
              };
              this.setState({
                status: 'playing',
                activeSpeciesId: speciesId,
                activeSnippetId: snippetId,
                engine: 'ai_stream',
                isCurrentSavedOffline: false,
                quotaLimited: false,
                errorMessage: null,
                currentTimeSec: 0,
                durationSec: totalStreamedBytes / (PCM_SAMPLE_RATE * 2),
                canSeek: true
              });
              this.startProgressTracker();
              this.schedulePcmChunk(toSchedule, ctx, this.playbackToken, PCM_SAMPLE_RATE);
            } else if (this.activePcmPlayback && this.activePcmPlayback.isStreaming) {
              this.activePcmPlayback.durationSec = totalStreamedBytes / (PCM_SAMPLE_RATE * 2);
              if (this.activePcmPlayback.isPausedDuringStream || this.state.status === 'paused') {
                this.setState({
                  durationSec: this.activePcmPlayback.durationSec,
                  canSeek: true
                });
              } else {
                this.schedulePcmChunk(toSchedule, ctx, this.playbackToken, PCM_SAMPLE_RATE);
              }
            }
          };

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (myStreamId !== this.streamSessionId) {
                try {
                  await reader.cancel();
                } catch {}
                return true;
              }
              if (value && value.byteLength > 0) {
                collected.push(value);
                const merged = new Uint8Array(pendingBytes.byteLength + value.byteLength);
                merged.set(pendingBytes, 0);
                merged.set(value, pendingBytes.byteLength);
                pendingBytes = merged;
                flushChunkToAudio(false);
              }
              if (done) break;
            }
            flushChunkToAudio(true);
            this.streamFinished = true;
            if (
              startedPlayback &&
              this.activeSources.size === 0 &&
              this.state.status === 'playing' &&
              myStreamId === this.streamSessionId
            ) {
              this.activePcmPlayback = null;
              this.stopProgressTracker();
              this.setState({
                status: 'idle',
                activeSpeciesId: null,
                activeSnippetId: null,
                activeParagraphIndex: -1,
                engine: null,
                currentTimeSec: 0,
                durationSec: 0,
                canSeek: false
              });
            }
          } catch {
            this.streamFinished = true;
            if (startedPlayback) return true;
            return false;
          }

          if (collected.length > 0) {
            const totalLen = collected.reduce((acc, c) => acc + c.byteLength, 0);
            if (totalLen >= 200) {
              const fullPcm = new Uint8Array(totalLen);
              let off = 0;
              for (const c of collected) {
                fullPcm.set(c, off);
                off += c.byteLength;
              }
              if (this.activePcmPlayback && myStreamId === this.streamSessionId) {
                this.activePcmPlayback.pcm = fullPcm;
                this.activePcmPlayback.durationSec = fullPcm.byteLength / (PCM_SAMPLE_RATE * 2);
                this.activePcmPlayback.isStreaming = false;
                this.setState({
                  durationSec: this.activePcmPlayback.durationSec,
                  canSeek: true
                });
              }
              const wavBytes = pcm16ToWavBytes(fullPcm, PCM_SAMPLE_RATE);
              this.pcmMemoryCache.set(memKey, wavBytes);
              void saveOfflineVoiceClip(cacheId, lang, FAVOURITE_VOICE, wavBytes)
                .then((saved) => {
                  if (saved && myStreamId === this.streamSessionId) {
                    this.setState({ isCurrentSavedOffline: true });
                  }
                })
                .catch(() => {});
            }
          }
          return startedPlayback;
        }
      }

      // Standard Buffered Path (already-cached Audio Bank MP3/WAV or when AudioContext wasn't running yet)
      const rawBuf = await resp.arrayBuffer();
      if (token !== this.playbackToken || rawBuf.byteLength < 200) {
        return false;
      }

      const bytes = new Uint8Array(rawBuf);
      const detectedMime = this.detectEncodedAudioMime(bytes);
      const playableBytes = detectedMime ? bytes : pcm16ToWavBytes(bytes, PCM_SAMPLE_RATE);
      this.pcmMemoryCache.set(memKey, playableBytes);
      void saveOfflineVoiceClip(cacheId, lang, FAVOURITE_VOICE, playableBytes).catch(() => {});

      return await this.playAudioBytesReliably({
        speciesId,
        snippetId,
        audioBytes: playableBytes,
        ctx,
        token,
        engine: 'ai_stream',
        isSavedOffline: true
      });
    } catch {
      return false;
    } finally {
      clearTimeout(timeoutId);
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  private attachOneTimeGestureResume() {
    if (this.gestureHookAttached || typeof window === 'undefined') return;
    this.gestureHookAttached = true;

    const resumeHandler = () => {
      this.gestureHookAttached = false;
      window.removeEventListener('pointerdown', resumeHandler, true);
      window.removeEventListener('touchstart', resumeHandler, true);
      window.removeEventListener('keydown', resumeHandler, true);
      const pending = this.pendingReplayArgs;
      this.pendingReplayArgs = null;
      this.unlockAudio();
      if (pending && this.state.status === 'awaiting_gesture') {
        void this.speak(pending);
      }
    };

    window.addEventListener('pointerdown', resumeHandler, { capture: true, once: true });
    window.addEventListener('touchstart', resumeHandler, { capture: true, once: true });
    window.addEventListener('keydown', resumeHandler, { capture: true, once: true });
  }

  /**
   * Strict Quality-Filtered Web Speech Voice Picker:
   * Only returns a non-robotic voice that matches the requested language
   * (never falls back to English or legacy eSpeak/Pico/Samsung voices for Marathi/Hindi).
   */
  private pickBestWebVoice(lang: Language, isBotanicalName = false): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices?.() || [];
    if (voices.length === 0) return null;

    const effectiveLang: Language = isBotanicalName ? 'en' : lang;
    const targetLocale =
      effectiveLang === 'mr' ? 'mr-in' : effectiveLang === 'hi' ? 'hi-in' : 'en-in';

    const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
    const scored: Array<{ voice: SpeechSynthesisVoice; score: number }> = [];

    for (const v of voices) {
      const vLang = (v.lang || '').toLowerCase().replace('_', '-');
      const vName = `${v.name || ''} ${v.voiceURI || ''}`.toLowerCase();
      if (isLegacyRoboticVoiceName(vName)) continue;

      let score = -1;
      if (isBotanicalName) {
        if (vLang === 'en-in') score = 140;
        else if (vLang === 'en-us') score = 125;
        else if (vLang === 'en-gb') score = 120;
        else if (vLang.startsWith('en')) score = 95;
      } else if (effectiveLang === 'mr') {
        if (vLang === 'mr-in' || vLang === 'mr') score = 160;
        else if (vLang.startsWith('mr-')) score = 140;
      } else if (effectiveLang === 'hi') {
        if (vLang === 'hi-in' || vLang === 'hi') score = 160;
        else if (vLang.startsWith('hi-')) score = 140;
      } else {
        if (vLang === targetLocale) score = 150;
        else if (vLang === 'en-us') score = 135;
        else if (vLang === 'en-gb') score = 125;
        else if (vLang.startsWith('en')) score = 105;
      }

      if (score < 0) continue;

      const isNetworkOnly = !v.localService && /online|network/.test(vName);
      if (v.localService) {
        score += isOfflineNow ? 95 : 18;
      } else if (isNetworkOnly && isOfflineNow) {
        score -= 120;
      } else if (/natural|neural|online|wavenet|studio/.test(vName)) {
        score += 42;
      }

      if (/google/.test(vName)) score += 45;
      if (/(?:mrf|hia|hid|ena|ene|aarohi|swara|neerja|lekha|aditi|veena|heera|kalpana|raveena|kore|female)/.test(vName)) {
        score += 55;
      }
      if (/(?:\bmrm\b|\bprabhat\b|\bmadhur\b|\bmale\b)/.test(vName)) {
        score -= 18;
      }

      scored.push({ voice: v, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.voice || null;
  }

  private buildWebVoiceFallbackChain(
    lang: Language,
    isBotanicalName = false
  ): Array<SpeechSynthesisVoice | null> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices?.() || [];
    const effectiveLang: Language = isBotanicalName ? 'en' : lang;
    const primary = this.pickBestWebVoice(lang, isBotanicalName);
    const chain: Array<SpeechSynthesisVoice | null> = [];
    const seen = new Set<string>();
    const addVoice = (v: SpeechSynthesisVoice | null) => {
      if (!v) return;
      const key = `${v.voiceURI || ''}::${v.name || ''}::${v.lang || ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        chain.push(v);
      }
    };

    addVoice(primary);
    for (const v of voices) {
      const vLang = (v.lang || '').toLowerCase().replace('_', '-');
      const vLabel = `${v.name || ''} ${v.voiceURI || ''}`;
      if (isLegacyRoboticVoiceName(vLabel)) continue;
      const matchesTarget =
        effectiveLang === 'mr'
          ? vLang === 'mr-in' || vLang === 'mr' || vLang.startsWith('mr-')
          : effectiveLang === 'hi'
          ? vLang === 'hi-in' || vLang === 'hi' || vLang.startsWith('hi-')
          : vLang.startsWith('en');
      if (matchesTarget && v.localService) {
        addVoice(v);
      }
    }
    return chain;
  }

  private async pickBestNativeVoice(
    lang: Language,
    isBotanicalName = false
  ): Promise<{ locale: string; voiceIndex?: number; voiceLabel?: string; matched: boolean }> {
    const effectiveLang: Language = isBotanicalName ? 'en' : lang;
    const defaultLocale =
      effectiveLang === 'mr' ? 'mr-IN' : effectiveLang === 'hi' ? 'hi-IN' : 'en-IN';
    const nativeTts = getSafeNativeTtsPlugin();

    try {
      if (!this.nativeVoicesCache && nativeTts?.getSupportedVoices) {
        const res = await nativeTts.getSupportedVoices();
        this.nativeVoicesCache = Array.isArray(res?.voices) ? res.voices : [];
      }
      const voices = this.nativeVoicesCache;
      if (!voices || voices.length === 0) {
        return { locale: defaultLocale, matched: false };
      }

      const targetLocale = defaultLocale.toLowerCase();
      let bestIndex: number | undefined;
      let bestLocale = defaultLocale;
      let bestLabel = '';
      let bestScore = -9999;
      const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;

      for (let i = 0; i < voices.length; i++) {
        const v = voices[i];
        const vLang = String(v.lang || '').toLowerCase().replace('_', '-');
        const vName = `${v.name || ''} ${v.voiceURI || ''}`.toLowerCase();
        if (isLegacyRoboticVoiceName(vName)) continue;

        let score = -1;
        if (isBotanicalName) {
          if (vLang === 'en-in') score = 145;
          else if (vLang === 'en-us') score = 128;
          else if (vLang === 'en-gb') score = 120;
          else if (vLang.startsWith('en')) score = 95;
        } else if (effectiveLang === 'mr') {
          if (vLang === 'mr-in' || vLang === 'mr') score = 160;
          else if (vLang.startsWith('mr-')) score = 140;
        } else if (effectiveLang === 'hi') {
          if (vLang === 'hi-in' || vLang === 'hi') score = 160;
          else if (vLang.startsWith('hi-')) score = 140;
        } else {
          if (vLang === targetLocale) score = 150;
          else if (vLang === 'en-us') score = 135;
          else if (vLang === 'en-gb') score = 125;
          else if (vLang.startsWith('en')) score = 105;
        }

        if (score < 0) continue;

        const isNetworkOnly = /network/.test(vName) && !/local/.test(vName);
        if (v.localService || /local/.test(vName)) {
          score += isOfflineNow ? 90 : 35;
        } else if (isNetworkOnly && isOfflineNow) {
          score -= 110;
        }

        if (/google|mr-in-x-|hi-in-x-|en-in-x-|neural|natural|wavenet|studio/.test(vName)) {
          score += 48;
        }
        if (/(?:mrf|hia|hid|ena|ene|female|aarohi|swara|neerja|aditi|lekha|veena|kore)/.test(vName)) {
          score += 55;
        }
        if (/(?:mrm|hid-m|\bmale\b)/.test(vName)) {
          score -= 18;
        }

        if (score > bestScore) {
          bestScore = score;
          bestIndex = i;
          bestLocale = v.lang ? String(v.lang).replace('_', '-') : defaultLocale;
          bestLabel = v.name || v.voiceURI || bestLocale;
        }
      }

      if (bestIndex !== undefined) {
        return { locale: bestLocale, voiceIndex: bestIndex, voiceLabel: bestLabel, matched: true };
      }
    } catch {}

    return { locale: defaultLocale, matched: false };
  }

  /**
   * Tier 3 — Quality-Gated Cross-Device TTS Fallback (Capacitor Native Bridge -> Web Speech API)
   * NEVER plays robotic/outdated TTS: blocks silently and displays the trilingual upgrade notice
   * with a direct Play Store Install button for "Speech Recognition & Synthesis from Google".
   */
  private async speakTier3Tts(
    speciesId: string | null,
    text: string,
    lang: Language,
    token: number,
    options?: {
      snippetId?: string | null;
      isBotanicalName?: boolean;
      isAutoStart?: boolean;
      isQuickMode?: boolean;
      deferAfterCancel?: boolean;
      skipPendingSave?: boolean;
    }
  ): Promise<boolean> {
    const isBotanicalName = Boolean(options?.isBotanicalName);
    const snippetId = options?.snippetId ?? null;
    const smoothText = formatTextForNarration(text, lang, {
      isBotanicalName,
      applyOfflinePhonetics: true
    });

    if (!smoothText) {
      this.setState({ status: 'idle', activeSpeciesId: null, activeSnippetId: null, engine: null });
      return false;
    }

    // === STRICT TTS QUALITY GATE (Tier 3 Device TTS ONLY; Tier 1 & Tier 2 Kore Audio are NEVER gated) ===
    const nativeTts = getSafeNativeTtsPlugin();
    let nativeVoices: NativeTtsVoice[] = [];
    if (nativeTts?.getSupportedVoices) {
      try {
        if (!this.nativeVoicesCache || this.nativeVoicesCache.length === 0) {
          const res = await nativeTts.getSupportedVoices();
          this.nativeVoicesCache = Array.isArray(res?.voices) ? res.voices : [];
        }
        nativeVoices = this.nativeVoicesCache || [];
      } catch {}
    }
    if (token !== this.playbackToken) return false;

    const webVoices = await this.waitForWebSpeechVoices(500);
    if (token !== this.playbackToken) return false;

    const qualityVerdict = evaluateDeviceTtsQuality({
      lang,
      isBotanicalName,
      nativeVoices,
      webVoices
    });

    if (!qualityVerdict.allowed) {
      // Save pending playback so installing Google Speech Services & returning auto-plays this sound
      if (!options?.skipPendingSave) {
        if (speciesId) {
          this.pendingAfterTtsUpgrade = {
            kind: 'species',
            args: {
              speciesId,
              text,
              lang,
              voiceName: FAVOURITE_VOICE,
              isQuickMode: options?.isQuickMode
            }
          };
        } else if (snippetId) {
          this.pendingAfterTtsUpgrade = {
            kind: 'snippet',
            args: {
              snippetId,
              text,
              lang,
              isBotanicalName
            }
          };
        }
      }

      // Play ZERO garbled/robotic sound — show trilingual notice + direct Play Store Install button
      this.setState({
        status: 'idle',
        activeSpeciesId: null,
        activeSnippetId: null,
        activeParagraphIndex: -1,
        engine: null,
        errorMessage: null,
        ttsQualityBlock: {
          reason: qualityVerdict.reason || 'outdated_google_tts',
          lang,
          detectedEngineLabel: qualityVerdict.detectedEngineLabel,
          googleTtsInstalled: qualityVerdict.googleTtsInstalled,
          needsPlayStoreInstall: qualityVerdict.needsPlayStoreInstall,
          needsEngineSwitch: qualityVerdict.needsEngineSwitch,
          waitingForInstallResume: false
        }
      });
      return false;
    }

    // Quality Gate passed — clear any stale block banner before speaking
    if (this.state.ttsQualityBlock) {
      this.setState({ ttsQualityBlock: null });
    }
    this.pendingAfterTtsUpgrade = null;

    // 3A. Safe runtime Capacitor Native TTS Bridge (Android / iOS)
    if (nativeTts) {
      const paragraphChunks = splitIntoFluentParagraphChunks(
        smoothText,
        'native_paragraph',
        isBotanicalName
      );
      if (paragraphChunks.length > 0) {
        this.speechQueue = paragraphChunks;
        if (this.nativeStopPromise) {
          await Promise.race([
            this.nativeStopPromise,
            new Promise<void>((resolve) => setTimeout(resolve, 120))
          ]);
          if (token !== this.playbackToken) return false;
        }

        const pickedVoice = await this.pickBestNativeVoice(lang, isBotanicalName);
        if (token !== this.playbackToken) return false;

        if (pickedVoice.matched) {
          const timings = this.estimateTtsTimings(paragraphChunks, this.state.speechRateMultiplier || 1);
          const session = {
            mode: 'native' as const,
            speciesId,
            snippetId,
            lang,
            isBotanicalName,
            chunks: paragraphChunks,
            chunkStartSecs: timings.chunkStartSecs,
            totalDurationSec: timings.totalDurationSec,
            currentChunkIdx: 0,
            chunkStartedAtMs: Date.now(),
            pausedAtSec: 0,
            nativeLocale: pickedVoice.locale,
            nativeVoiceIndex: pickedVoice.voiceIndex
          };
          this.activePcmPlayback = null;
          this.isHtmlAudioPlaying = false;
          this.isHtmlAudioPaused = false;
          this.activeTtsSession = session;
          const nativeOk = await this.startTtsSessionFromIndex(session, 0, token);
          if (nativeOk || token !== this.playbackToken) {
            return nativeOk;
          }
        }
      }
    }

    // 3B. Cross-Device Web SpeechSynthesis Fallback
    return this.speakWebSpeechChunked(speciesId, smoothText, lang, token, {
      snippetId,
      isBotanicalName,
      isAutoStart: options?.isAutoStart,
      deferAfterCancel: options?.deferAfterCancel
    });
  }

  private waitForWebSpeechVoices(timeoutMs = 500): Promise<SpeechSynthesisVoice[]> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve([]);
    }
    const existing = window.speechSynthesis.getVoices?.() || [];
    if (existing.length > 0) {
      return Promise.resolve(existing);
    }
    return new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        try {
          window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
        } catch {}
        clearTimeout(timer);
        resolve(window.speechSynthesis.getVoices?.() || []);
      };
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', finish);
      } catch {}
      const timer = setTimeout(finish, timeoutMs);
    });
  }

  private async speakWebSpeechChunked(
    speciesId: string | null,
    smoothText: string,
    lang: Language,
    token: number,
    options?: {
      snippetId?: string | null;
      isBotanicalName?: boolean;
      isAutoStart?: boolean;
      deferAfterCancel?: boolean;
    }
  ): Promise<boolean> {
    const isBotanicalName = Boolean(options?.isBotanicalName);
    const snippetId = options?.snippetId ?? null;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (token === this.playbackToken) {
        this.setState({
          status: 'idle',
          activeSpeciesId: null,
          activeSnippetId: null,
          activeParagraphIndex: -1,
          engine: null,
          errorMessage: getLocalizedAudioError(lang)
        });
      }
      return false;
    }

    // Wait up to 500ms for voiceschanged (0ms when already loaded; essential for Samsung SM-T220)
    await this.waitForWebSpeechVoices(500);
    if (token !== this.playbackToken) return false;

    const clearTimers = () => {
      if (this.speechKeepAliveTimer) {
        clearInterval(this.speechKeepAliveTimer);
        this.speechKeepAliveTimer = null;
      }
      if (this.ttsWatchdogTimer) {
        clearTimeout(this.ttsWatchdogTimer);
        this.ttsWatchdogTimer = null;
      }
    };

    try {
      // Flush any residual utterance strictly before queueing the new speech buffer
      const wasBusy =
        window.speechSynthesis.speaking ||
        window.speechSynthesis.pending ||
        window.speechSynthesis.paused;
      if (wasBusy) {
        window.speechSynthesis.cancel();
        this.lastWebSpeechCancelAt = Date.now();
      }
      if (window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {}
      }

      const phrases = splitIntoFluentParagraphChunks(smoothText, 'web_sentence', isBotanicalName);
      if (phrases.length === 0) {
        this.setState({ status: 'idle', activeSpeciesId: null, activeSnippetId: null, engine: null });
        return false;
      }
      this.speechQueue = phrases;

      const timings = this.estimateTtsTimings(phrases, this.state.speechRateMultiplier || 1);
      const session = {
        mode: 'web' as const,
        speciesId,
        snippetId,
        lang,
        isBotanicalName,
        chunks: phrases,
        chunkStartSecs: timings.chunkStartSecs,
        totalDurationSec: timings.totalDurationSec,
        currentChunkIdx: 0,
        chunkStartedAtMs: Date.now(),
        pausedAtSec: 0
      };
      this.activePcmPlayback = null;
      this.isHtmlAudioPlaying = false;
      this.isHtmlAudioPaused = false;
      this.activeTtsSession = session;

      const targetLocale = isBotanicalName
        ? 'en-IN'
        : lang === 'mr'
        ? 'mr-IN'
        : lang === 'hi'
        ? 'hi-IN'
        : 'en-IN';
      const voiceChain = this.buildWebVoiceFallbackChain(lang, isBotanicalName);
      if (voiceChain.length === 0) {
        this.activeTtsSession = null;
        this.setState({
          status: 'idle',
          activeSpeciesId: null,
          activeSnippetId: null,
          activeParagraphIndex: -1,
          engine: null
        });
        return false;
      }
      let voiceChainIdx = 0;

      clearTimers();
      this.speechKeepAliveTimer = setInterval(() => {
        if (token !== this.playbackToken) {
          clearTimers();
          return;
        }
        try {
          if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {}
      }, 7000);

      let idx = 0;
      let anyUtteranceStarted = false;
      let failedChunks = 0;

      const speakNext = () => {
        if (token !== this.playbackToken) {
          clearTimers();
          return;
        }
        if (idx >= phrases.length) {
          clearTimers();
          this.activeUtterance = null;
          this.speechQueue = [];
          this.activeTtsSession = null;
          this.stopProgressTracker();
          const failedCompletely = !anyUtteranceStarted && failedChunks >= phrases.length;
          this.setState({
            status: 'idle',
            activeSpeciesId: null,
            activeSnippetId: null,
            activeParagraphIndex: -1,
            engine: null,
            currentTimeSec: 0,
            durationSec: 0,
            canSeek: false,
            errorMessage: failedCompletely ? getLocalizedAudioError(lang) : null
          });
          return;
        }

        const currentPhrase = phrases[idx];
        const launchUtterance = () => {
          if (token !== this.playbackToken) {
            clearTimers();
            return;
          }
          if (this.activeTtsSession === session) {
            session.currentChunkIdx = idx;
            session.chunkStartedAtMs = Date.now();
          }
          if (this.state.activeParagraphIndex !== currentPhrase.paragraphIndex) {
            this.setState({ activeParagraphIndex: currentPhrase.paragraphIndex });
          }

          const speedMult = this.state.speechRateMultiplier || 1;
          // Natural human conversational speed with clear pronunciation on every syllable
          const baseRate = isBotanicalName ? 0.86 : 0.90;
          const alertFactor = !isBotanicalName && currentPhrase.isSafetyAlert ? 0.96 : 1;
          const effectiveRate = Math.max(
            0.74,
            Math.min(1.22, Number((baseRate * speedMult * alertFactor).toFixed(2)))
          );
          const expressivePitch = isBotanicalName
            ? 1.0
            : currentPhrase.isSafetyAlert
            ? 0.98
            : 1.03;

          const chosenVoice = voiceChain[Math.min(voiceChainIdx, voiceChain.length - 1)] || null;
          const utter = new SpeechSynthesisUtterance(currentPhrase.text);
          utter.lang = chosenVoice?.lang || targetLocale;
          utter.rate = effectiveRate;
          utter.pitch = expressivePitch;
          utter.volume = 1.0;
          if (chosenVoice) utter.voice = chosenVoice;

          // Single-settlement guard prevents WebViews that fire both onerror & onend from duplicating chunks
          let settled = false;
          const detachUtterance = () => {
            utter.onstart = null;
            utter.onend = null;
            utter.onerror = null;
            if (this.activeUtterance === utter) {
              this.activeUtterance = null;
            }
          };

          utter.onstart = () => {
            if (token !== this.playbackToken || settled) return;
            anyUtteranceStarted = true;
            if (this.ttsWatchdogTimer) {
              clearTimeout(this.ttsWatchdogTimer);
              this.ttsWatchdogTimer = null;
            }
          };

          utter.onend = () => {
            if (token !== this.playbackToken || settled) return;
            settled = true;
            detachUtterance();
            anyUtteranceStarted = true;
            if (this.ttsWatchdogTimer) {
              clearTimeout(this.ttsWatchdogTimer);
              this.ttsWatchdogTimer = null;
            }
            idx += 1;
            if (idx >= phrases.length) {
              clearTimers();
              this.speechQueue = [];
              this.setState({
                status: 'idle',
                activeSpeciesId: null,
                activeSnippetId: null,
                activeParagraphIndex: -1,
                engine: null
              });
              return;
            }
            const pauseMs = currentPhrase.pauseAfterMs || 130;
            this.offlinePauseTimer = setTimeout(() => {
              this.offlinePauseTimer = null;
              speakNext();
            }, pauseMs);
          };

          utter.onerror = (ev) => {
            if (token !== this.playbackToken || settled) return;
            settled = true;
            detachUtterance();
            if (this.ttsWatchdogTimer) {
              clearTimeout(this.ttsWatchdogTimer);
              this.ttsWatchdogTimer = null;
            }
            const errCode = String((ev as SpeechSynthesisErrorEvent)?.error || '').toLowerCase();
            if (errCode === 'not-allowed' && options?.isAutoStart && speciesId) {
              clearTimers();
              this.pendingReplayArgs = {
                speciesId,
                text: smoothText,
                lang,
                voiceName: FAVOURITE_VOICE
              };
              this.setState({
                status: 'awaiting_gesture',
                activeSpeciesId: speciesId,
                activeSnippetId: snippetId,
                activeParagraphIndex: -1,
                engine: 'offline_speech'
              });
              this.attachOneTimeGestureResume();
              return;
            }
            if (errCode === 'interrupted' || errCode === 'canceled') {
              clearTimers();
              return;
            }

            // If the chosen voice failed (e.g. network-only voice while offline or broken mr-IN voice),
            // step down to the next fallback voice and retry the exact same chunk cleanly!
            if (voiceChainIdx + 1 < voiceChain.length) {
              voiceChainIdx += 1;
              try {
                window.speechSynthesis.cancel();
                this.lastWebSpeechCancelAt = Date.now();
              } catch {}
              this.offlinePauseTimer = setTimeout(() => {
                this.offlinePauseTimer = null;
                launchUtterance();
              }, 75);
              return;
            }

            failedChunks += 1;
            idx += 1;
            if (idx < phrases.length) {
              this.offlinePauseTimer = setTimeout(() => {
                this.offlinePauseTimer = null;
                speakNext();
              }, 90);
            } else {
              clearTimers();
              this.speechQueue = [];
              this.setState({
                status: 'idle',
                activeSpeciesId: null,
                activeSnippetId: null,
                activeParagraphIndex: -1,
                engine: null,
                errorMessage: !anyUtteranceStarted ? getLocalizedAudioError(lang) : null
              });
            }
          };

          // SM-T220 silent-hang watchdog on the very first utterance (steps down fallback voice before giving up)
          if (idx === 0) {
            if (this.ttsWatchdogTimer) clearTimeout(this.ttsWatchdogTimer);
            this.ttsWatchdogTimer = setTimeout(() => {
              this.ttsWatchdogTimer = null;
              if (
                token === this.playbackToken &&
                !settled &&
                !anyUtteranceStarted &&
                !window.speechSynthesis.speaking
              ) {
                settled = true;
                detachUtterance();
                try {
                  window.speechSynthesis.cancel();
                  this.lastWebSpeechCancelAt = Date.now();
                } catch {}
                if (voiceChainIdx + 1 < voiceChain.length) {
                  voiceChainIdx += 1;
                  this.offlinePauseTimer = setTimeout(() => {
                    this.offlinePauseTimer = null;
                    launchUtterance();
                  }, 75);
                  return;
                }
                clearTimers();
                this.setState({
                  status: 'idle',
                  activeSpeciesId: null,
                  activeSnippetId: null,
                  activeParagraphIndex: -1,
                  engine: null,
                  errorMessage: getLocalizedAudioError(lang)
                });
              }
            }, 3200);
          }

          this.activeUtterance = utter;
          window.speechSynthesis.speak(utter);
        };

        if (currentPhrase.prePauseMs && currentPhrase.prePauseMs > 0) {
          this.offlinePauseTimer = setTimeout(() => {
            this.offlinePauseTimer = null;
            launchUtterance();
          }, currentPhrase.prePauseMs);
        } else {
          launchUtterance();
        }
      };

      this.setState({
        status: 'playing',
        activeSpeciesId: speciesId,
        activeSnippetId: snippetId,
        activeParagraphIndex: phrases[0]?.paragraphIndex ?? 0,
        engine: 'offline_speech',
        isCurrentSavedOffline: false,
        errorMessage: null,
        currentTimeSec: 0,
        durationSec: timings.totalDurationSec,
        canSeek: phrases.length > 0
      });
      this.startProgressTracker();

      const recentlyCancelled = Date.now() - this.lastWebSpeechCancelAt < 50;
      if (options?.deferAfterCancel || wasBusy || recentlyCancelled) {
        this.offlinePauseTimer = setTimeout(() => {
          this.offlinePauseTimer = null;
          speakNext();
        }, 55);
      } else {
        speakNext();
      }
      return true;
    } catch {
      clearTimers();
      if (token === this.playbackToken) {
        this.activeTtsSession = null;
        this.stopProgressTracker();
        this.setState({
          status: 'idle',
          activeSpeciesId: null,
          activeSnippetId: null,
          activeParagraphIndex: -1,
          engine: null,
          currentTimeSec: 0,
          durationSec: 0,
          canSeek: false,
          errorMessage: getLocalizedAudioError(lang)
        });
      }
      return false;
    }
  }

  /**
   * Starts or resumes a Tier 3 TTS session (Native Android or Web SpeechSynthesis)
   * from any target chunk index so pause/resume and -10s/+10s seeking work instantaneously.
   */
  private async startTtsSessionFromIndex(
    session: NonNullable<UniversalAudioPlayerService['activeTtsSession']>,
    startIdx: number,
    token: number
  ): Promise<boolean> {
    const safeStartIdx = Math.max(0, Math.min(session.chunks.length - 1, startIdx));
    session.currentChunkIdx = safeStartIdx;
    session.chunkStartedAtMs = Date.now();
    const startSec = session.chunkStartSecs[safeStartIdx] ?? 0;

    if (session.mode === 'native') {
      const nativeTts = getSafeNativeTtsPlugin();
      if (!nativeTts) return false;

      if (this.nativeStopPromise) {
        await Promise.race([
          this.nativeStopPromise,
          new Promise<void>((resolve) => setTimeout(resolve, 220))
        ]);
        if (token !== this.playbackToken) return true;
      }

      this.setState({
        status: 'playing',
        activeSpeciesId: session.speciesId,
        activeSnippetId: session.snippetId,
        activeParagraphIndex: session.chunks[safeStartIdx]?.paragraphIndex ?? 0,
        engine: 'offline_speech',
        isCurrentSavedOffline: false,
        errorMessage: null,
        ttsQualityBlock: null,
        currentTimeSec: startSec,
        durationSec: session.totalDurationSec,
        canSeek: session.chunks.length > 0
      });
      this.startProgressTracker();

      this.isNativeTtsSpeaking = true;
      try {
        for (let i = safeStartIdx; i < session.chunks.length; i++) {
          if (token !== this.playbackToken) return true;
          const chunk = session.chunks[i];
          session.currentChunkIdx = i;
          session.chunkStartedAtMs = Date.now();

          if (i > safeStartIdx && chunk.prePauseMs && chunk.prePauseMs > 0) {
            await new Promise<void>((resolve) => {
              this.offlinePauseTimer = setTimeout(() => {
                this.offlinePauseTimer = null;
                resolve();
              }, chunk.prePauseMs);
            });
            if (token !== this.playbackToken) return true;
          }

          if (this.state.activeParagraphIndex !== chunk.paragraphIndex) {
            this.setState({ activeParagraphIndex: chunk.paragraphIndex });
          }

          const speedMult = this.state.speechRateMultiplier || 1;
          const baseRate = session.isBotanicalName ? 0.86 : 0.90;
          const alertFactor = !session.isBotanicalName && chunk.isSafetyAlert ? 0.96 : 1;
          const effectiveRate = Math.max(
            0.74,
            Math.min(1.22, Number((baseRate * speedMult * alertFactor).toFixed(2)))
          );
          const expressivePitch = session.isBotanicalName
            ? 1.0
            : chunk.isSafetyAlert
            ? 0.98
            : 1.03;

          const locale =
            session.nativeLocale ||
            (session.isBotanicalName
              ? 'en-IN'
              : session.lang === 'mr'
              ? 'mr-IN'
              : session.lang === 'hi'
              ? 'hi-IN'
              : 'en-IN');

          const speakPayload: {
            text: string;
            lang: string;
            rate: number;
            pitch: number;
            volume: number;
            category: string;
            voice?: number;
          } = {
            text: chunk.text,
            lang: locale,
            rate: effectiveRate,
            pitch: expressivePitch,
            volume: 1.0,
            category: 'ambient'
          };
          if (typeof session.nativeVoiceIndex === 'number') {
            speakPayload.voice = session.nativeVoiceIndex;
          }

          try {
            await nativeTts.speak(speakPayload);
          } catch {
            // CRITICAL: Android nativeTts.stop() rejects the in-flight speak() Promise on pause/seek/stop.
            // Never re-speak if the playbackToken has moved on!
            if (token !== this.playbackToken) return true;
            await nativeTts.speak({
              text: chunk.text,
              lang: locale,
              rate: effectiveRate,
              pitch: expressivePitch,
              volume: 1.0,
              category: 'ambient'
            });
          }

          if (token !== this.playbackToken) return true;
          if (i < session.chunks.length - 1 && chunk.pauseAfterMs > 0) {
            await new Promise<void>((resolve) => {
              this.offlinePauseTimer = setTimeout(() => {
                this.offlinePauseTimer = null;
                resolve();
              }, chunk.pauseAfterMs);
            });
            if (token !== this.playbackToken) return true;
          }
        }

        if (token === this.playbackToken) {
          this.isNativeTtsSpeaking = false;
          this.activeTtsSession = null;
          this.stopProgressTracker();
          this.setState({
            status: 'idle',
            activeSpeciesId: null,
            activeSnippetId: null,
            activeParagraphIndex: -1,
            engine: null,
            currentTimeSec: 0,
            durationSec: 0,
            canSeek: false
          });
        }
        return true;
      } catch {
        if (token === this.playbackToken) {
          this.isNativeTtsSpeaking = false;
          this.activeTtsSession = null;
          this.stopProgressTracker();
          return false;
        }
        return true;
      }
    }

    // Web SpeechSynthesis resume / seek path
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    const targetLocale = session.isBotanicalName
      ? 'en-IN'
      : session.lang === 'mr'
      ? 'mr-IN'
      : session.lang === 'hi'
      ? 'hi-IN'
      : 'en-IN';
    const voiceChain = this.buildWebVoiceFallbackChain(session.lang, session.isBotanicalName);
    if (voiceChain.length === 0) return false;

    const chosenVoice = voiceChain[0] || null;
    let idx = safeStartIdx;

    this.setState({
      status: 'playing',
      activeSpeciesId: session.speciesId,
      activeSnippetId: session.snippetId,
      activeParagraphIndex: session.chunks[safeStartIdx]?.paragraphIndex ?? 0,
      engine: 'offline_speech',
      isCurrentSavedOffline: false,
      errorMessage: null,
      currentTimeSec: startSec,
      durationSec: session.totalDurationSec,
      canSeek: session.chunks.length > 0
    });
    this.startProgressTracker();

    const speakChunk = () => {
      if (token !== this.playbackToken) return;
      if (idx >= session.chunks.length) {
        this.activeUtterance = null;
        this.activeTtsSession = null;
        this.stopProgressTracker();
        this.setState({
          status: 'idle',
          activeSpeciesId: null,
          activeSnippetId: null,
          activeParagraphIndex: -1,
          engine: null,
          currentTimeSec: 0,
          durationSec: 0,
          canSeek: false
        });
        return;
      }

      const phrase = session.chunks[idx];
      session.currentChunkIdx = idx;
      session.chunkStartedAtMs = Date.now();
      if (this.state.activeParagraphIndex !== phrase.paragraphIndex) {
        this.setState({ activeParagraphIndex: phrase.paragraphIndex });
      }

      const speedMult = this.state.speechRateMultiplier || 1;
      const baseRate = session.isBotanicalName ? 0.86 : 0.90;
      const alertFactor = !session.isBotanicalName && phrase.isSafetyAlert ? 0.96 : 1;
      const effectiveRate = Math.max(
        0.74,
        Math.min(1.22, Number((baseRate * speedMult * alertFactor).toFixed(2)))
      );
      const expressivePitch = session.isBotanicalName
        ? 1.0
        : phrase.isSafetyAlert
        ? 0.98
        : 1.03;

      const utter = new SpeechSynthesisUtterance(phrase.text);
      utter.lang = chosenVoice?.lang || targetLocale;
      utter.rate = effectiveRate;
      utter.pitch = expressivePitch;
      utter.volume = 1.0;
      if (chosenVoice) utter.voice = chosenVoice;

      let settled = false;
      utter.onend = () => {
        if (token !== this.playbackToken || settled) return;
        settled = true;
        idx += 1;
        const pauseMs = phrase.pauseAfterMs || 0;
        if (pauseMs > 0 && idx < session.chunks.length) {
          this.offlinePauseTimer = setTimeout(() => {
            this.offlinePauseTimer = null;
            speakChunk();
          }, pauseMs);
        } else {
          speakChunk();
        }
      };
      utter.onerror = () => {
        if (token !== this.playbackToken || settled) return;
        settled = true;
        idx += 1;
        speakChunk();
      };
      this.activeUtterance = utter;
      window.speechSynthesis.speak(utter);
    };

    this.offlinePauseTimer = setTimeout(() => {
      this.offlinePauseTimer = null;
      speakChunk();
    }, 45);
    return true;
  }

  /**
   * Tap-to-Speak for any species content snippet (botanical name, habitat note, bullet, translator).
   */
  public async speakSnippet(params: {
    snippetId: string;
    text: string;
    lang: Language;
    isBotanicalName?: boolean;
  }): Promise<void> {
    const rawText = String(params.text || '').trim();
    if (!rawText) return;

    if (
      this.state.activeSnippetId === params.snippetId &&
      (this.state.status === 'playing' || this.state.status === 'connecting')
    ) {
      this.stop();
      return;
    }

    const wasWebSpeechActive =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending);

    this.stop();
    const token = this.playbackToken;
    const voice: AiVoicePersona = FAVOURITE_VOICE;
    const isBotanicalName = Boolean(params.isBotanicalName);
    const speechLang: Language = isBotanicalName ? 'en' : params.lang;
    const expressiveText = formatTextForNarration(rawText, params.lang, {
      isBotanicalName,
      applyOfflinePhonetics: true
    });
    if (!expressiveText) return;

    // Synchronous user-gesture unlock BEFORE any await
    const ctx = this.unlockAudio();

    const memKey = `snip_${params.snippetId}_${speechLang}_${voice}`;
    const memPcm = this.pcmMemoryCache.get(memKey);
    if (memPcm && memPcm.byteLength > 200) {
      const ok = await this.playAudioBytesReliably({
        speciesId: null,
        audioBytes: memPcm,
        ctx,
        token,
        engine: 'offline_ai_vault',
        snippetId: params.snippetId,
        isSavedOffline: true
      });
      if (ok || token !== this.playbackToken) return;
    }

    const vaultPcm = await getOfflineVoiceClip(params.snippetId, speechLang, voice).catch(() => null);
    if (token !== this.playbackToken) return;
    if (vaultPcm && vaultPcm.byteLength > 200) {
      this.pcmMemoryCache.set(memKey, vaultPcm);
      const ok = await this.playAudioBytesReliably({
        speciesId: null,
        audioBytes: vaultPcm,
        ctx,
        token,
        engine: 'offline_ai_vault',
        snippetId: params.snippetId,
        isSavedOffline: true
      });
      if (ok || token !== this.playbackToken) return;
    }

    const isOfflineOnly =
      typeof localStorage !== 'undefined' && localStorage.getItem('offline_only_mode') === 'true';
    const hasNetwork = typeof navigator !== 'undefined' ? navigator.onLine && !isOfflineOnly : false;

    // Tier 2D: Sweet Kore AI Pronunciation & Section Narration (Web Preview online; auto-cached offline!)
    if (hasNetwork && !isStandaloneApkMode()) {
      this.setState({
        status: 'connecting',
        activeSpeciesId: null,
        activeSnippetId: params.snippetId,
        engine: 'ai_stream',
        errorMessage: null,
        ttsQualityBlock: null
      });
      const koreText = isBotanicalName ? rawText : expressiveText;
      const streamedOk = await this.streamOrPlayLiveKorePreview({
        cacheId: params.snippetId,
        speciesId: null,
        snippetId: params.snippetId,
        text: koreText,
        lang: speechLang,
        memKey,
        ctx,
        token
      }).catch(() => false);
      if (streamedOk || token !== this.playbackToken) return;
    }

    // Tier 3 Smart Cross-Device TTS (Offline / Standalone APK fallback)
    await this.speakTier3Tts(null, rawText, params.lang, token, {
      snippetId: params.snippetId,
      isBotanicalName,
      deferAfterCancel: wasWebSpeechActive
    });
  }

  /**
   * Main 3-Tier Species Audio Playback Entry Point:
   *  - Synchronously unlocks `window.__appAudio` + `AudioContext` inside the tap gesture
   *  - Tier 1: Offline Cached Audio (Memory -> Native Capacitor URI -> IndexedDB FileReader Data URL -> Bundled APK MP3/WAV)
   *  - Tier 2: Online HTTPS MP3 Stream Fallback (if offline missing/unsupported & online; auto-caches offline)
   *  - Tier 3: Smart Cross-Device TTS (Safe Capacitor Native TTS Bridge -> Web SpeechSynthesis)
   */
  public async speak(params: {
    speciesId: string;
    text: string;
    lang: Language;
    voiceName?: AiVoicePersona;
    isAutoStart?: boolean;
    isQuickMode?: boolean;
  }): Promise<void> {
    const cleanText = String(params.text || '').trim();
    if (!cleanText) return;

    const wasWebSpeechActive =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending);

    this.stop();
    const token = this.playbackToken;
    this.activeLang = params.lang;
    const voice: AiVoicePersona = FAVOURITE_VOICE;
    const isQuick = Boolean(params.isQuickMode);

    const isOfflineOnly =
      typeof localStorage !== 'undefined' && localStorage.getItem('offline_only_mode') === 'true';
    const hasNetwork = typeof navigator !== 'undefined' ? navigator.onLine && !isOfflineOnly : false;

    // 0. SYNCHRONOUS user-gesture unlock BEFORE any await (critical for Samsung SM-T220 WebView)
    const ctx = this.unlockAudio();
    const memKey = `${params.speciesId}_${params.lang}_${voice}`;

    // Quick 15s ID mode speaks concise summary via quality-gated Tier 3 TTS
    if (isQuick) {
      await this.speakTier3Tts(params.speciesId, cleanText, params.lang, token, {
        isAutoStart: params.isAutoStart,
        isQuickMode: true,
        deferAfterCancel: wasWebSpeechActive
      });
      return;
    }

    // Immediate visual feedback on tap (`connecting` -> `playing`) so SpeciesDetail handoff stays synchronized
    this.setState({
      status: 'connecting',
      activeSpeciesId: params.speciesId,
      activeSnippetId: null,
      engine: 'offline_ai_vault',
      errorMessage: null,
      ttsQualityBlock: null
    });

    // === TIER 1A: In-Memory Decoded/Cached Kore Audio (0ms) ===
    const memPcm = this.pcmMemoryCache.get(memKey);
    if (memPcm && memPcm.byteLength > 200) {
      const ok = await this.playAudioBytesReliably({
        speciesId: params.speciesId,
        audioBytes: memPcm,
        ctx,
        token,
        engine: 'offline_ai_vault',
        isSavedOffline: true
      });
      if (ok || token !== this.playbackToken) return;
    }

    // Check fast-path indicators so we don't stall when no offline audio pack is installed
    const isSubPointId = params.speciesId.includes('__pt_');
    const safeId = params.speciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const hasNativeSync = !isSubPointId && hasNativeAudioFileSync(params.speciesId, params.lang);
    const vaultHydrated = isOfflineVoiceKeyIndexHydrated();
    const hasVaultSync = vaultHydrated
      ? hasOfflineVoiceClipSync(params.speciesId, params.lang, voice) ||
        hasOfflineVoiceClipSync(safeId, params.lang, voice)
      : false;
    const mightHaveBundled =
      !isSubPointId &&
      this.bundledAudioAvailability !== 'absent' &&
      !this.isMissCached(this.bundledAudioMissCache, `${safeId}::${params.lang}`);

    // === TIER 1B: Extracted Native Disk Audio via Capacitor.convertFileSrc() / Filesystem ===
    if (hasNativeSync) {
      const nativeMedia = await getNativeAudioWebViewSrc(params.speciesId, params.lang).catch(() => null);
      if (token !== this.playbackToken) return;
      if (nativeMedia && this.isMimeSupportedByWebView(nativeMedia.mime)) {
        const ok = await this.playSourceOnGlobalAudio({
          src: nativeMedia.src,
          speciesId: params.speciesId,
          token,
          engine: 'offline_ai_vault',
          isSavedOffline: true
        });
        if (ok || token !== this.playbackToken) return;
      }

      const nativeBytes = await readNativeAudioFileBytes(params.speciesId, params.lang).catch(() => null);
      if (token !== this.playbackToken) return;
      if (nativeBytes && nativeBytes.byteLength > 200) {
        this.pcmMemoryCache.set(memKey, nativeBytes);
        const ok = await this.playAudioBytesReliably({
          speciesId: params.speciesId,
          audioBytes: nativeBytes,
          ctx,
          token,
          engine: 'offline_ai_vault',
          isSavedOffline: true
        });
        if (ok || token !== this.playbackToken) return;
      }
    }

    // === TIER 1C: IndexedDB Offline Kore Voice Vault ===
    if (!vaultHydrated || hasVaultSync) {
      const vaultBytes = await getOfflineVoiceClip(params.speciesId, params.lang, voice).catch(() => null);
      if (token !== this.playbackToken) return;
      if (vaultBytes && vaultBytes.byteLength > 200) {
        this.pcmMemoryCache.set(memKey, vaultBytes);
        const ok = await this.playAudioBytesReliably({
          speciesId: params.speciesId,
          audioBytes: vaultBytes,
          ctx,
          token,
          engine: 'offline_ai_vault',
          isSavedOffline: true
        });
        if (ok || token !== this.playbackToken) return;
      }
    }

    // === TIER 1D: Bundled Static APK/AAB Kore Audio (`./bundled-media/audio/<species_id>.mp3`) ===
    if (mightHaveBundled) {
      const bundledBytes = await this.tryReadBundledStaticAudio(params.speciesId, params.lang).catch(
        () => null
      );
      if (token !== this.playbackToken) return;
      if (bundledBytes && bundledBytes.byteLength > 200) {
        this.pcmMemoryCache.set(memKey, bundledBytes);
        void saveOfflineVoiceClip(params.speciesId, params.lang, voice, bundledBytes).catch(() => {});
        const ok = await this.playAudioBytesReliably({
          speciesId: params.speciesId,
          audioBytes: bundledBytes,
          ctx,
          token,
          engine: 'offline_ai_vault',
          isSavedOffline: true
        });
        if (ok || token !== this.playbackToken) return;
      }
    }

    // === TIER 2: Online HTTPS MP3/WAV Stream Fallback (when online & offline clip missing/failed) ===
    if (
      !isSubPointId &&
      hasNetwork &&
      !this.isMissCached(this.onlineMp3MissCache, `${safeId}::${params.lang}`)
    ) {
      const onlineBytes = await this.tryFetchOnlineHttpsMp3(params.speciesId, params.lang).catch(
        () => null
      );
      if (token !== this.playbackToken) return;
      if (onlineBytes && onlineBytes.byteLength > 200) {
        this.pcmMemoryCache.set(memKey, onlineBytes);
        void saveOfflineVoiceClip(params.speciesId, params.lang, voice, onlineBytes).catch(() => {});
        const ok = await this.playAudioBytesReliably({
          speciesId: params.speciesId,
          audioBytes: onlineBytes,
          ctx,
          token,
          engine: 'ai_stream',
          isSavedOffline: true
        });
        if (ok || token !== this.playbackToken) return;
      }
    }

    // === TIER 2D: Web Preview Progressive Live Kore AI Voice Stream (auto-cached permanently offline) ===
    if (!isSubPointId && hasNetwork && !isStandaloneApkMode()) {
      const streamedOk = await this.streamOrPlayLiveKorePreview({
        cacheId: params.speciesId,
        speciesId: params.speciesId,
        text: cleanText,
        lang: params.lang,
        memKey,
        ctx,
        token
      }).catch(() => false);
      if (streamedOk || token !== this.playbackToken) return;
    }

    // === TIER 3: Smart Cross-Device TTS Fallback (Capacitor Native Bridge -> Web SpeechSynthesis) ===
    await this.speakTier3Tts(params.speciesId, cleanText, params.lang, token, {
      isAutoStart: params.isAutoStart,
      deferAfterCancel: wasWebSpeechActive
    });
  }

  /**
   * Legacy diagnostic helper used by OfflineMediaPackManager.
   */
  public async playDiagnosticTestVoice(lang: Language): Promise<{
    source: 'extracted_pack' | 'bundled_audio' | 'ai_preview' | 'offline_tts';
    labelMr: string;
    labelHi: string;
    labelEn: string;
  }> {
    this.unlockAudio();
    const sampleSpeciesId = 'madhuca_longifolia';
    const sampleText =
      lang === 'en'
        ? 'Mahua, Madhuca longifolia. A keystone native forest tree of Pench Tiger Reserve.'
        : lang === 'hi'
        ? 'महुआ, वैज्ञानिक नाम Madhuca longifolia। पेंच टाइगर रिजर्व का प्रमुख स्थानीय वन वृक्ष है।'
        : 'मोह, शास्त्रीय नाव Madhuca longifolia. पेंच व्याघ्र प्रकल्पातील प्रमुख स्थानिक वनवृक्ष.';

    const nativeUri = await getNativeAudioWebViewSrc(sampleSpeciesId, lang).catch(() => null);
    const vaultPcm = await getOfflineVoiceClip(sampleSpeciesId, lang, FAVOURITE_VOICE).catch(() => null);
    if (nativeUri || vaultPcm) {
      await this.speak({ speciesId: sampleSpeciesId, text: sampleText, lang, voiceName: FAVOURITE_VOICE });
      return {
        source: 'extracted_pack',
        labelMr: 'ऑफलाईन Kore AI आवाज पॅक सुरू आहे (100% ऑफलाईन)',
        labelHi: 'ऑफलाइन Kore AI ऑडियो पैक चालू है (100% ऑफलाइन)',
        labelEn: 'Playing from Offline Kore AI Voice Pack (100% Offline)'
      };
    }

    const bundled = await this.tryReadBundledStaticAudio(sampleSpeciesId, lang);
    if (bundled) {
      await this.speak({ speciesId: sampleSpeciesId, text: sampleText, lang, voiceName: FAVOURITE_VOICE });
      return {
        source: 'bundled_audio',
        labelMr: 'अ‍ॅपमधील संग्रहित Kore आवाज सुरू आहे',
        labelHi: 'ऐप में संग्रहित Kore ऑडियो चालू है',
        labelEn: 'Playing from Bundled Static Kore Audio'
      };
    }

    await this.speak({ speciesId: sampleSpeciesId, text: sampleText, lang, voiceName: FAVOURITE_VOICE });
    if (!isStandaloneApkMode() && this.state.engine === 'ai_stream') {
      return {
        source: 'ai_preview',
        labelMr: 'ऑनलाइन MP3 Kore आवाज सुरू आहे',
        labelHi: 'ऑनलाइन MP3 Kore ऑडियो चालू है',
        labelEn: 'Playing Online MP3 Kore Voice'
      };
    }
    if (this.state.ttsQualityBlock) {
      return {
        source: 'offline_tts',
        labelMr: 'जुना / डाऊनग्रेड TTS इंजिन आढळल्यामुळे आवाज थांबवला आहे — Google Speech Services इंस्टॉल करा किंवा Kore पॅक डाउनलोड करा',
        labelHi: 'पुराना / डाउनग्रेड TTS इंजन मिलने के कारण आवाज़ रोकी गई — Google Speech Services इंस्टॉल करें या Kore पैक डाउनलोड करें',
        labelEn: 'Sound blocked due to outdated TTS engine — install Google Speech Services or download Kore Voice Pack'
      };
    }
    return {
      source: 'offline_tts',
      labelMr: 'डिव्हाइस ऑफलाईन TTS आवाज सुरू आहे (AI पॅक डाउनलोड केल्यास Kore आवाज मिळेल)',
      labelHi: 'डिवाइस ऑफलाइन TTS आवाज़ चालू है (AI पैक डाउनलोड करने पर Kore आवाज़ मिलेगी)',
      labelEn: 'Playing Native Offline TTS (Download AI Voice Pack ZIP for Kore Voice)'
    };
  }

  /**
   * Comprehensive Settings "Test Audio / ऑडिओ तपासा" Diagnostic:
   * Tests BOTH HTMLAudio/MP3 playback (via window.__appAudio) AND Quality-Gated Device TTS voices
   * (Native Capacitor TTS + Web SpeechSynthesis), reporting active engines & installed languages.
   */
  public async runComprehensiveAudioTest(lang: Language): Promise<AudioDiagnosticReport> {
    this.stop();
    const token = this.playbackToken;
    this.unlockAudio();

    // 1. Test HTMLAudio / MP3 playback engine with a clean universal WAV chime on window.__appAudio
    let mp3EngineOk = false;
    try {
      const chimeBlob = createDiagnosticChimeWavBlob();
      const chimeDataUrl = await blobToDataUrl(chimeBlob);
      mp3EngineOk = await this.playSourceOnGlobalAudio({
        src: chimeDataUrl,
        speciesId: null,
        snippetId: 'settings_audio_test_chime',
        token,
        engine: 'offline_ai_vault',
        isSavedOffline: true
      });
      if (mp3EngineOk) {
        await new Promise((r) => setTimeout(r, 290));
      }
    } catch {
      mp3EngineOk = false;
    }

    // 2. Check offline Kore audio availability
    const sampleSpeciesId = 'madhuca_longifolia';
    const hasNative = Boolean(await getNativeAudioWebViewSrc(sampleSpeciesId, lang).catch(() => null));
    const hasVault = Boolean(await getOfflineVoiceClip(sampleSpeciesId, lang, FAVOURITE_VOICE).catch(() => null));
    const hasBundled = Boolean(await this.tryReadBundledStaticAudio(sampleSpeciesId, lang).catch(() => null));
    const offlinePackSource: AudioDiagnosticReport['offlinePackSource'] =
      hasNative || hasVault ? 'extracted_pack' : hasBundled ? 'bundled_audio' : 'tts_only';

    // 3. Inspect installed TTS voices across Native Capacitor TTS Bridge + Web SpeechSynthesis
    const nativeTts = getSafeNativeTtsPlugin();
    const { nativeVoices, webVoices } = await this.queryFreshDeviceVoices();
    const allVoiceLangs = [
      ...nativeVoices.map((v) => String(v.lang || '').toLowerCase().replace('_', '-')),
      ...webVoices.map((v) => String(v.lang || '').toLowerCase().replace('_', '-'))
    ];

    const hasMarathiVoice = allVoiceLangs.some((l) => l === 'mr-in' || l === 'mr' || l.startsWith('mr-'));
    const hasHindiVoice = allVoiceLangs.some((l) => l === 'hi-in' || l === 'hi' || l.startsWith('hi-'));
    const hasEnglishVoice = allVoiceLangs.some((l) => l.startsWith('en'));
    const detectedVoiceCount = Math.max(nativeVoices.length, webVoices.length);

    const qualityVerdict = evaluateDeviceTtsQuality({
      lang,
      isBotanicalName: false,
      nativeVoices,
      webVoices
    });

    let activeEngineLabel = qualityVerdict.detectedEngineLabel || 'Web SpeechSynthesis';
    let activeVoiceLabel = 'Unavailable / Blocked';
    if (qualityVerdict.allowed) {
      if (nativeTts) {
        activeEngineLabel = qualityVerdict.detectedEngineLabel || 'Native Android TTS Bridge';
        const picked = await this.pickBestNativeVoice(lang, false);
        activeVoiceLabel = picked.voiceLabel || picked.locale;
      } else {
        const picked = this.pickBestWebVoice(lang, false);
        if (picked) {
          activeVoiceLabel = `${picked.name} (${picked.lang})`;
        }
      }
    }

    // 4. Play a live test voice phrase through Quality-Gated Tier 3 TTS (plays zero audio if blocked!)
    const testPhrase =
      lang === 'mr'
        ? 'नमस्कार! पेंच वनस्पती मार्गदर्शकाचा ऑडिओ आणि आवाज योग्य प्रकारे सुरू आहे.'
        : lang === 'hi'
        ? 'नमस्ते! पेंच वनस्पति गाइड का ऑडियो और आवाज़ सही तरीके से काम कर रहा है।'
        : 'Hello! Flora and Grassland Pench audio and voice guide are working properly.';

    let ttsEngineOk = false;
    if (token === this.playbackToken) {
      ttsEngineOk = await this.speakTier3Tts(null, testPhrase, lang, token, {
        snippetId: 'settings_audio_test_tts',
        skipPendingSave: false
      });
    }

    const ttsQualityBlocked = !qualityVerdict.allowed;

    const packTextMr =
      offlinePackSource === 'extracted_pack'
        ? 'ऑफलाइन Kore MP3/WAV पॅक उपलब्ध'
        : offlinePackSource === 'bundled_audio'
        ? 'अ‍ॅपमधील Kore ऑडिओ उपलब्ध'
        : 'ऑफलाइन ऑडिओ पॅक नाही (TTS सक्रिय)';
    const packTextHi =
      offlinePackSource === 'extracted_pack'
        ? 'ऑफ़लाइन Kore MP3/WAV पैक उपलब्ध'
        : offlinePackSource === 'bundled_audio'
        ? 'ऐप में Kore ऑडियो उपलब्ध'
        : 'ऑफ़लाइन ऑडियो पैक नहीं (TTS सक्रिय)';
    const packTextEn =
      offlinePackSource === 'extracted_pack'
        ? 'Offline Kore MP3/WAV Pack Ready'
        : offlinePackSource === 'bundled_audio'
        ? 'Bundled Kore Audio Ready'
        : 'No Offline Audio Pack (TTS Active)';

    return {
      mp3EngineOk,
      mp3DetailMr: mp3EngineOk ? `MP3/ऑडिओ प्लेअर सक्रिय (${packTextMr})` : 'MP3 प्लेअर ब्लॉक झालेला आहे',
      mp3DetailHi: mp3EngineOk ? `MP3/ऑडियो प्लेयर सक्रिय (${packTextHi})` : 'MP3 प्लेयर अवरुद्ध है',
      mp3DetailEn: mp3EngineOk ? `HTMLAudio / MP3 OK (${packTextEn})` : 'HTMLAudio / MP3 Blocked',
      ttsEngineOk,
      ttsQualityBlocked,
      ttsBlockReason: qualityVerdict.reason,
      activeEngineLabel,
      activeVoiceLabel,
      detectedVoiceCount,
      hasMarathiVoice,
      hasHindiVoice,
      hasEnglishVoice,
      offlinePackSource,
      summaryMr: ttsQualityBlocked
        ? `जुना / डाऊनग्रेड TTS (${activeEngineLabel}) — आवाज बंद ठेवला आहे. Google Speech Services डाउनलोड करा.`
        : mp3EngineOk || ttsEngineOk
        ? `इंजिन: ${activeEngineLabel} • आवाज: ${activeVoiceLabel}`
        : getLocalizedAudioError('mr'),
      summaryHi: ttsQualityBlocked
        ? `पुराना / डाउनग्रेड TTS (${activeEngineLabel}) — आवाज़ बंद रखी गई है। Google Speech Services डाउनलोड करें।`
        : mp3EngineOk || ttsEngineOk
        ? `इंजन: ${activeEngineLabel} • आवाज़: ${activeVoiceLabel}`
        : getLocalizedAudioError('hi'),
      summaryEn: ttsQualityBlocked
        ? `Outdated TTS (${activeEngineLabel}) — sound muted to prevent poor voice. Install Google Speech Services.`
        : mp3EngineOk || ttsEngineOk
        ? `Engine: ${activeEngineLabel} • Voice: ${activeVoiceLabel}`
        : getLocalizedAudioError('en')
    };
  }
}

export const universalAudioPlayer = new UniversalAudioPlayerService();
export const aiVoicePlayer = universalAudioPlayer;
