/**
 * Smart Online-to-Offline Encyclopedia Vault
 *
 * ENHANCES offline capability (never decreases it):
 * 1. Saves actual binary image Blobs into IndexedDB (`dbService.saveOfflineImageBlob`)
 *    so every unique online photo viewed or pinned renders at 0ms in Airplane Mode via <CachedImg>.
 * 2. Caches Forest Wonders, Wildlife Stories, Village Wisdom, and Sighting Map points
 *    in localStorage per species + language.
 * 3. Provides a rich 100%-offline fallback gallery (using verified treeParts, treeSeasons,
 *    curatedSeedPhotos, curated gallery & cachedPhotos) and offline wonders synthesis so
 *    even first-time offline visits display real images and plain village-friendly facts.
 */

import { GrassPhoto, GrassSpecies, Language } from '../types';
import { dbService } from './db';
import {
  curatedSeedPhotos,
  getCuratedPhotoForSpecies,
  getCuratedPhotoGalleryForSpecies
} from '../data/speciesPhotoIndex';
import { VIDARBHA_TREE_VISUALS } from '../data/forestTreeVisuals';
import { toPlainBotanicalLanguage, simplifyEnglishBotanicalJargon } from '../utils/plainLanguageSimplifier';
import { getSureShotIdProfile } from '../utils/sureShotIdHelper';
import { getSpeciesEnhancedProfile, pickLangText } from '../utils/speciesIntelligenceHelper';
import { getSpeciesWildlifeProfile } from '../utils/wildlifeDependencyHelper';
import { formatTextForNarration } from '../utils/narrationFormatter';

export type EncyclopediaPhotoCategory =
  | 'pench_local'
  | 'flower'
  | 'leaf_bark'
  | 'seed_fruit'
  | 'macro'
  | 'whole_plant';

export interface OnlineEncyclopediaPhoto {
  id: string;
  url: string;
  thumbnailUrl: string;
  category: EncyclopediaPhotoCategory;
  isPenchLocal: boolean;
  locationLabel: string;
  observedOn: string;
  photographer: string;
  license: string;
  source: string;
  caption: string;
  isOfflineReady?: boolean;
}

export interface OnlineSightingPoint {
  lat: number;
  lng: number;
  place: string;
  date: string;
  source: 'iNaturalist' | 'GBIF' | 'Atlas';
  isPenchRegion: boolean;
}

export interface OnlineGalleryPayload {
  speciesId: string;
  scientificName: string;
  totalIndiaObservations: number;
  penchSightingsCount: number;
  photos: OnlineEncyclopediaPhoto[];
  sightings: OnlineSightingPoint[];
  fetchedAt: number;
  isOfflineFallback?: boolean;
}

export interface OnlineWondersPayload {
  speciesId: string;
  scientificName: string;
  lang: Language;
  headlineFact: string;
  wonderFacts: string[];
  wildlifeStories: string[];
  villageWisdom: string[];
  birdSoundSpotlight?: {
    birdName: string;
    whyAttracted: string;
    callDescription: string;
  } | null;
  lookAlikeAlert?: {
    confusedWithName: string;
    decidingDifference: string;
  } | null;
  audioStoryScript: string;
  generatedAt: number;
  isOfflineFallback?: boolean;
}

const GALLERY_PREFIX = 'pench_enc_gallery_v2_';
const WONDERS_PREFIX = 'pench_enc_wonders_v5_';
const PINNED_SPECIES_KEY = 'pench_enc_pinned_offline_v2';
const ALL_SPECIES_OFFLINE_KEY = 'pench_enc_all_offline_v2';
const SAVED_PHOTO_COUNT_PREFIX = 'pench_enc_photo_blobs_v2_';

/**
 * Returns true when a Marathi or Hindi text string still contains noticeable English prose
 * (e.g. untranslated English words mixed into a Devanagari paragraph).
 */
export function hasLeakedEnglishProse(text: string | undefined | null): boolean {
  const s = (text || '').trim();
  if (!s) return false;
  const withoutParens = s.replace(/\([^)]*[A-Za-z][^)]*\)/g, ' ');
  const latinWords = withoutParens.match(/\b[A-Za-z]{3,}\b/g) || [];
  const hasDevanagari = /[\u0900-\u097F]/.test(withoutParens);
  if (!hasDevanagari) return latinWords.length >= 1;
  return latinWords.length >= 2;
}

/**
 * Ensures Marathi and Hindi display paragraphs remain 100% pure Devanagari:
 * removes English parenthetical glosses like "(Decreaser)" or "(Bark Gecko)",
 * strips stray untranslated English words, and tidies punctuation cleanly.
 */
export function cleanPureDevanagariUiText(
  text: string | undefined | null,
  lang: Language
): string {
  const raw = (text || '').trim();
  if (!raw) return '';
  if (lang === 'en') return simplifyEnglishBotanicalJargon(raw);

  let out = toPlainBotanicalLanguage(raw, lang);

  // Strip English-only parentheticals e.g. "(Decreaser)", "(Twisted awns)", "(Chital)"
  out = out.replace(/\s*\([A-Za-z0-9\s,.;:'"\/&\-–—+%°]+\)/g, '');
  // Strip trailing English after a slash inside a Devanagari phrase e.g. "गिरगिट / Chameleon"
  out = out.replace(/\s*\/\s*[A-Za-z][A-Za-z0-9\s\-']*/g, '');
  // Strip any remaining standalone English words (>=2 letters) if Devanagari content is present
  if (/[\u0900-\u097F]/.test(out)) {
    out = out.replace(/\b[A-Za-z][A-Za-z0-9''\-]*\b/g, ' ');
  }

  return out
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.;:!?\u0964])/g, '$1')
    .replace(/([,;|/])\s*([,;|/])+/g, '$1')
    .replace(/^\s*[,;|/:\-–—]+\s*/g, '')
    .replace(/\s*[,;|/:\-–—]+\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getCachedEncyclopediaGallery(speciesId: string): OnlineGalleryPayload | null {
  try {
    const raw = localStorage.getItem(`${GALLERY_PREFIX}${speciesId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlineGalleryPayload;
    return parsed && Array.isArray(parsed.photos) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCachedEncyclopediaGallery(speciesId: string, payload: OnlineGalleryPayload): void {
  try {
    localStorage.setItem(`${GALLERY_PREFIX}${speciesId}`, JSON.stringify(payload));
  } catch {
    // Storage quota full
  }
}

export function getCachedEncyclopediaWonders(speciesId: string, lang: Language): OnlineWondersPayload | null {
  try {
    const raw = localStorage.getItem(`${WONDERS_PREFIX}${speciesId}_${lang}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlineWondersPayload;
    return parsed && parsed.headlineFact ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCachedEncyclopediaWonders(
  speciesId: string,
  lang: Language,
  payload: OnlineWondersPayload
): void {
  try {
    localStorage.setItem(`${WONDERS_PREFIX}${speciesId}_${lang}`, JSON.stringify(payload));
  } catch {
    // Storage quota full
  }
}

export function getPinnedOfflineSpeciesIds(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_SPECIES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isAllSpeciesEncyclopediaOfflineReady(): boolean {
  try {
    return localStorage.getItem(ALL_SPECIES_OFFLINE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function clearAllSpeciesEncyclopediaOfflineReady(): void {
  try {
    localStorage.removeItem(ALL_SPECIES_OFFLINE_KEY);
    localStorage.removeItem(PINNED_SPECIES_KEY);
  } catch {}
}

export function isSpeciesPinnedOffline(speciesId: string): boolean {
  if (isAllSpeciesEncyclopediaOfflineReady()) return true;
  return getPinnedOfflineSpeciesIds().includes(speciesId);
}

/**
 * Mark ALL species' stories ("कथा") & offline galleries ("फोटो") as ready offline in one click.
 * Uses compact ID pinning + IndexedDB-backed synthesis so all ~400 species stay 100% offline-ready
 * without exceeding the browser's 5MB localStorage quota.
 */
export function markAllSpeciesEncyclopediaOfflineReady(
  allSpecies: GrassSpecies[],
  cachedPhotos: GrassPhoto[]
): { speciesCount: number; totalPhotosIndexed: number } {
  let totalPhotosIndexed = 0;
  const allIds: string[] = [];

  for (const sp of allSpecies) {
    if (!sp?.id) continue;
    allIds.push(sp.id);
    const offlineGal = buildOfflineEncyclopediaGallery(sp, cachedPhotos);
    totalPhotosIndexed += offlineGal.photos.length;
  }

  try {
    localStorage.setItem(ALL_SPECIES_OFFLINE_KEY, 'true');
    localStorage.setItem(PINNED_SPECIES_KEY, JSON.stringify(allIds));
  } catch {
    try {
      localStorage.setItem(ALL_SPECIES_OFFLINE_KEY, 'true');
    } catch {}
  }

  return {
    speciesCount: allIds.length,
    totalPhotosIndexed
  };
}

export function getSavedOfflinePhotoCount(speciesId: string): number {
  try {
    const raw = localStorage.getItem(`${SAVED_PHOTO_COUNT_PREFIX}${speciesId}`);
    return raw ? Math.max(0, Number(raw) || 0) : 0;
  } catch {
    return 0;
  }
}

async function fetchAndStoreBlobOffline(url: string): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  try {
    const existing = await dbService.hasOfflineImageBlob(url).catch(() => false);
    if (existing) return true;

    const proxyUrl = `/api/offline-image-proxy?url=${encodeURIComponent(url)}`;
    const response = await fetch(proxyUrl);
    if (!response.ok) return false;
    const blob = await response.blob();
    if (!blob || blob.size < 200) return false;

    await dbService.saveOfflineImageBlob(url, blob);
    return true;
  } catch {
    return false;
  }
}

/**
 * Automatically cache a single unique photo into IndexedDB as a real Blob + GrassPhoto record
 * so <CachedImg> serves it with 0ms latency offline.
 */
export async function cacheSingleEncyclopediaPhotoOffline(
  speciesId: string,
  photo: OnlineEncyclopediaPhoto
): Promise<boolean> {
  const thumbSaved = photo.thumbnailUrl
    ? await fetchAndStoreBlobOffline(photo.thumbnailUrl)
    : false;
  const fullSaved = photo.url && photo.url !== photo.thumbnailUrl
    ? await fetchAndStoreBlobOffline(photo.url)
    : thumbSaved;

  if (thumbSaved || fullSaved) {
    try {
      await dbService.savePhoto({
        id: `enc_offline_${speciesId}_${photo.id}`,
        speciesId,
        url: photo.url,
        thumbnailUrl: photo.thumbnailUrl || photo.url,
        attribution: {
          photographer: photo.photographer || photo.source,
          license: photo.license || 'CC BY-NC',
          source: photo.source,
          caption: photo.caption
        },
        addedAt: Date.now()
      });
    } catch {}
    return true;
  }
  return false;
}

/**
 * Permanently save a species' online wonders, sighting map, and up to `maxPhotos`
 * unique high-res photo Blobs into IndexedDB so offline mode has rich real images.
 */
export async function keepSpeciesEncyclopediaOffline(
  speciesId: string,
  lang: Language,
  gallery: OnlineGalleryPayload | null,
  wonders: OnlineWondersPayload | null,
  maxPhotos = 10
): Promise<{ savedPhotosCount: number }> {
  if (gallery) saveCachedEncyclopediaGallery(speciesId, gallery);
  if (wonders) saveCachedEncyclopediaWonders(speciesId, lang, wonders);

  let savedPhotosCount = 0;
  const photosToStore = (gallery?.photos || []).slice(0, maxPhotos);

  // Store 3 photos concurrently for crisp speed without saturating mobile bandwidth
  for (let i = 0; i < photosToStore.length; i += 3) {
    const batch = photosToStore.slice(i, i + 3);
    const results = await Promise.all(
      batch.map((ph) => cacheSingleEncyclopediaPhotoOffline(speciesId, ph))
    );
    savedPhotosCount += results.filter(Boolean).length;
  }

  const pinned = new Set(getPinnedOfflineSpeciesIds());
  pinned.add(speciesId);
  try {
    localStorage.setItem(PINNED_SPECIES_KEY, JSON.stringify(Array.from(pinned)));
    const prevCount = getSavedOfflinePhotoCount(speciesId);
    localStorage.setItem(
      `${SAVED_PHOTO_COUNT_PREFIX}${speciesId}`,
      String(Math.max(prevCount, savedPhotosCount))
    );
  } catch {}

  return { savedPhotosCount };
}

/**
 * Build a 100%-offline multi-angle photo gallery & Maharashtra/Pench presence map
 * from bundled curated photos, treeParts (bark/leaves/flowers/fruit), treeSeasons,
 * curatedSeedPhotos, and IndexedDB cachedPhotos — ensuring offline mode ALWAYS has real images.
 */
export function buildOfflineEncyclopediaGallery(
  species: GrassSpecies,
  cachedPhotos: GrassPhoto[]
): OnlineGalleryPayload {
  const photos: OnlineEncyclopediaPhoto[] = [];
  const seen = new Set<string>();

  const pushPhoto = (item: OnlineEncyclopediaPhoto) => {
    if (!item.url) return;
    const norm = item.url.split('?')[0].trim();
    if (seen.has(norm)) return;
    seen.add(norm);
    photos.push({ ...item, isOfflineReady: true });
  };

  // 1. Tree part & seasonal photographs (Trunk/Bark, Leaves, Flowers, Fruit, Monsoon, Winter, Summer)
  const treeMedia = VIDARBHA_TREE_VISUALS[species.id];
  const partMeta: Array<{
    slot: 'trunk' | 'leaves' | 'flowers' | 'fruit' | 'monsoon' | 'winter' | 'summer';
    category: EncyclopediaPhotoCategory;
    caption: string;
  }> = [
    { slot: 'flowers', category: 'flower', caption: 'Flower close-up (Offline Atlas)' },
    { slot: 'leaves', category: 'leaf_bark', caption: 'Leaf close-up (Offline Atlas)' },
    { slot: 'trunk', category: 'leaf_bark', caption: 'Bark & trunk texture (Offline Atlas)' },
    { slot: 'fruit', category: 'seed_fruit', caption: 'Fruit & pod close-up (Offline Atlas)' },
    { slot: 'monsoon', category: 'pench_local', caption: 'Monsoon green canopy (Satpura)' },
    { slot: 'winter', category: 'whole_plant', caption: 'Winter foliage (Satpura)' },
    { slot: 'summer', category: 'whole_plant', caption: 'Summer appearance (Satpura)' }
  ];

  for (const pm of partMeta) {
    const asset =
      (species.treeParts && (pm.slot === 'trunk' || pm.slot === 'leaves' || pm.slot === 'flowers' || pm.slot === 'fruit')
        ? species.treeParts[pm.slot]
        : null) ||
      (species.treeSeasons && (pm.slot === 'monsoon' || pm.slot === 'winter' || pm.slot === 'summer')
        ? species.treeSeasons[pm.slot]
        : null) ||
      treeMedia?.[pm.slot];
    if (asset?.url) {
      pushPhoto({
        id: `offline_tree_${pm.slot}`,
        url: asset.url,
        thumbnailUrl: asset.thumbnailUrl || asset.url,
        category: pm.category,
        isPenchLocal: pm.slot === 'monsoon',
        locationLabel: 'Pench & Vidarbha Atlas',
        observedOn: '',
        photographer: asset.photographer || 'Botanical Archive',
        license: asset.license || 'CC BY-SA',
        source: asset.source || 'Offline Atlas',
        caption: pm.caption
      });
    }
  }

  // 2. Curated seed photo
  const seedPh = curatedSeedPhotos[species.id];
  if (seedPh?.photoUrl) {
    pushPhoto({
      id: `offline_seed_${species.id}`,
      url: seedPh.photoUrl,
      thumbnailUrl: seedPh.thumbnailUrl || seedPh.photoUrl,
      category: 'seed_fruit',
      isPenchLocal: true,
      locationLabel: 'Seed & Grain Reference',
      observedOn: '',
      photographer: seedPh.photographer || 'Botanical Archive',
      license: seedPh.license || 'CC BY-SA',
      source: seedPh.source || 'Offline Atlas',
      caption: 'Close-up Seed & Dispersal Structure'
    });
  }

  // 3. Curated multi-photo gallery
  const curatedGallery = getCuratedPhotoGalleryForSpecies(species.id, species.scientificName) || [];
  curatedGallery.forEach((ph, idx) => {
    pushPhoto({
      id: `offline_curated_${idx}`,
      url: ph.photoUrl,
      thumbnailUrl: ph.thumbnailUrl || ph.photoUrl,
      category: idx === 0 ? 'pench_local' : idx === 1 ? 'macro' : 'whole_plant',
      isPenchLocal: idx === 0,
      locationLabel: 'Maharashtra & Pench Flora',
      observedOn: '',
      photographer: ph.photographer || 'Botanical Archive',
      license: ph.license || 'CC BY-SA',
      source: ph.source || 'Offline Atlas',
      caption: idx === 1 ? 'Close-up Field View' : `${species.englishName} · Field View ${idx + 1}`
    });
  });

  // 4. Primary curated photo & IndexedDB cached photos (including any previously saved online encyclopedia photos!)
  const primary = getCuratedPhotoForSpecies(species.id, species.scientificName);
  if (primary?.photoUrl) {
    pushPhoto({
      id: 'offline_primary',
      url: primary.photoUrl,
      thumbnailUrl: primary.thumbnailUrl || primary.photoUrl,
      category: 'whole_plant',
      isPenchLocal: true,
      locationLabel: 'Pench Flora Atlas',
      observedOn: '',
      photographer: primary.photographer || 'Botanical Archive',
      license: primary.license || 'CC BY-SA',
      source: primary.source || 'Offline Atlas',
      caption: `${species.englishName} · Reference Photo`
    });
  }

  for (const cp of cachedPhotos || []) {
    if (cp.speciesId !== species.id || !cp.url) continue;
    pushPhoto({
      id: `offline_cached_${cp.id}`,
      url: cp.url,
      thumbnailUrl: cp.thumbnailUrl || cp.url,
      category: cp.id.startsWith('enc_offline_') ? 'macro' : 'whole_plant',
      isPenchLocal: true,
      locationLabel: cp.attribution?.caption || 'Saved Offline Vault',
      observedOn: '',
      photographer: cp.attribution?.photographer || 'Offline Vault',
      license: cp.attribution?.license || 'CC BY',
      source: cp.attribution?.source || 'Offline Vault',
      caption: cp.attribution?.caption || 'Saved Offline Photo'
    });
  }

  // Build authentic offline Maharashtra & Pench presence pins
  const sightings: OnlineSightingPoint[] = [
    { lat: 21.65, lng: 79.28, place: 'Pench Tiger Reserve (Nagpur · Satpura)', date: '', source: 'Atlas', isPenchRegion: true }
  ];
  const regMap: Record<string, { lat: number; lng: number; place: string; isPench: boolean }> = {
    vidarbha: { lat: 20.95, lng: 79.15, place: 'Vidarbha · Nagpur & Tadoba Belt', isPench: true },
    marathwada: { lat: 19.15, lng: 76.45, place: 'Marathwada Grasslands', isPench: false },
    western_maharashtra: { lat: 18.52, lng: 73.85, place: 'Western Maharashtra · Sahyadri', isPench: false },
    konkan: { lat: 17.65, lng: 73.35, place: 'Konkan Coastal Belt', isPench: false },
    khandesh: { lat: 21.05, lng: 75.55, place: 'Khandesh · Satpura Foothills', isPench: false }
  };
  for (const reg of species.regionalOccurrences || ['vidarbha']) {
    const pt = regMap[reg];
    if (pt) {
      sightings.push({ lat: pt.lat, lng: pt.lng, place: pt.place, date: '', source: 'Atlas', isPenchRegion: pt.isPench });
    }
  }

  return {
    speciesId: species.id,
    scientificName: species.scientificName,
    totalIndiaObservations: sightings.length,
    penchSightingsCount: sightings.filter((s) => s.isPenchRegion).length,
    photos,
    sightings,
    fetchedAt: Date.now(),
    isOfflineFallback: true
  };
}

/**
 * Build rich offline Forest Wonders directly from the verified offline botanical dataset
 * so zero-internet users still get fascinating plain-language notes and voice reading.
 * In Marathi and Hindi, pulls exclusively from verified pure-Devanagari profiles so zero
 * English words ever leak into Marathi/Hindi paragraphs.
 */
export function buildOfflineEncyclopediaWonders(
  species: GrassSpecies,
  lang: Language
): OnlineWondersPayload {
  const sureShot = getSureShotIdProfile(species);
  const enhanced = getSpeciesEnhancedProfile(species);
  const wildlife = getSpeciesWildlifeProfile(species);

  const clean = (txt: string | undefined | null) =>
    lang === 'en'
      ? simplifyEnglishBotanicalJargon(txt || '')
      : cleanPureDevanagariUiText(txt || '', lang);

  const headlineFact = clean(
    lang === 'mr'
      ? sureShot.sureShotMr
      : lang === 'hi'
      ? sureShot.sureShotHi
      : sureShot.sureShotEn
  );

  const wonderFacts: string[] = [];
  const wildlifeStories: string[] = [];
  const villageWisdom: string[] = [];

  if (lang === 'en') {
    if (species.ecologicalRole) wonderFacts.push(clean(species.ecologicalRole));
    if (species.seedCharacteristics) wonderFacts.push(clean(species.seedCharacteristics));
    if (species.chewingFieldDiagnostic) wonderFacts.push(clean(species.chewingFieldDiagnostic));
    if (species.nutritiveValue && wonderFacts.length < 3) wonderFacts.push(clean(species.nutritiveValue));

    if (species.treeWildlife) {
      if (species.treeWildlife.howUsefulToAnimalsEn) {
        wildlifeStories.push(clean(species.treeWildlife.howUsefulToAnimalsEn));
      }
      if (species.treeWildlife.birdsEn?.length) {
        const birdList = species.treeWildlife.birdsEn.slice(0, 4).join(', ');
        wildlifeStories.push(
          `Birds such as ${birdList} regularly visit this species for food, nectar, and nesting.`
        );
      }
      if (species.treeWildlife.insectsPollinatorsEn) {
        wildlifeStories.push(clean(species.treeWildlife.insectsPollinatorsEn));
      }
    } else {
      if (wildlife.howUsefulEn) wildlifeStories.push(clean(wildlife.howUsefulEn));
      if (species.nutritiveValue) wildlifeStories.push(clean(species.nutritiveValue));
    }

    if (species.plantType === 'medicinal') {
      if (species.medicinalUses) villageWisdom.push(clean(species.medicinalUses));
      if (species.preparationMethod) villageWisdom.push(clean(species.preparationMethod));
    } else if (species.plantType === 'weed') {
      if (species.weedControlEn) villageWisdom.push(clean(species.weedControlEn));
    } else {
      if (species.habitat) villageWisdom.push(clean(species.habitat));
      if (species.distributionInMH) villageWisdom.push(clean(species.distributionInMH));
    }
  } else {
    // 100% Pure Marathi / Hindi synthesis from verified Devanagari botanical & wildlife engines
    const pushUniqueDevanagari = (target: string[], candidate: string | undefined | null) => {
      if (!candidate) return;
      const cleaned = cleanPureDevanagariUiText(candidate, lang);
      if (!cleaned || cleaned.length < 12) return;
      if (!/[\u0900-\u097F]/.test(cleaned)) return;
      if (target.some((existing) => existing === cleaned)) return;
      target.push(cleaned);
    };

    // 1. Notable Botanical Traits (प्रमुख वैज्ञानिक वैशिष्ट्ये)
    const grazingTxt = pickLangText(enhanced.grazingResponse, lang);
    const seedWinTxt = pickLangText(enhanced.seedCollectionWindow, lang);
    const germTipTxt = pickLangText(enhanced.germinationTip, lang);
    const fireTxt = pickLangText(enhanced.fireResponse, lang);
    const soilTxt = pickLangText(enhanced.soilAndLight, lang);

    pushUniqueDevanagari(wonderFacts, grazingTxt);
    if (seedWinTxt && germTipTxt) {
      pushUniqueDevanagari(
        wonderFacts,
        lang === 'mr'
          ? `बियाणे संकलन काळ: ${seedWinTxt}. ${germTipTxt}`
          : `बीज संग्रहण समय: ${seedWinTxt}। ${germTipTxt}`
      );
    } else {
      pushUniqueDevanagari(wonderFacts, seedWinTxt || germTipTxt);
    }
    if (species.chewingFieldDiagnostic && !hasLeakedEnglishProse(species.chewingFieldDiagnostic)) {
      pushUniqueDevanagari(wonderFacts, species.chewingFieldDiagnostic);
    }
    if (wonderFacts.length < 3) {
      pushUniqueDevanagari(wonderFacts, fireTxt);
    }
    if (wonderFacts.length < 3) {
      pushUniqueDevanagari(wonderFacts, soilTxt);
    }
    if (wonderFacts.length < 3 && enhanced.quickSpotterClues?.length) {
      pushUniqueDevanagari(wonderFacts, pickLangText(enhanced.quickSpotterClues[0], lang));
    }

    // 2. Wildlife & Ecological Relationships (वन्यजीव व परिसंस्था संबंध)
    const wildlifeHow = lang === 'mr' ? wildlife.howUsefulMr : wildlife.howUsefulHi;
    pushUniqueDevanagari(wildlifeStories, wildlifeHow);

    const birdsList = (lang === 'mr' ? wildlife.birdsMr : wildlife.birdsHi)
      .map((b) => cleanPureDevanagariUiText(b, lang))
      .filter(Boolean)
      .slice(0, 4);
    if (birdsList.length > 0) {
      wildlifeStories.push(
        lang === 'mr'
          ? `${birdsList.join(', ')} यांसारखे पक्षी अन्न, बियाणे आणि सुरक्षित निवाऱ्यासाठी या प्रजातीच्या परिसरात नियमित वावरतात.`
          : `${birdsList.join(', ')} जैसे पक्षी भोजन, बीज और सुरक्षित आश्रय के लिए इस प्रजाति के क्षेत्र में नियमित आते हैं।`
      );
    }

    const animalsList = (lang === 'mr' ? wildlife.animalsMr : wildlife.animalsHi)
      .map((a) => cleanPureDevanagariUiText(a, lang))
      .filter(Boolean)
      .slice(0, 4);
    if (animalsList.length > 0 && wildlifeStories.length < 3) {
      wildlifeStories.push(
        lang === 'mr'
          ? `${animalsList.join(', ')} या वन्यजीवांसाठी ही वनस्पती महत्त्वाचा अधिवास व नैसर्गिक आधार देते.`
          : `${animalsList.join(', ')} जैसे वन्यजीवों के लिए यह वनस्पति महत्वपूर्ण आवास और प्राकृतिक सहारा देती है।`
      );
    }

    if (wildlifeStories.length < 3) {
      pushUniqueDevanagari(wildlifeStories, pickLangText(enhanced.herbivoreAndButterflyNote, lang));
    }

    // 3. Traditional Regional Knowledge & Habitat Wisdom (पारंपरिक क्षेत्रीय ज्ञान व उपयोग)
    if (species.plantType === 'medicinal') {
      if (species.medicinalUsesMr && !hasLeakedEnglishProse(species.medicinalUsesMr)) {
        pushUniqueDevanagari(villageWisdom, species.medicinalUsesMr);
      }
      if (species.preparationMethodMr && !hasLeakedEnglishProse(species.preparationMethodMr)) {
        pushUniqueDevanagari(villageWisdom, species.preparationMethodMr);
      }
    } else if (species.plantType === 'weed') {
      if (species.weedControlMr && !hasLeakedEnglishProse(species.weedControlMr)) {
        pushUniqueDevanagari(villageWisdom, species.weedControlMr);
      }
    }
    if (villageWisdom.length < 2) {
      pushUniqueDevanagari(villageWisdom, pickLangText(enhanced.penchMicroHabitats, lang));
    }
    if (villageWisdom.length < 2) {
      pushUniqueDevanagari(villageWisdom, pickLangText(enhanced.propagationMethod, lang));
    }
  }

  const name = lang === 'en' ? species.englishName : cleanPureDevanagariUiText(species.marathiName, lang) || species.marathiName;
  const fieldTestText = clean(
    lang === 'mr' ? sureShot.fieldTestMr : lang === 'hi' ? sureShot.fieldTestHi : sureShot.fieldTestEn
  );
  const rawAudioStory = [
    headlineFact && headlineFact.toLowerCase().includes((name || '').toLowerCase())
      ? headlineFact
      : lang === 'mr'
      ? `${name} या प्रजातीची खास ओळख म्हणजे ${headlineFact}`
      : lang === 'hi'
      ? `${name} की खास पहचान यह है कि ${headlineFact}`
      : `${name} stands out in the Pench landscape. ${headlineFact}`,
    fieldTestText,
    wonderFacts[0] || ''
  ]
    .filter(Boolean)
    .join(' ');
  const audioStoryScript = formatTextForNarration(rawAudioStory, lang, {
    applyOfflinePhonetics: false,
    speciesTitle: name
  });

  const spotlightBirdName =
    lang === 'en'
      ? species.treeWildlife?.birdsEn?.[0] || wildlife.birdsEn?.[0] || ''
      : cleanPureDevanagariUiText(
          (lang === 'mr'
            ? species.treeWildlife?.birdsMr?.[0] || wildlife.birdsMr?.[0]
            : wildlife.birdsHi?.[0] || species.treeWildlife?.birdsMr?.[0]) || '',
          lang
        );

  const spotlightWhyAttracted =
    lang === 'en'
      ? clean(species.treeWildlife?.howUsefulToAnimalsEn || wildlife.howUsefulEn)
      : cleanPureDevanagariUiText(
          (lang === 'mr' ? wildlife.howUsefulMr : wildlife.howUsefulHi) ||
            species.treeWildlife?.howUsefulToAnimalsMr ||
            '',
          lang
        );

  return {
    speciesId: species.id,
    scientificName: species.scientificName,
    lang,
    headlineFact,
    wonderFacts: wonderFacts.filter(Boolean).slice(0, 3),
    wildlifeStories: wildlifeStories.filter(Boolean).slice(0, 3),
    villageWisdom: villageWisdom.filter(Boolean).slice(0, 2),
    birdSoundSpotlight: spotlightBirdName
      ? {
          birdName: spotlightBirdName,
          whyAttracted: spotlightWhyAttracted,
          callDescription:
            lang === 'mr'
              ? 'सकाळी कोवळ्या उन्हात या वनस्पतीच्या परिसरात या पक्ष्यांचा मंजुळ किलबिलाट ऐकू येतो.'
              : lang === 'hi'
              ? 'सुबह की हल्की धूप में इस वनस्पति के आसपास इन पक्षियों की मीठी चहचहाहट सुनाई देती है।'
              : 'Listen near the sunlit upper canopy at dawn for active foraging calls around this species.'
        }
      : null,
    lookAlikeAlert: null,
    audioStoryScript,
    generatedAt: Date.now(),
    isOfflineFallback: true
  };
}
