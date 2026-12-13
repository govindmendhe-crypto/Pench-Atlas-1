import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Camera,
  GitCompare,
  MapPin,
  Volume2,
  Square,
  CheckCircle2,
  Loader2,
  Wifi,
  WifiOff,
  Feather,
  Compass,
  BookOpen,
  ArrowRightLeft,
  Maximize2,
  RefreshCw,
  HeartHandshake
} from 'lucide-react';
import { GrassPhoto, GrassSpecies, Language } from '../types';
import { CachedImg } from './CachedImg';
import { isStandaloneApkMode } from '../config/offlineMediaConfig';
import {
  OnlineEncyclopediaPhoto,
  OnlineGalleryPayload,
  OnlineWondersPayload,
  EncyclopediaPhotoCategory,
  getCachedEncyclopediaGallery,
  saveCachedEncyclopediaGallery,
  getCachedEncyclopediaWonders,
  saveCachedEncyclopediaWonders,
  cacheSingleEncyclopediaPhotoOffline,
  isSpeciesPinnedOffline,
  buildOfflineEncyclopediaGallery,
  buildOfflineEncyclopediaWonders,
  cleanPureDevanagariUiText
} from '../services/encyclopediaCache';
import { findClosestLookAlikes } from '../utils/lookAlikeHelper';
import { healthMonitor } from '../services/healthMonitor';
import { generateBotanicalSvg } from '../utils/grassVisuals';
import { toMarathiNumerals } from '../utils/translationEngine';
import { aiVoicePlayer, AiVoiceSnapshot } from '../services/aiVoicePlayer';
import { buildDetailedSpeciesVoiceScript } from '../utils/speciesVoiceScript';
import { ReadableBulletList } from './ReadableBulletList';

interface OnlineEncyclopediaPanelProps {
  species: GrassSpecies;
  allSpecies: GrassSpecies[];
  cachedPhotos: GrassPhoto[];
  currentLang: Language;
  onCompareWith: (primary: GrassSpecies, lookAlike: GrassSpecies) => void;
  onZoomPhoto: (photo: {
    url: string;
    title: string;
    photographer: string;
    license: string;
    source: string;
    caption: string;
  }) => void;
  onPhotosUpdated?: () => void;
  onUniquePhotosReady?: (photos: OnlineEncyclopediaPhoto[]) => void;
}

type EncyclopediaTab = 'wonders' | 'photos' | 'lookalikes' | 'map';
type PhotoFilter = 'all' | EncyclopediaPhotoCategory;

// Project India lat/lng (lat 6..36, lng 68..97) into clean SVG box 260x290
function projectIndiaCoord(lat: number, lng: number): { x: number; y: number } {
  const minLng = 67.5;
  const maxLng = 97.5;
  const minLat = 6.5;
  const maxLat = 36.5;
  const x = ((Math.min(maxLng, Math.max(minLng, lng)) - minLng) / (maxLng - minLng)) * 220 + 20;
  const y = ((maxLat - Math.min(maxLat, Math.max(minLat, lat))) / (maxLat - minLat)) * 246 + 20;
  return { x, y };
}

export const OnlineEncyclopediaPanel: React.FC<OnlineEncyclopediaPanelProps> = ({
  species,
  allSpecies,
  cachedPhotos,
  currentLang,
  onCompareWith,
  onZoomPhoto,
  onUniquePhotosReady
}) => {
  const [activeTab, setActiveTab] = useState<EncyclopediaTab>('wonders');
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>('all');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined'
      ? navigator.onLine && (typeof localStorage === 'undefined' || localStorage.getItem('offline_only_mode') !== 'true')
      : true
  );

  // Always seed immediately with saved cache OR built-in rich offline data (so offline is 0ms & never blank)
  const offlineGallerySeed = useMemo(
    () => buildOfflineEncyclopediaGallery(species, cachedPhotos),
    [species, cachedPhotos]
  );
  const offlineWondersSeed = useMemo(
    () => buildOfflineEncyclopediaWonders(species, currentLang),
    [species, currentLang]
  );

  const [gallery, setGallery] = useState<OnlineGalleryPayload>(() => {
    const cached = getCachedEncyclopediaGallery(species.id);
    if (cached && cached.photos.length > 0) return cached;
    return offlineGallerySeed;
  });

  // Notify parent SpeciesDetail hero slideshow whenever unique photos (offline or online) are ready
  useEffect(() => {
    if (onUniquePhotosReady && gallery?.photos) {
      onUniquePhotosReady(gallery.photos);
    }
  }, [gallery?.photos, onUniquePhotosReady]);

  const [wonders, setWonders] = useState<OnlineWondersPayload>(() => {
    const cached = getCachedEncyclopediaWonders(species.id, currentLang);
    if (cached && !cached.isOfflineFallback) return cached;
    return offlineWondersSeed;
  });

  const [loadingGallery, setLoadingGallery] = useState(false);
  const [loadingWonders, setLoadingWonders] = useState(false);
  const [wondersError, setWondersError] = useState<string | null>(null);
  const [isPinnedOffline, setIsPinnedOffline] = useState<boolean>(() => isSpeciesPinnedOffline(species.id));

  // Synced with shared singleton AI Voice Player so top bar & encyclopedia button stay unified
  const [voiceSnap, setVoiceSnap] = useState<AiVoiceSnapshot>(() => aiVoicePlayer.getSnapshot());
  const [showVoicePoints, setShowVoicePoints] = useState(false);
  useEffect(() => aiVoicePlayer.subscribe(setVoiceSnap), []);

  const detailedBriefing = useMemo(
    () => buildDetailedSpeciesVoiceScript(species, currentLang),
    [species, currentLang]
  );

  const isAnyPointPlaying =
    voiceSnap.activeSpeciesId === species.id ||
    Boolean(voiceSnap.activeSpeciesId && voiceSnap.activeSpeciesId.startsWith(`${species.id}__pt_`));

  const handlePlaySinglePoint = (pointId: string, pointText: string) => {
    const targetId = `${species.id}__pt_${pointId}`;
    if (
      voiceSnap.activeSpeciesId === targetId &&
      (voiceSnap.status === 'playing' || voiceSnap.status === 'connecting')
    ) {
      aiVoicePlayer.stop();
      return;
    }
    aiVoicePlayer.unlockAudio();
    void aiVoicePlayer.speak({
      speciesId: targetId,
      text: pointText,
      lang: currentLang,
      isAutoStart: false
    });
  };

  const isThisSpeciesSpeaking =
    voiceSnap.activeSpeciesId === species.id && voiceSnap.status === 'playing';
  const isThisSpeciesLoading =
    voiceSnap.activeSpeciesId === species.id && voiceSnap.status === 'connecting';
  const audioState: 'idle' | 'loading' | 'playing' = isThisSpeciesLoading
    ? 'loading'
    : isThisSpeciesSpeaking
    ? 'playing'
    : 'idle';
  const audioSourceLabel = isThisSpeciesSpeaking
    ? voiceSnap.engine === 'offline_ai_vault'
      ? currentLang === 'mr'
        ? 'ऑफलाईन जतन AI आवाज सुरू'
        : currentLang === 'hi'
        ? 'ऑफ़लाइन सहेजा AI आवाज़ चालू'
        : 'Offline Saved AI Voice'
      : voiceSnap.engine === 'ai_stream'
      ? currentLang === 'mr'
        ? 'AI आवाज मार्गदर्शक सुरू'
        : currentLang === 'hi'
        ? 'AI आवाज़ गाइड चालू'
        : 'AI Voice Active'
      : voiceSnap.quotaLimited
      ? currentLang === 'mr'
        ? 'AI आवाज दैनंदिन मर्यादा पूर्ण · तात्पुरता डिव्हाइस आवाज'
        : currentLang === 'hi'
        ? 'AI आवाज़ दैनिक सीमा पूर्ण · अस्थायी डिवाइस आवाज़'
        : 'Daily AI Voice limit reached · Temporary device voice'
      : currentLang === 'mr'
      ? 'ऑफलाईन आवाज सुरू'
      : currentLang === 'hi'
      ? 'ऑफ़लाइन आवाज़ चालू'
      : 'Offline Voice'
    : '';

  const formatNum = (n: number) => (currentLang === 'en' ? String(n) : toMarathiNumerals(n));

  // Track online/offline changes
  useEffect(() => {
    const syncNet = () => {
      const online =
        navigator.onLine &&
        (typeof localStorage === 'undefined' || localStorage.getItem('offline_only_mode') !== 'true');
      setIsOnline(online);
    };
    window.addEventListener('online', syncNet);
    window.addEventListener('offline', syncNet);
    return () => {
      window.removeEventListener('online', syncNet);
      window.removeEventListener('offline', syncNet);
    };
  }, []);

  // Reset state cleanly when species or language changes, and auto-enhance when online!
  useEffect(() => {
    let active = true;
    setPhotoFilter('all');
    setWondersError(null);
    setIsPinnedOffline(isSpeciesPinnedOffline(species.id));

    const cachedGal = getCachedEncyclopediaGallery(species.id);
    if (cachedGal && cachedGal.photos.length > 0) {
      setGallery(cachedGal);
    } else {
      setGallery(offlineGallerySeed);
    }

    const cachedWon = getCachedEncyclopediaWonders(species.id, currentLang);
    if (cachedWon && !cachedWon.isOfflineFallback) {
      setWonders(cachedWon);
    } else {
      setWonders(offlineWondersSeed);
    }

    if (!isOnline || isStandaloneApkMode()) return;

    // 1. Auto-fetch live multi-angle unique photos + India/Pench sightings when online
    const shouldRefreshGallery =
      !cachedGal || cachedGal.isOfflineFallback || Date.now() - (cachedGal.fetchedAt || 0) > 6 * 60 * 60 * 1000;
    if (shouldRefreshGallery) {
      setLoadingGallery(true);
      fetch(
        `/api/encyclopedia/online-gallery?scientificName=${encodeURIComponent(species.scientificName)}&speciesId=${encodeURIComponent(species.id)}&commonName=${encodeURIComponent(species.englishName || species.marathiName)}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data: OnlineGalleryPayload | null) => {
          if (!active || !data) return;
          // Merge live online photos WITH offline atlas photos so we ONLY ADD images, never reduce them!
          const seen = new Set<string>();
          const mergedPhotos: OnlineEncyclopediaPhoto[] = [];
          for (const ph of [...(data.photos || []), ...offlineGallerySeed.photos]) {
            const norm = (ph.url || '').split('?')[0].trim();
            if (!norm || seen.has(norm)) continue;
            seen.add(norm);
            mergedPhotos.push(ph);
          }
          const mergedPayload: OnlineGalleryPayload = {
            ...data,
            photos: mergedPhotos.slice(0, 28),
            sightings: data.sightings?.length ? data.sightings : offlineGallerySeed.sightings,
            isOfflineFallback: false
          };
          setGallery(mergedPayload);
          saveCachedEncyclopediaGallery(species.id, mergedPayload);
          // Silently pre-cache top 3 unique photo blobs into IndexedDB so offline immediately gets richer!
          void Promise.all(
            mergedPhotos.slice(0, 3).map((ph) => cacheSingleEncyclopediaPhotoOffline(species.id, ph))
          );
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingGallery(false);
        });
    }

    // 2. ZERO-QUOTA PROTECTION: Use verified local/cached encyclopedia wonders directly (never burn Gemini quota per species view)
    setLoadingWonders(false);

    return () => {
      active = false;
    };
  }, [species.id, species.scientificName, currentLang, isOnline]);

  // Instant Streaming AI Voice Player (uses shared singleton + detailed zero-fluff species briefing)
  const handleToggleListen = () => {
    if (audioState === 'playing' || audioState === 'loading') {
      aiVoicePlayer.stop();
      return;
    }
    aiVoicePlayer.unlockAudio();
    void aiVoicePlayer.speak({
      speciesId: species.id,
      text: detailedBriefing.fullScript,
      lang: currentLang,
      isAutoStart: false
    });
  };

  const filteredPhotos = useMemo(() => {
    if (photoFilter === 'all') return gallery.photos;
    if (photoFilter === 'pench_local') {
      return gallery.photos.filter((p) => p.isPenchLocal || p.category === 'pench_local');
    }
    return gallery.photos.filter((p) => p.category === photoFilter);
  }, [gallery.photos, photoFilter]);

  const photoCategoryCounts = useMemo(() => {
    const counts: Record<PhotoFilter, number> = {
      all: gallery.photos.length,
      pench_local: gallery.photos.filter((p) => p.isPenchLocal || p.category === 'pench_local').length,
      flower: gallery.photos.filter((p) => p.category === 'flower').length,
      leaf_bark: gallery.photos.filter((p) => p.category === 'leaf_bark').length,
      seed_fruit: gallery.photos.filter((p) => p.category === 'seed_fruit').length,
      macro: gallery.photos.filter((p) => p.category === 'macro').length,
      whole_plant: gallery.photos.filter((p) => p.category === 'whole_plant').length
    };
    return counts;
  }, [gallery.photos]);

  const lookAlikes = useMemo(() => findClosestLookAlikes(species, allSpecies, 3), [species, allSpecies]);

  const currentPrimaryPhoto = useMemo(
    () =>
      healthMonitor.resolveBestImageForSpecies(species, cachedPhotos) ||
      generateBotanicalSvg(species.inflorescenceLook, species.marathiName, species.scientificName),
    [species, cachedPhotos]
  );

  const penchPin = projectIndiaCoord(21.65, 79.28);

  return (
    <section className="rounded-2xl bg-white/[0.06] border border-white/14 overflow-hidden">
      {/* Unified Mobile-First Header Strip */}
      <div className="p-3.5 sm:p-4 bg-black/25 border-b border-white/10 space-y-3">
        {/* Top Row: Clean Title + Compact Status */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-white tracking-tight inline-flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="truncate">
                  {currentLang === 'mr'
                    ? 'वनस्पती ज्ञानकोश व क्षेत्रीय नोंदी'
                    : currentLang === 'hi'
                    ? 'वनस्पति ज्ञानकोश व क्षेत्रीय तथ्य'
                    : 'Botanical Atlas & Field Notes'}
                </span>
              </h3>

              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 whitespace-nowrap ${
                  isPinnedOffline
                    ? 'bg-emerald-500/18 text-emerald-200 border-emerald-400/35'
                    : isOnline
                    ? 'bg-white/8 text-emerald-200 border-white/15'
                    : 'bg-sky-500/18 text-sky-200 border-sky-400/35'
                }`}
              >
                {isPinnedOffline ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : isOnline ? (
                  <Wifi className="w-3 h-3 shrink-0" />
                ) : (
                  <WifiOff className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {isPinnedOffline
                    ? currentLang === 'mr'
                      ? 'ऑफलाईन सज्ज'
                      : currentLang === 'hi'
                      ? 'ऑफ़लाइन सहेजा'
                      : 'Offline Ready'
                    : isOnline
                    ? currentLang === 'mr'
                      ? 'ऑनलाईन'
                      : currentLang === 'hi'
                      ? 'ऑनलाइन'
                      : 'Online'
                    : currentLang === 'mr'
                    ? 'ऑफलाईन'
                    : currentLang === 'hi'
                    ? 'ऑफ़लाइन'
                    : 'Offline'}
                </span>
              </span>
            </div>

            <p className="text-xs text-emerald-100/75 leading-snug">
              {currentLang === 'mr'
                ? 'शास्त्रीय नोंदी, दुर्मिळ फोटो, एआय आवाज मार्गदर्शन व वितरण नकाशा'
                : currentLang === 'hi'
                ? 'वैज्ञानिक तथ्य, दुर्लभ फोटो, एआई आवाज़ गाइड व वितरण नक्शा'
                : 'Field notes, multi-angle photos, AI voice briefing & sighting map'}
            </p>
          </div>

          {/* Balanced 2-Column Mobile / Inline Desktop Voice Action Row */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleToggleListen}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                audioState === 'playing'
                  ? 'bg-rose-500/90 hover:bg-rose-500 text-white border-rose-300/50 shadow-sm'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#1B1203] border-amber-200/60 shadow-sm'
              }`}
            >
              {audioState === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : audioState === 'playing' ? (
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">
                {audioState === 'loading'
                  ? currentLang === 'mr'
                    ? 'तयार होत आहे...'
                    : currentLang === 'hi'
                    ? 'तैयार हो रही है...'
                    : 'Preparing...'
                  : audioState === 'playing'
                  ? currentLang === 'mr'
                    ? 'थांबवा'
                    : currentLang === 'hi'
                    ? 'रोकें'
                    : 'Stop'
                  : currentLang === 'mr'
                  ? 'ऐका आणि शिका'
                  : currentLang === 'hi'
                  ? 'सुनें और सीखें'
                  : 'Listen & Learn'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowVoicePoints((prev) => !prev)}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                showVoicePoints
                  ? 'bg-emerald-500/22 border-emerald-300/45 text-emerald-100'
                  : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/15 text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="truncate tabular-nums">
                {currentLang === 'mr'
                  ? `स्पष्ट मुद्दे (${formatNum(detailedBriefing.bulletPoints.length)})`
                  : currentLang === 'hi'
                  ? `स्पष्ट बिंदु (${formatNum(detailedBriefing.bulletPoints.length)})`
                  : `Points (${detailedBriefing.bulletPoints.length})`}
              </span>
            </button>
          </div>
        </div>

        {audioSourceLabel && audioState === 'playing' && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-300/30 text-xs font-bold text-amber-100">
            <Volume2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">{audioSourceLabel}</span>
          </div>
        )}

        {/* Clear Structured Bullet Points for AI Sound Assistant (Read & Listen Point-by-Point) */}
        {(showVoicePoints || isAnyPointPlaying) && detailedBriefing.bulletPoints.length > 0 && (
          <div className="rounded-xl bg-black/35 border border-emerald-400/25 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <span className="text-xs font-extrabold text-amber-200 inline-flex items-center gap-1.5 min-w-0">
                <Volume2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">
                  {currentLang === 'mr'
                    ? 'एआय आवाज मार्गदर्शक — स्पष्ट मुद्दे'
                    : currentLang === 'hi'
                    ? 'एआई आवाज़ गाइड — स्पष्ट बिंदु'
                    : 'AI Sound Assistant — Clear Points'}
                </span>
              </span>
              {!isAnyPointPlaying && (
                <button
                  type="button"
                  onClick={() => setShowVoicePoints(false)}
                  className="text-[11px] font-bold text-emerald-200/80 hover:text-white cursor-pointer shrink-0"
                >
                  {currentLang === 'mr' ? 'लपवा' : currentLang === 'hi' ? 'छिपाएं' : 'Hide'}
                </button>
              )}
            </div>

            <ul className="space-y-2">
              {detailedBriefing.bulletPoints.map((pt, idx) => {
                const ptKey = `${species.id}__pt_${pt.id}`;
                const ptPlaying =
                  voiceSnap.activeSpeciesId === ptKey && voiceSnap.status === 'playing';
                const ptLoading =
                  voiceSnap.activeSpeciesId === ptKey && voiceSnap.status === 'connecting';
                return (
                  <li
                    key={pt.id}
                    className={`rounded-xl border p-2.5 flex items-start justify-between gap-2 transition-colors ${
                      ptPlaying
                        ? 'bg-amber-400/15 border-amber-300/45'
                        : 'bg-white/[0.04] border-white/10'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span className="w-5 h-5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {formatNum(idx + 1)}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-extrabold text-emerald-200 leading-snug">
                          {pt.label}
                        </p>
                        <p className="text-xs sm:text-sm text-white/92 leading-relaxed">
                          {pt.text}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePlaySinglePoint(pt.id, pt.text)}
                      className={`min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-95 ${
                        ptPlaying
                          ? 'bg-rose-500 border-rose-300/60 text-white'
                          : 'bg-white/10 hover:bg-amber-400/25 border-white/15 text-amber-200'
                      }`}
                      title={
                        ptPlaying
                          ? currentLang === 'mr'
                            ? 'थांबवा'
                            : 'Stop'
                          : currentLang === 'mr'
                          ? 'हा मुद्दा ऐका'
                          : currentLang === 'hi'
                          ? 'यह बिंदु सुनें'
                          : 'Listen to this point'
                      }
                    >
                      {ptLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : ptPlaying ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* 4-Tab Modular Segmented Switcher (Crisp Single-Line Labels on Mobile & Desktop) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-black/30 p-1.5 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('wonders')}
            className={`min-h-[40px] px-2 sm:px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'wonders'
                ? 'bg-amber-400 text-[#1B1203] shadow-sm'
                : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {currentLang === 'mr' ? 'वैज्ञानिक नोंदी' : currentLang === 'hi' ? 'वैज्ञानिक तथ्य' : 'Field Notes'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('photos')}
            className={`min-h-[40px] px-2 sm:px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'photos'
                ? 'bg-emerald-400 text-[#051B10] shadow-sm'
                : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate tabular-nums">
              {currentLang === 'mr'
                ? `दुर्मिळ फोटो (${formatNum(gallery.photos.length)})`
                : currentLang === 'hi'
                ? `दुर्लभ फोटो (${formatNum(gallery.photos.length)})`
                : `Photos (${gallery.photos.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lookalikes')}
            className={`min-h-[40px] px-2 sm:px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'lookalikes'
                ? 'bg-teal-400 text-[#041F1E] shadow-sm'
                : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {currentLang === 'mr' ? 'जुळ्या वनस्पती' : currentLang === 'hi' ? 'जुड़वाँ पौधे' : 'Look-Alikes'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`min-h-[40px] px-2 sm:px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'map'
                ? 'bg-sky-400 text-[#051829] shadow-sm'
                : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {currentLang === 'mr' ? 'वितरण नकाशा' : currentLang === 'hi' ? 'वितरण नक्शा' : 'Sighting Map'}
            </span>
          </button>
        </div>
      </div>

      {/* Body Content */}
      <div className="p-3.5 sm:p-4">
        {/* TAB 1: BOTANICAL FIELD NOTES & ECOLOGICAL RECORDS */}
        {activeTab === 'wonders' && (
          <div className="space-y-3.5">
            {loadingWonders && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-400/12 border border-amber-300/30 text-xs font-bold text-amber-100">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300 shrink-0" />
                <span>
                  {currentLang === 'mr'
                    ? 'शास्त्रीय क्षेत्रीय नोंदी व परिसंस्था माहिती आणत आहे...'
                    : currentLang === 'hi'
                    ? 'वैज्ञानिक क्षेत्रीय तथ्य और पारिस्थितिकी जानकारी ला रहे हैं...'
                    : 'Loading verified botanical & ecological notes...'}
                </span>
              </div>
            )}

            {/* Key Botanical Characteristic Banner */}
            {wonders.headlineFact && (
              <div className="rounded-xl p-3.5 bg-amber-950/30 border border-amber-400/25 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {currentLang === 'mr'
                      ? 'मुख्य वनस्पती वैशिष्ट्य'
                      : currentLang === 'hi'
                      ? 'प्रमुख वनस्पति विशेषता'
                      : 'Key Botanical Characteristic'}
                  </span>
                </div>
                <ReadableBulletList
                  text={cleanPureDevanagariUiText(wonders.headlineFact, currentLang)}
                  currentLang={currentLang}
                  tone="dark"
                  forceBullets
                  maxVisible={3}
                  className="text-xs sm:text-sm font-semibold text-white"
                />
              </div>
            )}

            {/* 2-Column Modular Cards: Notable Botanical Traits + Wildlife & Ecological Links */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Notable Botanical Traits Card */}
              {wonders.wonderFacts.length > 0 && (
                <div className="rounded-2xl p-4 bg-white/[0.06] border border-white/12 space-y-2.5">
                  <h4 className="text-sm font-extrabold text-emerald-200 flex items-center gap-2">
                    <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>
                      {currentLang === 'mr'
                        ? 'प्रमुख वैज्ञानिक वैशिष्ट्ये'
                        : currentLang === 'hi'
                        ? 'प्रमुख वैज्ञानिक विशेषताएँ'
                        : 'Notable Botanical Traits'}
                    </span>
                  </h4>
                  <ul className="space-y-2.5">
                    {wonders.wonderFacts.map((fact, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-emerald-50/95 leading-snug">
                        <span className="mt-0.5 w-5 h-5 rounded-md bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                          {formatNum(idx + 1)}
                        </span>
                        <span>{cleanPureDevanagariUiText(fact, currentLang)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Wildlife & Ecological Relationships Card */}
              {wonders.wildlifeStories.length > 0 && (
                <div className="rounded-2xl p-4 bg-white/[0.06] border border-white/12 space-y-2.5">
                  <h4 className="text-sm font-extrabold text-teal-200 flex items-center gap-2">
                    <Feather className="w-4 h-4 text-teal-300 shrink-0" />
                    <span>
                      {currentLang === 'mr'
                        ? 'वन्यजीव व परिसंस्था संबंध'
                        : currentLang === 'hi'
                        ? 'वन्यजीव व पारिस्थितिकी संबंध'
                        : 'Wildlife & Ecological Role'}
                    </span>
                  </h4>
                  <ul className="space-y-2.5">
                    {wonders.wildlifeStories.map((story, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-emerald-50/95 leading-snug">
                        <span className="mt-1.5 w-2 h-2 rounded-full bg-teal-300 shrink-0" />
                        <span>{cleanPureDevanagariUiText(story, currentLang)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Associated Fauna Record + Traditional Regional Knowledge */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {wonders.birdSoundSpotlight?.birdName && (
                <div className="rounded-2xl p-4 bg-sky-950/35 border border-sky-400/25 space-y-2">
                  <h4 className="text-sm font-extrabold text-sky-200 flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>
                      {currentLang === 'mr'
                        ? `संबंधित पक्षी व कीटक नोंद: ${cleanPureDevanagariUiText(wonders.birdSoundSpotlight.birdName, currentLang)}`
                        : currentLang === 'hi'
                        ? `संबंधित पक्षी व कीट नोंद: ${cleanPureDevanagariUiText(wonders.birdSoundSpotlight.birdName, currentLang)}`
                        : `Associated Fauna: ${wonders.birdSoundSpotlight.birdName}`}
                    </span>
                  </h4>
                  <ReadableBulletList
                    text={cleanPureDevanagariUiText(wonders.birdSoundSpotlight.whyAttracted, currentLang)}
                    currentLang={currentLang}
                    tone="dark"
                    compact
                    forceBullets
                    maxVisible={2}
                    className="text-sm text-emerald-50/95"
                  />
                  {wonders.birdSoundSpotlight.callDescription && (
                    <div className="text-xs sm:text-sm text-sky-200/90 bg-black/25 rounded-xl px-3 py-2 border border-sky-300/20">
                      <ReadableBulletList
                        text={cleanPureDevanagariUiText(wonders.birdSoundSpotlight.callDescription, currentLang)}
                        currentLang={currentLang}
                        tone="dark"
                        compact
                        maxVisible={2}
                        className="text-xs sm:text-sm text-sky-200/90"
                      />
                    </div>
                  )}
                </div>
              )}

              {wonders.villageWisdom.length > 0 && (
                <div className="rounded-2xl p-4 bg-amber-950/28 border border-amber-400/25 space-y-2">
                  <h4 className="text-sm font-extrabold text-amber-200 flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      {currentLang === 'mr'
                        ? 'पारंपरिक क्षेत्रीय ज्ञान व उपयोग'
                        : currentLang === 'hi'
                        ? 'पारंपरिक क्षेत्रीय ज्ञान व उपयोग'
                        : 'Traditional Regional Knowledge'}
                    </span>
                  </h4>
                  <ul className="space-y-2">
                    {wonders.villageWisdom.map((tip, idx) => (
                      <li key={idx} className="text-sm text-amber-50/95 leading-snug flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
                        <span>{cleanPureDevanagariUiText(tip, currentLang)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {wondersError && wonders.isOfflineFallback && (
              <p className="text-xs text-emerald-200/75">
                {currentLang === 'mr'
                  ? 'ऑफलाईन क्षेत्रीय नोंदी दाखवत आहे. नेटवर्क उपलब्ध झाल्यावर अतिरिक्त नोंदी आपोआप लोड होतील.'
                  : currentLang === 'hi'
                  ? 'ऑफ़लाइन क्षेत्रीय तथ्य दिख रहे हैं। नेटवर्क उपलब्ध होने पर अतिरिक्त तथ्य स्वतः जुड़ेंगे।'
                  : 'Showing offline field notes. Additional records load automatically when online.'}
              </p>
            )}
          </div>
        )}

        {/* TAB 2: UNIQUE MULTI-ANGLE PHOTO EXPLORER (WITH PART TABS + 1-TAP OFFLINE SAVE) */}
        {activeTab === 'photos' && (
          <div className="space-y-3.5">
            {/* Part Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: 'all', mr: 'सर्व फोटो', hi: 'सभी फोटो', en: 'All Photos' },
                  { id: 'pench_local', mr: 'पेंच व सातपुडा', hi: 'पेंच व सतपुड़ा', en: 'Pench & Satpura' },
                  { id: 'flower', mr: 'फुले', hi: 'फूल', en: 'Flowers' },
                  { id: 'leaf_bark', mr: 'पाने व साल', hi: 'पत्ते व छाल', en: 'Leaves & Bark' },
                  { id: 'seed_fruit', mr: 'फळे व बिया', hi: 'फल व बीज', en: 'Seeds & Fruits' },
                  { id: 'macro', mr: 'जवळचे दृश्य', hi: 'क्लोज़-अप', en: 'Close-Up / Macro' }
                ] as const
              ).map((tab) => {
                const count = photoCategoryCounts[tab.id];
                if (tab.id !== 'all' && count === 0) return null;
                const active = photoFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPhotoFilter(tab.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-400 text-[#051B10] border-emerald-300'
                        : 'bg-white/8 text-emerald-100/90 border-white/12 hover:bg-white/15'
                    }`}
                  >
                    {currentLang === 'mr' ? tab.mr : currentLang === 'hi' ? tab.hi : tab.en}{' '}
                    <span className="opacity-75">({formatNum(count)})</span>
                  </button>
                );
              })}

              {loadingGallery && (
                <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-bold text-amber-200 px-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{currentLang === 'mr' ? 'अजून फोटो शोधत आहे...' : 'Loading more...'}</span>
                </span>
              )}
            </div>

            {/* High-Res Photo Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredPhotos.map((ph) => {
                return (
                  <div
                    key={ph.id}
                    onClick={() =>
                      onZoomPhoto({
                        url: ph.url,
                        title: ph.caption || species.englishName,
                        photographer: ph.photographer,
                        license: ph.license,
                        source: ph.source,
                        caption: ph.locationLabel || ph.caption
                      })
                    }
                    className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-black/40 border border-white/14 hover:border-emerald-300/60 cursor-pointer transition-all"
                  >
                    <CachedImg
                      src={ph.thumbnailUrl || ph.url}
                      fallbackSrcs={[ph.url, currentPrimaryPhoto]}
                      alt={ph.caption || species.marathiName}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="pointer-events-none absolute bottom-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/60 text-white">
                        <Maximize2 className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: SIDE-BY-SIDE LOOK-ALIKE SPOTTER */}
        {activeTab === 'lookalikes' && (
          <div className="space-y-3.5">
            {wonders.lookAlikeAlert?.confusedWithName && (
              <div className="rounded-2xl p-4 bg-amber-500/14 border border-amber-300/35 space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  {currentLang === 'mr'
                    ? `यांच्यात गोंधळ होऊ शकतो: ${wonders.lookAlikeAlert.confusedWithName}`
                    : currentLang === 'hi'
                    ? `इससे भ्रम हो सकता है: ${wonders.lookAlikeAlert.confusedWithName}`
                    : `Often Confused With: ${wonders.lookAlikeAlert.confusedWithName}`}
                </p>
                <p className="text-sm sm:text-base font-semibold text-white leading-relaxed">
                  {wonders.lookAlikeAlert.decidingDifference}
                </p>
              </div>
            )}

            {lookAlikes.length > 0 ? (
              <div className="space-y-3">
                {lookAlikes.map((match) => {
                  const otherPhoto =
                    healthMonitor.resolveBestImageForSpecies(match.species, cachedPhotos) ||
                    generateBotanicalSvg(match.species.inflorescenceLook, match.species.marathiName, match.species.scientificName);
                  const diffText =
                    currentLang === 'mr'
                      ? match.reasonMr
                      : currentLang === 'hi'
                      ? match.reasonHi
                      : match.reasonEn;
                  return (
                    <div
                      key={match.species.id}
                      className="rounded-2xl p-3.5 bg-white/[0.06] border border-white/12 space-y-3"
                    >
                      <div className="grid grid-cols-2 gap-2.5">
                        {/* Current species mini card */}
                        <div className="rounded-xl overflow-hidden bg-black/35 border border-emerald-400/35">
                          <div className="aspect-[16/10] w-full overflow-hidden">
                            <CachedImg
                              src={currentPrimaryPhoto}
                              alt={species.marathiName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-2">
                            <span className="text-[10px] font-extrabold uppercase text-emerald-300">
                              {currentLang === 'mr' ? 'ही वनस्पती' : currentLang === 'hi' ? 'यह पौधा' : 'This Species'}
                            </span>
                            <p className="text-xs sm:text-sm font-bold text-white truncate">
                              {currentLang === 'en' ? species.englishName : species.marathiName}
                            </p>
                          </div>
                        </div>

                        {/* Look-alike mini card */}
                        <div className="rounded-xl overflow-hidden bg-black/35 border border-amber-400/35">
                          <div className="aspect-[16/10] w-full overflow-hidden">
                            <CachedImg
                              src={otherPhoto}
                              alt={match.species.marathiName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-2">
                            <span className="text-[10px] font-extrabold uppercase text-amber-300">
                              {currentLang === 'mr' ? 'सारखी दिसणारी' : currentLang === 'hi' ? 'मिलती-जुलती' : 'Look-Alike'}
                            </span>
                            <p className="text-xs sm:text-sm font-bold text-white truncate">
                              {currentLang === 'en' ? match.species.englishName : match.species.marathiName}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                        <p className="text-xs sm:text-sm text-emerald-50/90 leading-snug flex-1">
                          {diffText}
                        </p>
                        <button
                          type="button"
                          onClick={() => onCompareWith(species, match.species)}
                          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#041F1E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>
                            {currentLang === 'mr'
                              ? 'संपूर्ण फरक पहा'
                              : currentLang === 'hi'
                              ? 'पूरा अंतर देखें'
                              : 'Full Compare'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-emerald-100/80">
                {currentLang === 'mr'
                  ? 'ही वनस्पती खूप वेगळी आहे — यादीत हिच्याशी गोंधळ होईल अशी जुळी प्रजाती नाही.'
                  : 'This species is very distinctive with no close look-alike confusion in the local atlas.'}
              </p>
            )}
          </div>
        )}

        {/* TAB 4: LIVE INDIA & PENCH SIGHTING MAP */}
        {activeTab === 'map' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            {/* Custom Crisp Dark Botanical India + Maharashtra + Pench SVG Map */}
            <div className="md:col-span-6 rounded-2xl bg-[#04170E]/90 border border-white/14 p-3 flex flex-col items-center">
              <svg
                viewBox="0 0 260 290"
                className="w-full max-w-[260px] h-auto"
                role="img"
                aria-label="India and Pench Sighting Distribution Map"
              >
                {/* Subtle coordinate grid */}
                <g stroke="rgba(167, 243, 208, 0.08)" strokeWidth="0.7" strokeDasharray="3 3">
                  <line x1="20" y1="80" x2="240" y2="80" />
                  <line x1="20" y1="145" x2="240" y2="145" />
                  <line x1="20" y1="210" x2="240" y2="210" />
                  <line x1="85" y1="20" x2="85" y2="266" />
                  <line x1="150" y1="20" x2="150" y2="266" />
                </g>

                {/* Simplified India landmass silhouette */}
                <path
                  d="M 88,26 L 116,22 L 130,42 L 124,62 L 142,74 L 168,84 L 204,88 L 234,78 L 242,96 L 222,120 L 210,110 L 184,118 L 166,144 L 146,162 L 128,198 L 112,248 L 101,260 L 89,240 L 76,192 L 62,158 L 54,132 L 32,126 L 44,106 L 38,94 L 62,84 L 74,56 Z"
                  fill="rgba(16, 185, 129, 0.14)"
                  stroke="rgba(110, 231, 183, 0.45)"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />

                {/* Maharashtra & Satpura-Pench Belt highlight */}
                <path
                  d="M 62,146 L 116,138 L 126,154 L 108,176 L 72,184 L 60,164 Z"
                  fill="rgba(251, 191, 36, 0.18)"
                  stroke="rgba(252, 211, 77, 0.55)"
                  strokeWidth="1.2"
                />

                {/* Sighting points from iNaturalist, GBIF, or Offline Atlas */}
                {gallery.sightings.map((pt, idx) => {
                  const { x, y } = projectIndiaCoord(pt.lat, pt.lng);
                  return (
                    <circle
                      key={`${pt.lat}_${pt.lng}_${idx}`}
                      cx={x}
                      cy={y}
                      r={pt.isPenchRegion ? 4.2 : 3}
                      fill={pt.isPenchRegion ? '#FBBF24' : '#34D399'}
                      fillOpacity={0.85}
                      stroke="#04170E"
                      strokeWidth="0.9"
                    >
                      <title>{`${pt.place}${pt.date ? ` (${pt.date})` : ''} · ${pt.source}`}</title>
                    </circle>
                  );
                })}

                {/* Pench Tiger Reserve Beacon */}
                <g transform={`translate(${penchPin.x}, ${penchPin.y})`}>
                  <circle r="9" fill="rgba(251, 191, 36, 0.25)" />
                  <circle r="4.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.5" />
                  <text
                    x="8"
                    y="-6"
                    fill="#FDE68A"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="sans-serif"
                  >
                    PENCH
                  </text>
                </g>
              </svg>

              <div className="flex items-center justify-center gap-4 text-[11px] font-bold text-emerald-100/85 mt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span>{currentLang === 'mr' ? 'पेंच व सातपुडा' : 'Pench / Satpura'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span>{currentLang === 'mr' ? 'भारतभरातील नोंदी' : 'India Sightings'}</span>
                </span>
              </div>
            </div>

            {/* Sighting Summary & Recent Locations List */}
            <div className="md:col-span-6 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl p-3 bg-white/[0.06] border border-white/12">
                  <p className="text-xs font-bold text-emerald-200/80">
                    {currentLang === 'mr' ? 'भारतातील नोंदी' : currentLang === 'hi' ? 'भारत में दर्ज' : 'India Records'}
                  </p>
                  <p className="text-xl font-extrabold text-white tabular-nums mt-0.5">
                    {formatNum(Math.max(gallery.totalIndiaObservations, gallery.sightings.length))}
                  </p>
                </div>
                <div className="rounded-xl p-3 bg-amber-400/12 border border-amber-300/30">
                  <p className="text-xs font-bold text-amber-200">
                    {currentLang === 'mr' ? 'पेंच / विदर्भ नोंदी' : currentLang === 'hi' ? 'पेंच / सतपुड़ा क्षेत्र' : 'Pench & Satpura'}
                  </p>
                  <p className="text-xl font-extrabold text-amber-200 tabular-nums mt-0.5">
                    {formatNum(Math.max(1, gallery.penchSightingsCount))}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl p-3.5 bg-white/[0.06] border border-white/12 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                  {currentLang === 'mr'
                    ? 'अलीकडील आढळलेली ठिकाणे'
                    : currentLang === 'hi'
                    ? 'हाल ही में देखी गई जगहें'
                    : 'Verified Field Locations'}
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {gallery.sightings.slice(0, 8).map((s, i) => (
                    <div
                      key={`${s.place}_${i}`}
                      className="flex items-center justify-between gap-2 text-xs text-emerald-50/90 py-1 border-b border-white/8 last:border-0"
                    >
                      <span className="truncate font-medium">
                        {s.isPenchRegion ? '★ ' : ''}
                        {s.place}
                      </span>
                      <span className="text-[11px] text-emerald-200/70 shrink-0">
                        {s.date || s.source}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {!isOnline && (
                <p className="text-xs text-sky-200/85 inline-flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {currentLang === 'mr'
                      ? 'ऑनलाईन आल्यावर iNaturalist व GBIF चे ताजे GPS बिंदू आपोआप जोडले जातील.'
                      : 'Connect online to layer live iNaturalist & GBIF GPS sighting pins.'}
                  </span>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
