/**
 * Pure Browser-Cache + IndexedDB Offline Engine (Zero ZIP / Zero OPFS)
 *
 * Preloads & persists the complete Grass Field Notebook directly inside browser storage:
 * 1. Service Worker + CacheStorage ('app-shell-runtime-v1'): caches index.html, Vite JS/CSS bundles,
 *    manifest, icons, fonts & offline routes so the app opens reliably with zero internet in the forest.
 * 2. Complete Species Catalog (all 249 grasses, legumes, Vidarbha medicinals & Vidarbha forest trees)
 *    persisted in IndexedDB (`dynamic_species`, `species_photos`) and compact `localStorage` snapshot.
 * 3. Every botanical photo — primary hero, gallery images, seed images, AND all 7 Vidarbha Forest Tree
 *    seasonal & part visuals (monsoon, winter, summer, trunk, leaves, flowers, fruit) — compressed via
 *    Canvas into crisp mobile JPEGs and saved in IndexedDB (`offline_image_blobs`) + CacheStorage
 *    ('botanical-images-cache-v1') with canonical URL alias resolution.
 * 4. Incremental Delta Sync over JSON (/api/offline-package/version-manifest.json & /delta) keeps
 *    locally cached species & new photos up to date automatically when online.
 */

import { dbService } from './db';
import { coreGrassSpecies } from '../data/grasses';
import {
  getCuratedPhotoForSpecies,
  getCuratedPhotoGalleryForSpecies,
  getCuratedSeedPhotoForSpecies,
  sortPhotosByPriority
} from '../data/speciesPhotoIndex';
import { GrassSpecies } from '../types';
import { markAllSpeciesEncyclopediaOfflineReady } from './encyclopediaCache';
import { isStandaloneApkMode } from '../config/offlineMediaConfig';

export const OFFLINE_READY_FLAG_KEY = 'offline_package_ready_v1';
export const OFFLINE_DISMISSED_FLAG_KEY = 'offline_prompt_dismissed_v1';
export const OFFLINE_VERSION_KEY = 'offline_package_version_v2';
export const OFFLINE_DATA_UPDATED_AT_KEY = 'offline_data_updated_at_v2';
export const OFFLINE_SPECIES_VERSIONS_KEY = 'offline_species_versions_v2';
const LOCAL_ALIAS_INDEX_KEY = 'offline_cache_alias_map_v1';

const APP_SHELL_CACHE_NAME = 'app-shell-runtime-v1';
const BOTANICAL_IMAGES_CACHE_NAME = 'botanical-images-cache-v1';
const BOTANICAL_FALLBACK_CACHE_NAME = 'botanical-images-fallback-v1';

export interface OfflineStorageStats {
  count: number;
  totalBytes: number;
  isReady: boolean;
  version: string;
  lastUpdatedAt?: number;
  storageBackend: 'cache+idb' | 'idb' | 'cache' | 'none';
}

export interface IncrementalSyncResult {
  checked: boolean;
  isInitialSetupDone: boolean;
  updatedCount: number;
  downloadedImagesCount: number;
  updatedSpecies: GrassSpecies[];
  updatedAt: number;
  dataVersion: string;
  error?: string;
}

export interface CacheBucketHealth {
  cacheName: string;
  exists: boolean;
  totalEntries: number;
  verifiedCount: number;
  corruptOrEmptyCount: number;
  opaqueCount: number;
  sampleAssets: string[];
}

export interface SwCacheDiagnosticReport {
  timestamp: number;
  cacheApiSupported: boolean;
  swSupported: boolean;
  swControlled: boolean;
  swActiveScript: string | null;
  isDevMode: boolean;
  allCacheNames: string[];
  buckets: CacheBucketHealth[];
  totalSwCachedItems: number;
  idbBlobCount: number;
  idbBlobBytes: number;
  storageUsageBytes?: number;
  storageQuotaBytes?: number;
  logs: string[];
}

interface ImageDownloadTask {
  canonicalKey: string;
  fetchUrl: string;
  aliases: string[];
}

/**
 * Generates canonical candidate lookup keys for any botanical image URL so minor size/UTM
 * query differences (e.g. medium.jpg vs large.jpg, ?utm_source=...) resolve to the same cached blob.
 */
export function buildUrlLookupKeys(rawUrl: string): string[] {
  if (!rawUrl || !rawUrl.startsWith('https://')) return [];
  const trimmed = rawUrl.trim();
  const noQuery = trimmed.split('?')[0];
  const keys = new Set<string>([trimmed, noQuery]);

  // iNaturalist photo ID normalization (/photos/1234567/large.jpg <-> /photos/1234567/medium.jpg)
  const inatMatch = noQuery.match(
    /\/photos\/(\d+)\/(?:square|small|medium|large|original)\.(jpg|jpeg|png|webp)$/i
  );
  if (inatMatch) {
    keys.add(`inat_photo:${inatMatch[1]}`);
  }

  // Wikimedia Commons filename normalization
  if (noQuery.includes('wikimedia.org')) {
    const parts = noQuery.split('/');
    const lastSeg = parts[parts.length - 1] || '';
    const cleanedName = lastSeg.replace(/^\d+px-/, '').toLowerCase();
    if (cleanedName && cleanedName.length > 4) {
      keys.add(`wiki_file:${cleanedName}`);
    }
  }

  return Array.from(keys);
}

/**
 * Picks a stable canonical key per photo so duplicate resolutions/aliases share one IndexedDB record.
 */
function getCanonicalKey(rawUrl: string): string {
  const keys = buildUrlLookupKeys(rawUrl);
  const inatKey = keys.find((k) => k.startsWith('inat_photo:'));
  if (inatKey) return inatKey;
  const wikiKey = keys.find((k) => k.startsWith('wiki_file:'));
  if (wikiKey) return wikiKey;
  return rawUrl.split('?')[0] || rawUrl;
}

/**
 * Normalizes upstream botanical photo URLs to crisp mobile-friendly sizes for fast field download.
 */
function toCompactMobileFetchUrl(rawUrl: string, role: 'hero' | 'gallery' | 'seed' | 'tree'): string {
  const url = String(rawUrl || '').trim();
  if (!url) return url;
  if (
    url.includes('inaturalist-open-data.s3.amazonaws.com/photos/') ||
    url.includes('static.inaturalist.org/photos/')
  ) {
    // Preserve high-resolution 'large' for primary hero & forest tree identification photos
    const targetSize = role === 'hero' || role === 'tree' ? 'large' : 'medium';
    return url.replace(/\/(?:original|large|medium|small)\.(jpe?g|png|webp)(\?.*)?$/i, `/${targetSize}.$1$2`);
  }
  if (url.includes('wikimedia.org/wikipedia/commons/thumb/')) {
    const px = role === 'hero' || role === 'tree' ? '960px-' : '640px-';
    return url.replace(/\/\d+px-([^/]+)$/, `/${px}$1`);
  }
  return url;
}

class OfflineBrowserCacheService {
  private aliasToCanonical = new Map<string, string>();
  private memoryObjectUrlCache = new Map<string, string>();
  private inFlightReads = new Map<string, Promise<string | null>>();
  private dataVersion = '';
  private lastUpdatedAt = 0;
  private localSpeciesVersions: Record<string, string> = {};
  private hydrationPromise: Promise<OfflineStorageStats> | null = null;
  private incrementalSyncPromise: Promise<IncrementalSyncResult> | null = null;
  private aliasSaveScheduled = false;

  private loadAliasIndexFromStorage(): void {
    try {
      const raw = localStorage.getItem(LOCAL_ALIAS_INDEX_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        for (const [k, v] of Object.entries(parsed)) {
          if (k && v) this.aliasToCanonical.set(k, v);
        }
      }
    } catch {}
  }

  private persistAliasIndexSoon(): void {
    if (this.aliasSaveScheduled) return;
    this.aliasSaveScheduled = true;
    setTimeout(() => {
      this.aliasSaveScheduled = false;
      try {
        const obj: Record<string, string> = {};
        let count = 0;
        for (const [k, v] of this.aliasToCanonical.entries()) {
          if (count++ > 12000) break;
          obj[k] = v;
        }
        localStorage.setItem(LOCAL_ALIAS_INDEX_KEY, JSON.stringify(obj));
      } catch {}
    }, 300);
  }

  private registerAliases(urls: string[], canonicalKey: string): void {
    this.aliasToCanonical.set(canonicalKey, canonicalKey);
    for (const u of urls) {
      if (!u || !u.startsWith('https://')) continue;
      for (const k of buildUrlLookupKeys(u)) {
        this.aliasToCanonical.set(k, canonicalKey);
      }
    }
    this.persistAliasIndexSoon();
  }

  private resolveCanonicalForUrl(url: string): string {
    for (const k of buildUrlLookupKeys(url)) {
      const hit = this.aliasToCanonical.get(k);
      if (hit) return hit;
    }
    return getCanonicalKey(url);
  }

  /**
   * Hydrates alias map, version metadata, and IndexedDB storage stats on boot.
   */
  async hydrateOfflineCache(force = false): Promise<OfflineStorageStats> {
    if (this.hydrationPromise && !force) return this.hydrationPromise;

    this.hydrationPromise = (async (): Promise<OfflineStorageStats> => {
      this.loadAliasIndexFromStorage();

      if (Object.keys(this.localSpeciesVersions).length === 0) {
        try {
          const storedVers = localStorage.getItem(OFFLINE_SPECIES_VERSIONS_KEY);
          if (storedVers) {
            this.localSpeciesVersions = JSON.parse(storedVers) || {};
          }
        } catch {}
      }

      if (!this.lastUpdatedAt) {
        try {
          const ts = Number(
            localStorage.getItem(OFFLINE_DATA_UPDATED_AT_KEY) ||
              localStorage.getItem('grass_field_offline_timestamp') ||
              0
          );
          if (ts > 0) this.lastUpdatedAt = ts;
        } catch {}
      }

      const idbStats = await dbService
        .getOfflineBlobStats()
        .catch(() => ({ count: 0, totalBytes: 0 }));

      let cacheCount = 0;
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cache = await caches.open(BOTANICAL_IMAGES_CACHE_NAME);
          const keys = await cache.keys();
          cacheCount = keys.length;
        } catch {}
      }

      const readyFlag =
        typeof localStorage !== 'undefined' &&
        (localStorage.getItem(OFFLINE_READY_FLAG_KEY) === 'true' ||
          localStorage.getItem('offline_ready') === 'true' ||
          localStorage.getItem('grass_field_offline_downloaded_v3') === 'true');

      const totalCount = Math.max(idbStats.count, cacheCount);
      const isReady = readyFlag || idbStats.count > 0;
      const backend: OfflineStorageStats['storageBackend'] =
        idbStats.count > 0 && cacheCount > 0
          ? 'cache+idb'
          : idbStats.count > 0
          ? 'idb'
          : cacheCount > 0
          ? 'cache'
          : 'none';

      return {
        count: totalCount,
        totalBytes: idbStats.totalBytes,
        isReady,
        version:
          (typeof localStorage !== 'undefined' && localStorage.getItem(OFFLINE_VERSION_KEY)) ||
          'browser-cache-v1',
        lastUpdatedAt: this.lastUpdatedAt || undefined,
        storageBackend: backend
      };
    })();

    return this.hydrationPromise;
  }

  getLastUpdatedAtSync(): number {
    if (this.lastUpdatedAt > 0) return this.lastUpdatedAt;
    try {
      const ts = Number(
        localStorage.getItem(OFFLINE_DATA_UPDATED_AT_KEY) ||
          localStorage.getItem('grass_field_offline_timestamp') ||
          0
      );
      if (ts > 0) {
        this.lastUpdatedAt = ts;
        return ts;
      }
    } catch {}
    return 0;
  }

  /**
   * Synchronous zero-latency lookup for already-hydrated Blob ObjectURLs.
   */
  getCachedUrlSync(url?: string): string | null {
    if (!url) return null;
    const directMem = this.memoryObjectUrlCache.get(url);
    if (directMem) return directMem;
    for (const k of buildUrlLookupKeys(url)) {
      const mem = this.memoryObjectUrlCache.get(k);
      if (mem) return mem;
    }
    const canonical = this.resolveCanonicalForUrl(url);
    const canonicalMem = this.memoryObjectUrlCache.get(canonical);
    if (canonicalMem) return canonicalMem;
    return dbService.getCachedObjectUrlSync(url) || dbService.getCachedObjectUrlSync(canonical);
  }

  /**
   * Cache-First Offline Image Reader:
   * Order: Memory ObjectURL -> IndexedDB Blob Store -> Browser CacheStorage -> null
   */
  async readImageObjectUrl(url: string): Promise<string | null> {
    if (!url) return null;
    if (url.startsWith('blob:') || url.startsWith('data:')) return url;

    const syncHit = this.getCachedUrlSync(url);
    if (syncHit) return syncHit;

    const pending = this.inFlightReads.get(url);
    if (pending) return pending;

    const reader = (async (): Promise<string | null> => {
      try {
        if (this.aliasToCanonical.size === 0) {
          this.loadAliasIndexFromStorage();
        }

        // 1. Check IndexedDB using canonical key + exact/stripped URL candidates
        const canonical = this.resolveCanonicalForUrl(url);
        const idbCandidates = Array.from(
          new Set([canonical, url, url.split('?')[0], ...buildUrlLookupKeys(url)])
        );

        for (const candidateKey of idbCandidates) {
          const idbUrl = await dbService.getOfflineImageObjectUrl(candidateKey);
          if (idbUrl) {
            this.memoryObjectUrlCache.set(canonical, idbUrl);
            this.memoryObjectUrlCache.set(url, idbUrl);
            for (const k of buildUrlLookupKeys(url)) {
              this.memoryObjectUrlCache.set(k, idbUrl);
            }
            return idbUrl;
          }
        }

        // 2. Check Browser CacheStorage across botanical caches
        if (typeof window !== 'undefined' && 'caches' in window) {
          for (const cacheName of [BOTANICAL_IMAGES_CACHE_NAME, BOTANICAL_FALLBACK_CACHE_NAME]) {
            try {
              const cache = await caches.open(cacheName);
              for (const candidate of [url, url.split('?')[0]]) {
                const match = await cache.match(candidate, { ignoreVary: true });
                if (match && match.status === 200) {
                  const blob = await match.blob();
                  if (blob && blob.size > 120) {
                    const objUrl = URL.createObjectURL(blob);
                    this.memoryObjectUrlCache.set(canonical, objUrl);
                    this.memoryObjectUrlCache.set(url, objUrl);
                    for (const k of buildUrlLookupKeys(url)) {
                      this.memoryObjectUrlCache.set(k, objUrl);
                    }
                    return objUrl;
                  }
                }
              }
            } catch {}
          }
        }

        return null;
      } finally {
        this.inFlightReads.delete(url);
      }
    })();

    this.inFlightReads.set(url, reader);
    return reader;
  }

  /**
   * Ensures PWA Service Worker + HTML/JS/CSS/Fonts/Icon shell assets are cached in Browser CacheStorage
   * so opening the website or installed PWA completely offline boots cleanly every time.
   */
  async ensureAppShellCached(): Promise<{ swActive: boolean; cachedAssets: number }> {
    let swActive = false;
    let cachedAssets = 0;

    if (typeof window === 'undefined') {
      return { swActive, cachedAssets };
    }

    try {
      if (navigator.storage?.persist) {
        navigator.storage.persist().catch(() => {});
      }
    } catch {}

    try {
      if ('serviceWorker' in navigator) {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000))
        ]);
        swActive = Boolean(reg && (reg.active || navigator.serviceWorker.controller));
      }
    } catch {}

    try {
      if ('caches' in window) {
        const cache = await caches.open(APP_SHELL_CACHE_NAME);
        const origin = window.location.origin;

        const urls = new Set<string>([
          `${origin}/`,
          `${origin}/index.html`,
          `${origin}/manifest.webmanifest`,
          `${origin}/manifest.json`,
          `${origin}/favicon.ico`,
          `${origin}/pwa-192x192.png`,
          `${origin}/pwa-512x512.png`,
          `${origin}/pwa-maskable-512x512.png`,
          `${origin}/apple-touch-icon.png`,
          `${origin}/assets/aistudio/Gallery_1795653336761_4f76919b.png`
        ]);

        document
          .querySelectorAll(
            'script[src], link[rel="stylesheet"], link[rel="modulepreload"], link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]'
          )
          .forEach((el) => {
            const raw = (el as HTMLScriptElement).src || (el as HTMLLinkElement).href;
            if (!raw) return;
            if (raw.startsWith(origin) && !raw.includes('/api/')) {
              urls.add(raw);
            }
          });

        try {
          const perfEntries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
          for (const entry of perfEntries) {
            const name = entry.name || '';
            if (
              name.startsWith(origin) &&
              !name.includes('/api/') &&
              !name.includes('sw.js') &&
              !name.includes('dev-sw.js') &&
              !name.includes('workbox-')
            ) {
              urls.add(name);
            }
          }
        } catch {}

        const urlList = Array.from(urls);
        const BATCH = 15;
        for (let i = 0; i < urlList.length; i += BATCH) {
          const slice = urlList.slice(i, i + BATCH);
          await Promise.all(
            slice.map(async (u) => {
              try {
                const isHtmlShell = u === `${origin}/` || u === `${origin}/index.html`;
                const isMutableDevAsset = isHtmlShell || u.includes('/src/') || u.includes('/@');
                if (!isMutableDevAsset) {
                  const existing = await cache.match(u, { ignoreVary: true });
                  if (existing) {
                    cachedAssets++;
                    return;
                  }
                }
                const r = await fetch(u, {
                  cache: isMutableDevAsset ? 'no-cache' : 'default',
                  signal: AbortSignal.timeout(8000)
                });
                if (r.status === 200) {
                  await cache.put(u, r.clone());
                  cachedAssets++;
                }
              } catch {}
            })
          );
        }

        if (cachedAssets > 0) {
          try {
            localStorage.setItem('app_shell_cached_at', String(Date.now()));
          } catch {}
        }
      }
    } catch {}

    return { swActive, cachedAssets };
  }

  private async compressImageBlobForOffline(
    blob: Blob,
    maxWidth = 720,
    quality = 0.8
  ): Promise<Blob> {
    if (typeof document === 'undefined' || blob.size < 55 * 1024) {
      return blob;
    }
    try {
      const bitmap = await createImageBitmap(blob);
      const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bitmap.close();
        return blob;
      }
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      bitmap.close();
      const compressed = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((res) => resolve(res), 'image/jpeg', quality)
      );
      if (compressed && compressed.size > 500 && compressed.size < blob.size) {
        return compressed;
      }
      return blob;
    } catch {
      return blob;
    }
  }

  private async fetchReadableImageBlob(url: string): Promise<Blob | null> {
    if (!url || !url.startsWith('https://')) return null;

    // 1. Try direct CORS fetch (iNaturalist S3 & Wikimedia usually support CORS)
    try {
      const direct = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(10000) });
      if (direct.ok) {
        const ct = (direct.headers.get('content-type') || '').toLowerCase();
        if (ct.startsWith('image/')) {
          const b = await direct.blob();
          if (b && b.size > 300) return b;
        }
      }
    } catch {}

    // 2. Fallback via same-origin server image proxy (desktop / web preview ONLY — disabled in standalone APK)
    if (!isStandaloneApkMode()) {
      try {
        const proxied = await fetch(`/api/offline-image-proxy?url=${encodeURIComponent(url)}`, {
          signal: AbortSignal.timeout(14000)
        });
        if (proxied.ok) {
          const b = await proxied.blob();
          if (b && b.size > 300) return b;
        }
      } catch {}
    }

    return null;
  }

  /**
   * Collects every deduplicated botanical image URL task across ALL species,
   * galleries, seed photos, and ALL 7 Vidarbha Forest Tree visuals (3 seasons + 4 parts).
   */
  async collectAllDownloadTasks(speciesList: GrassSpecies[]): Promise<{
    tasks: ImageDownloadTask[];
    speciesPhotoMap: Map<string, { url: string; thumbUrl: string }>;
  }> {
    const taskMap = new Map<string, ImageDownloadTask>();
    const speciesPhotoMap = new Map<string, { url: string; thumbUrl: string }>();

    const addCandidate = (
      spId: string,
      rawUrl: string | undefined,
      role: 'hero' | 'gallery' | 'seed' | 'tree',
      extraAliases: string[] = []
    ) => {
      if (!rawUrl || !rawUrl.startsWith('https://')) return;
      if (dbService.isBadOrBrokenImageUrl(rawUrl, spId)) return;

      const canonicalKey = getCanonicalKey(rawUrl);
      const compactUrl = toCompactMobileFetchUrl(rawUrl, role);
      const allAliases = Array.from(
        new Set([rawUrl, compactUrl, ...extraAliases].filter((u) => u && u.startsWith('https://')))
      );

      const existing = taskMap.get(canonicalKey);
      if (existing) {
        for (const a of allAliases) {
          if (!existing.aliases.includes(a)) existing.aliases.push(a);
        }
      } else {
        taskMap.set(canonicalKey, {
          canonicalKey,
          fetchUrl: compactUrl,
          aliases: allAliases
        });
      }
    };

    for (const sp of speciesList) {
      const existingPhotos = sortPhotosByPriority(
        await dbService.getPhotosBySpecies(sp.id).catch(() => [])
      );
      const curated = getCuratedPhotoForSpecies(sp.id, sp.scientificName);
      const gallery = getCuratedPhotoGalleryForSpecies(sp.id, sp.scientificName);
      const seedCurated = getCuratedSeedPhotoForSpecies(sp.id, sp.scientificName);

      const defaultClean =
        sp.defaultPhotoUrl &&
        sp.defaultPhotoUrl.startsWith('https://') &&
        !sp.defaultPhotoUrl.includes('Special:FilePath') &&
        !dbService.isBadOrBrokenImageUrl(sp.defaultPhotoUrl, sp.id)
          ? sp.defaultPhotoUrl
          : '';

      const primaryCandidates: Array<{
        url: string;
        thumbnailUrl?: string;
        photographer?: string;
        license?: string;
        source?: string;
        isManualUpload?: boolean;
        id?: string;
      }> = [];
      for (const ep of existingPhotos) {
        if (ep.url) primaryCandidates.push(ep);
      }
      if (curated) {
        primaryCandidates.push({ ...curated, url: curated.photoUrl });
      }
      if (defaultClean) {
        primaryCandidates.push({
          url: defaultClean,
          thumbnailUrl: defaultClean,
          photographer: sp.photoAttribution?.photographer,
          license: sp.photoAttribution?.license,
          source: sp.photoAttribution?.source
        });
      }

      const bestPrimary = sortPhotosByPriority(primaryCandidates)[0];
      const photoUrl = bestPrimary?.url || '';
      const thumbUrl = bestPrimary?.thumbnailUrl || photoUrl;
      if (photoUrl) {
        speciesPhotoMap.set(sp.id, { url: photoUrl, thumbUrl });
        addCandidate(sp.id, thumbUrl || photoUrl, 'hero', [photoUrl, thumbUrl, defaultClean]);
      }

      // Gallery photos (cache ALL verified gallery photos so offline galleries match online parity)
      for (const g of gallery.slice(0, 12)) {
        addCandidate(sp.id, g.thumbnailUrl || g.photoUrl, 'gallery', [g.photoUrl, g.thumbnailUrl || '']);
      }

      // Seed photo (curated + any AI-rectified seed override in localStorage)
      if (seedCurated) {
        addCandidate(sp.id, seedCurated.thumbnailUrl || seedCurated.photoUrl, 'seed', [
          seedCurated.photoUrl,
          seedCurated.thumbnailUrl || ''
        ]);
      }
      try {
        const rawSeedOv = localStorage.getItem(`rectified_seed_photo_${sp.id}`);
        if (rawSeedOv) {
          let ovUrl = rawSeedOv;
          let ovThumb = rawSeedOv;
          if (rawSeedOv.trim().startsWith('{')) {
            const parsedOv = JSON.parse(rawSeedOv);
            ovUrl = parsedOv?.photoUrl || '';
            ovThumb = parsedOv?.thumbnailUrl || ovUrl;
          }
          if (ovUrl && ovUrl.startsWith('https://')) {
            addCandidate(sp.id, ovThumb || ovUrl, 'seed', [ovUrl, ovThumb]);
          }
        }
      } catch {}

      // Forest Trees: ALL 3 seasonal photos + ALL 4 part photos
      if (sp.treeSeasons) {
        for (const slot of [sp.treeSeasons.monsoon, sp.treeSeasons.winter, sp.treeSeasons.summer]) {
          if (slot?.url) {
            addCandidate(sp.id, slot.thumbnailUrl || slot.url, 'tree', [
              slot.url,
              slot.thumbnailUrl || ''
            ]);
          }
        }
      }
      if (sp.treeParts) {
        for (const slot of [
          sp.treeParts.trunk,
          sp.treeParts.leaves,
          sp.treeParts.flowers,
          sp.treeParts.fruit
        ]) {
          if (slot?.url) {
            addCandidate(sp.id, slot.thumbnailUrl || slot.url, 'tree', [
              slot.url,
              slot.thumbnailUrl || ''
            ]);
          }
        }
      }
    }

    return {
      tasks: Array.from(taskMap.values()),
      speciesPhotoMap
    };
  }

  /**
   * Downloads and caches ALL species JSON, App Shell, and every unique botanical/tree/seed photo
   * directly into Browser CacheStorage + IndexedDB (`offline_image_blobs`).
   * Automatically skips photos already saved in IndexedDB so interrupted downloads resume cleanly.
   */
  async downloadAllOfflineData(
    onProgress?: (percent: number, statusText: string) => void
  ): Promise<{
    ok: boolean;
    count: number;
    speciesCount?: number;
    totalBytes: number;
    newlyDownloaded: number;
    alreadyCached: number;
    failedCount: number;
    error?: string;
  }> {
    try {
      if (onProgress) {
        onProgress(2, 'स्थानिक डेटाबेस व सर्व वनस्पतींची यादी तयार करत आहे...');
      }

      // 1. Ensure App Shell assets & persistence
      await this.ensureAppShellCached().catch(() => {});

      const dynamicExisting = await dbService.getAllDynamicSpecies().catch(() => []);
      const speciesMap = new Map<string, GrassSpecies>();
      for (const s of coreGrassSpecies) speciesMap.set(s.id, s);
      for (const ds of dynamicExisting) {
        if (ds?.id && !speciesMap.has(ds.id)) speciesMap.set(ds.id, ds);
      }
      const allSpecies = Array.from(speciesMap.values());

      // Persist compact localStorage fallback snapshot
      try {
        localStorage.setItem(
          'grass_field_offline_species_v4',
          JSON.stringify(
            allSpecies.map((s) => ({
              id: s.id,
              scientificName: s.scientificName,
              marathiName: s.marathiName,
              englishName: s.englishName,
              localNames: s.localNames || [],
              family: s.family,
              plantType: s.plantType,
              palatability: s.palatability,
              floweringSeason: s.floweringSeason,
              seedCharacteristics: s.seedCharacteristics,
              seedAppearance: s.seedAppearance,
              distributionInMH: s.distributionInMH,
              habitat: s.habitat,
              partsUsedMr: s.partsUsedMr,
              medicinalUsesMr: s.medicinalUsesMr
            }))
          )
        );
      } catch {}

      if (onProgress) {
        onProgress(6, `${allSpecies.length} प्रजातींची माहिती व फोटो यादी एकत्रित करत आहे...`);
      }

      // Save all full species objects in IndexedDB dynamic_species
      for (const sp of allSpecies) {
        await dbService.saveDynamicSpecies(sp).catch(() => {});
      }

      const { tasks, speciesPhotoMap } = await this.collectAllDownloadTasks(allSpecies);

      // Ensure primary photo metadata record exists in IndexedDB species_photos
      for (const sp of allSpecies) {
        const best = speciesPhotoMap.get(sp.id);
        if (!best?.url) continue;
        const existingPhotos = await dbService.getPhotosBySpecies(sp.id).catch(() => []);
        const hasManualOrWebCached = existingPhotos.some((p) => !p.id.startsWith('photo_offline_'));
        if (!hasManualOrWebCached) {
          const curated = getCuratedPhotoForSpecies(sp.id, sp.scientificName);
          await dbService
            .savePhoto({
              id: `photo_offline_${sp.id}`,
              speciesId: sp.id,
              url: best.url,
              thumbnailUrl: best.thumbUrl || best.url,
              attribution: {
                photographer:
                  curated?.photographer || sp.photoAttribution?.photographer || 'Botanical Archive',
                license: curated?.license || sp.photoAttribution?.license || 'CC BY-SA 4.0',
                source: curated?.source || sp.photoAttribution?.source || 'iNaturalist / Wikimedia',
                caption: `${sp.marathiName} (${sp.scientificName})`
              },
              isManualUpload: false,
              addedAt: Date.now()
            })
            .catch(() => {});
        }
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
          await navigator.storage.persist().catch(() => false);
        }
      } catch {}

      let imageCache: Cache | null = null;
      let fallbackImageCache: Cache | null = null;
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          imageCache = await caches.open(BOTANICAL_IMAGES_CACHE_NAME);
        } catch {}
        try {
          fallbackImageCache = await caches.open(BOTANICAL_FALLBACK_CACHE_NAME);
        } catch {}
      }

      const writeCachesForAliases = async (aliases: string[], blob: Blob) => {
        const targetCaches = [fallbackImageCache, imageCache].filter(Boolean) as Cache[];
        if (targetCaches.length === 0) return;
        const mimeType = blob.type || 'image/jpeg';
        for (const alias of aliases.slice(0, 5)) {
          if (!alias || !alias.startsWith('https://')) continue;
          for (const targetCache of targetCaches) {
            try {
              const existingHit = await targetCache.match(alias, { ignoreVary: true });
              if (!existingHit) {
                await targetCache.put(
                  alias,
                  new Response(blob, {
                    status: 200,
                    headers: { 'Content-Type': mimeType }
                  })
                );
              }
            } catch {}
          }
        }
      };

      const totalImages = tasks.length;
      let completedImages = 0;
      let newlyDownloaded = 0;
      let alreadyCached = 0;
      let failedCount = 0;
      let runningBytes = 0;

      if (onProgress) {
        onProgress(
          10,
          `${allSpecies.length} प्रजातींचे एकूण ${totalImages} उच्च-गुणवत्तेचे फोटो SW व ब्राउझर कॅशमध्ये डाऊनलोड सुरू...`
        );
      }

      let cursor = 0;
      const CONCURRENCY = 6;
      const worker = async () => {
        while (cursor < tasks.length) {
          const idx = cursor++;
          const task = tasks[idx];

          // Always register aliases so any URL variation maps to canonical key
          this.registerAliases(task.aliases, task.canonicalKey);

          let existingBlob = await dbService.getOfflineImageBlob(task.canonicalKey);
          if (!existingBlob) {
            for (const alias of task.aliases) {
              existingBlob = await dbService.getOfflineImageBlob(alias);
              if (existingBlob) {
                // Normalize into canonical key so future lookups are O(1)
                await dbService.saveOfflineImageBlob(task.canonicalKey, existingBlob).catch(() => {});
                break;
              }
            }
          }

          if (existingBlob && existingBlob.size > 120) {
            alreadyCached++;
            runningBytes += existingBlob.size;
            // Ensure BOTH botanical-images-fallback-v1 and botanical-images-cache-v1 hold all URL aliases
            await writeCachesForAliases(
              Array.from(new Set([task.fetchUrl, ...task.aliases])),
              existingBlob
            );
          } else {
            // Try primary high-resolution URL first, then fallback alias if different
            let rawBlob = await this.fetchReadableImageBlob(task.fetchUrl);
            if (!rawBlob && task.aliases[0] && task.aliases[0] !== task.fetchUrl) {
              rawBlob = await this.fetchReadableImageBlob(task.aliases[0]);
            }

            if (rawBlob && rawBlob.size > 250) {
              const optimized = await this.compressImageBlobForOffline(rawBlob, 1080, 0.85);
              const savedSize = await dbService.saveOfflineImageBlob(task.canonicalKey, optimized);
              runningBytes += savedSize;
              newlyDownloaded++;

              try {
                const objUrl = URL.createObjectURL(optimized);
                this.memoryObjectUrlCache.set(task.canonicalKey, objUrl);
                for (const alias of task.aliases) {
                  this.memoryObjectUrlCache.set(alias, objUrl);
                  for (const k of buildUrlLookupKeys(alias)) {
                    this.memoryObjectUrlCache.set(k, objUrl);
                  }
                }
              } catch {}

              await writeCachesForAliases(
                Array.from(new Set([task.fetchUrl, ...task.aliases])),
                optimized
              );
            } else {
              failedCount++;
            }
          }

          completedImages++;
          if (onProgress && (completedImages % 4 === 0 || completedImages === totalImages)) {
            const pct = Math.min(92, Math.round(10 + (completedImages / Math.max(1, totalImages)) * 82));
            const mbSaved = (runningBytes / (1024 * 1024)).toFixed(1);
            onProgress(
              pct,
              `फोटो व माहिती ऑफलाईन जतन सुरू: ${completedImages}/${totalImages} फोटो (${mbSaved} MB)`
            );
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, Math.max(1, totalImages)) }, () => worker())
      );

      // Prepare & pin ALL species' encyclopedia stories ("कथा") & offline photo galleries ("फोटो")
      if (onProgress) {
        onProgress(95, `सर्व ${allSpecies.length} प्रजातींच्या कथा, ओळख नोंदी व फोटो संच ऑफलाईन जतन करत आहे...`);
      }
      const allSavedPhotos = await dbService.getAllPhotos().catch(() => []);
      markAllSpeciesEncyclopediaOfflineReady(allSpecies, allSavedPhotos);

      // Refresh app shell one more time so SW & caches are consistent
      if (onProgress) {
        onProgress(98, 'ॲप शेल (HTML/JS/CSS), कुरण SOP व शब्दकोश अंतिम तपासणी...');
      }
      await this.ensureAppShellCached().catch(() => {});

      const blobStats = await dbService.getOfflineBlobStats();
      if (blobStats.count === 0) {
        return {
          ok: false,
          count: 0,
          speciesCount: allSpecies.length,
          totalBytes: 0,
          newlyDownloaded,
          alreadyCached,
          failedCount,
          error: 'फोटो डाऊनलोड होऊ शकले नाहीत. कृपया इंटरनेट कनेक्शन तपासून पुन्हा प्रयत्न करा.'
        };
      }

      const mbFinal = (blobStats.totalBytes / (1024 * 1024)).toFixed(1);
      const now = Date.now();
      this.lastUpdatedAt = now;

      // Also fetch current version hashes if online in web preview (skip /api in standalone APK)
      try {
        if (navigator.onLine && !isStandaloneApkMode()) {
          const vmRes = await fetch('/api/offline-package/version-manifest.json', {
            cache: 'no-store',
            signal: AbortSignal.timeout(5000)
          });
          if (vmRes.ok) {
            const vm = await vmRes.json();
            if (vm?.speciesVersions) {
              const vers: Record<string, string> = {};
              for (const [id, info] of Object.entries<any>(vm.speciesVersions)) {
                if (info?.version) vers[id] = info.version;
              }
              this.localSpeciesVersions = vers;
              localStorage.setItem(OFFLINE_SPECIES_VERSIONS_KEY, JSON.stringify(vers));
            }
          }
        }
      } catch {}

      try {
        localStorage.setItem(OFFLINE_READY_FLAG_KEY, 'true');
        localStorage.setItem('offline_ready', 'true');
        localStorage.setItem('grass_field_offline_downloaded_v3', 'true');
        localStorage.setItem('grass_field_offline_timestamp', String(now));
        localStorage.setItem(OFFLINE_DATA_UPDATED_AT_KEY, String(now));
        localStorage.setItem(OFFLINE_VERSION_KEY, 'browser-cache-v3-botanical-audit');
        localStorage.setItem('offline_image_blob_count', String(blobStats.count));
        localStorage.setItem('offline_image_blob_mb', mbFinal);
      } catch {}

      this.hydrationPromise = null;

      if (onProgress) {
        onProgress(
          100,
          `✓ सर्व ${allSpecies.length} प्रजाती, ${blobStats.count} फोटो (${mbFinal} MB) व संपूर्ण कथा ऑफलाईन जतन — आता इंटरनेटशिवाय १००% सज्ज!`
        );
      }

      return {
        ok: true,
        count: blobStats.count,
        speciesCount: allSpecies.length,
        totalBytes: blobStats.totalBytes,
        newlyDownloaded,
        alreadyCached,
        failedCount
      };
    } catch (err: any) {
      return {
        ok: false,
        count: 0,
        totalBytes: 0,
        newlyDownloaded: 0,
        alreadyCached: 0,
        failedCount: 0,
        error: err?.message || 'Offline browser cache download failed'
      };
    }
  }

  /**
   * Incremental Update Engine:
   * Checks lightweight version-manifest.json on startup, downloads only changed/new species JSON
   * and uncached photos directly into IndexedDB + Browser CacheStorage.
   */
  async syncIncrementalUpdates(
    onProgress?: (statusText: string) => void
  ): Promise<IncrementalSyncResult> {
    if (this.incrementalSyncPromise) return this.incrementalSyncPromise;

    this.incrementalSyncPromise = (async (): Promise<IncrementalSyncResult> => {
      const offlineOnly =
        typeof localStorage !== 'undefined' && localStorage.getItem('offline_only_mode') === 'true';
      const isOnline =
        !isStandaloneApkMode() && typeof navigator !== 'undefined' && navigator.onLine && !offlineOnly;

      const stats = await this.hydrateOfflineCache();

      if (!isOnline) {
        return {
          checked: false,
          isInitialSetupDone: stats.isReady,
          updatedCount: 0,
          downloadedImagesCount: 0,
          updatedSpecies: [],
          updatedAt: this.getLastUpdatedAtSync(),
          dataVersion: this.dataVersion
        };
      }

      try {
        if (onProgress) onProgress('डेटा आवृत्ती तपासत आहे...');

        const manifestRes = await fetch('/api/offline-package/version-manifest.json', {
          cache: 'no-store',
          signal: AbortSignal.timeout(5500)
        });
        if (!manifestRes.ok) {
          return {
            checked: false,
            isInitialSetupDone: stats.isReady,
            updatedCount: 0,
            downloadedImagesCount: 0,
            updatedSpecies: [],
            updatedAt: this.getLastUpdatedAtSync(),
            dataVersion: this.dataVersion,
            error: `HTTP ${manifestRes.status}`
          };
        }

        const serverManifest = await manifestRes.json();
        const serverUpdatedAt = Number(serverManifest?.updatedAt || Date.now());
        const serverDataVersion = String(serverManifest?.dataVersion || '');
        const serverSpeciesMap: Record<string, { version: string; photoCount: number }> =
          serverManifest?.speciesVersions || {};

        if (!stats.isReady) {
          this.lastUpdatedAt = serverUpdatedAt;
          this.dataVersion = serverDataVersion;
          try {
            localStorage.setItem(OFFLINE_DATA_UPDATED_AT_KEY, String(serverUpdatedAt));
          } catch {}
          return {
            checked: true,
            isInitialSetupDone: false,
            updatedCount: 0,
            downloadedImagesCount: 0,
            updatedSpecies: [],
            updatedAt: serverUpdatedAt,
            dataVersion: serverDataVersion
          };
        }

        const changedIds: string[] = [];
        for (const [spId, info] of Object.entries(serverSpeciesMap)) {
          const localVer = this.localSpeciesVersions[spId];
          if (!localVer || localVer !== info.version) {
            changedIds.push(spId);
          }
        }

        if (changedIds.length === 0) {
          this.lastUpdatedAt = serverUpdatedAt;
          this.dataVersion = serverDataVersion;
          try {
            localStorage.setItem(OFFLINE_DATA_UPDATED_AT_KEY, String(serverUpdatedAt));
          } catch {}
          return {
            checked: true,
            isInitialSetupDone: true,
            updatedCount: 0,
            downloadedImagesCount: 0,
            updatedSpecies: [],
            updatedAt: serverUpdatedAt,
            dataVersion: serverDataVersion
          };
        }

        if (onProgress) {
          onProgress(`${changedIds.length} बदललेल्या प्रजाती ब्राउझर कॅशमध्ये अपडेट होत आहेत...`);
        }

        const deltaRes = await fetch('/api/offline-package/delta', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speciesIds: changedIds }),
          signal: AbortSignal.timeout(20000)
        });
        if (!deltaRes.ok) {
          return {
            checked: false,
            isInitialSetupDone: true,
            updatedCount: 0,
            downloadedImagesCount: 0,
            updatedSpecies: [],
            updatedAt: this.getLastUpdatedAtSync(),
            dataVersion: this.dataVersion,
            error: `Delta HTTP ${deltaRes.status}`
          };
        }

        const deltaJson = await deltaRes.json();
        const deltaSpecies: GrassSpecies[] = Array.isArray(deltaJson?.species)
          ? deltaJson.species
          : [];
        const deltaPhotos: Record<string, any[]> = deltaJson?.photos || {};

        let imageCache: Cache | null = null;
        let fallbackImageCache: Cache | null = null;
        if (typeof window !== 'undefined' && 'caches' in window) {
          try {
            imageCache = await caches.open(BOTANICAL_IMAGES_CACHE_NAME);
          } catch {}
          try {
            fallbackImageCache = await caches.open(BOTANICAL_FALLBACK_CACHE_NAME);
          } catch {}
        }

        let downloadedImagesCount = 0;
        let updatedSpeciesCount = 0;
        const successfullyUpdatedSpecies: GrassSpecies[] = [];

        for (const sp of deltaSpecies) {
          const spId = sp.id;
          const spPhotos = Array.isArray(deltaPhotos[spId]) ? deltaPhotos[spId] : [];
          let speciesPhotoSyncOk = true;

          for (let i = 0; i < spPhotos.length; i += 4) {
            const batch = spPhotos.slice(i, i + 4);
            await Promise.all(
              batch.map(async (p) => {
                const fetchUrl = String(p.fetchUrl || p.originalUrl || '').trim();
                const originalUrl = String(p.originalUrl || fetchUrl).trim();
                const thumbnailUrl = String(p.thumbnailUrl || originalUrl).trim();
                if (!fetchUrl.startsWith('https://')) return;

                const canonicalKey = getCanonicalKey(fetchUrl);
                this.registerAliases([fetchUrl, originalUrl, thumbnailUrl], canonicalKey);

                const exists = await dbService.hasOfflineImageBlob(canonicalKey);
                if (exists) return;

                try {
                  const rawBlob = await this.fetchReadableImageBlob(fetchUrl);
                  if (!rawBlob) {
                    speciesPhotoSyncOk = false;
                    return;
                  }
                  const optimized = await this.compressImageBlobForOffline(rawBlob, 1080, 0.85);
                  await dbService.saveOfflineImageBlob(canonicalKey, optimized);
                  downloadedImagesCount++;

                  for (const targetCache of [fallbackImageCache, imageCache].filter(Boolean) as Cache[]) {
                    for (const alias of [fetchUrl, originalUrl, thumbnailUrl]) {
                      if (alias && alias.startsWith('https://')) {
                        await targetCache
                          .put(
                            alias,
                            new Response(optimized, {
                              status: 200,
                              headers: { 'Content-Type': optimized.type || 'image/jpeg' }
                            })
                          )
                          .catch(() => {});
                      }
                    }
                  }
                } catch {
                  speciesPhotoSyncOk = false;
                }
              })
            );
          }

          await dbService.saveDynamicSpecies(sp).catch(() => {});
          successfullyUpdatedSpecies.push(sp);

          if (speciesPhotoSyncOk && serverSpeciesMap[spId]?.version) {
            this.localSpeciesVersions[spId] = serverSpeciesMap[spId].version;
          }
          updatedSpeciesCount++;
        }

        const blobStats = await dbService.getOfflineBlobStats().catch(() => ({
          count: 0,
          totalBytes: 0
        }));

        this.dataVersion = serverDataVersion;
        this.lastUpdatedAt = serverUpdatedAt;

        try {
          localStorage.setItem(OFFLINE_DATA_UPDATED_AT_KEY, String(serverUpdatedAt));
          localStorage.setItem(
            OFFLINE_SPECIES_VERSIONS_KEY,
            JSON.stringify(this.localSpeciesVersions)
          );
          localStorage.setItem('offline_image_blob_count', String(blobStats.count));
          localStorage.setItem(
            'offline_image_blob_mb',
            (blobStats.totalBytes / (1024 * 1024)).toFixed(1)
          );
        } catch {}

        return {
          checked: true,
          isInitialSetupDone: true,
          updatedCount: updatedSpeciesCount,
          downloadedImagesCount,
          updatedSpecies: successfullyUpdatedSpecies,
          updatedAt: serverUpdatedAt,
          dataVersion: serverDataVersion
        };
      } catch (err: any) {
        return {
          checked: false,
          isInitialSetupDone: stats.isReady,
          updatedCount: 0,
          downloadedImagesCount: 0,
          updatedSpecies: [],
          updatedAt: this.getLastUpdatedAtSync(),
          dataVersion: this.dataVersion,
          error: err?.message || 'Incremental update failed'
        };
      } finally {
        this.incrementalSyncPromise = null;
      }
    })();

    return this.incrementalSyncPromise;
  }

  async getOfflineStats(): Promise<OfflineStorageStats> {
    return this.hydrateOfflineCache(true);
  }

  async clearOfflineCache(): Promise<void> {
    this.aliasToCanonical.clear();
    this.memoryObjectUrlCache.forEach((obj) => {
      try {
        URL.revokeObjectURL(obj);
      } catch {}
    });
    this.memoryObjectUrlCache.clear();
    this.lastUpdatedAt = 0;
    this.localSpeciesVersions = {};
    this.dataVersion = '';
    this.hydrationPromise = null;

    await dbService.clearOfflineImageBlobs();

    if (typeof window !== 'undefined' && 'caches' in window) {
      for (const name of [BOTANICAL_IMAGES_CACHE_NAME, BOTANICAL_FALLBACK_CACHE_NAME]) {
        try {
          await caches.delete(name);
        } catch {}
      }
    }

    try {
      localStorage.removeItem(OFFLINE_READY_FLAG_KEY);
      localStorage.removeItem('offline_ready');
      localStorage.removeItem('grass_field_offline_downloaded_v3');
      localStorage.removeItem(OFFLINE_DATA_UPDATED_AT_KEY);
      localStorage.removeItem(OFFLINE_SPECIES_VERSIONS_KEY);
      localStorage.removeItem(LOCAL_ALIAS_INDEX_KEY);
      localStorage.removeItem('offline_image_blob_count');
      localStorage.removeItem('offline_image_blob_mb');
    } catch {}
  }

  /**
   * Diagnostic Health Check for Service Worker Caches:
   * Inspects `app-shell-runtime-v1`, `botanical-images-fallback-v1`, `botanical-images-cache-v1`,
   * any Workbox precache buckets, active Service Worker registration, and IndexedDB blob storage.
   */
  async runCacheHealthCheck(): Promise<SwCacheDiagnosticReport> {
    const now = Date.now();
    const timeStr = new Date(now).toLocaleTimeString('en-GB', { hour12: false });
    const logs: string[] = [];
    const pushLog = (msg: string) => logs.push(`[${timeStr}] ${msg}`);

    const cacheApiSupported = typeof window !== 'undefined' && 'caches' in window;
    const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const isDevMode = Boolean(import.meta.env.DEV);

    let swControlled = false;
    let swActiveScript: string | null = null;

    pushLog('Starting Service Worker & CacheStorage health check...');

    if (swSupported) {
      try {
        swControlled = Boolean(navigator.serviceWorker.controller);
        swActiveScript = navigator.serviceWorker.controller?.scriptURL || null;
        const regs = await navigator.serviceWorker.getRegistrations();
        const activeReg = regs.find((r) => r.active || r.waiting || r.installing);
        if (!swActiveScript && activeReg) {
          swActiveScript =
            activeReg.active?.scriptURL ||
            activeReg.waiting?.scriptURL ||
            activeReg.installing?.scriptURL ||
            null;
        }
        pushLog(
          swControlled
            ? `SW Controller: ACTIVE (${swActiveScript || '/sw.js'})`
            : activeReg
            ? `SW Registered (awaiting reload/claim): ${swActiveScript || '/sw.js'}`
            : 'SW Status: Not yet registered (reload once while online to activate /sw.js)'
        );
      } catch (err: any) {
        pushLog(`SW inspection warning: ${err?.message || 'Unable to inspect service worker'}`);
      }
    } else {
      pushLog('Service Worker API not available in this browser context.');
    }

    let allCacheNames: string[] = [];
    const buckets: CacheBucketHealth[] = [];

    const inspectBucket = async (cacheName: string, exists: boolean): Promise<CacheBucketHealth> => {
      if (!exists || !cacheApiSupported) {
        pushLog(`[${cacheName}] Cache not created yet (0 items)`);
        return {
          cacheName,
          exists: false,
          totalEntries: 0,
          verifiedCount: 0,
          corruptOrEmptyCount: 0,
          opaqueCount: 0,
          sampleAssets: []
        };
      }

      try {
        const cache = await caches.open(cacheName);
        const requests = await cache.keys();
        let verifiedCount = 0;
        let corruptOrEmptyCount = 0;
        let opaqueCount = 0;
        const sampleAssets: string[] = [];

        for (const req of requests) {
          try {
            const resp = await cache.match(req, { ignoreVary: true });
            if (resp && (resp.ok || resp.status === 200 || resp.type === 'opaque')) {
              verifiedCount++;
              if (resp.type === 'opaque') opaqueCount++;
              if (sampleAssets.length < 5) {
                try {
                  const u = new URL(req.url);
                  sampleAssets.push(u.origin === window.location.origin ? u.pathname : `${u.hostname}${u.pathname}`);
                } catch {
                  sampleAssets.push(req.url);
                }
              }
            } else {
              corruptOrEmptyCount++;
            }
          } catch {
            corruptOrEmptyCount++;
          }
        }

        pushLog(
          `[${cacheName}] Verified ${verifiedCount} / ${requests.length} cached items OK` +
            (opaqueCount > 0 ? ` (${opaqueCount} opaque)` : '') +
            (corruptOrEmptyCount > 0 ? ` | ${corruptOrEmptyCount} invalid` : '')
        );
        if (sampleAssets.length > 0) {
          pushLog(`[${cacheName}] Samples: ${sampleAssets.join(', ')}`);
        }

        return {
          cacheName,
          exists: true,
          totalEntries: requests.length,
          verifiedCount,
          corruptOrEmptyCount,
          opaqueCount,
          sampleAssets
        };
      } catch (err: any) {
        pushLog(`[${cacheName}] Error reading cache: ${err?.message || 'Unknown error'}`);
        return {
          cacheName,
          exists: false,
          totalEntries: 0,
          verifiedCount: 0,
          corruptOrEmptyCount: 0,
          opaqueCount: 0,
          sampleAssets: []
        };
      }
    };

    if (cacheApiSupported) {
      try {
        allCacheNames = await caches.keys();
        pushLog(`CacheStorage buckets found (${allCacheNames.length}): ${allCacheNames.join(', ') || 'none'}`);

        const targetBuckets = new Set<string>([
          APP_SHELL_CACHE_NAME,
          BOTANICAL_FALLBACK_CACHE_NAME,
          BOTANICAL_IMAGES_CACHE_NAME,
          ...allCacheNames.filter((n) => n.startsWith('workbox-precache'))
        ]);

        for (const name of targetBuckets) {
          const exists = allCacheNames.includes(name);
          const result = await inspectBucket(name, exists);
          buckets.push(result);
        }
      } catch (err: any) {
        pushLog(`CacheStorage API error: ${err?.message || 'Permission or storage error'}`);
      }
    } else {
      pushLog('CacheStorage API (window.caches) is unavailable in this browser/context.');
    }

    const idbStats = await dbService.getOfflineBlobStats().catch(() => ({ count: 0, totalBytes: 0 }));
    pushLog(
      `[IndexedDB offline_image_blobs] ${idbStats.count} cached botanical images (${(
        idbStats.totalBytes /
        (1024 * 1024)
      ).toFixed(2)} MB)`
    );

    let storageUsageBytes: number | undefined;
    let storageQuotaBytes: number | undefined;
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        storageUsageBytes = est.usage;
        storageQuotaBytes = est.quota;
        if (typeof est.usage === 'number' && typeof est.quota === 'number') {
          pushLog(
            `Browser Quota: ${(est.usage / (1024 * 1024)).toFixed(2)} MB used of ${(
              est.quota /
              (1024 * 1024)
            ).toFixed(0)} MB`
          );
        }
      }
    } catch {}

    const totalSwCachedItems = buckets.reduce((sum, b) => sum + b.verifiedCount, 0);
    pushLog(
      `Diagnostic complete: ${totalSwCachedItems} total verified CacheStorage items + ${idbStats.count} IndexedDB image blobs.`
    );

    return {
      timestamp: now,
      cacheApiSupported,
      swSupported,
      swControlled,
      swActiveScript,
      isDevMode,
      allCacheNames,
      buckets,
      totalSwCachedItems,
      idbBlobCount: idbStats.count,
      idbBlobBytes: idbStats.totalBytes,
      storageUsageBytes,
      storageQuotaBytes,
      logs
    };
  }
}

export const offlineCacheService = new OfflineBrowserCacheService();
