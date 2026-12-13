import React, { useEffect, useState } from 'react';
import { Bell, Camera, ExternalLink, MapPin, Mic, ShieldCheck, X } from 'lucide-react';
import { Language } from '../types';
import {
  permissionService,
  type ManagedPermissionType,
  type PermissionRequestDialogState
} from '../services/permissionService';

interface PermissionRationaleModalProps {
  currentLang: Language;
}

function getFeatureIcon(feature: ManagedPermissionType) {
  switch (feature) {
    case 'camera':
      return <Camera className="w-5 h-5" />;
    case 'location':
      return <MapPin className="w-5 h-5" />;
    case 'microphone':
      return <Mic className="w-5 h-5" />;
    case 'notifications':
      return <Bell className="w-5 h-5" />;
  }
}

export const PermissionRationaleModal: React.FC<PermissionRationaleModalProps> = ({
  currentLang
}) => {
  const [dialog, setDialog] = useState<PermissionRequestDialogState | null>(null);

  useEffect(() => permissionService.subscribe(setDialog), []);

  useEffect(() => {
    if (!dialog?.isOpen) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      permissionService.dismissActiveDialog();
    };
    window.addEventListener('pench:back-request', onBack);
    return () => window.removeEventListener('pench:back-request', onBack);
  }, [dialog?.isOpen]);

  if (!dialog || !dialog.isOpen) return null;

  const title =
    currentLang === 'mr'
      ? dialog.titleMr
      : currentLang === 'hi'
      ? dialog.titleHi
      : dialog.titleEn;

  const explanation =
    currentLang === 'mr'
      ? dialog.explanationMr
      : currentLang === 'hi'
      ? dialog.explanationHi
      : dialog.explanationEn;

  const isSettingsFallback = dialog.mode === 'settings-fallback';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/82 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          permissionService.dismissActiveDialog();
        }
      }}
    >
      <div className="w-full max-w-sm rounded-[24px] bg-[#081F15] border border-white/15 p-5 space-y-4 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              {getFeatureIcon(dialog.feature)}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white leading-tight">{title}</h3>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 mt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {isSettingsFallback
                  ? currentLang === 'mr'
                    ? 'परवानगी नाकारली'
                    : currentLang === 'hi'
                    ? 'अनुमति अस्वीकृत'
                    : 'Permission Denied'
                  : currentLang === 'mr'
                  ? 'परवानगी आवश्यक का?'
                  : currentLang === 'hi'
                  ? 'यह अनुमति क्यों?'
                  : 'Why this is needed'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => permissionService.dismissActiveDialog()}
            aria-label="Close"
            className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-emerald-100/90">{explanation}</p>

        {isSettingsFallback && (
          <div className="rounded-2xl bg-black/35 border border-amber-400/30 p-3 text-[11px] leading-relaxed text-amber-100/90 space-y-1">
            <p className="font-bold text-amber-300">
              {currentLang === 'mr'
                ? 'अँड्रॉइड सेटिंग्जमधून सुरू कसे करावे:'
                : currentLang === 'hi'
                ? 'एंड्रॉइड सेटिंग्स से कैसे चालू करें:'
                : 'How to enable in Android Settings:'}
            </p>
            <p>
              {currentLang === 'mr'
                ? 'Settings → Apps → Flora and Grassland (Pench) → Permissions → आवश्यक परवानगी Allow करा.'
                : currentLang === 'hi'
                ? 'Settings → Apps → Flora and Grassland (Pench) → Permissions → आवश्यक अनुमति Allow करें।'
                : 'Settings → Apps → Flora and Grassland (Pench) → Permissions → Allow.'}
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => permissionService.dismissActiveDialog()}
            className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-emerald-100 cursor-pointer"
          >
            {currentLang === 'mr' ? 'आता नको' : currentLang === 'hi' ? 'अभी नहीं' : 'Not Now'}
          </button>

          {isSettingsFallback ? (
            <button
              type="button"
              onClick={() => {
                permissionService.openAndroidAppSettings();
                permissionService.resolveActiveDialog(true);
              }}
              className="h-10 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1A1202] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {currentLang === 'mr'
                  ? 'App Settings उघडा'
                  : currentLang === 'hi'
                  ? 'App Settings खोलें'
                  : 'Open App Settings'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => permissionService.resolveActiveDialog(true)}
              className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#041E11] text-xs font-bold cursor-pointer"
            >
              {currentLang === 'mr' ? 'पुढे सुरू ठेवा' : currentLang === 'hi' ? 'जारी रखें' : 'Continue'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
