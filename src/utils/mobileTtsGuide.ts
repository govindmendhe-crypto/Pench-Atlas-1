/**
 * Mobile Device Detector & Brand-Specific Text-to-Speech (TTS) Setup Guide
 *
 * Detects the user's smartphone brand & model via User-Agent Client Hints (Android 12–15)
 * and User-Agent parsing, checks live Marathi (mr-IN), Hindi (hi-IN), and English (en-IN)
 * offline TTS readiness, and provides exact step-by-step settings paths for every major brand.
 */

import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Language } from '../types';

declare global {
  interface Window {
    PenchAndroidTts?: {
      getTtsEngineInfo: () => string;
      openGoogleTtsPlayStore: () => boolean;
      openAndroidTtsSettings: () => boolean;
      synthesizeToLocalAudio?: (
        requestId: string,
        text: string,
        localeTag: string,
        rate: number,
        outputRelBasePath: string
      ) => void;
      packExportedAudioZip?: (
        requestId: string,
        sourceDirRelPath: string,
        manifestJson: string,
        outputZipRelPath: string
      ) => void;
      saveExportedZipToDownloads?: (
        requestId: string,
        zipRelPath: string,
        displayName: string
      ) => void;
      uploadLocalZipToGitHubRelease?: (
        requestId: string,
        zipRelPath: string,
        repo: string,
        tag: string,
        assetName: string,
        releaseTitle: string,
        releaseNotes: string,
        githubPat: string
      ) => void;
      downloadAndExtractZipNative?: (
        requestId: string,
        zipUrl: string,
        targetSubDir: string,
        kind: string
      ) => void;
    };
    __onPenchAndroidResume?: () => void;
    __onPenchNativeBridgeResult?: (requestId: string, jsonPayload: string) => void;
    __onPenchNativeBridgeProgress?: (requestId: string, percent: number, detail: string) => void;
  }
}

export const GOOGLE_TTS_PACKAGE_NAME = 'com.google.android.tts';
export const GOOGLE_TTS_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.google.android.tts';

export interface AndroidNativeTtsEngineInfo {
  googleTtsInstalled: boolean;
  googleTtsEnabled: boolean;
  googleTtsVersionCode: number;
  defaultEnginePackage: string;
  androidSdkInt: number;
}

export type TtsQualityBlockReason =
  | 'google_tts_missing'
  | 'non_google_engine'
  | 'outdated_google_tts'
  | 'missing_language_voice'
  | 'legacy_robotic_voice'
  | 'no_voices';

export interface TtsQualityVerdict {
  allowed: boolean;
  reason: TtsQualityBlockReason | null;
  detectedEngineLabel: string;
  googleTtsInstalled: boolean;
  needsPlayStoreInstall: boolean;
  needsEngineSwitch: boolean;
}

export type PhoneBrandId =
  | 'samsung'
  | 'xiaomi'
  | 'vivo'
  | 'oppo_realme_oneplus'
  | 'stock_android'
  | 'ios'
  | 'desktop';

export interface DetectedDeviceInfo {
  brand: PhoneBrandId;
  brandLabel: string;
  modelName: string;
  osLabel: string;
  isNativeAndroid: boolean;
  isDetectedConfident: boolean;
}

export interface DeviceTtsCheckResult {
  marathiReady: boolean;
  hindiReady: boolean;
  englishReady: boolean;
  checked: boolean;
}

export interface BrandTtsGuide {
  id: PhoneBrandId;
  shortLabel: string;
  fullLabel: string;
  pathEn: string;
  pathMr: string;
  pathHi: string;
  stepsEn: string[];
  stepsMr: string[];
  stepsHi: string[];
}

export const BRAND_TTS_GUIDES: Record<PhoneBrandId, BrandTtsGuide> = {
  samsung: {
    id: 'samsung',
    shortLabel: 'Samsung',
    fullLabel: 'Samsung Galaxy (One UI)',
    pathEn: 'Settings → General management → Text-to-speech',
    pathMr: 'Settings → General management → Text-to-speech',
    pathHi: 'Settings → General management → Text-to-speech',
    stepsEn: [
      'Open phone Settings → General management → Text-to-speech.',
      'Tap Preferred engine and switch from Samsung TTS to "Speech Recognition & Synthesis from Google".',
      'Tap the gear icon beside Google engine → Install voice data → Download Marathi (India) & Hindi (India).',
      'Return to the app and tap Test Voice.'
    ],
    stepsMr: [
      'फोनमधील Settings → General management → Text-to-speech उघडा.',
      'Preferred engine वर टॅप करा आणि Samsung ऐवजी "Speech Recognition & Synthesis from Google" निवडा.',
      'Google शेजारील ⚙️ (Gear) चिन्हावर टॅप करा → Install voice data → Marathi (India) व Hindi (India) डाउनलोड करा.',
      'परत अ‍ॅपमध्ये येऊन "चाचणी" (Test Voice) वर क्लिक करा.'
    ],
    stepsHi: [
      'फ़ोन में Settings → General management → Text-to-speech खोलें।',
      'Preferred engine पर टैप करें और Samsung के बजाय "Speech Recognition & Synthesis from Google" चुनें।',
      'Google के पास ⚙️ (Gear) आइकन दबाएँ → Install voice data → Marathi (India) और Hindi (India) डाउनलोड करें।',
      'ऐप में वापस आकर "Test Voice" दबाएँ।'
    ]
  },
  xiaomi: {
    id: 'xiaomi',
    shortLabel: 'Xiaomi / Redmi',
    fullLabel: 'Xiaomi / Redmi / POCO (MIUI / HyperOS)',
    pathEn: 'Settings → Additional settings → Languages & input → Text-to-speech output',
    pathMr: 'Settings → Additional settings → Languages & input → Text-to-speech output',
    pathHi: 'Settings → Additional settings → Languages & input → Text-to-speech output',
    stepsEn: [
      'Open phone Settings → Additional settings → Languages & input → Text-to-speech output.',
      'Select Preferred engine → "Speech Recognition & Synthesis from Google".',
      'Tap the gear icon next to Preferred engine → Install voice data → Download Marathi (India) & Hindi (India).',
      'Keep Speech rate at Normal (middle) and tap Test Voice in this app.'
    ],
    stepsMr: [
      'फोनमधील Settings → Additional settings → Languages & input → Text-to-speech output उघडा.',
      'Preferred engine मध्ये "Speech Recognition & Synthesis from Google" निवडा.',
      'शेजारील ⚙️ (Gear) चिन्हावर टॅप करा → Install voice data → Marathi (India) व Hindi (India) डाउनलोड करा.',
      'Speech rate मध्यम (Normal) ठेवा आणि अ‍ॅपमध्ये "चाचणी" (Test Voice) तपासा.'
    ],
    stepsHi: [
      'फ़ोन में Settings → Additional settings → Languages & input → Text-to-speech output खोलें।',
      'Preferred engine में "Speech Recognition & Synthesis from Google" चुनें।',
      'पास के ⚙️ (Gear) आइकन पर टैप करें → Install voice data → Marathi (India) और Hindi (India) डाउनलोड करें।',
      'Speech rate सामान्य (Normal) रखें और ऐप में "Test Voice" जांचें।'
    ]
  },
  vivo: {
    id: 'vivo',
    shortLabel: 'Vivo / iQOO',
    fullLabel: 'Vivo / iQOO (Funtouch OS)',
    pathEn: 'Settings → System → Languages & input → Text-to-speech output',
    pathMr: 'Settings → System → Languages & input → Text-to-speech output',
    pathHi: 'Settings → System → Languages & input → Text-to-speech output',
    stepsEn: [
      'Open Settings → System → Languages & input → Text-to-speech output (or Shortcuts & accessibility → Accessibility → Text-to-speech).',
      'Set Preferred engine to "Speech Recognition & Synthesis from Google".',
      'Tap the gear icon → Install voice data → Download Marathi (India) & Hindi (India).',
      'Return to the app and tap Test Voice.'
    ],
    stepsMr: [
      'Settings → System → Languages & input → Text-to-speech output उघडा (किंवा Shortcuts & accessibility → Accessibility → Text-to-speech).',
      'Preferred engine म्हणून "Speech Recognition & Synthesis from Google" निवडा.',
      '⚙️ (Gear) चिन्हावर टॅप करा → Install voice data → Marathi (India) व Hindi (India) डाउनलोड करा.',
      'अ‍ॅपमध्ये परत येऊन "चाचणी" (Test Voice) दाबा.'
    ],
    stepsHi: [
      'Settings → System → Languages & input → Text-to-speech output खोलें (या Shortcuts & accessibility → Accessibility → Text-to-speech)।',
      'Preferred engine में "Speech Recognition & Synthesis from Google" चुनें।',
      '⚙️ (Gear) आइकन पर टैप करें → Install voice data → Marathi (India) और Hindi (India) डाउनलोड करें।',
      'ऐप में वापस आकर "Test Voice" दबाएँ।'
    ]
  },
  oppo_realme_oneplus: {
    id: 'oppo_realme_oneplus',
    shortLabel: 'Oppo / Realme / OnePlus',
    fullLabel: 'Oppo / Realme / OnePlus (ColorOS / OxygenOS)',
    pathEn: 'Settings → System settings → Accessibility → Vision → Text-to-speech settings',
    pathMr: 'Settings → System settings → Accessibility → Vision → Text-to-speech settings',
    pathHi: 'Settings → System settings → Accessibility → Vision → Text-to-speech settings',
    stepsEn: [
      'Open Settings → System settings (or Additional settings) → Accessibility → Vision → Text-to-speech settings.',
      'Select Preferred engine → "Speech Recognition & Synthesis from Google".',
      'Tap the gear icon → Install voice data → Download Marathi (India) & Hindi (India).',
      'Return to the app and tap Test Voice.'
    ],
    stepsMr: [
      'Settings → System settings (किंवा Additional settings) → Accessibility → Vision → Text-to-speech settings उघडा.',
      'Preferred engine मध्ये "Speech Recognition & Synthesis from Google" निवडा.',
      '⚙️ (Gear) चिन्हावर टॅप करा → Install voice data → Marathi (India) व Hindi (India) डाउनलोड करा.',
      'अ‍ॅपमध्ये परत येऊन "चाचणी" (Test Voice) तपासा.'
    ],
    stepsHi: [
      'Settings → System settings (या Additional settings) → Accessibility → Vision → Text-to-speech settings खोलें।',
      'Preferred engine में "Speech Recognition & Synthesis from Google" चुनें।',
      '⚙️ (Gear) आइकन पर टैप करें → Install voice data → Marathi (India) और Hindi (India) डाउनलोड करें।',
      'ऐप में वापस आकर "Test Voice" जांचें।'
    ]
  },
  stock_android: {
    id: 'stock_android',
    shortLabel: 'Android / Moto / Pixel',
    fullLabel: 'Motorola / Pixel / Nokia / Stock Android',
    pathEn: 'Settings → System → Languages → Text-to-speech output',
    pathMr: 'Settings → System → Languages → Text-to-speech output',
    pathHi: 'Settings → System → Languages → Text-to-speech output',
    stepsEn: [
      'Open Settings → Accessibility → Text-to-speech output (or System → Languages → Text-to-speech).',
      'Set Preferred engine to "Speech Recognition & Synthesis from Google".',
      'Tap the gear icon → Install voice data → Download Marathi (India) & Hindi (India).',
      'Return to the app and tap Test Voice.'
    ],
    stepsMr: [
      'Settings → Accessibility → Text-to-speech output (किंवा System → Languages → Text-to-speech) उघडा.',
      'Preferred engine म्हणून "Speech Recognition & Synthesis from Google" निवडा.',
      '⚙️ (Gear) चिन्हावर टॅप करा → Install voice data → Marathi (India) व Hindi (India) डाउनलोड करा.',
      'अ‍ॅपमध्ये परत येऊन "चाचणी" (Test Voice) तपासा.'
    ],
    stepsHi: [
      'Settings → Accessibility → Text-to-speech output (या System → Languages → Text-to-speech) खोलें।',
      'Preferred engine में "Speech Recognition & Synthesis from Google" चुनें।',
      '⚙️ (Gear) आइकन पर टैप करें → Install voice data → Marathi (India) और Hindi (India) डाउनलोड करें।',
      'ऐप में वापस आकर "Test Voice" जांचें।'
    ]
  },
  ios: {
    id: 'ios',
    shortLabel: 'iPhone / iPad',
    fullLabel: 'Apple iPhone / iPad (iOS)',
    pathEn: 'Settings → Accessibility → Spoken Content → Voices',
    pathMr: 'Settings → Accessibility → Spoken Content → Voices',
    pathHi: 'Settings → Accessibility → Spoken Content → Voices',
    stepsEn: [
      'Open iPhone Settings → Accessibility → Spoken Content → Voices.',
      'Select Marathi and Hindi and download the Enhanced voice pack.',
      'Turn off Silent switch on the side of your iPhone and return to the app.'
    ],
    stepsMr: [
      'iPhone मध्ये Settings → Accessibility → Spoken Content → Voices उघडा.',
      'Marathi व Hindi निवडून Enhanced आवाज डाउनलोड करा.',
      'फोनचा Silent स्विच बंद करा आणि अ‍ॅपमध्ये आवाज तपासा.'
    ],
    stepsHi: [
      'iPhone में Settings → Accessibility → Spoken Content → Voices खोलें।',
      'Marathi और Hindi चुनकर Enhanced आवाज़ डाउनलोड करें।',
      'फ़ोन का Silent स्विच बंद करें और ऐप में आवाज़ जांचें।'
    ]
  },
  desktop: {
    id: 'desktop',
    shortLabel: 'Desktop',
    fullLabel: 'Computer / Browser',
    pathEn: 'OS Speech Settings → Install Indian English / Hindi / Marathi voices',
    pathMr: 'संगणक Speech Settings → Marathi / Hindi आवाज इंस्टॉल करा',
    pathHi: 'कंप्यूटर Speech Settings → Marathi / Hindi आवाज़ इंस्टॉल करें',
    stepsEn: [
      'Download the Offline Voice Pack ZIP in Settings for instant Kore AI voice without OS TTS.',
      'For browser fallback voices, install Hindi / Marathi speech languages in Windows or macOS Settings.'
    ],
    stepsMr: [
      'सर्वोत्तम Kore आवाजासाठी सेटिंग्जमधील "आवाज पॅक" (Voice Pack ZIP) डाउनलोड करा — यासाठी फोन/संगणक TTS ची गरज नाही.',
      'ब्राउझर TTS साठी Windows / macOS Speech Settings मध्ये Marathi व Hindi भाषा जोडा.'
    ],
    stepsHi: [
      'सर्वोत्तम Kore आवाज़ के लिए सेटिंग्स से "ऑडियो पैक" (Voice Pack ZIP) डाउनलोड करें — इसमें OS TTS की ज़रूरत नहीं।',
      'ब्राउज़र TTS के लिए Windows / macOS Speech Settings में Marathi और Hindi भाषा जोड़ें।'
    ]
  }
};

function classifyAndroidBrand(rawText: string): { brand: PhoneBrandId; brandLabel: string; confident: boolean } {
  const s = rawText.toUpperCase();

  if (/\bSM-[A-Z0-9]+|SAMSUNG|GALAXY|\bGT-[A-Z0-9]+|\bSC-[0-9]+/.test(s)) {
    return { brand: 'samsung', brandLabel: 'Samsung Galaxy', confident: true };
  }
  if (/REDMI|POCO|XIAOMI|\bMI\s?[0-9A-Z]|\bM2[01][0-9]{2}|\b2[12345][0-9]{2}[0-9A-Z]{4,}/.test(s)) {
    return { brand: 'xiaomi', brandLabel: 'Xiaomi / Redmi / POCO', confident: true };
  }
  if (/VIVO|IQOO|\bV2[0-9]{3}|\bV19[0-9]{2}|\bI2[0-9]{3}|\bPD[0-9]{4}/.test(s)) {
    return { brand: 'vivo', brandLabel: 'Vivo / iQOO', confident: true };
  }
  if (/OPPO|REALME|ONEPLUS|\bCPH[0-9]{4}|\bRMX[0-9]{4}|\bNE22|\bLE21|\bIN20|\bKB20|\bPG[A-Z]{2}[0-9]{2}/.test(s)) {
    return { brand: 'oppo_realme_oneplus', brandLabel: 'Oppo / Realme / OnePlus', confident: true };
  }
  if (/MOTO|MOTOROLA|PIXEL|NOKIA|NOTHING|TECNO|INFINIX|ITEL|LAVA|MICROMAX|HUAWEI|HONOR|ASUS|SONY/.test(s)) {
    return { brand: 'stock_android', brandLabel: 'Android', confident: true };
  }
  return { brand: 'stock_android', brandLabel: 'Android Phone', confident: false };
}

/**
 * Detects the user's phone brand, model, and OS (using High-Entropy Client Hints when available).
 */
export async function detectMobileDevice(): Promise<DetectedDeviceInfo> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  let isNativeAndroid = false;
  try {
    isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {}

  let hintModel = '';
  let hintPlatform = '';
  let hintVersion = '';

  try {
    const uaData = (navigator as any)?.userAgentData;
    if (uaData?.getHighEntropyValues) {
      const vals = await uaData.getHighEntropyValues(['model', 'platform', 'platformVersion']);
      if (vals?.model && String(vals.model).trim() && String(vals.model).trim() !== 'K') {
        hintModel = String(vals.model).trim();
      }
      if (vals?.platform) hintPlatform = String(vals.platform).trim();
      if (vals?.platformVersion) hintVersion = String(vals.platformVersion).trim().split('.')[0] || '';
    }
  } catch {}

  // Extract model from classic UA string: `Android 14; SM-A546E Build/...`
  let uaModel = '';
  const androidMatch = ua.match(/Android\s+([0-9.]+);\s*([^;)]+)/i);
  const androidVer = hintVersion || (androidMatch ? androidMatch[1].split('.')[0] : '');
  if (androidMatch && androidMatch[2]) {
    const candidate = androidMatch[2].replace(/\s*Build\/.*$/i, '').trim();
    if (candidate && candidate !== 'K' && candidate.toLowerCase() !== 'wv') {
      uaModel = candidate;
    }
  }

  const isIos = /iPhone|iPad|iPod/i.test(ua);
  if (isIos) {
    const model = /iPad/i.test(ua) ? 'iPad' : 'iPhone';
    return {
      brand: 'ios',
      brandLabel: `Apple ${model}`,
      modelName: model,
      osLabel: 'iOS',
      isNativeAndroid: false,
      isDetectedConfident: true
    };
  }

  const isAndroid = isNativeAndroid || /Android/i.test(ua) || /android/i.test(hintPlatform);
  if (isAndroid) {
    const modelName = hintModel || uaModel;
    const classified = classifyAndroidBrand(`${modelName} ${ua}`);
    return {
      brand: classified.brand,
      brandLabel: classified.brandLabel,
      modelName: modelName || classified.brandLabel,
      osLabel: androidVer ? `Android ${androidVer}` : 'Android',
      isNativeAndroid,
      isDetectedConfident: classified.confident
    };
  }

  return {
    brand: 'desktop',
    brandLabel: 'Desktop Browser',
    modelName: hintPlatform || 'Computer',
    osLabel: hintPlatform || 'Web',
    isNativeAndroid: false,
    isDetectedConfident: true
  };
}

/**
 * Checks whether Marathi (mr-IN), Hindi (hi-IN), and English (en-IN) TTS voices
 * are installed on the current phone / browser.
 */
export async function checkDeviceTtsSupport(): Promise<DeviceTtsCheckResult> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await TextToSpeech.getSupportedLanguages();
      const langs = (res?.languages || []).map((l) => String(l).toLowerCase().replace('_', '-'));
      return {
        marathiReady: langs.some((l) => l === 'mr' || l.startsWith('mr-')),
        hindiReady: langs.some((l) => l === 'hi' || l.startsWith('hi-')),
        englishReady: langs.some((l) => l === 'en-in' || l.startsWith('en-')),
        checked: true
      };
    }
  } catch {}

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const voices = window.speechSynthesis.getVoices?.() || [];
    const langs = voices.map((v) => String(v.lang || '').toLowerCase().replace('_', '-'));
    return {
      marathiReady: langs.some((l) => l === 'mr' || l.startsWith('mr-')),
      hindiReady: langs.some((l) => l === 'hi' || l.startsWith('hi-')),
      englishReady: langs.some((l) => l.startsWith('en')),
      checked: voices.length > 0
    };
  }

  return { marathiReady: false, hindiReady: false, englishReady: false, checked: false };
}

/**
 * Reads native Android TTS engine details from MainActivity's `window.PenchAndroidTts` bridge.
 * Returns null on Web browsers / iOS.
 */
export function getAndroidNativeTtsEngineInfo(): AndroidNativeTtsEngineInfo | null {
  try {
    const bridge = typeof window !== 'undefined' ? window.PenchAndroidTts : undefined;
    if (!bridge || typeof bridge.getTtsEngineInfo !== 'function') return null;
    const raw = bridge.getTtsEngineInfo();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AndroidNativeTtsEngineInfo>;
    return {
      googleTtsInstalled: Boolean(parsed.googleTtsInstalled),
      googleTtsEnabled: Boolean(parsed.googleTtsEnabled),
      googleTtsVersionCode: Number(parsed.googleTtsVersionCode) || 0,
      defaultEnginePackage: String(parsed.defaultEnginePackage || ''),
      androidSdkInt: Number(parsed.androidSdkInt) || 0
    };
  } catch {
    return null;
  }
}

export function formatTtsEnginePackageName(pkg: string): string {
  const lower = String(pkg || '').toLowerCase();
  if (!lower) return 'System TTS';
  if (lower === GOOGLE_TTS_PACKAGE_NAME) return 'Speech Recognition & Synthesis from Google';
  if (lower.includes('samsung') || lower.includes('smt')) return 'Samsung Text-to-Speech';
  if (lower.includes('pico') || lower.includes('svox')) return 'Legacy Pico TTS';
  if (lower.includes('espeak')) return 'Legacy eSpeak TTS';
  if (lower.includes('xiaomi') || lower.includes('miui')) return 'Xiaomi Legacy TTS';
  if (lower.includes('huawei') || lower.includes('iflytek')) return 'Legacy Device TTS';
  return pkg;
}

/**
 * Opens Google Play Store directly to the "Speech Recognition & Synthesis from Google"
 * Install/Update tab (`market://details?id=com.google.android.tts`) on Native Android APK.
 * Returns true if launched natively; web UI buttons pair this with an <a href={GOOGLE_TTS_PLAY_STORE_URL}>.
 */
export function openGoogleSpeechPlayStore(): boolean {
  try {
    const bridge = typeof window !== 'undefined' ? window.PenchAndroidTts : undefined;
    if (bridge && typeof bridge.openGoogleTtsPlayStore === 'function') {
      return Boolean(bridge.openGoogleTtsPlayStore());
    }
  } catch {}
  return false;
}

/**
 * On Native Android APK, directly opens Android's system Text-to-Speech settings / voice installer.
 */
export async function openDeviceTtsInstaller(): Promise<boolean> {
  try {
    const bridge = typeof window !== 'undefined' ? window.PenchAndroidTts : undefined;
    if (bridge && typeof bridge.openAndroidTtsSettings === 'function') {
      const ok = Boolean(bridge.openAndroidTtsSettings());
      if (ok) return true;
    }
  } catch {}
  try {
    if (Capacitor.isNativePlatform()) {
      await TextToSpeech.openInstall();
      return true;
    }
  } catch {}
  return false;
}

export function isLegacyRoboticVoiceName(nameOrUri: string): boolean {
  const lower = String(nameOrUri || '').toLowerCase();
  return /(espeak|pico|svox|festival|flite|samsung|\bsmt\b|robot|compact)/i.test(lower);
}

export function isHighQualityGoogleVoiceName(nameOrUri: string): boolean {
  const lower = String(nameOrUri || '').toLowerCase();
  if (isLegacyRoboticVoiceName(lower)) return false;
  return /(google|mr-in-x-|hi-in-x-|en-in-x-|en-us-x-|en-gb-x-|neural|natural|wavenet|studio)/i.test(
    lower
  );
}

function voiceMatchesLanguage(rawLang: string, target: Language): boolean {
  const vLang = String(rawLang || '').toLowerCase().replace('_', '-');
  if (target === 'mr') {
    return vLang === 'mr-in' || vLang === 'mr' || vLang.startsWith('mr-');
  }
  if (target === 'hi') {
    return vLang === 'hi-in' || vLang === 'hi' || vLang.startsWith('hi-');
  }
  return vLang === 'en-in' || vLang === 'en-us' || vLang === 'en-gb' || vLang === 'en' || vLang.startsWith('en-');
}

/**
 * Strict TTS Quality Gate (Tier 3 Device TTS ONLY — never affects Tier 1/2 Kore MP3/WAV packs):
 * Prevents old/downgraded Android TTS engines (missing Google Speech Services, legacy Samsung/Pico/eSpeak,
 * pre-2020 outdated Google TTS, or missing Marathi/Hindi voice packs) from playing garbled robotic audio.
 */
export function evaluateDeviceTtsQuality(params: {
  lang: Language;
  isBotanicalName?: boolean;
  nativeVoices?: Array<{ name?: string; voiceURI?: string; lang?: string; localService?: boolean }>;
  webVoices?: SpeechSynthesisVoice[];
}): TtsQualityVerdict {
  const effectiveLang: Language = params.isBotanicalName ? 'en' : params.lang;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  let isNativeAndroid = false;
  try {
    isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {}
  const isAndroid = isNativeAndroid || /Android/i.test(ua);

  const nativeInfo = getAndroidNativeTtsEngineInfo();
  const googleInstalled = nativeInfo
    ? nativeInfo.googleTtsInstalled && nativeInfo.googleTtsEnabled
    : false;
  const defaultPkg = nativeInfo?.defaultEnginePackage || '';
  const detectedEngineLabel = nativeInfo
    ? formatTtsEnginePackageName(defaultPkg || (googleInstalled ? GOOGLE_TTS_PACKAGE_NAME : ''))
    : isAndroid
    ? 'Android System TTS'
    : 'Browser TTS';

  // Step 1: On Native Android APK, enforce Google Speech Recognition & Synthesis directly
  if (nativeInfo) {
    if (!nativeInfo.googleTtsInstalled || !nativeInfo.googleTtsEnabled) {
      return {
        allowed: false,
        reason: 'google_tts_missing',
        detectedEngineLabel,
        googleTtsInstalled: false,
        needsPlayStoreInstall: true,
        needsEngineSwitch: false
      };
    }

    if (defaultPkg && defaultPkg !== GOOGLE_TTS_PACKAGE_NAME) {
      return {
        allowed: false,
        reason: 'non_google_engine',
        detectedEngineLabel,
        googleTtsInstalled: true,
        needsPlayStoreInstall: false,
        needsEngineSwitch: true
      };
    }

    // Pre-2020 legacy Google TTS builds (versionCode < 210000000) lack modern neural/HQ Indian voices
    if (nativeInfo.googleTtsVersionCode > 0 && nativeInfo.googleTtsVersionCode < 210000000) {
      return {
        allowed: false,
        reason: 'outdated_google_tts',
        detectedEngineLabel: 'Outdated Google TTS',
        googleTtsInstalled: true,
        needsPlayStoreInstall: true,
        needsEngineSwitch: false
      };
    }
  }

  // Step 2: Inspect installed voice inventory for the requested language
  const normalizedVoices: Array<{ lang: string; label: string }> = [];
  if (Array.isArray(params.nativeVoices) && params.nativeVoices.length > 0) {
    for (const v of params.nativeVoices) {
      normalizedVoices.push({
        lang: String(v.lang || ''),
        label: `${v.name || ''} ${v.voiceURI || ''}`.trim()
      });
    }
  } else if (Array.isArray(params.webVoices) && params.webVoices.length > 0) {
    for (const v of params.webVoices) {
      normalizedVoices.push({
        lang: String(v.lang || ''),
        label: `${v.name || ''} ${v.voiceURI || ''}`.trim()
      });
    }
  }

  if (normalizedVoices.length === 0) {
    return {
      allowed: false,
      reason: 'no_voices',
      detectedEngineLabel,
      googleTtsInstalled: googleInstalled,
      needsPlayStoreInstall: isAndroid && !googleInstalled,
      needsEngineSwitch: isAndroid && googleInstalled && Boolean(defaultPkg && defaultPkg !== GOOGLE_TTS_PACKAGE_NAME)
    };
  }

  const langMatched = normalizedVoices.filter((v) => voiceMatchesLanguage(v.lang, effectiveLang));
  if (langMatched.length === 0) {
    return {
      allowed: false,
      reason: 'missing_language_voice',
      detectedEngineLabel,
      googleTtsInstalled: googleInstalled,
      needsPlayStoreInstall: isAndroid && !googleInstalled,
      needsEngineSwitch: isAndroid && googleInstalled && Boolean(defaultPkg && defaultPkg !== GOOGLE_TTS_PACKAGE_NAME)
    };
  }

  const cleanVoices = langMatched.filter((v) => !isLegacyRoboticVoiceName(v.label));
  if (cleanVoices.length === 0) {
    return {
      allowed: false,
      reason: 'legacy_robotic_voice',
      detectedEngineLabel,
      googleTtsInstalled: googleInstalled,
      needsPlayStoreInstall: isAndroid,
      needsEngineSwitch: isAndroid && googleInstalled
    };
  }

  // On Android devices, confirm voices belong to modern Google Speech Services (or neural engine)
  if (isAndroid) {
    const isGoogleDefaultVerified =
      Boolean(nativeInfo && googleInstalled && (!defaultPkg || defaultPkg === GOOGLE_TTS_PACKAGE_NAME));
    const hasGoogleOrNeuralVoice = cleanVoices.some((v) => isHighQualityGoogleVoiceName(v.label));
    if (!isGoogleDefaultVerified && !hasGoogleOrNeuralVoice) {
      return {
        allowed: false,
        reason: 'outdated_google_tts',
        detectedEngineLabel,
        googleTtsInstalled: googleInstalled,
        needsPlayStoreInstall: true,
        needsEngineSwitch: googleInstalled
      };
    }
  }

  return {
    allowed: true,
    reason: null,
    detectedEngineLabel,
    googleTtsInstalled: googleInstalled,
    needsPlayStoreInstall: false,
    needsEngineSwitch: false
  };
}

export function getGuideStepsForLang(guide: BrandTtsGuide, lang: Language): { path: string; steps: string[] } {
  if (lang === 'mr') return { path: guide.pathMr, steps: guide.stepsMr };
  if (lang === 'hi') return { path: guide.pathHi, steps: guide.stepsHi };
  return { path: guide.pathEn, steps: guide.stepsEn };
}
