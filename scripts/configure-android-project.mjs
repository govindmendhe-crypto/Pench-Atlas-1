#!/usr/bin/env node
/**
 * Production Android Native Configuration Script for Flora and Grassland (Pench)
 *
 * Idempotently hardens the Capacitor-generated `android/` project for:
 *  1. Edge-to-Edge WindowInsetsCompat Bridge (status bar, display cutout, 3-button & gesture nav, IME)
 *  2. Hardware-Accelerated 60 FPS WebView + Android Hardware Back Button hierarchy
 *  3. Google Play Console Compliance (targetSdk 36 >= 35, minSdk 24, 16 KB jniLibs alignment,
 *     arm64-v8a + armeabi-v7a ABI filters, R8/ProGuard keep rules, minimal permissions, AdMob ID)
 *  4. Release Keystore Signing (when keystore.properties is present)
 *
 * Usage:
 *   node scripts/configure-android-project.mjs [--android-dir=android]
 */

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const androidDirArg = args.find((a) => a.startsWith('--android-dir='));
const ANDROID_DIR = path.resolve(
  androidDirArg ? androidDirArg.slice('--android-dir='.length) : 'android'
);

const APP_ID = 'com.gomen.grassfieldnotebook';
const APP_NAME = 'Flora and Grassland (Pench)';
const DEFAULT_ADMOB_APP_ID = 'ca-app-pub-1956942894913079~8744704222';
const ADMOB_APP_ID = (process.env.ADMOB_APP_ID || '').trim() || DEFAULT_ADMOB_APP_ID;

const MIN_SDK = 24;
const COMPILE_SDK = 36;
const TARGET_SDK = 36;

function readPackageVersion() {
  try {
    const pkgPath = path.resolve('package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg?.version && typeof pkg.version === 'string') {
        return pkg.version.trim();
      }
    }
  } catch {}
  return '2.0.0';
}

function resolveVersioning() {
  const pkgVersion = readPackageVersion();
  const runNumber = Number.parseInt(process.env.GITHUB_RUN_NUMBER || '0', 10) || 0;

  let versionCode = Number.parseInt(process.env.ANDROID_VERSION_CODE || '', 10);
  if (!Number.isFinite(versionCode) || versionCode <= 0) {
    // Stay strictly above prior Google Play Console uploads (e.g., 123 / 240)
    versionCode = 1000 + runNumber;
  }

  let versionName = (process.env.ANDROID_VERSION_NAME || '').trim();
  if (!versionName) {
    const parts = pkgVersion.split('.');
    if (runNumber > 0 && parts.length >= 2) {
      versionName = `${parts[0]}.${parts[1]}.${runNumber}`;
    } else {
      versionName = pkgVersion;
    }
  }

  return { versionCode, versionName };
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeMainActivity() {
  const packagePath = APP_ID.replace(/\./g, '/');
  const mainActivityPath = path.join(
    ANDROID_DIR,
    'app',
    'src',
    'main',
    'java',
    packagePath,
    'MainActivity.java'
  );
  ensureDir(path.dirname(mainActivityPath));

  const mainActivityJava = `package ${APP_ID};

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * Edge-to-Edge WindowInsets Intelligence & 60 FPS WebView Host for Flora and Grassland (Pench).
 *
 * Bridges live Android system bar, display cutout, 3-button/gesture navigation mode, and IME
 * metrics directly into the WebView via window.__updateNativeInsets(...), delegates the
 * Android hardware Back button through window.__onAndroidHardwareBack(), and exposes
 * window.PenchAndroidTts for Google Speech Services detection & direct Play Store launch.
 */
public class MainActivity extends BridgeActivity {

    private static final String GOOGLE_TTS_PACKAGE = "com.google.android.tts";
    private String lastInsetsJs = null;
    private boolean hasResumedOnce = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        configureEdgeToEdgeWindow();
        configureWebViewPerformance();
        attachAndroidTtsBridge();
        attachWindowInsetsBridge();
        attachHardwareBackNavigation();
    }

    @Override
    public void onResume() {
        super.onResume();
        View decorView = getWindow() != null ? getWindow().getDecorView() : null;
        if (decorView != null) {
            ViewCompat.requestApplyInsets(decorView);
            decorView.postDelayed(this::dispatchCachedInsetsToWebView, 180L);
        }
        if (hasResumedOnce) {
            notifyWebViewResume();
        }
        hasResumedOnce = true;
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) return;
        View decorView = getWindow() != null ? getWindow().getDecorView() : null;
        if (decorView != null) {
            ViewCompat.requestApplyInsets(decorView);
            decorView.postDelayed(this::dispatchCachedInsetsToWebView, 160L);
        }
    }

    private void configureEdgeToEdgeWindow() {
        try {
            Window window = getWindow();
            if (window == null) return;

            WindowCompat.setDecorFitsSystemWindows(window, false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(lp);
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.setNavigationBarContrastEnforced(false);
                window.setStatusBarContrastEnforced(false);
            }

            View decorView = window.getDecorView();
            if (decorView != null) {
                decorView.setBackgroundColor(Color.parseColor("#061810"));
                WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    // Dark forest #061810 background -> crisp light system icons
                    controller.setAppearanceLightStatusBars(false);
                    controller.setAppearanceLightNavigationBars(false);
                }
            }
        } catch (Throwable ignored) {
            // Keep activity launch resilient on customized OEM Android ROMs
        }
    }

    private void configureWebViewPerformance() {
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;

            webView.setBackgroundColor(Color.parseColor("#061810"));
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

            WebSettings settings = webView.getSettings();
            if (settings != null) {
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setMediaPlaybackRequiresUserGesture(false);
            }
        } catch (Throwable ignored) {
            // Safe fallback if WebView settings cannot be customized on older ROMs
        }
    }

    private void attachAndroidTtsBridge() {
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;
            webView.addJavascriptInterface(new AndroidTtsBridge(), "PenchAndroidTts");
        } catch (Throwable ignored) {
            // Safe fallback if JavascriptInterface cannot be attached
        }
    }

    private void notifyWebViewResume() {
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;
            webView.postDelayed(() -> {
                try {
                    webView.evaluateJavascript(
                        "(function(){try{if(typeof window.__onPenchAndroidResume==='function'){window.__onPenchAndroidResume();}}catch(e){}})();",
                        null
                    );
                } catch (Throwable ignored) {}
            }, 350L);
        } catch (Throwable ignored) {}
    }

    private final class AndroidTtsBridge {
        @JavascriptInterface
        public String getTtsEngineInfo() {
            boolean googleInstalled = false;
            boolean googleEnabled = false;
            long googleVersionCode = 0L;
            String defaultEngine = "";

            try {
                PackageManager pm = getPackageManager();
                PackageInfo info = pm.getPackageInfo(GOOGLE_TTS_PACKAGE, 0);
                if (info != null) {
                    googleInstalled = true;
                    googleEnabled = info.applicationInfo == null || info.applicationInfo.enabled;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        googleVersionCode = info.getLongVersionCode();
                    } else {
                        googleVersionCode = info.versionCode;
                    }
                }
            } catch (Throwable ignored) {
                googleInstalled = false;
            }

            try {
                String synth = Settings.Secure.getString(getContentResolver(), "tts_default_synth");
                if (synth != null) {
                    defaultEngine = synth.trim();
                }
            } catch (Throwable ignored) {}

            String safeDefault = defaultEngine.replace("\\\\", "\\\\\\\\").replace("\\"", "\\\\\\"");
            return String.format(
                java.util.Locale.US,
                "{\\"googleTtsInstalled\\":%b,\\"googleTtsEnabled\\":%b,\\"googleTtsVersionCode\\":%d,\\"defaultEnginePackage\\":\\"%s\\",\\"androidSdkInt\\":%d}",
                googleInstalled,
                googleEnabled,
                googleVersionCode,
                safeDefault,
                Build.VERSION.SDK_INT
            );
        }

        @JavascriptInterface
        public boolean openGoogleTtsPlayStore() {
            final boolean[] launched = new boolean[] { false };
            runOnUiThread(() -> {
                try {
                    Intent playIntent = new Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("market://details?id=" + GOOGLE_TTS_PACKAGE)
                    );
                    playIntent.setPackage("com.android.vending");
                    playIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(playIntent);
                    launched[0] = true;
                } catch (ActivityNotFoundException ignored) {
                    try {
                        Intent marketIntent = new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=" + GOOGLE_TTS_PACKAGE)
                        );
                        marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(marketIntent);
                        launched[0] = true;
                    } catch (Throwable ignored2) {
                        try {
                            Intent webIntent = new Intent(
                                Intent.ACTION_VIEW,
                                Uri.parse("https://play.google.com/store/apps/details?id=" + GOOGLE_TTS_PACKAGE)
                            );
                            webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(webIntent);
                            launched[0] = true;
                        } catch (Throwable ignored3) {}
                    }
                } catch (Throwable ignored) {}
            });
            return true;
        }

        @JavascriptInterface
        public boolean openAndroidTtsSettings() {
            runOnUiThread(() -> {
                try {
                    Intent ttsIntent = new Intent("com.android.settings.TTS_SETTINGS");
                    ttsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(ttsIntent);
                } catch (Throwable ignored) {
                    try {
                        Intent accIntent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                        accIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(accIntent);
                    } catch (Throwable ignored2) {}
                }
            });
            return true;
        }
    }

    private void attachWindowInsetsBridge() {
        try {
            Window window = getWindow();
            if (window == null) return;
            View decorView = window.getDecorView();
            if (decorView == null) return;

            ViewCompat.setOnApplyWindowInsetsListener(decorView, (view, windowInsets) -> {
                try {
                    float density = getResources().getDisplayMetrics().density;
                    if (density <= 0f) density = 1f;

                    Insets sysAndCutout = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars()
                            | WindowInsetsCompat.Type.displayCutout()
                    );
                    Insets navInsets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.navigationBars()
                    );
                    Insets tappableInsets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.tappableElement()
                    );
                    Insets imeInsets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.ime()
                    );

                    int topDp = Math.round(sysAndCutout.top / density);
                    int bottomDp = Math.round(sysAndCutout.bottom / density);
                    int leftDp = Math.round(sysAndCutout.left / density);
                    int rightDp = Math.round(sysAndCutout.right / density);

                    int imeRawDp = Math.round(imeInsets.bottom / density);
                    int imeBottomDp = Math.max(0, imeRawDp - bottomDp);

                    int navBottomDp = Math.round(navInsets.bottom / density);
                    int tappableBottomDp = Math.round(tappableInsets.bottom / density);
                    String navMode = (tappableBottomDp >= 28 || navBottomDp >= 34)
                        ? "three-button"
                        : "gesture";

                    String js = String.format(
                        java.util.Locale.US,
                        "(function(){try{"
                            + "var p={statusBarTop:%d,navBarBottom:%d,leftInset:%d,rightInset:%d,imeBottom:%d,navMode:'%s'};"
                            + "window.__penchPendingNativeInsets=p;"
                            + "if(typeof window.__updateNativeInsets==='function'){window.__updateNativeInsets(p);}"
                            + "else{var s=document.documentElement.style;"
                            + "s.setProperty('--native-safe-top','%dpx');"
                            + "s.setProperty('--native-safe-bottom','%dpx');"
                            + "s.setProperty('--native-safe-left','%dpx');"
                            + "s.setProperty('--native-safe-right','%dpx');"
                            + "s.setProperty('--native-ime-bottom','%dpx');"
                            + "document.documentElement.setAttribute('data-nav-mode','%s');}"
                            + "}catch(e){}})();",
                        topDp, bottomDp, leftDp, rightDp, imeBottomDp, navMode,
                        topDp, bottomDp, leftDp, rightDp, imeBottomDp, navMode
                    );

                    lastInsetsJs = js;
                    dispatchCachedInsetsToWebView();
                } catch (Throwable ignored) {
                    // Never block system inset propagation
                }
                return windowInsets;
            });

            ViewCompat.requestApplyInsets(decorView);
            decorView.postDelayed(this::dispatchCachedInsetsToWebView, 350L);
            decorView.postDelayed(this::dispatchCachedInsetsToWebView, 1100L);
            decorView.postDelayed(this::dispatchCachedInsetsToWebView, 2200L);
        } catch (Throwable ignored) {
            // CSS env(safe-area-inset-*) fallback remains active
        }
    }

    private void dispatchCachedInsetsToWebView() {
        if (lastInsetsJs == null) return;
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;
            final String script = lastInsetsJs;
            webView.post(() -> {
                try {
                    webView.evaluateJavascript(script, null);
                } catch (Throwable ignored) {}
            });
        } catch (Throwable ignored) {}
    }

    private void attachHardwareBackNavigation() {
        final OnBackPressedCallback callback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                try {
                    if (getBridge() != null && getBridge().getWebView() != null) {
                        WebView webView = getBridge().getWebView();
                        webView.evaluateJavascript(
                            "(function(){try{return typeof window.__onAndroidHardwareBack==='function'?Boolean(window.__onAndroidHardwareBack()):false;}catch(e){return false;}})();",
                            result -> {
                                if ("true".equals(result)) {
                                    return;
                                }
                                // On Home Hub with no open overlays -> cleanly delegate to Android
                                runOnUiThread(() -> {
                                    setEnabled(false);
                                    getOnBackPressedDispatcher().onBackPressed();
                                    setEnabled(true);
                                });
                            }
                        );
                        return;
                    }
                } catch (Throwable ignored) {}

                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        };
        getOnBackPressedDispatcher().addCallback(this, callback);
    }
}
`;

  fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
  console.log(`✅ Configured MainActivity.java at ${mainActivityPath}`);
}

function updateAndroidManifest() {
  const manifestPath = path.join(ANDROID_DIR, 'app', 'src', 'main', 'AndroidManifest.xml');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`AndroidManifest.xml not found at ${manifestPath}`);
  }

  let xml = fs.readFileSync(manifestPath, 'utf8');

  // Remove any unused privacy-sensitive permissions if introduced accidentally
  const forbiddenPermissions = [
    'android.permission.CAMERA',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.RECORD_AUDIO',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.READ_MEDIA_IMAGES',
    'android.permission.READ_MEDIA_VIDEO',
    'android.permission.READ_MEDIA_AUDIO'
  ];
  for (const perm of forbiddenPermissions) {
    const escaped = perm.replace(/\./g, '\\.');
    xml = xml.replace(
      new RegExp(`\\s*<uses-permission[^>]*android:name="${escaped}"[^>]*/>`, 'g'),
      ''
    );
  }

  // Ensure strictly required permissions exist once
  const requiredPermissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'com.google.android.gms.permission.AD_ID'
  ];
  for (const perm of requiredPermissions) {
    if (!xml.includes(`android:name="${perm}"`)) {
      xml = xml.replace(
        '<application',
        `    <uses-permission android:name="${perm}" />\n\n    <application`
      );
    }
  }

  // Android 11+ (API 30+) package visibility queries so the app can check whether
  // Speech Recognition & Synthesis from Google (com.google.android.tts) is installed
  // and open its Google Play Store install page directly.
  if (!xml.includes('com.google.android.tts')) {
    const queriesBlock = `    <queries>
        <package android:name="com.google.android.tts" />
        <package android:name="com.android.vending" />
        <intent>
            <action android:name="android.intent.action.TTS_SERVICE" />
        </intent>
    </queries>\n\n    <application`;
    xml = xml.replace('<application', queriesBlock);
  }

  // Harden <application> attributes
  xml = xml.replace(/<application\b([^>]*)>/, (match, attrs) => {
    let updated = attrs;
    const ensureAttr = (name, value) => {
      const re = new RegExp(`\\b${name.replace(':', '\\:')}="[^"]*"`);
      if (re.test(updated)) {
        updated = updated.replace(re, `${name}="${value}"`);
      } else {
        updated += `\n        ${name}="${value}"`;
      }
    };
    ensureAttr('android:hardwareAccelerated', 'true');
    ensureAttr('android:largeHeap', 'true');
    ensureAttr('android:usesCleartextTraffic', 'false');
    return `<application${updated}>`;
  });

  // Harden MainActivity <activity> attributes
  xml = xml.replace(/<activity\b([^>]*MainActivity[^>]*)>/s, (match, attrs) => {
    let updated = attrs;
    const ensureAttr = (name, value) => {
      const re = new RegExp(`\\b${name.replace(':', '\\:')}="[^"]*"`);
      if (re.test(updated)) {
        updated = updated.replace(re, `${name}="${value}"`);
      } else {
        updated += `\n            ${name}="${value}"`;
      }
    };
    ensureAttr('android:hardwareAccelerated', 'true');
    ensureAttr('android:launchMode', 'singleTask');
    ensureAttr('android:windowSoftInputMode', 'adjustResize');
    return `<activity${updated}>`;
  });

  // Ensure AdMob APPLICATION_ID meta-data
  const admobMetaTag = `        <meta-data\n            android:name="com.google.android.gms.ads.APPLICATION_ID"\n            android:value="${ADMOB_APP_ID}" />`;
  if (xml.includes('com.google.android.gms.ads.APPLICATION_ID')) {
    xml = xml.replace(
      /<meta-data\s+android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="[^"]*"\s*\/>/s,
      admobMetaTag.trim()
    );
  } else {
    xml = xml.replace('</application>', `${admobMetaTag}\n    </application>`);
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log(`✅ Hardened AndroidManifest.xml (AdMob ID: ${ADMOB_APP_ID})`);
}

function updateStylesAndStrings() {
  const valuesDir = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res', 'values');
  const valuesV28Dir = path.join(ANDROID_DIR, 'app', 'src', 'main', 'res', 'values-v28');
  ensureDir(valuesDir);
  ensureDir(valuesV28Dir);

  // 1. strings.xml
  const stringsPath = path.join(valuesDir, 'strings.xml');
  const stringsXml = `<?xml version='1.0' encoding='utf-8'?>
<resources>
    <string name="app_name">${APP_NAME}</string>
    <string name="title_activity_main">${APP_NAME}</string>
    <string name="package_name">${APP_ID}</string>
    <string name="custom_url_scheme">${APP_ID}</string>
</resources>
`;
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');

  // 2. values/styles.xml (zero white flash, edge-to-edge dark forest theme)
  const stylesPath = path.join(valuesDir, 'styles.xml');
  const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>

    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">#061810</item>
        <item name="colorPrimaryDark">#061810</item>
        <item name="colorAccent">#34D399</item>
        <item name="android:windowBackground">#061810</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">#061810</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#061810</item>
        <item name="android:windowBackground">#061810</item>
        <item name="windowSplashScreenBackground">#061810</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
`;
  fs.writeFileSync(stylesPath, stylesXml, 'utf8');

  // 3. values-v28/styles.xml (shortEdges display cutout mode, lint-safe for minSdk 24)
  const stylesV28Path = path.join(valuesV28Dir, 'styles.xml');
  const stylesV28Xml = `<?xml version="1.0" encoding="utf-8"?>
<resources>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">#061810</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#061810</item>
        <item name="android:windowBackground">#061810</item>
        <item name="windowSplashScreenBackground">#061810</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
`;
  fs.writeFileSync(stylesV28Path, stylesV28Xml, 'utf8');
  console.log('✅ Configured strings.xml, values/styles.xml, and values-v28/styles.xml');
}

function updateVariablesGradle() {
  const varsPath = path.join(ANDROID_DIR, 'variables.gradle');
  if (!fs.existsSync(varsPath)) {
    throw new Error(`variables.gradle not found at ${varsPath}`);
  }
  let content = fs.readFileSync(varsPath, 'utf8');
  content = content
    .replace(/minSdkVersion\s*=\s*\d+/, `minSdkVersion = ${MIN_SDK}`)
    .replace(/compileSdkVersion\s*=\s*\d+/, `compileSdkVersion = ${COMPILE_SDK}`)
    .replace(/targetSdkVersion\s*=\s*\d+/, `targetSdkVersion = ${TARGET_SDK}`);
  fs.writeFileSync(varsPath, content, 'utf8');
  console.log(
    `✅ Updated variables.gradle (minSdk=${MIN_SDK}, compileSdk=${COMPILE_SDK}, targetSdk=${TARGET_SDK})`
  );
}

function writeProguardRules() {
  const proguardPath = path.join(ANDROID_DIR, 'app', 'proguard-rules.pro');
  const rules = `# Flora and Grassland (Pench) — Production R8/ProGuard Rules
# Preserves Capacitor Bridge, Community Plugins, AdMob/UMP, Kotlin Coroutines, and WebView JS interfaces.

-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions

# Keep application classes & Capacitor plugins (including reflection annotations for R8 full mode)
-keep class ${APP_ID}.** { *; }
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class com.getcapacitor.community.** { *; }
-keep class com.getcapacitor.community.admob.** { *; }
-keep class com.getcapacitor.community.tts.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep @interface com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.PluginMethod { *; }

# Keep WebView JavaScript interfaces
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Google Mobile Ads (AdMob) & UMP Consent SDK
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
-keep public class * extends com.google.android.gms.ads.mediation.MediationAdapter { *; }

# Keep Kotlin metadata & coroutines service loaders
-keep class kotlin.Metadata { *; }
-keepclassmembers class kotlinx.coroutines.** { volatile <fields>; }

# Suppress benign optional-dependency & compile-only annotation warnings in AGP 8.13 R8 full mode
-dontwarn com.google.android.gms.**
-dontwarn com.google.android.ump.**
-dontwarn android.adservices.**
-dontwarn org.apache.cordova.**
-dontwarn kotlin.**
-dontwarn kotlinx.coroutines.**
-dontwarn javax.annotation.**
-dontwarn com.google.errorprone.**
-dontwarn org.jspecify.**
-dontwarn org.codehaus.mojo.animal_sniffer.**
-dontwarn sun.misc.Unsafe
`;
  fs.writeFileSync(proguardPath, rules, 'utf8');
  console.log('✅ Wrote Capacitor/AdMob-safe proguard-rules.pro');
}

function updateAppBuildGradle() {
  const buildGradlePath = path.join(ANDROID_DIR, 'app', 'build.gradle');
  if (!fs.existsSync(buildGradlePath)) {
    throw new Error(`app/build.gradle not found at ${buildGradlePath}`);
  }

  const { versionCode, versionName } = resolveVersioning();
  let content = fs.readFileSync(buildGradlePath, 'utf8');

  // Guarantee valid reverse-domain namespace & applicationId (never template com.getcapacitor.*)
  content = content.replace(/namespace\s*=?\s*["'][^"']*["']/, `namespace = "${APP_ID}"`);
  content = content.replace(/applicationId\s+["'][^"']*["']/, `applicationId "${APP_ID}"`);

  // Sync versionCode & versionName
  content = content.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  content = content.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

  // Add ABI filters (64-bit + 32-bit compatibility, drops emulator x86 bloat)
  if (!content.includes('abiFilters')) {
    content = content.replace(
      /defaultConfig\s*\{/,
      `defaultConfig {\n        ndk {\n            abiFilters 'arm64-v8a', 'armeabi-v7a'\n        }`
    );
  }

  // Ensure 16 KB page-size alignment for Android 15+ Google Play compliance
  if (!content.includes('useLegacyPackaging')) {
    content = content.replace(
      /^android\s*\{/m,
      `android {\n    packaging {\n        jniLibs {\n            useLegacyPackaging = false\n        }\n    }`
    );
  }

  // AGP 8.13+ requires proguard-android-optimize.txt when minifyEnabled true (proguard-android.txt is removed)
  content = content.replace(
    /getDefaultProguardFile\(['"]proguard-android\.txt['"]\)/g,
    `getDefaultProguardFile('proguard-android-optimize.txt')`
  );

  // Enable R8 code shrinking + resource shrinking in release with safe ProGuard keep rules
  content = content.replace(
    /release\s*\{([\s\S]*?)minifyEnabled\s+false/,
    (match, before) =>
      `release {${before}minifyEnabled true\n            shrinkResources true`
  );
  // Prevent duplicate shrinkResources lines on re-run
  content = content.replace(/(shrinkResources\s+true\s*\n\s*){2,}/g, 'shrinkResources true\n            ');

  // Wire signingConfigs.release cleanly if keystore.properties exists (import-safe Groovy syntax)
  const keystorePropsPath = path.join(ANDROID_DIR, 'keystore.properties');
  if (fs.existsSync(keystorePropsPath) && !content.includes('signingConfigs {')) {
    const signingBlock = `    signingConfigs {
        release {
            def keystorePropertiesFile = rootProject.file("keystore.properties")
            if (keystorePropertiesFile.exists()) {
                def props = new java.util.Properties()
                keystorePropertiesFile.withInputStream { props.load(it) }
                storeFile file(props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }
    }
    buildTypes {`;

    content = content.replace(
      /buildTypes\s*\{\s*release\s*\{/,
      `${signingBlock}\n        release {\n            signingConfig signingConfigs.release`
    );
  }

  fs.writeFileSync(buildGradlePath, content, 'utf8');
  console.log(
    `✅ Hardened app/build.gradle (id=${APP_ID}, versionCode=${versionCode}, versionName=${versionName}, 16KB aligned, R8 enabled)`
  );
}

function updateGradleProperties() {
  const propsPath = path.join(ANDROID_DIR, 'gradle.properties');
  let content = fs.existsSync(propsPath) ? fs.readFileSync(propsPath, 'utf8') : '';

  const desiredProps = {
    'org.gradle.jvmargs': '-Xmx3072m -Dfile.encoding=UTF-8',
    'org.gradle.parallel': 'true',
    'org.gradle.caching': 'true',
    'android.useAndroidX': 'true',
    'android.nonTransitiveRClass': 'true'
  };

  for (const [key, value] of Object.entries(desiredProps)) {
    const escapedKey = key.replace(/\./g, '\\.');
    const re = new RegExp(`^${escapedKey}=.*$`, 'm');
    if (re.test(content)) {
      content = content.replace(re, `${key}=${value}`);
    } else {
      content = `${content.trimEnd()}\n${key}=${value}\n`;
    }
  }

  fs.writeFileSync(propsPath, content.trimStart(), 'utf8');
  console.log('✅ Tuned gradle.properties for fast, low-memory CI builds');
}

function main() {
  if (!fs.existsSync(ANDROID_DIR)) {
    throw new Error(
      `Android directory not found at "${ANDROID_DIR}". Run "npx cap add android" first.`
    );
  }
  console.log(`🔧 Configuring native Android project at ${ANDROID_DIR}...`);
  writeMainActivity();
  updateAndroidManifest();
  updateStylesAndStrings();
  updateVariablesGradle();
  writeProguardRules();
  updateAppBuildGradle();
  updateGradleProperties();
  console.log('🚀 Native Android configuration complete.');
}

main();
