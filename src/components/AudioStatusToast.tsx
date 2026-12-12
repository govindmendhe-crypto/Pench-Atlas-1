import React, { useEffect, useState } from 'react';
import {
  VolumeX,
  X,
  Download,
  ExternalLink,
  RefreshCw,
  Headphones,
  HelpCircle,
  CheckCircle2
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Language } from '../types';
import {
  universalAudioPlayer,
  type TtsQualityBlockInfo
} from '../services/universalAudioPlayer';
import {
  GOOGLE_TTS_PLAY_STORE_URL,
  openDeviceTtsInstaller,
  openGoogleSpeechPlayStore
} from '../utils/mobileTtsGuide';

interface AudioStatusToastProps {
  currentLang: Language;
  onOpenVoicePackSettings?: () => void;
  onOpenTtsGuide?: () => void;
}

interface TrilingualNoticeCopy {
  en: string;
  mr: string;
  hi: string;
}

function getTrilingualNoticeCopy(block: TtsQualityBlockInfo): TrilingualNoticeCopy {
  if (block.reason === 'non_google_engine') {
    return {
      en: 'Sound is muted because this device uses an older system TTS engine instead of Google. Please switch Preferred TTS Engine to "Speech Recognition & Synthesis from Google" (or install the Kore Voice Pack).',
      mr: 'या मोबाईलमध्ये Google ऐवजी जुना / डाऊनग्रेड TTS इंजिन सुरू असल्यामुळे अ‍ॅप आवाज वाजवणार नाही. कृपया TTS सेटिंग्जमध्ये "Speech Recognition & Synthesis from Google" निवडा किंवा Kore आवाज पॅक डाउनलोड करा.',
      hi: 'इस मोबाइल में Google के बजाय पुराना / डाउनग्रेड TTS इंजन चालू होने के कारण ऐप आवाज़ नहीं चलाएगा। कृपया TTS सेटिंग्स में "Speech Recognition & Synthesis from Google" चुनें या Kore ऑडियो पैक डाउनलोड करें।'
    };
  }

  if (block.reason === 'missing_language_voice') {
    return {
      en: 'Sound is disabled because your device TTS is missing or outdated for this language. Install/update "Speech Recognition & Synthesis from Google" from Play Store (or download the Kore Voice Pack).',
      mr: 'या भाषेचा अद्ययावत TTS आवाज नसल्यामुळे खराब आवाज टाळण्यासाठी अ‍ॅप आवाज वाजवणार नाही. कृपया Play Store वरून "Speech Recognition & Synthesis from Google" डाउनलोड/अपडेट करा किंवा Kore आवाज पॅक वापरा.',
      hi: 'इस भाषा की अपडेटेड TTS आवाज़ न होने के कारण खराब आवाज़ से बचने के लिए ऐप आवाज़ नहीं चलाएगा। कृपया Play Store से "Speech Recognition & Synthesis from Google" डाउनलोड/अपडेट करें या Kore ऑडियो पैक उपयोग करें।'
    };
  }

  return {
    en: 'Because this device has an outdated / downgraded TTS engine, the app will not play sound. Download "Speech Recognition & Synthesis from Google" from Play Store first — once installed, return here to play the sound.',
    mr: 'या मोबाईलमध्ये जुना / डाऊनग्रेड TTS इंजिन असल्यामुळे खराब आवाज टाळण्यासाठी अ‍ॅप आवाज वाजवणार नाही. कृपया आधी Play Store वरून "Speech Recognition & Synthesis from Google" डाउनलोड करा — इंस्टॉल झाल्यावर परत येताच आवाज सुरू होईल.',
    hi: 'इस मोबाइल में पुराना / डाउनग्रेड TTS इंजन होने के कारण खराब आवाज़ से बचने के लिए ऐप आवाज़ नहीं चलाएगा। कृपया पहले Play Store से "Speech Recognition & Synthesis from Google" डाउनलोड करें — इंस्टॉल के बाद वापस आते ही आवाज़ शुरू हो जाएगी।'
  };
}

/**
 * Global Non-Blocking Audio Feedback & Trilingual TTS Quality Gate Notice:
 * - When a phone has an old/downgraded TTS engine or lacks "Speech Recognition & Synthesis from Google",
 *   the player outputs ZERO garbled audio and displays this clear English + Marathi + Hindi notice
 *   with a direct Play Store Install button (auto-playing the sound once the user installs and returns).
 * - Never triggers for Tier 1 (Kore Offline Voice Pack) or Tier 2 (Kore Online MP3) audio.
 */
export const AudioStatusToast: React.FC<AudioStatusToastProps> = ({
  currentLang,
  onOpenVoicePackSettings,
  onOpenTtsGuide
}) => {
  const [errorMessage, setErrorMessage] = useState<string | null>(
    () => universalAudioPlayer.getSnapshot().errorMessage
  );
  const [ttsBlock, setTtsBlock] = useState<TtsQualityBlockInfo | null>(
    () => universalAudioPlayer.getSnapshot().ttsQualityBlock
  );
  const [isRechecking, setIsRechecking] = useState(false);

  const isNativeAndroid = (() => {
    try {
      return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    return universalAudioPlayer.subscribe((snap) => {
      setErrorMessage(snap.errorMessage);
      setTtsBlock(snap.ttsQualityBlock);
    });
  }, []);

  useEffect(() => {
    if (!errorMessage || ttsBlock) return;
    const timer = window.setTimeout(() => {
      universalAudioPlayer.clearError();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [errorMessage, ttsBlock]);

  if (ttsBlock) {
    const copy = getTrilingualNoticeCopy(ttsBlock);
    const orderedLines: Array<{ code: 'EN' | 'मराठी' | 'हिन्दी'; lang: Language; text: string }> =
      currentLang === 'mr'
        ? [
            { code: 'मराठी', lang: 'mr', text: copy.mr },
            { code: 'हिन्दी', lang: 'hi', text: copy.hi },
            { code: 'EN', lang: 'en', text: copy.en }
          ]
        : currentLang === 'hi'
        ? [
            { code: 'हिन्दी', lang: 'hi', text: copy.hi },
            { code: 'मराठी', lang: 'mr', text: copy.mr },
            { code: 'EN', lang: 'en', text: copy.en }
          ]
        : [
            { code: 'EN', lang: 'en', text: copy.en },
            { code: 'मराठी', lang: 'mr', text: copy.mr },
            { code: 'हिन्दी', lang: 'hi', text: copy.hi }
          ];

    const showPlayStorePrimary =
      ttsBlock.needsPlayStoreInstall || !ttsBlock.googleTtsInstalled;

    const handleDirectPlayStoreDownload = () => {
      universalAudioPlayer.markAwaitingPlayStoreInstall();
      openGoogleSpeechPlayStore();
    };

    const handleOpenTtsSettings = async () => {
      universalAudioPlayer.markAwaitingPlayStoreInstall();
      const opened = await openDeviceTtsInstaller();
      if (!opened && onOpenTtsGuide) {
        onOpenTtsGuide();
      }
    };

    const handleManualRecheck = async () => {
      setIsRechecking(true);
      try {
        await universalAudioPlayer.retryAfterTtsUpgrade();
      } finally {
        setIsRechecking(false);
      }
    };

    const playStoreLabel =
      currentLang === 'mr'
        ? 'Google Speech Services डाउनलोड करा (Play Store)'
        : currentLang === 'hi'
        ? 'Google Speech Services डाउनलोड करें (Play Store)'
        : 'Download Speech Recognition & Synthesis (Play Store)';

    return (
      <div
        role="alert"
        aria-live="assertive"
        data-no-dom-translate="true"
        className="fixed bottom-[calc(var(--app-nav-height)+var(--banner-height)+var(--sab)+0.75rem)] left-[max(0.75rem,var(--sal))] right-[max(0.75rem,var(--sar))] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-lg z-50 rounded-2xl bg-[#081F15] border border-amber-400/60 shadow-[0_20px_48px_rgba(0,0,0,0.72)] text-white overflow-hidden"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#1A1306] border-b border-amber-400/25">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <VolumeX className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-[13px] font-bold text-amber-200 leading-tight truncate">
                {currentLang === 'mr'
                  ? 'आवाज बंद — जुना / डाऊनग्रेड TTS'
                  : currentLang === 'hi'
                  ? 'आवाज़ बंद — पुराना / डाउनग्रेड TTS'
                  : 'Sound Disabled — Outdated TTS Engine'}
              </p>
              <p className="text-[11px] text-amber-100/70 truncate">
                {ttsBlock.detectedEngineLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => universalAudioPlayer.clearTtsQualityBlock()}
            aria-label="Dismiss TTS quality notice"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-amber-100 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Trilingual Notice Body (English + Marathi + Hindi) */}
        <div className="px-4 py-3 space-y-2.5 max-h-[42vh] overflow-y-auto">
          {orderedLines.map((line, index) => (
            <div
              key={line.code}
              className={`flex items-start gap-2 ${
                index === 0
                  ? 'text-white text-xs sm:text-[13px] font-medium'
                  : 'text-emerald-100/80 text-[11px] sm:text-xs border-t border-white/10 pt-2'
              }`}
            >
              <span className="font-mono text-[10px] font-bold text-amber-300 uppercase shrink-0 mt-0.5 w-10">
                {line.code}
              </span>
              <p className="flex-1 leading-relaxed">{line.text}</p>
            </div>
          ))}

          {ttsBlock.waitingForInstallResume && (
            <div className="flex items-center gap-2 pt-2 border-t border-emerald-400/20 text-[11px] text-emerald-300 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {currentLang === 'mr'
                  ? 'डाउनलोड पूर्ण झाल्यावर येथे परत या — आवाज आपोआप सुरू होईल.'
                  : currentLang === 'hi'
                  ? 'डाउनलोड पूरा होने पर यहाँ वापस आएँ — आवाज़ अपने आप शुरू होगी।'
                  : 'Return here after installing — your sound will play automatically.'}
              </span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="px-4 pb-3.5 pt-1 space-y-2">
          {/* Primary CTA: Direct Play Store Install Tab (or Android TTS Settings if Google TTS already installed) */}
          {showPlayStorePrimary ? (
            isNativeAndroid ? (
              <button
                type="button"
                onClick={handleDirectPlayStoreDownload}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-[#041E11] font-bold text-xs sm:text-[13px] flex items-center justify-center gap-2 transition-transform cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{playStoreLabel}</span>
              </button>
            ) : (
              <a
                href={GOOGLE_TTS_PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => universalAudioPlayer.markAwaitingPlayStoreInstall()}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-[#041E11] font-bold text-xs sm:text-[13px] flex items-center justify-center gap-2 transition-transform cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{playStoreLabel}</span>
              </a>
            )
          ) : (
            <button
              type="button"
              onClick={handleOpenTtsSettings}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-[#041E11] font-bold text-xs sm:text-[13px] flex items-center justify-center gap-2 transition-transform cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {currentLang === 'mr'
                  ? 'TTS सेटिंग्ज उघडा (Google निवडा)'
                  : currentLang === 'hi'
                  ? 'TTS सेटिंग्स खोलें (Google चुनें)'
                  : 'Open TTS Settings (Select Google)'}
              </span>
            </button>
          )}

          {/* Waiting Resume Check & Play Button */}
          {ttsBlock.waitingForInstallResume && (
            <button
              type="button"
              onClick={handleManualRecheck}
              disabled={isRechecking}
              className="w-full min-h-[42px] px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRechecking ? 'animate-spin' : ''}`} />
              <span>
                {currentLang === 'mr'
                  ? 'इंस्टॉल पूर्ण झाले — आवाज सुरू करा'
                  : currentLang === 'hi'
                  ? 'इंस्टॉल पूरा हुआ — आवाज़ चलाएँ'
                  : 'Installed — Check & Play Sound'}
              </span>
            </button>
          )}

          {/* Secondary Actions: Kore Voice Pack + Setup Guide / Play Store */}
          <div className="grid grid-cols-2 gap-2">
            {onOpenVoicePackSettings && (
              <button
                type="button"
                onClick={() => {
                  universalAudioPlayer.clearTtsQualityBlock();
                  onOpenVoicePackSettings();
                }}
                className="min-h-[42px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/14 text-emerald-100 font-semibold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="truncate">
                  {currentLang === 'mr'
                    ? 'Kore आवाज पॅक'
                    : currentLang === 'hi'
                    ? 'Kore ऑडियो पैक'
                    : 'Kore Voice Pack'}
                </span>
              </button>
            )}

            {showPlayStorePrimary ? (
              <button
                type="button"
                onClick={() => {
                  if (onOpenTtsGuide) {
                    onOpenTtsGuide();
                  } else {
                    void handleOpenTtsSettings();
                  }
                }}
                className={`${
                  onOpenVoicePackSettings ? '' : 'col-span-2'
                } min-h-[42px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/14 text-emerald-100 font-semibold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">
                  {currentLang === 'mr'
                    ? 'TTS सेटअप मदत'
                    : currentLang === 'hi'
                    ? 'TTS सेटअप गाइड'
                    : 'TTS Setup Guide'}
                </span>
              </button>
            ) : isNativeAndroid ? (
              <button
                type="button"
                onClick={handleDirectPlayStoreDownload}
                className={`${
                  onOpenVoicePackSettings ? '' : 'col-span-2'
                } min-h-[42px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/14 text-emerald-100 font-semibold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                <Download className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Play Store Update</span>
              </button>
            ) : (
              <a
                href={GOOGLE_TTS_PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => universalAudioPlayer.markAwaitingPlayStoreInstall()}
                className={`${
                  onOpenVoicePackSettings ? '' : 'col-span-2'
                } min-h-[42px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/14 text-emerald-100 font-semibold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                <Download className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Play Store</span>
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!errorMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-no-dom-translate="true"
      className="fixed bottom-[calc(var(--app-nav-height)+var(--banner-height)+var(--sab)+0.75rem)] left-[max(0.75rem,var(--sal))] right-[max(0.75rem,var(--sar))] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-md z-50 flex items-start gap-2.5 rounded-2xl bg-[#1F1406]/96 border border-amber-400/55 px-3.5 py-2.5 text-xs font-semibold text-amber-100 shadow-xl"
    >
      <VolumeX className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
      <span className="flex-1 leading-relaxed">{errorMessage}</span>
      <button
        type="button"
        onClick={() => universalAudioPlayer.clearError()}
        aria-label="Dismiss audio notice"
        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-amber-100 shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
