import React, { useEffect, useMemo, useState } from 'react';
import { dbService } from '../services/db';
import { offlineCacheService } from '../services/offlineCacheService';
import { offlineImageQueue } from '../services/offlineImageQueue';
import {
  NATIVE_MEDIA_UPDATED_EVENT,
  resolveNativePhotoSrcSync,
  resolveNativePhotoSrcAsync,
  resolveBundledStaticPhoto
} from '../services/nativeStorage';
import { isStandaloneApkMode } from '../config/offlineMediaConfig';

interface CachedImgProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  /** Optional ordered fallback URLs (e.g. gallery photos + botanical SVG) tried automatically if primary fails */
  fallbackSrcs?: string[];
  fallback?: React.ReactNode;
  /** Species ID for Pre-fetch Offline Image Queue micro-thumbnail & progressive full-res support */
  speciesId?: string;
  /**
   * When true (default), uses the single-per-species extracted offline HD photo pack image
   * (`GrassFieldNotebook/species_images/<id>.jpg`) as Priority 1.
   * Set to false for secondary slides (index > 0) or manual uploads in a multi-photo slideshow
   * so slide 2, 3, 4... display their own unique photographs instead of repeating slide 0.
   */
  usePrimarySpeciesOverride?: boolean;
  /**
   * 'thumbnail': In low-bandwidth or offline mode, avoids heavy remote full-res downloads and displays
   *              pre-fetched offline placeholder thumbnails (IndexedDB micro-thumb or botanical SVG).
   * 'progressive': Used when user selects a specific species — displays placeholder thumbnail instantly
   *                while progressively loading & caching the full-resolution version for offline use.
   */
  lowBandwidthMode?: 'thumbnail' | 'progressive';
}

/**
 * Browser-Cache, IndexedDB & Pre-fetch Offline Image Queue Component:
 * 1. Synchronously uses hydrated in-memory ObjectURL if available (0ms load, zero network).
 * 2. On low-bandwidth / offline connections in 'thumbnail' mode, serves pre-fetched tiny
 *    IndexedDB thumbnails or botanical SVG placeholders without burning mobile data.
 * 3. In 'progressive' mode (selected species), shows the placeholder thumbnail immediately
 *    and crossfades smoothly into full-resolution as it downloads and saves into IndexedDB.
 */
export const CachedImg = React.forwardRef<HTMLImageElement, CachedImgProps>(({
  src,
  fallbackSrcs = [],
  fallback = null,
  speciesId,
  usePrimarySpeciesOverride = true,
  lowBandwidthMode = 'progressive',
  onError,
  onLoad,
  alt = '',
  className = '',
  referrerPolicy = 'no-referrer',
  ...rest
}, ref) => {
  const allowPrimaryOverride = Boolean(speciesId && usePrimarySpeciesOverride);
  const candidates = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const u of [src, ...fallbackSrcs]) {
      if (u && typeof u === 'string' && !seen.has(u)) {
        seen.add(u);
        list.push(u);
      }
    }
    return list;
  }, [src, fallbackSrcs.join('|')]);

  const svgPlaceholder = useMemo(
    () => candidates.find((u) => u.startsWith('data:image/svg+xml')) || '',
    [candidates]
  );

  const [queueMode, setQueueMode] = useState(() => offlineImageQueue.getSnapshot().networkMode);
  const [thumbVersion, setThumbVersion] = useState(0);
  const [packVersion, setPackVersion] = useState(0);

  useEffect(() => {
    if (!speciesId) return;
    let prevThumb = offlineImageQueue.getPlaceholderThumbUrlSync(speciesId);
    let prevMode = offlineImageQueue.getSnapshot().networkMode;
    const unsubQueue = offlineImageQueue.subscribe((snap) => {
      if (snap.networkMode !== prevMode) {
        prevMode = snap.networkMode;
        setQueueMode(snap.networkMode);
      }
      const nextThumb = offlineImageQueue.getPlaceholderThumbUrlSync(speciesId);
      if (nextThumb && nextThumb !== prevThumb) {
        prevThumb = nextThumb;
        setThumbVersion((v) => v + 1);
      }
    });
    const handlePackUpdate = () => {
      setPackVersion((v) => v + 1);
      setFailedCompletely(false);
    };
    window.addEventListener(NATIVE_MEDIA_UPDATED_EVENT, handlePackUpdate);
    return () => {
      unsubQueue();
      window.removeEventListener(NATIVE_MEDIA_UPDATED_EVENT, handlePackUpdate);
    };
  }, [speciesId]);

  const [candidateIndex, setCandidateIndex] = useState(0);
  const currentCandidate = candidates[candidateIndex] || '';

  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    // Priority 1: Extracted HD photo in GrassFieldNotebook/species_images/ (ONLY for primary species photo)
    const nativePhotoSync = allowPrimaryOverride && speciesId ? resolveNativePhotoSrcSync(speciesId) : null;
    if (nativePhotoSync) return nativePhotoSync;

    if (!currentCandidate) return '';
    const syncHit =
      offlineCacheService.getCachedUrlSync(currentCandidate) ||
      dbService.getCachedObjectUrlSync(currentCandidate);
    if (syncHit) return syncHit;

    // On low-bandwidth / offline list cards, immediately display placeholder thumbnail without remote fetch
    if (
      lowBandwidthMode === 'thumbnail' &&
      (queueMode === 'offline' || queueMode === 'low-bandwidth') &&
      currentCandidate.startsWith('http')
    ) {
      const tinyThumb = speciesId ? offlineImageQueue.getPlaceholderThumbUrlSync(speciesId) : null;
      return tinyThumb || svgPlaceholder || currentCandidate;
    }

    // In progressive mode on a selected species primary photo, show cached micro-thumbnail immediately while full-res resolves
    if (lowBandwidthMode === 'progressive' && allowPrimaryOverride && speciesId && currentCandidate.startsWith('http')) {
      const tinyThumb = offlineImageQueue.getPlaceholderThumbUrlSync(speciesId);
      if (tinyThumb) return tinyThumb;
    }

    return currentCandidate;
  });

  const [isShowingPlaceholderThumb, setIsShowingPlaceholderThumb] = useState(false);
  const [failedCompletely, setFailedCompletely] = useState(false);
  const [proxyAttempted, setProxyAttempted] = useState(false);

  // Reset to first candidate whenever primary `src` changes
  useEffect(() => {
    setCandidateIndex(0);
    setFailedCompletely(false);
    setProxyAttempted(false);
  }, [src]);

  useEffect(() => {
    let active = true;
    setProxyAttempted(false);

    // Priority 1 (Sync): Extracted HD photo in GrassFieldNotebook/species_images/ (primary slide only)
    const nativePhotoSync = allowPrimaryOverride && speciesId ? resolveNativePhotoSrcSync(speciesId) : null;
    if (nativePhotoSync) {
      setResolvedSrc(nativePhotoSync);
      setIsShowingPlaceholderThumb(false);
      setFailedCompletely(false);
      return;
    }

    if (!currentCandidate) {
      if (allowPrimaryOverride && speciesId) {
        (async () => {
          const nativeAsync = await resolveNativePhotoSrcAsync(speciesId);
          if (!active) return;
          if (nativeAsync) {
            setResolvedSrc(nativeAsync);
            setIsShowingPlaceholderThumb(false);
            setFailedCompletely(false);
            return;
          }
          const bundledStatic = await resolveBundledStaticPhoto(speciesId);
          if (!active) return;
          if (bundledStatic) {
            setResolvedSrc(bundledStatic);
            setIsShowingPlaceholderThumb(false);
            setFailedCompletely(false);
            return;
          }
          setResolvedSrc('');
          setIsShowingPlaceholderThumb(false);
        })();
        return () => {
          active = false;
        };
      }
      setResolvedSrc('');
      setIsShowingPlaceholderThumb(false);
      return;
    }

    const syncHit =
      offlineCacheService.getCachedUrlSync(currentCandidate) ||
      dbService.getCachedObjectUrlSync(currentCandidate);
    if (syncHit) {
      setResolvedSrc(syncHit);
      setIsShowingPlaceholderThumb(false);
      return;
    }

    if (currentCandidate.startsWith('native-photo://')) {
      (async () => {
        const blobUrl = await dbService.getOfflineImageObjectUrl(currentCandidate).catch(() => null);
        if (!active) return;
        if (blobUrl) {
          setResolvedSrc(blobUrl);
          setIsShowingPlaceholderThumb(false);
          setFailedCompletely(false);
        } else if (candidateIndex + 1 < candidates.length) {
          setCandidateIndex((idx) => idx + 1);
        } else {
          setFailedCompletely(true);
        }
      })();
      return () => {
        active = false;
      };
    }

    if (!currentCandidate.startsWith('http')) {
      setResolvedSrc(currentCandidate);
      setIsShowingPlaceholderThumb(false);
      return;
    }

    const isConstrained = queueMode === 'offline' || queueMode === 'low-bandwidth';

    (async () => {
      // Priority 1 (Async): Extracted HD photo in GrassFieldNotebook/species_images/ (primary slide only)
      if (allowPrimaryOverride && speciesId) {
        const nativeAsync = await resolveNativePhotoSrcAsync(speciesId);
        if (!active) return;
        if (nativeAsync) {
          setResolvedSrc(nativeAsync);
          setIsShowingPlaceholderThumb(false);
          return;
        }

        // Priority 2: Bundled static image in public/bundled-media/images/ (primary slide only)
        const bundledStatic = await resolveBundledStaticPhoto(speciesId);
        if (!active) return;
        if (bundledStatic) {
          setResolvedSrc(bundledStatic);
          setIsShowingPlaceholderThumb(false);
          return;
        }
      }

      const localObjUrl = await offlineCacheService.readImageObjectUrl(currentCandidate);
      if (!active) return;

      // Priority 3: IndexedDB / CacheStorage cached full-res image
      if (localObjUrl) {
        setResolvedSrc(localObjUrl);
        setIsShowingPlaceholderThumb(false);
        return;
      }

      // 2. Low-bandwidth or Offline List Thumbnail Mode: NEVER fire remote full-res HTTP downloads!
      if (lowBandwidthMode === 'thumbnail' && isConstrained) {
        const tinyThumb = speciesId
          ? offlineImageQueue.getPlaceholderThumbUrlSync(speciesId) ||
            (await offlineImageQueue.readPlaceholderThumbUrl(speciesId))
          : null;
        if (!active) return;
        if (tinyThumb) {
          setResolvedSrc(tinyThumb);
          setIsShowingPlaceholderThumb(true);
          return;
        }
        if (svgPlaceholder) {
          setResolvedSrc(svgPlaceholder);
          setIsShowingPlaceholderThumb(true);
          return;
        }
      }

      // 3. Offline in Progressive Mode (selected species): display pre-fetched offline micro-thumbnail or SVG!
      if (queueMode === 'offline') {
        const tinyThumb = speciesId
          ? offlineImageQueue.getPlaceholderThumbUrlSync(speciesId) ||
            (await offlineImageQueue.readPlaceholderThumbUrl(speciesId))
          : null;
        if (!active) return;
        if (tinyThumb) {
          setResolvedSrc(tinyThumb);
          setIsShowingPlaceholderThumb(true);
          return;
        }
        if (svgPlaceholder) {
          setResolvedSrc(svgPlaceholder);
          setIsShowingPlaceholderThumb(true);
          return;
        }
      }

      // 4. Online Progressive Mode (selected species primary slide): show cached micro-thumb first, then swap to full-res cleanly
      if (lowBandwidthMode === 'progressive' && allowPrimaryOverride && speciesId) {
        const tinyThumb =
          offlineImageQueue.getPlaceholderThumbUrlSync(speciesId) ||
          (await offlineImageQueue.readPlaceholderThumbUrl(speciesId));
        if (!active) return;
        if (tinyThumb) {
          setResolvedSrc(tinyThumb);
          setIsShowingPlaceholderThumb(true);
          const preloader = new Image();
          preloader.referrerPolicy = 'no-referrer';
          preloader.onload = () => {
            if (!active) return;
            setResolvedSrc(currentCandidate);
            setIsShowingPlaceholderThumb(false);
          };
          preloader.onerror = () => {
            if (!active) return;
            setResolvedSrc(currentCandidate);
          };
          preloader.src = currentCandidate;
          return;
        }
      }

      setResolvedSrc(currentCandidate);
      setIsShowingPlaceholderThumb(false);
    })();

    return () => {
      active = false;
    };
  }, [currentCandidate, queueMode, lowBandwidthMode, speciesId, allowPrimaryOverride, svgPlaceholder, thumbVersion, packVersion]);

  const mountedRef = React.useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleImgError = async (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    // Capture DOM node synchronously BEFORE any await (React clears e.currentTarget to null asynchronously)
    const imgEl = e.currentTarget || (e.target instanceof HTMLImageElement ? e.target : null);

    // 1. Try local cache / pre-fetched thumb / server proxy for current HTTP candidate before advancing
    if (currentCandidate && !resolvedSrc.startsWith('blob:') && currentCandidate.startsWith('http')) {
      const localObjUrl = await offlineCacheService.readImageObjectUrl(currentCandidate);
      if (!mountedRef.current) return;
      if (localObjUrl) {
        setResolvedSrc(localObjUrl);
        setIsShowingPlaceholderThumb(false);
        return;
      }

      const isOnline =
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        (typeof localStorage === 'undefined' || localStorage.getItem('offline_only_mode') !== 'true');

      if (!isOnline && speciesId) {
        const tinyThumb = await offlineImageQueue.readPlaceholderThumbUrl(speciesId);
        if (!mountedRef.current) return;
        if (tinyThumb) {
          setResolvedSrc(tinyThumb);
          setIsShowingPlaceholderThumb(true);
          return;
        }
      }

      if (!isStandaloneApkMode() && isOnline && !proxyAttempted && currentCandidate.startsWith('https://')) {
        try {
          const host = new URL(currentCandidate).hostname.toLowerCase();
          const proxyHosts = [
            'inaturalist-open-data.s3.amazonaws.com',
            'static.inaturalist.org',
            'upload.wikimedia.org',
            'thumb.wikimedia.org',
            'commons.wikimedia.org',
            's3.amazonaws.com',
            'indiabiodiversity.org'
          ];
          if (proxyHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
            setProxyAttempted(true);
            setResolvedSrc(`/api/offline-image-proxy?url=${encodeURIComponent(currentCandidate)}`);
            return;
          }
        } catch {}
      }
    }

    if (!mountedRef.current) return;

    // 1b. If an extracted/cached local src failed (e.g., cleared storage), fall back cleanly to currentCandidate
    if (currentCandidate && resolvedSrc && resolvedSrc !== currentCandidate) {
      setResolvedSrc(currentCandidate);
      return;
    }

    // 2. Cascade smoothly to the next candidate URL (e.g. gallery image or SVG botanical fallback)
    if (candidateIndex + 1 < candidates.length) {
      setCandidateIndex((idx) => idx + 1);
      return;
    }

    // 3. Only if all candidates are exhausted, invoke parent onError safely with preserved currentTarget
    if (onError) {
      const prevSrc = imgEl?.src || '';
      const safeEvent =
        imgEl && !e.currentTarget
          ? (Object.create(e, {
              currentTarget: { value: imgEl, enumerable: true, configurable: true },
              target: { value: imgEl, enumerable: true, configurable: true }
            }) as React.SyntheticEvent<HTMLImageElement, Event>)
          : e;
      onError(safeEvent);
      if (imgEl?.src && imgEl.src !== prevSrc) {
        return;
      }
    }

    setFailedCompletely(true);
  };

  if ((!currentCandidate && !resolvedSrc) || (failedCompletely && fallback)) {
    return <>{fallback}</>;
  }

  if (failedCompletely) {
    return null;
  }

  const progressiveClass =
    lowBandwidthMode === 'progressive' && isShowingPlaceholderThumb && queueMode !== 'offline'
      ? 'opacity-85 transition-opacity duration-200'
      : 'transition-opacity duration-200';

  const effectiveLoading = rest.loading ?? (lowBandwidthMode === 'thumbnail' ? 'lazy' : 'eager');
  const effectiveDecoding = rest.decoding ?? 'async';

  return (
    <img
      ref={ref}
      src={resolvedSrc || currentCandidate || undefined}
      alt={alt}
      referrerPolicy={referrerPolicy}
      loading={effectiveLoading}
      decoding={effectiveDecoding}
      onLoad={onLoad}
      onError={handleImgError}
      className={`${className} ${progressiveClass}`.trim()}
      {...rest}
    />
  );
});

CachedImg.displayName = 'CachedImg';
