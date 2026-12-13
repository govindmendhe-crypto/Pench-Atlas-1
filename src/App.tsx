/**
 * Grass Field Notebook (गवत क्षेत्रीय नोंदवही) - Main App Entry
 * Maharashtra Forest Department Species Identification & Meadow Development PWA
 * Compiled by Govind Mendhe, Forest Guard, Pench Tiger Reserve
 */

import React, { useState, useEffect, useMemo, useCallback, startTransition } from 'react';
import {
  Home,
  Compass,
  Settings
} from 'lucide-react';
import {
  GrassSpecies,
  GrassPhoto,
  AppSettings,
  Language,
  MonitorHealthState,
  BotanicalCorrection,
  TreeCategory,
  WeedCategory
} from './types';
import { coreGrassSpecies } from './data/grasses';
import { sortPhotosByPriority } from './data/speciesPhotoIndex';
import { dbService } from './services/db';
import { healthMonitor } from './services/healthMonitor';
import {
  offlineCacheService,
  OFFLINE_DISMISSED_FLAG_KEY,
  IncrementalSyncResult
} from './services/offlineCacheService';
import { Navbar } from './components/Navbar';
import { HomeHubView } from './components/HomeHubView';
import { SpeciesList, PlantTypeFilterType, TasteFilterType } from './components/SpeciesList';
import { MedicinalSubCategory } from './utils/medicinalSubGroup';
import { SpeciesDetail } from './components/SpeciesDetail';
import { SpeciesCompareModal } from './components/SpeciesCompareModal';
import { IdentifyView } from './components/IdentifyView';
import { SettingsView } from './components/SettingsView';
import { AppSplashScreen } from './components/AppSplashScreen';
import { AboutDialogModal } from './components/AboutDialogModal';
import { HealthMonitorModal } from './components/HealthMonitorModal';
import { OfflineDownloadModal } from './components/OfflineDownloadModal';
import { TranslatorModal } from './components/TranslatorModal';
import { purgeSvgPhotosFromCache } from './services/wikimedia';
import {
  subscribeToCommunitySpecies,
  fetchServerCustomSpecies,
  flushPendingCommunitySpecies,
  getPendingCommunitySpeciesIds
} from './services/communitySpecies';
import { aiVoicePlayer } from './services/aiVoicePlayer';
import { buildDetailedSpeciesVoiceScript } from './utils/speciesVoiceScript';
import { offlineImageQueue } from './services/offlineImageQueue';
import { subscribeToCommunityObservations, CommunityObservation } from './services/communityObservations';
import { mapObservationsToSpeciesPhotos } from './utils/speciesResolver';
import { triggerGoogleTranslate, rescanGoogleTranslate } from './utils/googleTranslateHelper';
import { initAndroidAdaptiveBanner, isNativeAndroidPlatform } from './services/admobService';
import { isFirestoreOfflineMode } from './services/firebase';
import { applyBotanicalCorrections } from './services/aiInspector';
import {
  subscribeToGlobalRectifications,
  flushPendingRectificationsToFirestore
} from './services/rectificationSync';
import { ForestAmbienceBackdrop } from './components/ForestAmbienceBackdrop';
import { forestSoundscape } from './services/forestSoundscape';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AudioStatusToast } from './components/AudioStatusToast';
import { TtsSetupGuideModal } from './components/TtsSetupGuideModal';
import { initializeAppWorkspace, triggerHaptic } from './services/mobileAppCapabilities';
import { initializeNativeFolders } from './services/nativeStorage';
import { isStandaloneApkMode } from './config/offlineMediaConfig';
import {
  APP_SCROLL_VIEWPORT_ID,
  getAppViewportScrollTop,
  scrollAppViewportTo
} from './utils/appScroll';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { initFontScaleListener } from './utils/fontScale';
import { initSunlightMode } from './utils/sunlightMode';
import { viewportLayoutService } from './services/viewportLayoutService';
import { initDeviceAndLayoutService } from './services/deviceAndLayoutService';
import { ensurePhoneAppFolders } from './services/phoneStorageService';
import { AppInfoPrivacyModal } from './components/AppInfoPrivacyModal';
import { PermissionRationaleModal } from './components/PermissionRationaleModal';

type TabType = 'species' | 'identify' | 'settings';

export default function App() {
  // Navigation
  const [activeTab, setActiveTab] = useState<TabType>('species');
  const [inspectedSpecies, setInspectedSpecies] = useState<GrassSpecies | null>(null);
  const [comparingPair, setComparingPair] = useState<{ first: GrassSpecies; second?: GrassSpecies } | null>(null);
  const [lastViewedSpeciesId, setLastViewedSpeciesId] = useState<string | null>(null);
  const savedScrollPos = React.useRef<number>(0);

  // Lifted SpeciesList filter & search state (preserved across Back navigation from any tree/weed/species detail)
  const [speciesViewMode, setSpeciesViewMode] = useState<'home' | 'category'>('home');
  const [openCalendarOnCategory, setOpenCalendarOnCategory] = useState<boolean>(false);
  const [speciesSearchTerm, setSpeciesSearchTerm] = useState('');
  const [forageFilter, setForageFilter] = useState<'all' | 'High' | 'Medium' | 'Low'>('all');
  const [plantTypeFilter, setPlantTypeFilter] = useState<PlantTypeFilterType>('grass');
  const [treeSubFilter, setTreeSubFilter] = useState<TreeCategory | 'all'>('all');
  const [weedSubFilter, setWeedSubFilter] = useState<WeedCategory | 'all'>('all');
  const [medicinalSubFilter, setMedicinalSubFilter] = useState<MedicinalSubCategory | 'all'>('all');
  const [tasteFilter, setTasteFilter] = useState<TasteFilterType>('all');
  const [showTastePills, setShowTastePills] = useState<boolean>(false);
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [selectedMonthId, setSelectedMonthId] = useState<number | null>(null);

  // Global Datasets
  const [allSpecies, setAllSpecies] = useState<GrassSpecies[]>(() =>
    Array.from(new Map(coreGrassSpecies.map((s) => [s.id, s])).values())
  );
  const [cachedPhotos, setCachedPhotos] = useState<GrassPhoto[]>([]);
  const [communityObservations, setCommunityObservations] = useState<CommunityObservation[]>([]);
  const [globalCorrections, setGlobalCorrections] = useState<BotanicalCorrection[]>([]);
  const allSpeciesRef = React.useRef<GrassSpecies[]>(allSpecies);
  const appliedRectIdsRef = React.useRef<Set<string>>(new Set());
  const userSelectedLangThisSessionRef = React.useRef<boolean>(false);

  useEffect(() => {
    allSpeciesRef.current = allSpecies;
  }, [allSpecies]);
  const [settings, setSettings] = useState<AppSettings>({
    language: 'mr',
    geminiApiKey: '',
    sttApiKey: '',
    enableAutonomousMonitor: true,
    autoSyncOnline: true,
    defaultObserverName: 'गोविंद मेंढे (Govind Mendhe)',
    rangePresets: [],
    roundPresets: [],
    beatPresets: []
  });

  // Autonomous Health Monitor & Offline Package State
  const [monitorState, setMonitorState] = useState<MonitorHealthState>(healthMonitor.getHealthState());
  const [showSplash, setShowSplash] = useState(true);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showAppInfoPrivacyModal, setShowAppInfoPrivacyModal] = useState(false);
  const [showMonitorModal, setShowMonitorModal] = useState(false);
  const [showOfflineDownloadModal, setShowOfflineDownloadModal] = useState(false);
  const [isFirstTimeOfflinePrompt, setIsFirstTimeOfflinePrompt] = useState(false);
  const [showTranslatorModal, setShowTranslatorModal] = useState(false);
  const [showTtsGuideModal, setShowTtsGuideModal] = useState(false);
  const [showExitBackToast, setShowExitBackToast] = useState(false);
  const lastHomeBackPressRef = React.useRef<number>(0);
  const exitBackToastTimerRef = React.useRef<number | null>(null);
  const [isDownloadingOffline, setIsDownloadingOffline] = useState(false);
  const [offlineProgress, setOfflineProgress] = useState(0);
  const [dataUpdatedAt, setDataUpdatedAt] = useState<number>(() => offlineCacheService.getLastUpdatedAtSync());
  const [isSyncingIncremental, setIsSyncingIncremental] = useState(false);
  const [incrementalSyncNote, setIncrementalSyncNote] = useState('');
  const [identifyInitialSubTab, setIdentifyInitialSubTab] = useState<'toughKey' | 'regional' | 'parts' | 'glossary'>('toughKey');
  const [forestSoundEnabled, setForestSoundEnabled] = useState<boolean>(false);
  const [forestVolume, setForestVolume] = useState<number>(() => forestSoundscape.getVolume());

  // Unlock global HTMLAudioElement + AudioContext on first touchstart/click/pointerdown (SM-T220 safe)
  useEffect(() => {
    const unlock = () => {
      aiVoicePlayer.unlockAudio();
    };
    window.addEventListener('touchstart', unlock, { passive: true, capture: true });
    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('click', unlock, { passive: true, capture: true });
    return () => {
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('click', unlock, true);
    };
  }, []);

  // Polite background Pre-fetch Offline Image Queue: caches tiny thumbnails for all species for offline/low-bandwidth use
  useEffect(() => {
    if (allSpecies.length === 0 || isStandaloneApkMode()) return;
    const timer = window.setTimeout(() => {
      void offlineImageQueue.startBackgroundThumbnailQueue(allSpecies, cachedPhotos);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [allSpecies.length, cachedPhotos.length]);

  const handleToggleForestSound = () => {
    if (forestSoundEnabled) {
      forestSoundscape.stop();
      setForestSoundEnabled(false);
    } else {
      const started = forestSoundscape.start();
      setForestSoundEnabled(started);
    }
  };

  const handleChangeForestVolume = (vol: number) => {
    const applied = forestSoundscape.setVolume(vol);
    setForestVolume(applied);
  };

  const pendingDeepLinkSpeciesIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    const cleanupFontScale = initFontScaleListener();
    const cleanupViewportLayout = viewportLayoutService.init();
    const cleanupDeviceLayout = initDeviceAndLayoutService();
    initSunlightMode();
    return () => {
      cleanupFontScale();
      cleanupDeviceLayout();
      cleanupViewportLayout();
      forestSoundscape.stop();
      if (exitBackToastTimerRef.current !== null) {
        window.clearTimeout(exitBackToastTimerRef.current);
      }
    };
  }, []);

  // Handle Android Home-Screen App Shortcut & QR Plant-Tag Deep Links (/?species=<id>, /?category=..., /?tab=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const shortcutSpeciesId = params.get('species');
      const shortcutCategory = params.get('category');
      const shortcutTab = params.get('tab');

      if (shortcutSpeciesId) {
        const matched = allSpeciesRef.current.find((s) => s.id === shortcutSpeciesId);
        if (matched) {
          setActiveTab('species');
          setLastViewedSpeciesId(matched.id);
          setInspectedSpecies(matched);
        } else {
          pendingDeepLinkSpeciesIdRef.current = shortcutSpeciesId;
        }
      } else if (
        shortcutCategory === 'grass' ||
        shortcutCategory === 'tree' ||
        shortcutCategory === 'weed' ||
        shortcutCategory === 'climber_parasite' ||
        shortcutCategory === 'fungi_algae_lichen' ||
        shortcutCategory === 'herb_medicinal'
      ) {
        setActiveTab('species');
        setPlantTypeFilter(shortcutCategory as PlantTypeFilterType);
        setSpeciesViewMode('category');
      } else if (shortcutTab === 'identify' || shortcutTab === 'settings') {
        setActiveTab(shortcutTab);
      }

      if (shortcutSpeciesId || shortcutCategory || shortcutTab) {
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({ penchAtlasRoot: true }, '', cleanUrl);
      }
    } catch {}
  }, []);

  // Resolve deferred ?species=<id> deep link if the species arrives from IndexedDB / community store
  useEffect(() => {
    const pendingId = pendingDeepLinkSpeciesIdRef.current;
    if (!pendingId) return;
    const matched = allSpecies.find((s) => s.id === pendingId);
    if (matched) {
      pendingDeepLinkSpeciesIdRef.current = null;
      setActiveTab('species');
      setLastViewedSpeciesId(matched.id);
      setInspectedSpecies(matched);
    }
  }, [allSpecies]);

  // Android Hardware Back Button Support (closes overlays/modals -> detail -> category -> tab -> double-back exit toast on Home)
  const navStateRef = React.useRef({
    inspectedSpecies: null as GrassSpecies | null,
    speciesViewMode: 'home' as 'home' | 'category',
    activeTab: 'species' as TabType,
    showTranslatorModal: false,
    showOfflineDownloadModal: false,
    showMonitorModal: false,
    showAboutModal: false,
    showAppInfoPrivacyModal: false,
    showTtsGuideModal: false,
    hasComparingPair: false
  });
  const isHandlingPopStateRef = React.useRef(false);

  useEffect(() => {
    navStateRef.current = {
      inspectedSpecies,
      speciesViewMode,
      activeTab,
      showTranslatorModal,
      showOfflineDownloadModal,
      showMonitorModal,
      showAboutModal,
      showAppInfoPrivacyModal,
      showTtsGuideModal,
      hasComparingPair: Boolean(comparingPair)
    };
    if (isHandlingPopStateRef.current) {
      isHandlingPopStateRef.current = false;
      return;
    }
    const isSubView =
      Boolean(inspectedSpecies) ||
      speciesViewMode === 'category' ||
      activeTab !== 'species' ||
      showTranslatorModal ||
      showOfflineDownloadModal ||
      showMonitorModal ||
      showAboutModal ||
      showAppInfoPrivacyModal ||
      showTtsGuideModal ||
      Boolean(comparingPair);
    if (isSubView) {
      try {
        window.history.pushState({ penchAtlasNav: true }, '');
      } catch {}
    }
  }, [
    inspectedSpecies,
    speciesViewMode,
    activeTab,
    showTranslatorModal,
    showOfflineDownloadModal,
    showMonitorModal,
    showAboutModal,
    showAppInfoPrivacyModal,
    showTtsGuideModal,
    comparingPair
  ]);

  useEffect(() => {
    const handleBackNavigation = (allowDoubleBackExitToast: boolean): boolean => {
      // 1. Let active child overlays (e.g. fullscreen photo lightbox, PermissionRationaleModal) intercept back first
      try {
        const backEvent = new CustomEvent('pench:back-request', { cancelable: true });
        if (!window.dispatchEvent(backEvent)) {
          triggerHaptic(8);
          return true;
        }
      } catch {}

      const current = navStateRef.current;

      // 2. Close top-level modals cleanly before navigating screens
      if (current.showAppInfoPrivacyModal) {
        isHandlingPopStateRef.current = true;
        setShowAppInfoPrivacyModal(false);
        triggerHaptic(8);
        return true;
      }
      if (current.showTtsGuideModal) {
        isHandlingPopStateRef.current = true;
        setShowTtsGuideModal(false);
        triggerHaptic(8);
        return true;
      }
      if (current.showTranslatorModal) {
        aiVoicePlayer.stop();
        isHandlingPopStateRef.current = true;
        setShowTranslatorModal(false);
        triggerHaptic(8);
        return true;
      }
      if (current.showOfflineDownloadModal) {
        isHandlingPopStateRef.current = true;
        setShowOfflineDownloadModal(false);
        setIsFirstTimeOfflinePrompt(false);
        triggerHaptic(8);
        return true;
      }
      if (current.showMonitorModal) {
        isHandlingPopStateRef.current = true;
        setShowMonitorModal(false);
        triggerHaptic(8);
        return true;
      }
      if (current.showAboutModal) {
        isHandlingPopStateRef.current = true;
        setShowAboutModal(false);
        triggerHaptic(8);
        return true;
      }
      if (current.hasComparingPair) {
        aiVoicePlayer.stop();
        isHandlingPopStateRef.current = true;
        setComparingPair(null);
        triggerHaptic(8);
        return true;
      }

      // 3. Navigate back from species detail -> category/home
      if (current.inspectedSpecies) {
        aiVoicePlayer.stop();
        isHandlingPopStateRef.current = true;
        setInspectedSpecies(null);
        triggerHaptic(8);
        return true;
      }

      // 4. Navigate back from category species list -> Home Hub
      if (current.activeTab === 'species' && current.speciesViewMode === 'category') {
        aiVoicePlayer.stop();
        isHandlingPopStateRef.current = true;
        setOpenCalendarOnCategory(false);
        setSpeciesViewMode('home');
        triggerHaptic(8);
        return true;
      }

      // 5. Navigate back from Identify / Settings tab -> Home Hub
      if (current.activeTab !== 'species') {
        aiVoicePlayer.stop();
        isHandlingPopStateRef.current = true;
        setActiveTab('species');
        setSpeciesViewMode('home');
        triggerHaptic(8);
        return true;
      }

      // 6. On Home Hub with no open overlays -> "Press back again to exit" confirmation
      if (allowDoubleBackExitToast) {
        const now = Date.now();
        if (now - lastHomeBackPressRef.current < 2000) {
          lastHomeBackPressRef.current = 0;
          setShowExitBackToast(false);
          return false;
        }
        lastHomeBackPressRef.current = now;
        setShowExitBackToast(true);
        triggerHaptic(10);
        if (exitBackToastTimerRef.current !== null) {
          window.clearTimeout(exitBackToastTimerRef.current);
        }
        exitBackToastTimerRef.current = window.setTimeout(() => {
          setShowExitBackToast(false);
          exitBackToastTimerRef.current = null;
        }, 2000);
        return true;
      }

      return false;
    };

    const handlePopState = () => {
      handleBackNavigation(false);
    };

    const handleNativeHardwareBack = (): boolean => {
      return handleBackNavigation(true);
    };

    // Bridge called directly by MainActivity.java OnBackPressedCallback
    const win = window as unknown as {
      __onAndroidHardwareBack?: () => boolean;
    };
    win.__onAndroidHardwareBack = handleNativeHardwareBack;

    let capBackHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('backButton', () => {
        const handled = handleNativeHardwareBack();
        if (!handled) {
          void CapacitorApp.exitApp().catch(() => {});
        }
      })
        .then((handle) => {
          capBackHandle = handle;
        })
        .catch(() => {});
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (win.__onAndroidHardwareBack === handleNativeHardwareBack) {
        delete win.__onAndroidHardwareBack;
      }
      if (capBackHandle) {
        void capBackHandle.remove().catch(() => {});
      }
    };
  }, []);

  const isAndroidNative = isNativeAndroidPlatform();

  // Initialize non-intrusive BOTTOM_CENTER AdMob adaptive banner strictly on native Android
  // Wait until startup splash screen closes so ads never display over the launch screen (AdMob policy)
  useEffect(() => {
    if (!isAndroidNative || showSplash) return;
    return initAndroidAdaptiveBanner();
  }, [isAndroidNative, showSplash]);

  // Silently initialize native Android folders, workspace storage, IndexedDB catalog & offline photo index on launch
  useEffect(() => {
    async function initAppData() {
      try {
        const standaloneApk = isStandaloneApkMode();

        // Step 1: Silently initialize native Android folders, Scoped Documents folders & persistent workspace storage
        await Promise.all([
          initializeNativeFolders().catch(() => {}),
          ensurePhoneAppFolders().catch(() => {}),
          initializeAppWorkspace(coreGrassSpecies.length).catch(() => {})
        ]);

        // Step 2: Load Settings & Species Catalog from IndexedDB (skip /api server fetch in standalone APK)
        const [loadedSettings, dynamicSpecies, serverCustomSpecies] = await Promise.all([
          dbService.getSettings(),
          dbService.getAllDynamicSpecies(),
          standaloneApk ? Promise.resolve([] as GrassSpecies[]) : fetchServerCustomSpecies()
        ]);
        // Always open the app in Marathi by default unless the user already tapped another language this session
        setSettings((prev) => {
          const initialLang: Language = userSelectedLangThisSessionRef.current ? prev.language : 'mr';
          try {
            localStorage.setItem('lang', initialLang);
            localStorage.setItem('app_language', initialLang);
          } catch {}
          return { ...loadedSettings, language: initialLang };
        });

        const uniqueSpeciesMap = new Map<string, GrassSpecies>();
        coreGrassSpecies.forEach((s) => uniqueSpeciesMap.set(s.id, s));

        const combinedCustom = [...serverCustomSpecies, ...dynamicSpecies];
        if (combinedCustom.length > 0) {
          combinedCustom.forEach((ds) => {
            const existing = uniqueSpeciesMap.get(ds.id);
            if (existing) {
              const merged = { ...existing, ...ds };
              if (dbService.isBadOrBrokenImageUrl(merged.defaultPhotoUrl, ds.id)) {
                merged.defaultPhotoUrl = existing.defaultPhotoUrl;
                merged.photoAttribution = existing.photoAttribution;
              }
              uniqueSpeciesMap.set(ds.id, merged);
            } else {
              uniqueSpeciesMap.set(ds.id, ds);
            }
          });
        }
        setAllSpecies(Array.from(uniqueSpeciesMap.values()));

        // Step 3: Hydrate offline image index & purge invalid placeholders silently in background
        const [cacheStats, photos] = await Promise.all([
          offlineCacheService.hydrateOfflineCache(),
          purgeSvgPhotosFromCache().then(() => dbService.getAllPhotos())
        ]);
        if (cacheStats.lastUpdatedAt && cacheStats.lastUpdatedAt > 0) {
          setDataUpdatedAt(cacheStats.lastUpdatedAt);
        }
        setCachedPhotos(photos);

        if (cacheStats.isReady && cacheStats.count > 0) {
          healthMonitor.markOfflinePackageReady(
            cacheStats.count,
            cacheStats.totalBytes,
            cacheStats.storageBackend === 'none' ? 'idb' : cacheStats.storageBackend
          );
        }

        // Step 4: Start background autonomous health monitor (and web-only delta sync)
        healthMonitor.startAutonomousLoop();

        if (!standaloneApk && navigator.onLine && localStorage.getItem('offline_only_mode') !== 'true') {
          setIsSyncingIncremental(true);
          offlineCacheService
            .syncIncrementalUpdates((note) => setIncrementalSyncNote(note))
            .then((syncRes) => {
              if (syncRes.updatedAt) {
                setDataUpdatedAt(syncRes.updatedAt);
              }
              if (syncRes.updatedSpecies.length > 0) {
                setAllSpecies((prev) => {
                  const map = new Map(prev.map((s) => [s.id, s]));
                  syncRes.updatedSpecies.forEach((sp) => map.set(sp.id, sp));
                  return Array.from(map.values());
                });
                reloadPhotos();
                healthMonitor.runDiagnosticsAndRepair();
              }
            })
            .catch(() => {})
            .finally(() => {
              setIsSyncingIncremental(false);
              setIncrementalSyncNote('');
            });
        }
      } catch (err) {
        console.error('Initialization error:', err);
      }
    }

    initAppData();

    const unsubRectifications = subscribeToGlobalRectifications((rectifications) => {
      setGlobalCorrections(rectifications);
      const newItems = rectifications.filter((r) => r.id && !appliedRectIdsRef.current.has(r.id));
      if (newItems.length === 0) return;

      newItems.forEach((r) => appliedRectIdsRef.current.add(r.id));

      try {
        const raw = localStorage.getItem('ai_botanical_corrections_log_v3');
        const existing: BotanicalCorrection[] = raw ? JSON.parse(raw) : [];
        const map = new Map<string, BotanicalCorrection>();
        newItems.forEach((c) => map.set(c.id, c));
        existing.forEach((c) => {
          if (!map.has(c.id)) map.set(c.id, c);
        });
        localStorage.setItem('ai_botanical_corrections_log_v3', JSON.stringify(Array.from(map.values()).slice(0, 300)));
      } catch {}

      applyBotanicalCorrections(newItems, allSpeciesRef.current, false)
        .then((updatedList) => {
          setAllSpecies(updatedList);
          if (newItems.some((c) => c.field === 'photo_removed' || c.field === 'photo')) {
            dbService.getAllPhotos().then((photos) => setCachedPhotos(photos)).catch(() => {});
          }
        })
        .catch(() => {});
    });

    const coreSpeciesIdSet = new Set(coreGrassSpecies.map((s) => s.id));
    const unsubSpecies = subscribeToCommunitySpecies((cloudSpecies, meta) => {
      const cloudIdSet = new Set(cloudSpecies.map((cs) => cs.id));
      const pendingIdSet = getPendingCommunitySpeciesIds();
      const isAuthoritativeServerSnapshot = !meta?.fromCache;

      setAllSpecies((prev) => {
        const map = new Map<string, GrassSpecies>();
        // Keep all built-in core species and any local unsynced pending drafts
        prev.forEach((s) => {
          const isCommunityDynamic = Boolean(s.isDynamicallyLoaded || s.addedByUserId) && !coreSpeciesIdSet.has(s.id);
          if (!isCommunityDynamic) {
            map.set(s.id, s);
          } else if (!isAuthoritativeServerSnapshot || cloudIdSet.has(s.id) || pendingIdSet.has(s.id)) {
            map.set(s.id, s);
          }
        });
        // Apply all current Cloud Firestore community species
        cloudSpecies.forEach((cs) => {
          map.set(cs.id, cs);
        });
        return Array.from(map.values());
      });

      // Persist active cloud community species to local IndexedDB for offline access
      cloudSpecies.forEach((cs) => {
        dbService.saveDynamicSpecies(cs).catch(() => {});
      });

      // When an authoritative server snapshot arrives, purge any community species deleted by Admin/creator from IndexedDB
      if (isAuthoritativeServerSnapshot) {
        dbService.getAllDynamicSpecies()
          .then((localDynamic) => {
            localDynamic.forEach((ds) => {
              const isCore = coreSpeciesIdSet.has(ds.id);
              if (!isCore && !cloudIdSet.has(ds.id) && !pendingIdSet.has(ds.id)) {
                dbService.deleteDynamicSpecies(ds.id).catch(() => {});
              }
            });
          })
          .catch(() => {});

        setInspectedSpecies((current) => {
          if (!current) return current;
          const isCommunityDynamic = Boolean(current.isDynamicallyLoaded || current.addedByUserId) && !coreSpeciesIdSet.has(current.id);
          if (isCommunityDynamic && !cloudIdSet.has(current.id) && !pendingIdSet.has(current.id)) {
            return null;
          }
          return current;
        });
      }
    });

    const unsubObservations = subscribeToCommunityObservations((obs) => {
      setCommunityObservations(obs);
    });

    // Flush any species added offline up to Cloud Firestore when online or upon reconnecting
    if (typeof navigator === 'undefined' || navigator.onLine) {
      flushPendingCommunitySpecies().catch(() => {});
    }
    const handleOnlineFlush = () => {
      flushPendingCommunitySpecies().catch(() => {});
      if (!isFirestoreOfflineMode()) {
        flushPendingRectificationsToFirestore().catch(() => {});
      }
    };
    window.addEventListener('online', handleOnlineFlush);

    const unsubscribe = healthMonitor.subscribe((state) => {
      setMonitorState(state);
    });

    return () => {
      window.removeEventListener('online', handleOnlineFlush);
      unsubSpecies();
      unsubObservations();
      unsubRectifications();
      unsubscribe();
      healthMonitor.stopAutonomousLoop();
    };
  }, []);

  const mergedSpeciesPhotos = useMemo(() => {
    const mapByKey = new Map<string, GrassPhoto>();
    // Member photos are intentionally excluded; only curated & verified botanical photos are included
    for (const p of cachedPhotos) {
      if (p.isManualUpload) continue;
      const key = `${p.speciesId}::${p.url}`;
      if (!mapByKey.has(key)) {
        mapByKey.set(key, p);
      }
    }
    return sortPhotosByPriority(Array.from(mapByKey.values()));
  }, [cachedPhotos]);

  const reloadPhotos = async () => {
    const photos = await dbService.getAllPhotos();
    setCachedPhotos(photos);
  };

  // Live species/photo refresh listener
  useEffect(() => {
    const handleSpeciesRectified = async () => {
      const dynamicSpecies = await dbService.getAllDynamicSpecies().catch(() => []);
      if (dynamicSpecies.length > 0) {
        setAllSpecies((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          dynamicSpecies.forEach((ds) => {
            const existing = map.get(ds.id);
            map.set(ds.id, existing ? { ...existing, ...ds } : ds);
          });
          return Array.from(map.values());
        });
      }
      reloadPhotos().catch(() => {});
    };

    window.addEventListener('botanical-species-rectified', handleSpeciesRectified);
    return () => {
      window.removeEventListener('botanical-species-rectified', handleSpeciesRectified);
    };
  }, []);

  const handleManualIncrementalSync = async (): Promise<IncrementalSyncResult> => {
    setIsSyncingIncremental(true);
    try {
      const syncRes = await offlineCacheService.syncIncrementalUpdates((note) =>
        setIncrementalSyncNote(note)
      );
      if (syncRes.updatedAt) {
        setDataUpdatedAt(syncRes.updatedAt);
      }
      if (syncRes.updatedSpecies.length > 0) {
        setAllSpecies((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          syncRes.updatedSpecies.forEach((sp) => map.set(sp.id, sp));
          return Array.from(map.values());
        });
        await reloadPhotos();
        await healthMonitor.runDiagnosticsAndRepair();
      }
      return syncRes;
    } finally {
      setIsSyncingIncremental(false);
      setIncrementalSyncNote('');
    }
  };

  const speciesByIdMap = useMemo(() => {
    const map = new Map<string, GrassSpecies>();
    for (const sp of allSpecies) {
      map.set(sp.id, sp);
    }
    return map;
  }, [allSpecies]);

  const handleLanguageChange = useCallback((lang: Language) => {
    // Immediately flush any active speech queue in the previous language before switching
    aiVoicePlayer.stop();
    userSelectedLangThisSessionRef.current = true;
    document.documentElement.lang = lang;
    startTransition(() => {
      setSettings((prev) => {
        const updated = { ...prev, language: lang };
        setTimeout(() => {
          dbService.saveSettings(updated);
          try {
            localStorage.setItem('lang', lang);
            localStorage.setItem('app_language', lang);
          } catch {}
        }, 0);
        return updated;
      });
    });
  }, []);

  const openSpeciesDetail = useCallback(
    (sp: GrassSpecies, saveScroll: boolean = true) => {
      if (saveScroll) {
        savedScrollPos.current = getAppViewportScrollTop();
      }
      // Keep audio unlock & playback trigger synchronous inside the tap gesture for instant 0ms AI sound
      aiVoicePlayer.unlockAudio();
      const lang = settings.language;
      const target = speciesByIdMap.get(sp.id) || sp;

      const vSnap = aiVoicePlayer.getSnapshot();
      if (vSnap.autoPlayEnabled) {
        const briefing = buildDetailedSpeciesVoiceScript(target, lang);
        const isQuick = vSnap.briefingMode === 'quick';
        const spokenText = isQuick ? briefing.quickScript : briefing.fullScript;
        if (spokenText) {
          void aiVoicePlayer.speak({
            speciesId: target.id,
            text: spokenText,
            lang,
            voiceName: vSnap.voicePersona,
            isAutoStart: false,
            isQuickMode: isQuick
          });
        }
      }

      // Paint SpeciesDetail immediately (audio is already active so SpeciesDetail's useEffect won't restart it)
      setLastViewedSpeciesId(target.id);
      setInspectedSpecies(target);
      scrollAppViewportTo(0, 'instant');
    },
    [settings.language, speciesByIdMap]
  );

  // Run Layer 2 DOM translation strictly AFTER React paints language changes (non-blocking)
  useEffect(() => {
    document.documentElement.lang = settings.language;
    const timer = window.setTimeout(() => {
      triggerGoogleTranslate(settings.language);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [settings.language]);

  // Rescan newly mounted views/modals cleanly off the tap frame
  useEffect(() => {
    const timer = window.setTimeout(() => {
      rescanGoogleTranslate(settings.language);
    }, 16);
    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    speciesViewMode,
    inspectedSpecies?.id,
    comparingPair?.first.id,
    comparingPair?.second?.id,
    showMonitorModal,
    showOfflineDownloadModal
  ]);

  return (
    <div className="app-shell relative isolate bg-transparent text-[var(--text-primary)] font-sans selection:bg-emerald-700 selection:text-white">
      {/* Startup Splash Screen (App Icon centered + Go.Men at bottom ONLY) */}
      {showSplash && <AppSplashScreen onFinished={() => setShowSplash(false)} />}

      {/* Offline Connectivity Banner for Deep Forest Field Use */}
      <OfflineIndicator currentLang={settings.language} />

      {/* Actionable Audio Error & Trilingual TTS Quality Gate Notice */}
      <AudioStatusToast
        currentLang={settings.language}
        onOpenVoicePackSettings={() => {
          setInspectedSpecies(null);
          setActiveTab('settings');
          scrollAppViewportTo(0, 'instant');
        }}
        onOpenTtsGuide={() => setShowTtsGuideModal(true)}
      />

      {/* Pench Teak Plus Tree Woodland Backdrop */}
      <ForestAmbienceBackdrop />

      {/* 1. Fixed Edge-to-Edge Top Header (extends cleanly behind Android status bar --safe-top) */}
      <Navbar
        currentLang={settings.language}
        onLanguageChange={handleLanguageChange}
        onOpenAbout={() => {
          aiVoicePlayer.stop();
          setShowAboutModal(true);
        }}
        onGoHome={() => {
          aiVoicePlayer.stop();
          setInspectedSpecies(null);
          setActiveTab('species');
          setSpeciesViewMode('home');
          scrollAppViewportTo(0, 'instant');
        }}
      />

      {/* 2. ONLY Scrollable Central Content Viewport (reserves bottom nav + live ad + system bar) */}
      <main
        id={APP_SCROLL_VIEWPORT_ID}
        className="app-scroll-content app-scroll-viewport"
      >
        <div className="w-full max-w-7xl mx-auto px-3 pt-2.5 pb-3 sm:px-5 sm:pt-4 min-w-0">
        {inspectedSpecies ? (() => {
          const liveSpecies = speciesByIdMap.get(inspectedSpecies.id) || inspectedSpecies;
          return (
            <SpeciesDetail
              species={liveSpecies}
              allSpecies={allSpecies}
              cachedPhotos={mergedSpeciesPhotos}
              currentLang={settings.language}
              communityPhotos={[]}
              onBack={() => {
                aiVoicePlayer.stop();
                setInspectedSpecies(null);
              }}
              onCompareWith={(sp, lookAlike) => {
                aiVoicePlayer.stop();
                setComparingPair({ first: sp, second: lookAlike });
              }}
              onSelectSpecies={(nextSp) => openSpeciesDetail(nextSp, false)}
              onPhotosUpdated={reloadPhotos}
            />
          );
        })() : (
          <>
            {/* 1. Home Hub & Category Species List */}
            {activeTab === 'species' && (
              speciesViewMode === 'home' ? (
                <HomeHubView
                  species={allSpecies}
                  cachedPhotos={mergedSpeciesPhotos}
                  currentLang={settings.language}
                  lastViewedSpeciesId={lastViewedSpeciesId}
                  onOpenCategory={(category, options) => {
                    aiVoicePlayer.stop();
                    scrollAppViewportTo(0, 'instant');
                    startTransition(() => {
                      setPlantTypeFilter(category);
                      setForageFilter('all');
                      setTreeSubFilter('all');
                      setWeedSubFilter('all');
                      setMedicinalSubFilter(options?.medicinalSub ?? 'all');
                      setTasteFilter('all');
                      setShowTastePills(false);
                      setOnlyFavorites(Boolean(options?.onlyFavs));
                      setSelectedMonthId(options?.monthId ?? null);
                      setOpenCalendarOnCategory(Boolean(options?.openCalendar));
                      setSpeciesSearchTerm('');
                      setSpeciesViewMode('category');
                    });
                  }}
                  onSelectSpecies={(sp) => openSpeciesDetail(sp, true)}
                  onOpenIdentify={(subTab = 'toughKey') => {
                    aiVoicePlayer.stop();
                    scrollAppViewportTo(0, 'instant');
                    startTransition(() => {
                      setIdentifyInitialSubTab(subTab);
                      setInspectedSpecies(null);
                      setActiveTab('identify');
                    });
                  }}
                  onOpenTranslator={() => {
                    aiVoicePlayer.stop();
                    setShowTranslatorModal(true);
                  }}
                  onOpenSettings={() => {
                    aiVoicePlayer.stop();
                    scrollAppViewportTo(0, 'instant');
                    startTransition(() => {
                      setInspectedSpecies(null);
                      setActiveTab('settings');
                    });
                  }}
                  onOpenAbout={() => {
                    aiVoicePlayer.stop();
                    setShowAboutModal(true);
                  }}
                  onOpenOfflineDownload={() => {
                    aiVoicePlayer.stop();
                    setIsFirstTimeOfflinePrompt(false);
                    setShowOfflineDownloadModal(true);
                  }}
                  onNewSpeciesAdded={(newSp) => {
                    // Append cleanly (never prepend to top) so SpeciesList arrangement rules place it in its proper category order
                    setAllSpecies((prev) => [...prev.filter((s) => s.id !== newSp.id), newSp]);
                    reloadPhotos();
                  }}
                  onOpenInCategoryList={(sp) => {
                    const targetCat: PlantTypeFilterType =
                      sp.plantType === 'tree' ||
                      sp.plantType === 'medicinal' ||
                      sp.plantType === 'weed' ||
                      sp.plantType === 'climber_parasite' ||
                      sp.plantType === 'fungi_algae_lichen' ||
                      sp.plantType === 'legume'
                        ? sp.plantType
                        : 'grass';
                    setPlantTypeFilter(targetCat);
                    setForageFilter('all');
                    setTreeSubFilter('all');
                    setWeedSubFilter('all');
                    setMedicinalSubFilter('all');
                    setTasteFilter('all');
                    setOnlyFavorites(false);
                    setSelectedMonthId(null);
                    setSpeciesSearchTerm('');
                    setLastViewedSpeciesId(sp.id);
                    setInspectedSpecies(null);
                    setActiveTab('species');
                    setSpeciesViewMode('category');
                    scrollAppViewportTo(0, 'instant');
                  }}
                />
              ) : (
                <SpeciesList
                  species={allSpecies}
                  cachedPhotos={mergedSpeciesPhotos}
                  currentLang={settings.language}
                  lastViewedSpeciesId={lastViewedSpeciesId}
                  initialScrollTop={savedScrollPos.current}
                  initialShowMonthBar={openCalendarOnCategory}
                  onBackToHome={() => {
                    scrollAppViewportTo(0, 'instant');
                    startTransition(() => {
                      setOpenCalendarOnCategory(false);
                      setSpeciesViewMode('home');
                    });
                  }}
                  searchTerm={speciesSearchTerm}
                  onSearchTermChange={setSpeciesSearchTerm}
                  forageFilter={forageFilter}
                  onForageFilterChange={setForageFilter}
                  plantTypeFilter={plantTypeFilter}
                  onPlantTypeFilterChange={setPlantTypeFilter}
                  treeSubFilter={treeSubFilter}
                  onTreeSubFilterChange={setTreeSubFilter}
                  weedSubFilter={weedSubFilter}
                  onWeedSubFilterChange={setWeedSubFilter}
                  medicinalSubFilter={medicinalSubFilter}
                  onMedicinalSubFilterChange={setMedicinalSubFilter}
                  tasteFilter={tasteFilter}
                  onTasteFilterChange={setTasteFilter}
                  showTastePills={showTastePills}
                  onShowTastePillsChange={setShowTastePills}
                  onlyFavorites={onlyFavorites}
                  onOnlyFavoritesChange={setOnlyFavorites}
                  selectedMonthId={selectedMonthId}
                  onSelectedMonthIdChange={setSelectedMonthId}
                  onSelectSpecies={(sp) => openSpeciesDetail(sp, true)}
                  onCompareSpecies={(sp) => setComparingPair({ first: sp })}
                />
              )
            )}

            {/* 2. Identify Tab (Tough ID Key + Regional Species + Grass Anatomy Parts + Glossary) */}
            {activeTab === 'identify' && (
              <IdentifyView
                key={identifyInitialSubTab}
                initialSubTab={identifyInitialSubTab}
                species={allSpecies}
                cachedPhotos={mergedSpeciesPhotos}
                currentLang={settings.language}
                onSelectSpecies={(sp) => openSpeciesDetail(sp, true)}
              />
            )}

            {/* 3. Settings & Offline Data Management Tab */}
            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                allSpecies={allSpecies}
                cachedPhotos={mergedSpeciesPhotos}
                currentLang={settings.language}
                monitorState={monitorState}
                globalCorrections={globalCorrections}
                onOfflineDownloadProgress={(pct) => {
                  setOfflineProgress(pct);
                  setIsDownloadingOffline(pct > 0 && pct < 100);
                }}
                onOfflineDownloadComplete={() => {
                  reloadPhotos();
                  setIsDownloadingOffline(false);
                  setOfflineProgress(100);
                  setDataUpdatedAt(offlineCacheService.getLastUpdatedAtSync() || Date.now());
                }}
                onUpdateSettings={(newSettings: AppSettings) => {
                  if (newSettings.language !== settings.language) {
                    handleLanguageChange(newSettings.language);
                  } else {
                    setSettings(newSettings);
                  }
                }}
                onSpeciesUpdated={(updatedList) => setAllSpecies(updatedList)}
                onPhotosUpdated={reloadPhotos}
                onOpenTranslator={() => {
                  aiVoicePlayer.stop();
                  setShowTranslatorModal(true);
                }}
                onOpenAbout={() => {
                  aiVoicePlayer.stop();
                  setShowAboutModal(true);
                }}
                onOpenAppInfoPrivacy={() => {
                  aiVoicePlayer.stop();
                  setShowAppInfoPrivacyModal(true);
                }}
                onOpenGlossary={() => {
                  aiVoicePlayer.stop();
                  setIdentifyInitialSubTab('glossary');
                  setInspectedSpecies(null);
                  setActiveTab('identify');
                  scrollAppViewportTo(0, 'instant');
                }}
                onOpenMonitor={() => {
                  aiVoicePlayer.stop();
                  setShowMonitorModal(true);
                }}
                dataUpdatedAt={dataUpdatedAt}
                isSyncingIncremental={isSyncingIncremental}
                onCheckIncrementalUpdates={handleManualIncrementalSync}
                forestSoundEnabled={forestSoundEnabled}
                forestVolume={forestVolume}
                onToggleForestSound={handleToggleForestSound}
                onChangeForestVolume={handleChangeForestVolume}
              />
            )}
          </>
        )}
        </div>
      </main>

      {/* Species Comparison Modal */}
      {comparingPair && (
        <SpeciesCompareModal
          firstSpecies={comparingPair.first}
          initialSecondSpecies={comparingPair.second}
          allSpecies={allSpecies}
          cachedPhotos={mergedSpeciesPhotos}
          currentLang={settings.language}
          onClose={() => setComparingPair(null)}
        />
      )}

      {/* About Dialog Modal (includes hidden password-gated Admin Studio) */}
      {showAboutModal && (
        <AboutDialogModal
          allSpecies={allSpecies}
          currentLang={settings.language}
          onClose={() => setShowAboutModal(false)}
          onOpenMonitor={() => setShowMonitorModal(true)}
          onPhotosUpdated={reloadPhotos}
        />
      )}

      {/* Autonomous AI Health Monitor Modal */}
      {showMonitorModal && (
        <HealthMonitorModal
          monitorState={monitorState}
          currentLang={settings.language}
          totalSpeciesCount={allSpecies.length}
          onClose={() => setShowMonitorModal(false)}
          onOpenOfflineDownload={() => {
            setShowMonitorModal(false);
            setInspectedSpecies(null);
            setActiveTab('settings');
            scrollAppViewportTo(0, 'instant');
          }}
        />
      )}

      {/* One-Click Complete Offline Forest Package Modal */}
      {showOfflineDownloadModal && (
        <OfflineDownloadModal
          currentLang={settings.language}
          totalSpeciesCount={allSpecies.length}
          isFirstTimePrompt={isFirstTimeOfflinePrompt}
          onClose={() => {
            setShowOfflineDownloadModal(false);
            setIsFirstTimeOfflinePrompt(false);
          }}
          onDismissPrompt={() => {
            try {
              localStorage.setItem(OFFLINE_DISMISSED_FLAG_KEY, 'true');
            } catch {}
            setShowOfflineDownloadModal(false);
            setIsFirstTimeOfflinePrompt(false);
          }}
          onProgressUpdate={(pct) => {
            setOfflineProgress(pct);
            setIsDownloadingOffline(pct > 0 && pct < 100);
          }}
          onComplete={() => {
            reloadPhotos();
            setIsDownloadingOffline(false);
            setIsFirstTimeOfflinePrompt(false);
            setOfflineProgress(100);
            setDataUpdatedAt(offlineCacheService.getLastUpdatedAtSync() || Date.now());
          }}
        />
      )}

      {/* Bidirectional Google Translate Modal (English <-> Marathi APK Ready) */}
      {showTranslatorModal && (
        <TranslatorModal
          currentLang={settings.language}
          onLanguageChange={handleLanguageChange}
          onClose={() => {
            aiVoicePlayer.stop();
            setShowTranslatorModal(false);
          }}
        />
      )}

      {/* Mobile TTS Setup Guide Modal (triggered from downgraded-TTS notice) */}
      {showTtsGuideModal && (
        <TtsSetupGuideModal
          currentLang={settings.language}
          onClose={() => setShowTtsGuideModal(false)}
        />
      )}

      {/* App Info, Offline Folder & Google Play Data Safety Modal */}
      {showAppInfoPrivacyModal && (
        <AppInfoPrivacyModal
          currentLang={settings.language}
          speciesCount={allSpecies.length}
          onClose={() => setShowAppInfoPrivacyModal(false)}
        />
      )}

      {/* Smart Runtime Pre-Permission Rationale & Settings Fallback Modal */}
      <PermissionRationaleModal currentLang={settings.language} />

      {/* Android Hardware Back Double-Press Exit Toast */}
      {showExitBackToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[calc(var(--app-nav-height)+var(--safe-bottom)+var(--admob-banner-height)+14px)] z-[60] px-4 py-2.5 rounded-2xl bg-[#0A2619]/95 border border-emerald-400/40 text-xs font-semibold text-white shadow-2xl whitespace-nowrap pointer-events-none animate-in fade-in duration-150"
        >
          {settings.language === 'mr'
            ? 'बाहेर पडण्यासाठी पुन्हा बॅक दाबा'
            : settings.language === 'hi'
            ? 'बाहर निकलने के लिए फिर से बैक दबाएँ'
            : 'Press back again to exit'}
        </div>
      )}

      {/* Fixed Bottom Stack above Android Gesture / 3-Button Navigation Bar (--sab) */}
      <div className="bottom-stack print:hidden">
        {!inspectedSpecies && (
          <nav
            aria-label="Main navigation"
            className="app-bottom-nav bg-[#061810] border-t border-white/12 py-1 shadow-[0_-4px_14px_rgba(0,0,0,0.34)]"
          >
            <div className="w-full max-w-3xl mx-auto grid grid-cols-3 gap-1">
              {/* Tab 1: Home Hub */}
              <button
                type="button"
                onClick={() => {
                  aiVoicePlayer.stop();
                  scrollAppViewportTo(0, 'instant');
                  startTransition(() => {
                    setActiveTab('species');
                    setSpeciesViewMode('home');
                    setInspectedSpecies(null);
                  });
                }}
                className={`relative min-h-[46px] py-1 px-1 rounded-2xl flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer min-w-0 ${
                  activeTab === 'species'
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]/60'
                }`}
              >
                {activeTab === 'species' && (
                  <span className="absolute top-0.5 w-6 h-[2.5px] rounded-full bg-[var(--brand-primary)]" />
                )}
                <Home className="w-[19px] h-[19px] shrink-0" />
                <span className="text-[11px] mt-0.5 whitespace-nowrap truncate max-w-full">
                  {settings.language === 'mr' ? 'मुख्यपान' : settings.language === 'hi' ? 'मुख्य' : 'Home'}
                </span>
              </button>

              {/* Tab 2: Identify */}
              <button
                type="button"
                onClick={() => {
                  aiVoicePlayer.stop();
                  scrollAppViewportTo(0, 'instant');
                  startTransition(() => {
                    setActiveTab('identify');
                    setInspectedSpecies(null);
                  });
                }}
                className={`relative min-h-[46px] py-1 px-1 rounded-2xl flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer min-w-0 ${
                  activeTab === 'identify'
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]/60'
                }`}
              >
                {activeTab === 'identify' && (
                  <span className="absolute top-0.5 w-6 h-[2.5px] rounded-full bg-[var(--brand-primary)]" />
                )}
                <Compass className="w-[19px] h-[19px] shrink-0" />
                <span className="text-[11px] mt-0.5 whitespace-nowrap truncate max-w-full">
                  {settings.language === 'mr' ? 'ओळखा' : settings.language === 'hi' ? 'पहचानें' : 'Identify'}
                </span>
              </button>

              {/* Tab 3: Settings */}
              <button
                type="button"
                onClick={() => {
                  aiVoicePlayer.stop();
                  scrollAppViewportTo(0, 'instant');
                  startTransition(() => {
                    setActiveTab('settings');
                    setInspectedSpecies(null);
                  });
                }}
                className={`relative min-h-[46px] py-1 px-1 rounded-2xl flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer min-w-0 ${
                  activeTab === 'settings'
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]/60'
                }`}
              >
                {activeTab === 'settings' && (
                  <span className="absolute top-0.5 w-6 h-[2.5px] rounded-full bg-[var(--brand-primary)]" />
                )}
                <Settings className="w-[19px] h-[19px] shrink-0" />
                <span className="text-[11px] mt-0.5 whitespace-nowrap truncate max-w-full">
                  {settings.language === 'mr' ? 'सेटिंग' : settings.language === 'hi' ? 'सेटिंग' : 'Settings'}
                </span>
              </button>
            </div>
          </nav>
        )}

        {/* Portal target for SpeciesDetail 4-action bottom bar (always mounted so first render mounts immediately) */}
        <div id="app-species-action-bar-slot" className="shrink-0 w-full max-w-full" />

        {/* Dynamic Banner Ad Slot (0px when idle/hidden; smoothly expands to live AdMob banner height) */}
        <div
          id="app-bottom-ad-slot"
          aria-label="Banner advertisement slot"
          className="ad-slot flex items-center justify-center"
        />
      </div>

      {/* Solid safe-area skirt beneath --sab so content never leaks behind Android system nav keys */}
      <div aria-hidden="true" className="bottom-safe-area-guard print:hidden" />
    </div>
  );
}
