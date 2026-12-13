/**
 * Native Android AdMob Banner Service (@capacitor-community/admob)
 *
 * Shows a non-intrusive sticky BOTTOM_CENTER adaptive banner ad ONLY when running
 * inside the native Android app. Completely no-op on Web/PWA and iOS.
 * - Runs Google UMP consent check (GDPR/EEA/UK) cleanly before requesting ads.
 * - Dynamically updates `--ad-height` (and `--android-ad-offset`) via
 *   BannerAdPluginEvents.SizeChanged registered BEFORE showBanner().
 * - Exposes hideAndroidBanner() / resumeAndroidBanner() / removeAndroidBanner()
 *   so fullscreen overlays (splash screen, fullscreen photo lightbox) never overlap ads,
 *   and resets `--ad-height` back to 0px whenever hidden or removed.
 */

import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  type AdMobBannerSize
} from '@capacitor-community/admob';
import { setAdBannerHeight } from './deviceAndLayoutService';

export const DEFAULT_ANDROID_BANNER_HEIGHT_PX = 64;
const BANNER_TOP_CUSHION_PX = 4;
const FALLBACK_ADMOB_BANNER_ID = 'ca-app-pub-1956942894913079/6255553514';

export function isNativeAndroidPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

function resolveAdMobBannerId(): string {
  try {
    const envVal = (import.meta.env?.VITE_ADMOB_BANNER_ID || '').trim();
    if (envVal) return envVal;
  } catch {}
  return FALLBACK_ADMOB_BANNER_ID;
}

export function setDocumentAdHeight(heightPx: number): void {
  if (typeof document === 'undefined') return;
  try {
    const safeHeight = Math.max(0, Math.ceil(heightPx));
    if (typeof window !== 'undefined' && typeof window.setAdBannerHeight === 'function') {
      window.setAdBannerHeight(safeHeight);
    } else {
      setAdBannerHeight(safeHeight);
    }
  } catch {}
}

let sdkInitialized = false;
let consentChecked = false;
let bannerMounted = false;
let bannerHiddenCount = 0;
let cachedBannerHeightPx = 0;

/**
 * Checks Google UMP consent status on native Android before showing ads.
 * Non-EEA users (e.g. India) receive NOT_REQUIRED with zero popup shown.
 */
async function ensureGoogleUmpConsent(): Promise<void> {
  if (consentChecked || !isNativeAndroidPlatform()) return;
  consentChecked = true;
  try {
    const consentInfo = await AdMob.requestConsentInfo({});
    if (
      consentInfo?.isConsentFormAvailable &&
      consentInfo.status === AdmobConsentStatus.REQUIRED
    ) {
      await AdMob.showConsentForm();
    }
  } catch {
    // Offline or UMP not configured for region — allow AdMob SDK to handle gracefully
  }
}

/**
 * Queries native Android AdMob plugin for the live Adaptive Banner height in dp/px.
 */
async function queryLiveBannerHeightPx(): Promise<number> {
  if (!isNativeAndroidPlatform()) return 0;
  try {
    const admobAny = AdMob as unknown as {
      getBannerSize?: () => Promise<AdMobBannerSize>;
      getAdaptiveBannerSize?: () => Promise<AdMobBannerSize>;
    };
    if (typeof admobAny.getBannerSize === 'function') {
      const size = await admobAny.getBannerSize();
      if (size && typeof size.height === 'number' && size.height > 0) {
        return Math.ceil(size.height) + BANNER_TOP_CUSHION_PX;
      }
    }
    if (typeof admobAny.getAdaptiveBannerSize === 'function') {
      const size = await admobAny.getAdaptiveBannerSize();
      if (size && typeof size.height === 'number' && size.height > 0) {
        return Math.ceil(size.height) + BANNER_TOP_CUSHION_PX;
      }
    }
  } catch {
    // Ignore if plugin method is unavailable on current runtime
  }
  return 0;
}

/**
 * Temporarily hides the native AdMob banner (e.g. during fullscreen photo lightbox)
 * and immediately resets `--ad-height` to 0px to prevent UI overlap or accidental clicks.
 */
export async function hideAndroidBanner(): Promise<void> {
  bannerHiddenCount += 1;
  setDocumentAdHeight(0);
  if (!isNativeAndroidPlatform() || !bannerMounted) return;
  try {
    await AdMob.hideBanner();
  } catch {
    // ignore if banner is not currently shown
  }
}

/**
 * Resumes the native AdMob banner after fullscreen overlays close.
 * Immediately restores the last known banner height and re-syncs with native size.
 */
export async function resumeAndroidBanner(): Promise<void> {
  bannerHiddenCount = Math.max(0, bannerHiddenCount - 1);
  if (bannerHiddenCount > 0) return;
  if (!isNativeAndroidPlatform() || !bannerMounted) return;
  if (cachedBannerHeightPx > 0) {
    setDocumentAdHeight(cachedBannerHeightPx);
  }
  try {
    await AdMob.resumeBanner();
    const liveH = await queryLiveBannerHeightPx();
    if (bannerHiddenCount === 0 && liveH > 0) {
      cachedBannerHeightPx = liveH;
      setDocumentAdHeight(liveH);
    }
  } catch {
    // ignore if banner is not currently mounted
  }
}

/**
 * Removes the native AdMob banner and immediately resets `--ad-height` to 0px.
 */
export async function removeAndroidBanner(): Promise<void> {
  bannerMounted = false;
  bannerHiddenCount = 0;
  cachedBannerHeightPx = 0;
  setDocumentAdHeight(0);
  if (!isNativeAndroidPlatform()) return;
  try {
    await AdMob.removeBanner();
  } catch {
    // ignore if banner is not currently mounted
  }
}

/**
 * Initializes Google Mobile Ads SDK, verifies UMP consent, and mounts a sticky
 * BOTTOM_CENTER adaptive banner on native Android only. Registers SizeChanged
 * listener BEFORE showBanner() and verifies live height via getBannerSize() so
 * `--ad-height` NEVER lags at 0px while an AdMob banner is visible on screen.
 */
export function initAndroidAdaptiveBanner(
  onHeightChange?: (heightPx: number) => void
): () => void {
  if (!isNativeAndroidPlatform()) {
    setDocumentAdHeight(0);
    return () => {};
  }

  let disposed = false;
  let lastKnownBannerHeight = 0;
  let bannerActive = false;
  let showInFlight = false;
  const listenerHandles: Array<{ remove: () => Promise<void> }> = [];

  const applyAdHeight = (px: number) => {
    const cleanPx = Math.max(0, Math.ceil(px));
    if (cleanPx > 0) {
      cachedBannerHeightPx = cleanPx;
    }
    const safePx = bannerHiddenCount > 0 ? 0 : cleanPx;
    setDocumentAdHeight(safePx);
    if (!disposed) {
      onHeightChange?.(safePx);
    }
  };

  const syncLiveHeight = async (fallbackWhenVisible: boolean) => {
    if (disposed || !bannerActive) return;
    const liveH = await queryLiveBannerHeightPx();
    if (disposed || !bannerActive) return;
    if (liveH > 0) {
      lastKnownBannerHeight = liveH;
      applyAdHeight(liveH);
    } else if (lastKnownBannerHeight > 0) {
      applyAdHeight(lastKnownBannerHeight);
    } else if (fallbackWhenVisible) {
      lastKnownBannerHeight = DEFAULT_ANDROID_BANNER_HEIGHT_PX;
      applyAdHeight(DEFAULT_ANDROID_BANNER_HEIGHT_PX);
    }
  };

  const showAdaptiveBanner = async () => {
    if (disposed || showInFlight || bannerActive) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      applyAdHeight(0);
      return;
    }

    showInFlight = true;
    try {
      if (!sdkInitialized) {
        await AdMob.initialize({
          initializeForTesting: false
        });
        sdkInitialized = true;
      }

      if (disposed) return;

      await ensureGoogleUmpConsent();

      if (disposed) return;

      // @capacitor-community/admob v8 automatically offsets BOTTOM_CENTER by Android's
      // WindowInsetsCompat systemBars().bottom (3-button or gesture nav bar height).
      // Passing margin: 0 anchors the banner flush above the Android nav bar with 0px gap.
      await AdMob.showBanner({
        adId: resolveAdMobBannerId(),
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: false
      });
      bannerActive = true;
      bannerMounted = true;
      if (bannerHiddenCount > 0) {
        await AdMob.hideBanner().catch(() => {});
        applyAdHeight(0);
      } else {
        await syncLiveHeight(false);
      }
    } catch {
      bannerActive = false;
      bannerMounted = false;
      applyAdHeight(0);
    } finally {
      showInFlight = false;
    }
  };

  const handleOnline = () => {
    if (!disposed && !bannerActive) {
      void showAdaptiveBanner();
    }
  };

  const handleOffline = () => {
    if (disposed) return;
    lastKnownBannerHeight = 0;
    cachedBannerHeightPx = 0;
    applyAdHeight(0);
    if (bannerActive) {
      bannerActive = false;
      bannerMounted = false;
      void AdMob.removeBanner().catch(() => {});
    }
  };

  let resizeTimer: number | null = null;
  const handleViewportResize = () => {
    if (disposed || !bannerActive || bannerHiddenCount > 0) return;
    if (resizeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(resizeTimer);
    }
    if (typeof window !== 'undefined') {
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        if (!disposed && bannerActive && bannerHiddenCount === 0) {
          void syncLiveHeight(false);
        }
      }, 120);
    } else {
      void syncLiveHeight(false);
    }
  };

  const handleVisibilityOrResume = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    handleViewportResize();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('resize', handleViewportResize, { passive: true });
    window.addEventListener('orientationchange', handleViewportResize, { passive: true });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityOrResume);
    document.addEventListener('resume', handleVisibilityOrResume);
  }

  (async () => {
    try {
      // Register SizeChanged listener BEFORE calling AdMob.showBanner()
      const sizeHandle = await AdMob.addListener(
        BannerAdPluginEvents.SizeChanged,
        (size: AdMobBannerSize) => {
          if (disposed) return;
          const nextHeight =
            size && typeof size.height === 'number' && size.height > 0
              ? Math.ceil(size.height) + BANNER_TOP_CUSHION_PX
              : 0;
          lastKnownBannerHeight = nextHeight;
          applyAdHeight(nextHeight);
        }
      );
      listenerHandles.push(sizeHandle);

      const loadedHandle = await AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
        if (disposed) return;
        bannerActive = true;
        bannerMounted = true;
        if (bannerHiddenCount > 0) {
          void AdMob.hideBanner().catch(() => {});
          applyAdHeight(0);
        } else {
          // Guarantee `--admob-banner-height` is immediately set when the banner finishes loading
          void syncLiveHeight(true);
        }
      });
      listenerHandles.push(loadedHandle);

      const failedHandle = await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => {
        if (disposed) return;
        bannerActive = false;
        bannerMounted = false;
        lastKnownBannerHeight = 0;
        cachedBannerHeightPx = 0;
        applyAdHeight(0);
      });
      listenerHandles.push(failedHandle);

      const closedHandle = await AdMob.addListener(BannerAdPluginEvents.Closed, () => {
        if (disposed) return;
        if (bannerHiddenCount > 0 || !bannerActive) {
          applyAdHeight(0);
        }
      });
      listenerHandles.push(closedHandle);

      // Register BannerAdPluginEvents.Hidden if exposed by the runtime plugin version
      const hiddenEventName = (BannerAdPluginEvents as unknown as Record<string, string>).Hidden;
      if (hiddenEventName) {
        const admobRaw = AdMob as unknown as {
          addListener: (
            eventName: string,
            cb: () => void
          ) => Promise<{ remove: () => Promise<void> }>;
        };
        const hiddenHandle = await admobRaw.addListener(hiddenEventName, () => {
          if (disposed) return;
          applyAdHeight(0);
        });
        listenerHandles.push(hiddenHandle);
      }
    } catch {
      // Proceed gracefully even if listener registration is unavailable
    }

    await showAdaptiveBanner();
  })();

  return () => {
    disposed = true;
    if (resizeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(resizeTimer);
      resizeTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('orientationchange', handleViewportResize);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityOrResume);
      document.removeEventListener('resume', handleVisibilityOrResume);
    }
    for (const handle of listenerHandles) {
      void handle.remove().catch(() => {});
    }
    listenerHandles.length = 0;
    void removeAndroidBanner();
  };
}
