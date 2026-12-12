import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Download,
  ExternalLink,
  Smartphone,
  Volume2,
  Square,
  X
} from 'lucide-react';
import { Language } from '../types';
import {
  BRAND_TTS_GUIDES,
  checkDeviceTtsSupport,
  DetectedDeviceInfo,
  detectMobileDevice,
  DeviceTtsCheckResult,
  formatTtsEnginePackageName,
  getAndroidNativeTtsEngineInfo,
  getGuideStepsForLang,
  GOOGLE_TTS_PLAY_STORE_URL,
  openDeviceTtsInstaller,
  openGoogleSpeechPlayStore,
  PhoneBrandId,
  type AndroidNativeTtsEngineInfo
} from '../utils/mobileTtsGuide';
import { aiVoicePlayer } from '../services/aiVoicePlayer';

interface TtsSetupGuideModalProps {
  currentLang: Language;
  onClose: () => void;
}

const ANDROID_BRAND_TABS: PhoneBrandId[] = [
  'samsung',
  'xiaomi',
  'vivo',
  'oppo_realme_oneplus',
  'stock_android',
  'ios'
];

export const TtsSetupGuideModal: React.FC<TtsSetupGuideModalProps> = ({
  currentLang,
  onClose
}) => {
  const [device, setDevice] = useState<DetectedDeviceInfo | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<PhoneBrandId>('stock_android');
  const [ttsStatus, setTtsStatus] = useState<DeviceTtsCheckResult>({
    marathiReady: false,
    hindiReady: false,
    englishReady: false,
    checked: false
  });
  const [nativeEngineInfo, setNativeEngineInfo] = useState<AndroidNativeTtsEngineInfo | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState('');

  useEffect(() => {
    let active = true;
    setNativeEngineInfo(getAndroidNativeTtsEngineInfo());
    void detectMobileDevice().then((info) => {
      if (!active) return;
      setDevice(info);
      setSelectedBrand(info.brand);
    });
    void checkDeviceTtsSupport().then((res) => {
      if (active) setTtsStatus(res);
    });
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      active = false;
      window.removeEventListener('keydown', onEsc);
    };
  }, [onClose]);

  const guide = BRAND_TTS_GUIDES[selectedBrand] || BRAND_TTS_GUIDES.stock_android;
  const { path, steps } = getGuideStepsForLang(guide, currentLang);

  const handleOpenSystemTts = async () => {
    await openDeviceTtsInstaller();
  };

  const handleTestVoice = async () => {
    if (isTesting) {
      aiVoicePlayer.stop();
      setIsTesting(false);
      return;
    }
    setIsTesting(true);
    setTestResult('');
    try {
      const res = await aiVoicePlayer.playDiagnosticTestVoice(currentLang);
      setTestResult(currentLang === 'en' ? res.labelEn : res.labelMr);
    } catch {
      setTestResult(currentLang === 'mr' ? 'आवाज चाचणी अयशस्वी' : 'Voice test failed');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Text-to-Speech Setup Guide"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/84 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[28px] bg-[#081F15] border border-white/14 shadow-[0_24px_64px_rgba(0,0,0,0.65)] text-white overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display-atlas text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                {currentLang === 'mr'
                  ? 'मोबाईल आवाज (TTS) सेटिंग्ज'
                  : currentLang === 'hi'
                  ? 'मोबाइल आवाज़ (TTS) सेटिंग्स'
                  : 'Mobile Voice (TTS) Setup'}
              </h2>
              {device && (
                <p className="text-[11px] text-emerald-200/75 truncate">
                  {device.modelName} · {device.osLabel}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-emerald-100 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Live Voice Language Readiness Row (clean unboxed metadata) */}
          {ttsStatus.checked && (
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10 text-xs">
              <span className="text-emerald-200/70 font-medium">
                {currentLang === 'mr'
                  ? 'फोन TTS भाषा:'
                  : currentLang === 'hi'
                  ? 'फ़ोन TTS भाषा:'
                  : 'Phone TTS:'}
              </span>
              <div className="flex items-center gap-3">
                {[
                  { label: 'MR', ok: ttsStatus.marathiReady },
                  { label: 'HI', ok: ttsStatus.hindiReady },
                  { label: 'EN', ok: ttsStatus.englishReady }
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 font-semibold ${
                      item.ok ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Phone Brand Selector (auto-detected brand pre-selected; tap any brand to switch) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-emerald-200/70">
              <span>
                {currentLang === 'mr'
                  ? 'तुमचा मोबाईल निवडा'
                  : currentLang === 'hi'
                  ? 'अपना मोबाइल चुनें'
                  : 'Phone Brand'}
              </span>
              {device && !device.isDetectedConfident && (
                <span className="text-amber-300/90">
                  {currentLang === 'mr' ? 'तुमचा ब्रँड निवडा' : 'Select your brand'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5" data-no-dom-translate="true">
              {ANDROID_BRAND_TABS.map((brandId) => {
                const active = selectedBrand === brandId;
                return (
                  <button
                    key={brandId}
                    type="button"
                    onClick={() => setSelectedBrand(brandId)}
                    className={`min-h-[36px] px-2 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-emerald-500 text-[#041E11]'
                        : 'bg-white/[0.06] text-emerald-100/80 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    {BRAND_TTS_GUIDES[brandId].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact Navigation Path */}
          <div className="space-y-1 pt-1">
            <p className="text-[11px] font-semibold text-emerald-300">{guide.fullLabel}</p>
            <p className="text-xs font-mono text-amber-200/95 leading-relaxed">{path}</p>
          </div>

          {/* Clear Numbered Directions */}
          <ol className="space-y-2.5 text-xs text-emerald-50/90 leading-relaxed">
            {steps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums shrink-0 mt-0.5">
                  0{idx + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          {/* Kore Pack Note */}
          <p className="text-[11px] text-emerald-200/70 border-t border-white/10 pt-3 leading-relaxed">
            {currentLang === 'mr'
              ? 'टीप: सेटिंग्जमधून "आवाज पॅक" (Voice Pack ZIP) डाउनलोड केल्यास तुम्हाला सर्वोत्तम Kore AI आवाज मिळतो आणि मोबाईल TTS ची गरज लागत नाही.'
              : currentLang === 'hi'
              ? 'नोट: सेटिंग्स से "ऑडियो पैक" (Voice Pack ZIP) डाउनलोड करने पर आपको Kore AI आवाज़ मिलती है और मोबाइल TTS की आवश्यकता नहीं रहती।'
              : 'Tip: Downloading the Offline Voice Pack ZIP in Settings plays your Kore AI voice directly without relying on phone TTS.'}
          </p>

          {/* Detected Android TTS Engine Status (when running inside Android APK) */}
          {nativeEngineInfo && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-100/80 border-t border-white/10 pt-2.5">
              <span>
                {currentLang === 'mr'
                  ? 'सक्रिय TTS इंजिन:'
                  : currentLang === 'hi'
                  ? 'सक्रिय TTS इंजन:'
                  : 'Active TTS Engine:'}
              </span>
              <span
                className={`font-semibold truncate ${
                  nativeEngineInfo.googleTtsInstalled &&
                  nativeEngineInfo.googleTtsEnabled &&
                  (!nativeEngineInfo.defaultEnginePackage ||
                    nativeEngineInfo.defaultEnginePackage === 'com.google.android.tts')
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
              >
                {nativeEngineInfo.googleTtsInstalled
                  ? formatTtsEnginePackageName(
                      nativeEngineInfo.defaultEnginePackage || 'com.google.android.tts'
                    )
                  : currentLang === 'mr'
                  ? 'Google Speech Services नाही'
                  : currentLang === 'hi'
                  ? 'Google Speech Services नहीं है'
                  : 'Google Speech Services Missing'}
              </span>
            </div>
          )}

          {testResult && (
            <p className="text-xs text-emerald-200 font-medium">{testResult}</p>
          )}

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            {device?.brand !== 'ios' && (
              device?.isNativeAndroid ? (
                <button
                  type="button"
                  onClick={() => {
                    aiVoicePlayer.markAwaitingPlayStoreInstall();
                    openGoogleSpeechPlayStore();
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#041E11] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {currentLang === 'mr'
                      ? 'Google Speech Services डाउनलोड / अपडेट करा (Play Store)'
                      : currentLang === 'hi'
                      ? 'Google Speech Services डाउनलोड / अपडेट करें (Play Store)'
                      : 'Install / Update Speech Recognition & Synthesis (Play Store)'}
                  </span>
                </button>
              ) : (
                <a
                  href={GOOGLE_TTS_PLAY_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => aiVoicePlayer.markAwaitingPlayStoreInstall()}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#041E11] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {currentLang === 'mr'
                      ? 'Google Speech Services डाउनलोड / अपडेट करा (Play Store)'
                      : currentLang === 'hi'
                      ? 'Google Speech Services डाउनलोड / अपडेट करें (Play Store)'
                      : 'Install / Update Speech Recognition & Synthesis (Play Store)'}
                  </span>
                </a>
              )
            )}

            <div className="flex items-center gap-2">
              {device?.isNativeAndroid && (
                <button
                  type="button"
                  onClick={handleOpenSystemTts}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/14 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 shrink-0 text-emerald-300" />
                  <span className="truncate">
                    {currentLang === 'mr'
                      ? 'TTS सेटिंग्ज उघडा'
                      : currentLang === 'hi'
                      ? 'TTS सेटिंग्स खोलें'
                      : 'Open TTS Settings'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleTestVoice}
                className={`${
                  device?.isNativeAndroid ? 'px-3.5' : 'flex-1 px-4'
                } min-h-[44px] rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/14 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer`}
              >
                {isTesting ? (
                  <Square className="w-3.5 h-3.5 fill-current text-rose-300" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-300" />
                )}
                <span>
                  {isTesting
                    ? currentLang === 'mr' ? 'थांबवा' : 'Stop'
                    : currentLang === 'mr'
                    ? 'आवाज चाचणी'
                    : currentLang === 'hi'
                    ? 'आवाज़ जांचें'
                    : 'Test Voice'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
