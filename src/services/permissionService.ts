/**
 * Smart Runtime Permission Manager (Google Play Store Policy Compliant)
 *
 * Principle of Least Privilege:
 * - Audits hardware features actually required by Flora and Grassland (Pench).
 * - This offline botanical field atlas uses Android Scoped Storage (`Directory.Documents` &
 *   `Directory.Data`), Android's system file picker (`<input type="file">`), and on-device
 *   Text-to-Speech. It NEVER requests unused dangerous permissions (`CAMERA`, `ACCESS_FINE_LOCATION`,
 *   `RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, or `WRITE_EXTERNAL_STORAGE`) that trigger Play Store
 *   rejections.
 * - Whenever an optional browser/runtime permission is needed in the future (e.g. Notifications),
 *   it displays a clear pre-permission rationale modal first and offers a direct "Open App Settings"
 *   fallback guide if the user denies permission.
 */

import { Capacitor } from '@capacitor/core';

export type ManagedPermissionType = 'camera' | 'location' | 'microphone' | 'notifications';
export type PermissionGrantStatus = 'granted' | 'denied' | 'prompt' | 'not-required';

export interface PermissionAuditItem {
  feature: ManagedPermissionType;
  requiredByApp: boolean;
  androidManifestPermission: string;
  reasonEn: string;
  reasonMr: string;
  reasonHi: string;
}

export interface PermissionRequestDialogState {
  isOpen: boolean;
  feature: ManagedPermissionType;
  mode: 'rationale' | 'settings-fallback';
  titleEn: string;
  titleMr: string;
  titleHi: string;
  explanationEn: string;
  explanationMr: string;
  explanationHi: string;
}

/**
 * Hardware audit for Flora and Grassland (Pench):
 * Zero dangerous Android runtime permissions are required on launch or during normal field use.
 */
export const APP_HARDWARE_PERMISSION_AUDIT: readonly PermissionAuditItem[] = [
  {
    feature: 'camera',
    requiredByApp: false,
    androidManifestPermission: 'Not requested (uses Android system Photo Picker)',
    reasonEn: 'Photos are imported via the privacy-safe Android system picker—no direct camera permission needed.',
    reasonMr: 'फोटो सुरक्षित अँड्रॉइड सिस्टीम पिकरद्वारे निवडले जातात—कॅमेरा परवानगीची गरज नाही.',
    reasonHi: 'फ़ोटो सुरक्षित एंड्रॉइड सिस्टम पिकर से चुने जाते हैं—कैमरा अनुमति की आवश्यकता नहीं है।'
  },
  {
    feature: 'location',
    requiredByApp: false,
    androidManifestPermission: 'Not requested',
    reasonEn: 'Pench field reference works 100% offline without tracking your GPS location.',
    reasonMr: 'पेंच वनस्पती मार्गदर्शक तुमचे GPS लोकेशन न घेता पूर्णपणे ऑफलाईन चालते.',
    reasonHi: 'पेंच वनस्पति गाइड आपका GPS स्थान लिए बिना पूरी तरह ऑफ़लाइन चलता है।'
  },
  {
    feature: 'microphone',
    requiredByApp: false,
    androidManifestPermission: 'Not requested',
    reasonEn: 'Voice narration uses audio output & TTS only—no microphone recording is performed.',
    reasonMr: 'आवाज मार्गदर्शक फक्त ऑडिओ प्लेबॅक वापरतो—मायक्रोफोन रेकॉर्डिंग होत नाही.',
    reasonHi: 'आवाज़ गाइड केवल ऑडियो प्लेबैक का उपयोग करता है—माइक्रोफ़ोन रिकॉर्डिंग नहीं होती।'
  },
  {
    feature: 'notifications',
    requiredByApp: false,
    androidManifestPermission: 'Not requested',
    reasonEn: 'The app never sends background push alerts, keeping battery usage minimal in forest areas.',
    reasonMr: 'अ‍ॅप बॅकग्राउंड नोटिफिकेशन पाठवत नाही, त्यामुळे जंगलात बॅटरी वाचते.',
    reasonHi: 'ऐप बैकग्राउंड सूचनाएँ नहीं भेजता, जिससे जंगल क्षेत्र में बैटरी बचती है।'
  }
] as const;

/**
 * Returns ONLY hardware permissions actively required by this app (empty list = zero unnecessary prompts).
 */
export function getRequiredAppPermissions(): PermissionAuditItem[] {
  return APP_HARDWARE_PERMISSION_AUDIT.filter((item) => item.requiredByApp);
}

const DEFAULT_RATIONALE_COPY: Record<
  ManagedPermissionType,
  {
    titleEn: string;
    titleMr: string;
    titleHi: string;
    explanationEn: string;
    explanationMr: string;
    explanationHi: string;
  }
> = {
  camera: {
    titleEn: 'Camera Access',
    titleMr: 'कॅमेरा परवानगी',
    titleHi: 'कैमरा अनुमति',
    explanationEn: 'Allow camera access only when capturing a new plant specimen photograph directly.',
    explanationMr: 'थेट नवीन वनस्पतीचा फोटो काढण्यासाठीच कॅमेरा परवानगी द्या.',
    explanationHi: 'सीधे नए पौधे का फ़ोटो लेने के लिए ही कैमरा अनुमति दें।'
  },
  location: {
    titleEn: 'Approximate Location',
    titleMr: 'अंदाजे स्थान परवानगी',
    titleHi: 'अनुमानित स्थान अनुमति',
    explanationEn: 'Used only when you explicitly tag a field sighting coordinate.',
    explanationMr: 'तुम्ही स्वतः नोंद टॅग केल्यासच स्थान वापरले जाईल.',
    explanationHi: 'केवल जब आप स्वयं फ़ील्ड अवलोकन टैग करें तभी स्थान उपयोग होगा।'
  },
  microphone: {
    titleEn: 'Microphone Access',
    titleMr: 'मायक्रोफोन परवानगी',
    titleHi: 'माइक्रोफ़ोन अनुमति',
    explanationEn: 'Used only when you explicitly record an audio field note.',
    explanationMr: 'तुम्ही स्वतः ऑडिओ नोंद रेकॉर्ड केल्यासच मायक्रोफोन वापरला जाईल.',
    explanationHi: 'केवल जब आप स्वयं ऑडियो नोट रिकॉर्ड करें तभी माइक्रोफ़ोन उपयोग होगा।'
  },
  notifications: {
    titleEn: 'Download Notifications',
    titleMr: 'डाउनलोड सूचना',
    titleHi: 'डाउनलोड सूचना',
    explanationEn: 'Shows progress notifications while offline media packs finish downloading.',
    explanationMr: 'ऑफलाईन मीडिया पॅक डाउनलोड प्रगती दाखवण्यासाठी उपयुक्त.',
    explanationHi: 'ऑफ़लाइन मीडिया पैक डाउनलोड प्रगति दिखाने के लिए उपयोगी।'
  }
};

type DialogListener = (state: PermissionRequestDialogState | null) => void;

class PermissionService {
  private listeners = new Set<DialogListener>();
  private activeDialog: PermissionRequestDialogState | null = null;
  private pendingResolver: ((proceed: boolean) => void) | null = null;

  public subscribe(listener: DialogListener): () => void {
    this.listeners.add(listener);
    listener(this.activeDialog);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const current = this.activeDialog;
    this.listeners.forEach((fn) => {
      try {
        fn(current);
      } catch {
        // Ignore listener error
      }
    });
  }

  public getAuditReport(): readonly PermissionAuditItem[] {
    return APP_HARDWARE_PERMISSION_AUDIT;
  }

  public async checkPermissionStatus(
    feature: ManagedPermissionType
  ): Promise<PermissionGrantStatus> {
    const audit = APP_HARDWARE_PERMISSION_AUDIT.find((item) => item.feature === feature);
    if (audit && !audit.requiredByApp) {
      return 'not-required';
    }

    if (typeof navigator === 'undefined') return 'prompt';

    if (feature === 'notifications' && typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      return 'prompt';
    }

    try {
      if (navigator.permissions?.query) {
        const permName =
          feature === 'location'
            ? ('geolocation' as PermissionName)
            : (feature as PermissionName);
        const result = await navigator.permissions.query({ name: permName });
        if (result.state === 'granted') return 'granted';
        if (result.state === 'denied') return 'denied';
        return 'prompt';
      }
    } catch {
      // Some WebViews do not expose navigator.permissions.query for every feature
    }
    return 'prompt';
  }

  private openDialog(state: PermissionRequestDialogState): Promise<boolean> {
    if (this.pendingResolver) {
      this.pendingResolver(false);
      this.pendingResolver = null;
    }
    this.activeDialog = state;
    this.emit();
    return new Promise<boolean>((resolve) => {
      this.pendingResolver = resolve;
    });
  }

  public resolveActiveDialog(proceed: boolean): void {
    const resolver = this.pendingResolver;
    this.pendingResolver = null;
    this.activeDialog = null;
    this.emit();
    if (resolver) {
      resolver(proceed);
    }
  }

  public dismissActiveDialog(): void {
    this.resolveActiveDialog(false);
  }

  /**
   * Opens Android App Details Settings directly when available via native bridge or intent URI,
   * returning true if a native settings route was invoked.
   */
  public openAndroidAppSettings(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const bridge = (window as unknown as {
        PenchAndroidTts?: {
          openAppSettings?: () => boolean;
          openTtsSettings?: () => boolean;
        };
      }).PenchAndroidTts;

      if (typeof bridge?.openAppSettings === 'function') {
        bridge.openAppSettings();
        return true;
      }

      if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
        window.location.href =
          'intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.gomen.grassfieldnotebook;end';
        return true;
      }
    } catch {
      // Fallback instructions remain visible inside the modal
    }
    return false;
  }

  /**
   * Displays a clean pre-permission explanation modal before triggering any runtime permission
   * prompt, and shows an "Open App Settings" fallback guide if the user denies the request.
   */
  public async requestFeaturePermission(
    feature: ManagedPermissionType,
    customCopy?: Partial<(typeof DEFAULT_RATIONALE_COPY)[ManagedPermissionType]>
  ): Promise<PermissionGrantStatus> {
    const audit = APP_HARDWARE_PERMISSION_AUDIT.find((item) => item.feature === feature);
    if (audit && !audit.requiredByApp) {
      return 'not-required';
    }

    const currentStatus = await this.checkPermissionStatus(feature);
    if (currentStatus === 'granted') {
      return 'granted';
    }

    const copy = { ...DEFAULT_RATIONALE_COPY[feature], ...(customCopy || {}) };

    if (currentStatus === 'denied') {
      await this.openDialog({
        isOpen: true,
        feature,
        mode: 'settings-fallback',
        ...copy
      });
      return 'denied';
    }

    // Step 1: Pre-permission rationale modal BEFORE invoking native OS prompt
    const userAgreed = await this.openDialog({
      isOpen: true,
      feature,
      mode: 'rationale',
      ...copy
    });
    if (!userAgreed) {
      return 'denied';
    }

    // Step 2: Trigger runtime request only for the explicitly requested feature
    let nextStatus: PermissionGrantStatus = 'denied';
    try {
      if (feature === 'notifications' && typeof Notification !== 'undefined') {
        const res = await Notification.requestPermission();
        nextStatus = res === 'granted' ? 'granted' : 'denied';
      } else if (feature === 'camera' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
        nextStatus = 'granted';
      } else if (feature === 'microphone' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        nextStatus = 'granted';
      } else if (feature === 'location' && navigator.geolocation) {
        nextStatus = await new Promise<PermissionGrantStatus>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => resolve('granted'),
            () => resolve('denied'),
            { timeout: 8000 }
          );
        });
      }
    } catch {
      nextStatus = 'denied';
    }

    // Step 3: If user denied the system prompt, present the direct Open App Settings guide
    if (nextStatus === 'denied') {
      await this.openDialog({
        isOpen: true,
        feature,
        mode: 'settings-fallback',
        ...copy
      });
    }

    return nextStatus;
  }
}

export const permissionService = new PermissionService();
