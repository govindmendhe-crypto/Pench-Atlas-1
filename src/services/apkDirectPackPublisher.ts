/**
 * Native Android Zero-Token Audio Pack Generator & Direct GitHub Release Publisher
 *
 * Bridges JavaScript <-> MainActivity.java (`window.PenchAndroidTts`) so Admins on an
 * Android phone with high-quality Google on-device voices can:
 *  1. Record compact 24 kbps AAC (.m4a) narrations for all 402+ species with ZERO AI tokens.
 *  2. Pack a standard `grass-ai-audio-<lang>-pack.zip` + `voice-manifest.json` natively on disk.
 *  3. Save the ZIP straight to Android Downloads (`Downloads/PenchAtlas/...`), OR
 *  4. Option 2 (Direct from APK): Upload the ZIP directly to GitHub Releases
 *     (`umapaulzagde-sys/Pench-Atlas`) using an optional Admin-only PAT held strictly in memory.
 */

import { CapacitorHttp } from '@capacitor/core';
import { GrassSpecies, Language } from '../types';
import { buildDetailedSpeciesVoiceScript } from '../utils/speciesVoiceScript';
import { formatTextForNarration } from '../utils/narrationFormatter';

export const DEFAULT_GITHUB_REPO = 'umapaulzagde-sys/Pench-Atlas';

function getLanguageAudioPackMeta(lang: Language): { fileName: string; releaseTag: string } {
  if (lang === 'hi') {
    return { fileName: 'grass-ai-audio-hi-pack.zip', releaseTag: 'audio-hi-v1' };
  }
  if (lang === 'en') {
    return { fileName: 'grass-ai-audio-en-pack.zip', releaseTag: 'audio-en-v1' };
  }
  return { fileName: 'grass-ai-audio-mr-pack.zip', releaseTag: 'audio-mr-v1' };
}

interface PendingBridgeCall {
  resolve: (data: any) => void;
  reject: (err: Error) => void;
  onProgress?: (percent: number, detail: string) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingCalls = new Map<string, PendingBridgeCall>();
let bridgeHooksInstalled = false;
let callSeq = 0;

function ensureNativeBridgeHooks(): void {
  if (bridgeHooksInstalled || typeof window === 'undefined') return;
  bridgeHooksInstalled = true;

  window.__onPenchNativeBridgeResult = (requestId: string, jsonPayload: string) => {
    const entry = pendingCalls.get(requestId);
    if (!entry) return;
    pendingCalls.delete(requestId);
    clearTimeout(entry.timer);
    try {
      const parsed = typeof jsonPayload === 'string' ? JSON.parse(jsonPayload) : jsonPayload;
      if (parsed && parsed.ok) {
        entry.resolve(parsed);
      } else {
        entry.reject(new Error(parsed?.error || 'Native Android operation failed.'));
      }
    } catch {
      entry.reject(new Error('Invalid response from Android bridge.'));
    }
  };

  window.__onPenchNativeBridgeProgress = (requestId: string, percent: number, detail: string) => {
    const entry = pendingCalls.get(requestId);
    if (!entry?.onProgress) return;
    try {
      entry.onProgress(percent, detail);
    } catch {}
  };
}

export function invokeNativeBridge<T = any>(
  invokeFn: (requestId: string) => void,
  options?: {
    timeoutMs?: number;
    onProgress?: (percent: number, detail: string) => void;
  }
): Promise<T> {
  ensureNativeBridgeHooks();
  const requestId = `pench_req_${Date.now()}_${++callSeq}`;
  const timeoutMs = options?.timeoutMs ?? 60_000;

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCalls.delete(requestId);
      reject(new Error('Android native operation timed out.'));
    }, timeoutMs);

    pendingCalls.set(requestId, {
      resolve,
      reject,
      onProgress: options?.onProgress,
      timer
    });

    try {
      invokeFn(requestId);
    } catch (err: any) {
      pendingCalls.delete(requestId);
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err || 'Bridge call failed')));
    }
  });
}

export function hasNativeApkAudioPackBridge(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.PenchAndroidTts;
  return Boolean(
    bridge &&
      typeof bridge.synthesizeToLocalAudio === 'function' &&
      typeof bridge.packExportedAudioZip === 'function' &&
      typeof bridge.uploadLocalZipToGitHubRelease === 'function'
  );
}

export function hasNativeStreamingZipExtractor(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.PenchAndroidTts?.downloadAndExtractZipNative === 'function';
}

export interface NativeZipExtractFileEntry {
  entryName: string;
  relPath: string;
  sizeBytes: number;
}

export interface NativeZipExtractResult {
  ok: true;
  fileCount: number;
  totalBytes: number;
  manifestText: string;
  files: NativeZipExtractFileEntry[];
}

/**
 * Streams a remote HTTPS ZIP pack directly to Android disk and extracts it via native Java
 * `ZipInputStream` (zero JS RAM overhead on budget Android phones).
 */
export async function downloadAndExtractZipOnAndroid(
  zipUrl: string,
  targetSubDir: 'ai_audio' | 'species_images',
  kind: 'audio' | 'photos',
  onProgress?: (percent: number, detail: string) => void
): Promise<NativeZipExtractResult> {
  const bridge = window.PenchAndroidTts;
  if (!bridge?.downloadAndExtractZipNative) {
    throw new Error('Native Android ZIP extractor is unavailable in this build.');
  }
  return invokeNativeBridge<NativeZipExtractResult>(
    (reqId) => bridge.downloadAndExtractZipNative!(reqId, zipUrl, targetSubDir, kind),
    { timeoutMs: 10 * 60 * 1000, onProgress }
  );
}

export interface ApkGeneratedAudioZipInfo {
  lang: Language;
  zipRelPath: string;
  assetName: string;
  releaseTag: string;
  fileCount: number;
  sizeBytes: number;
  generatedAt: number;
}

export interface ApkAudioPackProgress {
  phase: 'synthesizing' | 'packing' | 'done' | 'cancelled' | 'error';
  processed: number;
  total: number;
  percent: number;
  currentLabel: string;
  generatedCount: number;
  failedCount: number;
}

const APK_EXPORT_RECORDED_KEY = 'pench_apk_phone_audio_recorded_v1';

function readRecordedMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(APK_EXPORT_RECORDED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeRecordedMap(map: Record<string, string[]>): void {
  try {
    localStorage.setItem(APK_EXPORT_RECORDED_KEY, JSON.stringify(map));
  } catch {}
}

export function getApkRecordedSpeciesCount(lang: Language): number {
  const map = readRecordedMap();
  return Array.isArray(map[lang]) ? map[lang].length : 0;
}

export function clearApkRecordedHistory(lang?: Language): void {
  if (!lang) {
    writeRecordedMap({});
    return;
  }
  const map = readRecordedMap();
  delete map[lang];
  writeRecordedMap(map);
}

/**
 * Generates a full offline Voice Pack ZIP directly on the Admin's Android phone using
 * Google on-device neural voices (0 AI tokens, smooth 1.0x speed, Devanagari scientific phonetics,
 * compressed 24 kbps mono AAC .m4a).
 */
export async function generatePhoneAudioPackOnApk(params: {
  speciesList: GrassSpecies[];
  lang: Language;
  scope: 'missing_or_new' | 'all';
  isCancelled: () => boolean;
  isPaused: () => boolean;
  onProgress: (p: ApkAudioPackProgress) => void;
}): Promise<ApkGeneratedAudioZipInfo | null> {
  const { speciesList, lang, scope, isCancelled, isPaused, onProgress } = params;
  const bridge = window.PenchAndroidTts;
  if (!bridge?.synthesizeToLocalAudio || !bridge?.packExportedAudioZip) {
    throw new Error(
      'Native phone audio recorder requires the latest APK build. Rebuild the APK via GitHub Actions first.'
    );
  }

  const localeTag = lang === 'hi' ? 'hi-IN' : lang === 'en' ? 'en-IN' : 'mr-IN';
  const exportDirRel = `ai_audio_export/${lang}`;
  const langCfg = getLanguageAudioPackMeta(lang);
  const outputZipRel = `ai_audio_export/${langCfg.fileName}`;

  const recordedMap = readRecordedMap();
  const alreadySet = new Set<string>(
    scope === 'all' ? [] : Array.isArray(recordedMap[lang]) ? recordedMap[lang] : []
  );

  const targets =
    scope === 'all'
      ? speciesList
      : speciesList.filter((sp) => !alreadySet.has(sp.id.toLowerCase()));

  const total = targets.length;
  let generatedCount = 0;
  let failedCount = 0;
  const manifestFiles: Array<{
    fileName: string;
    speciesId: string;
    scientificName: string;
    lang: Language;
    voice: string;
    sizeBytes: number;
  }> = [];

  // Re-include already recorded species metadata in manifest if resuming
  if (scope === 'missing_or_new' && alreadySet.size > 0) {
    for (const sp of speciesList) {
      if (alreadySet.has(sp.id.toLowerCase())) {
        const safeId = sp.id.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
        const clipStem = lang === 'mr' ? safeId : `${safeId}_${lang}`;
        manifestFiles.push({
          fileName: `audio/${clipStem}.m4a`,
          speciesId: sp.id,
          scientificName: sp.scientificName,
          lang,
          voice: 'GoogleOnDeviceNeural',
          sizeBytes: 0
        });
      }
    }
  }

  for (let i = 0; i < targets.length; i++) {
    while (isPaused() && !isCancelled()) {
      await new Promise((r) => setTimeout(r, 350));
    }
    if (isCancelled()) {
      onProgress({
        phase: 'cancelled',
        processed: i,
        total,
        percent: total > 0 ? Math.round((i / total) * 90) : 0,
        currentLabel: 'Paused / cancelled — recorded clips are preserved.',
        generatedCount,
        failedCount
      });
      return null;
    }

    const sp = targets[i];
    const safeId = sp.id.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const clipStem = lang === 'mr' ? safeId : `${safeId}_${lang}`;
    const displayName = lang === 'en' ? sp.englishName : sp.marathiName;

    onProgress({
      phase: 'synthesizing',
      processed: i,
      total,
      percent: total > 0 ? Math.min(90, Math.round((i / total) * 90)) : 5,
      currentLabel: `${displayName} (${i + 1}/${total})`,
      generatedCount,
      failedCount
    });

    try {
      const voiceScript = buildDetailedSpeciesVoiceScript(sp, lang);
      const rawScript = voiceScript.fullScript || `${displayName}. ${sp.scientificName}.`;
      const spokenText = formatTextForNarration(rawScript, lang, {
        applyOfflinePhonetics: true,
        insertBinomialPause: true,
        speciesTitle: displayName
      });

      const synthRes = await invokeNativeBridge<{
        ok: true;
        relPath: string;
        fileName: string;
        ext: string;
        sizeBytes: number;
      }>(
        (reqId) =>
          bridge.synthesizeToLocalAudio!(
            reqId,
            spokenText,
            localeTag,
            1.0,
            `${exportDirRel}/${clipStem}`
          ),
        { timeoutMs: 55_000 }
      );

      generatedCount += 1;
      alreadySet.add(sp.id.toLowerCase());
      recordedMap[lang] = Array.from(alreadySet);
      if (generatedCount % 5 === 0 || i === targets.length - 1) {
        writeRecordedMap(recordedMap);
      }

      manifestFiles.push({
        fileName: `audio/${synthRes.fileName}`,
        speciesId: sp.id,
        scientificName: sp.scientificName,
        lang,
        voice: 'GoogleOnDeviceNeural',
        sizeBytes: synthRes.sizeBytes
      });
    } catch {
      failedCount += 1;
    }
  }

  writeRecordedMap(recordedMap);

  onProgress({
    phase: 'packing',
    processed: total,
    total,
    percent: 94,
    currentLabel: `Packing ${langCfg.fileName}...`,
    generatedCount,
    failedCount
  });

  const manifestJson = JSON.stringify(
    {
      packVersion: 3,
      lang,
      voice: 'GoogleOnDeviceNeural',
      generatedOn: 'android-phone-zero-token',
      generatedAt: new Date().toISOString(),
      totalClips: manifestFiles.length,
      files: manifestFiles
    },
    null,
    2
  );

  const packRes = await invokeNativeBridge<{
    ok: true;
    zipRelPath: string;
    fileCount: number;
    sizeBytes: number;
  }>(
    (reqId) => bridge.packExportedAudioZip!(reqId, exportDirRel, manifestJson, outputZipRel),
    { timeoutMs: 3 * 60 * 1000 }
  );

  onProgress({
    phase: 'done',
    processed: total,
    total,
    percent: 100,
    currentLabel: `Ready: ${langCfg.fileName} (${packRes.fileCount} clips)`,
    generatedCount,
    failedCount
  });

  return {
    lang,
    zipRelPath: packRes.zipRelPath,
    assetName: langCfg.fileName,
    releaseTag: langCfg.releaseTag,
    fileCount: packRes.fileCount,
    sizeBytes: packRes.sizeBytes,
    generatedAt: Date.now()
  };
}

/**
 * Copies a generated local APK ZIP to Android `Downloads/PenchAtlas/` with zero storage permissions.
 */
export async function saveApkZipToDownloads(
  zipRelPath: string,
  displayName: string
): Promise<{ savedPath: string; sizeBytes: number }> {
  const bridge = window.PenchAndroidTts;
  if (!bridge?.saveExportedZipToDownloads) {
    throw new Error('Downloads export requires the latest APK build.');
  }
  return invokeNativeBridge<{ ok: true; savedPath: string; sizeBytes: number }>(
    (reqId) => bridge.saveExportedZipToDownloads!(reqId, zipRelPath, displayName),
    { timeoutMs: 90_000 }
  );
}

/**
 * Option 2 (Direct from APK): Streams a local APK ZIP file directly to GitHub Releases
 * using an Admin-entered PAT (held strictly in memory, never stored, never logged).
 */
export async function publishLocalApkZipToGitHubDirect(params: {
  zipRelPath: string;
  repo?: string;
  tag: string;
  assetName: string;
  releaseTitle: string;
  releaseNotes?: string;
  githubPat: string;
  onProgress?: (percent: number, detail: string) => void;
}): Promise<{ downloadUrl: string; sizeBytes: number; tag: string; assetName: string }> {
  const {
    zipRelPath,
    repo = DEFAULT_GITHUB_REPO,
    tag,
    assetName,
    releaseTitle,
    releaseNotes = 'Published directly from Pench Atlas Admin.',
    githubPat,
    onProgress
  } = params;

  const cleanPat = githubPat.trim();
  if (cleanPat.length < 10) {
    throw new Error('Please enter a valid GitHub Personal Access Token (Contents: Read & Write).');
  }
  if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo.trim())) {
    throw new Error('Invalid GitHub repository format.');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(tag.trim())) {
    throw new Error('Invalid release tag format.');
  }
  if (!/^[a-zA-Z0-9._-]+\.zip$/i.test(assetName.trim())) {
    throw new Error('Invalid ZIP filename.');
  }

  const bridge = window.PenchAndroidTts;
  if (!bridge?.uploadLocalZipToGitHubRelease) {
    throw new Error('Direct APK GitHub upload requires the latest APK build.');
  }

  return invokeNativeBridge<{
    ok: true;
    downloadUrl: string;
    sizeBytes: number;
    tag: string;
    assetName: string;
  }>(
    (reqId) =>
      bridge.uploadLocalZipToGitHubRelease!(
        reqId,
        zipRelPath,
        repo.trim(),
        tag.trim(),
        assetName.trim(),
        releaseTitle,
        releaseNotes,
        cleanPat
      ),
    { timeoutMs: 10 * 60 * 1000, onProgress }
  );
}

/**
 * Also supports direct GitHub Release publishing of an in-app Blob ZIP via CapacitorHttp
 * (useful for smaller update ZIPs or saved vault ZIPs when running standalone with Admin PAT).
 */
export async function publishZipBlobToGitHubDirect(params: {
  blob: Blob;
  repo?: string;
  tag: string;
  assetName: string;
  releaseTitle: string;
  githubPat: string;
  onProgress?: (msg: string) => void;
}): Promise<{ downloadUrl: string }> {
  const {
    blob,
    repo = DEFAULT_GITHUB_REPO,
    tag,
    assetName,
    releaseTitle,
    githubPat,
    onProgress
  } = params;

  const cleanPat = githubPat.trim();
  if (cleanPat.length < 10) {
    throw new Error('Enter a valid GitHub PAT first.');
  }
  if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo.trim())) {
    throw new Error('Invalid GitHub repository format.');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(tag.trim())) {
    throw new Error('Invalid release tag.');
  }
  if (!/^[a-zA-Z0-9._-]+\.zip$/i.test(assetName.trim())) {
    throw new Error('Invalid ZIP filename.');
  }

  const headers = {
    Authorization: `Bearer ${cleanPat}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  onProgress?.(`Checking release ${tag} on GitHub...`);
  const tagResp = await CapacitorHttp.get({
    url: `https://api.github.com/repos/${repo.trim()}/releases/tags/${encodeURIComponent(tag.trim())}`,
    headers
  });

  let releaseData: any = tagResp.data;
  if (tagResp.status === 404) {
    onProgress?.(`Creating release ${tag}...`);
    const createResp = await CapacitorHttp.post({
      url: `https://api.github.com/repos/${repo.trim()}/releases`,
      headers: { ...headers, 'Content-Type': 'application/json' },
      data: {
        tag_name: tag.trim(),
        name: releaseTitle || tag.trim(),
        body: 'Published via Pench Atlas Admin.',
        draft: false,
        prerelease: false
      }
    });
    if (createResp.status < 200 || createResp.status >= 300) {
      throw new Error(`Failed to create GitHub release (HTTP ${createResp.status}).`);
    }
    releaseData = createResp.data;
  } else if (tagResp.status === 401 || tagResp.status === 403) {
    throw new Error(`GitHub PAT rejected (HTTP ${tagResp.status}). Grant Contents: Read & Write.`);
  } else if (tagResp.status < 200 || tagResp.status >= 300) {
    throw new Error(`GitHub release lookup failed (HTTP ${tagResp.status}).`);
  }

  const releaseId = releaseData?.id;
  if (!releaseId) throw new Error('Invalid GitHub release ID.');

  const existingAssets: any[] = Array.isArray(releaseData?.assets) ? releaseData.assets : [];
  for (const a of existingAssets) {
    if (a?.name === assetName && a?.id) {
      onProgress?.(`Replacing existing ${assetName}...`);
      await CapacitorHttp.delete({
        url: `https://api.github.com/repos/${repo.trim()}/releases/assets/${a.id}`,
        headers
      }).catch(() => {});
    }
  }

  onProgress?.(`Uploading ${assetName} to GitHub Releases...`);
  const uploadUrl = `https://uploads.github.com/repos/${repo.trim()}/releases/${releaseId}/assets?name=${encodeURIComponent(
    assetName.trim()
  )}`;
  const upResp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/zip'
    },
    body: blob
  });
  if (!upResp.ok) {
    throw new Error(`GitHub upload failed (HTTP ${upResp.status}).`);
  }
  const upJson = await upResp.json().catch(() => ({}));
  return {
    downloadUrl:
      upJson?.browser_download_url ||
      `https://github.com/${repo.trim()}/releases/download/${tag.trim()}/${assetName.trim()}`
  };
}
