import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Globe,
  Info,
  Languages,
  Loader2,
  Mail,
  Minus,
  Moon,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Square,
  Sun,
  Trees,
  Type,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { AppSettings, BotanicalCorrection, GrassPhoto, GrassSpecies, Language, MonitorHealthState } from '../types';
import { IncrementalSyncResult } from '../services/offlineCacheService';
import { syncFirestoreNetworkState } from '../services/firebase';
import { triggerHaptic } from '../services/mobileAppCapabilities';
import { applyFontScale, getSavedFontScale } from '../utils/fontScale';
import { applySunlightMode, getSavedSunlightMode, SUNLIGHT_MODE_EVENT } from '../utils/sunlightMode';
import {
  aiVoicePlayer,
  universalAudioPlayer,
  AiBriefingMode,
  AiSpeechSpeed,
  AiVoiceSnapshot,
  type AudioDiagnosticReport
} from '../services/aiVoicePlayer';
import {
  viewportLayoutService,
  type DisplayInsetOverride,
  type ViewportLayoutSnapshot
} from '../services/viewportLayoutService';
import { detectMobileDevice } from '../utils/mobileTtsGuide';
import { OfflineMediaPackManager } from './OfflineMediaPackManager';
import { TtsSetupGuideModal } from './TtsSetupGuideModal';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  allSpecies: GrassSpecies[];
  cachedPhotos: GrassPhoto[];
  currentLang: Language;
  onUpdateSettings: (newSettings: AppSettings) => void;
  onOpenGlossary: () => void;
  onOpenMonitor: () => void;
  onOpenAbout?: () => void;
  onOpenAppInfoPrivacy?: () => void;
  monitorState?: MonitorHealthState;
  globalCorrections?: BotanicalCorrection[];
  onOpenDownloadModal?: () => void;
  onOfflineDownloadProgress?: (pct: number) => void;
  onOfflineDownloadComplete?: () => void;
  onSpeciesUpdated?: (updatedList: GrassSpecies[]) => void;
  onPhotosUpdated?: () => void;
  onOpenTranslator?: () => void;
  dataUpdatedAt?: number;
  isSyncingIncremental?: boolean;
  onCheckIncrementalUpdates?: () => Promise<IncrementalSyncResult>;
  forestSoundEnabled?: boolean;
  forestVolume?: number;
  onToggleForestSound?: () => void;
  onChangeForestVolume?: (vol: number) => void;
}

/**
 * Clean, Symbolic Native-Style Settings Screen
 * - Icon-first quick toggles & compact dialog controls (minimal words)
 * - Removed: Admin tab (hidden behind password in About), Offline Data & Storage,
 *   Observer Profile, and Maharashtra Forest Circles & Ecological Zones.
 */
export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  allSpecies,
  currentLang,
  onUpdateSettings,
  onOpenGlossary,
  onOpenAbout,
  onOpenAppInfoPrivacy,
  onPhotosUpdated,
  onOpenTranslator,
  forestSoundEnabled = false,
  forestVolume = 0.22,
  onToggleForestSound,
  onChangeForestVolume
}) => {
  const [offlineOnlyMode, setOfflineOnlyMode] = useState<boolean>(
    () => localStorage.getItem('offline_only_mode') === 'true'
  );
  const [sunlightMode, setSunlightMode] = useState<boolean>(() => getSavedSunlightMode());
  const [fontScale, setFontScale] = useState<number>(() => getSavedFontScale());
  const [voiceSnap, setVoiceSnap] = useState<AiVoiceSnapshot>(() => aiVoicePlayer.getSnapshot());
  const [layoutSnap, setLayoutSnap] = useState<ViewportLayoutSnapshot>(() =>
    viewportLayoutService.getSnapshot()
  );
  const [showLangDialog, setShowLangDialog] = useState(false);
  const [showTtsGuide, setShowTtsGuide] = useState(false);
  const [detectedPhoneLabel, setDetectedPhoneLabel] = useState<string>('');
  const [isTestingAudio, setIsTestingAudio] = useState(false);
  const [audioDiag, setAudioDiag] = useState<AudioDiagnosticReport | null>(null);

  useEffect(() => aiVoicePlayer.subscribe(setVoiceSnap), []);
  useEffect(() => viewportLayoutService.subscribe(setLayoutSnap), []);

  useEffect(() => {
    let active = true;
    void detectMobileDevice().then((info) => {
      if (active) setDetectedPhoneLabel(info.brandLabel);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onSunChange = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setSunlightMode(typeof detail === 'boolean' ? detail : getSavedSunlightMode());
    };
    window.addEventListener(SUNLIGHT_MODE_EVENT, onSunChange);
    return () => window.removeEventListener(SUNLIGHT_MODE_EVENT, onSunChange);
  }, []);

  const handleToggleOffline = () => {
    const next = !offlineOnlyMode;
    setOfflineOnlyMode(next);
    localStorage.setItem('offline_only_mode', String(next));
    syncFirestoreNetworkState();
    window.dispatchEvent(new Event('offline-only-mode-changed'));
    triggerHaptic(10);
  };

  const handleToggleSunlight = () => {
    const next = applySunlightMode(!sunlightMode);
    setSunlightMode(next);
    triggerHaptic(10);
  };

  const handleToggleAutoVoice = () => {
    aiVoicePlayer.setAutoPlayEnabled(!voiceSnap.autoPlayEnabled);
    triggerHaptic(8);
  };

  const handleSetFontScale = (next: number) => {
    const applied = applyFontScale(next);
    setFontScale(applied);
    triggerHaptic(6);
  };

  const handleSelectLanguage = (lang: Language) => {
    onUpdateSettings({ ...settings, language: lang });
    try {
      localStorage.setItem('app_language', lang);
    } catch {}
    setShowLangDialog(false);
    triggerHaptic(8);
  };

  const langDisplay =
    currentLang === 'mr' ? 'मराठी' : currentLang === 'hi' ? 'हिंदी' : 'English';

  return (
    <div className="w-full max-w-3xl mx-auto pb-6 min-w-0 space-y-5 animate-in fade-in duration-150">
      {/* 1. Symbolic 4-Tile Quick Controls Grid */}
      <section aria-label="Quick controls" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* Language */}
        <button
          type="button"
          onClick={() => setShowLangDialog(true)}
          className="glass-crystal-dark rounded-[22px] p-3.5 flex flex-col items-center justify-center gap-2 text-center min-h-[96px] hover:bg-white/[0.1] transition-transform cursor-pointer active:scale-[0.98]"
        >
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center">
            <Globe className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold text-white">
              {currentLang === 'mr' ? 'भाषा' : currentLang === 'hi' ? 'भाषा' : 'Language'}
            </div>
            <div className="text-[11px] text-emerald-300 font-medium mt-0.5">{langDisplay}</div>
          </div>
        </button>

        {/* Sunlight Mode */}
        <button
          type="button"
          onClick={handleToggleSunlight}
          className={`rounded-[22px] p-3.5 flex flex-col items-center justify-center gap-2 text-center min-h-[96px] border transition-transform cursor-pointer active:scale-[0.98] ${
            sunlightMode
              ? 'bg-amber-400/22 border-amber-300/55 text-white'
              : 'glass-crystal-dark border-white/12 text-white hover:bg-white/[0.1]'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
              sunlightMode
                ? 'bg-amber-400 text-[#1A1202] border-amber-300'
                : 'bg-white/[0.08] text-amber-300 border-white/15'
            }`}
          >
            {sunlightMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold text-white">
              {currentLang === 'mr' ? 'सूर्यप्रकाश' : currentLang === 'hi' ? 'धूप मोड' : 'Sunlight'}
            </div>
            <div className="text-[11px] text-emerald-200/75 mt-0.5">
              {sunlightMode
                ? currentLang === 'mr' ? 'सुरू' : 'On'
                : currentLang === 'mr' ? 'बंद' : 'Off'}
            </div>
          </div>
        </button>

        {/* Auto Voice Guide */}
        <button
          type="button"
          onClick={handleToggleAutoVoice}
          className={`rounded-[22px] p-3.5 flex flex-col items-center justify-center gap-2 text-center min-h-[96px] border transition-transform cursor-pointer active:scale-[0.98] ${
            voiceSnap.autoPlayEnabled
              ? 'bg-emerald-500/20 border-emerald-400/45 text-white'
              : 'glass-crystal-dark border-white/12 text-white hover:bg-white/[0.1]'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
              voiceSnap.autoPlayEnabled
                ? 'bg-emerald-500 text-[#041E11] border-emerald-300'
                : 'bg-white/[0.08] text-emerald-200/70 border-white/15'
            }`}
          >
            {voiceSnap.autoPlayEnabled ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5" />
            )}
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold text-white">
              {currentLang === 'mr' ? 'आवाज' : currentLang === 'hi' ? 'आवाज़' : 'Voice'}
            </div>
            <div className="text-[11px] text-emerald-200/75 mt-0.5">
              {voiceSnap.autoPlayEnabled
                ? currentLang === 'mr' ? 'स्वयंचलित' : 'Auto'
                : currentLang === 'mr' ? 'मॅन्युअल' : 'Manual'}
            </div>
          </div>
        </button>

        {/* Offline Only Mode */}
        <button
          type="button"
          onClick={handleToggleOffline}
          className={`rounded-[22px] p-3.5 flex flex-col items-center justify-center gap-2 text-center min-h-[96px] border transition-transform cursor-pointer active:scale-[0.98] ${
            offlineOnlyMode
              ? 'bg-amber-400/20 border-amber-300/50 text-white'
              : 'glass-crystal-dark border-white/12 text-white hover:bg-white/[0.1]'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
              offlineOnlyMode
                ? 'bg-amber-400 text-[#1A1202] border-amber-300'
                : 'bg-white/[0.08] text-emerald-300 border-white/15'
            }`}
          >
            {offlineOnlyMode ? <WifiOff className="w-5 h-5" /> : <Wifi className="w-5 h-5" />}
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold text-white">
              {currentLang === 'mr' ? 'ऑफलाईन' : currentLang === 'hi' ? 'ऑफ़लाइन' : 'Offline'}
            </div>
            <div className="text-[11px] text-emerald-200/75 mt-0.5">
              {offlineOnlyMode
                ? currentLang === 'mr' ? 'सुरू' : 'On'
                : currentLang === 'mr' ? 'ऑटो' : 'Auto'}
            </div>
          </div>
        </button>
      </section>

      {/* 2. Offline Media Packs (ZIP Auto-Extract to Targeted Species) */}
      <section aria-label="Offline packs">
        <OfflineMediaPackManager
          allSpecies={allSpecies}
          currentLang={currentLang}
          onPhotosUpdated={onPhotosUpdated}
        />
      </section>

      {/* 3. Display & Forest Sound Compact Controls */}
      <section className="glass-crystal-dark rounded-[24px] p-4 text-white divide-y divide-white/10">
        {/* Font Size Row */}
        <div className="pb-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/12 text-emerald-300 flex items-center justify-center shrink-0">
              <Type className="w-4 h-4" />
            </div>
            <span className="text-xs sm:text-sm font-semibold text-white truncate">
              {currentLang === 'mr' ? 'अक्षर आकार' : currentLang === 'hi' ? 'फ़ॉन्ट आकार' : 'Text Size'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSetFontScale(Math.max(0.85, Number((fontScale - 0.1).toFixed(2))))}
              aria-label="Decrease text size"
              className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSetFontScale(1.0)}
              className="min-w-[54px] h-9 px-2 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-xs font-mono font-bold text-emerald-200 tabular-nums cursor-pointer"
            >
              {Math.round(fontScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleSetFontScale(Math.min(1.3, Number((fontScale + 0.1).toFixed(2))))}
              aria-label="Increase text size"
              className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Display Safe-Area & Android Navigation Bar Safeguard Row */}
        <div className="py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/12 text-emerald-300 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-semibold text-white truncate">
                  {currentLang === 'mr'
                    ? 'तळाची नेव्हिगेशन सुरक्षितता'
                    : currentLang === 'hi'
                    ? 'निचली नेविगेशन सुरक्षा'
                    : 'Bottom Bar Safe-Area'}
                </span>
                <span className="block text-[11px] text-emerald-200/75 truncate">
                  {layoutSnap.detectedNavMode === 'three-button'
                    ? currentLang === 'mr'
                      ? '३-बटण बार आढळला'
                      : currentLang === 'hi'
                      ? '3-बटन बार मिला'
                      : '3-Button Bar Detected'
                    : layoutSnap.detectedNavMode === 'gesture'
                    ? currentLang === 'mr'
                      ? 'जेश्चर बार आढळला'
                      : currentLang === 'hi'
                      ? 'जेस्चर बार मिला'
                      : 'Gesture Bar Detected'
                    : currentLang === 'mr'
                    ? 'स्वयंचलित स्क्रीन जुळवणी'
                    : currentLang === 'hi'
                    ? 'स्वचालित स्क्रीन समायोजन'
                    : 'Auto Screen Fit'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                viewportLayoutService.forceRecalculate();
              }}
              aria-label={
                currentLang === 'mr'
                  ? 'लेआउट पुन्हा तपासा'
                  : currentLang === 'hi'
                  ? 'लेआउट रीफ्रेश करें'
                  : 'Refresh layout'
              }
              title={
                currentLang === 'mr'
                  ? 'लेआउट पुन्हा तपासा'
                  : currentLang === 'hi'
                  ? 'लेआउट रीफ्रेश करें'
                  : 'Refresh layout'
              }
              className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] active:scale-95 flex items-center justify-center text-emerald-200 transition-transform cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5 pl-12">
            {(
              [
                {
                  id: 'auto',
                  mr: 'ऑटो',
                  hi: 'ऑटो',
                  en: 'Auto'
                },
                {
                  id: 'gesture',
                  mr: 'जेश्चर',
                  hi: 'जेस्चर',
                  en: 'Gesture'
                },
                {
                  id: 'three-button',
                  mr: '३-बटण',
                  hi: '3-बटन',
                  en: '3-Button'
                }
              ] as const
            ).map((opt) => {
              const active = layoutSnap.insetOverride === opt.id;
              const label =
                currentLang === 'mr' ? opt.mr : currentLang === 'hi' ? opt.hi : opt.en;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    viewportLayoutService.setInsetOverride(opt.id as DisplayInsetOverride);
                  }}
                  aria-pressed={active}
                  className={`h-8 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/25 border-emerald-400/45 text-emerald-100'
                      : 'bg-white/[0.08] border-transparent text-emerald-200/75 hover:bg-white/[0.15]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Speed & Briefing Length Row */}
        <div className="py-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/12 text-emerald-300 flex items-center justify-center shrink-0">
                <Volume2 className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {currentLang === 'mr'
                  ? 'आवाज वेग'
                  : currentLang === 'hi'
                  ? 'आवाज़ गति'
                  : 'Voice Speed'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {([0.85, 1, 1.15] as AiSpeechSpeed[]).map((spd) => {
                const active = voiceSnap.speechRateMultiplier === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      aiVoicePlayer.setSpeechRateMultiplier(spd);
                    }}
                    aria-pressed={active}
                    className={`min-w-[46px] h-9 px-2 rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/25 border-emerald-400/45 text-emerald-100'
                        : 'bg-white/[0.08] border-transparent text-emerald-200/75 hover:bg-white/[0.15]'
                    }`}
                  >
                    {spd === 1 ? '1.0×' : `${spd}×`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-emerald-200/80 pl-12">
              {currentLang === 'mr'
                ? 'माहिती लांबी'
                : currentLang === 'hi'
                ? 'विवरण लंबाई'
                : 'Briefing Length'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {(['full', 'quick'] as AiBriefingMode[]).map((mode) => {
                const active = voiceSnap.briefingMode === mode;
                const label =
                  mode === 'full'
                    ? currentLang === 'mr'
                      ? 'संपूर्ण'
                      : currentLang === 'hi'
                      ? 'पूर्ण'
                      : 'Full'
                    : currentLang === 'mr'
                    ? 'झटपट १५s'
                    : currentLang === 'hi'
                    ? 'त्वरित 15s'
                    : 'Quick 15s';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      aiVoicePlayer.setBriefingMode(mode);
                    }}
                    aria-pressed={active}
                    className={`h-8 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? mode === 'quick'
                          ? 'bg-amber-400/25 border-amber-300/45 text-amber-100'
                          : 'bg-emerald-500/25 border-emerald-400/45 text-emerald-100'
                        : 'bg-white/[0.08] border-transparent text-emerald-200/75 hover:bg-white/[0.15]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Test Audio / ऑडिओ तपासा — Verifies MP3/HTMLAudio + Device TTS Voices */}
          <div className="pt-2 border-t border-white/8 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-emerald-200/85 pl-12">
                {currentLang === 'mr'
                  ? 'ऑडिओ व आवाज चाचणी'
                  : currentLang === 'hi'
                  ? 'ऑडियो व आवाज़ जाँच'
                  : 'Audio & Voice Check'}
              </span>
              <button
                type="button"
                onClick={async () => {
                  triggerHaptic(10);
                  if (
                    voiceSnap.activeSnippetId === 'settings_audio_test_tts' &&
                    (voiceSnap.status === 'playing' || voiceSnap.status === 'connecting')
                  ) {
                    universalAudioPlayer.stop();
                    return;
                  }
                  universalAudioPlayer.unlockAudio();
                  setIsTestingAudio(true);
                  try {
                    const report = await universalAudioPlayer.runComprehensiveAudioTest(currentLang);
                    setAudioDiag(report);
                  } finally {
                    setIsTestingAudio(false);
                  }
                }}
                disabled={isTestingAudio}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer active:scale-95 ${
                  voiceSnap.activeSnippetId === 'settings_audio_test_tts' &&
                  voiceSnap.status === 'playing'
                    ? 'bg-amber-400 text-[#1A1202] border-amber-300'
                    : 'bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border-emerald-400/45'
                }`}
              >
                {isTestingAudio ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : voiceSnap.activeSnippetId === 'settings_audio_test_tts' &&
                  voiceSnap.status === 'playing' ? (
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                )}
                <span>
                  {voiceSnap.activeSnippetId === 'settings_audio_test_tts' &&
                  voiceSnap.status === 'playing'
                    ? currentLang === 'mr'
                      ? 'थांबवा'
                      : currentLang === 'hi'
                      ? 'रोकें'
                      : 'Stop'
                    : currentLang === 'mr'
                    ? 'ऑडिओ तपासा'
                    : currentLang === 'hi'
                    ? 'ऑडियो जाँचें'
                    : 'Test Audio'}
                </span>
              </button>
            </div>

            {audioDiag && (
              <div className="ml-0 sm:ml-12 rounded-2xl bg-black/35 border border-white/12 p-3 text-[11px] space-y-1.5 text-emerald-100/90">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {currentLang === 'mr'
                      ? audioDiag.mp3DetailMr
                      : currentLang === 'hi'
                      ? audioDiag.mp3DetailHi
                      : audioDiag.mp3DetailEn}
                  </span>
                </div>
                <div className="text-emerald-100/80">
                  {currentLang === 'mr'
                    ? audioDiag.summaryMr
                    : currentLang === 'hi'
                    ? audioDiag.summaryHi
                    : audioDiag.summaryEn}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] font-semibold">
                  <span
                    className={`px-2 py-0.5 rounded-lg border ${
                      audioDiag.hasMarathiVoice
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                    }`}
                  >
                    mr-IN: {audioDiag.hasMarathiVoice ? 'OK' : audioDiag.hasHindiVoice ? 'hi-IN Fallback' : 'Default'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg border ${
                      audioDiag.hasHindiVoice
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-white/10 border-white/15 text-emerald-200/70'
                    }`}
                  >
                    hi-IN: {audioDiag.hasHindiVoice ? 'OK' : '—'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg border ${
                      audioDiag.hasEnglishVoice
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-white/10 border-white/15 text-emerald-200/70'
                    }`}
                  >
                    en-IN/US: {audioDiag.hasEnglishVoice ? 'OK' : '—'}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-white/8 border border-white/12 text-emerald-200/80">
                    Voices: {audioDiag.detectedVoiceCount}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Forest Ambience Row */}
        {onToggleForestSound && (
          <div className="pt-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/12 text-emerald-300 flex items-center justify-center shrink-0">
                  <Trees className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-white truncate">
                  {currentLang === 'mr'
                    ? 'जंगल ध्वनी'
                    : currentLang === 'hi'
                    ? 'जंगल ध्वनि'
                    : 'Forest Ambience'}
                </span>
              </div>

              <button
                type="button"
                onClick={onToggleForestSound}
                aria-pressed={forestSoundEnabled}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  forestSoundEnabled
                    ? 'bg-emerald-500 text-[#041E11]'
                    : 'bg-white/[0.08] hover:bg-white/[0.15] text-emerald-100'
                }`}
              >
                {forestSoundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span>
                  {forestSoundEnabled
                    ? currentLang === 'mr' ? 'सुरू' : 'On'
                    : currentLang === 'mr' ? 'बंद' : 'Off'}
                </span>
              </button>
            </div>

            {forestSoundEnabled && onChangeForestVolume && (
              <div className="flex items-center gap-3 pl-12 pr-1">
                <input
                  type="range"
                  min={0.08}
                  max={0.95}
                  step={0.05}
                  value={forestVolume}
                  onChange={(e) => onChangeForestVolume(parseFloat(e.target.value))}
                  aria-label="Forest sound volume"
                  className="w-full h-1.5 accent-emerald-400 cursor-pointer"
                />
                <span className="text-xs font-mono text-emerald-200 tabular-nums w-9 text-right">
                  {Math.round((forestVolume / 0.95) * 100)}%
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Native Interactive Action List */}
      <section className="glass-crystal-dark rounded-[24px] overflow-hidden text-white divide-y divide-white/10">
        <button
          type="button"
          onClick={() => setShowTtsGuide(true)}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-400/18 border border-amber-300/30 text-amber-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-white truncate">
              {currentLang === 'mr'
                ? 'मोबाईल TTS सेटिंग्ज'
                : currentLang === 'hi'
                ? 'मोबाइल TTS सेटिंग्स'
                : 'Mobile TTS Setup'}
            </span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {detectedPhoneLabel && (
              <span className="text-[11px] text-emerald-200/70 max-w-[110px] truncate">
                {detectedPhoneLabel}
              </span>
            )}
            <ChevronRight className="w-4 h-4 text-emerald-200/55 shrink-0" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenGlossary}
          className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/18 border border-emerald-400/25 text-emerald-300 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-white truncate">
              {currentLang === 'mr'
                ? 'वनस्पती शब्दकोश'
                : currentLang === 'hi'
                ? 'वनस्पति शब्दकोश'
                : 'Botanical Glossary'}
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-emerald-200/55 shrink-0" />
        </button>

        {onOpenTranslator && (
          <button
            type="button"
            onClick={onOpenTranslator}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/18 border border-emerald-400/25 text-emerald-300 flex items-center justify-center shrink-0">
                <Languages className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold text-white truncate">
                {currentLang === 'mr'
                  ? 'भाषांतर'
                  : currentLang === 'hi'
                  ? 'अनुवाद'
                  : 'Translator'}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-emerald-200/55 shrink-0" />
          </button>
        )}

        {onOpenAppInfoPrivacy && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onOpenAppInfoPrivacy();
            }}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/18 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold text-white truncate">
                {currentLang === 'mr'
                  ? 'अ‍ॅप माहिती व गोपनीयता'
                  : currentLang === 'hi'
                  ? 'ऐप जानकारी व गोपनीयता'
                  : 'App Info & Privacy'}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-emerald-200/55 shrink-0" />
          </button>
        )}

        {onOpenAbout && (
          <button
            type="button"
            onClick={onOpenAbout}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/18 border border-emerald-400/25 text-emerald-300 flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold text-white truncate">
                {currentLang === 'mr'
                  ? 'अ‍ॅप माहिती'
                  : currentLang === 'hi'
                  ? 'ऐप परिचय'
                  : 'About'}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-emerald-200/55 shrink-0" />
          </button>
        )}

        <div className="px-4 py-3">
          <PWAInstallButton currentLang={currentLang} />
        </div>
      </section>

      {/* 5. Clean Settings Attribution Footer */}
      <footer
        data-no-dom-translate="true"
        className="pt-2 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left text-xs text-emerald-100/80"
      >
        <span className="font-semibold text-emerald-300">
          Compiled and designed by Govind Mendhe, Forest Guard, Pench Tiger Reserve
        </span>
        <a
          href="mailto:govind.mendhe@gmail.com"
          className="inline-flex items-center justify-center sm:justify-end gap-1.5 font-medium text-emerald-100/85 hover:text-white transition-colors shrink-0"
        >
          <Mail className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>govind.mendhe@gmail.com</span>
        </a>
      </footer>

      {/* Language Picker Dialog Box */}
      {showLangDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Language"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLangDialog(false);
          }}
        >
          <div className="w-full max-w-xs rounded-[24px] bg-[#081F15] border border-white/14 p-4 space-y-3 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-300" />
                <span className="text-sm font-bold">
                  {currentLang === 'mr' ? 'भाषा निवडा' : currentLang === 'hi' ? 'भाषा चुनें' : 'Language'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowLangDialog(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2" data-no-dom-translate="true">
              {(
                [
                  { id: 'mr', title: 'मराठी', sub: 'Marathi' },
                  { id: 'hi', title: 'हिंदी', sub: 'Hindi' },
                  { id: 'en', title: 'English', sub: 'English' }
                ] as const
              ).map((item) => {
                const active = currentLang === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectLanguage(item.id)}
                    className={`w-full min-h-[48px] px-4 rounded-2xl border flex items-center justify-between text-left transition-transform cursor-pointer ${
                      active
                        ? 'bg-emerald-500 border-emerald-300 text-[#041E11] font-bold'
                        : 'bg-white/[0.06] border-white/12 text-white hover:bg-white/[0.12]'
                    }`}
                  >
                    <span className="text-sm">{item.title}</span>
                    <span className={`text-xs ${active ? 'text-[#041E11]/75' : 'text-emerald-200/60'}`}>
                      {item.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Brand-Aware Mobile TTS Setup Guide Dialog */}
      {showTtsGuide && (
        <TtsSetupGuideModal
          currentLang={currentLang}
          onClose={() => setShowTtsGuide(false)}
        />
      )}
    </div>
  );
};
