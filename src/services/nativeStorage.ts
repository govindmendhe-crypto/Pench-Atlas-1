/**
 * Native Android & Cross-Platform Offline Pack Storage Service
 *
 * Uses @capacitor/filesystem with Directory.Data (app-owned persistent storage that works
 * reliably across Android 13, 14, and 15 without scoped-storage permission failures) to store:
 *  - GrassFieldNotebook/ai_audio/        (extracted .wav/.pcm AI voice clips)
 *  - GrassFieldNotebook/species_images/  (extracted HD species photographs)
 *  - GrassFieldNotebook/field_notes/     (field study notes & backups)
 *
 * Automatic Targeted Species Mapping:
 *  - Reads `photo-manifest.json` / `voice-manifest.json` inside downloaded ZIPs (when present)
 *    plus normalizes filename stems (exact, underscore, hyphen) so every extracted photo and
 *    audio clip automatically routes straight to its exact target species with zero restart.
 *
 * CRITICAL MEMORY SAFETY:
 *  Both downloadAndExtractAudioZip and downloadAndExtractPhotoZip unpack and write files
 *  SEQUENTIALLY one-by-one (never Promise.all) so mid-range Android devices never crash
 *  from out-of-memory spikes while extracting hundreds of media files.
 */

import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import JSZip from 'jszip';
import { GrassSpecies, Language } from '../types';
import { coreGrassSpecies } from '../data/grasses';
import {
  curatedSpeciesPhotos,
  getCuratedPhotoForSpecies,
  getCuratedPhotoGalleryForSpecies
} from '../data/speciesPhotoIndex';
import { isStandaloneApkMode } from '../config/offlineMediaConfig';
import { deleteOfflineVoiceClips, saveOfflineVoiceClip } from './offlineVoiceVault';
import { deleteSavedExportedZip, getSavedExportedZip } from './exportedZipVault';
import { dbService } from './db';
import {
  base64ToUint8Array,
  pcm16ToWavBytes,
  uint8ArrayToBase64
} from '../utils/wavAudioHelper';
import { buildDetailedSpeciesVoiceScript } from '../utils/speciesVoiceScript';
import { fetchMultiSourceCandidatesForSpecies } from './multiPhotoFetcher';
import {
  downloadAndExtractZipOnAndroid,
  hasNativeStreamingZipExtractor,
  type NativeZipExtractResult
} from './apkDirectPackPublisher';

export const NATIVE_ROOT_DIR = 'GrassFieldNotebook';
export const NATIVE_AUDIO_DIR = `${NATIVE_ROOT_DIR}/ai_audio`;
export const NATIVE_IMAGES_DIR = `${NATIVE_ROOT_DIR}/species_images`;
export const NATIVE_NOTES_DIR = `${NATIVE_ROOT_DIR}/field_notes`;
export const NATIVE_MEDIA_UPDATED_EVENT = 'native-media-pack-updated';

const AUDIO_PACK_META_KEY = 'pench_native_audio_pack_meta_v1';
const PHOTO_PACK_META_KEY = 'pench_native_photo_pack_meta_v1';
const PHOTO_INDEX_MAP_KEY = 'pench_native_photo_index_map_v1';
const PHOTO_GALLERY_MAP_KEY = 'pench_native_photo_gallery_map_v2';
const AUDIO_INDEX_MAP_KEY = 'pench_native_audio_index_map_v1';
const AUDIO_INSTALLED_KEYS_KEY = 'pench_native_audio_installed_keys_v1';
const PHOTO_INSTALLED_IDS_KEY = 'pench_native_photo_installed_ids_v1';

export interface OfflineBundledPhoto {
  index: number;
  src: string;
  sourceUrl?: string;
  source?: string;
  photographer?: string;
  license?: string;
  angleTag?: string;
}

export interface InstalledPackMeta {
  installedCount: number;
  speciesCount?: number;
  totalBytes: number;
  updatedAt: number;
  sourceUrl: string;
}

export interface PackDownloadProgress {
  phase: 'downloading' | 'extracting' | 'complete' | 'error';
  percent: number;
  processedFiles: number;
  totalFiles: number;
  currentFile?: string;
  messageMr: string;
  messageHi: string;
  messageEn: string;
}

export interface InstalledMediaStatus {
  audioPack: InstalledPackMeta;
  photoPack: InstalledPackMeta;
  isNativeFilesystem: boolean;
}

const DEFAULT_META: InstalledPackMeta = {
  installedCount: 0,
  totalBytes: 0,
  updatedAt: 0,
  sourceUrl: ''
};

// Fast synchronous in-memory lookup maps hydrated on startup
const photoSrcBySpeciesId = new Map<string, string>();
const photoGalleryBySpeciesId = new Map<string, OfflineBundledPhoto[]>();
const audioPathByKey = new Map<string, string>();
let foldersInitialized = false;

function upsertSpeciesGalleryEntry(
  galleryMap: Record<string, OfflineBundledPhoto[]>,
  canonicalKey: string,
  variants: string[],
  entry: OfflineBundledPhoto
): void {
  const cleanKey = canonicalKey.trim().toLowerCase();
  if (!cleanKey || !entry.src) return;
  const existing = Array.isArray(galleryMap[cleanKey]) ? [...galleryMap[cleanKey]] : [];
  const slotIdx = existing.findIndex((item) => item.index === entry.index);
  if (slotIdx >= 0) {
    existing[slotIdx] = entry;
  } else {
    existing.push(entry);
  }
  existing.sort((a, b) => a.index - b.index);
  galleryMap[cleanKey] = existing;
  for (const v of variants) {
    photoGalleryBySpeciesId.set(v, existing);
  }
}

function isNativeFs(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function dispatchMediaUpdated(kind: 'photos' | 'audio'): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(NATIVE_MEDIA_UPDATED_EVENT, { detail: { kind } }));
  } catch {}
}

/**
 * Generates normalized lookup key variants for any speciesId so
 * hyphenated, underscored, and mixed-case IDs always hit the exact target species.
 */
function buildSpeciesKeyVariants(rawId: string): string[] {
  const trimmed = rawId.trim().toLowerCase();
  if (!trimmed) return [];
  const safeUnderscore = trimmed.replace(/[^a-z0-9_-]/g, '_');
  const allUnderscore = safeUnderscore.replace(/-/g, '_');
  const allHyphen = safeUnderscore.replace(/_/g, '-');
  return Array.from(new Set([trimmed, safeUnderscore, allUnderscore, allHyphen].filter(Boolean)));
}

export interface InstalledAudioLangCounts {
  mr: number;
  hi: number;
  en: number;
}

export function getInstalledAudioCountByLang(): InstalledAudioLangCounts {
  const keys = readJsonStorage<string[]>(AUDIO_INSTALLED_KEYS_KEY, []);
  const sets = {
    mr: new Set<string>(),
    hi: new Set<string>(),
    en: new Set<string>()
  };
  for (const k of keys) {
    const [spId, lang] = String(k || '').split('::');
    if (!spId) continue;
    if (lang === 'mr' || lang === 'hi' || lang === 'en') {
      sets[lang].add(spId);
    }
  }
  return {
    mr: sets.mr.size,
    hi: sets.hi.size,
    en: sets.en.size
  };
}

export function getInstalledPackStatus(): InstalledMediaStatus {
  return {
    audioPack: readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META),
    photoPack: readJsonStorage<InstalledPackMeta>(PHOTO_PACK_META_KEY, DEFAULT_META),
    isNativeFilesystem: isNativeFs()
  };
}

/**
 * Silently ensures GrassFieldNotebook/{ai_audio,species_images,field_notes} exist
 * inside app-owned Directory.Data and hydrates the synchronous photo/audio lookup maps.
 */
export async function initializeNativeFolders(): Promise<void> {
  // Always hydrate cached index maps first (0ms sync hits for CachedImg & AiVoicePlayer)
  hydrateIndexesFromStorage();

  if (foldersInitialized) return;
  foldersInitialized = true;

  if (!isNativeFs()) return;

  const dirs = [NATIVE_ROOT_DIR, NATIVE_AUDIO_DIR, NATIVE_IMAGES_DIR, NATIVE_NOTES_DIR];
  for (const dirPath of dirs) {
    try {
      await Filesystem.mkdir({
        path: dirPath,
        directory: Directory.Data,
        recursive: true
      });
    } catch {
      // Directory already exists — safe to ignore
    }
  }

  // Re-index existing native files in case storage persisted across an app update
  await rescanNativeIndexes().catch(() => {});
}

function hydrateIndexesFromStorage(): void {
  const savedPhotos = readJsonStorage<Record<string, string>>(PHOTO_INDEX_MAP_KEY, {});
  for (const [k, v] of Object.entries(savedPhotos)) {
    if (k && v) {
      for (const variant of buildSpeciesKeyVariants(k)) {
        photoSrcBySpeciesId.set(variant, v);
      }
    }
  }
  const savedGalleries = readJsonStorage<Record<string, OfflineBundledPhoto[]>>(
    PHOTO_GALLERY_MAP_KEY,
    {}
  );
  for (const [k, list] of Object.entries(savedGalleries)) {
    if (k && Array.isArray(list) && list.length > 0) {
      const sorted = [...list].filter((p) => p && p.src).sort((a, b) => a.index - b.index);
      if (sorted.length > 0) {
        for (const variant of buildSpeciesKeyVariants(k)) {
          photoGalleryBySpeciesId.set(variant, sorted);
        }
      }
    }
  }
  const savedAudio = readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {});
  for (const [k, v] of Object.entries(savedAudio)) {
    if (k && v) {
      audioPathByKey.set(k.toLowerCase(), v);
    }
  }
}

async function rescanNativeIndexes(): Promise<void> {
  if (!isNativeFs()) return;

  try {
    const imgDir = await Filesystem.readdir({
      path: NATIVE_IMAGES_DIR,
      directory: Directory.Data
    });
    const photoMap: Record<string, string> = {
      ...readJsonStorage<Record<string, string>>(PHOTO_INDEX_MAP_KEY, {})
    };
    const galleryMap: Record<string, OfflineBundledPhoto[]> = {
      ...readJsonStorage<Record<string, OfflineBundledPhoto[]>>(PHOTO_GALLERY_MAP_KEY, {})
    };

    for (const entry of imgDir.files) {
      const name = typeof entry === 'string' ? entry : entry.name;
      const entryType = typeof entry === 'string' ? undefined : entry.type;
      if (!name) continue;

      // Case 1: New multi-photo species directory: GrassFieldNotebook/species_images/<species_id>/1.jpg..5.jpg
      if (entryType === 'directory' || !/\.(jpg|jpeg|png|webp)$/i.test(name)) {
        try {
          const subDir = await Filesystem.readdir({
            path: `${NATIVE_IMAGES_DIR}/${name}`,
            directory: Directory.Data
          });
          const speciesId = name.trim().toLowerCase();
          const variants = buildSpeciesKeyVariants(speciesId);
          for (const subEntry of subDir.files || []) {
            const subName = typeof subEntry === 'string' ? subEntry : subEntry.name;
            if (!subName || !/\.(jpg|jpeg|png|webp)$/i.test(subName)) continue;
            const numMatch = subName.match(/^(\d+)\./);
            const photoIndex = numMatch ? Math.max(1, Number.parseInt(numMatch[1], 10)) : 1;
            const uriRes = await Filesystem.getUri({
              path: `${NATIVE_IMAGES_DIR}/${name}/${subName}`,
              directory: Directory.Data
            });
            const converted = Capacitor.convertFileSrc(uriRes.uri);
            if (!converted) continue;
            upsertSpeciesGalleryEntry(galleryMap, speciesId, variants, {
              index: photoIndex,
              src: converted
            });
            if (photoIndex === 1 || !photoMap[speciesId]) {
              for (const variant of variants) {
                photoMap[variant] = converted;
                photoSrcBySpeciesId.set(variant, converted);
              }
            }
          }
        } catch {
          // Not a readable directory — ignore
        }
        continue;
      }

      // Case 2: Legacy flat image file: GrassFieldNotebook/species_images/<species_id>.jpg
      const baseId = normalizeSpeciesFileStem(name);
      const uriRes = await Filesystem.getUri({
        path: `${NATIVE_IMAGES_DIR}/${name}`,
        directory: Directory.Data
      });
      const converted = Capacitor.convertFileSrc(uriRes.uri);
      if (baseId && converted) {
        const variants = buildSpeciesKeyVariants(baseId);
        for (const variant of variants) {
          if (!photoMap[variant]) {
            photoMap[variant] = converted;
            photoSrcBySpeciesId.set(variant, converted);
          }
        }
        if (!galleryMap[baseId] || galleryMap[baseId].length === 0) {
          upsertSpeciesGalleryEntry(galleryMap, baseId, variants, {
            index: 1,
            src: converted
          });
        }
      }
    }
    if (Object.keys(photoMap).length > 0) {
      writeJsonStorage(PHOTO_INDEX_MAP_KEY, photoMap);
    }
    if (Object.keys(galleryMap).length > 0) {
      writeJsonStorage(PHOTO_GALLERY_MAP_KEY, galleryMap);
    }
  } catch {}

  try {
    const audioDir = await Filesystem.readdir({
      path: NATIVE_AUDIO_DIR,
      directory: Directory.Data
    });
    const audioMap: Record<string, string> = {
      ...readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {})
    };
    for (const entry of audioDir.files) {
      const name = typeof entry === 'string' ? entry : entry.name;
      if (!/\.(wav|pcm|mp3|ogg|m4a)$/i.test(name)) continue;
      const { speciesId, lang } = parseAudioZipEntryMeta(name);
      const fullPath = `${NATIVE_AUDIO_DIR}/${name}`;
      const stem = name.replace(/\.[^.]+$/, '').toLowerCase();
      audioMap[stem] = fullPath;
      audioPathByKey.set(stem, fullPath);
      for (const variant of buildSpeciesKeyVariants(speciesId)) {
        audioMap[`${variant}::${lang}`] = fullPath;
        audioPathByKey.set(`${variant}::${lang}`, fullPath);
        if (lang === 'mr') {
          audioMap[variant] = fullPath;
          audioPathByKey.set(variant, fullPath);
        }
      }
    }
    if (Object.keys(audioMap).length > 0) {
      writeJsonStorage(AUDIO_INDEX_MAP_KEY, audioMap);
    }
  } catch {}
}

function normalizeSpeciesFileStem(filename: string): string {
  const leaf = filename.split('/').pop() || filename;
  return leaf
    .replace(/\.[^.]+$/, '')
    .replace(/__(thumb|hd|primary|0)$/i, '')
    .trim()
    .toLowerCase();
}

function safeDecodeZipPath(entryPath: string): string {
  const cleaned = String(entryPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  try {
    return decodeURIComponent(cleaned);
  } catch {
    return cleaned;
  }
}

function assertValidZipBuffer(buf: ArrayBuffer, label: string): void {
  if (!buf || buf.byteLength < 22) {
    throw new Error(`Invalid or empty ZIP archive (${label}).`);
  }
  const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
  // Standard ZIP signature starts with 'PK' (0x50 0x4B)
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    throw new Error(`Downloaded file is not a valid ZIP archive (${label}). Check that the release ZIP exists.`);
  }
}

function isGitHubZipUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'github.com' ||
        parsed.hostname === 'objects.githubusercontent.com' ||
        parsed.hostname === 'release-assets.githubusercontent.com' ||
        parsed.hostname === 'raw.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

/**
 * Parses an extracted audio filename like:
 *  - `madhuca_longifolia.wav` -> { speciesId: 'madhuca_longifolia', lang: 'mr' }
 *  - `madhuca_longifolia_mr.wav` -> { speciesId: 'madhuca_longifolia', lang: 'mr' }
 *  - `madhuca_longifolia_hi.wav` -> { speciesId: 'madhuca_longifolia', lang: 'hi' }
 *  - `madhuca_longifolia_en.wav` -> { speciesId: 'madhuca_longifolia', lang: 'en' }
 *  - `hi/madhuca_longifolia.wav` -> { speciesId: 'madhuca_longifolia', lang: 'hi' }
 */
function parseAudioZipEntryMeta(entryPath: string): {
  speciesId: string;
  lang: Language;
  cleanFilename: string;
} {
  const normalized = safeDecodeZipPath(entryPath);
  const parts = normalized.split('/');
  const leaf = parts[parts.length - 1] || normalized;
  const folderHint = parts.length > 1 ? parts[parts.length - 2].toLowerCase() : '';
  const extMatch = leaf.match(/\.([^.]+)$/);
  const ext = (extMatch ? extMatch[1] : 'wav').toLowerCase();
  let stem = leaf.replace(/\.[^.]+$/, '');

  let lang: Language = 'mr';
  if (/_en$/i.test(stem) || folderHint === 'en') {
    lang = 'en';
    stem = stem.replace(/_en$/i, '');
  } else if (/_hi$/i.test(stem) || folderHint === 'hi') {
    lang = 'hi';
    stem = stem.replace(/_hi$/i, '');
  } else if (/_mr$/i.test(stem) || folderHint === 'mr') {
    lang = 'mr';
    stem = stem.replace(/_mr$/i, '');
  }

  const safeSpeciesId = stem.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const cleanFilename = lang === 'mr' ? `${safeSpeciesId}.${ext}` : `${safeSpeciesId}_${lang}.${ext}`;
  return { speciesId: safeSpeciesId, lang, cleanFilename };
}

async function fetchZipWithProgress(
  zipUrl: string,
  onDownloadPercent: (pct: number) => void
): Promise<ArrayBuffer> {
  // On Native Android/iOS APK: download natively via @capacitor/filesystem to bypass
  // Android WebView CORS restrictions on GitHub Releases 302 redirects (objects.githubusercontent.com).
  if (isNativeFs()) {
    const tempPath = `temp_pack_${Date.now()}.zip`;
    let progressHandle: { remove: () => Promise<void> } | null = null;

    try {
      try {
        progressHandle = await Filesystem.addListener('progress', (ev) => {
          // GitHub Releases 302-redirects to release-assets.githubusercontent.com, so don't drop events when ev.url differs after redirect
          if (ev.contentLength && ev.contentLength > 0) {
            const pct = Math.min(48, Math.max(4, Math.round((ev.bytes / ev.contentLength) * 48)));
            onDownloadPercent(pct);
          } else {
            onDownloadPercent(24);
          }
        });
      } catch {
        // Progress listener optional
      }

      onDownloadPercent(6);
      const dlResult = await Filesystem.downloadFile({
        url: zipUrl,
        path: tempPath,
        directory: Directory.Cache,
        progress: true,
        recursive: true
      });

      onDownloadPercent(49);

      // Always resolve canonical file:// URI via Filesystem.getUri first (guaranteed compatible with Capacitor.convertFileSrc on Android)
      let fileUri = '';
      try {
        const uriRes = await Filesystem.getUri({
          path: tempPath,
          directory: Directory.Cache
        });
        fileUri = uriRes.uri || '';
      } catch {}
      if (!fileUri) {
        fileUri = dlResult.path || '';
      }

      try {
        const localSrc = Capacitor.convertFileSrc(fileUri);
        const localRes = await fetch(localSrc);
        if (localRes.ok) {
          const buf = await localRes.arrayBuffer();
          if (buf.byteLength > 64) {
            onDownloadPercent(50);
            return buf;
          }
        }
      } catch {
        // Fallback to Filesystem.readFile below
      }

      const readRes = await Filesystem.readFile({
        path: tempPath,
        directory: Directory.Cache
      });
      if (typeof readRes.data === 'string' && readRes.data.length > 64) {
        onDownloadPercent(50);
        return base64ToUint8Array(readRes.data).slice().buffer;
      }

      throw new Error('Downloaded ZIP file was empty or unreadable.');
    } finally {
      if (progressHandle) {
        await progressHandle.remove().catch(() => {});
      }
      await Filesystem.deleteFile({
        path: tempPath,
        directory: Directory.Cache
      }).catch(() => {});
    }
  }

  // Web / Desktop browser streaming download (with allowlisted server proxy fallback for GitHub Releases CORS)
  let response: Response | null = null;
  let directError: unknown = null;
  try {
    response = await fetch(zipUrl, { cache: 'no-store' });
  } catch (err) {
    directError = err;
  }

  if ((!response || !response.ok) && !isStandaloneApkMode() && isGitHubZipUrl(zipUrl)) {
    try {
      const proxied = await fetch(
        `/api/offline-zip-proxy?url=${encodeURIComponent(zipUrl)}`,
        { cache: 'no-store' }
      );
      if (proxied.ok) {
        response = proxied;
      } else if (!response) {
        response = proxied;
      }
    } catch {
      // Keep original response/error below
    }
  }

  if (!response) {
    throw directError instanceof Error
      ? directError
      : new Error('Unable to reach the ZIP download URL. Check your internet connection or import a local ZIP.');
  }
  if (!response.ok) {
    throw new Error(`Download failed (HTTP ${response.status})`);
  }

  const contentLength = Number(response.headers.get('content-length') || '0');
  if (!response.body || !contentLength) {
    onDownloadPercent(35);
    const buf = await response.arrayBuffer();
    assertValidZipBuffer(buf, zipUrl);
    onDownloadPercent(50);
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      const pct = Math.min(48, Math.round((received / contentLength) * 48));
      onDownloadPercent(pct);
    }
  }

  const merged = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  assertValidZipBuffer(merged.buffer, zipUrl);
  onDownloadPercent(50);
  return merged.buffer;
}

/**
 * Core sequential Audio ZIP extractor shared by cloud download & local ZIP file import.
 * Reads optional `voice-manifest.json` AND matches species IDs + scientific names so every
 * extracted Kore audio clip automatically binds straight to its exact target species while
 * preserving strict language isolation (mr / hi / en).
 */
export async function extractAudioZipBuffer(
  arrayBuffer: ArrayBuffer,
  sourceLabel: string,
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[] }
): Promise<InstalledPackMeta> {
  await initializeNativeFolders();
  assertValidZipBuffer(arrayBuffer, sourceLabel);

  const zip = await JSZip.loadAsync(arrayBuffer);
  const speciesLookup = buildCanonicalSpeciesIndex(options?.speciesList);

  // Optional manifest lookup: fileName -> { speciesId, scientificName, lang }
  const manifestByFile = new Map<
    string,
    { speciesId?: string; scientificName?: string; lang?: Language }
  >();
  let manifestIsPartial = Boolean(options?.isPartialUpdate || /update|partial/i.test(sourceLabel));
  const manifestEntry = Object.values(zip.files).find(
    (entry) => !entry.dir && /(^|\/)voice-manifest\.json$/i.test(entry.name)
  );
  if (manifestEntry) {
    try {
      const jsonText = await manifestEntry.async('text');
      const parsed = JSON.parse(jsonText);
      if (parsed?.isPartialUpdate === true || (parsed?.scope && parsed.scope !== 'all')) {
        manifestIsPartial = true;
      }
      const files = Array.isArray(parsed?.files) ? parsed.files : [];
      for (const item of files) {
        if (item?.fileName) {
          const leaf = String(item.fileName).split('/').pop()?.toLowerCase() || '';
          if (leaf) {
            manifestByFile.set(leaf, {
              speciesId: item.speciesId ? String(item.speciesId) : undefined,
              scientificName: item.scientificName ? String(item.scientificName) : undefined,
              lang: item.lang === 'en' || item.lang === 'hi' || item.lang === 'mr' ? item.lang : undefined
            });
          }
        }
      }
    } catch {}
  }

  const audioEntries = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.startsWith('__MACOSX/') &&
      /\.(wav|pcm|mp3|ogg|m4a)$/i.test(entry.name)
  );

  const totalFiles = audioEntries.length;
  if (totalFiles === 0) {
    throw new Error('No playable audio files (.wav / .pcm) found inside the ZIP archive.');
  }

  const prevMeta = readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META);
  const installedKeysSet = new Set<string>(readJsonStorage<string[]>(AUDIO_INSTALLED_KEYS_KEY, []));
  let extractedCount = 0;
  let newKeysAdded = 0;
  let extractedBytes = 0;
  const audioMap: Record<string, string> = {
    ...readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {})
  };
  const native = isNativeFs();

  // CRITICAL: Strict sequential extraction loop (one-by-one) to avoid Android OOM spikes
  for (let i = 0; i < totalFiles; i++) {
    const entry = audioEntries[i];
    const decodedPath = safeDecodeZipPath(entry.name);
    const leafLower = (decodedPath.split('/').pop() || decodedPath).toLowerCase();
    const parsedMeta = parseAudioZipEntryMeta(decodedPath);
    const manifestHit = manifestByFile.get(leafLower);

    // Resolve canonical species from manifest ID, scientific name, or filename stem
    const matchedSpecies =
      (manifestHit?.speciesId &&
        (speciesLookup.get(manifestHit.speciesId.toLowerCase()) ||
          speciesLookup.get(normalizeLookupToken(manifestHit.speciesId)))) ||
      (manifestHit?.scientificName &&
        speciesLookup.get(normalizeLookupToken(manifestHit.scientificName))) ||
      speciesLookup.get(parsedMeta.speciesId) ||
      speciesLookup.get(normalizeLookupToken(parsedMeta.speciesId));

    const canonicalSpeciesId =
      matchedSpecies?.id || manifestHit?.speciesId || parsedMeta.speciesId;
    const lang: Language = manifestHit?.lang || parsedMeta.lang;
    const safeId = canonicalSpeciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const extMatch = leafLower.match(/\.([^.]+)$/);
    const ext = (extMatch ? extMatch[1] : 'wav').toLowerCase();
    const cleanFilename = lang === 'mr' ? `${safeId}.${ext}` : `${safeId}_${lang}.${ext}`;

    const rawBytes = await entry.async('uint8array');
    if (rawBytes.byteLength < 200) continue;
    const isPcm = /\.pcm$/i.test(entry.name);
    const wavBytes = isPcm ? pcm16ToWavBytes(rawBytes) : rawBytes;
    const finalFileName = isPcm ? cleanFilename.replace(/\.pcm$/i, '.wav') : cleanFilename;
    extractedBytes += wavBytes.byteLength;

    const keyVariants = Array.from(
      new Set([
        ...buildSpeciesKeyVariants(canonicalSpeciesId),
        ...buildSpeciesKeyVariants(parsedMeta.speciesId),
        ...(manifestHit?.speciesId ? buildSpeciesKeyVariants(manifestHit.speciesId) : [])
      ])
    );

    if (native) {
      const targetPath = `${NATIVE_AUDIO_DIR}/${finalFileName}`;
      await Filesystem.writeFile({
        path: targetPath,
        directory: Directory.Data,
        data: uint8ArrayToBase64(wavBytes),
        recursive: true
      });
      const stemKey = finalFileName.replace(/\.[^.]+$/, '').toLowerCase();
      audioMap[stemKey] = targetPath;
      audioPathByKey.set(stemKey, targetPath);
      for (const variant of keyVariants) {
        audioMap[`${variant}::${lang}`] = targetPath;
        audioPathByKey.set(`${variant}::${lang}`, targetPath);
        if (lang === 'mr') {
          audioMap[variant] = targetPath;
          audioPathByKey.set(variant, targetPath);
        }
      }
    } else {
      // Web / Desktop fallback: store WAV bytes (preserves sampleRate) in IndexedDB Offline Voice Vault locked strictly to favourite Kore voice
      await saveOfflineVoiceClip(canonicalSpeciesId, lang, 'Kore', wavBytes);
      if (parsedMeta.speciesId !== canonicalSpeciesId) {
        await saveOfflineVoiceClip(parsedMeta.speciesId, lang, 'Kore', wavBytes).catch(() => {});
      }
      if (manifestHit?.speciesId && manifestHit.speciesId !== canonicalSpeciesId) {
        await saveOfflineVoiceClip(manifestHit.speciesId, lang, 'Kore', wavBytes).catch(() => {});
      }
      for (const variant of keyVariants) {
        const key = `${variant}::${lang}`;
        audioMap[key] = `idb://${key}`;
        audioPathByKey.set(key, `idb://${key}`);
      }
    }

    const uniqueAudioKey = `${safeId}::${lang}`;
    if (!installedKeysSet.has(uniqueAudioKey)) {
      installedKeysSet.add(uniqueAudioKey);
      newKeysAdded += 1;
    }

    extractedCount += 1;
    const pct = 50 + Math.round(((i + 1) / totalFiles) * 50);
    onProgress?.({
      phase: 'extracting',
      percent: Math.min(99, pct),
      processedFiles: i + 1,
      totalFiles,
      currentFile: finalFileName,
      messageMr: `आवाज फाईल्स प्रजातींशी जोडल्या जात आहेत (${i + 1} / ${totalFiles})...`,
      messageHi: `ऑडियो फ़ाइलें प्रजातियों से जोड़ी जा रही हैं (${i + 1} / ${totalFiles})...`,
      messageEn: `Extracting & matching voice files (${i + 1} / ${totalFiles})...`
    });
  }

  writeJsonStorage(AUDIO_INDEX_MAP_KEY, audioMap);
  writeJsonStorage(AUDIO_INSTALLED_KEYS_KEY, Array.from(installedKeysSet));

  const mergedCount = Math.max(
    installedKeysSet.size,
    manifestIsPartial ? prevMeta.installedCount + newKeysAdded : extractedCount
  );
  const addedOtherLangOrPartial = manifestIsPartial || (newKeysAdded > 0 && installedKeysSet.size > extractedCount);
  const mergedBytes = addedOtherLangOrPartial
    ? prevMeta.totalBytes + extractedBytes
    : Math.max(prevMeta.totalBytes, extractedBytes);

  const meta: InstalledPackMeta = {
    installedCount: mergedCount,
    totalBytes: mergedBytes,
    updatedAt: Date.now(),
    sourceUrl: sourceLabel
  };
  writeJsonStorage(AUDIO_PACK_META_KEY, meta);
  dispatchMediaUpdated('audio');

  onProgress?.({
    phase: 'complete',
    percent: 100,
    processedFiles: extractedCount,
    totalFiles,
    messageMr: manifestIsPartial
      ? `आवाज अपडेट पूर्ण! (+${extractedCount} फाईल्स · एकूण ${mergedCount})`
      : `आवाज पॅक तयार! (${mergedCount} फाईल्स सर्व प्रजातींशी जोडल्या गेल्या)`,
    messageHi: manifestIsPartial
      ? `ऑडियो अपडेट पूरा हुआ! (+${extractedCount} फ़ाइलें · कुल ${mergedCount})`
      : `ऑडियो पैक तैयार! (${mergedCount} फ़ाइलें सभी प्रजातियों से जुड़ गईं)`,
    messageEn: manifestIsPartial
      ? `Voice Update merged! (+${extractedCount} files · ${mergedCount} total)`
      : `Voice Pack ready! (${mergedCount} clips auto-matched to species)`
  });

  return meta;
}

/**
 * Automatic Zero-404 Fallback for Voice Pack:
 * 1. Pulls all shared Kore clips stored in Firestore `community_species_audio` (works on
 *    BOTH standalone Android APK with zero API keys AND Web!) and saves them directly to
 *    each species' offline audio slot.
 * 2. On Web Preview (!isStandaloneApkMode()), also syncs a starter/missing batch of favourite
 *    `Kore` clips via `/api/encyclopedia/speak-stream` so users get instant offline Kore audio
 *    even before publishing a GitHub Release ZIP.
 */
async function downloadSpeciesVoiceDirectFallback(
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[]; preferredLang?: Language }
): Promise<InstalledPackMeta> {
  await initializeNativeFolders();
  const native = isNativeFs();
  const allTaxa =
    options?.speciesList && options.speciesList.length > 0
      ? options.speciesList
      : coreGrassSpecies;
  const speciesLookup = buildCanonicalSpeciesIndex(allTaxa);
  const preferredLang: Language = options?.preferredLang || 'mr';

  const prevMeta = readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META);
  const installedKeysSet = new Set<string>(readJsonStorage<string[]>(AUDIO_INSTALLED_KEYS_KEY, []));
  const audioMap: Record<string, string> = {
    ...readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {})
  };

  let savedNow = 0;
  let newKeysAdded = 0;
  let savedBytes = 0;

  const persistAudioCheckpoint = (sourceUrl: string) => {
    writeJsonStorage(AUDIO_INDEX_MAP_KEY, audioMap);
    writeJsonStorage(AUDIO_INSTALLED_KEYS_KEY, Array.from(installedKeysSet));
    const currentMeta: InstalledPackMeta = {
      installedCount: Math.max(installedKeysSet.size, prevMeta.installedCount + newKeysAdded),
      totalBytes: options?.isPartialUpdate
        ? prevMeta.totalBytes + savedBytes
        : Math.max(prevMeta.totalBytes, prevMeta.totalBytes + savedBytes),
      updatedAt: Date.now(),
      sourceUrl
    };
    writeJsonStorage(AUDIO_PACK_META_KEY, currentMeta);
  };

  const storeClipForSpecies = async (
    rawSpeciesId: string,
    lang: Language,
    wavBytes: Uint8Array
  ): Promise<void> => {
    const matched =
      speciesLookup.get(rawSpeciesId.toLowerCase()) ||
      speciesLookup.get(normalizeLookupToken(rawSpeciesId));
    const canonicalSpeciesId = matched?.id || rawSpeciesId;
    const safeId = canonicalSpeciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const finalFileName = lang === 'mr' ? `${safeId}.wav` : `${safeId}_${lang}.wav`;
    const keyVariants = Array.from(
      new Set([
        ...buildSpeciesKeyVariants(canonicalSpeciesId),
        ...buildSpeciesKeyVariants(rawSpeciesId)
      ])
    );

    if (native) {
      const targetPath = `${NATIVE_AUDIO_DIR}/${finalFileName}`;
      await Filesystem.writeFile({
        path: targetPath,
        directory: Directory.Data,
        data: uint8ArrayToBase64(wavBytes),
        recursive: true
      });
      const stemKey = finalFileName.replace(/\.[^.]+$/, '').toLowerCase();
      audioMap[stemKey] = targetPath;
      audioPathByKey.set(stemKey, targetPath);
      for (const variant of keyVariants) {
        audioMap[`${variant}::${lang}`] = targetPath;
        audioPathByKey.set(`${variant}::${lang}`, targetPath);
        if (lang === 'mr') {
          audioMap[variant] = targetPath;
          audioPathByKey.set(variant, targetPath);
        }
      }
    } else {
      await saveOfflineVoiceClip(canonicalSpeciesId, lang, 'Kore', wavBytes);
      if (rawSpeciesId !== canonicalSpeciesId) {
        await saveOfflineVoiceClip(rawSpeciesId, lang, 'Kore', wavBytes).catch(() => {});
      }
      for (const variant of keyVariants) {
        const key = `${variant}::${lang}`;
        audioMap[key] = `idb://${key}`;
        audioPathByKey.set(key, `idb://${key}`);
      }
    }

    const uniqueKey = `${safeId}::${lang}`;
    if (!installedKeysSet.has(uniqueKey)) {
      installedKeysSet.add(uniqueKey);
      newKeysAdded += 1;
    }
    savedBytes += wavBytes.byteLength;
    savedNow += 1;
  };

  // Phase A: Pull shared Kore clips from Firestore `community_species_audio` (works on Android APK & Web!)
  onProgress?.({
    phase: 'downloading',
    percent: 14,
    processedFiles: 0,
    totalFiles: 0,
    messageMr: 'क्लाउडमधून कोरे (Kore) आवाज फाईल्स तपासत आहे...',
    messageHi: 'क्लाउड से कोरे (Kore) ऑडियो फ़ाइलें जांची जा रही हैं...',
    messageEn: 'Checking cloud Kore voice clips...'
  });

  try {
    const { fetchAllCommunitySpeciesAudioEntries } = await import('./communitySpeciesAudio');
    const cloudEntries = await fetchAllCommunitySpeciesAudioEntries(300);
    if (cloudEntries.length > 0) {
      for (let i = 0; i < cloudEntries.length; i++) {
        const item = cloudEntries[i];
        await storeClipForSpecies(item.speciesId, item.lang, item.wavBytes);
        const pct = Math.min(72, 16 + Math.round(((i + 1) / cloudEntries.length) * 56));
        onProgress?.({
          phase: 'extracting',
          percent: pct,
          processedFiles: i + 1,
          totalFiles: cloudEntries.length,
          currentFile: item.speciesId,
          messageMr: `क्लाउड आवाज फाईल्स जतन होत आहेत (${i + 1} / ${cloudEntries.length})...`,
          messageHi: `क्लाउड ऑडियो फ़ाइलें सहेजी जा रही हैं (${i + 1} / ${cloudEntries.length})...`,
          messageEn: `Saving cloud Kore clips (${i + 1} / ${cloudEntries.length})...`
        });
      }
      persistAudioCheckpoint('cloud://community_species_audio');
    }
  } catch {}

  // ZERO-QUOTA PROTECTION: Never invoke live /api/encyclopedia/speak-stream for regular users.
  // Users receive pre-generated compact Kore clips from GitHub Releases, bundled APK audio, or Firestore.

  if (savedNow > 0 || installedKeysSet.size > 0) {
    persistAudioCheckpoint(
      savedNow > 0 ? 'direct://kore-voice-fallback' : prevMeta.sourceUrl || 'local://installed'
    );
    dispatchMediaUpdated('audio');
    const finalMeta = readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META);
    onProgress?.({
      phase: 'complete',
      percent: 100,
      processedFiles: savedNow,
      totalFiles: Math.max(savedNow, finalMeta.installedCount),
      messageMr: `आवाज पॅक तयार! (${finalMeta.installedCount} कोरे फाईल्स प्रजातींशी जोडल्या गेल्या)`,
      messageHi: `ऑडियो पैक तैयार! (${finalMeta.installedCount} कोरे फ़ाइलें प्रजातियों से जुड़ गईं)`,
      messageEn: `Voice Pack ready! (${finalMeta.installedCount} Kore clips auto-matched to species)`
    });
    return finalMeta;
  }

  // Clear, helpful localized message instead of raw HTTP 404 when neither Release ZIP nor Cloud clips exist yet
  if (preferredLang === 'mr') {
    throw new Error(
      'ऑनलाईन आवाज ZIP अद्याप GitHub वर प्रकाशित नाही. फोल्डर बटणाने लोकल grass-ai-audio-pack.zip निवडा किंवा GitHub Actions मध्ये Voice Pack चालवा. (डिव्हाइस ऑफलाईन आवाज सर्व प्रजातींवर सुरू आहे.)'
    );
  }
  if (preferredLang === 'hi') {
    throw new Error(
      'ऑनलाइन ऑडियो ZIP अभी GitHub पर प्रकाशित नहीं है। फ़ोल्डर बटन से लोकल grass-ai-audio-pack.zip चुनें या GitHub Actions में Voice Pack चलाएँ। (डिवाइस ऑफलाइन आवाज़ सभी प्रजातियों पर काम करती है।)'
    );
  }
  throw new Error(
    'Voice Pack ZIP is not published on GitHub Releases yet. Import a local grass-ai-audio-pack.zip with the folder button or run the Voice Pack workflow in GitHub Actions (make repo Public). Offline device voice works on every species.'
  );
}

/**
 * Downloads and SEQUENTIALLY extracts the AI Voice Audio Pack ZIP into:
 *  - Native Android: Directory.Data -> GrassFieldNotebook/ai_audio/<species_id>.wav
 *  - Web/PWA: IndexedDB Offline Voice Vault (Kore voice persona)
 *
 * Automatically checks the in-app saved ZIP vault and then falls back cleanly to
 * shared cloud Kore audio / direct Web Kore sync if the remote GitHub Release ZIP returns 404.
 */
export async function downloadAndExtractAudioZip(
  zipUrlOrList: string | string[],
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[]; preferredLang?: Language }
): Promise<InstalledPackMeta> {
  await initializeNativeFolders();

  const candidateUrls = (Array.isArray(zipUrlOrList) ? zipUrlOrList : [zipUrlOrList]).filter(Boolean);
  const langLabel =
    options?.preferredLang === 'hi'
      ? 'HI'
      : options?.preferredLang === 'en'
      ? 'EN'
      : 'MR';

  onProgress?.({
    phase: 'downloading',
    percent: 4,
    processedFiles: 0,
    totalFiles: 0,
    messageMr: options?.isPartialUpdate
      ? 'आवाज अपडेट पॅक डाउनलोड होत आहे...'
      : `आवाज पॅक (${langLabel}) डाउनलोड होत आहे...`,
    messageHi: options?.isPartialUpdate
      ? 'ऑडियो अपडेट पैक डाउनलोड हो रहा है...'
      : `ऑडियो पैक (${langLabel}) डाउनलोड हो रहा है...`,
    messageEn: options?.isPartialUpdate
      ? 'Downloading Voice Update...'
      : `Downloading Voice Pack (${langLabel})...`
  });

  let lastZipErr: unknown = null;
  const canUseNativeStreaming = isNativeFs() && hasNativeStreamingZipExtractor();

  for (const candidateUrl of candidateUrls) {
    try {
      // Fast zero-RAM native Java streaming ZIP download & extraction on Android APK
      if (canUseNativeStreaming && /^https:\/\//i.test(candidateUrl)) {
        try {
          const nativeRes = await downloadAndExtractZipOnAndroid(
            candidateUrl,
            'ai_audio',
            'audio',
            (pct, detail) => {
              onProgress?.({
                phase: pct < 52 ? 'downloading' : 'extracting',
                percent: Math.min(98, Math.max(4, pct)),
                processedFiles: 0,
                totalFiles: 0,
                messageMr:
                  pct < 52
                    ? `आवाज पॅक (${langLabel}) डाउनलोड होत आहे (${pct}%)...`
                    : `आवाज फाईल्स काढल्या जात आहेत (${pct}%)...`,
                messageHi:
                  pct < 52
                    ? `ऑडियो पैक (${langLabel}) डाउनलोड हो रहा है (${pct}%)...`
                    : `ऑडियो फ़ाइलें निकाली जा रही हैं (${pct}%)...`,
                messageEn: detail || `Installing Voice Pack (${langLabel} · ${pct}%)...`
              });
            }
          );
          return await indexNativeExtractedAudioPack(nativeRes, candidateUrl, onProgress, options);
        } catch (nativeErr) {
          const msg = nativeErr instanceof Error ? nativeErr.message : '';
          // If HTTP 404 or server did not return a ZIP, move to next candidate URL cleanly
          if (/HTTP 404|valid ZIP/i.test(msg)) {
            throw nativeErr;
          }
          // Otherwise fall through to CapacitorHttp + JSZip fallback below
        }
      }

      const arrayBuffer = await fetchZipWithProgress(candidateUrl, (dlPct) => {
        onProgress?.({
          phase: 'downloading',
          percent: dlPct,
          processedFiles: 0,
          totalFiles: 0,
          messageMr: options?.isPartialUpdate
            ? `आवाज अपडेट डाउनलोड होत आहे (${dlPct}%)...`
            : `आवाज पॅक (${langLabel}) डाउनलोड होत आहे (${dlPct}%)...`,
          messageHi: options?.isPartialUpdate
            ? `ऑडियो अपडेट डाउनलोड हो रहा है (${dlPct}%)...`
            : `ऑडियो पैक (${langLabel}) डाउनलोड हो रहा है (${dlPct}%)...`,
          messageEn: options?.isPartialUpdate
            ? `Downloading Voice Update (${dlPct}%)...`
            : `Downloading Voice Pack (${langLabel} · ${dlPct}%)...`
        });
      });

      assertValidZipBuffer(arrayBuffer, candidateUrl);
      return await extractAudioZipBuffer(arrayBuffer, candidateUrl, onProgress, options);
    } catch (err) {
      lastZipErr = err;
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOffline) {
        throw err;
      }
      // Try next candidate URL (e.g., per-language audio-mr-v1 -> combined audio-v1)
    }
  }

  // 1. On Web/Desktop, if an exported Audio ZIP is already saved in the in-app vault, extract it instantly
  if (!isNativeFs()) {
    try {
      const langSlot =
        options?.preferredLang === 'hi'
          ? 'audio_hi'
          : options?.preferredLang === 'en'
          ? 'audio_en'
          : 'audio_mr';
      const slotsToTry = options?.isPartialUpdate
        ? (['audio_update', langSlot] as const)
        : ([langSlot, 'audio_full', 'audio_update'] as const);
      for (const slot of slotsToTry) {
        const savedRec = await getSavedExportedZip(slot);
        if (savedRec?.blob && savedRec.blob.size > 100) {
          onProgress?.({
            phase: 'extracting',
            percent: 50,
            processedFiles: 0,
            totalFiles: savedRec.fileCount,
            messageMr: 'अ‍ॅपमधील जतन केलेला आवाज ZIP काढला जात आहे...',
            messageHi: 'ऐप में सहेजा गया ऑडियो ZIP निकाला जा रहा है...',
            messageEn: 'Extracting saved in-app Voice ZIP...'
          });
          const ab = await savedRec.blob.arrayBuffer();
          return await extractAudioZipBuffer(ab, `vault://${savedRec.filename}`, onProgress, options);
        }
      }
    } catch {}
  }

  // 2. Seamless Cloud Kore + Web Kore fallback (never shows raw HTTP 404 dead-end)
  return await downloadSpeciesVoiceDirectFallback(onProgress, options).catch((fallbackErr) => {
    throw fallbackErr || lastZipErr;
  });
}

function normalizeLookupToken(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function buildCanonicalSpeciesIndex(speciesList?: GrassSpecies[]): Map<string, GrassSpecies> {
  const taxa = speciesList && speciesList.length > 0 ? speciesList : coreGrassSpecies;
  const lookup = new Map<string, GrassSpecies>();
  for (const sp of taxa) {
    if (!sp?.id) continue;
    for (const v of buildSpeciesKeyVariants(sp.id)) {
      lookup.set(v, sp);
    }
    const idToken = normalizeLookupToken(sp.id);
    if (idToken) lookup.set(idToken, sp);

    if (sp.scientificName) {
      const sciToken = normalizeLookupToken(sp.scientificName);
      if (sciToken) lookup.set(sciToken, sp);
      // Match first two botanical words (Genus species) in case author/var suffix differs
      const binomial = sp.scientificName.trim().split(/\s+/).slice(0, 2).join(' ');
      const binToken = normalizeLookupToken(binomial);
      if (binToken && !lookup.has(binToken)) lookup.set(binToken, sp);
    }
  }
  return lookup;
}

function detectImageExtFromBytes(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | null {
  if (!bytes || bytes.byteLength < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

/**
 * Parses a ZIP photo path supporting BOTH:
 *  - New multi-photo layout: `images/<species_id>/1.jpg`, `images/<species_id>/2.jpg`, ... `5.jpg`
 *  - Legacy flat layout: `<species_id>.jpg` or `images/<species_id>.jpg`
 */
function parsePhotoZipEntryPath(decodedPath: string): {
  normalizedPath: string;
  leafName: string;
  speciesHint: string;
  photoIndex: number;
  isMultiPhotoPath: boolean;
} {
  const normalizedPath = decodedPath.replace(/^\/+/, '').replace(/\\/g, '/');
  const parts = normalizedPath.split('/').filter(Boolean);
  const origLeaf = parts[parts.length - 1] || normalizedPath;
  const leafName = origLeaf.replace(/[^a-zA-Z0-9._-]/g, '_');
  const leafStem = origLeaf.replace(/\.[^.]+$/, '').trim();

  // Check if leaf is a numeric index inside a species folder, e.g. images/<species_id>/3.jpg
  const numericMatch = leafStem.match(/^(\d+)$/);
  if (numericMatch && parts.length >= 2) {
    const parentFolder = parts[parts.length - 2].trim().toLowerCase();
    if (parentFolder && parentFolder !== 'images' && parentFolder !== 'photos') {
      return {
        normalizedPath,
        leafName,
        speciesHint: parentFolder,
        photoIndex: Math.max(1, Number.parseInt(numericMatch[1], 10)),
        isMultiPhotoPath: true
      };
    }
  }

  // Also handle `<species_id>_2.jpg` or `<species_id>__2.jpg` if encountered
  const suffixedMatch = leafStem.match(/^(.+?)(?:__|_)(\d+)$/);
  if (suffixedMatch && Number.parseInt(suffixedMatch[2], 10) >= 1 && Number.parseInt(suffixedMatch[2], 10) <= 20) {
    return {
      normalizedPath,
      leafName,
      speciesHint: suffixedMatch[1].trim().toLowerCase(),
      photoIndex: Number.parseInt(suffixedMatch[2], 10),
      isMultiPhotoPath: true
    };
  }

  return {
    normalizedPath,
    leafName,
    speciesHint: normalizeSpeciesFileStem(leafName),
    photoIndex: 1,
    isMultiPhotoPath: false
  };
}

/**
 * Core sequential HD Photo ZIP extractor shared by cloud download & local ZIP file import.
 * Supports BOTH v2 multi-photo ZIPs (`images/<species_id>/1.jpg..5.jpg`) AND legacy v1 flat ZIPs
 * (`<species_id>.jpg`). Reads `photo-manifest.json` AND matches species IDs + scientific names so
 * all 5+ reference photos per species automatically bind cleanly to their target species offline.
 */
export async function extractPhotoZipBuffer(
  arrayBuffer: ArrayBuffer,
  sourceLabel: string,
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[] }
): Promise<InstalledPackMeta> {
  await initializeNativeFolders();
  assertValidZipBuffer(arrayBuffer, sourceLabel);

  const zip = await JSZip.loadAsync(arrayBuffer);
  const speciesLookup = buildCanonicalSpeciesIndex(options?.speciesList);

  interface PhotoManifestHit {
    speciesId?: string;
    scientificName?: string;
    sourceUrl?: string;
    index?: number;
    source?: string;
    photographer?: string;
    license?: string;
    angleTag?: string;
  }

  // Index manifest by BOTH full normalized path (for images/<id>/1.jpg) AND legacy flat leaf name
  const manifestByFullPath = new Map<string, PhotoManifestHit>();
  const manifestByFlatLeaf = new Map<string, PhotoManifestHit>();
  let manifestIsPartial = Boolean(options?.isPartialUpdate || /update|partial/i.test(sourceLabel));
  const manifestEntry = Object.values(zip.files).find(
    (entry) => !entry.dir && /(^|\/)photo-manifest\.json$/i.test(entry.name)
  );
  if (manifestEntry) {
    try {
      const jsonText = await manifestEntry.async('text');
      const parsed = JSON.parse(jsonText);
      if (parsed?.isPartialUpdate === true || (parsed?.scope && parsed.scope !== 'all')) {
        manifestIsPartial = true;
      }
      const files = Array.isArray(parsed?.files) ? parsed.files : [];
      for (const item of files) {
        if (!item?.fileName) continue;
        const rawPath = safeDecodeZipPath(String(item.fileName)).replace(/^\/+/, '').toLowerCase();
        const hit: PhotoManifestHit = {
          speciesId: item.speciesId ? String(item.speciesId) : undefined,
          scientificName: item.scientificName ? String(item.scientificName) : undefined,
          sourceUrl: item.sourceUrl ? String(item.sourceUrl) : undefined,
          index: typeof item.index === 'number' ? item.index : undefined,
          source: item.source ? String(item.source) : undefined,
          photographer: item.photographer ? String(item.photographer) : undefined,
          license: item.license ? String(item.license) : undefined,
          angleTag: item.angleTag ? String(item.angleTag) : undefined
        };
        if (rawPath) {
          manifestByFullPath.set(rawPath, hit);
        }
        // Only register flat leaf lookup if the manifest path has no folder (legacy v1 format)
        if (!rawPath.includes('/')) {
          manifestByFlatLeaf.set(rawPath, hit);
        }
      }
    } catch {}
  }

  const imageEntries = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.startsWith('__MACOSX/') &&
      /\.(jpg|jpeg|png|webp)$/i.test(entry.name)
  );

  const totalFiles = imageEntries.length;
  if (totalFiles === 0) {
    throw new Error('No species images (.jpg / .png / .webp) found inside the ZIP archive.');
  }

  const prevMeta = readJsonStorage<InstalledPackMeta>(PHOTO_PACK_META_KEY, DEFAULT_META);
  const installedIdsSet = new Set<string>(readJsonStorage<string[]>(PHOTO_INSTALLED_IDS_KEY, []));
  let extractedCount = 0;
  let newIdsAdded = 0;
  let extractedBytes = 0;
  const photoMap: Record<string, string> = {
    ...readJsonStorage<Record<string, string>>(PHOTO_INDEX_MAP_KEY, {})
  };
  const galleryMap: Record<string, OfflineBundledPhoto[]> = {
    ...readJsonStorage<Record<string, OfflineBundledPhoto[]>>(PHOTO_GALLERY_MAP_KEY, {})
  };
  const native = isNativeFs();

  // CRITICAL: Strict sequential extraction loop (one-by-one) to prevent OOM crashes on Android
  for (let i = 0; i < totalFiles; i++) {
    const entry = imageEntries[i];
    const decodedPath = safeDecodeZipPath(entry.name);
    const parsedPath = parsePhotoZipEntryPath(decodedPath);
    const fullPathLower = parsedPath.normalizedPath.toLowerCase();
    // Match manifest by full path, suffix `images/<id>/<n>.jpg`, or legacy flat filename
    const imagesSubMatch = fullPathLower.match(/(images\/.+)$/);
    const manifestHit =
      manifestByFullPath.get(fullPathLower) ||
      (imagesSubMatch ? manifestByFullPath.get(imagesSubMatch[1]) : undefined) ||
      (!parsedPath.isMultiPhotoPath ? manifestByFlatLeaf.get(parsedPath.leafName.toLowerCase()) : undefined);

    // Resolve canonical species from manifest, folder/stem ID, or scientific name
    const matchedSpecies =
      (manifestHit?.speciesId &&
        (speciesLookup.get(manifestHit.speciesId.toLowerCase()) ||
          speciesLookup.get(normalizeLookupToken(manifestHit.speciesId)))) ||
      (manifestHit?.scientificName &&
        speciesLookup.get(normalizeLookupToken(manifestHit.scientificName))) ||
      speciesLookup.get(parsedPath.speciesHint) ||
      speciesLookup.get(normalizeLookupToken(parsedPath.speciesHint));

    const canonicalSpeciesId =
      matchedSpecies?.id || manifestHit?.speciesId || parsedPath.speciesHint;
    if (!canonicalSpeciesId) continue;

    const bytes = await entry.async('uint8array');
    if (bytes.byteLength < 256) continue;
    extractedBytes += bytes.byteLength;

    const detectedExt = detectImageExtFromBytes(bytes);
    const fallbackExt = parsedPath.leafName.split('.').pop()?.toLowerCase() || 'jpg';
    const finalExt = detectedExt || (fallbackExt === 'png' || fallbackExt === 'webp' ? fallbackExt : 'jpg');
    const safeId = canonicalSpeciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const photoIndex = manifestHit?.index || parsedPath.photoIndex || 1;
    const relativeDisplayFile = `${safeId}/${photoIndex}.${finalExt}`;

    const keyVariants = Array.from(
      new Set([
        ...buildSpeciesKeyVariants(canonicalSpeciesId),
        ...buildSpeciesKeyVariants(parsedPath.speciesHint),
        ...(manifestHit?.speciesId ? buildSpeciesKeyVariants(manifestHit.speciesId) : [])
      ])
    );

    if (native) {
      const targetPath = `${NATIVE_IMAGES_DIR}/${safeId}/${photoIndex}.${finalExt}`;
      await Filesystem.writeFile({
        path: targetPath,
        directory: Directory.Data,
        data: uint8ArrayToBase64(bytes),
        recursive: true
      });
      const uriRes = await Filesystem.getUri({
        path: targetPath,
        directory: Directory.Data
      });
      const webviewSrc = Capacitor.convertFileSrc(uriRes.uri);
      if (webviewSrc) {
        upsertSpeciesGalleryEntry(galleryMap, canonicalSpeciesId, keyVariants, {
          index: photoIndex,
          src: webviewSrc,
          sourceUrl: manifestHit?.sourceUrl,
          source: manifestHit?.source,
          photographer: manifestHit?.photographer,
          license: manifestHit?.license,
          angleTag: manifestHit?.angleTag
        });
        if (photoIndex === 1 || !photoMap[canonicalSpeciesId.toLowerCase()]) {
          for (const variant of keyVariants) {
            photoMap[variant] = webviewSrc;
            photoSrcBySpeciesId.set(variant, webviewSrc);
          }
        }
      }
    } else {
      // Web / Desktop fallback: persist blob into IndexedDB offline image store per indexed slot
      const mime = finalExt === 'png' ? 'image/png' : finalExt === 'webp' ? 'image/webp' : 'image/jpeg';
      const blob = new Blob([bytes.slice().buffer], { type: mime });
      const slotKey = `native-photo://${safeId}/${photoIndex}`;
      await dbService.saveOfflineImageBlob(slotKey, blob);
      if (photoIndex === 1 || !photoMap[canonicalSpeciesId.toLowerCase()]) {
        const primaryKey = `native-photo://${canonicalSpeciesId.toLowerCase()}`;
        await dbService.saveOfflineImageBlob(primaryKey, blob);
        const objUrl = URL.createObjectURL(blob);
        for (const variant of keyVariants) {
          photoMap[variant] = primaryKey;
          photoSrcBySpeciesId.set(variant, objUrl);
        }
      }
      if (manifestHit?.sourceUrl && /^https?:\/\//i.test(manifestHit.sourceUrl)) {
        await dbService.saveOfflineImageBlob(manifestHit.sourceUrl, blob).catch(() => {});
      }
      upsertSpeciesGalleryEntry(galleryMap, canonicalSpeciesId, keyVariants, {
        index: photoIndex,
        src: slotKey,
        sourceUrl: manifestHit?.sourceUrl,
        source: manifestHit?.source,
        photographer: manifestHit?.photographer,
        license: manifestHit?.license,
        angleTag: manifestHit?.angleTag
      });
    }

    const canonicalIdLower = canonicalSpeciesId.toLowerCase();
    if (!installedIdsSet.has(canonicalIdLower)) {
      installedIdsSet.add(canonicalIdLower);
      newIdsAdded += 1;
    }

    extractedCount += 1;
    const pct = 50 + Math.round(((i + 1) / totalFiles) * 50);
    onProgress?.({
      phase: 'extracting',
      percent: Math.min(99, pct),
      processedFiles: i + 1,
      totalFiles,
      currentFile: relativeDisplayFile,
      messageMr: `फोटो प्रजातींशी जोडले जात आहेत (${i + 1} / ${totalFiles})...`,
      messageHi: `फ़ोटो प्रजातियों से जोड़े जा रहे हैं (${i + 1} / ${totalFiles})...`,
      messageEn: `Extracting & matching HD photos (${i + 1} / ${totalFiles})...`
    });
  }

  writeJsonStorage(PHOTO_INDEX_MAP_KEY, photoMap);
  writeJsonStorage(PHOTO_GALLERY_MAP_KEY, galleryMap);
  writeJsonStorage(PHOTO_INSTALLED_IDS_KEY, Array.from(installedIdsSet));

  const totalGalleryPhotos = Object.values(galleryMap).reduce((sum, list) => sum + list.length, 0);
  const mergedCount = Math.max(
    totalGalleryPhotos,
    installedIdsSet.size,
    manifestIsPartial ? prevMeta.installedCount + extractedCount : extractedCount
  );
  const mergedBytes = manifestIsPartial
    ? prevMeta.totalBytes + extractedBytes
    : Math.max(prevMeta.totalBytes, extractedBytes);

  const meta: InstalledPackMeta = {
    installedCount: mergedCount,
    speciesCount: installedIdsSet.size,
    totalBytes: mergedBytes,
    updatedAt: Date.now(),
    sourceUrl: sourceLabel
  };
  writeJsonStorage(PHOTO_PACK_META_KEY, meta);
  try {
    localStorage.setItem('grass_field_offline_downloaded_v3', 'true');
  } catch {}
  dispatchMediaUpdated('photos');

  onProgress?.({
    phase: 'complete',
    percent: 100,
    processedFiles: extractedCount,
    totalFiles,
    messageMr: manifestIsPartial
      ? `फोटो अपडेट पूर्ण! (+${extractedCount} · एकूण ${mergedCount} फोटो / ${installedIdsSet.size} प्रजाती)`
      : `फोटो पॅक तयार! (${mergedCount} फोटो · ${installedIdsSet.size} प्रजातींसाठी ऑफलाईन तयार)`,
    messageHi: manifestIsPartial
      ? `फ़ोटो अपडेट पूरा हुआ! (+${extractedCount} · कुल ${mergedCount} फ़ोटो / ${installedIdsSet.size} प्रजातियाँ)`
      : `फ़ोटो पैक तैयार! (${mergedCount} फ़ोटो · ${installedIdsSet.size} प्रजातियों के लिए ऑफ़लाइन तैयार)`,
    messageEn: manifestIsPartial
      ? `Photos merged! (+${extractedCount} · ${mergedCount} photos across ${installedIdsSet.size} species)`
      : `Photo Pack ready! (${mergedCount} HD photos across ${installedIdsSet.size} species)`
  });

  return meta;
}

async function fetchDirectPhotoBytes(
  url: string
): Promise<{ bytes: Uint8Array; ext: 'jpg' | 'png' | 'webp'; base64?: string } | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;

  // 1. Native Android/iOS APK: use CapacitorHttp native stack (bypasses WebView CORS cleanly)
  if (isNativeFs()) {
    try {
      const resp = await CapacitorHttp.get({
        url,
        responseType: 'blob',
        connectTimeout: 12_000,
        readTimeout: 16_000,
        headers: {
          Accept: 'image/jpeg,image/webp,image/png,image/*;q=0.8'
        }
      });
      if (resp.status >= 200 && resp.status < 300 && typeof resp.data === 'string' && resp.data.length > 600) {
        const cleanB64 = resp.data.includes(',') ? resp.data.split(',')[1] : resp.data;
        const bytes = base64ToUint8Array(cleanB64);
        const ext = detectImageExtFromBytes(bytes);
        if (ext && bytes.byteLength >= 512 && bytes.byteLength <= 8 * 1024 * 1024) {
          return { bytes, ext, base64: cleanB64 };
        }
      }
    } catch {}

    // Direct WebView fetch fallback on Android
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (r.ok) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        const ext = detectImageExtFromBytes(bytes);
        if (ext && bytes.byteLength >= 512 && bytes.byteLength <= 8 * 1024 * 1024) {
          return { bytes, ext };
        }
      }
    } catch {}
    return null;
  }

  // 2. Web / Desktop: reuse cached blob first (0ms), then local preview proxy, then direct CORS
  try {
    const cached = await dbService.getOfflineImageBlob(url);
    if (cached && cached.size >= 512) {
      const bytes = new Uint8Array(await cached.arrayBuffer());
      const ext = detectImageExtFromBytes(bytes);
      if (ext) return { bytes, ext };
    }
  } catch {}

  if (!isStandaloneApkMode()) {
    try {
      const proxied = await fetch(`/api/offline-image-proxy?url=${encodeURIComponent(url)}`, {
        signal: AbortSignal.timeout(14_000)
      });
      if (proxied.ok) {
        const bytes = new Uint8Array(await proxied.arrayBuffer());
        const ext = detectImageExtFromBytes(bytes);
        if (ext && bytes.byteLength >= 512 && bytes.byteLength <= 8 * 1024 * 1024) {
          return { bytes, ext };
        }
      }
    } catch {}
  }

  try {
    const direct = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(12_000) });
    if (direct.ok) {
      const bytes = new Uint8Array(await direct.arrayBuffer());
      const ext = detectImageExtFromBytes(bytes);
      if (ext && bytes.byteLength >= 512 && bytes.byteLength <= 8 * 1024 * 1024) {
        return { bytes, ext };
      }
    }
  } catch {}

  return null;
}

/**
 * Automatic Zero-404 Fallback: when a GitHub Release ZIP URL returns HTTP 404 (e.g., private
 * repository or release asset not uploaded yet), directly downloads verified HD photos for every
 * species and saves them straight into the exact same species storage folders & lookup maps.
 */
async function downloadSpeciesPhotosDirectFallback(
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[] }
): Promise<InstalledPackMeta> {
  await initializeNativeFolders();
  const native = isNativeFs();
  const allTaxa =
    options?.speciesList && options.speciesList.length > 0
      ? options.speciesList
      : coreGrassSpecies;

  const prevMeta = readJsonStorage<InstalledPackMeta>(PHOTO_PACK_META_KEY, DEFAULT_META);
  const installedIdsSet = new Set<string>(readJsonStorage<string[]>(PHOTO_INSTALLED_IDS_KEY, []));
  const photoMap: Record<string, string> = {
    ...readJsonStorage<Record<string, string>>(PHOTO_INDEX_MAP_KEY, {})
  };
  const galleryMap: Record<string, OfflineBundledPhoto[]> = {
    ...readJsonStorage<Record<string, OfflineBundledPhoto[]>>(PHOTO_GALLERY_MAP_KEY, {})
  };

  const TARGET_PER_SPECIES = 5;

  // Skip species that already have 5+ bundled photos during partial update
  const targetTaxa = options?.isPartialUpdate
    ? allTaxa.filter((sp) => (galleryMap[sp.id.toLowerCase()]?.length || 0) < TARGET_PER_SPECIES)
    : allTaxa;

  const totalFiles = targetTaxa.length;
  if (totalFiles === 0) {
    const readyMeta: InstalledPackMeta = {
      ...prevMeta,
      installedCount: Math.max(prevMeta.installedCount, installedIdsSet.size),
      speciesCount: installedIdsSet.size,
      updatedAt: Date.now()
    };
    onProgress?.({
      phase: 'complete',
      percent: 100,
      processedFiles: 0,
      totalFiles: 0,
      messageMr: `सर्व ${installedIdsSet.size} प्रजातींचे फोटो आधीपासून जतन आहेत!`,
      messageHi: `सभी ${installedIdsSet.size} प्रजातियों के फ़ोटो पहले से सहेजे गए हैं!`,
      messageEn: `All ${installedIdsSet.size} species photos are already installed!`
    });
    return readyMeta;
  }

  let extraCurated: Record<string, { photoUrl?: string }> = {};
  try {
    const res = await fetch('./all_curated_photos.json', { cache: 'no-store' });
    if (res.ok) {
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object') extraCurated = parsed;
    }
  } catch {}

  let processed = 0;
  let savedImagesNow = 0;
  let savedBytes = 0;
  let cursor = 0;

  const persistCheckpoint = () => {
    writeJsonStorage(PHOTO_INDEX_MAP_KEY, photoMap);
    writeJsonStorage(PHOTO_GALLERY_MAP_KEY, galleryMap);
    writeJsonStorage(PHOTO_INSTALLED_IDS_KEY, Array.from(installedIdsSet));
    const totalGalleryPhotos = Object.values(galleryMap).reduce((sum, list) => sum + list.length, 0);
    const currentMeta: InstalledPackMeta = {
      installedCount: Math.max(totalGalleryPhotos, installedIdsSet.size),
      speciesCount: installedIdsSet.size,
      totalBytes: options?.isPartialUpdate
        ? prevMeta.totalBytes + savedBytes
        : Math.max(prevMeta.totalBytes, savedBytes),
      updatedAt: Date.now(),
      sourceUrl: 'direct://verified-botanical-hd-pack'
    };
    writeJsonStorage(PHOTO_PACK_META_KEY, currentMeta);
  };

  const worker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= totalFiles) break;

      const sp = targetTaxa[idx];
      const safeId = sp.id.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
      const curated = getCuratedPhotoForSpecies(sp.id, sp.scientificName) || curatedSpeciesPhotos[sp.id];
      const gallery = getCuratedPhotoGalleryForSpecies(sp.id, sp.scientificName);
      const jsonHit = extraCurated[sp.id]?.photoUrl;

      const seeds: Array<{
        url: string;
        source?: string;
        photographer?: string;
        license?: string;
        caption?: string;
      }> = [];
      if (curated?.photoUrl) {
        seeds.push({
          url: curated.photoUrl,
          source: curated.source,
          photographer: curated.photographer,
          license: curated.license,
          caption: curated.caption
        });
      }
      if (sp.defaultPhotoUrl) {
        seeds.push({ url: sp.defaultPhotoUrl, source: sp.photoAttribution?.source });
      }
      if (jsonHit) seeds.push({ url: jsonHit });
      for (const g of gallery) {
        if (g.photoUrl) {
          seeds.push({
            url: g.photoUrl,
            source: g.source,
            photographer: g.photographer,
            license: g.license,
            caption: g.caption
          });
        }
      }

      const candidates = await fetchMultiSourceCandidatesForSpecies({
        speciesId: sp.id,
        scientificName: sp.scientificName,
        plantType: sp.plantType,
        minPhotos: TARGET_PER_SPECIES,
        desiredCandidates: TARGET_PER_SPECIES + 5,
        seedUrls: seeds,
        isBlockedUrl: (u) => dbService.isBadOrBrokenImageUrl(u, sp.id),
        timeoutMs: 12_000
      });

      const keyVariants = buildSpeciesKeyVariants(sp.id);
      let savedForSpecies = 0;

      for (const cand of candidates) {
        if (savedForSpecies >= TARGET_PER_SPECIES) break;
        const fetched = await fetchDirectPhotoBytes(cand.url);
        if (!fetched || fetched.bytes.byteLength < 5_000) continue;

        savedForSpecies += 1;
        const photoIndex = savedForSpecies;

        if (native) {
          const targetPath = `${NATIVE_IMAGES_DIR}/${safeId}/${photoIndex}.${fetched.ext}`;
          await Filesystem.writeFile({
            path: targetPath,
            directory: Directory.Data,
            data: fetched.base64 || uint8ArrayToBase64(fetched.bytes),
            recursive: true
          });
          const uriRes = await Filesystem.getUri({
            path: targetPath,
            directory: Directory.Data
          });
          const webviewSrc = Capacitor.convertFileSrc(uriRes.uri);
          if (webviewSrc) {
            upsertSpeciesGalleryEntry(galleryMap, sp.id, keyVariants, {
              index: photoIndex,
              src: webviewSrc,
              sourceUrl: cand.url,
              source: cand.source,
              photographer: cand.photographer,
              license: cand.license,
              angleTag: cand.angleTag
            });
            if (photoIndex === 1) {
              for (const variant of keyVariants) {
                photoMap[variant] = webviewSrc;
                photoSrcBySpeciesId.set(variant, webviewSrc);
              }
            }
          }
        } else {
          const mime =
            fetched.ext === 'png'
              ? 'image/png'
              : fetched.ext === 'webp'
              ? 'image/webp'
              : 'image/jpeg';
          const blob = new Blob([fetched.bytes.slice().buffer], { type: mime });
          const slotKey = `native-photo://${safeId}/${photoIndex}`;
          await dbService.saveOfflineImageBlob(slotKey, blob);
          await dbService.saveOfflineImageBlob(cand.url, blob).catch(() => {});
          if (photoIndex === 1) {
            const primaryKey = `native-photo://${sp.id.toLowerCase()}`;
            await dbService.saveOfflineImageBlob(primaryKey, blob);
            const objUrl = URL.createObjectURL(blob);
            for (const variant of keyVariants) {
              photoMap[variant] = primaryKey;
              photoSrcBySpeciesId.set(variant, objUrl);
            }
          }
          upsertSpeciesGalleryEntry(galleryMap, sp.id, keyVariants, {
            index: photoIndex,
            src: slotKey,
            sourceUrl: cand.url,
            source: cand.source,
            photographer: cand.photographer,
            license: cand.license,
            angleTag: cand.angleTag
          });
        }

        const canonicalLower = sp.id.toLowerCase();
        installedIdsSet.add(canonicalLower);
        savedBytes += fetched.bytes.byteLength;
        savedImagesNow += 1;
      }

      processed += 1;
      if (processed % 8 === 0) {
        persistCheckpoint();
      }

      const pct = Math.min(99, Math.max(5, Math.round((processed / totalFiles) * 98)));
      onProgress?.({
        phase: 'extracting',
        percent: pct,
        processedFiles: processed,
        totalFiles,
        currentFile: sp.marathiName,
        messageMr: `प्रजाती ${processed}/${totalFiles} — ${savedForSpecies}/${TARGET_PER_SPECIES} HD फोटो जतन (${sp.marathiName})`,
        messageHi: `प्रजाति ${processed}/${totalFiles} — ${savedForSpecies}/${TARGET_PER_SPECIES} HD फ़ोटो सहेजे (${sp.marathiName})`,
        messageEn: `Packing species ${processed}/${totalFiles} — ${savedForSpecies}/${TARGET_PER_SPECIES} images saved`
      });
    }
  };

  const workers = Math.min(3, Math.max(1, totalFiles));
  await Promise.all(Array.from({ length: workers }, () => worker()));

  if (savedImagesNow === 0 && installedIdsSet.size === 0) {
    throw new Error('Could not download photos. Check your internet connection and try again.');
  }

  persistCheckpoint();
  try {
    localStorage.setItem('grass_field_offline_downloaded_v3', 'true');
  } catch {}
  dispatchMediaUpdated('photos');

  const finalMeta = readJsonStorage<InstalledPackMeta>(PHOTO_PACK_META_KEY, DEFAULT_META);
  onProgress?.({
    phase: 'complete',
    percent: 100,
    processedFiles: savedImagesNow,
    totalFiles,
    messageMr: `फोटो पॅक तयार! (${finalMeta.installedCount} फोटो · ${installedIdsSet.size} प्रजातींसाठी ऑफलाईन तयार)`,
    messageHi: `फ़ोटो पैक तैयार! (${finalMeta.installedCount} फ़ोटो · ${installedIdsSet.size} प्रजातियों के लिए ऑफ़लाइन तैयार)`,
    messageEn: `Photo Pack ready! (${finalMeta.installedCount} HD photos across ${installedIdsSet.size} species)`
  });

  return finalMeta;
}

/**
 * Downloads and SEQUENTIALLY extracts the HD Species Photo Pack ZIP into:
 *  - Native Android: Directory.Data -> GrassFieldNotebook/species_images/<species_id>.jpg
 *  - Web/PWA: IndexedDB offline image blob store keyed by `native-photo://<species_id>`
 *
 * If the remote Release ZIP returns HTTP 404 (e.g., private GitHub repo or unpublished release),
 * automatically checks the local saved ZIP vault and then falls back seamlessly to direct verified
 * HD species photo sync so users never hit an HTTP 404 dead-end.
 */
export async function downloadAndExtractPhotoZip(
  zipUrl: string,
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[] }
): Promise<InstalledPackMeta> {
  await initializeNativeFolders();

  onProgress?.({
    phase: 'downloading',
    percent: 4,
    processedFiles: 0,
    totalFiles: 0,
    messageMr: options?.isPartialUpdate ? 'फोटो अपडेट पॅक डाउनलोड होत आहे...' : 'फोटो पॅक डाउनलोड होत आहे...',
    messageHi: options?.isPartialUpdate ? 'फ़ोटो अपडेट पैक डाउनलोड हो रहा है...' : 'फ़ोटो पैक डाउनलोड हो रहा है...',
    messageEn: options?.isPartialUpdate ? 'Downloading Photo Update...' : 'Downloading Photo Pack...'
  });

  try {
    // Fast zero-RAM native Java streaming ZIP download & extraction on Android APK
    if (isNativeFs() && hasNativeStreamingZipExtractor() && /^https:\/\//i.test(zipUrl)) {
      try {
        const nativeRes = await downloadAndExtractZipOnAndroid(
          zipUrl,
          'species_images',
          'photos',
          (pct, detail) => {
            onProgress?.({
              phase: pct < 52 ? 'downloading' : 'extracting',
              percent: Math.min(98, Math.max(4, pct)),
              processedFiles: 0,
              totalFiles: 0,
              messageMr:
                pct < 52
                  ? `फोटो पॅक डाउनलोड होत आहे (${pct}%)...`
                  : `फोटो प्रजातींशी जोडले जात आहेत (${pct}%)...`,
              messageHi:
                pct < 52
                  ? `फ़ोटो पैक डाउनलोड हो रहा है (${pct}%)...`
                  : `फ़ोटो प्रजातियों से जोड़े जा रहे हैं (${pct}%)...`,
              messageEn: detail || `Installing Photo Pack (${pct}%)...`
            });
          }
        );
        return await indexNativeExtractedPhotoPack(nativeRes, zipUrl, onProgress, options);
      } catch (nativeErr) {
        const msg = nativeErr instanceof Error ? nativeErr.message : '';
        if (/HTTP 404|valid ZIP/i.test(msg)) {
          throw nativeErr;
        }
      }
    }

    const arrayBuffer = await fetchZipWithProgress(zipUrl, (dlPct) => {
      onProgress?.({
        phase: 'downloading',
        percent: dlPct,
        processedFiles: 0,
        totalFiles: 0,
        messageMr: options?.isPartialUpdate
          ? `फोटो अपडेट डाउनलोड होत आहे (${dlPct}%)...`
          : `फोटो पॅक डाउनलोड होत आहे (${dlPct}%)...`,
        messageHi: options?.isPartialUpdate
          ? `फ़ोटो अपडेट डाउनलोड हो रहा है (${dlPct}%)...`
          : `फ़ोटो पैक डाउनलोड हो रहा है (${dlPct}%)...`,
        messageEn: options?.isPartialUpdate
          ? `Downloading Photo Update (${dlPct}%)...`
          : `Downloading Photo Pack (${dlPct}%)...`
      });
    });

    assertValidZipBuffer(arrayBuffer, zipUrl);
    return await extractPhotoZipBuffer(arrayBuffer, zipUrl, onProgress, options);
  } catch (zipErr) {
    // 1. On Web/Desktop, if the admin already exported & saved a Photo ZIP in the in-app vault, extract it instantly
    if (!isNativeFs()) {
      try {
        const vaultSlot = options?.isPartialUpdate ? 'photos_update' : 'photos_full';
        const savedRec =
          (await getSavedExportedZip(vaultSlot)) ||
          (options?.isPartialUpdate ? null : await getSavedExportedZip('photos_update'));
        if (savedRec?.blob && savedRec.blob.size > 100) {
          onProgress?.({
            phase: 'extracting',
            percent: 50,
            processedFiles: 0,
            totalFiles: savedRec.fileCount,
            messageMr: 'अ‍ॅपमधील जतन केलेला फोटो ZIP काढला जात आहे...',
            messageHi: 'ऐप में सहेजा गया फ़ोटो ZIP निकाला जा रहा है...',
            messageEn: 'Extracting saved in-app Photo ZIP...'
          });
          const ab = await savedRec.blob.arrayBuffer();
          return await extractPhotoZipBuffer(ab, `vault://${savedRec.filename}`, onProgress, options);
        }
      } catch {}
    }

    // 2. Seamless Direct HD Photo Sync fallback (works in standalone Android APK & Web without 404!)
    const errMsg = zipErr instanceof Error ? zipErr.message : String(zipErr || '');
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
      throw zipErr;
    }

    onProgress?.({
      phase: 'downloading',
      percent: 8,
      processedFiles: 0,
      totalFiles: options?.speciesList?.length || coreGrassSpecies.length,
      messageMr: 'थेट HD फोटो डाउनलोड सुरू होत आहे (स्वयंचलित)...',
      messageHi: 'सीधे HD फ़ोटो डाउनलोड शुरू हो रहा है (स्वचालित)...',
      messageEn:
        /404|not a valid ZIP/i.test(errMsg)
          ? 'Release ZIP unavailable — switching to direct HD species photo download...'
          : 'Switching to direct HD species photo download...'
    });

    return await downloadSpeciesPhotosDirectFallback(onProgress, options);
  }
}

/**
 * Imports and auto-extracts a local ZIP file (Audio, Photo, or Combined pack) picked from device storage
 * straight into the APK folders and targeted species maps.
 * Smartly auto-detects ZIP contents so choosing a photo/audio/combined ZIP never fails unnecessarily.
 */
export async function importLocalMediaZipFile(
  file: File,
  kind: 'audio' | 'photos',
  onProgress?: (progress: PackDownloadProgress) => void,
  speciesList?: GrassSpecies[]
): Promise<InstalledPackMeta> {
  onProgress?.({
    phase: 'downloading',
    percent: 20,
    processedFiles: 0,
    totalFiles: 0,
    messageMr: `${file.name} वाचत आहे...`,
    messageHi: `${file.name} पढ़ा जा रहा है...`,
    messageEn: `Reading ${file.name}...`
  });

  const buf = await file.arrayBuffer();
  assertValidZipBuffer(buf, file.name);

  // Inspect ZIP entries so combined packs or cross-picked ZIPs work seamlessly
  const zip = await JSZip.loadAsync(buf);
  const allEntries = Object.values(zip.files).filter(
    (entry) => !entry.dir && !entry.name.startsWith('__MACOSX/')
  );
  const hasAudio = allEntries.some((entry) => /\.(wav|pcm|mp3|ogg|m4a)$/i.test(entry.name));
  const hasPhotos = allEntries.some((entry) => /\.(jpg|jpeg|png|webp)$/i.test(entry.name));

  if (!hasAudio && !hasPhotos) {
    throw new Error('ZIP archive contains no supported audio (.wav/.pcm) or image (.jpg/.png/.webp) files.');
  }

  const sourceLabel = `local://${file.name}`;
  if (hasAudio && hasPhotos) {
    const audioMeta = await extractAudioZipBuffer(
      buf,
      sourceLabel,
      kind === 'audio' ? onProgress : undefined,
      { speciesList }
    );
    const photoMeta = await extractPhotoZipBuffer(
      buf,
      sourceLabel,
      kind === 'photos' ? onProgress : undefined,
      { speciesList }
    );
    return kind === 'audio' ? audioMeta : photoMeta;
  }

  if (hasAudio) {
    return extractAudioZipBuffer(buf, sourceLabel, onProgress, { speciesList });
  }
  return extractPhotoZipBuffer(buf, sourceLabel, onProgress, { speciesList });
}

/**
 * Synchronous 0ms check for whether an extracted native audio file exists in the hydrated index.
 */
export function hasNativeAudioFileSync(speciesId: string, lang: Language): boolean {
  if (!speciesId || !isNativeFs()) return false;
  if (audioPathByKey.size === 0) return false;
  const variants = buildSpeciesKeyVariants(speciesId);
  for (const v of variants) {
    const indexedLang = audioPathByKey.get(`${v}::${lang}`);
    if (indexedLang && !indexedLang.startsWith('idb://')) return true;
    if (lang === 'mr') {
      const indexedBase = audioPathByKey.get(v);
      if (indexedBase && !indexedBase.startsWith('idb://')) return true;
    }
  }
  return false;
}

/**
 * Reads an extracted native audio file from `GrassFieldNotebook/ai_audio/<species_id>.wav`
 * (or language-suffixed `<species_id>_hi.wav` / `<species_id>_en.wav`) and returns its raw Uint8Array bytes.
 * Enforces STRICT language isolation: Hindi/English NEVER fall back to Marathi audio.
 */
export async function readNativeAudioFileBytes(
  speciesId: string,
  lang: Language
): Promise<Uint8Array | null> {
  if (!speciesId) return null;
  if (!isNativeFs()) return null;

  const variants = buildSpeciesKeyVariants(speciesId);
  const indexedPaths: string[] = [];

  for (const v of variants) {
    const indexedLang = audioPathByKey.get(`${v}::${lang}`);
    if (indexedLang && !indexedLang.startsWith('idb://')) indexedPaths.push(indexedLang);
    if (lang === 'mr') {
      const indexedBase = audioPathByKey.get(v);
      if (indexedBase && !indexedBase.startsWith('idb://')) indexedPaths.push(indexedBase);
    }
  }

  // Fast 0ms exit when folders were already scanned and no native audio files exist at all
  if (indexedPaths.length === 0 && foldersInitialized && audioPathByKey.size === 0) {
    return null;
  }

  const candidatePaths: string[] = [...indexedPaths];

  if (indexedPaths.length === 0) {
    for (const v of variants) {
      if (lang === 'mr') {
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}.m4a`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_mr.m4a`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}.mp3`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_mr.mp3`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}.wav`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_mr.wav`);
      } else {
        // Strict language isolation: never read unsuffixed Marathi audio for Hindi or English
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_${lang}.m4a`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_${lang}.mp3`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_${lang}.wav`);
      }
    }
  }

  const uniquePaths = Array.from(new Set(candidatePaths));
  for (const relPath of uniquePaths) {
    try {
      const res = await Filesystem.readFile({
        path: relPath,
        directory: Directory.Data
      });
      if (typeof res.data === 'string' && res.data.length > 64) {
        return base64ToUint8Array(res.data);
      }
    } catch {
      // Try next candidate path
    }
  }
  return null;
}

/**
 * Resolves an extracted native audio file (`GrassFieldNotebook/ai_audio/<species_id>.mp3|.wav`)
 * to a Capacitor WebView-safe HTTPS URL via `Capacitor.convertFileSrc()`, avoiding blocked
 * `file://` and memory-heavy `blob:` URLs on older Android WebViews (e.g., Samsung SM-T220).
 */
export async function getNativeAudioWebViewSrc(
  speciesId: string,
  lang: Language
): Promise<{ src: string; mime: string } | null> {
  if (!speciesId || !isNativeFs()) return null;

  const variants = buildSpeciesKeyVariants(speciesId);
  const indexedPaths: string[] = [];

  for (const v of variants) {
    const indexedLang = audioPathByKey.get(`${v}::${lang}`);
    if (indexedLang && !indexedLang.startsWith('idb://')) indexedPaths.push(indexedLang);
    if (lang === 'mr') {
      const indexedBase = audioPathByKey.get(v);
      if (indexedBase && !indexedBase.startsWith('idb://')) indexedPaths.push(indexedBase);
    }
  }

  if (indexedPaths.length === 0 && foldersInitialized && audioPathByKey.size === 0) {
    return null;
  }

  const candidatePaths: string[] = [...indexedPaths];
  if (indexedPaths.length === 0) {
    for (const v of variants) {
      if (lang === 'mr') {
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}.m4a`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_mr.m4a`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}.mp3`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_mr.mp3`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}.wav`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_mr.wav`);
      } else {
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_${lang}.m4a`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_${lang}.mp3`);
        candidatePaths.push(`${NATIVE_AUDIO_DIR}/${v}_${lang}.wav`);
      }
    }
  }

  const uniquePaths = Array.from(new Set(candidatePaths));
  for (const relPath of uniquePaths) {
    try {
      // Confirm file exists first via stat() so convertFileSrc never returns a dangling path
      const info = await Filesystem.stat({
        path: relPath,
        directory: Directory.Data
      });
      if (!info || (typeof info.size === 'number' && info.size < 200)) continue;
      const uriRes = await Filesystem.getUri({
        path: relPath,
        directory: Directory.Data
      });
      if (uriRes?.uri) {
        const lower = relPath.toLowerCase();
        const mime = lower.endsWith('.mp3')
          ? 'audio/mpeg'
          : lower.endsWith('.m4a')
          ? 'audio/mp4'
          : lower.endsWith('.ogg')
          ? 'audio/ogg'
          : 'audio/wav';
        return {
          src: Capacitor.convertFileSrc(uriRes.uri),
          mime
        };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Returns ALL bundled offline photos (1..5+) for a species from the hydrated multi-photo index
 * (synchronous fast path — works both on Native Android Capacitor and Web/PWA).
 */
export function getOfflinePhotosForSpeciesSync(speciesId?: string): OfflineBundledPhoto[] {
  if (!speciesId) return [];
  for (const key of buildSpeciesKeyVariants(speciesId)) {
    const list = photoGalleryBySpeciesId.get(key);
    if (list && list.length > 0) {
      return list;
    }
  }
  const single = resolveNativePhotoSrcSync(speciesId);
  if (single) {
    return [{ index: 1, src: single }];
  }
  return [];
}

/**
 * Async resolver returning ALL bundled offline photos (1..5+) for a species:
 *  - On Native Android: reads `GrassFieldNotebook/species_images/<species_id>/1.jpg..5.jpg` if not yet cached
 *  - On Web/PWA: hydrates `native-photo://<species_id>/<index>` blobs into ready ObjectURLs via IndexedDB
 */
export async function resolveOfflinePhotosForSpeciesAsync(
  speciesId?: string
): Promise<OfflineBundledPhoto[]> {
  if (!speciesId) return [];
  const variants = buildSpeciesKeyVariants(speciesId);
  let entries = getOfflinePhotosForSpeciesSync(speciesId);

  if (entries.length === 0 && isNativeFs()) {
    const discovered: OfflineBundledPhoto[] = [];
    for (const key of variants) {
      try {
        const subDir = await Filesystem.readdir({
          path: `${NATIVE_IMAGES_DIR}/${key}`,
          directory: Directory.Data
        });
        for (const subEntry of subDir.files || []) {
          const subName = typeof subEntry === 'string' ? subEntry : subEntry.name;
          if (!subName || !/\.(jpg|jpeg|png|webp)$/i.test(subName)) continue;
          const numMatch = subName.match(/^(\d+)\./);
          const photoIndex = numMatch ? Math.max(1, Number.parseInt(numMatch[1], 10)) : discovered.length + 1;
          const uriRes = await Filesystem.getUri({
            path: `${NATIVE_IMAGES_DIR}/${key}/${subName}`,
            directory: Directory.Data
          });
          const src = Capacitor.convertFileSrc(uriRes.uri);
          if (src) discovered.push({ index: photoIndex, src });
        }
        if (discovered.length > 0) break;
      } catch {}
    }
    if (discovered.length > 0) {
      discovered.sort((a, b) => a.index - b.index);
      for (const v of variants) {
        photoGalleryBySpeciesId.set(v, discovered);
      }
      entries = discovered;
    }
  }

  if (entries.length === 0) {
    const singleAsync = await resolveNativePhotoSrcAsync(speciesId);
    if (singleAsync) {
      return [{ index: 1, src: singleAsync }];
    }
    return [];
  }

  if (isNativeFs()) {
    return entries;
  }

  // Web/PWA: resolve `native-photo://` keys to cached Blob ObjectURLs when available
  const resolved: OfflineBundledPhoto[] = [];
  for (const item of entries) {
    if (item.src.startsWith('native-photo://')) {
      const objUrl =
        dbService.getCachedObjectUrlSync(item.src) ||
        (await dbService.getOfflineImageObjectUrl(item.src).catch(() => null));
      resolved.push({
        ...item,
        src: objUrl || item.src
      });
    } else {
      resolved.push(item);
    }
  }
  return resolved;
}

/**
 * Resolves a playable WebView src URL for an extracted native HD species photo (synchronous fast path).
 */
export function resolveNativePhotoSrcSync(speciesId?: string): string | null {
  if (!speciesId) return null;
  for (const key of buildSpeciesKeyVariants(speciesId)) {
    const hit = photoSrcBySpeciesId.get(key);
    if (!hit) continue;
    if (hit.startsWith('native-photo://')) {
      const url = dbService.getCachedObjectUrlSync(hit);
      if (url) return url;
    } else {
      return hit;
    }
  }
  return null;
}

/**
 * Async resolver for extracted HD photo (native Filesystem URI or IndexedDB blob fallback).
 */
export async function resolveNativePhotoSrcAsync(speciesId?: string): Promise<string | null> {
  if (!speciesId) return null;
  const variants = buildSpeciesKeyVariants(speciesId);

  const syncHit = resolveNativePhotoSrcSync(speciesId);
  if (syncHit) return syncHit;

  if (isNativeFs()) {
    for (const key of variants) {
      // Check new multi-photo folder first (`species_images/<id>/1.jpg`), then legacy flat file (`species_images/<id>.jpg`)
      const candidatePaths = [
        `${NATIVE_IMAGES_DIR}/${key}/1.jpg`,
        `${NATIVE_IMAGES_DIR}/${key}/1.webp`,
        `${NATIVE_IMAGES_DIR}/${key}/1.png`,
        `${NATIVE_IMAGES_DIR}/${key}.jpg`,
        `${NATIVE_IMAGES_DIR}/${key}.jpeg`,
        `${NATIVE_IMAGES_DIR}/${key}.png`,
        `${NATIVE_IMAGES_DIR}/${key}.webp`
      ];
      for (const candidatePath of candidatePaths) {
        try {
          await Filesystem.stat({ path: candidatePath, directory: Directory.Data });
          const uriRes = await Filesystem.getUri({ path: candidatePath, directory: Directory.Data });
          const src = Capacitor.convertFileSrc(uriRes.uri);
          if (src) {
            for (const v of variants) {
              photoSrcBySpeciesId.set(v, src);
            }
            return src;
          }
        } catch {}
      }
    }
    return null;
  }

  // Web fallback: check IndexedDB for extracted ZIP photo blob (check stored key mapping first, then variants)
  const storedKeys = new Set<string>();
  for (const key of variants) {
    const mapped = photoSrcBySpeciesId.get(key);
    if (mapped && mapped.startsWith('native-photo://')) {
      storedKeys.add(mapped);
    }
    storedKeys.add(`native-photo://${key}/1`);
    storedKeys.add(`native-photo://${key}`);
  }

  for (const blobKey of storedKeys) {
    const blobUrl = await dbService.getOfflineImageObjectUrl(blobKey).catch(() => null);
    if (blobUrl) {
      for (const v of variants) {
        photoSrcBySpeciesId.set(v, blobUrl);
      }
      return blobUrl;
    }
  }
  return null;
}

/**
 * Resolves a bundled static media image in `public/bundled-media/images/<species_id>.jpg`
 * (checked cleanly without noisy errors).
 */
const bundledImageChecked = new Map<string, string | null>();
export async function resolveBundledStaticPhoto(speciesId?: string): Promise<string | null> {
  if (!speciesId) return null;
  const key = speciesId.trim().toLowerCase();
  if (bundledImageChecked.has(key)) {
    return bundledImageChecked.get(key) || null;
  }
  const url = `./bundled-media/images/${key}.jpg`;
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.startsWith('image/')) {
      bundledImageChecked.set(key, url);
      return url;
    }
  } catch {}
  bundledImageChecked.set(key, null);
  return null;
}

/**
 * Persists a single species Kore WAV clip directly into GrassFieldNotebook/ai_audio/
 * on native Android (used when cloud community Kore audio is downloaded for a newly added species).
 */
export async function saveNativeAudioWavForSpecies(
  speciesId: string,
  lang: Language,
  pcmOrWavBytes: Uint8Array,
  sampleRate: number = 24000
): Promise<boolean> {
  if (!speciesId || pcmOrWavBytes.byteLength < 200) return false;
  if (!isNativeFs()) return false;
  try {
    await initializeNativeFolders();
    const safeId = speciesId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const fileName = lang === 'mr' ? `${safeId}.wav` : `${safeId}_${lang}.wav`;
    const wavBytes = pcm16ToWavBytes(pcmOrWavBytes, sampleRate);
    const targetPath = `${NATIVE_AUDIO_DIR}/${fileName}`;

    await Filesystem.writeFile({
      path: targetPath,
      directory: Directory.Data,
      data: uint8ArrayToBase64(wavBytes),
      recursive: true
    });

    const audioMap: Record<string, string> = {
      ...readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {})
    };
    const stemKey = fileName.replace(/\.[^.]+$/, '').toLowerCase();
    audioMap[stemKey] = targetPath;
    audioPathByKey.set(stemKey, targetPath);
    for (const variant of buildSpeciesKeyVariants(speciesId)) {
      audioMap[`${variant}::${lang}`] = targetPath;
      audioPathByKey.set(`${variant}::${lang}`, targetPath);
      if (lang === 'mr') {
        audioMap[variant] = targetPath;
        audioPathByKey.set(variant, targetPath);
      }
    }
    writeJsonStorage(AUDIO_INDEX_MAP_KEY, audioMap);

    const installedKeysSet = new Set<string>(readJsonStorage<string[]>(AUDIO_INSTALLED_KEYS_KEY, []));
    const uniqueKey = `${safeId}::${lang}`;
    if (!installedKeysSet.has(uniqueKey)) {
      installedKeysSet.add(uniqueKey);
      writeJsonStorage(AUDIO_INSTALLED_KEYS_KEY, Array.from(installedKeysSet));
      const prevMeta = readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META);
      writeJsonStorage(AUDIO_PACK_META_KEY, {
        ...prevMeta,
        installedCount: Math.max(prevMeta.installedCount + 1, installedKeysSet.size),
        totalBytes: prevMeta.totalBytes + wavBytes.byteLength,
        updatedAt: Date.now()
      });
      dispatchMediaUpdated('audio');
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Saves a field note JSON file silently into GrassFieldNotebook/field_notes/ on native Android.
 */
export async function writeNativeFieldNoteFile(filename: string, content: string): Promise<boolean> {
  if (!isNativeFs()) return false;
  try {
    await initializeNativeFolders();
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const bytes = new TextEncoder().encode(content);
    await Filesystem.writeFile({
      path: `${NATIVE_NOTES_DIR}/${safeName}`,
      directory: Directory.Data,
      data: uint8ArrayToBase64(bytes),
      recursive: true
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Deletes installed offline Voice Pack files (either for a single language 'mr' | 'hi' | 'en'
 * or ALL downloaded voice packs when `lang` is omitted) from Native Android storage,
 * IndexedDB Offline Voice Vault, and localStorage index maps.
 */
export async function deleteInstalledAudioPack(
  lang?: Language
): Promise<{ removedFiles: number; remainingCount: number }> {
  let removedFiles = 0;
  const native = isNativeFs();
  const prevKeys = readJsonStorage<string[]>(AUDIO_INSTALLED_KEYS_KEY, []);
  const prevMap = readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {});
  const prevMeta = readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META);

  if (!lang) {
    // Delete ALL extracted voice pack files
    if (native) {
      try {
        await Filesystem.rmdir({
          path: NATIVE_AUDIO_DIR,
          directory: Directory.Data,
          recursive: true
        });
      } catch {}
      try {
        await Filesystem.mkdir({
          path: NATIVE_AUDIO_DIR,
          directory: Directory.Data,
          recursive: true
        });
      } catch {}
    }
    removedFiles = Math.max(prevKeys.length, await deleteOfflineVoiceClips().catch(() => 0));
    audioPathByKey.clear();
    writeJsonStorage(AUDIO_INDEX_MAP_KEY, {});
    writeJsonStorage(AUDIO_INSTALLED_KEYS_KEY, []);
    writeJsonStorage(AUDIO_PACK_META_KEY, { ...DEFAULT_META });
    for (const slot of ['audio_mr', 'audio_hi', 'audio_en', 'audio_full', 'audio_update'] as const) {
      await deleteSavedExportedZip(slot).catch(() => {});
    }
    dispatchMediaUpdated('audio');
    return { removedFiles, remainingCount: 0 };
  }

  // Delete ONLY the chosen language ('mr' | 'hi' | 'en')
  const remainingKeys: string[] = [];
  for (const key of prevKeys) {
    if (key.endsWith(`::${lang}`)) {
      removedFiles += 1;
    } else {
      remainingKeys.push(key);
    }
  }

  if (native) {
    try {
      const listing = await Filesystem.readdir({
        path: NATIVE_AUDIO_DIR,
        directory: Directory.Data
      });
      for (const fileInfo of listing.files || []) {
        const name = typeof fileInfo === 'string' ? fileInfo : fileInfo.name;
        if (!name) continue;
        const lower = name.toLowerCase();
        const isTargetLang =
          lang === 'hi'
            ? /_hi\.(mp3|ogg|m4a|wav|pcm)$/i.test(lower)
            : lang === 'en'
            ? /_en\.(mp3|ogg|m4a|wav|pcm)$/i.test(lower)
            : !/_(hi|en)\.(mp3|ogg|m4a|wav|pcm)$/i.test(lower);
        if (isTargetLang) {
          try {
            await Filesystem.deleteFile({
              path: `${NATIVE_AUDIO_DIR}/${name}`,
              directory: Directory.Data
            });
          } catch {}
        }
      }
    } catch {}
  }

  const idbRemoved = await deleteOfflineVoiceClips(lang).catch(() => 0);
  removedFiles = Math.max(removedFiles, idbRemoved);

  const nextMap: Record<string, string> = {};
  audioPathByKey.clear();
  for (const [k, v] of Object.entries(prevMap)) {
    const isTargetKey =
      k.endsWith(`::${lang}`) ||
      (lang === 'mr' && !k.includes('::') && !k.endsWith('_hi') && !k.endsWith('_en')) ||
      (lang === 'hi' && k.endsWith('_hi')) ||
      (lang === 'en' && k.endsWith('_en'));
    if (!isTargetKey) {
      nextMap[k] = v;
      audioPathByKey.set(k, v);
    }
  }
  writeJsonStorage(AUDIO_INDEX_MAP_KEY, nextMap);
  writeJsonStorage(AUDIO_INSTALLED_KEYS_KEY, remainingKeys);

  const ratio =
    prevKeys.length > 0 ? remainingKeys.length / prevKeys.length : 0;
  const nextMeta: InstalledPackMeta =
    remainingKeys.length === 0
      ? { ...DEFAULT_META }
      : {
          ...prevMeta,
          installedCount: remainingKeys.length,
          totalBytes: Math.round(prevMeta.totalBytes * ratio),
          updatedAt: Date.now()
        };
  writeJsonStorage(AUDIO_PACK_META_KEY, nextMeta);

  const slot = lang === 'hi' ? 'audio_hi' : lang === 'en' ? 'audio_en' : 'audio_mr';
  await deleteSavedExportedZip(slot).catch(() => {});
  if (remainingKeys.length === 0) {
    await deleteSavedExportedZip('audio_full').catch(() => {});
    await deleteSavedExportedZip('audio_update').catch(() => {});
  }

  dispatchMediaUpdated('audio');
  return { removedFiles, remainingCount: remainingKeys.length };
}

/**
 * Deletes the installed HD Photos Pack from Native Android storage (`GrassFieldNotebook/species_images/`),
 * IndexedDB offline image blobs, saved photo ZIP vault slots, and localStorage index maps.
 */
export async function deleteInstalledPhotoPack(): Promise<{ removedFiles: number }> {
  const prevIds = readJsonStorage<string[]>(PHOTO_INSTALLED_IDS_KEY, []);
  const prevMeta = readJsonStorage<InstalledPackMeta>(PHOTO_PACK_META_KEY, DEFAULT_META);
  const removedFiles = Math.max(prevIds.length, prevMeta.installedCount);

  if (isNativeFs()) {
    try {
      await Filesystem.rmdir({
        path: NATIVE_IMAGES_DIR,
        directory: Directory.Data,
        recursive: true
      });
    } catch {}
    try {
      await Filesystem.mkdir({
        path: NATIVE_IMAGES_DIR,
        directory: Directory.Data,
        recursive: true
      });
    } catch {}
  }

  await dbService.clearOfflineImageBlobs().catch(() => {});
  photoSrcBySpeciesId.clear();
  photoGalleryBySpeciesId.clear();
  writeJsonStorage(PHOTO_INDEX_MAP_KEY, {});
  writeJsonStorage(PHOTO_GALLERY_MAP_KEY, {});
  writeJsonStorage(PHOTO_INSTALLED_IDS_KEY, []);
  writeJsonStorage(PHOTO_PACK_META_KEY, { ...DEFAULT_META });
  try {
    localStorage.removeItem('grass_field_offline_downloaded_v3');
  } catch {}
  await deleteSavedExportedZip('photos_full').catch(() => {});
  await deleteSavedExportedZip('photos_update').catch(() => {});

  dispatchMediaUpdated('photos');
  return { removedFiles };
}

/**
 * One-tap wipe of ALL downloaded offline ZIP packs (Voice Packs + HD Photos Pack).
 */
export async function deleteAllInstalledMediaPacks(): Promise<{
  removedAudio: number;
  removedPhotos: number;
}> {
  const [audioRes, photoRes] = await Promise.all([
    deleteInstalledAudioPack(),
    deleteInstalledPhotoPack()
  ]);
  return {
    removedAudio: audioRes.removedFiles,
    removedPhotos: photoRes.removedFiles
  };
}

/**
 * Registers audio files already extracted natively onto Android disk (`GrassFieldNotebook/ai_audio/`)
 * by `downloadAndExtractZipOnAndroid` so species playback finds every `.m4a`/`.mp3`/`.wav` immediately.
 */
async function indexNativeExtractedAudioPack(
  nativeRes: NativeZipExtractResult,
  sourceLabel: string,
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[]; preferredLang?: Language }
): Promise<InstalledPackMeta> {
  const speciesLookup = buildCanonicalSpeciesIndex(options?.speciesList);
  const manifestByFile = new Map<string, { speciesId?: string; lang?: Language }>();
  let manifestIsPartial = Boolean(options?.isPartialUpdate || /update|partial/i.test(sourceLabel));

  if (nativeRes.manifestText) {
    try {
      const parsed = JSON.parse(nativeRes.manifestText);
      if (parsed?.isPartialUpdate === true || (parsed?.scope && parsed.scope !== 'all')) {
        manifestIsPartial = true;
      }
      const files = Array.isArray(parsed?.files) ? parsed.files : [];
      for (const item of files) {
        if (!item?.fileName) continue;
        const leaf = String(item.fileName).split('/').pop()?.toLowerCase() || '';
        const lang: Language | undefined =
          item.lang === 'hi' || item.lang === 'en' || item.lang === 'mr' ? item.lang : undefined;
        if (leaf) manifestByFile.set(leaf, { speciesId: item.speciesId, lang });
      }
    } catch {}
  }

  const prevMeta = readJsonStorage<InstalledPackMeta>(AUDIO_PACK_META_KEY, DEFAULT_META);
  const installedKeysSet = new Set<string>(readJsonStorage<string[]>(AUDIO_INSTALLED_KEYS_KEY, []));
  const audioMap: Record<string, string> = {
    ...readJsonStorage<Record<string, string>>(AUDIO_INDEX_MAP_KEY, {})
  };

  let indexedCount = 0;
  for (const f of nativeRes.files || []) {
    const leaf = (f.relPath.split('/').pop() || '').trim();
    if (!leaf) continue;
    const targetPath = `${NATIVE_ROOT_DIR}/${f.relPath}`;
    const mf = manifestByFile.get(leaf.toLowerCase());
    const stemRaw = leaf.replace(/\.[^.]+$/, '').toLowerCase();
    const inferredLang: Language =
      mf?.lang ||
      (stemRaw.endsWith('_hi') ? 'hi' : stemRaw.endsWith('_en') ? 'en' : 'mr');
    const baseStem = stemRaw.replace(/_(mr|hi|en)$/i, '');

    const matched =
      (mf?.speciesId &&
        (speciesLookup.get(mf.speciesId.toLowerCase()) ||
          speciesLookup.get(normalizeLookupToken(mf.speciesId)))) ||
      speciesLookup.get(baseStem) ||
      speciesLookup.get(normalizeLookupToken(baseStem));

    const canonicalId = matched?.id || mf?.speciesId || baseStem;
    if (!canonicalId) continue;
    const safeId = canonicalId.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();

    audioMap[stemRaw] = targetPath;
    audioPathByKey.set(stemRaw, targetPath);
    for (const v of Array.from(
      new Set([...buildSpeciesKeyVariants(canonicalId), ...buildSpeciesKeyVariants(baseStem)])
    )) {
      audioMap[`${v}::${inferredLang}`] = targetPath;
      audioPathByKey.set(`${v}::${inferredLang}`, targetPath);
      if (inferredLang === 'mr') {
        audioMap[v] = targetPath;
        audioPathByKey.set(v, targetPath);
      }
    }
    installedKeysSet.add(`${safeId}::${inferredLang}`);
    indexedCount += 1;
  }

  writeJsonStorage(AUDIO_INDEX_MAP_KEY, audioMap);
  writeJsonStorage(AUDIO_INSTALLED_KEYS_KEY, Array.from(installedKeysSet));

  const mergedCount = Math.max(
    installedKeysSet.size,
    manifestIsPartial ? prevMeta.installedCount + indexedCount : indexedCount
  );
  const mergedBytes = manifestIsPartial
    ? prevMeta.totalBytes + nativeRes.totalBytes
    : Math.max(prevMeta.totalBytes, nativeRes.totalBytes);

  const meta: InstalledPackMeta = {
    installedCount: mergedCount,
    totalBytes: mergedBytes,
    updatedAt: Date.now(),
    sourceUrl: sourceLabel
  };
  writeJsonStorage(AUDIO_PACK_META_KEY, meta);
  dispatchMediaUpdated('audio');

  onProgress?.({
    phase: 'complete',
    percent: 100,
    processedFiles: indexedCount,
    totalFiles: indexedCount,
    messageMr: `आवाज पॅक तयार! (${mergedCount} फाईल्स प्रजातींशी जोडल्या गेल्या)`,
    messageHi: `ऑडियो पैक तैयार! (${mergedCount} फ़ाइलें प्रजातियों से जुड़ गईं)`,
    messageEn: `Voice Pack ready! (${mergedCount} clips installed natively)`
  });

  return meta;
}

/**
 * Registers HD photo files already extracted natively onto Android disk (`GrassFieldNotebook/species_images/`)
 * by `downloadAndExtractZipOnAndroid` so every species tile & gallery loads instantly offline.
 */
async function indexNativeExtractedPhotoPack(
  nativeRes: NativeZipExtractResult,
  sourceLabel: string,
  onProgress?: (progress: PackDownloadProgress) => void,
  options?: { isPartialUpdate?: boolean; speciesList?: GrassSpecies[] }
): Promise<InstalledPackMeta> {
  const speciesLookup = buildCanonicalSpeciesIndex(options?.speciesList);
  let manifestIsPartial = Boolean(options?.isPartialUpdate || /update|partial/i.test(sourceLabel));
  const manifestByPath = new Map<
    string,
    {
      speciesId?: string;
      scientificName?: string;
      sourceUrl?: string;
      index?: number;
      source?: string;
      photographer?: string;
      license?: string;
      angleTag?: string;
    }
  >();

  if (nativeRes.manifestText) {
    try {
      const parsed = JSON.parse(nativeRes.manifestText);
      if (parsed?.isPartialUpdate === true || (parsed?.scope && parsed.scope !== 'all')) {
        manifestIsPartial = true;
      }
      const files = Array.isArray(parsed?.files) ? parsed.files : [];
      for (const item of files) {
        if (!item?.fileName) continue;
        const norm = String(item.fileName).replace(/^\/+/, '').toLowerCase();
        manifestByPath.set(norm, item);
      }
    } catch {}
  }

  const prevMeta = readJsonStorage<InstalledPackMeta>(PHOTO_PACK_META_KEY, DEFAULT_META);
  const installedIdsSet = new Set<string>(readJsonStorage<string[]>(PHOTO_INSTALLED_IDS_KEY, []));
  const photoMap: Record<string, string> = {
    ...readJsonStorage<Record<string, string>>(PHOTO_INDEX_MAP_KEY, {})
  };
  const galleryMap: Record<string, OfflineBundledPhoto[]> = {
    ...readJsonStorage<Record<string, OfflineBundledPhoto[]>>(PHOTO_GALLERY_MAP_KEY, {})
  };

  let indexedCount = 0;
  for (const f of nativeRes.files || []) {
    const parsedPath = parsePhotoZipEntryPath(f.entryName || f.relPath);
    const fullLower = parsedPath.normalizedPath.toLowerCase();
    const manifestHit =
      manifestByPath.get(fullLower) ||
      manifestByPath.get(`images/${f.relPath.replace(/^species_images\//i, '').toLowerCase()}`);

    const matched =
      (manifestHit?.speciesId &&
        (speciesLookup.get(manifestHit.speciesId.toLowerCase()) ||
          speciesLookup.get(normalizeLookupToken(manifestHit.speciesId)))) ||
      (manifestHit?.scientificName &&
        speciesLookup.get(normalizeLookupToken(manifestHit.scientificName))) ||
      speciesLookup.get(parsedPath.speciesHint) ||
      speciesLookup.get(normalizeLookupToken(parsedPath.speciesHint));

    const canonicalId = matched?.id || manifestHit?.speciesId || parsedPath.speciesHint;
    if (!canonicalId) continue;

    const targetPath = `${NATIVE_ROOT_DIR}/${f.relPath}`;
    let webviewSrc = '';
    try {
      const uriRes = await Filesystem.getUri({ path: targetPath, directory: Directory.Data });
      webviewSrc = Capacitor.convertFileSrc(uriRes.uri);
    } catch {}
    if (!webviewSrc) continue;

    const photoIndex = manifestHit?.index || parsedPath.photoIndex || 1;
    const keyVariants = Array.from(
      new Set([
        ...buildSpeciesKeyVariants(canonicalId),
        ...buildSpeciesKeyVariants(parsedPath.speciesHint)
      ])
    );

    upsertSpeciesGalleryEntry(galleryMap, canonicalId, keyVariants, {
      index: photoIndex,
      src: webviewSrc,
      sourceUrl: manifestHit?.sourceUrl,
      source: manifestHit?.source,
      photographer: manifestHit?.photographer,
      license: manifestHit?.license,
      angleTag: manifestHit?.angleTag
    });
    if (photoIndex === 1 || !photoMap[canonicalId.toLowerCase()]) {
      for (const variant of keyVariants) {
        photoMap[variant] = webviewSrc;
        photoSrcBySpeciesId.set(variant, webviewSrc);
      }
    }

    installedIdsSet.add(canonicalId.toLowerCase());
    indexedCount += 1;
  }

  writeJsonStorage(PHOTO_INDEX_MAP_KEY, photoMap);
  writeJsonStorage(PHOTO_GALLERY_MAP_KEY, galleryMap);
  writeJsonStorage(PHOTO_INSTALLED_IDS_KEY, Array.from(installedIdsSet));

  const totalGalleryPhotos = Object.values(galleryMap).reduce((sum, list) => sum + list.length, 0);
  const mergedCount = Math.max(
    totalGalleryPhotos,
    installedIdsSet.size,
    manifestIsPartial ? prevMeta.installedCount + indexedCount : indexedCount
  );
  const mergedBytes = manifestIsPartial
    ? prevMeta.totalBytes + nativeRes.totalBytes
    : Math.max(prevMeta.totalBytes, nativeRes.totalBytes);

  const meta: InstalledPackMeta = {
    installedCount: mergedCount,
    speciesCount: installedIdsSet.size,
    totalBytes: mergedBytes,
    updatedAt: Date.now(),
    sourceUrl: sourceLabel
  };
  writeJsonStorage(PHOTO_PACK_META_KEY, meta);
  try {
    localStorage.setItem('grass_field_offline_downloaded_v3', 'true');
  } catch {}
  dispatchMediaUpdated('photos');

  onProgress?.({
    phase: 'complete',
    percent: 100,
    processedFiles: indexedCount,
    totalFiles: indexedCount,
    messageMr: `फोटो पॅक तयार! (${mergedCount} फोटो · ${installedIdsSet.size} प्रजातींसाठी ऑफलाईन तयार)`,
    messageHi: `फ़ोटो पैक तैयार! (${mergedCount} फ़ोटो · ${installedIdsSet.size} प्रजातियों के लिए ऑफ़लाइन तैयार)`,
    messageEn: `Photo Pack ready! (${mergedCount} HD photos across ${installedIdsSet.size} species)`
  });

  return meta;
}
