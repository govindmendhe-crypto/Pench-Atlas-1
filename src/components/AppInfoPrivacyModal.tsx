import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderOpen,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  X
} from 'lucide-react';
import { Language } from '../types';
import { APP_PACKAGE_ID, APP_VERSION } from '../services/mobileAppCapabilities';
import {
  getDeviceLayoutSnapshot,
  subscribeDeviceLayout,
  type DeviceAndLayoutSnapshot
} from '../services/deviceAndLayoutService';
import {
  getOfflineFolderDisplayPath,
  getPhoneFolderSummary,
  saveFileToPhone
} from '../services/phoneStorageService';
import { permissionService } from '../services/permissionService';

interface AppInfoPrivacyModalProps {
  currentLang: Language;
  speciesCount: number;
  onClose: () => void;
}

const DEVELOPER_EMAIL = 'govind.mendhe@gmail.com';

export const AppInfoPrivacyModal: React.FC<AppInfoPrivacyModalProps> = ({
  currentLang,
  speciesCount,
  onClose
}) => {
  const [deviceSnap, setDeviceSnap] = useState<DeviceAndLayoutSnapshot>(() =>
    getDeviceLayoutSnapshot()
  );
  const [exportStatus, setExportStatus] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);

  const folderSummary = getPhoneFolderSummary();
  const permissionAudit = permissionService.getAuditReport();

  useEffect(() => subscribeDeviceLayout(setDeviceSnap), []);

  useEffect(() => {
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('pench:back-request', onBack);
    return () => window.removeEventListener('pench:back-request', onBack);
  }, [onClose]);

  const handleExportReport = async () => {
    setIsExporting(true);
    setExportStatus('');
    try {
      const payload = {
        appName: 'Flora and Grassland (Pench)',
        packageId: APP_PACKAGE_ID,
        version: APP_VERSION,
        exportedAt: new Date().toISOString(),
        speciesCatalogCount: speciesCount,
        offlineFolder: getOfflineFolderDisplayPath(),
        device: {
          platform: deviceSnap.platform,
          model: deviceSnap.model,
          manufacturer: deviceSnap.manufacturer,
          osVersion: deviceSnap.osVersion,
          screen: `${deviceSnap.screenWidth}x${deviceSnap.screenHeight}`,
          aspectRatio: deviceSnap.aspectRatioLabel,
          pixelRatio: deviceSnap.devicePixelRatio,
          navMode: deviceSnap.navMode
        },
        privacy: {
          localOfflineStorageOnly: true,
          personalDataSold: false,
          adMobBannerAdsEnabledWhenOnline: true
        }
      };

      const fileName = `Pench-Atlas-Info-${new Date().toISOString().slice(0, 10)}.json`;
      const result = await saveFileToPhone({
        fileName,
        data: JSON.stringify(payload, null, 2),
        subfolder: 'Backups',
        format: 'json',
        openShareSheet: true,
        shareTitle: 'Flora and Grassland (Pench) Backup',
        shareText: `App info backup saved to ${getOfflineFolderDisplayPath('Backups')}`
      });

      if (result.success) {
        setExportStatus(
          result.mode === 'browser_download'
            ? currentLang === 'mr'
              ? `डाउनलोड पूर्ण: ${result.fileName}`
              : currentLang === 'hi'
              ? `डाउनलोड पूर्ण: ${result.fileName}`
              : `Downloaded: ${result.fileName}`
            : currentLang === 'mr'
            ? `जतन झाले: ${result.displayPath}`
            : currentLang === 'hi'
            ? `सहेजा गया: ${result.displayPath}`
            : `Saved to ${result.displayPath}`
        );
      } else {
        setExportStatus(
          result.error ||
            (currentLang === 'mr'
              ? 'फाइल जतन करताना त्रुटी आली.'
              : currentLang === 'hi'
              ? 'फ़ाइल सहेजने में त्रुटि हुई।'
              : 'Unable to save export file.')
        );
      }
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Info and Privacy"
      className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-4 bg-black/82 app-safe-overlay animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[86dvh] rounded-[26px] bg-[#081F15] border border-white/15 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white leading-tight truncate">
                {currentLang === 'mr'
                  ? 'अ‍ॅप माहिती व गोपनीयता'
                  : currentLang === 'hi'
                  ? 'ऐप जानकारी व गोपनीयता'
                  : 'App Info & Privacy'}
              </h2>
              <p className="text-[11px] text-emerald-300/90 truncate">
                Flora and Grassland (Pench) · v{APP_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed">
          {/* 1. Version & Device Profile */}
          <section className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-300">
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>
                {currentLang === 'mr'
                  ? 'आवृत्ती व डिव्हाइस माहिती'
                  : currentLang === 'hi'
                  ? 'संस्करण व डिवाइस जानकारी'
                  : 'Version & Device Compatibility'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-black/25 px-2.5 py-2 border border-white/8">
                <span className="block text-emerald-200/65">App Version</span>
                <span className="font-semibold text-white">v{APP_VERSION}</span>
              </div>
              <div className="rounded-xl bg-black/25 px-2.5 py-2 border border-white/8">
                <span className="block text-emerald-200/65">Species Atlas</span>
                <span className="font-semibold text-white">{speciesCount} species</span>
              </div>
              <div className="rounded-xl bg-black/25 px-2.5 py-2 border border-white/8">
                <span className="block text-emerald-200/65">Device / OS</span>
                <span className="font-semibold text-white truncate block">
                  {deviceSnap.model} ({deviceSnap.osVersion})
                </span>
              </div>
              <div className="rounded-xl bg-black/25 px-2.5 py-2 border border-white/8">
                <span className="block text-emerald-200/65">Screen Ratio</span>
                <span className="font-semibold text-white">
                  {deviceSnap.aspectRatioLabel} · {deviceSnap.devicePixelRatio}x
                </span>
              </div>
            </div>
          </section>

          {/* 2. Offline Scoped Storage Folder Location */}
          <section className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-emerald-300">
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>
                {currentLang === 'mr'
                  ? 'ऑफलाईन फाइल फोल्डर (Scoped Storage)'
                  : currentLang === 'hi'
                  ? 'ऑफ़लाइन फ़ाइल फ़ोल्डर (Scoped Storage)'
                  : 'Offline Folder Location'}
              </span>
            </div>
            <div className="rounded-xl bg-black/30 border border-emerald-400/20 px-3 py-2 font-mono text-[11px] text-emerald-200 break-all">
              {folderSummary.rootDisplayPath}
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              {folderSummary.subfolders.map((sub) => (
                <span
                  key={sub.name}
                  className="px-2 py-0.5 rounded-lg bg-white/[0.07] border border-white/10 text-emerald-100/90 font-mono"
                >
                  /{sub.name}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExportReport}
              disabled={isExporting}
              className="w-full min-h-[40px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-100 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {isExporting
                  ? currentLang === 'mr'
                    ? 'जतन होत आहे...'
                    : currentLang === 'hi'
                    ? 'सहेजा जा रहा है...'
                    : 'Saving...'
                  : currentLang === 'mr'
                  ? 'बॅकअप फाइल Documents मध्ये जतन करा'
                  : currentLang === 'hi'
                  ? 'बैकअप फ़ाइल Documents में सहेजें'
                  : 'Save Backup to Documents Folder'}
              </span>
            </button>
            {exportStatus && (
              <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="break-all">{exportStatus}</span>
              </p>
            )}
          </section>

          {/* 3. Privacy Policy & Google Play Data Safety Disclosure */}
          <section className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-emerald-300">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                {currentLang === 'mr'
                  ? 'गोपनीयता धोरण व डेटा सुरक्षा (Data Safety)'
                  : currentLang === 'hi'
                  ? 'गोपनीयता नीति व डेटा सुरक्षा (Data Safety)'
                  : 'Privacy Policy & Data Safety'}
              </span>
            </div>

            <div className="space-y-2 text-emerald-100/90 text-[11.5px]">
              <p>
                <strong className="text-white">
                  {currentLang === 'mr'
                    ? '१. स्थानिक ऑफलाईन संचयन:'
                    : currentLang === 'hi'
                    ? '1. स्थानीय ऑफ़लाइन संग्रहण:'
                    : '1. On-Device Offline Storage:'}
                </strong>{' '}
                {currentLang === 'mr'
                  ? 'वनस्पती माहिती, बुकमार्क, भाषा सेटिंग्ज आणि डाउनलोड केलेले फोटो/ऑडिओ तुमच्या फोनमध्येच सुरक्षित राहतात. कोणतीही वैयक्तिक माहिती विकली किंवा शेअर केली जात नाही.'
                  : currentLang === 'hi'
                  ? 'वनस्पति डेटा, बुकमार्क, भाषा सेटिंग्स और डाउनलोड मीडिया केवल आपके फ़ोन पर सुरक्षित रहते हैं। कोई भी व्यक्तिगत डेटा बेचा या साझा नहीं किया जाता।'
                  : 'All botanical species records, bookmarks, language preferences, offline photos, audio packs, and exported files are stored locally on your device. No personal identity, contact, or location data is collected or sold.'}
              </p>

              <p>
                <strong className="text-white">
                  {currentLang === 'mr'
                    ? '२. जाहिराती व AdMob Advertising ID:'
                    : currentLang === 'hi'
                    ? '2. विज्ञापन व AdMob Advertising ID:'
                    : '2. Advertising (Google AdMob):'}
                </strong>{' '}
                {currentLang === 'mr'
                  ? 'अँड्रॉइड अ‍ॅप ऑनलाईन असताना खालील बाजूस Google AdMob बॅनर दाखवण्यासाठी Google Advertising ID वापरला जाऊ शकतो. ऑफलाईन मोडमध्ये कोणतीही जाहिरात लोड होत नाही.'
                  : currentLang === 'hi'
                  ? 'एंड्रॉइड ऐप ऑनलाइन होने पर निचले बैनर विज्ञापन हेतु Google AdMob द्वारा Android Advertising ID का उपयोग किया जा सकता है। ऑफ़लाइन मोड में कोई विज्ञापन लोड नहीं होता।'
                  : 'When online in the Android app, Google AdMob may use the Android Advertising ID and coarse device signals to display non-intrusive bottom adaptive banner ads (with Google UMP consent where required). No ads load while offline.'}
              </p>

              <p>
                <strong className="text-white">
                  {currentLang === 'mr'
                    ? '३. अनावश्यक परवानग्या नाहीत:'
                    : currentLang === 'hi'
                    ? '3. कोई अनावश्यक अनुमति नहीं:'
                    : '3. Minimal Permissions Policy:'}
                </strong>{' '}
                {currentLang === 'mr'
                  ? 'हे अ‍ॅप कॅमेरा, GPS लोकेशन, मायक्रोफोन किंवा जुन्या स्टोरेज परवानग्यांची मागणी करत नाही.'
                  : currentLang === 'hi'
                  ? 'यह ऐप कैमरा, GPS लोकेशन, माइक्रोफ़ोन या पुरानी स्टोरेज अनुमतियाँ नहीं माँगता।'
                  : 'This app requests zero sensitive hardware permissions (no Camera, Location, Microphone, or legacy External Storage permissions).'}
              </p>
            </div>

            <div className="pt-1 grid grid-cols-2 gap-1.5 text-[10px]">
              {permissionAudit.map((item) => (
                <div
                  key={item.feature}
                  className="rounded-xl bg-black/25 border border-white/8 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <span className="capitalize text-emerald-100/85">{item.feature}</span>
                  <span className="text-emerald-300 font-semibold">Not Needed</span>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Developer Contact */}
          <section className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="font-bold text-white text-xs">
                {currentLang === 'mr'
                  ? 'डेव्हलपर संपर्क'
                  : currentLang === 'hi'
                  ? 'डेवलपर संपर्क'
                  : 'Developer Contact'}
              </div>
              <div className="text-[11px] text-emerald-200/80">
                Govind Mendhe · Forest Guard, Pench Tiger Reserve
              </div>
            </div>
            <a
              href={`mailto:${DEVELOPER_EMAIL}?subject=Flora%20and%20Grassland%20(Pench)%20Support`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 font-semibold text-[11px] shrink-0"
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span>{DEVELOPER_EMAIL}</span>
            </a>
          </section>
        </div>
      </div>
    </div>
  );
};
