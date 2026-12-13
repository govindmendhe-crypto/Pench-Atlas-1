/**
 * Device Model, Screen Ratio & Seamless AdMob + Navigation Layout Service
 *
 * - Queries hardware metadata via `@capacitor/device` (Android model, manufacturer, OS version,
 *   WebView version, platform) with safe browser fallbacks on desktop/PWA.
 * - Tracks live screen dimensions, viewport dimensions, `devicePixelRatio`, simplified screen
 *   aspect ratio (e.g. `20:9`, `19.5:9`, `16:9`, `4:3`), orientation, and safe-area insets
 *   (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`, plus Android `WindowInsetsCompat`).
 * - Exposes `window.setAdBannerHeight(px: number)` so native AdMob adaptive banner events and
 *   WebView bridges update `--admob-banner-height` seamlessly (resetting to `0px` when offline or failed).
 */

import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import {
  viewportLayoutService,
  type AndroidNavMode,
  type ViewportLayoutSnapshot
} from './viewportLayoutService';

export interface DeviceAndLayoutSnapshot {
  platform: 'android' | 'ios' | 'web';
  isNativeAndroid: boolean;
  model: string;
  manufacturer: string;
  osVersion: string;
  androidSDKVersion: number | null;
  webViewVersion: string;
  screenWidth: number;
  screenHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  aspectRatioValue: number;
  aspectRatioLabel: string;
  formFactor: 'phone' | 'phablet' | 'tablet' | 'desktop';
  orientation: 'portrait' | 'landscape';
  safeAreaInsetTop: number;
  safeAreaInsetBottom: number;
  safeAreaInsetLeft: number;
  safeAreaInsetRight: number;
  adBannerHeightPx: number;
  navMode: AndroidNavMode;
  isOnline: boolean;
  updatedAt: number;
}

declare global {
  interface Window {
    setAdBannerHeight?: (px: number) => void;
  }
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Formats a human-readable aspect ratio label (e.g., 20:9, 19.5:9, 16:9, 4:3)
 * normalized to long-side : short-side so portrait/landscape phones match standard specs.
 */
export function computeAspectRatioLabel(width: number, height: number): {
  value: number;
  label: string;
} {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longSide = Math.max(safeW, safeH);
  const shortSide = Math.min(safeW, safeH);
  const value = Number((longSide / shortSide).toFixed(2));

  const standardRatios: Array<{ ratio: number; label: string }> = [
    { ratio: 21 / 9, label: '21:9' },
    { ratio: 20.5 / 9, label: '20.5:9' },
    { ratio: 20 / 9, label: '20:9' },
    { ratio: 19.5 / 9, label: '19.5:9' },
    { ratio: 19 / 9, label: '19:9' },
    { ratio: 18.5 / 9, label: '18.5:9' },
    { ratio: 18 / 9, label: '18:9' },
    { ratio: 16 / 9, label: '16:9' },
    { ratio: 16 / 10, label: '16:10' },
    { ratio: 3 / 2, label: '3:2' },
    { ratio: 4 / 3, label: '4:3' },
    { ratio: 1, label: '1:1' }
  ];

  for (const candidate of standardRatios) {
    if (Math.abs(value - candidate.ratio) <= 0.04) {
      return { value, label: candidate.label };
    }
  }

  const divisor = gcd(longSide, shortSide);
  const num = Math.round(longSide / divisor);
  const den = Math.round(shortSide / divisor);
  if (num <= 32 && den <= 24) {
    return { value, label: `${num}:${den}` };
  }
  return { value, label: `${value.toFixed(2)}:1` };
}

function resolveFormFactor(
  viewportWidth: number,
  viewportHeight: number,
  platform: 'android' | 'ios' | 'web'
): 'phone' | 'phablet' | 'tablet' | 'desktop' {
  const shortSide = Math.min(viewportWidth, viewportHeight);
  if (platform === 'web' && shortSide >= 900) return 'desktop';
  if (shortSide >= 600) return 'tablet';
  if (shortSide >= 412) return 'phablet';
  return 'phone';
}

function parseBrowserDeviceFallback(): {
  model: string;
  manufacturer: string;
  osVersion: string;
  webViewVersion: string;
} {
  if (typeof navigator === 'undefined') {
    return { model: 'Unknown', manufacturer: 'Unknown', osVersion: 'Unknown', webViewVersion: '' };
  }
  const ua = navigator.userAgent || '';
  const androidMatch = ua.match(/Android\s+([0-9.]+)(?:;\s*([^;)]+))?/i);
  const chromeMatch = ua.match(/(?:Chrome|Chromium)\/([0-9.]+)/i);
  if (androidMatch) {
    const osVersion = androidMatch[1] || 'Unknown';
    const rawModel = (androidMatch[2] || 'Android Device').replace(/\s+Build\/.*$/i, '').trim();
    const manufacturer = rawModel.split(/\s+/)[0] || 'Android';
    return {
      model: rawModel || 'Android Device',
      manufacturer,
      osVersion,
      webViewVersion: chromeMatch?.[1] || ''
    };
  }
  return {
    model: navigator.platform || 'Web Browser',
    manufacturer: 'Browser',
    osVersion: 'Web',
    webViewVersion: chromeMatch?.[1] || ''
  };
}

class DeviceAndLayoutService {
  private initialized = false;
  private listeners = new Set<(snap: DeviceAndLayoutSnapshot) => void>();
  private unsubscribeViewport: (() => void) | null = null;
  private adBannerHeightPx = 0;

  private hardwareInfo: {
    platform: 'android' | 'ios' | 'web';
    isNativeAndroid: boolean;
    model: string;
    manufacturer: string;
    osVersion: string;
    androidSDKVersion: number | null;
    webViewVersion: string;
  } = (() => {
    const fallback = parseBrowserDeviceFallback();
    let platform: 'android' | 'ios' | 'web' = 'web';
    let isNativeAndroid = false;
    try {
      const capPlatform = Capacitor.getPlatform();
      if (capPlatform === 'android' || capPlatform === 'ios') {
        platform = capPlatform;
      }
      isNativeAndroid = Capacitor.isNativePlatform() && capPlatform === 'android';
    } catch {
      platform = 'web';
      isNativeAndroid = false;
    }
    return {
      platform,
      isNativeAndroid,
      model: fallback.model,
      manufacturer: fallback.manufacturer,
      osVersion: fallback.osVersion,
      androidSDKVersion: null,
      webViewVersion: fallback.webViewVersion
    };
  })();

  private snapshot: DeviceAndLayoutSnapshot = this.buildSnapshot(viewportLayoutService.getSnapshot());

  private buildSnapshot(vp: ViewportLayoutSnapshot): DeviceAndLayoutSnapshot {
    const screenWidth =
      typeof window !== 'undefined' && window.screen?.width
        ? Math.round(window.screen.width)
        : vp.viewportWidth;
    const screenHeight =
      typeof window !== 'undefined' && window.screen?.height
        ? Math.round(window.screen.height)
        : vp.viewportHeight;
    const dpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? Number(window.devicePixelRatio.toFixed(2))
        : 1;
    const ratio = computeAspectRatioLabel(
      screenWidth || vp.viewportWidth,
      screenHeight || vp.viewportHeight
    );
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

    return {
      platform: this.hardwareInfo.platform,
      isNativeAndroid: this.hardwareInfo.isNativeAndroid,
      model: this.hardwareInfo.model,
      manufacturer: this.hardwareInfo.manufacturer,
      osVersion: this.hardwareInfo.osVersion,
      androidSDKVersion: this.hardwareInfo.androidSDKVersion,
      webViewVersion: this.hardwareInfo.webViewVersion,
      screenWidth,
      screenHeight,
      viewportWidth: vp.viewportWidth,
      viewportHeight: vp.viewportHeight,
      devicePixelRatio: dpr,
      aspectRatioValue: ratio.value,
      aspectRatioLabel: ratio.label,
      formFactor: resolveFormFactor(vp.viewportWidth, vp.viewportHeight, this.hardwareInfo.platform),
      orientation: vp.orientation,
      safeAreaInsetTop: vp.safeTop,
      safeAreaInsetBottom: vp.safeBottom,
      safeAreaInsetLeft: vp.safeLeft,
      safeAreaInsetRight: vp.safeRight,
      adBannerHeightPx: this.adBannerHeightPx,
      navMode: vp.detectedNavMode,
      isOnline,
      updatedAt: Date.now()
    };
  }

  private applyDocumentAttributes(snap: DeviceAndLayoutSnapshot): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-device-platform', snap.platform);
    root.setAttribute('data-device-form-factor', snap.formFactor);
    root.setAttribute('data-orientation', snap.orientation);
    root.style.setProperty('--device-pixel-ratio', String(snap.devicePixelRatio));
  }

  private emit(): void {
    const current = this.snapshot;
    this.applyDocumentAttributes(current);
    this.listeners.forEach((listener) => {
      try {
        listener(current);
      } catch {
        // Ignore subscriber error to keep layout updates reliable
      }
    });
  }

  private refreshFromViewport(vp: ViewportLayoutSnapshot): void {
    const next = this.buildSnapshot(vp);
    const prev = this.snapshot;
    const changed =
      prev.model !== next.model ||
      prev.manufacturer !== next.manufacturer ||
      prev.osVersion !== next.osVersion ||
      prev.androidSDKVersion !== next.androidSDKVersion ||
      prev.screenWidth !== next.screenWidth ||
      prev.screenHeight !== next.screenHeight ||
      prev.viewportWidth !== next.viewportWidth ||
      prev.viewportHeight !== next.viewportHeight ||
      prev.devicePixelRatio !== next.devicePixelRatio ||
      prev.aspectRatioLabel !== next.aspectRatioLabel ||
      prev.orientation !== next.orientation ||
      prev.safeAreaInsetTop !== next.safeAreaInsetTop ||
      prev.safeAreaInsetBottom !== next.safeAreaInsetBottom ||
      prev.safeAreaInsetLeft !== next.safeAreaInsetLeft ||
      prev.safeAreaInsetRight !== next.safeAreaInsetRight ||
      prev.adBannerHeightPx !== next.adBannerHeightPx ||
      prev.navMode !== next.navMode ||
      prev.isOnline !== next.isOnline;

    if (changed) {
      this.snapshot = next;
      this.emit();
    }
  }

  /**
   * Authoritative global setter wired to `window.setAdBannerHeight(px)` and AdMob events.
   * Updates `--admob-banner-height` alongside synced layout aliases so the App Bottom Navigation
   * Bar and scroll viewports stitch seamlessly above the live AdMob adaptive banner with 0px gap.
   */
  public setAdBannerHeight(px: number): void {
    const cleanPx = Number.isFinite(px) ? Math.max(0, Math.ceil(px)) : 0;
    const effectivePx =
      typeof navigator !== 'undefined' && navigator.onLine === false ? 0 : cleanPx;

    this.adBannerHeightPx = effectivePx;

    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.style.setProperty('--admob-banner-height', `${effectivePx}px`);
      root.style.setProperty('--banner-height', `${effectivePx}px`);
      root.style.setProperty('--ad-height', `${effectivePx}px`);
      root.style.setProperty('--android-ad-offset', `${effectivePx}px`);
      root.setAttribute('data-banner-active', effectivePx > 0 ? 'true' : 'false');
    }

    viewportLayoutService.notifyBannerHeightChanged(effectivePx);
    this.refreshFromViewport(viewportLayoutService.getSnapshot());
  }

  public getSnapshot(): DeviceAndLayoutSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: (snap: DeviceAndLayoutSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Loads native Android/iOS hardware specs via `@capacitor/device` asynchronously.
   */
  private async detectNativeDeviceInfo(): Promise<void> {
    try {
      const info = await Device.getInfo();
      const capPlatform = Capacitor.getPlatform();
      const platform: 'android' | 'ios' | 'web' =
        info.platform === 'android' || capPlatform === 'android'
          ? 'android'
          : info.platform === 'ios' || capPlatform === 'ios'
          ? 'ios'
          : 'web';

      const fallback = parseBrowserDeviceFallback();
      this.hardwareInfo = {
        platform,
        isNativeAndroid: Capacitor.isNativePlatform() && platform === 'android',
        model: info.model || fallback.model,
        manufacturer: info.manufacturer || fallback.manufacturer,
        osVersion: info.osVersion || fallback.osVersion,
        androidSDKVersion:
          typeof info.androidSDKVersion === 'number' ? info.androidSDKVersion : null,
        webViewVersion: info.webViewVersion || fallback.webViewVersion
      };
      this.refreshFromViewport(viewportLayoutService.getSnapshot());
    } catch {
      // Keep parsed user-agent fallback if Device plugin is unavailable
    }
  }

  public init(): () => void {
    if (typeof window === 'undefined') return () => {};

    // Always expose `window.setAdBannerHeight(px)` for native Android WebView & AdMob callbacks
    window.setAdBannerHeight = (px: number) => {
      this.setAdBannerHeight(px);
    };

    if (this.initialized) {
      this.refreshFromViewport(viewportLayoutService.getSnapshot());
      return () => {};
    }
    this.initialized = true;

    this.applyDocumentAttributes(this.snapshot);
    void this.detectNativeDeviceInfo();

    this.unsubscribeViewport = viewportLayoutService.subscribe((vpSnap) => {
      this.refreshFromViewport(vpSnap);
    });

    const handleOffline = () => {
      this.setAdBannerHeight(0);
    };
    const handleOnline = () => {
      this.refreshFromViewport(viewportLayoutService.getSnapshot());
    };
    const handleResize = () => {
      this.refreshFromViewport(viewportLayoutService.getSnapshot());
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize, { passive: true });

    return () => {
      this.initialized = false;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      if (this.unsubscribeViewport) {
        this.unsubscribeViewport();
        this.unsubscribeViewport = null;
      }
    };
  }
}

export const deviceAndLayoutService = new DeviceAndLayoutService();

export function initDeviceAndLayoutService(): () => void {
  return deviceAndLayoutService.init();
}

export function setAdBannerHeight(px: number): void {
  deviceAndLayoutService.setAdBannerHeight(px);
}

export function getDeviceLayoutSnapshot(): DeviceAndLayoutSnapshot {
  return deviceAndLayoutService.getSnapshot();
}

export function subscribeDeviceLayout(
  listener: (snap: DeviceAndLayoutSnapshot) => void
): () => void {
  return deviceAndLayoutService.subscribe(listener);
}
