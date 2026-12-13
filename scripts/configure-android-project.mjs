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
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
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

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Edge-to-Edge WindowInsets Intelligence, Native TTS/Audio Pack Engine, Streaming ZIP
 * Installer, and 60 FPS WebView Host for Flora and Grassland (Pench).
 */
public class MainActivity extends BridgeActivity {

    private static final String GOOGLE_TTS_PACKAGE = "com.google.android.tts";
    private static final String APP_DATA_ROOT_NAME = "GrassFieldNotebook";
    private String lastInsetsJs = null;
    private boolean hasResumedOnce = false;

    private final ExecutorService nativeBridgeExecutor = Executors.newSingleThreadExecutor();
    private final Object synthTtsLock = new Object();
    private TextToSpeech synthTts = null;
    private boolean synthTtsReady = false;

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
            decorView.post(this::refreshWindowInsetsSnapshot);
            decorView.postDelayed(this::refreshWindowInsetsSnapshot, 200L);
        }
        if (hasResumedOnce) {
            notifyWebViewResume();
        }
        hasResumedOnce = true;
    }

    @Override
    public void onDestroy() {
        try {
            synchronized (synthTtsLock) {
                if (synthTts != null) {
                    try { synthTts.stop(); } catch (Throwable ignored) {}
                    try { synthTts.shutdown(); } catch (Throwable ignored) {}
                    synthTts = null;
                    synthTtsReady = false;
                }
            }
            nativeBridgeExecutor.shutdownNow();
        } catch (Throwable ignored) {}
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) return;
        View decorView = getWindow() != null ? getWindow().getDecorView() : null;
        if (decorView != null) {
            decorView.post(this::refreshWindowInsetsSnapshot);
            decorView.postDelayed(this::refreshWindowInsetsSnapshot, 180L);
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
                    controller.setAppearanceLightStatusBars(false);
                    controller.setAppearanceLightNavigationBars(false);
                }
            }
        } catch (Throwable ignored) {}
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
        } catch (Throwable ignored) {}
    }

    private void attachAndroidTtsBridge() {
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;
            webView.addJavascriptInterface(new AndroidTtsBridge(), "PenchAndroidTts");
        } catch (Throwable ignored) {}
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

    private void dispatchBridgeResult(final String requestId, final JSONObject payload) {
        try {
            if (getBridge() == null) return;
            final WebView webView = getBridge().getWebView();
            if (webView == null) return;
            final String idLiteral = JSONObject.quote(requestId == null ? "" : requestId);
            final String jsonLiteral = JSONObject.quote(payload.toString());
            final String script = "(function(){try{if(typeof window.__onPenchNativeBridgeResult==='function'){window.__onPenchNativeBridgeResult("
                + idLiteral + "," + jsonLiteral + ");}}catch(e){}})();";
            webView.post(() -> {
                try {
                    webView.evaluateJavascript(script, null);
                } catch (Throwable ignored) {}
            });
        } catch (Throwable ignored) {}
    }

    private void dispatchBridgeProgress(final String requestId, final int percent, final String detail) {
        try {
            if (getBridge() == null) return;
            final WebView webView = getBridge().getWebView();
            if (webView == null) return;
            final String idLiteral = JSONObject.quote(requestId == null ? "" : requestId);
            final String detailLiteral = JSONObject.quote(detail == null ? "" : detail);
            final String script = "(function(){try{if(typeof window.__onPenchNativeBridgeProgress==='function'){window.__onPenchNativeBridgeProgress("
                + idLiteral + "," + percent + "," + detailLiteral + ");}}catch(e){}})();";
            webView.post(() -> {
                try {
                    webView.evaluateJavascript(script, null);
                } catch (Throwable ignored) {}
            });
        } catch (Throwable ignored) {}
    }

    private File resolveConfinedAppDataFile(String relativePath) throws Exception {
        File appRoot = new File(getFilesDir(), APP_DATA_ROOT_NAME);
        if (!appRoot.exists()) appRoot.mkdirs();
        String cleanRel = (relativePath == null ? "" : relativePath).replace("\\\\", "/").replaceAll("^/+", "");
        if (cleanRel.isEmpty() || cleanRel.contains("..")) {
            throw new SecurityException("Invalid relative path");
        }
        File target = new File(appRoot, cleanRel);
        String rootCanon = appRoot.getCanonicalPath();
        String targetCanon = target.getCanonicalPath();
        if (!targetCanon.equals(rootCanon) && !targetCanon.startsWith(rootCanon + File.separator)) {
            throw new SecurityException("Path escapes app data boundary");
        }
        return target;
    }

    private boolean ensureSynthTtsReady() {
        synchronized (synthTtsLock) {
            if (synthTts != null && synthTtsReady) return true;
        }
        final CountDownLatch initLatch = new CountDownLatch(1);
        final boolean[] ok = new boolean[] { false };
        try {
            TextToSpeech tts = new TextToSpeech(getApplicationContext(), status -> {
                ok[0] = (status == TextToSpeech.SUCCESS);
                initLatch.countDown();
            }, GOOGLE_TTS_PACKAGE);
            initLatch.await(10, TimeUnit.SECONDS);
            if (!ok[0]) {
                try { tts.shutdown(); } catch (Throwable ignored) {}
                // Fallback to system default engine if Google package init failed
                final CountDownLatch fallbackLatch = new CountDownLatch(1);
                tts = new TextToSpeech(getApplicationContext(), status -> {
                    ok[0] = (status == TextToSpeech.SUCCESS);
                    fallbackLatch.countDown();
                });
                fallbackLatch.await(10, TimeUnit.SECONDS);
            }
            if (ok[0]) {
                synchronized (synthTtsLock) {
                    synthTts = tts;
                    synthTtsReady = true;
                }
                return true;
            } else {
                try { tts.shutdown(); } catch (Throwable ignored) {}
            }
        } catch (Throwable ignored) {}
        return false;
    }

    private void selectBestLocalVoice(TextToSpeech tts, String localeTag) {
        Locale targetLocale = Locale.forLanguageTag(localeTag != null && !localeTag.isEmpty() ? localeTag : "mr-IN");
        try {
            tts.setLanguage(targetLocale);
        } catch (Throwable ignored) {}
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices == null || voices.isEmpty()) return;
            String wantLang = targetLocale.getLanguage().toLowerCase(Locale.US);
            String wantCountry = targetLocale.getCountry().toLowerCase(Locale.US);
            Voice best = null;
            int bestScore = Integer.MIN_VALUE;
            for (Voice v : voices) {
                if (v == null || v.getLocale() == null) continue;
                String vLang = v.getLocale().getLanguage().toLowerCase(Locale.US);
                if (!vLang.equals(wantLang)) continue;
                int score = 0;
                if (!v.isNetworkConnectionRequired()) score += 120;
                String vCountry = v.getLocale().getCountry().toLowerCase(Locale.US);
                if (!wantCountry.isEmpty() && vCountry.equals(wantCountry)) score += 60;
                if (v.getQuality() >= Voice.QUALITY_HIGH) score += 80;
                else if (v.getQuality() >= Voice.QUALITY_NORMAL) score += 40;
                String nameLower = v.getName() != null ? v.getName().toLowerCase(Locale.US) : "";
                if (nameLower.contains("local") || nameLower.contains("language")) score += 35;
                // Prefer sweet, smooth Google neural female narrators for warm documentary tone
                if (nameLower.contains("mrf") || nameLower.contains("hia") || nameLower.contains("hid")
                    || nameLower.contains("ena") || nameLower.contains("ene") || nameLower.contains("female")) {
                    score += 65;
                }
                if (nameLower.contains("mrm") || nameLower.contains("hid-m") || nameLower.contains("male")) {
                    score -= 25;
                }
                if (nameLower.contains("espeak") || nameLower.contains("pico")) score -= 300;
                if (score > bestScore) {
                    bestScore = score;
                    best = v;
                }
            }
            if (best != null) {
                tts.setVoice(best);
            }
        } catch (Throwable ignored) {}
    }

    /**
     * Transcodes a 16-bit PCM WAV file into compact 24 kbps mono AAC (.m4a) using Android's
     * hardware/software MediaCodec + MediaMuxer (no external libraries required).
     */
    private boolean encodeWavToM4a(File wavFile, File m4aFile) {
        MediaCodec codec = null;
        MediaMuxer muxer = null;
        FileInputStream fis = null;
        try {
            fis = new FileInputStream(wavFile);
            byte[] header = new byte[44];
            if (fis.read(header) < 44) return false;

            int channels = ((header[22] & 0xFF) | ((header[23] & 0xFF) << 8));
            int sampleRate = ((header[24] & 0xFF)
                | ((header[25] & 0xFF) << 8)
                | ((header[26] & 0xFF) << 16)
                | ((header[27] & 0xFF) << 24));
            int bitsPerSample = ((header[34] & 0xFF) | ((header[35] & 0xFF) << 8));
            if (channels < 1 || channels > 2 || sampleRate < 8000 || sampleRate > 48000 || bitsPerSample != 16) {
                return false;
            }

            // Seek to actual "data" chunk in case WAV contains extra subchunks before data
            fis.close();
            fis = new FileInputStream(wavFile);
            byte[] probe = new byte[12];
            if (fis.read(probe) < 12) return false;
            boolean foundData = false;
            byte[] chunkHdr = new byte[8];
            while (fis.read(chunkHdr) == 8) {
                String tag = new String(chunkHdr, 0, 4, StandardCharsets.US_ASCII);
                long chunkLen = ((long)(chunkHdr[4] & 0xFF))
                    | (((long)(chunkHdr[5] & 0xFF)) << 8)
                    | (((long)(chunkHdr[6] & 0xFF)) << 16)
                    | (((long)(chunkHdr[7] & 0xFF)) << 24);
                if ("data".equals(tag)) {
                    foundData = true;
                    break;
                }
                if (chunkLen < 0 || chunkLen > wavFile.length()) break;
                long remaining = chunkLen;
                while (remaining > 0) {
                    long skipped = fis.skip(remaining);
                    if (skipped <= 0) break;
                    remaining -= skipped;
                }
            }
            if (!foundData) return false;

            MediaFormat format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, channels);
            format.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            format.setInteger(MediaFormat.KEY_BIT_RATE, 24000);
            format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);

            codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            codec.start();

            if (m4aFile.exists()) m4aFile.delete();
            muxer = new MediaMuxer(m4aFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int muxerTrack = -1;
            boolean muxerStarted = false;

            MediaCodec.BufferInfo bufferInfo = new MediaCodec.BufferInfo();
            byte[] pcmBuf = new byte[4096];
            boolean inputDone = false;
            boolean outputDone = false;
            long totalSamplesRead = 0L;
            int bytesPerFrame = channels * 2;

            while (!outputDone) {
                if (!inputDone) {
                    int inIndex = codec.dequeueInputBuffer(10000);
                    if (inIndex >= 0) {
                        ByteBuffer inBuf = codec.getInputBuffer(inIndex);
                        if (inBuf != null) {
                            inBuf.clear();
                            int maxRead = Math.min(pcmBuf.length, inBuf.remaining());
                            int read = fis.read(pcmBuf, 0, maxRead);
                            if (read <= 0) {
                                codec.queueInputBuffer(inIndex, 0, 0,
                                    (totalSamplesRead * 1_000_000L) / sampleRate,
                                    MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                inputDone = true;
                            } else {
                                inBuf.put(pcmBuf, 0, read);
                                long ptsUs = (totalSamplesRead * 1_000_000L) / sampleRate;
                                totalSamplesRead += (read / bytesPerFrame);
                                codec.queueInputBuffer(inIndex, 0, read, ptsUs, 0);
                            }
                        }
                    }
                }

                int outIndex = codec.dequeueOutputBuffer(bufferInfo, 10000);
                if (outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    if (!muxerStarted) {
                        muxerTrack = muxer.addTrack(codec.getOutputFormat());
                        muxer.start();
                        muxerStarted = true;
                    }
                } else if (outIndex >= 0) {
                    ByteBuffer outBuf = codec.getOutputBuffer(outIndex);
                    if (outBuf != null && bufferInfo.size > 0
                        && (bufferInfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0
                        && muxerStarted) {
                        outBuf.position(bufferInfo.offset);
                        outBuf.limit(bufferInfo.offset + bufferInfo.size);
                        muxer.writeSampleData(muxerTrack, outBuf, bufferInfo);
                    }
                    codec.releaseOutputBuffer(outIndex, false);
                    if ((bufferInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        outputDone = true;
                    }
                }
            }

            if (muxerStarted) {
                try { muxer.stop(); } catch (Throwable ignored) {}
            }
            return m4aFile.exists() && m4aFile.length() > 256;
        } catch (Throwable ignored) {
            try { if (m4aFile.exists()) m4aFile.delete(); } catch (Throwable ignored2) {}
            return false;
        } finally {
            try { if (fis != null) fis.close(); } catch (Throwable ignored) {}
            try { if (codec != null) { codec.stop(); codec.release(); } } catch (Throwable ignored) {}
            try { if (muxer != null) muxer.release(); } catch (Throwable ignored) {}
        }
    }

    private String readHttpResponseString(HttpURLConnection conn) {
        try {
            InputStream is = conn.getResponseCode() >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (is == null) return "";
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) > 0) {
                bos.write(buf, 0, n);
            }
            is.close();
            return bos.toString("UTF-8");
        } catch (Throwable ignored) {
            return "";
        }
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
                Locale.US,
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
            runOnUiThread(() -> {
                try {
                    Intent playIntent = new Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("market://details?id=" + GOOGLE_TTS_PACKAGE)
                    );
                    playIntent.setPackage("com.android.vending");
                    playIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(playIntent);
                } catch (ActivityNotFoundException ignored) {
                    try {
                        Intent marketIntent = new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=" + GOOGLE_TTS_PACKAGE)
                        );
                        marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(marketIntent);
                    } catch (Throwable ignored2) {
                        try {
                            Intent webIntent = new Intent(
                                Intent.ACTION_VIEW,
                                Uri.parse("https://play.google.com/store/apps/details?id=" + GOOGLE_TTS_PACKAGE)
                            );
                            webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(webIntent);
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

        @JavascriptInterface
        public boolean openAppSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())
                    );
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Throwable ignored) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(fallback);
                    } catch (Throwable ignored2) {}
                }
            });
            return true;
        }

        /**
         * Synthesizes narration text offline using the phone's Google TTS neural voice (0 AI tokens)
         * and compresses it to compact 24 kbps mono AAC (.m4a) inside GrassFieldNotebook/<outputRelBasePath>.m4a
         * (or falls back cleanly to .wav if MediaCodec is unavailable).
         */
        @JavascriptInterface
        public void synthesizeToLocalAudio(
            final String requestId,
            final String text,
            final String localeTag,
            final float rate,
            final String outputRelBasePath
        ) {
            nativeBridgeExecutor.execute(() -> {
                JSONObject res = new JSONObject();
                File tempWav = null;
                try {
                    if (text == null || text.trim().isEmpty()) {
                        throw new IllegalArgumentException("Empty narration text");
                    }
                    if (!ensureSynthTtsReady()) {
                        throw new IllegalStateException("Android TextToSpeech engine unavailable");
                    }
                    final TextToSpeech tts;
                    synchronized (synthTtsLock) {
                        tts = synthTts;
                    }
                    if (tts == null) {
                        throw new IllegalStateException("TextToSpeech not initialized");
                    }

                    selectBestLocalVoice(tts, localeTag);
                    float safeRate = Math.max(0.76f, Math.min(1.18f, rate > 0f ? rate : 0.90f));
                    tts.setSpeechRate(safeRate);
                    // Gentle +0.03 pitch warmth creates a natural, sweet human storytelling tone
                    tts.setPitch(1.03f);

                    String cleanBase = outputRelBasePath.replaceAll("\\\\.(m4a|wav|mp3)$", "");
                    File targetM4a = resolveConfinedAppDataFile(cleanBase + ".m4a");
                    File targetWav = resolveConfinedAppDataFile(cleanBase + ".wav");
                    File parentDir = targetM4a.getParentFile();
                    if (parentDir != null && !parentDir.exists()) parentDir.mkdirs();

                    tempWav = new File(getCacheDir(), "tts_synth_" + System.currentTimeMillis() + ".wav");
                    final CountDownLatch doneLatch = new CountDownLatch(1);
                    final boolean[] synthOk = new boolean[] { false };
                    final String[] synthErr = new String[] { "" };
                    final String uttId = "pench_synth_" + System.nanoTime();

                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {}
                        @Override
                        public void onDone(String utteranceId) {
                            if (uttId.equals(utteranceId)) {
                                synthOk[0] = true;
                                doneLatch.countDown();
                            }
                        }
                        @Override
                        public void onError(String utteranceId) {
                            if (uttId.equals(utteranceId)) {
                                synthErr[0] = "TTS synthesis error";
                                doneLatch.countDown();
                            }
                        }
                        @Override
                        public void onError(String utteranceId, int errorCode) {
                            if (uttId.equals(utteranceId)) {
                                synthErr[0] = "TTS error code " + errorCode;
                                doneLatch.countDown();
                            }
                        }
                    });

                    Bundle params = new Bundle();
                    int queued = tts.synthesizeToFile(text.trim(), params, tempWav, uttId);
                    if (queued != TextToSpeech.SUCCESS) {
                        throw new IllegalStateException("TTS synthesizeToFile rejected");
                    }

                    boolean finished = doneLatch.await(45, TimeUnit.SECONDS);
                    if (!finished || !synthOk[0] || !tempWav.exists() || tempWav.length() < 512) {
                        throw new IllegalStateException(
                            synthErr[0].isEmpty() ? "TTS synthesis timed out or returned empty audio" : synthErr[0]
                        );
                    }

                    boolean encoded = encodeWavToM4a(tempWav, targetM4a);
                    File finalFile;
                    String finalExt;
                    if (encoded) {
                        if (targetWav.exists()) targetWav.delete();
                        finalFile = targetM4a;
                        finalExt = "m4a";
                    } else {
                        if (targetM4a.exists()) targetM4a.delete();
                        try (InputStream in = new FileInputStream(tempWav);
                             OutputStream out = new FileOutputStream(targetWav)) {
                            byte[] buf = new byte[16384];
                            int n;
                            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        }
                        finalFile = targetWav;
                        finalExt = "wav";
                    }

                    res.put("ok", true);
                    res.put("relPath", cleanBase + "." + finalExt);
                    res.put("fileName", finalFile.getName());
                    res.put("ext", finalExt);
                    res.put("sizeBytes", finalFile.length());
                } catch (Throwable err) {
                    try {
                        res.put("ok", false);
                        res.put("error", err.getMessage() != null ? err.getMessage() : "Synthesis failed");
                    } catch (Throwable ignored) {}
                } finally {
                    if (tempWav != null && tempWav.exists()) {
                        try { tempWav.delete(); } catch (Throwable ignored) {}
                    }
                    dispatchBridgeResult(requestId, res);
                }
            });
        }

        /**
         * Streams all audio files in GrassFieldNotebook/<sourceDirRelPath> + voice-manifest.json
         * into a single ZIP file at GrassFieldNotebook/<outputZipRelPath> with 0 JS RAM spike.
         */
        @JavascriptInterface
        public void packExportedAudioZip(
            final String requestId,
            final String sourceDirRelPath,
            final String manifestJson,
            final String outputZipRelPath
        ) {
            nativeBridgeExecutor.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    File srcDir = resolveConfinedAppDataFile(sourceDirRelPath);
                    File outZip = resolveConfinedAppDataFile(outputZipRelPath);
                    if (!srcDir.exists() || !srcDir.isDirectory()) {
                        throw new IllegalStateException("No generated audio clips found to pack");
                    }
                    File outParent = outZip.getParentFile();
                    if (outParent != null && !outParent.exists()) outParent.mkdirs();
                    if (outZip.exists()) outZip.delete();

                    File[] files = srcDir.listFiles();
                    int packedCount = 0;
                    try (ZipOutputStream zos = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(outZip)))) {
                        zos.setLevel(Deflater.BEST_SPEED);
                        byte[] buf = new byte[16384];

                        if (manifestJson != null && !manifestJson.isEmpty()) {
                            zos.putNextEntry(new ZipEntry("voice-manifest.json"));
                            zos.write(manifestJson.getBytes(StandardCharsets.UTF_8));
                            zos.closeEntry();
                        }

                        if (files != null) {
                            for (File f : files) {
                                if (f == null || !f.isFile() || f.length() < 200) continue;
                                String lower = f.getName().toLowerCase(Locale.US);
                                if (!lower.endsWith(".m4a") && !lower.endsWith(".mp3") && !lower.endsWith(".wav")) continue;
                                zos.putNextEntry(new ZipEntry("audio/" + f.getName()));
                                try (InputStream in = new BufferedInputStream(new FileInputStream(f))) {
                                    int n;
                                    while ((n = in.read(buf)) > 0) {
                                        zos.write(buf, 0, n);
                                    }
                                }
                                zos.closeEntry();
                                packedCount++;
                            }
                        }
                    }

                    if (packedCount == 0) {
                        throw new IllegalStateException("No audio files were packed into ZIP");
                    }

                    res.put("ok", true);
                    res.put("zipRelPath", outputZipRelPath);
                    res.put("fileCount", packedCount);
                    res.put("sizeBytes", outZip.length());
                } catch (Throwable err) {
                    try {
                        res.put("ok", false);
                        res.put("error", err.getMessage() != null ? err.getMessage() : "ZIP pack failed");
                    } catch (Throwable ignored) {}
                } finally {
                    dispatchBridgeResult(requestId, res);
                }
            });
        }

        /**
         * Copies an exported local ZIP from GrassFieldNotebook/<zipRelPath> into Android Downloads
         * (MediaStore.Downloads on API 29+, app external Downloads on API 24-28; zero permissions needed).
         */
        @JavascriptInterface
        public void saveExportedZipToDownloads(
            final String requestId,
            final String zipRelPath,
            final String displayName
        ) {
            nativeBridgeExecutor.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    File srcZip = resolveConfinedAppDataFile(zipRelPath);
                    if (!srcZip.exists() || srcZip.length() < 100) {
                        throw new IllegalStateException("Exported ZIP file not found");
                    }
                    String safeDisplay = (displayName == null ? "grass-ai-audio-pack.zip" : displayName)
                        .replaceAll("[^a-zA-Z0-9._-]", "_");
                    if (!safeDisplay.toLowerCase(Locale.US).endsWith(".zip")) {
                        safeDisplay += ".zip";
                    }

                    String savedLocation;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Downloads.DISPLAY_NAME, safeDisplay);
                        values.put(MediaStore.Downloads.MIME_TYPE, "application/zip");
                        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/PenchAtlas");
                        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                        if (uri == null) {
                            throw new IllegalStateException("Could not create file in Downloads");
                        }
                        try (InputStream in = new BufferedInputStream(new FileInputStream(srcZip));
                             OutputStream out = getContentResolver().openOutputStream(uri)) {
                            if (out == null) throw new IllegalStateException("Could not open Downloads stream");
                            byte[] buf = new byte[32768];
                            int n;
                            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        }
                        savedLocation = "Downloads/PenchAtlas/" + safeDisplay;
                    } else {
                        File extDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (extDir == null) throw new IllegalStateException("External Downloads unavailable");
                        if (!extDir.exists()) extDir.mkdirs();
                        File dest = new File(extDir, safeDisplay);
                        try (InputStream in = new BufferedInputStream(new FileInputStream(srcZip));
                             OutputStream out = new BufferedOutputStream(new FileOutputStream(dest))) {
                            byte[] buf = new byte[32768];
                            int n;
                            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        }
                        savedLocation = dest.getAbsolutePath();
                    }

                    res.put("ok", true);
                    res.put("savedPath", savedLocation);
                    res.put("sizeBytes", srcZip.length());
                } catch (Throwable err) {
                    try {
                        res.put("ok", false);
                        res.put("error", err.getMessage() != null ? err.getMessage() : "Could not save ZIP to Downloads");
                    } catch (Throwable ignored) {}
                } finally {
                    dispatchBridgeResult(requestId, res);
                }
            });
        }

        /**
         * Option 2 (Direct from APK): Streams a local ZIP file directly to GitHub Releases
         * using an Admin-entered PAT (never hardcoded, never logged, strict host allowlist).
         */
        @JavascriptInterface
        public void uploadLocalZipToGitHubRelease(
            final String requestId,
            final String zipRelPath,
            final String repo,
            final String tag,
            final String assetName,
            final String releaseTitle,
            final String releaseNotes,
            final String githubPat
        ) {
            nativeBridgeExecutor.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    if (githubPat == null || githubPat.trim().length() < 10) {
                        throw new IllegalArgumentException("Valid GitHub PAT is required");
                    }
                    String cleanRepo = repo == null ? "" : repo.trim();
                    String cleanTag = tag == null ? "" : tag.trim();
                    String cleanAsset = assetName == null ? "" : assetName.trim();
                    if (!cleanRepo.matches("^[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+$")) {
                        throw new IllegalArgumentException("Invalid GitHub repository format");
                    }
                    if (!cleanTag.matches("^[a-zA-Z0-9._-]+$")) {
                        throw new IllegalArgumentException("Invalid release tag format");
                    }
                    if (!cleanAsset.matches("^[a-zA-Z0-9._-]+\\\\.zip$")) {
                        throw new IllegalArgumentException("Invalid ZIP asset filename");
                    }

                    File zipFile = resolveConfinedAppDataFile(zipRelPath);
                    if (!zipFile.exists() || zipFile.length() < 100) {
                        throw new IllegalStateException("Local ZIP file not found on device");
                    }

                    final String authHeader = "Bearer " + githubPat.trim();
                    dispatchBridgeProgress(requestId, 5, "Checking GitHub release " + cleanTag + "...");

                    // 1. Check if release tag exists
                    URL tagUrl = new URL("https://api.github.com/repos/" + cleanRepo + "/releases/tags/" + cleanTag);
                    if (!"api.github.com".equals(tagUrl.getHost())) {
                        throw new SecurityException("Blocked non-GitHub API host");
                    }
                    HttpURLConnection tagConn = (HttpURLConnection) tagUrl.openConnection();
                    tagConn.setRequestMethod("GET");
                    tagConn.setConnectTimeout(15000);
                    tagConn.setReadTimeout(20000);
                    tagConn.setRequestProperty("Authorization", authHeader);
                    tagConn.setRequestProperty("Accept", "application/vnd.github+json");
                    tagConn.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
                    tagConn.setRequestProperty("User-Agent", "Pench-Atlas-Android");

                    int tagStatus = tagConn.getResponseCode();
                    String tagBody = readHttpResponseString(tagConn);
                    tagConn.disconnect();

                    JSONObject releaseJson;
                    if (tagStatus == 200) {
                        releaseJson = new JSONObject(tagBody);
                    } else if (tagStatus == 404) {
                        dispatchBridgeProgress(requestId, 10, "Creating release " + cleanTag + "...");
                        URL createUrl = new URL("https://api.github.com/repos/" + cleanRepo + "/releases");
                        HttpURLConnection createConn = (HttpURLConnection) createUrl.openConnection();
                        createConn.setRequestMethod("POST");
                        createConn.setDoOutput(true);
                        createConn.setConnectTimeout(15000);
                        createConn.setReadTimeout(20000);
                        createConn.setRequestProperty("Authorization", authHeader);
                        createConn.setRequestProperty("Accept", "application/vnd.github+json");
                        createConn.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
                        createConn.setRequestProperty("Content-Type", "application/json");
                        createConn.setRequestProperty("User-Agent", "Pench-Atlas-Android");

                        JSONObject createPayload = new JSONObject();
                        createPayload.put("tag_name", cleanTag);
                        createPayload.put("name", releaseTitle != null && !releaseTitle.isEmpty() ? releaseTitle : cleanTag);
                        createPayload.put("body", releaseNotes != null ? releaseNotes : "Published from Pench Atlas Admin.");
                        createPayload.put("draft", false);
                        createPayload.put("prerelease", false);

                        byte[] bodyBytes = createPayload.toString().getBytes(StandardCharsets.UTF_8);
                        try (OutputStream os = createConn.getOutputStream()) {
                            os.write(bodyBytes);
                        }
                        int createStatus = createConn.getResponseCode();
                        String createResp = readHttpResponseString(createConn);
                        createConn.disconnect();
                        if (createStatus < 200 || createStatus >= 300) {
                            throw new IllegalStateException("GitHub release create failed (HTTP " + createStatus + ")");
                        }
                        releaseJson = new JSONObject(createResp);
                    } else if (tagStatus == 401 || tagStatus == 403) {
                        throw new IllegalStateException("GitHub token unauthorized (HTTP " + tagStatus + "). Ensure Contents: Read & Write permission.");
                    } else {
                        throw new IllegalStateException("GitHub release lookup failed (HTTP " + tagStatus + ")");
                    }

                    long releaseId = releaseJson.optLong("id", 0L);
                    if (releaseId <= 0L) {
                        throw new IllegalStateException("Invalid GitHub release ID returned");
                    }

                    // 2. Delete existing asset with identical name before replacing
                    JSONArray assets = releaseJson.optJSONArray("assets");
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject a = assets.optJSONObject(i);
                            if (a != null && cleanAsset.equals(a.optString("name", ""))) {
                                long assetId = a.optLong("id", 0L);
                                if (assetId > 0L) {
                                    dispatchBridgeProgress(requestId, 15, "Replacing existing " + cleanAsset + "...");
                                    URL delUrl = new URL("https://api.github.com/repos/" + cleanRepo + "/releases/assets/" + assetId);
                                    HttpURLConnection delConn = (HttpURLConnection) delUrl.openConnection();
                                    delConn.setRequestMethod("DELETE");
                                    delConn.setConnectTimeout(15000);
                                    delConn.setReadTimeout(20000);
                                    delConn.setRequestProperty("Authorization", authHeader);
                                    delConn.setRequestProperty("Accept", "application/vnd.github+json");
                                    delConn.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
                                    delConn.setRequestProperty("User-Agent", "Pench-Atlas-Android");
                                    delConn.getResponseCode();
                                    delConn.disconnect();
                                }
                            }
                        }
                    }

                    // 3. Stream local ZIP directly to uploads.github.com (0 RAM spike)
                    String encodedName = URLEncoder.encode(cleanAsset, "UTF-8");
                    URL uploadUrl = new URL(
                        "https://uploads.github.com/repos/" + cleanRepo + "/releases/" + releaseId + "/assets?name=" + encodedName
                    );
                    if (!"uploads.github.com".equals(uploadUrl.getHost())) {
                        throw new SecurityException("Blocked non-GitHub upload host");
                    }

                    long totalBytes = zipFile.length();
                    HttpURLConnection upConn = (HttpURLConnection) uploadUrl.openConnection();
                    upConn.setRequestMethod("POST");
                    upConn.setDoOutput(true);
                    upConn.setFixedLengthStreamingMode(totalBytes);
                    upConn.setConnectTimeout(20000);
                    upConn.setReadTimeout(180000);
                    upConn.setRequestProperty("Authorization", authHeader);
                    upConn.setRequestProperty("Accept", "application/vnd.github+json");
                    upConn.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
                    upConn.setRequestProperty("Content-Type", "application/zip");
                    upConn.setRequestProperty("User-Agent", "Pench-Atlas-Android");

                    long sentBytes = 0L;
                    int lastReportedPct = 18;
                    dispatchBridgeProgress(requestId, 18, "Uploading " + cleanAsset + " to GitHub...");
                    try (InputStream fis = new BufferedInputStream(new FileInputStream(zipFile));
                         OutputStream os = upConn.getOutputStream()) {
                        byte[] buf = new byte[32768];
                        int n;
                        while ((n = fis.read(buf)) > 0) {
                            os.write(buf, 0, n);
                            sentBytes += n;
                            int pct = 18 + (int) Math.min(78L, (sentBytes * 78L) / Math.max(1L, totalBytes));
                            if (pct >= lastReportedPct + 4) {
                                lastReportedPct = pct;
                                dispatchBridgeProgress(requestId, pct, "Uploading " + cleanAsset + " (" + pct + "%)...");
                            }
                        }
                        os.flush();
                    }

                    int upStatus = upConn.getResponseCode();
                    String upBody = readHttpResponseString(upConn);
                    upConn.disconnect();

                    if (upStatus < 200 || upStatus >= 300) {
                        throw new IllegalStateException("GitHub asset upload failed (HTTP " + upStatus + ")");
                    }

                    String downloadUrl = "https://github.com/" + cleanRepo + "/releases/download/" + cleanTag + "/" + cleanAsset;
                    try {
                        JSONObject upJson = new JSONObject(upBody);
                        String browserUrl = upJson.optString("browser_download_url", "");
                        if (!browserUrl.isEmpty()) downloadUrl = browserUrl;
                    } catch (Throwable ignored) {}

                    dispatchBridgeProgress(requestId, 100, "Published live to GitHub!");
                    res.put("ok", true);
                    res.put("downloadUrl", downloadUrl);
                    res.put("sizeBytes", totalBytes);
                    res.put("tag", cleanTag);
                    res.put("assetName", cleanAsset);
                } catch (Throwable err) {
                    try {
                        res.put("ok", false);
                        res.put("error", err.getMessage() != null ? err.getMessage() : "GitHub upload failed");
                    } catch (Throwable ignored) {}
                } finally {
                    dispatchBridgeResult(requestId, res);
                }
            });
        }

        /**
         * Streaming HTTPS Download + Native ZipInputStream extraction directly to
         * GrassFieldNotebook/<targetSubDir> with strict Zip-Slip canonical path validation.
         * Avoids loading 50–500 MB ZIPs into WebView JS RAM on budget Android phones!
         */
        @JavascriptInterface
        public void downloadAndExtractZipNative(
            final String requestId,
            final String zipUrl,
            final String targetSubDir,
            final String kind
        ) {
            nativeBridgeExecutor.execute(() -> {
                JSONObject res = new JSONObject();
                File tempZip = null;
                try {
                    if (zipUrl == null || !zipUrl.startsWith("https://")) {
                        throw new IllegalArgumentException("Only HTTPS pack URLs are permitted");
                    }
                    if (!"ai_audio".equals(targetSubDir) && !"species_images".equals(targetSubDir)) {
                        throw new SecurityException("Invalid target folder");
                    }

                    File destRoot = resolveConfinedAppDataFile(targetSubDir);
                    if (!destRoot.exists()) destRoot.mkdirs();
                    String destRootCanon = destRoot.getCanonicalPath();

                    tempZip = new File(getCacheDir(), "pack_dl_" + System.currentTimeMillis() + ".zip");
                    dispatchBridgeProgress(requestId, 4, "Connecting to pack server...");

                    // Follow up to 5 HTTPS redirects cleanly (GitHub Releases -> release-assets.githubusercontent.com)
                    String currentUrl = zipUrl;
                    HttpURLConnection conn = null;
                    int status = 0;
                    for (int hop = 0; hop < 6; hop++) {
                        URL u = new URL(currentUrl);
                        if (!"https".equalsIgnoreCase(u.getProtocol())) {
                            throw new SecurityException("Blocked non-HTTPS redirect");
                        }
                        conn = (HttpURLConnection) u.openConnection();
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(18000);
                        conn.setReadTimeout(90000);
                        conn.setRequestProperty("User-Agent", "Pench-Atlas-Android");
                        status = conn.getResponseCode();
                        if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            if (loc == null || loc.isEmpty()) break;
                            currentUrl = loc;
                            continue;
                        }
                        break;
                    }

                    if (conn == null || status < 200 || status >= 300) {
                        if (conn != null) conn.disconnect();
                        throw new IllegalStateException("HTTP " + status + " while downloading pack");
                    }

                    long contentLength = conn.getContentLengthLong();
                    long downloaded = 0L;
                    int lastDlPct = 4;
                    try (InputStream in = new BufferedInputStream(conn.getInputStream());
                         OutputStream out = new BufferedOutputStream(new FileOutputStream(tempZip))) {
                        byte[] buf = new byte[32768];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            downloaded += n;
                            if (contentLength > 0) {
                                int pct = 4 + (int) Math.min(46L, (downloaded * 46L) / contentLength);
                                if (pct >= lastDlPct + 4) {
                                    lastDlPct = pct;
                                    dispatchBridgeProgress(requestId, pct, "Downloading pack (" + pct + "%)...");
                                }
                            }
                        }
                    } finally {
                        conn.disconnect();
                    }

                    if (tempZip.length() < 22) {
                        throw new IllegalStateException("Downloaded file is not a valid ZIP archive");
                    }

                    // Validate PK ZIP magic header
                    try (FileInputStream checkFis = new FileInputStream(tempZip)) {
                        byte[] sig = new byte[4];
                        if (checkFis.read(sig) < 4 || sig[0] != 0x50 || sig[1] != 0x4B) {
                            throw new IllegalStateException("Server did not return a valid ZIP file");
                        }
                    }

                    dispatchBridgeProgress(requestId, 52, "Extracting files natively...");
                    JSONArray extractedFiles = new JSONArray();
                    String manifestText = "";
                    long totalExtractedBytes = 0L;
                    int fileCount = 0;

                    try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(tempZip)))) {
                        byte[] buf = new byte[32768];
                        ZipEntry entry;
                        while ((entry = zis.getNextEntry()) != null) {
                            if (entry.isDirectory()) {
                                zis.closeEntry();
                                continue;
                            }
                            String rawEntryName = entry.getName();
                            if (rawEntryName == null || rawEntryName.startsWith("__MACOSX/") || rawEntryName.contains("..")) {
                                zis.closeEntry();
                                continue;
                            }

                            String normName = rawEntryName.replace("\\\\", "/").replaceAll("^/+", "");
                            String lower = normName.toLowerCase(Locale.US);

                            if (lower.endsWith("voice-manifest.json") || lower.endsWith("photo-manifest.json")) {
                                ByteArrayOutputStream mbos = new ByteArrayOutputStream();
                                int n;
                                while ((n = zis.read(buf)) > 0 && mbos.size() < 4 * 1024 * 1024) {
                                    mbos.write(buf, 0, n);
                                }
                                manifestText = mbos.toString("UTF-8");
                                zis.closeEntry();
                                continue;
                            }

                            boolean keepAudio = "audio".equals(kind)
                                && (lower.endsWith(".m4a") || lower.endsWith(".mp3") || lower.endsWith(".wav") || lower.endsWith(".ogg"));
                            boolean keepPhoto = "photos".equals(kind)
                                && (lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png") || lower.endsWith(".webp"));
                            if (!keepAudio && !keepPhoto) {
                                zis.closeEntry();
                                continue;
                            }

                            // Determine confined output path inside destRoot
                            String relOutPath;
                            if (keepAudio) {
                                String leaf = normName.contains("/") ? normName.substring(normName.lastIndexOf('/') + 1) : normName;
                                relOutPath = leaf.replaceAll("[^a-zA-Z0-9._-]", "_");
                            } else {
                                // Preserve images/<species_id>/<index>.jpg -> <species_id>/<index>.jpg
                                String trimmed = normName.replaceFirst("^(?i)(?:images|photos)/", "");
                                String[] parts = trimmed.split("/");
                                StringBuilder safePath = new StringBuilder();
                                for (String p : parts) {
                                    if (p == null || p.isEmpty() || ".".equals(p) || "..".equals(p)) continue;
                                    if (safePath.length() > 0) safePath.append('/');
                                    safePath.append(p.replaceAll("[^a-zA-Z0-9._-]", "_"));
                                }
                                relOutPath = safePath.toString();
                            }

                            if (relOutPath.isEmpty()) {
                                zis.closeEntry();
                                continue;
                            }

                            File outFile = new File(destRoot, relOutPath);
                            String outCanon = outFile.getCanonicalPath();
                            if (!outCanon.startsWith(destRootCanon + File.separator)) {
                                zis.closeEntry();
                                continue;
                            }
                            File parent = outFile.getParentFile();
                            if (parent != null && !parent.exists()) parent.mkdirs();

                            long entryBytes = 0L;
                            try (OutputStream fos = new BufferedOutputStream(new FileOutputStream(outFile))) {
                                int n;
                                while ((n = zis.read(buf)) > 0) {
                                    fos.write(buf, 0, n);
                                    entryBytes += n;
                                }
                            }
                            zis.closeEntry();

                            if (entryBytes < 200) {
                                outFile.delete();
                                continue;
                            }

                            totalExtractedBytes += entryBytes;
                            fileCount++;
                            JSONObject item = new JSONObject();
                            item.put("entryName", normName);
                            item.put("relPath", targetSubDir + "/" + relOutPath);
                            item.put("sizeBytes", entryBytes);
                            extractedFiles.put(item);

                            if (fileCount % 25 == 0) {
                                int pct = Math.min(96, 52 + Math.min(44, fileCount / 10));
                                dispatchBridgeProgress(requestId, pct, "Extracted " + fileCount + " files...");
                            }
                        }
                    }

                    if (fileCount == 0) {
                        throw new IllegalStateException("No supported media files found inside ZIP archive");
                    }

                    res.put("ok", true);
                    res.put("fileCount", fileCount);
                    res.put("totalBytes", totalExtractedBytes);
                    res.put("manifestText", manifestText);
                    res.put("files", extractedFiles);
                } catch (Throwable err) {
                    try {
                        res.put("ok", false);
                        res.put("error", err.getMessage() != null ? err.getMessage() : "Native ZIP extract failed");
                    } catch (Throwable ignored) {}
                } finally {
                    if (tempZip != null && tempZip.exists()) {
                        try { tempZip.delete(); } catch (Throwable ignored) {}
                    }
                    dispatchBridgeResult(requestId, res);
                }
            });
        }
    }

    private int getSystemDimenDp(String dimenName, float density) {
        try {
            int resId = getResources().getIdentifier(dimenName, "dimen", "android");
            if (resId > 0) {
                int px = getResources().getDimensionPixelSize(resId);
                if (px > 0) {
                    return Math.round(px / Math.max(density, 1f));
                }
            }
        } catch (Throwable ignored) {}
        return 0;
    }

    /**
     * Reads Android WindowInsetsCompat passively from decorView.getRootWindowInsets()
     * WITHOUT replacing decorView's OnApplyWindowInsetsListener, preserving Capacitor 8's
     * SystemBars plugin and @capacitor-community/admob bottom inset handling cleanly.
     */
    private void refreshWindowInsetsSnapshot() {
        try {
            Window window = getWindow();
            if (window == null) return;
            View decorView = window.getDecorView();
            if (decorView == null) return;

            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) density = 1f;

            int topDp = 0;
            int bottomDp = 0;
            int leftDp = 0;
            int rightDp = 0;
            int imeBottomDp = 0;
            int navBottomDp = 0;
            int tappableBottomDp = 0;

            WindowInsetsCompat windowInsets = ViewCompat.getRootWindowInsets(decorView);
            if (windowInsets != null) {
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

                topDp = Math.round(sysAndCutout.top / density);
                bottomDp = Math.round(sysAndCutout.bottom / density);
                leftDp = Math.round(sysAndCutout.left / density);
                rightDp = Math.round(sysAndCutout.right / density);

                int imeRawDp = Math.round(imeInsets.bottom / density);
                imeBottomDp = Math.max(0, imeRawDp - bottomDp);

                navBottomDp = Math.round(navInsets.bottom / density);
                tappableBottomDp = Math.round(tappableInsets.bottom / density);
            }

            // Fallback to Android system status_bar_height dimen if rootWindowInsets top is 0
            if (topDp <= 0) {
                topDp = Math.max(28, getSystemDimenDp("status_bar_height", density));
            }
            if (bottomDp <= 0 && windowInsets == null) {
                bottomDp = getSystemDimenDp("navigation_bar_height", density);
                navBottomDp = bottomDp;
            }

            String navMode = (tappableBottomDp >= 28 || navBottomDp >= 34)
                ? "three-button"
                : "gesture";

            String js = String.format(
                Locale.US,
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
        } catch (Throwable ignored) {}
    }

    private void attachWindowInsetsBridge() {
        try {
            Window window = getWindow();
            if (window == null) return;
            View decorView = window.getDecorView();
            if (decorView == null) return;

            decorView.addOnLayoutChangeListener((v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                if (left != oldLeft || top != oldTop || right != oldRight || bottom != oldBottom) {
                    v.post(this::refreshWindowInsetsSnapshot);
                }
            });

            decorView.post(this::refreshWindowInsetsSnapshot);
            decorView.postDelayed(this::refreshWindowInsetsSnapshot, 180L);
            decorView.postDelayed(this::refreshWindowInsetsSnapshot, 550L);
            decorView.postDelayed(this::refreshWindowInsetsSnapshot, 1200L);
            decorView.postDelayed(this::refreshWindowInsetsSnapshot, 2400L);
        } catch (Throwable ignored) {}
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
  content = content.replace(/applicationId\s*=?\s*["'][^"']*["']/, `applicationId "${APP_ID}"`);

  // Sync versionCode & versionName (supports both Groovy `versionCode 1` and `versionCode = 1` syntax)
  if (/versionCode\s*=?\s*\d+/.test(content)) {
    content = content.replace(/versionCode\s*=?\s*\d+/, `versionCode ${versionCode}`);
  } else {
    content = content.replace(/defaultConfig\s*\{/, `defaultConfig {\n        versionCode ${versionCode}`);
  }
  if (/versionName\s*=?\s*["'][^"']*["']/.test(content)) {
    content = content.replace(/versionName\s*=?\s*["'][^"']*["']/, `versionName "${versionName}"`);
  } else {
    content = content.replace(/defaultConfig\s*\{/, `defaultConfig {\n        versionName "${versionName}"`);
  }

  // Verify versionCode was applied (prevents accidental versionCode 1 uploads that Play Console blocks)
  if (!new RegExp(`versionCode\\s+${versionCode}\\b`).test(content)) {
    throw new Error(`Failed to apply versionCode ${versionCode} in ${buildGradlePath}`);
  }

  // Do NOT restrict ndk.abiFilters in Play Store AABs — Google Play splits ABIs per device automatically.
  // Restricting abiFilters can exclude existing x86/x86_64/tablet users from upgrading and trigger
  // Play Console's "doesn't allow any existing users to upgrade" rollout block.
  content = content.replace(/\n?\s*ndk\s*\{\s*abiFilters[^\}]*\}\s*/g, '\n');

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
    `✅ Hardened app/build.gradle (id=${APP_ID}, versionCode=${versionCode}, versionName=${versionName}, universal ABIs, 16KB aligned, R8 enabled)`
  );

  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `### Android Build Metadata\n- **Package ID:** \`${APP_ID}\`\n- **versionCode:** \`${versionCode}\`\n- **versionName:** \`${versionName}\`\n- **minSdk / targetSdk:** \`${MIN_SDK}\` / \`${TARGET_SDK}\`\n\n`,
        'utf8'
      );
    } catch {}
  }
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
