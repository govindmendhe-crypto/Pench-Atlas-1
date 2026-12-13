import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Camera,
  GitCompare,
  ShieldCheck,
  ExternalLink,
  Layers,
  Sparkles,
  Loader2,
  CheckCircle2,
  X,
  TreePine,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Share2,
  Globe,
  Star,
  AlertTriangle,
  Play,
  Pause,
  Calendar,
  Sprout,
  MapPin,
  Ruler,
  Leaf,
  Sun,
  HeartPulse,
  ShieldAlert,
  CloudRain,
  Snowflake,
  Search,
  Binoculars,
  Flower2,
  Info,
  Droplets,
  User,
  Feather,
  Bug,
  Stethoscope,
  FlaskConical,
  BookOpen,
  Volume2,
  Square,
  QrCode,
  Flag,
  MoreVertical
} from 'lucide-react';
import { CachedImg } from './CachedImg';
import { ReadableBulletList } from './ReadableBulletList';
import { LookAlikeCompareCard } from './LookAlikeCompareCard';
import { WildlifeDependencySection } from './WildlifeDependencySection';
import { SpeciesAnnualPhenologyStrip } from './MonthPhenologySymbol';
import { LifecycleStatusChip } from './LifecycleStatusChip';
import { SureShotIdentityCard } from './SureShotIdentityCard';
import { RealScaleComparisonCard } from './RealScaleComparisonCard';
import { GrassGrazingStageCard } from './GrassGrazingStageCard';
import { SpeciesQrTagModal } from './SpeciesQrTagModal';
import { OnlineEncyclopediaPanel } from './OnlineEncyclopediaPanel';
import { SpeciesSafetyBanner } from './SpeciesSafetyBanner';
import { ReportSpeciesImageModal } from './ReportSpeciesImageModal';
import { SpeciesAudioControlBar } from './SpeciesAudioControlBar';
import {
  SpeciesFieldSpotterStrip,
  SpeciesManagementAndReferencesSection
} from './SpeciesEnhancedProfileSection';
import {
  OnlineEncyclopediaPhoto,
  getCachedEncyclopediaGallery,
  buildOfflineEncyclopediaGallery,
  cleanPureDevanagariUiText,
  hasLeakedEnglishProse
} from '../services/encyclopediaCache';
import { getSpeciesEnhancedProfile, pickLangText } from '../utils/speciesIntelligenceHelper';
import { getSpeciesWildlifeProfile } from '../utils/wildlifeDependencyHelper';
import { aiVoicePlayer, AiBriefingMode, AiSpeechSpeed, AiVoiceSnapshot } from '../services/aiVoicePlayer';
import {
  isNativeAndroidPlatform,
  hideAndroidBanner,
  resumeAndroidBanner
} from '../services/admobService';
import { offlineImageQueue } from '../services/offlineImageQueue';
import {
  NATIVE_MEDIA_UPDATED_EVENT,
  OfflineBundledPhoto,
  getOfflinePhotosForSpeciesSync,
  resolveOfflinePhotosForSpeciesAsync
} from '../services/nativeStorage';
import { buildDetailedSpeciesVoiceScript } from '../utils/speciesVoiceScript';
import { GrassSpecies, GrassPhoto, Language } from '../types';
import { fetchMultiSourceSpeciesPhotos } from '../services/wikimedia';
import { dbService } from '../services/db';
import { generateBotanicalSvg } from '../utils/grassVisuals';
import {
  getCuratedPhotoForSpecies,
  getCuratedPhotoGalleryForSpecies,
  getCuratedSeedPhotoForSpecies,
  getBotanicalPhotoPriorityScore,
  isINaturalistPhotoUrl,
  toWikimediaUrl
} from '../data/speciesPhotoIndex';
import { getSpeciesTasteProfile } from '../utils/grassTasteHelper';
import { translateSeedDescription, toMarathiNumerals } from '../utils/translationEngine';
import { translateOfflineTextQuick } from '../services/translatorService';
import { rescanGoogleTranslate } from '../utils/googleTranslateHelper';
import { getSeedHarvestMonths } from '../utils/seedHarvestHelper';
import { formatBotanicalHeight, normalizeBotanicalText } from '../utils/botanicalFormatter';
import { buildCompleteSpeciesSharePayload } from '../utils/speciesShareFormatter';
import { t } from '../utils/strings';
import {
  uiSectionLabels,
  anatomyLabels,
  palatabilityTranslations,
  localizeSeason,
  localizeBotanicalText,
  getLocalizedSpeciesName
} from '../utils/localization';

interface SpeciesDetailProps {
  species: GrassSpecies;
  allSpecies?: GrassSpecies[];
  cachedPhotos?: GrassPhoto[];
  currentLang: Language;
  communityPhotos?: GrassPhoto[];
  onBack: () => void;
  onCompareWith: (species: GrassSpecies, lookAlike?: GrassSpecies) => void;
  onSelectSpecies?: (species: GrassSpecies) => void;
  onPhotosUpdated?: () => void;
}

export const SpeciesDetail: React.FC<SpeciesDetailProps> = ({
  species,
  allSpecies = [],
  cachedPhotos = [],
  currentLang,
  communityPhotos = [],
  onBack,
  onCompareWith,
  onSelectSpecies,
  onPhotosUpdated
}) => {
  const [photos, setPhotos] = useState<GrassPhoto[]>([]);
  const [bundledOfflinePhotos, setBundledOfflinePhotos] = useState<OfflineBundledPhoto[]>(() =>
    getOfflinePhotosForSpeciesSync(species.id)
  );
  const [encyclopediaUniquePhotos, setEncyclopediaUniquePhotos] = useState<OnlineEncyclopediaPhoto[]>(() => {
    const cached = getCachedEncyclopediaGallery(species.id);
    if (cached && cached.photos.length > 0) return cached.photos;
    return buildOfflineEncyclopediaGallery(species, cachedPhotos).photos;
  });
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [activePhotoOverrideSrc, setActivePhotoOverrideSrc] = useState<string>('');
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(new Set());
  const [loadedPhotoUrls, setLoadedPhotoUrls] = useState<Set<string>>(new Set());
  const [thumbFallbackUrls, setThumbFallbackUrls] = useState<Record<string, string>>({});
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const [shareToast, setShareToast] = useState(false);

  // Hydrate all 5+ bundled offline ZIP photos for this species and refresh live when a Photo Pack installs
  useEffect(() => {
    let active = true;
    const syncList = getOfflinePhotosForSpeciesSync(species.id);
    setBundledOfflinePhotos(syncList);

    const refreshBundled = async () => {
      const resolved = await resolveOfflinePhotosForSpeciesAsync(species.id).catch(() => []);
      if (active) {
        setBundledOfflinePhotos(resolved);
      }
    };
    void refreshBundled();

    const handlePackUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind?: string }>)?.detail;
      if (!detail?.kind || detail.kind === 'photos') {
        void refreshBundled();
      }
    };
    window.addEventListener(NATIVE_MEDIA_UPDATED_EVENT, handlePackUpdated);
    return () => {
      active = false;
      window.removeEventListener(NATIVE_MEDIA_UPDATED_EVENT, handlePackUpdated);
    };
  }, [species.id]);

  const isOfflineTranslateMode =
    typeof navigator !== 'undefined' &&
    (!navigator.onLine || (typeof localStorage !== 'undefined' && localStorage.getItem('offline_only_mode') === 'true'));

  const [showLightbox, setShowLightbox] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [lightboxPan, setLightboxPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panDragRef = React.useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [showAttribution, setShowAttribution] = useState(false);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(true);
  const [showAdvancedSpecs, setShowAdvancedSpecs] = useState(false);
  const [showQrTagModal, setShowQrTagModal] = useState(false);
  const [reportImageTarget, setReportImageTarget] = useState<{
    url: string;
    thumbnailUrl?: string;
    imageType?: 'hero' | 'seed';
  } | null>(null);

  // Hide native Android AdMob banner while fullscreen photo lightbox is open (AdMob no-overlap policy)
  useEffect(() => {
    if (!showLightbox || !isNativeAndroidPlatform()) return;
    void hideAndroidBanner();
    return () => {
      void resumeAndroidBanner();
    };
  }, [showLightbox]);

  // Intercept Android Hardware Back button to close child overlays (lightbox / report / QR) before leaving detail view
  useEffect(() => {
    const onBackRequest = (ev: Event) => {
      if (showLightbox) {
        ev.preventDefault();
        setShowLightbox(false);
        setLightboxZoom(1);
        setLightboxPan({ x: 0, y: 0 });
        return;
      }
      if (reportImageTarget) {
        ev.preventDefault();
        setReportImageTarget(null);
        return;
      }
      if (showQrTagModal) {
        ev.preventDefault();
        setShowQrTagModal(false);
      }
    };
    window.addEventListener('pench:back-request', onBackRequest);
    return () => window.removeEventListener('pench:back-request', onBackRequest);
  }, [showLightbox, reportImageTarget, showQrTagModal]);
  const touchStartXRef = React.useRef<number | null>(null);
  const pageSwipeStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const thumbStripRef = React.useRef<HTMLDivElement | null>(null);

  // Category siblings for Swipe Left/Right & Booklet Prev/Next Navigation
  const resolveCategoryGroup = React.useCallback((sp: GrassSpecies): string => {
    if (sp.plantType === 'tree') return 'tree';
    if (sp.plantType === 'medicinal') return 'medicinal';
    if (sp.plantType === 'weed') return 'weed';
    if (sp.plantType === 'climber_parasite') return 'climber_parasite';
    if (sp.plantType === 'fungi_algae_lichen') return 'fungi_algae_lichen';
    if (sp.plantType === 'legume') return 'legume';
    const fam = (sp.family || '').toLowerCase();
    if (fam.includes('fab') || fam.includes('legum')) return 'legume';
    return 'grass';
  }, []);

  const categorySiblings = React.useMemo(() => {
    const group = resolveCategoryGroup(species);
    const sameGroup = allSpecies.filter((sp) => resolveCategoryGroup(sp) === group);
    return sameGroup.length > 0 ? sameGroup : allSpecies;
  }, [allSpecies, species, resolveCategoryGroup]);

  const currentSiblingIndex = React.useMemo(
    () => categorySiblings.findIndex((sp) => sp.id === species.id),
    [categorySiblings, species.id]
  );

  const prevSpecies =
    currentSiblingIndex > 0
      ? categorySiblings[currentSiblingIndex - 1]
      : categorySiblings.length > 1
      ? categorySiblings[categorySiblings.length - 1]
      : null;

  const nextSpecies =
    currentSiblingIndex >= 0 && currentSiblingIndex < categorySiblings.length - 1
      ? categorySiblings[currentSiblingIndex + 1]
      : categorySiblings.length > 1
      ? categorySiblings[0]
      : null;

  const handleUniquePhotosReady = React.useCallback((incoming: OnlineEncyclopediaPhoto[]) => {
    setEncyclopediaUniquePhotos(incoming || []);
  }, []);

  // Interactive 2.6x Botanical Anatomy Loupe state (Hero Photo magnifier)
  const [loupeEnabled, setLoupeEnabled] = useState(false);
  const [showHeroMenu, setShowHeroMenu] = useState(false);
  const [loupeState, setLoupeState] = useState<{
    px: number;
    py: number;
    stageW: number;
    stageH: number;
    visible: boolean;
  }>({ px: 160, py: 140, stageW: 320, stageH: 280, visible: false });
  const heroStageRef = React.useRef<HTMLDivElement | null>(null);

  const updateLoupeFromPointer = React.useCallback((clientX: number, clientY: number) => {
    const el = heroStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const py = Math.max(0, Math.min(rect.height, clientY - rect.top));
    setLoupeState({ px, py, stageW: rect.width, stageH: rect.height, visible: true });
  }, []);

  // Re-seed encyclopedia unique photos immediately on species switch (0ms offline + cached online)
  useEffect(() => {
    setLoupeEnabled(false);
    setLoupeState((prev) => ({ ...prev, visible: false }));
    const cached = getCachedEncyclopediaGallery(species.id);
    if (cached && cached.photos.length > 0) {
      setEncyclopediaUniquePhotos(cached.photos);
    } else {
      setEncyclopediaUniquePhotos(buildOfflineEncyclopediaGallery(species, cachedPhotos).photos);
    }
  }, [species.id]);

  // Instant Auto-Start AI Voice Guide ("ऐका आणि शिका") — speaks detailed species uses & ID immediately on view
  const [voiceSnap, setVoiceSnap] = useState<AiVoiceSnapshot>(() => aiVoicePlayer.getSnapshot());
  useEffect(() => aiVoicePlayer.subscribe(setVoiceSnap), []);

  const detailedVoiceBriefing = React.useMemo(
    () => buildDetailedSpeciesVoiceScript(species, currentLang),
    [species, currentLang]
  );

  const isQuickBriefing = voiceSnap.briefingMode === 'quick';
  const activeBriefingText = isQuickBriefing
    ? detailedVoiceBriefing.quickScript
    : detailedVoiceBriefing.fullScript;

  const activeSpokenParagraphs = React.useMemo(() => {
    const rawParas = String(activeBriefingText || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    return rawParas.map((text, idx) => {
      const matchedPoint =
        detailedVoiceBriefing.bulletPoints.find(
          (bp) => bp.text.trim() === text || text.startsWith(bp.text.trim().slice(0, 32))
        ) || detailedVoiceBriefing.bulletPoints[idx];
      return {
        index: idx,
        id: matchedPoint?.id || `para_${idx}`,
        label: matchedPoint?.label || detailedVoiceBriefing.summaryTopicLabel,
        text
      };
    });
  }, [activeBriefingText, detailedVoiceBriefing]);

  useEffect(() => {
    const snap = aiVoicePlayer.getSnapshot();
    const quickMode = snap.briefingMode === 'quick';
    const targetText = quickMode
      ? detailedVoiceBriefing.quickScript
      : detailedVoiceBriefing.fullScript;
    if (!snap.autoPlayEnabled || !targetText) {
      aiVoicePlayer.stop();
      return;
    }
    // If clicking the species tile already started audio for this exact species & language,
    // keep playing seamlessly with zero interruption!
    if (aiVoicePlayer.isActiveFor(species.id, currentLang)) {
      return;
    }
    void aiVoicePlayer.speak({
      speciesId: species.id,
      text: targetText,
      lang: currentLang,
      voiceName: snap.voicePersona,
      isAutoStart: true,
      isQuickMode: quickMode
    });
  }, [species.id, currentLang, detailedVoiceBriefing.fullScript, detailedVoiceBriefing.quickScript]);

  // Reserve exact slim audio control bar height while SpeciesDetail is open & stop voice on exit
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-species-audio-bar', 'true');
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.documentElement.removeAttribute('data-species-audio-bar');
      }
      aiVoicePlayer.stop();
    };
  }, []);

  const isVoicePlaying = voiceSnap.activeSpeciesId === species.id && voiceSnap.status === 'playing';
  const isVoicePaused = voiceSnap.activeSpeciesId === species.id && voiceSnap.status === 'paused';
  const isVoiceConnecting = voiceSnap.activeSpeciesId === species.id && voiceSnap.status === 'connecting';

  const startSpeciesVoicePlayback = () => {
    aiVoicePlayer.unlockAudio();
    const snap = aiVoicePlayer.getSnapshot();
    const quickMode = snap.briefingMode === 'quick';
    void aiVoicePlayer.speak({
      speciesId: species.id,
      text: quickMode ? detailedVoiceBriefing.quickScript : detailedVoiceBriefing.fullScript,
      lang: currentLang,
      voiceName: snap.voicePersona,
      isAutoStart: false,
      isQuickMode: quickMode
    });
  };

  const handleToggleTopVoice = () => {
    if (isVoicePlaying || isVoiceConnecting) {
      aiVoicePlayer.stop();
      return;
    }
    if (isVoicePaused) {
      aiVoicePlayer.resume();
      return;
    }
    startSpeciesVoicePlayback();
  };

  const handleChangeVoiceSpeed = (speed: AiSpeechSpeed) => {
    if (voiceSnap.speechRateMultiplier === speed) return;
    const wasPlayingThis = isVoicePlaying || isVoiceConnecting;
    const prevEngine = voiceSnap.engine;
    aiVoicePlayer.setSpeechRateMultiplier(speed);
    // For native Android/Web TTS engines, restart smoothly so the new rate applies immediately
    if (wasPlayingThis && (prevEngine === 'offline_speech' || prevEngine === null)) {
      startSpeciesVoicePlayback();
    }
  };

  const handleChangeBriefingMode = (mode: AiBriefingMode) => {
    if (voiceSnap.briefingMode === mode) return;
    const wasPlayingThis = isVoicePlaying || isVoiceConnecting;
    aiVoicePlayer.setBriefingMode(mode);
    if (wasPlayingThis) {
      const snap = aiVoicePlayer.getSnapshot();
      const quickMode = mode === 'quick';
      void aiVoicePlayer.speak({
        speciesId: species.id,
        text: quickMode ? detailedVoiceBriefing.quickScript : detailedVoiceBriefing.fullScript,
        lang: currentLang,
        voiceName: snap.voicePersona,
        isAutoStart: false,
        isQuickMode: quickMode
      });
    }
  };

  const handleSpeakPart = (snippetId: string, text: string, isBotanicalName = false) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    aiVoicePlayer.unlockAudio();
    void aiVoicePlayer.speakSnippet({
      snippetId,
      text: clean,
      lang: currentLang,
      isBotanicalName
    });
  };

  const isMedicinal = species.plantType === 'medicinal';
  const isTree = species.plantType === 'tree';
  const isWeed = species.plantType === 'weed';
  const isClimberParasite = species.plantType === 'climber_parasite';
  const isFungiAlgaeLichen = species.plantType === 'fungi_algae_lichen';
  const isLegume =
    species.plantType === 'legume' ||
    (!isMedicinal && !isTree && !isWeed && !isClimberParasite && !isFungiAlgaeLichen && (species.family || '').toLowerCase().includes('fab'));
  const hasTreeMedicinal = isTree && Boolean(species.medicinalUsesMr || species.medicinalUses);
  const [activeDetailTab, setActiveDetailTab] = useState<'profile' | 'uses' | 'weed_control' | 'seed' | 'ecology' | 'tree_overview' | 'tree_visuals' | 'tree_id' | 'tree_wildlife' | 'tree_medicinal'>('profile');

  // Flush section snippet audio cleanly when switching detail sub-tabs
  useEffect(() => {
    const snap = aiVoicePlayer.getSnapshot();
    if (snap.activeSnippetId) {
      aiVoicePlayer.stop();
    }
  }, [activeDetailTab]);
  const [seedOverrideUrl, setSeedOverrideUrl] = useState<string>('');
  const [treeSlotOverrides, setTreeSlotOverrides] = useState<Record<string, string>>({});
  const [customLightboxPhoto, setCustomLightboxPhoto] = useState<{
    url: string;
    title: string;
    photographer: string;
    license: string;
    source: string;
    caption: string;
  } | null>(null);

  useEffect(() => {
    if (currentLang !== 'en') {
      rescanGoogleTranslate(currentLang);
    }
  }, [species.id, currentLang, activeDetailTab]);

  const readSavedSeedOverride = (spId: string): string => {
    try {
      const raw = localStorage.getItem(`rectified_seed_photo_${spId}`) || '';
      if (!raw) return '';
      if (raw.trim().startsWith('{')) {
        const parsed = JSON.parse(raw);
        return typeof parsed?.photoUrl === 'string' ? parsed.photoUrl : '';
      }
      return raw;
    } catch {
      return '';
    }
  };

  useEffect(() => {
    setActiveDetailTab(species.plantType === 'tree' ? 'tree_overview' : 'profile');
    setCustomLightboxPhoto(null);
    setTreeSlotOverrides({});
    setSeedOverrideUrl(readSavedSeedOverride(species.id));
    setShowAdvancedSpecs(false);
  }, [species.id, species.plantType]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail || detail.speciesId !== species.id) return;
      if (detail.imageType === 'seed') {
        setSeedOverrideUrl(detail.rectifiedImageUrl || '');
      } else if (typeof detail.imageType === 'string' && detail.imageType.startsWith('tree_')) {
        setTreeSlotOverrides((prev) => ({ ...prev, [detail.imageType]: detail.rectifiedImageUrl || '' }));
      } else if (detail.removedImageUrl) {
        setFailedUrls((prev) => {
          const next = new Set(prev);
          next.add(detail.removedImageUrl);
          return next;
        });
      }
    };
    window.addEventListener('botanical-species-rectified', handler);
    return () => window.removeEventListener('botanical-species-rectified', handler);
  }, [species.id]);

  // Favorite State persisted in localStorage
  const [isFavorite, setIsFavorite] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('fav_species_ids');
      const list = raw ? JSON.parse(raw) : [];
      return list.includes(species.id);
    } catch {
      return false;
    }
  });

  const handleToggleFavorite = () => {
    try {
      const raw = localStorage.getItem('fav_species_ids');
      const list: string[] = raw ? JSON.parse(raw) : [];
      const updated = list.includes(species.id)
        ? list.filter((id) => id !== species.id)
        : [...list, species.id];
      localStorage.setItem('fav_species_ids', JSON.stringify(updated));
      setIsFavorite(updated.includes(species.id));
    } catch (e) {
      console.error(e);
    }
  };

  // Load community + local cached + multi-website (iNaturalist, GBIF, Wikipedia, Wikimedia) photos
  useEffect(() => {
    let isMounted = true;

    const buildMergedGallery = (cachedList: GrassPhoto[], communityList: GrassPhoto[]): GrassPhoto[] => {
      const mergedByNormUrl = new Map<string, GrassPhoto>();
      const pushUnique = (photo: GrassPhoto) => {
        if (
          !photo.url ||
          dbService.isBadOrBrokenImageUrl(photo.url, species.id) ||
          (photo.thumbnailUrl && dbService.isBadOrBrokenImageUrl(photo.thumbnailUrl, species.id))
        ) {
          return;
        }
        const norm = photo.url.split('?')[0].trim();
        const existing = mergedByNormUrl.get(norm);
        if (!existing || getBotanicalPhotoPriorityScore(photo) > getBotanicalPhotoPriorityScore(existing)) {
          mergedByNormUrl.set(norm, photo);
        }
      };

      // 1. Member photos are intentionally excluded; only curated & verified botanical photos are shown
      void communityList;

      // 2. Multi-website cached & verified replacement photos
      for (const p of (cachedList || []).filter((x) => !x.isManualUpload && !x.id.startsWith('photo_offline_'))) {
        pushUnique(p);
      }

      // 3. Curated primary & multi-photo botanical gallery (iNaturalist-first)
      const curatedPrimary = getCuratedPhotoForSpecies(species.id, species.scientificName);
      if (curatedPrimary) {
        pushUnique({
          id: `curated_primary_${species.id}`,
          speciesId: species.id,
          url: curatedPrimary.photoUrl,
          thumbnailUrl: curatedPrimary.thumbnailUrl,
          attribution: {
            photographer: curatedPrimary.photographer,
            license: curatedPrimary.license,
            source: curatedPrimary.source,
            caption: curatedPrimary.caption || `${species.marathiName} (${species.scientificName})`
          },
          isManualUpload: false,
          addedAt: Date.now()
        });
      }

      const gallery = getCuratedPhotoGalleryForSpecies(species.id, species.scientificName);
      for (let i = 0; i < gallery.length; i++) {
        const g = gallery[i];
        pushUnique({
          id: `gallery_${species.id}_${i}`,
          speciesId: species.id,
          url: g.photoUrl,
          thumbnailUrl: g.thumbnailUrl,
          attribution: {
            photographer: g.photographer,
            license: g.license,
            source: g.source,
            caption: g.caption || `${species.marathiName} (${species.scientificName}) - भाग ${i + 1}`
          },
          isManualUpload: false,
          addedAt: Date.now()
        });
      }

      // 4. Species default photo
      if (species.defaultPhotoUrl && !dbService.isBadOrBrokenImageUrl(species.defaultPhotoUrl, species.id)) {
        pushUnique({
          id: `default_${species.id}`,
          speciesId: species.id,
          url: species.defaultPhotoUrl,
          thumbnailUrl: species.defaultPhotoUrl,
          attribution: species.photoAttribution || {
            photographer: 'Botanical Herbarium / Field Record',
            license: 'CC BY-SA 4.0',
            source: 'iNaturalist / Botanical Archive'
          },
          isManualUpload: false,
          addedAt: Date.now()
        });
      }

      // 5. Verified seed photo if available (kept at tail of main gallery strip)
      const seedCurated = getCuratedSeedPhotoForSpecies(species.id, species.scientificName);
      if (seedCurated) {
        pushUnique({
          id: `curated_seed_${species.id}`,
          speciesId: species.id,
          url: seedCurated.photoUrl,
          thumbnailUrl: seedCurated.thumbnailUrl,
          attribution: {
            photographer: seedCurated.photographer,
            license: seedCurated.license,
            source: seedCurated.source || 'Wikimedia Commons',
            caption: `${species.marathiName} — बीज आकारशास्त्र (Seed / Caryopsis)`
          },
          isManualUpload: false,
          addedAt: Date.now()
        });
      }

      // 6. Include IndexedDB offline package photos
      for (const p of (cachedList || []).filter((x) => x.id.startsWith('photo_offline_'))) {
        pushUnique(p);
      }

      // Strictly rank: User Uploads (100) -> Direct iNaturalist (85) -> GBIF iNaturalist (75) -> iNaturalist offline (70) -> Other Web (50) -> Offline (20) -> Seed strip tail (15)
      return Array.from(mergedByNormUrl.values())
        .sort((a, b) => getBotanicalPhotoPriorityScore(b) - getBotanicalPhotoPriorityScore(a))
        .slice(0, 20);
    };

    async function loadPhotos() {
      setIsLoadingPhotos(true);
      setActivePhotoOverrideSrc('');
      setFailedUrls(new Set());
      setThumbFallbackUrls({});
      try {
        const cached = (await dbService.getPhotosBySpecies(species.id)).filter(
          (p) =>
            p.url &&
            !dbService.isBadOrBrokenImageUrl(p.url, species.id) &&
            !(p.thumbnailUrl && dbService.isBadOrBrokenImageUrl(p.thumbnailUrl, species.id))
        );
        const initialPhotos = buildMergedGallery(cached, communityPhotos);
        if (isMounted) {
          setPhotos(initialPhotos);
          setSelectedPhotoIndex(0);
          setHeroImageFailed(false);
          setIsLoadingPhotos(false);
        }

        // Enrich online if missing iNaturalist coverage or fewer than 3 photos
        const webPhotoCount = cached.filter(
          (p) => !p.isManualUpload && !p.id.startsWith('photo_offline_')
        ).length;
        const hasINatPhoto = initialPhotos.some((p) =>
          isINaturalistPhotoUrl(p.url, p.attribution?.source)
        );

        const offlineOnly = typeof localStorage !== 'undefined' && localStorage.getItem('offline_only_mode') === 'true';
        if ((!hasINatPhoto || webPhotoCount < 3 || initialPhotos.length < 3) && navigator.onLine && !offlineOnly) {
          const fetched = await fetchMultiSourceSpeciesPhotos(species.id, species.scientificName, {
            forceRefresh: !hasINatPhoto || initialPhotos.length < 2,
            minCachedCount: 4
          });
          if (isMounted && fetched.length > 0) {
            const enriched = buildMergedGallery(fetched, communityPhotos);
            setPhotos(enriched);
          }
        }
      } catch (err) {
        console.error('Error loading species photos:', err);
        if (isMounted) setIsLoadingPhotos(false);
      }
    }

    loadPhotos();

    return () => {
      isMounted = false;
    };
  }, [species.id, species.scientificName, communityPhotos]);

  // Map normalized URL -> OnlineEncyclopediaPhoto metadata so top slideshow shows "दुर्मिळ फोटो" part/location badges
  const uniquePhotoMetaByNormUrl = React.useMemo(() => {
    const map = new Map<string, OnlineEncyclopediaPhoto>();
    for (const up of encyclopediaUniquePhotos) {
      const norm = (up.url || '').split('?')[0].trim();
      if (norm && !map.has(norm)) map.set(norm, up);
    }
    return map;
  }, [encyclopediaUniquePhotos]);

  const getUniquePhotoMeta = React.useCallback(
    (p: GrassPhoto | null | undefined): OnlineEncyclopediaPhoto | undefined => {
      if (!p?.url) return undefined;
      return uniquePhotoMetaByNormUrl.get(p.url.split('?')[0].trim());
    },
    [uniquePhotoMetaByNormUrl]
  );

  // Merge bundled offline ZIP photos (all 5+ distinct angles) + primary verified hero photo + encyclopedia + remaining gallery
  const realPhotos = React.useMemo(() => {
    const isValid = (url?: string, thumb?: string) =>
      Boolean(
        url &&
          !dbService.isBadOrBrokenImageUrl(url, species.id) &&
          !failedUrls.has(url) &&
          !(thumb && failedUrls.has(thumb))
      );

    const seen = new Set<string>();
    const bundledSourceUrls = new Set<string>();
    const merged: GrassPhoto[] = [];
    const pushPhoto = (p: GrassPhoto) => {
      if (!isValid(p.url, p.thumbnailUrl)) return;
      const norm = p.url.split('?')[0].trim();
      if (!norm || seen.has(norm) || bundledSourceUrls.has(norm)) return;
      seen.add(norm);
      merged.push(p);
    };

    // 0. Bundled Offline Photo Pack images (images/<species_id>/1.jpg..5.jpg+) — instant 0ms multi-photo gallery offline & online
    for (const bp of bundledOfflinePhotos) {
      if (!bp?.src || !isValid(bp.src, bp.src)) continue;
      if (bp.sourceUrl) {
        bundledSourceUrls.add(bp.sourceUrl.split('?')[0].trim());
      }
      const normLocal = bp.src.split('?')[0].trim();
      if (seen.has(normLocal)) continue;
      seen.add(normLocal);
      merged.push({
        id: `bundled_offline_${species.id}_${bp.index}`,
        speciesId: species.id,
        url: bp.src,
        thumbnailUrl: bp.src,
        attribution: {
          photographer: bp.photographer || 'Verified Botanical Archive',
          license: bp.license || 'CC BY-SA 4.0',
          source: bp.source || 'Offline HD Photo Pack',
          caption: `${species.marathiName} (${species.scientificName}) — #${bp.index}`
        },
        isManualUpload: false,
        addedAt: Date.now()
      });
    }

    const validCore = photos.filter((p) => isValid(p.url, p.thumbnailUrl));
    const offlineWithFullBundle = isOfflineTranslateMode && bundledOfflinePhotos.length >= 5;
    const isLocallyAvailable = (url?: string) => {
      if (!url) return false;
      if (!url.startsWith('http')) return true;
      return Boolean(dbService.getCachedObjectUrlSync(url));
    };

    // 1. Keep primary lead hero photo at front when no bundled offline photos exist, otherwise append after bundled set
    if (validCore.length > 0 && (!offlineWithFullBundle || isLocallyAvailable(validCore[0].url))) {
      pushPhoto(validCore[0]);
    }

    // 2. Immediately showcase encyclopedia photos (flowers + bark + seeds + close-ups)
    for (const up of encyclopediaUniquePhotos) {
      if (!isValid(up.url, up.thumbnailUrl)) continue;
      if (offlineWithFullBundle && !isLocallyAvailable(up.url)) continue;
      pushPhoto({
        id: `enc_unique_${up.category}_${up.isPenchLocal ? 'pench_' : ''}${up.id}`,
        speciesId: species.id,
        url: up.url,
        thumbnailUrl: up.thumbnailUrl || up.url,
        attribution: {
          photographer: up.photographer || 'Field Naturalist',
          license: up.license || 'CC BY-SA',
          source: up.source || 'Botanical Archive',
          caption: up.caption || `${species.marathiName} (${species.scientificName})`
        },
        isManualUpload: false,
        addedAt: Date.now()
      });
    }

    // 3. Append any remaining core curated/cached gallery photos
    for (let i = 1; i < validCore.length; i++) {
      if (offlineWithFullBundle && !isLocallyAvailable(validCore[i].url)) continue;
      pushPhoto(validCore[i]);
    }

    return merged.slice(0, 30);
  }, [photos, bundledOfflinePhotos, encyclopediaUniquePhotos, failedUrls, isOfflineTranslateMode, species.id, species.marathiName, species.scientificName]);

  const safeSelectedIndex = realPhotos.length > 0 ? Math.min(selectedPhotoIndex, realPhotos.length - 1) : 0;
  const activePhoto = realPhotos[safeSelectedIndex] || realPhotos[0] || null;
  const activeUniqueMeta = getUniquePhotoMeta(activePhoto);

  const getUniqueCategoryShortLabel = (meta: OnlineEncyclopediaPhoto | undefined): string => {
    if (!meta) return '';
    if (meta.isPenchLocal || meta.category === 'pench_local') {
      return currentLang === 'mr' ? 'पेंच' : currentLang === 'hi' ? 'पेंच' : 'Pench';
    }
    switch (meta.category) {
      case 'flower':
        return currentLang === 'mr' ? 'फूल' : currentLang === 'hi' ? 'फूल' : 'Flower';
      case 'leaf_bark':
        return currentLang === 'mr' ? 'पान-साल' : currentLang === 'hi' ? 'पत्ते-छाल' : 'Leaf/Bark';
      case 'seed_fruit':
        return currentLang === 'mr' ? 'फळ-बी' : currentLang === 'hi' ? 'फल-बीज' : 'Fruit/Seed';
      case 'macro':
        return currentLang === 'mr' ? 'जवळचे' : currentLang === 'hi' ? 'करीब से' : 'Close-up';
      default:
        return currentLang === 'mr' ? 'दुर्मिळ' : currentLang === 'hi' ? 'दुर्लभ' : 'Unique';
    }
  };

  // Progressively load & permanently cache full-resolution photos ONLY for the species the user opened
  useEffect(() => {
    if (realPhotos.length === 0) return;
    const urls = realPhotos
      .slice(0, 4)
      .map((p) => p.url)
      .filter((u): u is string => Boolean(u && u.startsWith('http')));
    if (urls.length === 0) return;
    void offlineImageQueue.prioritizeSpeciesFullRes(species.id, urls);
  }, [species.id, realPhotos.slice(0, 4).map((p) => p.url).join('|')]);

  // Gently keep active thumbnail visible inside horizontal strip only (never scrolls the vertical page)
  useEffect(() => {
    const strip = thumbStripRef.current;
    if (!strip || realPhotos.length <= 1) return;
    const child = strip.children[safeSelectedIndex] as HTMLElement | undefined;
    if (!child) return;
    const targetLeft = child.offsetLeft - strip.clientWidth / 2 + child.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [safeSelectedIndex, realPhotos.length]);

  const isPhotoLoaded = React.useCallback(
    (p: GrassPhoto | undefined) => {
      if (!p) return false;
      return Boolean(
        p.id?.startsWith('bundled_offline_') ||
        (p.url && loadedPhotoUrls.has(p.url)) ||
        (p.thumbnailUrl && loadedPhotoUrls.has(p.thumbnailUrl)) ||
        p.url.startsWith('data:') ||
        p.url.startsWith('blob:') ||
        p.url.startsWith('native-photo://') ||
        p.url.includes('_capacitor_file_')
      );
    },
    [loadedPhotoUrls]
  );

  // Preload top candidate photos + upcoming slide in parallel so slideshow stays instant without flooding mobile bandwidth
  useEffect(() => {
    if (realPhotos.length === 0) return;
    let cancelled = false;
    const preloaders: HTMLImageElement[] = [];

    const toPreload: GrassPhoto[] = [...realPhotos.slice(0, 14)];
    const nextSlide = realPhotos[(safeSelectedIndex + 1) % realPhotos.length];
    if (nextSlide && !toPreload.includes(nextSlide)) {
      toPreload.push(nextSlide);
    }

    toPreload.forEach((p) => {
      const urlToLoad = p.url || p.thumbnailUrl;
      if (!urlToLoad || loadedPhotoUrls.has(urlToLoad)) return;
      if (urlToLoad.startsWith('data:')) {
        setLoadedPhotoUrls((prev) => {
          if (prev.has(urlToLoad)) return prev;
          const next = new Set(prev);
          next.add(urlToLoad);
          return next;
        });
        return;
      }
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (cancelled) return;
        setLoadedPhotoUrls((prev) => {
          if (prev.has(urlToLoad)) return prev;
          const next = new Set(prev);
          next.add(urlToLoad);
          if (p.thumbnailUrl) next.add(p.thumbnailUrl);
          return next;
        });
      };
      img.src = urlToLoad;
      preloaderPush(preloaders, img);
    });

    function preloaderPush(arr: HTMLImageElement[], el: HTMLImageElement) {
      arr.push(el);
    }

    return () => {
      cancelled = true;
      preloaders.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, [species.id, realPhotos.map((p) => p.url).join('|')]);

  useEffect(() => {
    if (realPhotos.length > 0 && selectedPhotoIndex >= realPhotos.length) {
      setSelectedPhotoIndex(realPhotos.length - 1);
    }
  }, [realPhotos.length, selectedPhotoIndex]);

  // Automatically start photo slideshow whenever a species is opened
  useEffect(() => {
    setSelectedPhotoIndex(0);
    setActivePhotoOverrideSrc('');
    setHeroImageFailed(false);
    setLoadedPhotoUrls(new Set());
    setLightboxPan({ x: 0, y: 0 });
    setIsSlideshowPlaying(true);
  }, [species.id]);

  // Reset pan whenever zoom returns to 1x or slide changes
  useEffect(() => {
    if (lightboxZoom <= 1) {
      setLightboxPan({ x: 0, y: 0 });
    }
  }, [lightboxZoom, safeSelectedIndex]);

  // Reliable Auto-Slideshow: cycles cleanly across ALL available species photos (never gets stuck on slide 1!)
  useEffect(() => {
    if (!isSlideshowPlaying || realPhotos.length <= 1 || lightboxZoom > 1 || customLightboxPhoto || loupeEnabled) {
      return;
    }
    const timer = window.setInterval(() => {
      setSelectedPhotoIndex((prev) => (prev + 1) % realPhotos.length);
      setActivePhotoOverrideSrc('');
      setHeroImageFailed(false);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [isSlideshowPlaying, realPhotos.length, lightboxZoom, customLightboxPhoto, loupeEnabled, safeSelectedIndex]);

  // Keyboard navigation in Fullscreen Lightbox (Left/Right/Escape/Space)
  useEffect(() => {
    if (!showLightbox) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowLightbox(false);
        setLightboxZoom(1);
        setLightboxPan({ x: 0, y: 0 });
        setCustomLightboxPhoto(null);
        setIsSlideshowPlaying(false);
      } else if (!customLightboxPhoto && realPhotos.length > 1) {
        if (e.key === 'ArrowRight') {
          setSelectedPhotoIndex((prev) => (prev + 1) % realPhotos.length);
          setActivePhotoOverrideSrc('');
        } else if (e.key === 'ArrowLeft') {
          setSelectedPhotoIndex((prev) => (prev - 1 + realPhotos.length) % realPhotos.length);
          setActivePhotoOverrideSrc('');
        } else if (e.key === ' ') {
          e.preventDefault();
          setIsSlideshowPlaying((p) => !p);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showLightbox, customLightboxPhoto, realPhotos.length]);

  // Keyboard ArrowLeft / ArrowRight species flipping when no lightbox/modal is open
  useEffect(() => {
    if (showLightbox || showQrTagModal || !onSelectSpecies) return;
    const handleSpeciesKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowRight' && nextSpecies) {
        onSelectSpecies(nextSpecies);
      } else if (e.key === 'ArrowLeft' && prevSpecies) {
        onSelectSpecies(prevSpecies);
      }
    };
    window.addEventListener('keydown', handleSpeciesKey);
    return () => window.removeEventListener('keydown', handleSpeciesKey);
  }, [showLightbox, showQrTagModal, onSelectSpecies, prevSpecies, nextSpecies]);

  const rawActiveUrl = activePhoto ? (activePhoto.url || activePhoto.thumbnailUrl) : '';
  const displayHeroUrl = activePhotoOverrideSrc || rawActiveUrl;

  const displayHeroAttribution = activePhoto
    ? activePhoto.attribution
    : {
        photographer: 'Botanical Herbarium Archive',
        license: 'CC BY-SA 4.0',
        source: 'Wikimedia Commons'
      };

  const handleShareSpecies = async () => {
    const { title, text } = buildCompleteSpeciesSharePayload(species, allSpecies, currentLang);
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title, text });
        return;
      }
    } catch (err) {
      // If user explicitly cancelled the native share sheet, do not show a fallback copy toast
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setShareToast(true);
        setTimeout(() => setShareToast(false), 3000);
        return;
      }
    } catch {}
    // Legacy WebView fallback copy
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setShareToast(true);
      setTimeout(() => setShareToast(false), 3000);
    } catch {}
  };

  return (
    <div
      className="w-full max-w-5xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-200 pb-4 min-w-0"
      onTouchStart={(e) => {
        if (!onSelectSpecies || showLightbox || showQrTagModal || e.touches.length !== 1) {
          pageSwipeStartRef.current = null;
          return;
        }
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-no-species-swipe="true"], .overflow-x-auto, input, textarea, select')) {
          pageSwipeStartRef.current = null;
          return;
        }
        pageSwipeStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY
        };
      }}
      onTouchEnd={(e) => {
        if (!pageSwipeStartRef.current || !onSelectSpecies || showLightbox || showQrTagModal) return;
        const endTouch = e.changedTouches[0];
        if (!endTouch) return;
        const dx = endTouch.clientX - pageSwipeStartRef.current.x;
        const dy = endTouch.clientY - pageSwipeStartRef.current.y;
        pageSwipeStartRef.current = null;
        if (Math.abs(dx) > 76 && Math.abs(dx) > Math.abs(dy) * 1.65) {
          if (dx < 0 && nextSpecies) {
            onSelectSpecies(nextSpecies);
          } else if (dx > 0 && prevSpecies) {
            onSelectSpecies(prevSpecies);
          }
        }
      }}
    >
      {shareToast && (
        <div className="fixed bottom-[calc(8.25rem+var(--app-safe-bottom,0px))] left-1/2 -translate-x-1/2 z-50 glass-crystal-dark border border-emerald-400/45 text-white text-xs font-bold px-4 py-2.5 rounded-2xl flex items-center space-x-2 shadow-xl max-w-[92vw] truncate">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="truncate">{currentLang === 'mr' ? 'प्रजाती माहिती क्लिपबोर्डवर कॉपी केली!' : currentLang === 'hi' ? 'प्रजाति जानकारी कॉपी हो गई!' : 'Species info copied to clipboard!'}</span>
        </div>
      )}

      {/* Compact Top Prev / Next Species Bar */}
      {onSelectSpecies && (prevSpecies || nextSpecies) && categorySiblings.length > 1 && (
        <div
          data-no-species-swipe="true"
          className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]"
        >
          <button
            type="button"
            onClick={() => prevSpecies && onSelectSpecies(prevSpecies)}
            disabled={!prevSpecies}
            title={
              prevSpecies
                ? currentLang === 'en'
                  ? prevSpecies.englishName
                  : prevSpecies.marathiName
                : undefined
            }
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface-muted)] hover:bg-[var(--brand-primary-soft)] text-[var(--text-primary)] hover:text-[var(--brand-primary)] text-[11px] font-bold inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer disabled:opacity-35 shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[var(--brand-primary)] shrink-0" />
            <span>{currentLang === 'mr' ? 'मागील प्रजाती' : currentLang === 'hi' ? 'पिछली प्रजाति' : 'Prev'}</span>
          </button>

          <span className="text-[11px] font-extrabold text-[var(--text-secondary)] tabular-nums px-1 truncate">
            {currentLang === 'en'
              ? `${currentSiblingIndex + 1} / ${categorySiblings.length}`
              : `${toMarathiNumerals(String(currentSiblingIndex + 1))} / ${toMarathiNumerals(String(categorySiblings.length))}`}
          </span>

          <button
            type="button"
            onClick={() => nextSpecies && onSelectSpecies(nextSpecies)}
            disabled={!nextSpecies}
            title={
              nextSpecies
                ? currentLang === 'en'
                  ? nextSpecies.englishName
                  : nextSpecies.marathiName
                : undefined
            }
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface-muted)] hover:bg-[var(--brand-primary-soft)] text-[var(--text-primary)] hover:text-[var(--brand-primary)] text-[11px] font-bold inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer disabled:opacity-35 shrink-0"
          >
            <span>{currentLang === 'mr' ? 'पुढील प्रजाती' : currentLang === 'hi' ? 'अगली प्रजाति' : 'Next'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--brand-primary)] shrink-0" />
          </button>
        </div>
      )}

      {/* Full-Bleed 4:3 Hero Image Carousel (Zero Letterbox Bars, Floating Back & Overflow Menu) */}
      <div className="field-card rounded-[24px] overflow-hidden">
        <div
          ref={heroStageRef}
          data-no-species-swipe="true"
          data-photo-overlay="true"
          className={`relative w-full aspect-[16/10] max-h-[460px] bg-stone-900 flex items-center justify-center overflow-hidden group ${
            loupeEnabled ? 'touch-none cursor-crosshair' : ''
          }`}
          onClick={() => {
            if (showHeroMenu) setShowHeroMenu(false);
          }}
          onPointerDown={(e) => {
            if (!loupeEnabled) return;
            e.stopPropagation();
            try {
              (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            updateLoupeFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!loupeEnabled) return;
            if (e.pointerType === 'mouse' || e.buttons > 0 || e.pressure > 0) {
              updateLoupeFromPointer(e.clientX, e.clientY);
            }
          }}
          onPointerLeave={() => {
            if (loupeEnabled) {
              setLoupeState((prev) => ({ ...prev, visible: false }));
            }
          }}
          onTouchStart={(e) => {
            if (loupeEnabled) return;
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (loupeEnabled) return;
            if (touchStartXRef.current === null || realPhotos.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const diff = touchStartXRef.current - endX;
            touchStartXRef.current = null;
            if (Math.abs(diff) > 40) {
              setSelectedPhotoIndex((prev) =>
                diff > 0 ? (prev + 1) % realPhotos.length : (prev - 1 + realPhotos.length) % realPhotos.length
              );
              setActivePhotoOverrideSrc('');
              setHeroImageFailed(false);
            }
          }}
        >
          {/* Floating Top-Left: Circular Back Button + Photo Index Pill */}
          <div className="absolute top-3 left-3 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onBack();
              }}
              aria-label={currentLang === 'mr' ? 'मागे जा' : currentLang === 'hi' ? 'पीछे जाएं' : 'Back'}
              className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/85 text-white border border-white/20 shadow-md flex items-center justify-center transition-all active:scale-90 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {realPhotos.length > 1 && (
              <span className="px-2.5 py-1 rounded-full bg-[#061810]/88 border border-white/20 text-white text-[11px] font-mono font-bold tabular-nums">
                {safeSelectedIndex + 1}/{realPhotos.length}
              </span>
            )}
          </div>

          {/* Floating Top-Right: Favorite Button + Active Loupe Badge + Overflow Menu (⋮) */}
          <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
            {loupeEnabled && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLoupeEnabled(false);
                  setLoupeState((s) => ({ ...s, visible: false }));
                }}
                className="px-2.5 py-1.5 rounded-full bg-amber-400 text-[#1F1404] text-xs font-extrabold shadow-md flex items-center gap-1 cursor-pointer active:scale-95"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>{currentLang === 'mr' ? 'लूप बंद' : currentLang === 'hi' ? 'लूप बंद' : 'Exit 2.6×'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleFavorite();
              }}
              aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
              className={`w-10 h-10 rounded-full border shadow-md flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                isFavorite
                  ? 'bg-amber-400 text-[#1F1404] border-amber-300'
                  : 'bg-black/55 hover:bg-black/75 text-white border-white/20'
              }`}
            >
              <Star className={`w-[18px] h-[18px] ${isFavorite ? 'fill-current' : ''}`} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHeroMenu((prev) => !prev);
                }}
                aria-label={currentLang === 'mr' ? 'अधिक पर्याय' : currentLang === 'hi' ? 'अधिक विकल्प' : 'More photo options'}
                aria-expanded={showHeroMenu}
                className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/85 text-white border border-white/20 shadow-md flex items-center justify-center transition-all active:scale-90 cursor-pointer"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {showHeroMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-12 z-40 w-56 rounded-2xl bg-[#071D12] border border-white/18 shadow-2xl p-1.5 space-y-0.5 text-white animate-in fade-in duration-100"
                >
                  {activePhoto && !heroImageFailed && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeroMenu(false);
                        setIsSlideshowPlaying(false);
                        setReportImageTarget({
                          url: displayHeroUrl || activePhoto.url,
                          thumbnailUrl: activePhoto.thumbnailUrl,
                          imageType: 'hero'
                        });
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <Flag className="w-4 h-4 shrink-0" />
                      <span>
                        {currentLang === 'mr'
                          ? 'चुकीचा फोटो बदला'
                          : currentLang === 'hi'
                          ? 'गलत फोटो बदलें'
                          : 'Report / Replace Photo'}
                      </span>
                    </button>
                  )}

                  {activePhoto && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeroMenu(false);
                        setShowAttribution((prev) => !prev);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] text-xs font-bold flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                      <span>
                        {currentLang === 'mr'
                          ? 'परवाना माहिती'
                          : currentLang === 'hi'
                          ? 'लाइसेंस व श्रेय'
                          : 'Photo License & Credits'}
                      </span>
                    </button>
                  )}

                  {activePhoto && !heroImageFailed && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeroMenu(false);
                        setLoupeEnabled((prev) => {
                          const next = !prev;
                          if (next) {
                            setIsSlideshowPlaying(false);
                            const el = heroStageRef.current;
                            if (el) {
                              const r = el.getBoundingClientRect();
                              setLoupeState({
                                px: r.width / 2,
                                py: r.height / 2,
                                stageW: r.width,
                                stageH: r.height,
                                visible: true
                              });
                            }
                          } else {
                            setLoupeState((s) => ({ ...s, visible: false }));
                          }
                          return next;
                        });
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] text-xs font-bold flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                      <span>
                        {loupeEnabled
                          ? currentLang === 'mr'
                            ? '2.6× लूप बंद करा'
                            : 'Disable 2.6× Loupe'
                          : currentLang === 'mr'
                          ? '2.6× सूक्ष्म लूप पहा'
                          : 'Inspect with 2.6× Loupe'}
                      </span>
                    </button>
                  )}

                  {realPhotos.length > 1 && !heroImageFailed && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeroMenu(false);
                        setLoupeEnabled(false);
                        setIsSlideshowPlaying((p) => !p);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] text-xs font-bold flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      {isSlideshowPlaying ? (
                        <Pause className="w-4 h-4 text-[var(--brand-accent)] shrink-0" />
                      ) : (
                        <Play className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                      )}
                      <span>
                        {isSlideshowPlaying
                          ? currentLang === 'mr'
                            ? 'स्लाईडशो थांबवा'
                            : 'Pause Slideshow'
                          : currentLang === 'mr'
                          ? 'स्लाईडशो सुरू करा'
                          : 'Play Slideshow'}
                      </span>
                    </button>
                  )}

                  {activePhoto && !heroImageFailed && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeroMenu(false);
                        setLoupeEnabled(false);
                        setShowLightbox(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] text-xs font-bold flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                      <span>
                        {currentLang === 'mr'
                          ? 'मोठ्या स्क्रीनवर पहा'
                          : currentLang === 'hi'
                          ? 'फ़ुलस्क्रीन देखें'
                          : 'View Fullscreen'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Left / Right Photo Switcher Arrows Overlaid on Hero Image */}
          {realPhotos.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex((prev) => (prev - 1 + realPhotos.length) % realPhotos.length);
                  setActivePhotoOverrideSrc('');
                  setHeroImageFailed(false);
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 text-white border border-white/20 shadow-md flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                title="Previous photo"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex((prev) => (prev + 1) % realPhotos.length);
                  setActivePhotoOverrideSrc('');
                  setHeroImageFailed(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 text-white border border-white/20 shadow-md flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                title="Next photo"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          {/* Slim Golden Slideshow Timer Bar along top edge */}
          {isSlideshowPlaying && realPhotos.length > 1 && !heroImageFailed && !loupeEnabled && (
            <div className="absolute top-0 inset-x-0 h-1 bg-white/15 z-30 overflow-hidden pointer-events-none">
              <div
                key={`slide_bar_${species.id}_${safeSelectedIndex}`}
                className="h-full w-full bg-gradient-to-r from-emerald-400 via-amber-300 to-amber-400 species-slideshow-progress"
              />
            </div>
          )}

          {/* Main Full-Bleed Hero Photograph Display (Edge-to-Edge object-cover) */}
          {isLoadingPhotos && realPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-stone-300 space-y-2">
              <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
              <p className="text-xs">{t('fetchingPhotos', currentLang)}</p>
            </div>
          ) : realPhotos.length > 0 && !heroImageFailed ? (
            <CachedImg
              key={`hero_${species.id}_${safeSelectedIndex}_${displayHeroUrl}`}
              src={displayHeroUrl}
              speciesId={species.id}
              usePrimarySpeciesOverride={
                safeSelectedIndex === 0 &&
                !activePhoto?.isManualUpload &&
                !activePhoto?.id?.startsWith('bundled_offline_')
              }
              lowBandwidthMode="progressive"
              fallbackSrcs={
                activePhoto?.thumbnailUrl && activePhoto.thumbnailUrl !== displayHeroUrl
                  ? [activePhoto.thumbnailUrl]
                  : undefined
              }
              alt={species.marathiName}
              referrerPolicy="no-referrer"
              onClick={() => {
                if (showHeroMenu) {
                  setShowHeroMenu(false);
                  return;
                }
                if (!loupeEnabled) setShowLightbox(true);
              }}
              onLoad={() => {
                if (activePhoto?.url || displayHeroUrl) {
                  setLoadedPhotoUrls((prev) => {
                    const next = new Set(prev);
                    if (activePhoto?.url) next.add(activePhoto.url);
                    if (activePhoto?.thumbnailUrl) next.add(activePhoto.thumbnailUrl);
                    if (displayHeroUrl) next.add(displayHeroUrl);
                    return next;
                  });
                }
              }}
              onError={() => {
                if (
                  !activePhotoOverrideSrc &&
                  activePhoto?.thumbnailUrl &&
                  activePhoto.thumbnailUrl !== activePhoto.url &&
                  !failedUrls.has(activePhoto.thumbnailUrl)
                ) {
                  setActivePhotoOverrideSrc(activePhoto.thumbnailUrl);
                  return;
                }
                const updatedFailed = new Set(failedUrls);
                if (activePhoto?.url) updatedFailed.add(activePhoto.url);
                if (activePhoto?.thumbnailUrl) updatedFailed.add(activePhoto.thumbnailUrl);
                if (displayHeroUrl) updatedFailed.add(displayHeroUrl);
                setFailedUrls(updatedFailed);
                setActivePhotoOverrideSrc('');

                const remaining = realPhotos.filter(
                  (p) =>
                    p.url &&
                    !dbService.isBadOrBrokenImageUrl(p.url, species.id) &&
                    !updatedFailed.has(p.url) &&
                    !(p.thumbnailUrl && updatedFailed.has(p.thumbnailUrl))
                );
                if (remaining.length > 0) {
                  setSelectedPhotoIndex(0);
                  setHeroImageFailed(false);
                } else {
                  setHeroImageFailed(true);
                }
              }}
              className={`w-full h-full object-cover animate-in fade-in duration-500 select-none ${
                loupeEnabled ? 'cursor-crosshair pointer-events-none' : 'cursor-zoom-in'
              }`}
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-stone-200 space-y-3 p-6 text-center w-full h-full bg-stone-900 select-none">
              <div className="w-16 h-16 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 flex items-center justify-center shadow-inner">
                <TreePine className="w-8 h-8 text-emerald-400" />
              </div>
              <div>
                <p className="font-bold text-white text-base">
                  {currentLang === 'mr' ? species.marathiName : species.englishName}
                </p>
                <p className="text-xs italic text-emerald-300 font-serif mt-0.5">
                  {species.scientificName}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs pt-1">
                <span className="px-2.5 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-700">
                  {species.family} ({species.tribe || (isMedicinal ? 'Medicinal' : 'Poaceae')})
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 tabular-nums">
                  {formatBotanicalHeight(species.heightRange, currentLang)}
                </span>
              </div>
            </div>
          )}

          {/* Interactive 2.6x Botanical Anatomy Optical Loupe Overlay */}
          {loupeEnabled && !heroImageFailed && realPhotos.length > 0 && (() => {
            const lensSize = 152;
            const half = lensSize / 2;
            const zoom = 2.6;
            const clampedLeft = Math.max(8, Math.min(loupeState.stageW - lensSize - 8, loupeState.px - half));
            const clampedTop = Math.max(8, Math.min(loupeState.stageH - lensSize - 8, loupeState.py - half));
            return (
              <>
                {loupeState.visible && (
                  <div
                    className="pointer-events-none absolute z-20 rounded-full overflow-hidden border-2 border-amber-300 shadow-[0_12px_36px_rgba(0,0,0,0.85)] ring-4 ring-black/45 bg-stone-950"
                    style={{
                      width: `${lensSize}px`,
                      height: `${lensSize}px`,
                      left: `${clampedLeft}px`,
                      top: `${clampedTop}px`
                    }}
                  >
                    <CachedImg
                      src={displayHeroUrl}
                      speciesId={species.id}
                      usePrimarySpeciesOverride={
                        safeSelectedIndex === 0 &&
                        !activePhoto?.isManualUpload &&
                        !activePhoto?.id?.startsWith('bundled_offline_')
                      }
                      lowBandwidthMode="progressive"
                      alt=""
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="object-cover select-none"
                      style={{
                        width: `${loupeState.stageW}px`,
                        height: `${loupeState.stageH}px`,
                        maxWidth: 'none',
                        transformOrigin: '0 0',
                        transform: `translate3d(${half - loupeState.px * zoom}px, ${half - loupeState.py * zoom}px, 0) scale(${zoom})`
                      }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-4 h-px bg-amber-300/75" />
                      <div className="h-4 w-px bg-amber-300/75 absolute" />
                    </div>
                    <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/75 border border-amber-300/45 text-[10px] font-mono font-extrabold text-amber-300 tabular-nums">
                      2.6×
                    </span>
                  </div>
                )}

                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/80 border border-amber-300/45 text-[11px] font-bold text-amber-200 whitespace-nowrap shadow-lg">
                  {currentLang === 'mr'
                    ? 'बोट फिरवून काडी, दाणे, साल किंवा अळंबी सूक्ष्म पहा'
                    : currentLang === 'hi'
                    ? 'उंगली घुमाकर सूक्ष्म वनस्पति संरचना देखें'
                    : 'Drag lens to inspect spikelets, bark, or gills at 2.6×'}
                </div>
              </>
            );
          })()}

          {/* Interactive Slide Indicator Dots (bottom-center) */}
          {realPhotos.length > 1 && !heroImageFailed && !loupeEnabled && (() => {
            const maxDots = 9;
            const total = realPhotos.length;
            const start = Math.max(0, Math.min(safeSelectedIndex - Math.floor(maxDots / 2), total - maxDots));
            const visibleSlice = realPhotos.slice(start, start + maxDots);
            return (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#061810]/86 border border-white/15">
                {visibleSlice.map((p, offset) => {
                  const idx = start + offset;
                  return (
                    <button
                      key={p.id || idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPhotoIndex(idx);
                        setActivePhotoOverrideSrc('');
                        setHeroImageFailed(false);
                      }}
                      aria-label={`Photo ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === safeSelectedIndex
                          ? 'w-5 bg-white shadow-sm'
                          : 'w-2 bg-white/50 hover:bg-white/85'
                      }`}
                    />
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* Clean 56x56px Thumbnail Strip with Active Green Border Ring */}
        {realPhotos.length > 1 && (
          <div
            ref={thumbStripRef}
            data-no-species-swipe="true"
            className="bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] px-3 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            {realPhotos.map((p, idx) => {
              const isSelected = safeSelectedIndex === idx;
              const thumbSrc = thumbFallbackUrls[p.id] || p.thumbnailUrl || p.url;
              const ready = isPhotoLoaded(p);

              return (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedPhotoIndex(idx);
                    setActivePhotoOverrideSrc('');
                    setHeroImageFailed(false);
                  }}
                  className={`relative w-14 h-14 rounded-[12px] overflow-hidden border-2 shrink-0 transition-all cursor-pointer bg-[var(--bg-surface-muted)] ${
                    isSelected
                      ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/35 scale-[1.03] shadow-sm z-10'
                      : 'border-transparent opacity-75 hover:opacity-100 hover:border-[var(--border-subtle)]'
                  }`}
                  title={`${getLocalizedSpeciesName(species, currentLang)} (${idx + 1})`}
                >
                  <CachedImg
                    src={thumbSrc}
                    fallbackSrcs={p.url && p.url !== thumbSrc ? [p.url] : undefined}
                    alt={getLocalizedSpeciesName(species, currentLang)}
                    referrerPolicy="no-referrer"
                    onLoad={() => {
                      setLoadedPhotoUrls((prev) => {
                        if (prev.has(p.url)) return prev;
                        const next = new Set(prev);
                        if (p.url) next.add(p.url);
                        if (p.thumbnailUrl) next.add(p.thumbnailUrl);
                        return next;
                      });
                    }}
                    onError={() => {
                      if (!thumbFallbackUrls[p.id] && p.url && thumbSrc !== p.url) {
                        setThumbFallbackUrls((prev) => ({ ...prev, [p.id]: p.url }));
                        return;
                      }
                      setFailedUrls((prev) => {
                        const next = new Set(prev);
                        if (p.url) next.add(p.url);
                        if (p.thumbnailUrl) next.add(p.thumbnailUrl);
                        return next;
                      });
                    }}
                    className="w-full h-full object-cover"
                  />
                  {ready && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-black/60"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen High-Resolution Lightbox Modal (supports Hero gallery + Seasonal/Part tree cards) */}
      {showLightbox && (customLightboxPhoto || activePhoto) && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between px-3 sm:px-5 app-safe-overlay animate-in fade-in duration-150">
          {/* Lightbox Header */}
          <div className="flex items-center justify-between text-white z-10 py-2 border-b border-white/10">
            <div>
              <h3 className="font-bold text-base sm:text-lg text-emerald-300">
                {customLightboxPhoto
                  ? `${getLocalizedSpeciesName(species, currentLang)} — ${customLightboxPhoto.title}`
                  : getLocalizedSpeciesName(species, currentLang)}
              </h3>
              <p className="text-xs text-stone-300 italic">
                {species.scientificName}
                {!customLightboxPhoto && ` • Photo ${safeSelectedIndex + 1} of ${realPhotos.length}`}
              </p>
            </div>

            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <button
                type="button"
                onClick={() => {
                  const targetUrl = customLightboxPhoto?.url || displayHeroUrl || activePhoto?.url || '';
                  if (!targetUrl) return;
                  setShowLightbox(false);
                  setLightboxZoom(1);
                  setCustomLightboxPhoto(null);
                  setReportImageTarget({
                    url: targetUrl,
                    thumbnailUrl: customLightboxPhoto ? targetUrl : activePhoto?.thumbnailUrl,
                    imageType: 'hero'
                  });
                }}
                className="px-2.5 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title={currentLang === 'mr' ? 'चुकीचा फोटो काढा व बदला' : 'Report & Replace Wrong Photo'}
              >
                <Flag className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">
                  {currentLang === 'mr' ? 'चुकीचा फोटो बदला' : currentLang === 'hi' ? 'गलत फोटो बदलें' : 'Replace'}
                </span>
              </button>
              {!customLightboxPhoto && realPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setIsSlideshowPlaying((p) => !p);
                  }}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSlideshowPlaying
                      ? 'bg-amber-400 text-[#0B2216]'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title={isSlideshowPlaying ? 'Pause Slideshow' : 'Play Slideshow'}
                >
                  {isSlideshowPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 text-amber-300" />}
                  <span className="hidden sm:inline">
                    {isSlideshowPlaying
                      ? currentLang === 'mr'
                        ? 'थांबवा'
                        : 'Pause'
                      : currentLang === 'mr'
                      ? 'स्लाईडशो'
                      : 'Slideshow'}
                  </span>
                </button>
              )}
              <button
                onClick={() => setLightboxZoom((prev) => Math.min(prev + 0.5, 3))}
                className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-white transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                onClick={() => setLightboxZoom((prev) => Math.max(prev - 0.5, 1))}
                className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-white transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                onClick={() => setLightboxZoom(1)}
                className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-white transition-colors"
                title="Reset Zoom"
              >
                <RotateCcw className="w-4 h-4 sm:w-4 sm:h-4" />
              </button>
              <button
                onClick={() => {
                  setShowLightbox(false);
                  setLightboxZoom(1);
                  setCustomLightboxPhoto(null);
                }}
                className="p-2 bg-rose-600/80 hover:bg-rose-600 rounded-xl text-white transition-colors ml-2"
                title="Close"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Lightbox Interactive Zoom & Pan Image Viewport */}
          <div
            className={`relative flex-1 flex items-center justify-center overflow-hidden p-2 my-2 select-none ${
              lightboxZoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
            }`}
            onPointerDown={(e) => {
              if (lightboxZoom <= 1) return;
              panDragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: lightboxPan.x,
                origY: lightboxPan.y
              };
            }}
            onPointerMove={(e) => {
              if (!panDragRef.current || lightboxZoom <= 1) return;
              const dx = e.clientX - panDragRef.current.startX;
              const dy = e.clientY - panDragRef.current.startY;
              setLightboxPan({
                x: Math.max(-320, Math.min(320, panDragRef.current.origX + dx)),
                y: Math.max(-320, Math.min(320, panDragRef.current.origY + dy))
              });
            }}
            onPointerUp={() => {
              panDragRef.current = null;
            }}
            onPointerLeave={() => {
              panDragRef.current = null;
            }}
          >
            {!customLightboxPhoto && realPhotos.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex((prev) => (prev - 1 + realPhotos.length) % realPhotos.length);
                  setActivePhotoOverrideSrc('');
                }}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 shadow-xl transition-all active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <CachedImg
              src={customLightboxPhoto ? customLightboxPhoto.url : displayHeroUrl}
              speciesId={customLightboxPhoto ? undefined : species.id}
              usePrimarySpeciesOverride={
                !customLightboxPhoto &&
                safeSelectedIndex === 0 &&
                !activePhoto?.isManualUpload &&
                !activePhoto?.id?.startsWith('bundled_offline_')
              }
              alt={customLightboxPhoto?.title || species.marathiName}
              referrerPolicy="no-referrer"
              draggable={false}
              onDoubleClick={() => {
                if (lightboxZoom > 1) {
                  setLightboxZoom(1);
                  setLightboxPan({ x: 0, y: 0 });
                } else {
                  setLightboxZoom(2);
                }
              }}
              style={{
                transform: `translate3d(${lightboxPan.x}px, ${lightboxPan.y}px, 0) scale(${lightboxZoom})`,
                transition: panDragRef.current ? 'none' : 'transform 0.16s ease-out'
              }}
              className="max-h-[75vh] sm:max-h-[82vh] max-w-full object-contain rounded-lg shadow-2xl touch-none"
            />

            {!customLightboxPhoto && realPhotos.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex((prev) => (prev + 1) % realPhotos.length);
                  setActivePhotoOverrideSrc('');
                }}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 shadow-xl transition-all active:scale-95 cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Lightbox Footer Attribution */}
          <div className="bg-black/84 border-t border-white/10 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs text-stone-300">
            <div className="flex items-center space-x-2">
              <Camera className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-semibold text-white">
                {customLightboxPhoto
                  ? `${customLightboxPhoto.photographer} (${customLightboxPhoto.license})`
                  : `${displayHeroAttribution.photographer} (${displayHeroAttribution.license})`}
              </span>
              <span className="text-stone-400">
                • {customLightboxPhoto ? customLightboxPhoto.source : displayHeroAttribution.source}
              </span>
            </div>
            {(customLightboxPhoto?.caption || displayHeroAttribution.caption) && (
              <span className="text-stone-300 italic truncate max-w-md">
                {customLightboxPhoto?.caption || displayHeroAttribution.caption}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Modern Editorial Species Monograph Card */}
      <div className="glass-crystal-dark rounded-[24px] p-4 sm:p-6 space-y-5 text-[var(--text-primary)]">
        {/* Clean Editorial Title + Inline Audio Pronunciation Pill + Season Highlight */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display-atlas text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
                  {getLocalizedSpeciesName(species, currentLang)}
                </h2>

                {/* Prominent Inline Audio Pronunciation Pill */}
                <button
                  type="button"
                  onClick={handleToggleTopVoice}
                  aria-pressed={isVoicePlaying || isVoiceConnecting}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all active:scale-95 cursor-pointer shadow-sm shrink-0 ${
                    isVoicePlaying || isVoiceConnecting
                      ? 'bg-[var(--brand-accent)] text-white'
                      : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white'
                  }`}
                >
                  {isVoiceConnecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : isVoicePlaying ? (
                    <Square className="w-3 h-3 fill-current shrink-0" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {isVoicePlaying || isVoiceConnecting
                      ? currentLang === 'mr'
                        ? 'थांबवा'
                        : currentLang === 'hi'
                        ? 'रोकें'
                        : 'Stop'
                      : currentLang === 'mr'
                      ? 'ऐका'
                      : currentLang === 'hi'
                      ? 'सुनें'
                      : 'Listen'}
                  </span>
                </button>
              </div>

              {(() => {
                const botSnipId = `${species.id}::botanical_name`;
                const isBotPlaying = voiceSnap.activeSnippetId === botSnipId && voiceSnap.status === 'playing';
                const isBotConnecting = voiceSnap.activeSnippetId === botSnipId && voiceSnap.status === 'connecting';
                return (
                  <div>
                    <button
                      type="button"
                      onClick={() => handleSpeakPart(botSnipId, species.scientificName, true)}
                      aria-pressed={isBotPlaying}
                      title={
                        currentLang === 'mr'
                          ? 'शास्त्रीय नाव (Botanical Name) उच्चार ऐका'
                          : currentLang === 'hi'
                          ? 'वनस्पति नाम (Botanical Name) सुनें'
                          : 'Tap to hear botanical name pronunciation'
                      }
                      className={`group/bot inline-flex items-center gap-2 text-left rounded-full px-2.5 py-1 -mx-2 transition-all cursor-pointer active:scale-[0.99] ${
                        isBotPlaying || isBotConnecting
                          ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]/40'
                          : 'text-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]'
                      }`}
                    >
                      <span
                        className="text-sm sm:text-base font-semibold italic"
                        data-no-dom-translate="true"
                      >
                        {species.scientificName}
                      </span>
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded-full transition-colors shrink-0 ${
                          isBotPlaying || isBotConnecting
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                        }`}
                      >
                        {isBotConnecting ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : isBotPlaying ? (
                          <Square className="w-2.5 h-2.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                      </span>
                    </button>
                  </div>
                );
              })()}
            </div>

            {isTree ? (
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] border border-[var(--brand-accent)]/25 shrink-0 inline-flex items-center gap-1.5">
                <TreePine className="w-3.5 h-3.5" />
                <span>{currentLang === 'mr' ? 'वनवृक्ष' : currentLang === 'hi' ? 'वन वृक्ष' : 'Forest Tree'}</span>
              </span>
            ) : isMedicinal ? (
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-teal-500/12 text-teal-700 dark:text-teal-300 border border-teal-500/25 shrink-0 inline-flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5" />
                <span>{currentLang === 'mr' ? 'वनौषधी' : currentLang === 'hi' ? 'औषधीय' : 'Medicinal'}</span>
              </span>
            ) : isClimberParasite ? (
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-500/25 shrink-0 inline-flex items-center gap-1.5">
                <Flower2 className="w-3.5 h-3.5" />
                <span>
                  {species.climberParasiteCategory === 'epiphyte_vanda'
                    ? currentLang === 'mr' ? 'रानवांदा (अधिपादप)' : currentLang === 'hi' ? 'वांदा ऑर्किड' : 'Wild Vanda'
                    : species.climberParasiteCategory === 'parasitic_plant'
                    ? currentLang === 'mr' ? 'परजीवी वनस्पती' : currentLang === 'hi' ? 'परजीवी पौधा' : 'Parasitic Plant'
                    : currentLang === 'mr' ? 'रानवेल / महावेल' : currentLang === 'hi' ? 'वन लता' : 'Forest Creeper'}
                </span>
              </span>
            ) : isFungiAlgaeLichen ? (
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 shrink-0 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {species.fungiAlgaeLichenCategory === 'forest_algae'
                    ? currentLang === 'mr' ? 'वन शैवाल' : currentLang === 'hi' ? 'वन शैवाल' : 'Forest Algae'
                    : species.fungiAlgaeLichenCategory === 'forest_lichen'
                    ? currentLang === 'mr' ? 'दगडफूल / लायकेन' : currentLang === 'hi' ? 'छड़ीला / लाइकेन' : 'Forest Lichen'
                    : currentLang === 'mr' ? 'वन बुरशी व अळंबी' : currentLang === 'hi' ? 'वन कवक व खुंबी' : 'Forest Fungus'}
                </span>
              </span>
            ) : isWeed ? (
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 shrink-0 inline-flex items-center gap-1.5">
                {species.palatability === 'Toxic' ? (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{currentLang === 'mr' ? 'विषारी तण' : currentLang === 'hi' ? 'विषाक्त खरपतवार' : 'Toxic Weed'}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{currentLang === 'mr' ? 'आक्रमक तण' : currentLang === 'hi' ? 'खरपतवार' : 'Invasive Weed'}</span>
                  </>
                )}
              </span>
            ) : (
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold shrink-0 border ${
                  species.palatability === 'High'
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] border-[var(--brand-primary)]/25'
                    : species.palatability === 'Medium'
                    ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] border-[var(--brand-accent)]/25'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
                }`}
              >
                {palatabilityTranslations[species.palatability]?.[currentLang] || species.palatability}
              </span>
            )}
          </div>

          {/* Warm Amber-Gold Active Season / Forage Highlight Pill Banner */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <LifecycleStatusChip species={species} currentLang={currentLang} />
            {species.palatability === 'High' && !isWeed && !isFungiAlgaeLichen && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--brand-accent-soft)] border border-[var(--brand-accent)]/30 text-[var(--brand-accent)] text-xs font-extrabold">
                <Sprout className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {currentLang === 'mr'
                    ? 'उत्तम चारा वनस्पती'
                    : currentLang === 'hi'
                    ? 'उत्तम चारा प्रजाति'
                    : 'Prime Wildlife Forage'}
                </span>
              </span>
            )}
          </div>

          {/* Unboxed Taxonomy & Local Names Meta Row */}
          {(() => {
            const familyDisplay =
              isTree || isMedicinal || isWeed || isClimberParasite || isFungiAlgaeLichen
                ? `${species.family}${species.tribe ? ` (${species.tribe})` : ''}`
                : isLegume
                ? `Fabaceae (${species.tribe || 'Leguminosae'})`
                : `Poaceae (${species.subfamily || 'Panicoideae'} / ${species.tribe || 'Andropogoneae'})`;

            return (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-left text-xs sm:text-sm text-emerald-100/80 py-1">
                <span className="font-semibold text-white">{species.englishName}</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span>{familyDisplay}</span>
                {species.localNames.length > 0 && (
                  <>
                    <span className="text-white/30" aria-hidden="true">·</span>
                    <span className="text-emerald-200/85">
                      {species.localNames.slice(0, 4).join(', ')}
                    </span>
                  </>
                )}
              </div>
            );
          })()}

          {/* Compact Offline Voice Speed (0.85x/1x/1.15x) + Quick ID / Full Briefing Bar & Live Synced Caption */}
          <div className="pt-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Quick ID (15s) vs Full Briefing (60s) */}
              <div
                className="inline-flex items-center rounded-xl bg-white/[0.06] border border-white/12 p-0.5"
                role="group"
                aria-label={currentLang === 'mr' ? 'आवाज लांबी' : currentLang === 'hi' ? 'आवाज़ लंबाई' : 'Voice briefing length'}
              >
                <button
                  type="button"
                  onClick={() => handleChangeBriefingMode('full')}
                  aria-pressed={!isQuickBriefing}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    !isQuickBriefing
                      ? 'bg-emerald-500/30 text-emerald-100 border border-emerald-400/40'
                      : 'text-emerald-200/70 hover:text-white border border-transparent'
                  }`}
                >
                  {currentLang === 'mr' ? 'संपूर्ण' : currentLang === 'hi' ? 'पूर्ण' : 'Full'}
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeBriefingMode('quick')}
                  aria-pressed={isQuickBriefing}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    isQuickBriefing
                      ? 'bg-amber-400/25 text-amber-100 border border-amber-300/45'
                      : 'text-emerald-200/70 hover:text-white border border-transparent'
                  }`}
                >
                  {currentLang === 'mr' ? 'झटपट १५s' : currentLang === 'hi' ? 'त्वरित 15s' : 'Quick 15s'}
                </button>
              </div>

              {/* 1-Tap Speech Speed Toggle (0.85x / 1.0x Default / 1.15x) */}
              <div
                className="inline-flex items-center rounded-xl bg-white/[0.06] border border-white/12 p-0.5"
                role="group"
                aria-label={currentLang === 'mr' ? 'आवाज वेग' : currentLang === 'hi' ? 'आवाज़ गति' : 'Voice speed'}
              >
                {([0.85, 1, 1.15] as AiSpeechSpeed[]).map((spd) => {
                  const active = voiceSnap.speechRateMultiplier === spd;
                  const label = spd === 1 ? '1.0×' : `${spd}×`;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleChangeVoiceSpeed(spd)}
                      aria-pressed={active}
                      className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/30 text-emerald-100 border border-emerald-400/40'
                          : 'text-emerald-200/70 hover:text-white border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Synced Reading Highlight Card (visible while speaking this species) */}
            {isVoicePlaying &&
              voiceSnap.activeParagraphIndex >= 0 &&
              activeSpokenParagraphs.length > 0 && (() => {
                const clampedIdx = Math.min(
                  voiceSnap.activeParagraphIndex,
                  activeSpokenParagraphs.length - 1
                );
                const activePara = activeSpokenParagraphs[clampedIdx];
                if (!activePara) return null;
                const isSafetyHighlight = activePara.id === 'safety_note';
                return (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-2xl px-3.5 py-2.5 border transition-all ${
                      isSafetyHighlight
                        ? 'bg-amber-500/14 border-amber-300/45 text-amber-50'
                        : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${
                            isSafetyHighlight ? 'bg-amber-300' : 'bg-emerald-300'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-[11px] font-bold truncate ${
                            isSafetyHighlight ? 'text-amber-200' : 'text-emerald-200'
                          }`}
                        >
                          {activePara.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-white/65 tabular-nums shrink-0">
                        {clampedIdx + 1}/{activeSpokenParagraphs.length}
                      </span>
                    </div>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-white/95">
                      {activePara.text}
                    </p>
                  </div>
                );
              })()}
          </div>

          {/* Host Trees / Support Info for Wild Vanda, Creepers & Parasitic Plants */}
          {isClimberParasite && (species.hostTreesMr || species.hostTreesEn) && (() => {
            const hostLabel =
              currentLang === 'mr'
                ? 'आश्रयदाते वृक्ष व आधार'
                : currentLang === 'hi'
                ? 'आश्रय वृक्ष व सहारा'
                : 'Host Trees and Support';
            const hostVal =
              currentLang === 'en'
                ? species.hostTreesEn || species.hostTreesMr || ''
                : species.hostTreesMr || species.hostTreesEn || '';
            return (
              <div className="rounded-xl bg-fuchsia-500/12 border border-fuchsia-400/30 px-3 py-2 text-xs sm:text-sm text-fuchsia-100 flex items-start gap-2">
                <TreePine className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold text-fuchsia-200">{hostLabel}: </span>
                  <span>{hostVal}</span>
                </div>
              </div>
            );
          })()}

          {/* Substrate & Field Safety Info for Forest Fungi, Algae & Lichens */}
          {isFungiAlgaeLichen && (species.substrateMr || species.substrateEn || species.edibilityOrCautionMr || species.edibilityOrCautionEn) && (
            <div className="space-y-2">
              {(species.substrateMr || species.substrateEn) && (() => {
                const subLabel =
                  currentLang === 'mr'
                    ? 'वाढण्याचे माध्यम'
                    : currentLang === 'hi'
                    ? 'उगने का स्थान'
                    : 'Growing Substrate';
                const subVal =
                  currentLang === 'en'
                    ? species.substrateEn || species.substrateMr || ''
                    : species.substrateMr || species.substrateEn || '';
                return (
                  <div className="rounded-xl bg-cyan-500/12 border border-cyan-400/30 px-3 py-2 text-xs sm:text-sm text-cyan-100 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-bold text-cyan-200">{subLabel}: </span>
                      <span>{subVal}</span>
                    </div>
                  </div>
                );
              })()}
              {(species.edibilityOrCautionMr || species.edibilityOrCautionEn) && (() => {
                const safeLabel =
                  currentLang === 'mr'
                    ? 'महत्त्वाची माहिती व खबरदारी'
                    : currentLang === 'hi'
                    ? 'महत्वपूर्ण सूचना व सावधानी'
                    : 'Field Safety & Edibility';
                const safeVal =
                  currentLang === 'en'
                    ? species.edibilityOrCautionEn || species.edibilityOrCautionMr || ''
                    : species.edibilityOrCautionMr || species.edibilityOrCautionEn || '';
                return (
                  <div className="rounded-xl bg-amber-500/12 border border-amber-400/35 px-3 py-2 text-xs sm:text-sm text-amber-100 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-bold text-amber-200">{safeLabel}: </span>
                      <span>{safeVal}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Compact Single-Row Section Jump Bar + QR Tag Button */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 pb-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveDetailTab(isTree ? (species.treeIdentification ? 'tree_id' : 'tree_overview') : 'profile');
                window.setTimeout(() => {
                  document.getElementById('sec-id-anatomy')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 40);
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-100 text-xs font-bold shrink-0 whitespace-nowrap transition-all cursor-pointer active:scale-[0.98]"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>{currentLang === 'mr' ? 'ओळख' : currentLang === 'hi' ? 'पहचान' : 'ID & Anatomy'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveDetailTab(
                  hasTreeMedicinal ? 'tree_medicinal' : isTree ? 'tree_overview' : isMedicinal ? 'uses' : isWeed ? 'weed_control' : 'seed'
                );
                window.setTimeout(() => {
                  document.getElementById('sec-uses-seeds')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 40);
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-amber-400/16 hover:bg-amber-400/28 border border-amber-300/35 text-amber-100 text-xs font-bold shrink-0 whitespace-nowrap transition-all cursor-pointer active:scale-[0.98]"
            >
              {isMedicinal || hasTreeMedicinal ? (
                <HeartPulse className="w-3.5 h-3.5 text-teal-300 shrink-0" />
              ) : (
                <Sprout className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span>
                {isMedicinal || hasTreeMedicinal
                  ? currentLang === 'mr'
                    ? 'औषधी उपयोग'
                    : currentLang === 'hi'
                    ? 'औषधीय उपयोग'
                    : 'Medicinal Uses'
                  : isWeed
                  ? currentLang === 'mr'
                    ? 'नियंत्रण'
                    : currentLang === 'hi'
                    ? 'नियंत्रण'
                    : 'Control'
                  : currentLang === 'mr'
                  ? 'बियाणे व उपयोग'
                  : currentLang === 'hi'
                  ? 'बीज व उपयोग'
                  : 'Seeds & Uses'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveDetailTab(isTree ? 'tree_wildlife' : 'profile');
                window.setTimeout(() => {
                  document.getElementById('sec-wildlife')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 40);
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-teal-400/16 hover:bg-teal-400/28 border border-teal-300/35 text-teal-100 text-xs font-bold shrink-0 whitespace-nowrap transition-all cursor-pointer active:scale-[0.98]"
            >
              <Binoculars className="w-3.5 h-3.5 text-teal-300 shrink-0" />
              <span>{currentLang === 'mr' ? 'वन्यजीव' : currentLang === 'hi' ? 'वन्यजीव' : 'Wildlife'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                document.getElementById('living-encyclopedia-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-white text-xs font-bold shrink-0 whitespace-nowrap transition-all cursor-pointer active:scale-[0.98]"
            >
              <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{currentLang === 'mr' ? 'दुर्मिळ फोटो व कथा' : currentLang === 'hi' ? 'फोटो व कथा' : 'Photos & Notes'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQrTagModal(true)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-white text-xs font-bold shrink-0 whitespace-nowrap transition-all cursor-pointer active:scale-[0.98]"
              title={
                currentLang === 'mr'
                  ? 'ऑफलाईन QR निसर्ग फलक तयार करा'
                  : currentLang === 'hi'
                  ? 'ऑफ़लाइन QR नेचर बोर्ड बनाएं'
                  : 'Generate Offline QR Plant Signboard'
              }
            >
              <QrCode className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>
                {currentLang === 'mr'
                  ? 'QR फलक'
                  : currentLang === 'hi'
                  ? 'QR बोर्ड'
                  : 'QR Tag'}
              </span>
            </button>
          </div>
        </div>

        {/* Toxicity, Look-Alike Poison Warning & Safe-Handling Banner */}
        <SpeciesSafetyBanner species={species} currentLang={currentLang} />

        {/* Modular 4-Tile At-a-Glance Quick Facts Grid (Every Tile Tap-to-Speak) */}
        {(() => {
          const statureLabel = currentLang === 'mr' ? 'वृद्धी उंची' : currentLang === 'hi' ? 'ऊँचाई' : 'Stature';
          const statureVal = species.heightRange
            ? formatBotanicalHeight(species.heightRange, currentLang)
            : species.habit;

          const flowerLabel = isFungiAlgaeLichen
            ? currentLang === 'mr' ? 'दिसण्याचा काळ' : currentLang === 'hi' ? 'सक्रिय मौसम' : 'Active Season'
            : currentLang === 'mr' ? 'फुलोरा हंगाम' : currentLang === 'hi' ? 'पुष्पन मौसम' : 'Flowering';
          const flowerVal = localizeSeason(species.floweringSeason, currentLang);

          const seedLabel = isFungiAlgaeLichen
            ? currentLang === 'mr' ? 'बीजाणू / प्रसार काळ' : currentLang === 'hi' ? 'बीजाणु समय' : 'Spore Window'
            : currentLang === 'mr' ? 'बियाणे हंगाम' : currentLang === 'hi' ? 'बीज समय' : 'Seed Window';
          const seedVal = getSeedHarvestMonths(species, currentLang);

          const fourthLabel = isMedicinal
            ? currentLang === 'mr' ? 'उपयोगी भाग' : currentLang === 'hi' ? 'उपयोगी भाग' : 'Useful Part'
            : isTree
            ? currentLang === 'mr' ? 'वन्यजीव नाते' : currentLang === 'hi' ? 'वन्यजीव भूमिका' : 'Wildlife Role'
            : isClimberParasite
            ? currentLang === 'mr' ? 'वनस्पती प्रकार' : currentLang === 'hi' ? 'पौधे का प्रकार' : 'Habit Type'
            : isFungiAlgaeLichen
            ? currentLang === 'mr' ? 'प्रजाती गट' : currentLang === 'hi' ? 'प्रजाति वर्ग' : 'Organism Group'
            : isWeed
            ? currentLang === 'mr' ? 'तण प्रकार' : currentLang === 'hi' ? 'खरपतवार वर्ग' : 'Weed Group'
            : currentLang === 'mr' ? 'चारा दर्जा' : currentLang === 'hi' ? 'चारा गुणवत्ता' : 'Forage Value';

          const fourthVal = isMedicinal
            ? currentLang === 'mr' ? (species.partsUsedMr || species.partsUsed || species.habit) : (species.partsUsed || species.habit)
            : isTree
            ? species.treeWildlife
                ? currentLang === 'mr' ? species.treeWildlife.animalsMr.slice(0, 2).join(', ') : species.treeWildlife.animalsEn.slice(0, 2).join(', ')
                : species.family
            : isClimberParasite
            ? species.climberParasiteCategory === 'epiphyte_vanda'
                ? currentLang === 'mr' ? 'अधिपादप (रानवांदा)' : currentLang === 'hi' ? 'अधिपादप (वांदा)' : 'Epiphyte (Wild Vanda)'
                : species.climberParasiteCategory === 'parasitic_plant'
                ? currentLang === 'mr' ? 'परजीवी वनस्पती' : currentLang === 'hi' ? 'परजीवी पौधा' : 'Parasitic Plant'
                : currentLang === 'mr' ? 'रानवेल / महावेल' : currentLang === 'hi' ? 'वन लता / बेल' : 'Forest Creeper / Liana'
            : isFungiAlgaeLichen
            ? species.fungiAlgaeLichenCategory === 'forest_algae'
                ? currentLang === 'mr' ? 'वन शैवाल (Algae)' : currentLang === 'hi' ? 'वन शैवाल (Algae)' : 'Forest Algae'
                : species.fungiAlgaeLichenCategory === 'forest_lichen'
                ? currentLang === 'mr' ? 'दगडफूल / लायकेन' : currentLang === 'hi' ? 'छड़ीला / लाइकेन' : 'Forest Lichen'
                : currentLang === 'mr' ? 'वन बुरशी व अळंबी' : currentLang === 'hi' ? 'वन कवक व खुंबी' : 'Forest Fungus'
            : isWeed
            ? species.weedCategory === 'invasive_forest' ? (currentLang === 'mr' ? 'जंगल व कुरण तण' : 'Forest Invasive')
              : species.weedCategory === 'parasitic' ? (currentLang === 'mr' ? 'परजीवी तण' : 'Parasitic Weed')
              : species.weedCategory === 'aquatic' ? (currentLang === 'mr' ? 'पाणतण' : 'Aquatic Weed')
              : currentLang === 'mr' ? 'शेती व पडीक तण' : 'Crop / Fallow Weed'
            : palatabilityTranslations[species.palatability]?.[currentLang] || species.palatability;

          const quickTiles = [
            {
              id: `${species.id}::fact_stature`,
              label: statureLabel,
              value: statureVal,
              labelColor: 'text-emerald-200/80',
              icon: <Ruler className="w-3.5 h-3.5 text-emerald-300 shrink-0" />,
              tabular: true
            },
            {
              id: `${species.id}::fact_flowering`,
              label: flowerLabel,
              value: flowerVal,
              labelColor: 'text-amber-200/85',
              icon: <Flower2 className="w-3.5 h-3.5 text-pink-300 shrink-0" />,
              tabular: false
            },
            {
              id: `${species.id}::fact_seed`,
              label: seedLabel,
              value: seedVal,
              labelColor: 'text-emerald-200/80',
              icon: <Sprout className="w-3.5 h-3.5 text-amber-300 shrink-0" />,
              tabular: false
            },
            {
              id: `${species.id}::fact_fourth`,
              label: fourthLabel,
              value: fourthVal,
              labelColor: 'text-teal-200/85',
              icon: <Leaf className="w-3.5 h-3.5 text-teal-300 shrink-0" />,
              tabular: false
            }
          ];

          return (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {quickTiles.map((tile) => (
                <div
                  key={tile.id}
                  className="text-left rounded-2xl p-3.5 space-y-1 min-w-0 border bg-white/[0.06] border-white/12"
                >
                  <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${tile.labelColor}`}>
                    {tile.icon}
                    <span className="truncate">{tile.label}</span>
                  </span>
                  <p
                    className={`text-sm sm:text-base font-bold text-white leading-snug line-clamp-2 ${
                      tile.tabular ? 'tabular-nums' : ''
                    }`}
                  >
                    {tile.value}
                  </p>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Real-Scale Everyday Field Size Comparison Card (Seed, Leaf & Plant Height) */}
        <RealScaleComparisonCard species={species} currentLang={currentLang} />

        {/* Grass Grazing Stage Guide: Starting/Tender Phase vs. Matured Phase */}
        <GrassGrazingStageCard species={species} currentLang={currentLang} />

        {/* Conservation Status, 5-Second Field Spotter, Sensory Clues, Fire/Grazing & 1-Point Look-Alike Diff */}
        <SpeciesFieldSpotterStrip
          species={species}
          allSpecies={allSpecies}
          currentLang={currentLang}
          onCompareWith={onCompareWith}
        />

        {/* 100% Sure-Shot Unique Identity Check + Zoomable Identifying Part Photo */}
        <SureShotIdentityCard
          species={species}
          cachedPhotos={cachedPhotos}
          currentLang={currentLang}
          onZoomImage={(url, caption) => {
            setCustomLightboxPhoto({
              url,
              title: caption,
              photographer: 'Botanical Field Archive',
              license: 'Field ID Reference',
              source: 'Sure-Shot Part Photo',
              caption
            });
            setLightboxZoom(1);
            setLightboxPan({ x: 0, y: 0 });
            setShowLightbox(true);
          }}
        />

        {/* Living Forest Encyclopedia (Online Enhanced + Offline Image Vault): Wonders, Unique Photos, Voice Guide, Look-Alikes & Sighting Map */}
        <div id="living-encyclopedia-section" className="scroll-mt-20">
          <OnlineEncyclopediaPanel
            species={species}
            allSpecies={allSpecies}
            cachedPhotos={cachedPhotos}
            currentLang={currentLang}
            onCompareWith={onCompareWith}
            onPhotosUpdated={onPhotosUpdated}
            onUniquePhotosReady={handleUniquePhotosReady}
            onZoomPhoto={(photo) => {
              setCustomLightboxPhoto(photo);
              setLightboxZoom(1);
              setLightboxPan({ x: 0, y: 0 });
              setShowLightbox(true);
            }}
          />
        </div>

        {/* Visual 12-Month Species Phenology Calendar with Symbolic Representation */}
        <SpeciesAnnualPhenologyStrip species={species} currentLang={currentLang} />

        {/* Segmented Educational Tabs for Grasses & Legumes */}
        {!isTree && !isMedicinal && !isWeed && (
          <div className="grid grid-cols-3 gap-1 bg-[var(--bg-surface-muted)] p-1 rounded-2xl border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setActiveDetailTab('profile')}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'profile'
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'ओळख / ID' : currentLang === 'hi' ? 'पहचान / ID' : 'ID & Traits'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('ecology')}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'ecology'
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'उपयोग व चारा' : currentLang === 'hi' ? 'उपयोग व चारा' : 'Uses & Forage'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('seed')}
              className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'seed'
                  ? 'bg-[var(--brand-accent)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sprout className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'हंगाम व संकलन' : currentLang === 'hi' ? 'मौसम व बीज' : 'Season & Seed'}</span>
            </button>
          </div>
        )}

        {/* Dedicated Switcher for Forest Trees (includes Medicinal Uses tab when applicable) */}
        {isTree && (
          <div className={`grid grid-cols-2 ${hasTreeMedicinal ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-1 bg-[var(--bg-surface-muted)] p-1 rounded-2xl border border-[var(--border-subtle)]`}>
            <button
              type="button"
              onClick={() => setActiveDetailTab('tree_overview')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'tree_overview'
                  ? 'bg-emerald-500 text-[#051B10] shadow-sm'
                  : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <TreePine className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'वृक्ष सारांश' : currentLang === 'hi' ? 'वृक्ष परिचय' : 'Overview'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('tree_visuals')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'tree_visuals'
                  ? 'bg-emerald-400 text-[#051B10] shadow-sm'
                  : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <CloudRain className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? '३ ऋतू व भाग' : currentLang === 'hi' ? '३ ऋतु व अंग' : 'Phenology & Parts'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('tree_id')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'tree_id'
                  ? 'bg-amber-400 text-[#1F1404] shadow-sm'
                  : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'निदान मार्गदर्शक' : currentLang === 'hi' ? 'निदान कुंजी' : 'Diagnostics'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('tree_wildlife')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'tree_wildlife'
                  ? 'bg-teal-400 text-[#041F1E] shadow-sm'
                  : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Binoculars className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'वन्यजीव व पक्षी' : currentLang === 'hi' ? 'वन्यजीव व पक्षी' : 'Wildlife'}</span>
            </button>
            {hasTreeMedicinal && (
              <button
                type="button"
                onClick={() => setActiveDetailTab('tree_medicinal')}
                className={`col-span-2 sm:col-span-1 min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeDetailTab === 'tree_medicinal'
                    ? 'bg-teal-300 text-[#041F1E] shadow-sm'
                    : 'text-teal-100/90 hover:bg-white/10 hover:text-white'
                }`}
              >
                <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                <span>{currentLang === 'mr' ? 'औषधी उपयोग' : currentLang === 'hi' ? 'औषधीय उपयोग' : 'Medicinal'}</span>
              </button>
            )}
          </div>
        )}

        {/* Dedicated 3-Tab Switcher for Medicinal Plants: Profile | Uses | Seed */}
        {isMedicinal && (
          <div className="grid grid-cols-3 gap-1 bg-[var(--bg-surface-muted)] p-1 rounded-2xl border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setActiveDetailTab('profile')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'profile'
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Leaf className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'ओळख व रचना' : currentLang === 'hi' ? 'पहचान व संरचना' : 'Morphology'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('uses')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'uses'
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'औषधी उपयोग' : currentLang === 'hi' ? 'औषधीय उपयोग' : 'Therapeutics'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('seed')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'seed'
                  ? 'bg-[var(--brand-accent)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sprout className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'बियाणे व संवर्धन' : currentLang === 'hi' ? 'बीज व संग्रह' : 'Seed & Harvest'}</span>
            </button>
          </div>
        )}

        {/* Dedicated 3-Tab Switcher for Weeds: Profile | Impact & Control | Seed */}
        {isWeed && (
          <div className="grid grid-cols-3 gap-1 bg-[var(--bg-surface-muted)] p-1 rounded-2xl border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setActiveDetailTab('profile')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'profile'
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Leaf className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'निदान व लक्षणे' : currentLang === 'hi' ? 'पहचान व लक्षण' : 'Diagnostics'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('weed_control')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'weed_control'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'परिणाम व नियंत्रण' : currentLang === 'hi' ? 'प्रभाव व नियंत्रण' : 'Management'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDetailTab('seed')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeDetailTab === 'seed'
                  ? 'bg-amber-400 text-[#1F1404] shadow-sm'
                  : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Sprout className="w-3.5 h-3.5 shrink-0" />
              <span>{currentLang === 'mr' ? 'बियाणे व प्रसार' : currentLang === 'hi' ? 'बीज व प्रसार' : 'Dispersal'}</span>
            </button>
          </div>
        )}

        {/* FOREST TREE: CONCISE QUICK JUMP EXPLORER ON OVERVIEW TAB */}
        {isTree && activeDetailTab === 'tree_overview' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {species.treeIdentification && (
              <div className="bg-emerald-950/60 border border-emerald-400/25 text-white rounded-2xl p-4 text-xs sm:text-sm leading-relaxed shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5 uppercase tracking-wider text-xs">
                    <Search className="w-3.5 h-3.5 shrink-0" />
                    <span>{currentLang === 'mr' ? 'क्षेत्रीय ओळख सूत्र' : 'Field Diagnostic Key'}</span>
                  </span>
                </div>
                <ReadableBulletList
                  text={
                    currentLang === 'en'
                      ? species.treeIdentification.fieldQuickCheckEn
                      : species.treeIdentification.fieldQuickCheckMr
                  }
                  currentLang={currentLang}
                  tone="dark"
                  maxVisible={2}
                />
              </div>
            )}

            <div className={`grid grid-cols-1 ${hasTreeMedicinal ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-2.5`}>
              {hasTreeMedicinal && (
                <button
                  type="button"
                  onClick={() => setActiveDetailTab('tree_medicinal')}
                  className="p-3.5 rounded-2xl bg-teal-950/45 hover:bg-teal-900/55 border border-teal-400/30 text-left transition-all cursor-pointer group flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold text-teal-100 flex items-center gap-1.5">
                      <HeartPulse className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                      <span>{currentLang === 'mr' ? 'आयुर्वेदिक व औषधी उपयोग' : currentLang === 'hi' ? 'आयुर्वेदिक व औषधीय उपयोग' : 'Medicinal & Ayurvedic Uses'}</span>
                    </p>
                    <p className="text-xs text-teal-100/80 mt-0.5 line-clamp-1">
                      {currentLang === 'en'
                        ? (species.partsUsed || species.medicinalUses)
                        : (species.partsUsedMr || species.medicinalUsesMr || species.partsUsed)}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-teal-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}
              {species.treeSeasons && species.treeParts && (
                <button
                  type="button"
                  onClick={() => setActiveDetailTab('tree_visuals')}
                  className="p-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-left transition-all cursor-pointer group flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <CloudRain className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>{currentLang === 'mr' ? '३ ऋतू व ४ वनस्पती भाग' : 'Phenology & Parts'}</span>
                    </p>
                    <p className="text-xs text-emerald-100/75 mt-0.5">
                      {currentLang === 'mr' ? 'पावसाळा · हिवाळा · उन्हाळा दृश्य कोश' : 'Seasonal canopy, bark & floral atlas'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}
              {species.treeIdentification && (
                <button
                  type="button"
                  onClick={() => setActiveDetailTab('tree_id')}
                  className="p-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-left transition-all cursor-pointer group flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{currentLang === 'mr' ? 'शास्त्रीय निदान मार्गदर्शक' : 'Diagnostic Field Guide'}</span>
                    </p>
                    <p className="text-xs text-emerald-100/75 mt-0.5">
                      {currentLang === 'mr' ? 'साल, पर्णरचना व समरूप प्रजातींतील भेद' : 'Bark cues & look-alike differentiation'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}
              {species.treeWildlife && (
                <button
                  type="button"
                  onClick={() => setActiveDetailTab('tree_wildlife')}
                  className="p-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-left transition-all cursor-pointer group flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <Binoculars className="w-4 h-4 text-teal-300 shrink-0" />
                      <span>{currentLang === 'mr' ? 'वन्यजीव, पक्षी व सरपटणारे' : 'Wildlife, Birds & Reptiles'}</span>
                    </p>
                    <p className="text-xs text-emerald-100/80 mt-0.5">
                      {currentLang === 'mr' ? 'प्राणी, पक्षी, सरपटणारे जीव व कीटक' : 'Dependent animals, birds, reptiles & insects'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-teal-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* FOREST TREE: 3 SEASONS & 4 PARTS VISUAL GALLERY (Dedicated Tab Only — Clean & Focused) */}
        {isTree && activeDetailTab === 'tree_visuals' && species.treeSeasons && species.treeParts && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* 3 Seasonal Appearance Cards */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                  <CloudRain className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>
                    {currentLang === 'mr'
                      ? 'ऋतुनिहाय स्वरूप (पावसाळा · हिवाळा · उन्हाळा)'
                      : currentLang === 'hi'
                      ? 'ऋतुनिहाय स्वरूप (मानसून · सर्दी · गर्मी)'
                      : 'Seasonal Phenology (Monsoon · Winter · Summer)'}
                  </span>
                </h4>
                <span className="text-xs font-semibold text-emerald-200/75">
                  {currentLang === 'mr' ? 'मोठे पाहण्यासाठी फोटोवर क्लिक करा' : 'Tap any photo to inspect fullscreen'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    key: 'monsoon',
                    slotField: 'tree_monsoon_photo',
                    Icon: CloudRain,
                    title: currentLang === 'mr' ? 'पावसाळा (जून–सप्टें)' : 'Monsoon (Jun–Sep)',
                    badgeColor: 'bg-emerald-700/90 text-white',
                    asset: species.treeSeasons.monsoon
                  },
                  {
                    key: 'winter',
                    slotField: 'tree_winter_photo',
                    Icon: Snowflake,
                    title: currentLang === 'mr' ? 'हिवाळा (नोव्हें–जाने)' : 'Winter (Nov–Jan)',
                    badgeColor: 'bg-sky-700/90 text-white',
                    asset: species.treeSeasons.winter
                  },
                  {
                    key: 'summer',
                    slotField: 'tree_summer_photo',
                    Icon: Sun,
                    title: currentLang === 'mr' ? 'उन्हाळा (मार्च–मे)' : 'Summer (Mar–May)',
                    badgeColor: 'bg-amber-600/90 text-white',
                    asset: species.treeSeasons.summer
                  }
                ].map((item) => {
                  const SeasonIcon = item.Icon;
                  const effectiveUrl =
                    treeSlotOverrides[item.slotField] !== undefined
                      ? treeSlotOverrides[item.slotField]
                      : (item.asset?.url && !failedUrls.has(item.asset.url) ? item.asset.url : '');
                  return (
                  <div
                    key={item.key}
                    className="bg-white/[0.06] rounded-2xl border border-white/12 overflow-hidden shadow-sm flex flex-col"
                  >
                    <div className="relative h-44 w-full bg-[#071D12] overflow-hidden group">
                      {effectiveUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomLightboxPhoto({
                              url: effectiveUrl,
                              title: item.title,
                              photographer: item.asset?.photographer || 'Botanical Archive',
                              license: item.asset?.license || 'CC BY-NC',
                              source: item.asset?.source || 'iNaturalist / Wikimedia Commons',
                              caption: currentLang === 'mr' ? item.asset?.captionMr : item.asset?.captionEn
                            });
                            setLightboxZoom(1);
                            setShowLightbox(true);
                          }}
                          className="w-full h-full cursor-zoom-in block"
                        >
                          <CachedImg
                            src={effectiveUrl}
                            fallbackSrcs={item.asset?.thumbnailUrl && item.asset.thumbnailUrl !== effectiveUrl ? [item.asset.thumbnailUrl] : undefined}
                            alt={`${species.marathiName} - ${item.title}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-emerald-100/75 text-xs gap-1.5">
                          <SeasonIcon className="w-5 h-5 text-emerald-400" />
                          <span>{currentLang === 'mr' ? 'अस्सल छायाचित्र प्रतीक्षेत' : currentLang === 'hi' ? 'सत्यापित चित्र प्रतीक्षारत' : 'Verified photo pending'}</span>
                        </div>
                      )}
                      <span className={`absolute top-2 left-2 px-2.5 py-1 rounded-lg text-xs font-bold shadow pointer-events-none inline-flex items-center gap-1 ${item.badgeColor}`}>
                        <SeasonIcon className="w-3 h-3 shrink-0" />
                        <span>{item.title}</span>
                      </span>
                      {effectiveUrl && (
                        <span className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white pointer-events-none">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="p-3 flex-1">
                      <ReadableBulletList
                        text={currentLang === 'mr' ? item.asset?.captionMr : item.asset?.captionEn}
                        currentLang={currentLang}
                        tone="dark"
                        compact
                        maxVisible={2}
                      />
                    </div>
                  </div>
                );
                })}
              </div>
            </div>

            {/* 4 Essential Tree Parts Grid: Trunk/Bark, Leaves, Flowers, Fruit */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {currentLang === 'mr'
                    ? 'वनस्पती अवयव आकारशास्त्र (खोड व साल · पाने · फुले · फळे व बिया)'
                    : currentLang === 'hi'
                    ? 'वृक्ष अंग आकारिकी (तना/छाल · पत्तियां · फूल · फल)'
                    : 'Diagnostic Tree Morphology (Trunk · Foliage · Inflorescence · Fruit)'}
                </span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    key: 'trunk',
                    slotField: 'tree_trunk_photo',
                    Icon: TreePine,
                    title: currentLang === 'mr' ? 'खोड व साल (Bark & Bole)' : 'Trunk & Bark',
                    border: 'border-amber-400/25',
                    bg: 'bg-amber-950/25',
                    asset: species.treeParts.trunk
                  },
                  {
                    key: 'leaves',
                    slotField: 'tree_leaves_photo',
                    Icon: Leaf,
                    title: currentLang === 'mr' ? 'पर्णरचना (Foliage)' : 'Leaves / Foliage',
                    border: 'border-emerald-400/25',
                    bg: 'bg-emerald-950/30',
                    asset: species.treeParts.leaves
                  },
                  {
                    key: 'flowers',
                    slotField: 'tree_flowers_photo',
                    Icon: Flower2,
                    title: currentLang === 'mr' ? 'पुष्पसंभार (Inflorescence)' : 'Flowers / Inflorescence',
                    border: 'border-rose-400/25',
                    bg: 'bg-rose-950/25',
                    asset: species.treeParts.flowers
                  },
                  {
                    key: 'fruit',
                    slotField: 'tree_fruit_photo',
                    Icon: Sprout,
                    title: currentLang === 'mr' ? 'फळ व बीज (Fruit & Seed)' : 'Fruit & Seeds',
                    border: 'border-teal-400/25',
                    bg: 'bg-teal-950/30',
                    asset: species.treeParts.fruit
                  }
                ].map((part) => {
                  const PartIcon = part.Icon;
                  const effectivePartUrl =
                    treeSlotOverrides[part.slotField] !== undefined
                      ? treeSlotOverrides[part.slotField]
                      : (part.asset?.url && !failedUrls.has(part.asset.url) ? part.asset.url : '');
                  return (
                  <div
                    key={part.key}
                    className={`rounded-2xl border ${part.border} ${part.bg} overflow-hidden shadow-sm flex flex-col`}
                  >
                    <div className="relative h-48 w-full bg-[#071D12] overflow-hidden group">
                      {effectivePartUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomLightboxPhoto({
                              url: effectivePartUrl,
                              title: part.title,
                              photographer: part.asset?.photographer || 'Botanical Archive',
                              license: part.asset?.license || 'CC BY-NC',
                              source: part.asset?.source || 'iNaturalist / Wikimedia Commons',
                              caption: currentLang === 'mr' ? part.asset?.captionMr : part.asset?.captionEn
                            });
                            setLightboxZoom(1);
                            setShowLightbox(true);
                          }}
                          className="w-full h-full cursor-zoom-in block"
                        >
                          <CachedImg
                            src={effectivePartUrl}
                            fallbackSrcs={part.asset?.thumbnailUrl && part.asset.thumbnailUrl !== effectivePartUrl ? [part.asset.thumbnailUrl] : undefined}
                            alt={`${species.marathiName} - ${part.title}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-emerald-100/75 text-xs gap-1.5">
                          <PartIcon className="w-6 h-6 text-emerald-400" />
                          <span>{currentLang === 'mr' ? 'अस्सल भाग छायाचित्र प्रतीक्षेत' : currentLang === 'hi' ? 'सत्यापित अंग चित्र प्रतीक्षारत' : 'Verified part photo pending'}</span>
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-black/85 text-white text-xs font-bold border border-white/15 pointer-events-none inline-flex items-center gap-1.5">
                        <PartIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>{part.title}</span>
                      </span>
                      {effectivePartUrl && (
                        <span className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white pointer-events-none">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <ReadableBulletList
                        text={currentLang === 'mr' ? part.asset?.captionMr : part.asset?.captionEn}
                        currentLang={currentLang}
                        tone="dark"
                        compact
                        maxVisible={2}
                      />
                    </div>
                  </div>
                );
                })}
              </div>
            </div>
          </div>
        )}

        {/* FOREST TREE: PROPER IDENTIFICATION GUIDE (Dedicated Tab Only) */}
        {isTree && activeDetailTab === 'tree_id' && species.treeIdentification && (
          <div id="sec-id-anatomy" className="scroll-mt-20 bg-white/[0.05] rounded-2xl p-4 sm:p-5 border border-amber-400/25 space-y-3.5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center space-x-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <Search className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h4 className="font-bold text-white text-sm sm:text-base">
                    {currentLang === 'mr'
                      ? 'शास्त्रीय क्षेत्रीय निदान मार्गदर्शक'
                      : 'Diagnostic Field Identification Guide'}
                  </h4>
                  <p className="text-xs text-amber-200/80 font-medium">
                    {currentLang === 'mr'
                      ? 'साल, पर्णमांडणी, पुष्प-फळ रचना व पर्णछत्रावरून निदान लक्षणे'
                      : 'Bark, phyllotaxy, floral/fruiting characters & canopy habit'}
                  </p>
                </div>
              </div>
            </div>

            {/* Diagnostic Field Key Highlight */}
            <div className="bg-emerald-950/65 border border-emerald-400/25 text-white rounded-xl p-3.5 text-xs sm:text-sm leading-relaxed">
              <span className="font-bold text-amber-300 flex items-center gap-1.5 mb-1.5 uppercase tracking-wide text-xs">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>{currentLang === 'mr' ? 'क्षेत्रीय ओळख सूत्र' : currentLang === 'hi' ? 'मैदानी पहचान सूत्र' : 'Field Diagnostic Key'}</span>
              </span>
              <ReadableBulletList
                text={
                  currentLang === 'mr'
                    ? species.treeIdentification.fieldQuickCheckMr
                    : species.treeIdentification.fieldQuickCheckEn
                }
                currentLang={currentLang}
                tone="dark"
                maxVisible={2}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="bg-white/[0.06] rounded-xl p-3 border border-amber-400/20 space-y-1.5">
                <span className="font-bold text-amber-200 flex items-center gap-1.5">
                  <TreePine className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'साल व खोड' : currentLang === 'hi' ? 'छाल व तना' : 'Bark & Trunk'}</span>
                </span>
                <ReadableBulletList
                  text={currentLang === 'mr' ? species.treeIdentification.barkAndTrunkMr : species.treeIdentification.barkAndTrunkEn}
                  currentLang={currentLang}
                  tone="dark"
                  compact
                  maxVisible={3}
                />
              </div>
              <div className="bg-white/[0.06] rounded-xl p-3 border border-emerald-400/20 space-y-1.5">
                <span className="font-bold text-emerald-200 flex items-center gap-1.5">
                  <Leaf className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'पर्णमांडणी व आकार' : currentLang === 'hi' ? 'पत्तियों की बनावट व आकार' : 'Leaf Arrangement & Shape'}</span>
                </span>
                <ReadableBulletList
                  text={currentLang === 'mr' ? species.treeIdentification.leavesPatternMr : species.treeIdentification.leavesPatternEn}
                  currentLang={currentLang}
                  tone="dark"
                  compact
                  maxVisible={3}
                />
              </div>
              <div className="bg-white/[0.06] rounded-xl p-3 border border-rose-400/20 space-y-1.5">
                <span className="font-bold text-rose-200 flex items-center gap-1.5">
                  <Flower2 className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'पुष्प व फळ निदान लक्षणे' : currentLang === 'hi' ? 'फूल व फल के पहचान लक्षण' : 'Floral & Fruiting Characters'}</span>
                </span>
                <ReadableBulletList
                  text={currentLang === 'mr' ? species.treeIdentification.flowersAndFruitMr : species.treeIdentification.flowersAndFruitEn}
                  currentLang={currentLang}
                  tone="dark"
                  compact
                  maxVisible={3}
                />
              </div>
              <div className="bg-white/[0.06] rounded-xl p-3 border border-white/14 space-y-1.5">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'पर्णछत्र व वृद्धी स्वरूप' : currentLang === 'hi' ? 'छत्र व वृद्धि स्वरूप' : 'Crown & Growth Habit'}</span>
                </span>
                <ReadableBulletList
                  text={currentLang === 'mr' ? species.treeIdentification.crownAndHabitMr : species.treeIdentification.crownAndHabitEn}
                  currentLang={currentLang}
                  tone="dark"
                  compact
                  maxVisible={3}
                />
              </div>
            </div>

            {(species.treeIdentification.similarSpeciesDiffMr || species.treeIdentification.similarSpeciesDiffEn) && (
              <div className="bg-amber-950/35 rounded-xl p-3 border border-amber-400/25 text-xs text-emerald-50 space-y-1.5">
                <span className="font-bold text-amber-200 flex items-center gap-1.5">
                  <GitCompare className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'समरूप वृक्षप्रजातींपासून भेद:' : currentLang === 'hi' ? 'मिलती-जुलती प्रजातियों से अंतर:' : 'Differential Diagnosis from Look-Alikes:'}</span>
                </span>
                <ReadableBulletList
                  text={
                    currentLang === 'mr'
                      ? (species.treeIdentification.similarSpeciesDiffMr || species.treeIdentification.similarSpeciesDiffEn)
                      : (species.treeIdentification.similarSpeciesDiffEn || species.treeIdentification.similarSpeciesDiffMr)
                  }
                  currentLang={currentLang}
                  tone="dark"
                  compact
                  maxVisible={3}
                />
              </div>
            )}

            {allSpecies.length > 1 && (
              <LookAlikeCompareCard
                species={species}
                allSpecies={allSpecies}
                cachedPhotos={cachedPhotos}
                currentLang={currentLang}
                onCompareWith={(primary, lookAlike) => onCompareWith(primary, lookAlike)}
              />
            )}
          </div>
        )}

        {/* FOREST TREE: FULL DEPENDENT WILDLIFE (Animals, Birds, Reptiles & Amphibians, Insects) */}
        {isTree && activeDetailTab === 'tree_wildlife' && (
          <div id="sec-wildlife" className="scroll-mt-20">
            <WildlifeDependencySection species={species} currentLang={currentLang} />
          </div>
        )}

        {/* MEDICINAL USES TAB CONTENT (Medicinal Plants AND Medicinal Forest Trees) */}
        {((isMedicinal && activeDetailTab === 'uses') || (hasTreeMedicinal && activeDetailTab === 'tree_medicinal')) && (
          <div id="sec-uses-seeds" className="scroll-mt-20 space-y-4 animate-in fade-in duration-150">
            {(species.safetyWarningMr || species.safetyWarning) && (
              <div className="bg-rose-950/50 border border-rose-400/40 rounded-2xl p-4 flex items-start space-x-3 text-rose-100 shadow-sm">
                <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-xs sm:text-sm text-rose-200 uppercase tracking-wide">
                    {currentLang === 'mr' ? 'सुरक्षा व विषाक्तता खबरदारी' : currentLang === 'hi' ? 'सुरक्षा एवं विषाक्तता सावधानी' : 'Safety & Toxicity Precautions'}
                  </h4>
                  <ReadableBulletList
                    text={currentLang === 'mr' ? (species.safetyWarningMr || species.safetyWarning) : (species.safetyWarning || species.safetyWarningMr)}
                    currentLang={currentLang}
                    tone="dark"
                    maxVisible={4}
                    forceBullets
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Useful Parts */}
              <div className="bg-teal-950/40 rounded-2xl p-4 border border-teal-400/25 space-y-1.5">
                <h4 className="text-xs font-bold text-teal-200 uppercase tracking-wide flex items-center gap-1.5">
                  <Leaf className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'औषधी दृष्ट्या उपयोगी भाग' : currentLang === 'hi' ? 'औषधीय रूप से उपयोगी भाग' : 'Plant Parts Utilized'}</span>
                </h4>
                <p className="text-sm font-bold text-white leading-snug">
                  {currentLang === 'mr'
                    ? (species.partsUsedMr || species.partsUsed)
                    : (species.partsUsed || species.partsUsedMr)}
                </p>
              </div>

              {/* Preparation & Administration */}
              <div className="bg-amber-950/35 rounded-2xl p-4 border border-amber-400/25 space-y-1.5">
                <h4 className="text-xs font-bold text-amber-200 uppercase tracking-wide flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'पारंपरिक वापर पद्धत (काढा / लेप)' : currentLang === 'hi' ? 'पारंपरिक उपयोग विधि (काढ़ा / लेप)' : 'Preparation & Formulation'}</span>
                </h4>
                <ReadableBulletList
                  text={
                    currentLang === 'mr'
                      ? (species.preparationMethodMr || species.preparationMethod)
                      : (species.preparationMethod || species.preparationMethodMr)
                  }
                  currentLang={currentLang}
                  tone="dark"
                  compact
                  maxVisible={3}
                />
              </div>
            </div>

            {/* Primary Medicinal Uses */}
            <div className="bg-white/[0.06] rounded-2xl p-4 border border-teal-400/25 shadow-sm space-y-2">
              <h4 className="text-xs sm:text-sm font-bold text-teal-200 flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-teal-300 shrink-0" />
                <span>{currentLang === 'mr' ? 'प्रमुख आयुर्वेदिक व वनौषधी उपयोग' : currentLang === 'hi' ? 'प्रमुख आयुर्वेदिक एवं औषधीय उपयोग' : 'Primary Ayurvedic & Ethnobotanical Uses'}</span>
              </h4>
              <ReadableBulletList
                text={
                  currentLang === 'mr'
                    ? (species.medicinalUsesMr || species.medicinalUses)
                    : (species.medicinalUses || species.medicinalUsesMr)
                }
                currentLang={currentLang}
                tone="dark"
                maxVisible={4}
                forceBullets
              />
            </div>

            {/* Ailments Treated & Therapeutic Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {species.ailmentsTreated && species.ailmentsTreated.length > 0 && (
                <div className="bg-white/[0.05] rounded-2xl p-3.5 border border-white/12 space-y-2">
                  <span className="text-xs font-bold text-teal-200 flex items-center gap-1.5">
                    <Stethoscope className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                    <span>{currentLang === 'mr' ? 'प्रमुख चिकित्सा संदर्भ' : currentLang === 'hi' ? 'उपचार योग्य स्थितियाँ' : 'Indicated Conditions'}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {species.ailmentsTreated.map((item, idx) => (
                      <span key={idx} className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-teal-400/15 text-teal-100 border border-teal-400/25">
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {species.therapeuticActions && species.therapeuticActions.length > 0 && (
                <div className="bg-white/[0.05] rounded-2xl p-3.5 border border-white/12 space-y-2">
                  <span className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{currentLang === 'mr' ? 'औषधी गुणधर्म' : currentLang === 'hi' ? 'औषधीय गुणधर्म' : 'Pharmacological Actions'}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {species.therapeuticActions.map((act, idx) => (
                      <span key={idx} className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-400/15 text-emerald-100 border border-emerald-400/25">
                        {act}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="text-xs text-emerald-100/75 bg-black/25 p-3 rounded-xl border border-white/10 flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>
                {currentLang === 'mr'
                  ? 'टीप: वरील माहिती पारंपरिक आयुर्वेद व वनस्पतिशास्त्र संदर्भावर आधारित आहे. कोणताही औषधी उपाय करण्यापूर्वी वैद्यकीय तज्ज्ञांचा सल्ला घ्यावा.'
                  : currentLang === 'hi'
                  ? 'नोट: उपरोक्त जानकारी पारंपरिक आयुर्वेद व वनस्पतिशास्त्र संदर्भ पर आधारित है। किसी भी औषधीय उपयोग से पहले योग्य चिकित्सक की सलाह लें।'
                  : 'Note: Compiled from Ayurvedic and ethnobotanical literature for botanical reference only. Consult a qualified physician prior to medicinal use.'}
              </span>
            </div>
          </div>
        )}

        {/* VIDARBHA WEEDS IMPACT & CONTROL TAB CONTENT */}
        {isWeed && activeDetailTab === 'weed_control' && (
          <div id="sec-uses-seeds" className="scroll-mt-20 space-y-4 animate-in fade-in duration-150">
            {(species.safetyWarningMr || species.safetyWarning) && (
              <div className="bg-rose-950/55 border border-rose-400/40 rounded-2xl p-4 flex items-start space-x-3 text-rose-100 shadow-sm">
                <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-xs sm:text-sm text-rose-200 uppercase tracking-wide">
                    {currentLang === 'mr' ? 'विषाक्तता व हाताळणी खबरदारी' : currentLang === 'hi' ? 'विषाक्तता व संभालने की सावधानी' : 'Toxicity, Allergy & Handling Precautions'}
                  </h4>
                  <ReadableBulletList
                    text={currentLang === 'mr' ? (species.safetyWarningMr || species.safetyWarning) : (species.safetyWarning || species.safetyWarningMr)}
                    currentLang={currentLang}
                    tone="dark"
                    maxVisible={4}
                    forceBullets
                  />
                </div>
              </div>
            )}

            <div className="bg-rose-950/35 rounded-2xl p-4 border border-rose-400/25 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-xs sm:text-sm font-bold text-rose-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>{currentLang === 'mr' ? 'कुरण, वन्यजीव व पिकावरील परिणाम' : currentLang === 'hi' ? 'चरागाह, वन्यजीव व फसल पर प्रभाव' : 'Ecological, Meadow & Crop Impact'}</span>
                </h4>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/35">
                  {species.weedCategory === 'invasive_forest' ? (currentLang === 'mr' ? 'जंगल व कुरण तण' : currentLang === 'hi' ? 'जंगल व चरागाह खरपतवार' : 'Forest & Meadow Invasive')
                    : species.weedCategory === 'kharif_crop' ? (currentLang === 'mr' ? 'खरीप काळी जमीन तण' : currentLang === 'hi' ? 'खरीफ काली मिट्टी खरपतवार' : 'Kharif Black-Soil Weed')
                    : species.weedCategory === 'rabi_crop' ? (currentLang === 'mr' ? 'रब्बी व फळबाग तण' : currentLang === 'hi' ? 'रबी व बाग खरपतवार' : 'Rabi & Orchard Weed')
                    : species.weedCategory === 'parasitic' ? (currentLang === 'mr' ? 'परजीवी मूळ तण' : currentLang === 'hi' ? 'परजीवी जड़ खरपतवार' : 'Parasitic Root Weed')
                    : species.weedCategory === 'aquatic' ? (currentLang === 'mr' ? 'पाणतण व दलदल तण' : currentLang === 'hi' ? 'जलीय व दलदल खरपतवार' : 'Aquatic & Wetland Weed')
                    : (currentLang === 'mr' ? 'पडीक जमीन तण' : currentLang === 'hi' ? 'बंजर भूमि खरपतवार' : 'Fallow & Wasteland Weed')}
                </span>
              </div>
              <ReadableBulletList
                text={currentLang === 'mr' ? (species.weedImpactMr || species.weedImpactEn || species.ecologicalRole) : (species.weedImpactEn || species.weedImpactMr || species.ecologicalRole)}
                currentLang={currentLang}
                tone="dark"
                maxVisible={3}
                forceBullets
              />
            </div>

            <div className="bg-emerald-950/45 rounded-2xl p-4 border border-emerald-400/25 space-y-2">
              <h4 className="text-xs sm:text-sm font-bold text-emerald-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{currentLang === 'mr' ? 'एकात्मिक तण व्यवस्थापन व नियंत्रण' : currentLang === 'hi' ? 'एकीकृत खरपतवार प्रबंधन व नियंत्रण' : 'Integrated Weed Management & Control'}</span>
              </h4>
              <ReadableBulletList
                text={currentLang === 'mr' ? (species.weedControlMr || species.weedControlEn) : (species.weedControlEn || species.weedControlMr)}
                currentLang={currentLang}
                tone="dark"
                maxVisible={4}
                forceBullets
              />
            </div>

            <div className="bg-amber-950/35 rounded-2xl p-4 border border-amber-400/25 space-y-1.5">
              <h4 className="text-xs font-bold text-amber-200 uppercase tracking-wide flex items-center gap-1.5">
                <Sprout className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{currentLang === 'mr' ? 'बीजप्रसार प्रतिबंध' : 'Dispersal & Seedbank Prevention'}</span>
              </h4>
              <ReadableBulletList
                text={currentLang === 'en' || !isOfflineTranslateMode ? species.seedCharacteristics : translateSeedDescription(species.seedCharacteristics, currentLang)}
                currentLang={currentLang}
                tone="dark"
                compact
                maxVisible={3}
              />
            </div>
          </div>
        )}

        {/* PROFILE / DIAGNOSTIC & MORPHOLOGY SECTION */}
        {(activeDetailTab === 'profile' || activeDetailTab === 'tree_overview') && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {isMedicinal && (
              <button
                type="button"
                onClick={() => setActiveDetailTab('uses')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/35 text-teal-100 font-bold text-xs sm:text-sm flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>
                    {currentLang === 'mr'
                      ? `उपयोगी भाग: ${species.partsUsedMr || species.partsUsed} — संपूर्ण औषधी उपयोग पहा`
                      : `Part Used: ${species.partsUsed} — Open Therapeutics Tab`}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-teal-300" />
              </button>
            )}

            {isWeed && (
              <button
                type="button"
                onClick={() => setActiveDetailTab('weed_control')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-100 font-bold text-xs sm:text-sm flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>
                    {currentLang === 'mr'
                      ? 'परिसंस्था परिणाम, विषाक्तता व एकात्मिक नियंत्रण पहा'
                      : 'View Ecological Impact, Toxicity & Management'}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-rose-300" />
              </button>
            )}

            {/* Spot It in 5 Seconds */}
            {(() => {
              const spotText =
                currentLang === 'en' || !isOfflineTranslateMode
                  ? species.keyDiagnosticFeatures
                  : currentLang === 'mr'
                  ? toMarathiNumerals(translateOfflineTextQuick(species.keyDiagnosticFeatures, 'mr').translated)
                  : translateOfflineTextQuick(species.keyDiagnosticFeatures, currentLang).translated;
              return (
                <div id="sec-id-anatomy" className="scroll-mt-20 bg-white/[0.06] rounded-2xl p-4 sm:p-5 border border-emerald-400/22 space-y-2.5 shadow-sm">
                  <h4 className="text-xs sm:text-sm font-extrabold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-300" />
                    <span>
                      {currentLang === 'mr'
                        ? '५ सेकंदांत कसे ओळखाल'
                        : currentLang === 'hi'
                        ? '५ सेकंड में कैसे पहचानें'
                        : 'Spot It in 5 Seconds'}
                    </span>
                  </h4>
                  <ReadableBulletList
                    text={spotText}
                    currentLang={currentLang}
                    tone="dark"
                    maxVisible={3}
                    forceBullets
                  />
                </div>
              );
            })()}

            {/* Dependent Wildlife (Animals, Birds, Reptiles & Amphibians, Insects) — Shown for ALL 5 Species Categories! */}
            <div id="sec-wildlife" className="scroll-mt-20">
              <WildlifeDependencySection species={species} currentLang={currentLang} />
            </div>

            {/* One-Tap Compare with Closest Look-Alike Shortcut */}
            {allSpecies.length > 1 && (
              <LookAlikeCompareCard
                species={species}
                allSpecies={allSpecies}
                cachedPhotos={cachedPhotos}
                currentLang={currentLang}
                onCompareWith={(primary, lookAlike) => onCompareWith(primary, lookAlike)}
              />
            )}
          </div>
        )}

        {/* SEED APPEARANCE, COLLECTION & VERIFIED AUTHENTIC SEED PHOTO REPORTING */}
        {(activeDetailTab === 'seed' || activeDetailTab === 'tree_overview') && (
          <div id="sec-uses-seeds" className="scroll-mt-20 bg-white/[0.06] rounded-2xl p-4 sm:p-5 border border-amber-400/22 space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center gap-1.5 text-amber-200 font-bold text-sm">
              <Sprout className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{currentLang === 'mr' ? 'बीज आकारशास्त्र व रचना' : currentLang === 'hi' ? 'बीज आकारिकी एवं संरचना' : 'Seed Morphology & Diagnostics'}</span>
            </div>

            {/* Dedicated Seed Collection Month Callout */}
            <div className="bg-emerald-950/65 border border-emerald-400/25 text-white p-3 rounded-xl flex items-center justify-between shadow-xs">
              <div className="flex items-center space-x-2.5">
                <span className="w-9 h-9 rounded-xl bg-amber-400/18 border border-amber-400/30 flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5 text-amber-300" />
                </span>
                <div>
                  <span className="text-xs uppercase tracking-wider text-emerald-200 font-bold block">
                    {currentLang === 'mr' ? 'बीज संकलन योग्य कालावधी' : currentLang === 'hi' ? 'बीज संकलन उपयुक्त अवधि' : 'Optimal Seed Harvest Window'}
                  </span>
                  <span className="text-sm font-bold text-amber-300">
                    {getSeedHarvestMonths(species, currentLang)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white/[0.05] p-3.5 rounded-xl border border-white/12">
              <ReadableBulletList
                text={currentLang === 'en' || !isOfflineTranslateMode ? species.seedAppearance : translateSeedDescription(species.seedAppearance, currentLang)}
                currentLang={currentLang}
                tone="dark"
                maxVisible={3}
              />
            </div>

            <div className="bg-amber-950/30 p-3 rounded-xl border border-amber-400/20 space-y-1.5">
              <span className="font-bold text-xs text-amber-200 block">
                {currentLang === 'mr' ? 'बीज संकलन व प्रसार वैशिष्ट्ये:' : 'Harvest, Viability & Dispersal:'}
              </span>
              <ReadableBulletList
                text={currentLang === 'en' || !isOfflineTranslateMode ? species.seedCharacteristics : translateSeedDescription(species.seedCharacteristics, currentLang)}
                currentLang={currentLang}
                tone="dark"
                compact
                maxVisible={2}
              />
            </div>

            {/* Authentic Seed Photo + Dedicated Reporting Button */}
            {(() => {
              const seedCurated = getCuratedSeedPhotoForSpecies(species.id, species.scientificName);
              const effectiveSeedUrl = seedOverrideUrl || seedCurated?.photoUrl || '';
              const wikiUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(species.scientificName.trim().replace(/\s+/g, '_'))}`;

              if (effectiveSeedUrl) {
                return (
                  <div className="bg-black/25 rounded-xl p-3 border border-amber-400/25 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-200">
                      <span className="flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>
                          {currentLang === 'mr'
                            ? 'प्रमाणित बीज संदर्भ छायाचित्र'
                            : 'Verified Seed Reference Photograph'}
                        </span>
                      </span>
                      <span className="text-xs bg-amber-400/20 text-amber-200 border border-amber-400/30 px-2 py-0.5 rounded-full font-mono">
                        {seedOverrideUrl ? 'Verified' : (seedCurated?.license || 'CC BY-SA 4.0')}
                      </span>
                    </div>

                    <div className="relative h-48 rounded-xl overflow-hidden bg-[#06180F] border border-white/12">
                      <CachedImg
                        src={effectiveSeedUrl}
                        alt={`${species.marathiName} seed`}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <a
                        href={wikiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-300 font-bold hover:underline inline-flex items-center space-x-1 text-xs"
                      >
                        <span>Wikipedia</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              }

              return (
                <div className="bg-black/25 rounded-xl p-3.5 border border-white/12 space-y-2.5">
                  <div className="flex items-start space-x-2 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-xs sm:text-sm text-white">
                        {currentLang === 'mr' ? 'प्रमाणित बीज छायाचित्र उपलब्ध नाही' : currentLang === 'hi' ? 'प्रमाणित बीज छवि उपलब्ध नहीं' : 'Verified Seed Photograph Unavailable'}
                      </span>
                      <p className="text-xs sm:text-xs text-emerald-100/75 leading-relaxed mt-0.5">
                        {currentLang === 'mr'
                          ? 'असत्यापित प्रतिमा टाळण्यासाठी या प्रजातीचे बीज छायाचित्र रिक्त ठेवले आहे.'
                          : currentLang === 'hi'
                          ? 'असत्यापित छवि से बचने हेतु इस प्रजाति का बीज चित्र रिक्त रखा गया है।'
                          : 'No verified seed photograph is currently indexed; unverified imagery is omitted to maintain taxonomic accuracy.'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-end gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={`https://www.inaturalist.org/taxa/search?q=${encodeURIComponent(species.scientificName)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/18 text-emerald-200 text-xs font-bold border border-white/15"
                      >
                        <span>iNaturalist</span>
                        <ExternalLink className="w-3 h-3 text-emerald-300" />
                      </a>
                      <a
                        href={wikiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/18 text-emerald-200 text-xs font-bold border border-white/15"
                      >
                        <span>Wikipedia</span>
                        <ExternalLink className="w-3 h-3 text-emerald-300" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Organoleptic & Palatability Profile (STRICTLY Grasses ONLY, shown cleanly inside Quick ID tab) */}
        {!isMedicinal &&
          !isTree &&
          !isWeed &&
          !isLegume &&
          species.plantType !== 'climber_parasite' &&
          species.plantType !== 'fungi_algae_lichen' &&
          (!species.isDynamicallyLoaded || Boolean(species.leafTasteWhenChewed?.trim() || species.seedTasteWhenChewed?.trim())) &&
          activeDetailTab === 'profile' && (() => {
          const taste = getSpeciesTasteProfile(species);
          return (
            <div className="bg-white/[0.06] rounded-2xl p-4 sm:p-5 border border-white/12 space-y-3.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-2.5">
                  <span className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/30 flex items-center justify-center shrink-0">
                    <Droplets className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="font-bold text-white text-sm sm:text-base leading-snug">
                      {currentLang === 'mr'
                        ? 'चव व चारा ग्राह्यता चाचणी'
                        : currentLang === 'hi'
                        ? 'स्वाद एवं चारा ग्राह्यता परीक्षण'
                        : 'Organoleptic & Palatability Profile'}
                    </h4>
                    <p className="text-xs text-emerald-100/75 font-medium">
                      {currentLang === 'mr'
                        ? 'पर्ण व बीज चव गुणधर्म आणि तृणभक्षी वन्यजीव पसंती'
                        : currentLang === 'hi'
                        ? 'पत्ती एवं बीज स्वाद गुणधर्म तथा वन्यजीव ग्राह्यता'
                        : 'Foliar/grain sensory cues & herbivore grazing preference'}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-amber-400/20 text-amber-200 border border-amber-400/35 shrink-0">
                  {taste.dominantNote === 'sweet' ? (currentLang === 'mr' ? 'गोडसर' : currentLang === 'hi' ? 'मीठा' : 'Sweet')
                    : taste.dominantNote === 'aromatic' ? (currentLang === 'mr' ? 'सुगंधी' : currentLang === 'hi' ? 'सुगंधित' : 'Aromatic')
                    : taste.dominantNote === 'protein_rich' ? (currentLang === 'mr' ? 'प्रोटीनयुक्त' : currentLang === 'hi' ? 'प्रोटीनयुक्त' : 'Protein-Rich')
                    : taste.dominantNote === 'starchy' ? (currentLang === 'mr' ? 'पिठाळ / दाणेदार' : currentLang === 'hi' ? 'दानेदार' : 'Starchy')
                    : (currentLang === 'mr' ? 'तुरट / तंतुमय' : currentLang === 'hi' ? 'कसैला / रेशेदार' : 'Fibrous / Astringent')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                <div className="bg-emerald-950/35 rounded-xl p-3.5 border border-emerald-400/20 space-y-1.5">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-emerald-200">
                    <Leaf className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{currentLang === 'mr' ? 'पर्ण चव व पोत' : currentLang === 'hi' ? 'पत्ती का स्वाद' : 'Foliar Taste & Texture'}</span>
                  </div>
                  <ReadableBulletList
                    text={currentLang === 'mr' ? taste.leafTaste.mr : taste.leafTaste.en}
                    currentLang={currentLang}
                    tone="dark"
                    compact
                    maxVisible={2}
                  />
                </div>

                <div className="bg-amber-950/30 rounded-xl p-3.5 border border-amber-400/20 space-y-1.5">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-amber-200">
                    <Sprout className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{currentLang === 'mr' ? 'बीज चव गुणधर्म' : currentLang === 'hi' ? 'बीज का स्वाद' : 'Grain / Seed Note'}</span>
                  </div>
                  <ReadableBulletList
                    text={currentLang === 'mr' ? taste.seedTaste.mr : taste.seedTaste.en}
                    currentLang={currentLang}
                    tone="dark"
                    compact
                    maxVisible={2}
                  />
                </div>
              </div>

              <div className="bg-emerald-950/65 border border-emerald-400/25 text-white rounded-xl p-3.5 flex items-start space-x-2.5">
                <Binoculars className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <span className="font-bold text-amber-300 block text-xs uppercase tracking-wider">
                    {currentLang === 'mr' ? 'तृणभक्षी वन्यजीव पसंती व क्षेत्रीय नोंद' : currentLang === 'hi' ? 'वन्यजीव ग्राह्यता व क्षेत्रीय टिप्पणी' : 'Herbivore Preference & Field Note'}
                  </span>
                  <ReadableBulletList
                    text={currentLang === 'mr' ? taste.diagnosticTip.mr : taste.diagnosticTip.en}
                    currentLang={currentLang}
                    tone="dark"
                    compact
                    maxVisible={2}
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* Collapsible Advanced Botanical Specs (Expanded in one tap for botanists, hidden when unrecorded) */}
        {(activeDetailTab === 'profile' || activeDetailTab === 'tree_overview') &&
          Boolean(species.ligule?.trim() || species.auricle?.trim() || species.collar?.trim()) && (
          <div className="bg-white/[0.06] rounded-2xl border border-white/12 overflow-hidden animate-in fade-in duration-150">
            <button
              type="button"
              onClick={() => setShowAdvancedSpecs((prev) => !prev)}
              aria-expanded={showAdvancedSpecs}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-bold text-white block leading-tight">
                    {currentLang === 'mr'
                      ? 'प्रगत वनस्पतीशास्त्रीय तपशील'
                      : currentLang === 'hi'
                      ? 'उन्नत वनस्पतिशास्त्रीय विवरण'
                      : 'Advanced Botanical Specs'}
                  </span>
                  <span className="text-xs text-emerald-100/75 font-medium block truncate mt-0.5">
                    {isTree
                      ? (currentLang === 'mr' ? 'खोड/साल, पानांची रचना व फूल-फळ तपशील' : currentLang === 'hi' ? 'छाल, पत्ती संरचना व फूल-फल विवरण' : 'Bark, leaf architecture & flower-fruit traits')
                      : isMedicinal || isWeed
                      ? (currentLang === 'mr' ? 'पान, खोड व फूल-फळ सूक्ष्म रचना' : currentLang === 'hi' ? 'पत्ती, तना व फूल-फल सूक्ष्म संरचना' : 'Leaf, stem & floral diagnostic structure')
                      : (currentLang === 'mr' ? 'लिग्युल, ऑरिकल व कॉलर सूक्ष्म ओळख' : currentLang === 'hi' ? 'लिग्यूल, ऑरिकल व कॉलर सूक्ष्म पहचान' : 'Ligule, auricle & collar diagnostic morphology')}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 shrink-0">
                <span className="hidden sm:inline">
                  {showAdvancedSpecs
                    ? (currentLang === 'mr' ? 'लपवा' : currentLang === 'hi' ? 'छुपाएं' : 'Hide')
                    : (currentLang === 'mr' ? 'पहा' : currentLang === 'hi' ? 'देखें' : 'View')}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-emerald-300 transition-transform duration-200 ${showAdvancedSpecs ? 'rotate-180' : ''}`}
                />
              </span>
            </button>

            {showAdvancedSpecs && (
              <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-white/10 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
                  <div className="py-2 sm:py-0 sm:pr-4 space-y-1">
                    <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide block">
                      {isTree ? (currentLang === 'mr' ? 'पानांची रचना' : 'Leaf Pattern') : isMedicinal || isWeed ? (currentLang === 'mr' ? 'पानांची रचना' : 'Leaf Structure') : anatomyLabels.ligule[currentLang]}
                    </span>
                    <ReadableBulletList
                      text={localizeBotanicalText(species.ligule, currentLang)}
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>

                  <div className="py-2.5 sm:py-0 sm:px-4 space-y-1">
                    <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide block">
                      {isTree ? (currentLang === 'mr' ? 'खोड व साल रचना' : 'Bark & Trunk') : isMedicinal || isWeed ? (currentLang === 'mr' ? 'खोड व देठ रचना' : 'Stem & Surface') : anatomyLabels.auricle[currentLang]}
                    </span>
                    <ReadableBulletList
                      text={localizeBotanicalText(species.auricle, currentLang)}
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>

                  <div className="pt-2.5 sm:pt-0 sm:pl-4 space-y-1">
                    <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide block">
                      {isTree || isMedicinal || isWeed ? (currentLang === 'mr' ? 'फूल व फळ रचना' : 'Flower & Fruit') : anatomyLabels.collar[currentLang]}
                    </span>
                    <ReadableBulletList
                      text={localizeBotanicalText(species.collar, currentLang)}
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Airy Editorial Ecology & Distribution Section (Dedicated Tab for Grass/Legume; shown on Profile for Medicinal/Weed & Tree Overview) */}
        {((!isMedicinal && !isTree && !isWeed && activeDetailTab === 'ecology') || ((isMedicinal || isWeed) && activeDetailTab === 'profile') || (isTree && activeDetailTab === 'tree_overview')) && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {!isMedicinal && !isTree && !isWeed && activeDetailTab === 'ecology' && (
              <WildlifeDependencySection species={species} currentLang={currentLang} />
            )}
            <div className="bg-white/[0.06] rounded-2xl p-4 sm:p-5 border border-white/12 space-y-3.5">
              <h4 className="text-xs sm:text-sm font-extrabold text-teal-300 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-300" />
                <span>{currentLang === 'mr' ? 'आढळ, परिसर व पर्यावरणीय महत्त्व' : currentLang === 'hi' ? 'आवास, वितरण व पारिस्थितिक भूमिका' : 'Habitat, Distribution & Ecological Role'}</span>
              </h4>

              {(() => {
                const enhancedBio = currentLang === 'en' ? null : getSpeciesEnhancedProfile(species);
                const wildlifeBio = currentLang === 'en' ? null : getSpeciesWildlifeProfile(species);

                const resolvePureLocalizedBio = (
                  rawEn: string | undefined,
                  pureFallbackMrHi: string
                ): string => {
                  if (currentLang === 'en') return rawEn || '';
                  const quickTranslated = translateOfflineTextQuick(rawEn || '', currentLang).translated;
                  if (quickTranslated && !hasLeakedEnglishProse(quickTranslated)) {
                    const cleaned = cleanPureDevanagariUiText(quickTranslated, currentLang);
                    return currentLang === 'mr' ? toMarathiNumerals(cleaned) : cleaned;
                  }
                  const fallbackCleaned = cleanPureDevanagariUiText(pureFallbackMrHi, currentLang);
                  return currentLang === 'mr' ? toMarathiNumerals(fallbackCleaned) : fallbackCleaned;
                };

                const habitatPureFallback = enhancedBio
                  ? pickLangText(enhancedBio.soilAndLight, currentLang)
                  : '';
                const distributionPureFallback = enhancedBio
                  ? pickLangText(enhancedBio.penchMicroHabitats, currentLang)
                  : '';
                const habitPureFallback =
                  currentLang === 'mr'
                    ? species.plantType === 'tree'
                      ? 'पेंच वनपरिसरातील नैसर्गिक जंगली वृक्ष.'
                      : species.plantType === 'medicinal'
                      ? 'पेंच वनपरिसरातील नैसर्गिक औषधी वनस्पती.'
                      : species.plantType === 'legume'
                      ? 'पेंच परिसरातील नैसर्गिक शेंगवर्गीय वनस्पती.'
                      : species.plantType === 'weed'
                      ? 'अतिक्रमणकारी तण प्रजाती.'
                      : 'पेंच गवताळ कुरणांतील नैसर्गिक गवत प्रजाती.'
                    : species.plantType === 'tree'
                    ? 'पेंच वन क्षेत्र का प्राकृतिक जंगली वृक्ष।'
                    : species.plantType === 'medicinal'
                    ? 'पेंच वन क्षेत्र की प्राकृतिक औषधीय वनस्पति।'
                    : species.plantType === 'legume'
                    ? 'पेंच क्षेत्र की प्राकृतिक फलीदार वनस्पति।'
                    : species.plantType === 'weed'
                    ? 'आक्रामक खरपतवार प्रजाति।'
                    : 'पेंच घास के मैदानों की प्राकृतिक घास प्रजाति।';
                const nutritivePureFallback = enhancedBio
                  ? pickLangText(enhancedBio.grazingResponse, currentLang)
                  : '';
                const ecologicalPureFallback = wildlifeBio
                  ? (currentLang === 'mr' ? wildlifeBio.howUsefulMr : wildlifeBio.howUsefulHi)
                  : '';

                return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm pt-1">
                <div className="space-y-3.5 divide-y divide-white/10">
                  <div className="space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-200/85 block">{uiSectionLabels.habitatTitle[currentLang]}</span>
                    <ReadableBulletList
                      text={
                        currentLang === 'en'
                          ? species.habitat
                          : resolvePureLocalizedBio(species.habitat, habitatPureFallback)
                      }
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>
                  <div className="pt-3 space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-200/85 block">{uiSectionLabels.distributionTitle[currentLang]}</span>
                    <ReadableBulletList
                      text={
                        currentLang === 'en'
                          ? species.distributionInMH
                          : resolvePureLocalizedBio(species.distributionInMH, distributionPureFallback)
                      }
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>
                  <div className="pt-3 space-y-0.5">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-200/85 block">{uiSectionLabels.floweringTitle[currentLang]}</span>
                    <p className="text-white font-semibold text-sm sm:text-base">
                      {species.floweringSeason?.trim()
                        ? localizeSeason(species.floweringSeason, currentLang)
                        : currentLang === 'mr'
                        ? 'नोंद प्रलंबित'
                        : currentLang === 'hi'
                        ? 'विवरण उपलब्ध नहीं'
                        : 'Not yet recorded'}
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5 divide-y divide-white/10">
                  <div className="space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-200/85 block">{uiSectionLabels.habitTitle[currentLang]}</span>
                  <ReadableBulletList
                    text={(() => {
                      const heightSuffix = species.heightRange?.trim()
                        ? ` (${formatBotanicalHeight(species.heightRange, currentLang)})`
                        : '';
                      if (currentLang === 'en') {
                        return `${species.habit}${heightSuffix}`;
                      }
                      return `${resolvePureLocalizedBio(species.habit, habitPureFallback)}${heightSuffix}`;
                    })()}
                    currentLang={currentLang}
                    tone="dark"
                    compact
                    maxVisible={2}
                  />
                </div>
                {isMedicinal ? (
                  <div className="pt-3 space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-teal-300 block">
                      {currentLang === 'mr'
                        ? 'औषधी गुणधर्म व घटक'
                        : currentLang === 'hi'
                        ? 'औषधीय गुण व घटक'
                        : 'Therapeutic & Botanical Properties'}
                    </span>
                    <ReadableBulletList
                      text={
                        currentLang === 'en'
                          ? species.nutritiveValue
                          : resolvePureLocalizedBio(
                              species.nutritiveValue,
                              species.medicinalUsesMr && !hasLeakedEnglishProse(species.medicinalUsesMr)
                                ? species.medicinalUsesMr
                                : nutritivePureFallback
                            )
                      }
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>
                ) : isWeed ? (
                  <div className="pt-3 space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-rose-300 block">
                      {currentLang === 'mr'
                        ? 'विषारीपणा व जैव-रासायनिक माहिती'
                        : currentLang === 'hi'
                        ? 'विषाक्तता व जैव-रासायनिक जानकारी'
                        : 'Toxicity & Allelopathic Profile'}
                    </span>
                    <ReadableBulletList
                      text={
                        currentLang === 'en'
                          ? species.nutritiveValue
                          : resolvePureLocalizedBio(
                              species.nutritiveValue,
                              species.weedControlMr && !hasLeakedEnglishProse(species.weedControlMr)
                                ? species.weedControlMr
                                : nutritivePureFallback
                            )
                      }
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>
                ) : (
                  <div className="pt-3 space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-200/80 block">{uiSectionLabels.nutritiveTitle[currentLang]}</span>
                    <ReadableBulletList
                      text={
                        currentLang === 'en'
                          ? species.nutritiveValue
                          : resolvePureLocalizedBio(species.nutritiveValue, nutritivePureFallback)
                      }
                      currentLang={currentLang}
                      tone="dark"
                      compact
                      maxVisible={2}
                    />
                  </div>
                )}
                <div className="pt-3 space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-200/85 block">{uiSectionLabels.ecologicalTitle[currentLang]}</span>
                  <ReadableBulletList
                    text={
                      currentLang === 'en'
                        ? species.ecologicalRole
                        : resolvePureLocalizedBio(species.ecologicalRole, ecologicalPureFallback)
                    }
                    currentLang={currentLang}
                    tone="dark"
                    compact
                    maxVisible={2}
                  />
                </div>
              </div>
            </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Pench Micro-Habitat, Meadow Restoration/Propagation, Regional/Gondi Names, Synonyms & Verified References */}
        <SpeciesManagementAndReferencesSection
          species={species}
          allSpecies={allSpecies}
          currentLang={currentLang}
        />

        {/* Photo Credits Accordion */}
        <div className="border-t border-white/12 pt-4 mt-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowAttribution((prev) => !prev)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="text-xs font-bold text-white">
                {uiSectionLabels.photoCreditsTitle[currentLang]}
              </span>
            </div>
            <div className="flex items-center space-x-1 text-xs text-emerald-200/80 font-medium">
              <span>{showAttribution ? (currentLang === 'mr' ? 'लपवा' : 'Hide') : (currentLang === 'mr' ? 'पहा' : 'Show')}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showAttribution ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {showAttribution && (
            <div className="mt-3 p-3.5 bg-black/30 rounded-2xl border border-white/12 animate-in fade-in duration-150">
              <p className="text-xs text-emerald-100/70">
                {currentLang === 'mr'
                  ? 'सर्व छायाचित्रे CC0, Public Domain, CC BY किंवा CC BY-SA परवान्याअंतर्गत संकलित आहेत.'
                  : currentLang === 'hi'
                  ? 'सभी छायाचित्र CC0, Public Domain, CC BY अथवा CC BY-SA लाइसेंस अंतर्गत संग्रहीत हैं।'
                  : 'All images compiled under verified CC0, Public Domain, CC BY, or CC BY-SA licenses.'}
              </p>

              <div className="mt-2.5 space-y-2">
                {realPhotos.length > 0 ? (
                  realPhotos.map((p, idx) => (
                    <div
                      key={p.id}
                      className="bg-white/[0.06] p-2.5 rounded-xl border border-white/12 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">
                          #{idx + 1} {p.attribution.caption || species.marathiName}
                        </p>
                        <p className="text-xs text-emerald-100/75">
                          {t('photographer', currentLang)}: <span className="text-white font-semibold">{p.attribution.photographer}</span> • {t('license', currentLang)}: <span className="text-emerald-300 font-bold">{p.attribution.license}</span> • {t('source', currentLang)}: <span className="text-emerald-100">{p.attribution.source}</span>
                        </p>
                      </div>
                      {p.attribution.url && (
                        <a
                          href={p.attribution.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-300 hover:text-white shrink-0 p-1"
                          title="View source"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="bg-white/[0.06] p-2.5 rounded-xl border border-white/12 text-xs">
                    <p className="font-bold text-white">
                      {species.photoAttribution.photographer}
                    </p>
                    <p className="text-xs text-emerald-100/75">
                      {t('license', currentLang)}: {species.photoAttribution.license} • {t('source', currentLang)}: {species.photoAttribution.source}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Offline QR Code / Nature Trail Signboard Modal */}
      {showQrTagModal && (
        <SpeciesQrTagModal
          species={species}
          currentLang={currentLang}
          onClose={() => setShowQrTagModal(false)}
        />
      )}

      {/* Report Wrong Image -> Instant Remove & Replace Modal */}
      {reportImageTarget && (
        <ReportSpeciesImageModal
          species={species}
          currentImageUrl={reportImageTarget.url}
          currentThumbnailUrl={reportImageTarget.thumbnailUrl}
          excludeUrls={realPhotos.flatMap((p) => [p.url, p.thumbnailUrl || '']).filter(Boolean)}
          currentLang={currentLang}
          imageType={reportImageTarget.imageType || 'hero'}
          onClose={() => setReportImageTarget(null)}
          onImageRectified={(newPhotoUrl, newThumbUrl, result) => {
            const removedUrl = reportImageTarget.url;
            const removedThumb = reportImageTarget.thumbnailUrl;
            setFailedUrls((prev) => {
              const next = new Set(prev);
              if (removedUrl) next.add(removedUrl);
              if (removedThumb) next.add(removedThumb);
              if (newPhotoUrl) next.delete(newPhotoUrl);
              if (newThumbUrl) next.delete(newThumbUrl);
              return next;
            });
            setPhotos((prev) => {
              const cleaned = prev.filter(
                (p) =>
                  p.url !== removedUrl &&
                  p.thumbnailUrl !== removedUrl &&
                  (!removedThumb || (p.url !== removedThumb && p.thumbnailUrl !== removedThumb)) &&
                  (!newPhotoUrl || p.url !== newPhotoUrl)
              );
              if (!newPhotoUrl) return cleaned;
              const replacement: GrassPhoto = {
                id: `replaced_${species.id}_${Date.now()}`,
                speciesId: species.id,
                url: newPhotoUrl,
                thumbnailUrl: newThumbUrl || newPhotoUrl,
                attribution: result.attribution,
                isManualUpload: false,
                addedAt: Date.now()
              };
              return [replacement, ...cleaned];
            });
            setSelectedPhotoIndex(0);
            setActivePhotoOverrideSrc(newPhotoUrl || '');
            setHeroImageFailed(false);
            onPhotosUpdated?.();
          }}
        />
      )}

      {/* Slim Audio Control Bar + 4-Action Bottom Species Navigation Bar (docked above AdMob Banner Slot) */}
      {(() => {
        const actionBarEl = (
          <div className="w-full max-w-full flex flex-col print:hidden">
            <SpeciesAudioControlBar
              speciesId={species.id}
              currentLang={currentLang}
              voiceSnap={voiceSnap}
              onPlayStart={startSpeciesVoicePlayback}
              onPause={() => aiVoicePlayer.pause()}
              onResume={() => aiVoicePlayer.resume()}
              onStop={() => aiVoicePlayer.stop()}
              onSeekBy={(delta) => aiVoicePlayer.seekBy(delta)}
              onSeekTo={(sec) => aiVoicePlayer.seekTo(sec)}
              onChangeSpeed={handleChangeVoiceSpeed}
            />
            <nav
              aria-label={currentLang === 'mr' ? 'प्रजाती कृती पट्टी' : currentLang === 'hi' ? 'प्रजाति एक्शन बार' : 'Species actions'}
              className="app-bottom-nav print:hidden bg-[#061810]/96 border-t border-white/12 py-1 shadow-[0_-4px_14px_rgba(0,0,0,0.36)]"
            >
              <div className="w-full max-w-4xl mx-auto grid grid-cols-4 gap-1.5">
                {/* 1. Back Button (Restored) */}
                <button
                  type="button"
                  onClick={() => {
                    aiVoicePlayer.stop();
                    onBack();
                  }}
                  className="min-h-[46px] px-1.5 py-1.5 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 bg-[var(--bg-surface-muted)] hover:bg-white/15 text-[var(--text-primary)] border border-[var(--border-subtle)] font-bold text-[11px] sm:text-sm active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] min-w-0"
                  aria-label={currentLang === 'mr' ? 'मागे जा' : currentLang === 'hi' ? 'वापस जाएँ' : 'Back'}
                >
                  <ArrowLeft className="w-[18px] h-[18px] text-emerald-300 shrink-0" />
                  <span className="truncate max-w-full">
                    {currentLang === 'mr' ? 'मागे' : currentLang === 'hi' ? 'वापस' : 'Back'}
                  </span>
                </button>

                {/* 2. Audio (Play / Resume / Stop) */}
                <button
                  type="button"
                  onClick={handleToggleTopVoice}
                  className={`min-h-[46px] px-1.5 py-1.5 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 font-extrabold text-[11px] sm:text-sm shadow-sm active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] min-w-0 ${
                    isVoicePlaying || isVoiceConnecting
                      ? 'bg-[var(--brand-accent)] text-[#1A1202]'
                      : 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[#041B0F]'
                  }`}
                  aria-label={
                    isVoicePlaying || isVoiceConnecting
                      ? currentLang === 'mr' ? 'आवाज थांबवा' : 'Stop voice'
                      : isVoicePaused
                      ? currentLang === 'mr' ? 'पुन्हा सुरू करा' : 'Resume voice'
                      : currentLang === 'mr' ? 'माहिती ऐका' : 'Listen'
                  }
                >
                  {isVoiceConnecting ? (
                    <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" />
                  ) : isVoicePlaying ? (
                    <Square className="w-4 h-4 fill-current shrink-0" />
                  ) : isVoicePaused ? (
                    <Play className="w-4 h-4 fill-current shrink-0" />
                  ) : (
                    <Volume2 className="w-[18px] h-[18px] shrink-0" />
                  )}
                  <span className="truncate max-w-full">
                    {isVoicePlaying || isVoiceConnecting
                      ? currentLang === 'mr' ? 'थांबवा' : currentLang === 'hi' ? 'रोकें' : 'Stop'
                      : isVoicePaused
                      ? currentLang === 'mr' ? 'सुरू' : currentLang === 'hi' ? 'चलाएँ' : 'Resume'
                      : currentLang === 'mr' ? 'ऐका' : currentLang === 'hi' ? 'सुनें' : 'Listen'}
                  </span>
                </button>

                {/* 3. Compare */}
                <button
                  type="button"
                  onClick={() => onCompareWith(species)}
                  className="min-h-[46px] px-1.5 py-1.5 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 bg-[var(--bg-surface-muted)] hover:bg-[var(--brand-primary-soft)] text-[var(--text-primary)] hover:text-[var(--brand-primary)] border border-[var(--border-subtle)] font-bold text-[11px] sm:text-sm active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] min-w-0"
                  aria-label={t('compareWith', currentLang)}
                >
                  <GitCompare className="w-[18px] h-[18px] text-[var(--brand-primary)] shrink-0" />
                  <span className="truncate max-w-full">
                    {currentLang === 'mr' ? 'तुलना' : currentLang === 'hi' ? 'तुलना' : 'Compare'}
                  </span>
                </button>

                {/* 4. Share */}
                <button
                  type="button"
                  onClick={handleShareSpecies}
                  className="min-h-[46px] px-1.5 py-1.5 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 bg-[var(--bg-surface-muted)] hover:bg-[var(--brand-accent-soft)] text-[var(--text-primary)] hover:text-[var(--brand-accent)] border border-[var(--border-subtle)] font-bold text-[11px] sm:text-sm active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] min-w-0"
                  aria-label={currentLang === 'mr' ? 'शेअर करा' : currentLang === 'hi' ? 'शेयर करें' : 'Share'}
                >
                  <Share2 className="w-[18px] h-[18px] text-[var(--brand-accent)] shrink-0" />
                  <span className="truncate max-w-full">
                    {currentLang === 'mr' ? 'शेअर' : currentLang === 'hi' ? 'शेयर' : 'Share'}
                  </span>
                </button>
              </div>
            </nav>
          </div>
        );
        const slot =
          typeof document !== 'undefined'
            ? document.getElementById('app-species-action-bar-slot')
            : null;
        return slot ? createPortal(actionBarEl, slot) : actionBarEl;
      })()}
    </div>
  );
};
