import React, { useState, useMemo, useEffect, useCallback, useDeferredValue, useRef, startTransition } from 'react';
import {
  Search,
  ChevronRight,
  X,
  GitCompare,
  Star,
  Flag,
  ArrowLeft,
  Calendar,
  PlusCircle,
  TreePine,
  HeartPulse,
  AlertTriangle,
  Sprout,
  Leaf,
  Flower2,
  Droplets,
  Camera,
  WifiOff,
  Gauge,
  Download,
  Sparkles
} from 'lucide-react';
import { GrassSpecies, GrassPhoto, Language, TreeCategory, WeedCategory, ClimberParasiteCategory, FungiAlgaeLichenCategory } from '../types';
import { calculateBotanicalImportance, isPenchLocalSpecies, isPenchKeystoneSpecies } from '../data/grasses';
import { tr, getForageBadgeClass, toMarathiNumerals } from '../utils/translationEngine';
import { translateOfflineTextQuick } from '../services/translatorService';
import { palatabilityTranslations, localizeSeason, getLocalizedSpeciesName } from '../utils/localization';
import { formatBotanicalHeight } from '../utils/botanicalFormatter';
import { getCuratedPhotoForSpecies, getCuratedPhotoGalleryForSpecies, getBotanicalPhotoPriorityScore } from '../data/speciesPhotoIndex';
import { getSpeciesTasteProfile } from '../utils/grassTasteHelper';
import { getSeedHarvestMonths } from '../utils/seedHarvestHelper';
import { generateBotanicalSvg } from '../utils/grassVisuals';
import { dbService } from '../services/db';
import { scrollAppViewportTo } from '../utils/appScroll';
import { CachedImg } from './CachedImg';
import { offlineImageQueue, OfflineImageQueueSnapshot } from '../services/offlineImageQueue';
import { getConciseSnippet } from '../utils/readableBullets';
import { MONTHS_DATA, matchesSpeciesMonth } from '../utils/seasonalMonthFilter';
import { MonthSymbolIcon, getMonthSpecialTag, PhenologySymbolLegend } from './MonthPhenologySymbol';
import { speciesSearchIndex } from '../services/speciesSearchIndex';
import { VoiceSearchButton } from './VoiceSearchButton';
import { SpeciesSafetyChip } from './SpeciesSafetyBanner';

import {
  MEDICINAL_SUB_CATEGORIES,
  MedicinalSubCategory,
  classifyMedicinalSubCategory
} from '../utils/medicinalSubGroup';

export type TasteFilterType = 'all' | 'sweet' | 'succulent' | 'aromatic' | 'protein_rich' | 'starchy' | 'astringent';
export type PlantTypeFilterType = 'grass' | 'legume' | 'medicinal' | 'tree' | 'weed' | 'climber_parasite' | 'fungi_algae_lichen';

interface SpeciesListProps {
  species: GrassSpecies[];
  cachedPhotos: GrassPhoto[];
  currentLang: Language;
  onSelectSpecies: (species: GrassSpecies) => void;
  onCompareSpecies?: (species: GrassSpecies) => void;
  onReportSpeciesImage?: (species: GrassSpecies, imageUrl: string) => void;
  onBackToHome?: () => void;
  lastViewedSpeciesId?: string | null;
  initialScrollTop?: number;
  initialShowMonthBar?: boolean;
  searchTerm?: string;
  onSearchTermChange?: (val: string) => void;
  forageFilter?: 'all' | 'High' | 'Medium' | 'Low';
  onForageFilterChange?: (val: 'all' | 'High' | 'Medium' | 'Low') => void;
  plantTypeFilter?: PlantTypeFilterType;
  onPlantTypeFilterChange?: (val: PlantTypeFilterType) => void;
  treeSubFilter?: TreeCategory | 'all';
  onTreeSubFilterChange?: (val: TreeCategory | 'all') => void;
  weedSubFilter?: WeedCategory | 'all';
  onWeedSubFilterChange?: (val: WeedCategory | 'all') => void;
  medicinalSubFilter?: MedicinalSubCategory | 'all';
  onMedicinalSubFilterChange?: (val: MedicinalSubCategory | 'all') => void;
  tasteFilter?: TasteFilterType;
  onTasteFilterChange?: (val: TasteFilterType) => void;
  showTastePills?: boolean;
  onShowTastePillsChange?: (val: boolean) => void;
  onlyFavorites?: boolean;
  onOnlyFavoritesChange?: (val: boolean) => void;
  selectedMonthId?: number | null;
  onSelectedMonthIdChange?: (val: number | null) => void;
}



function getTactileFeelText(feel: string, lang: Language): string {
  switch (feel) {
    case 'smooth':
      return lang === 'mr' ? 'गुळगुळीत (मऊ)' : lang === 'hi' ? 'चिकना व मुलायम' : 'Smooth';
    case 'scabrid':
      return lang === 'mr' ? 'खरखरीत (खरबडीत)' : lang === 'hi' ? 'खुरदुरा' : 'Rough / Scabrid';
    case 'hairy':
      return lang === 'mr' ? 'केसाळ (रेशमी लव)' : lang === 'hi' ? 'रोएंदार' : 'Hairy / Villous';
    case 'rigid_prickly':
      return lang === 'mr' ? 'काटेरी कुसळांचे' : lang === 'hi' ? 'कटीला व सख्त' : 'Rigid / Prickly';
    default:
      return lang === 'mr' ? 'गुळगुळीत' : 'Smooth';
  }
}

export function getTasteNoteLabel(note: string, lang: Language): string {
  switch (note) {
    case 'sweet':
      return lang === 'mr' ? 'गोडसर' : lang === 'hi' ? 'मीठा' : 'Sweet';
    case 'succulent':
      return lang === 'mr' ? 'रसाळ' : lang === 'hi' ? 'रसीला' : 'Succulent';
    case 'aromatic':
      return lang === 'mr' ? 'सुगंधी' : lang === 'hi' ? 'सुगंधित' : 'Aromatic';
    case 'protein_rich':
      return lang === 'mr' ? 'प्रोटीनयुक्त' : lang === 'hi' ? 'प्रोटीनयुक्त' : 'Protein-rich';
    case 'starchy':
      return lang === 'mr' ? 'पिठाळ / दाणेदार' : lang === 'hi' ? 'दानेदार' : 'Starchy';
    case 'astringent':
      return lang === 'mr' ? 'तुरट / तंतुमय' : lang === 'hi' ? 'कसैला / रेशेदार' : 'Astringent';
    default:
      return lang === 'mr' ? 'सौम्य चव' : 'Mild';
  }
}

// Check if species is a local Maharashtra species from Govind Mendhe's grass booklet
function isLocalMaharashtraGrass(sp: GrassSpecies): boolean {
  if (sp.isLocalMaharashtra) return true;
  const mhLocs = ['vidarbha', 'nagpur', 'pune', 'satara', 'solapur', 'ahmednagar', 'aurangabad', 'nashik', 'amravati', 'melghat', 'tadoba', 'chandrapur'];
  const dist = (sp.distributionInMH || '').toLowerCase();
  const hab = (sp.habitat || '').toLowerCase();
  if (mhLocs.some((loc) => dist.includes(loc))) return true;
  if (hab.includes('kuran') || hab.includes('black cotton') || hab.includes('deciduous')) return true;
  return false;
}

// Calculate botanical and pastoral importance score
function getSpeciesImportanceScore(sp: GrassSpecies, isFavorite: boolean): number {
  if (isFavorite) return 100000;
  return calculateBotanicalImportance(sp);
}

const INITIAL_RENDER_BATCH = 24;
const LOAD_MORE_STEP = 24;

const LEGUME_TOKENS = [
  'stylosanthes', 'clitoria', 'alysicarpus', 'desmodium', 'vigna', 'crotalaria',
  'indigofera', 'rhynchosia', 'sesbania', 'mucuna', 'cajanus', 'teramnus', 'canavalia', 'lablab'
];

function classifySpeciesCategory(sp: GrassSpecies): PlantTypeFilterType {
  if (sp.plantType === 'tree') return 'tree';
  if (sp.plantType === 'medicinal') return 'medicinal';
  if (sp.plantType === 'weed') return 'weed';
  if (sp.plantType === 'climber_parasite') return 'climber_parasite';
  if (sp.plantType === 'fungi_algae_lichen') return 'fungi_algae_lichen';
  if (sp.plantType === 'legume') return 'legume';
  const fam = (sp.family || '').toLowerCase();
  if (fam.includes('fab') || fam.includes('legum')) return 'legume';
  const id = sp.id.toLowerCase();
  const sci = sp.scientificName.toLowerCase();
  if (LEGUME_TOKENS.some((t) => id.includes(t) || sci.includes(t))) return 'legume';
  return 'grass';
}

interface PrecomputedSpeciesMeta {
  category: PlantTypeFilterType;
  medicinalSub: MedicinalSubCategory | null;
  tasteDominantNote: string;
  isPenchLocal: boolean;
  isKeystone: boolean;
  importanceScore: number;
  monthMask: number;
  nameByLang: Record<Language, string>;
  curatedCandidates: Array<{ src: string; score: number }>;
}

const OfflinePhotoCacheBar = React.memo<{ totalSpeciesCount: number; currentLang: Language }>(
  ({ totalSpeciesCount, currentLang }) => {
    const [imageQueueSnap, setImageQueueSnap] = useState<OfflineImageQueueSnapshot>(() =>
      offlineImageQueue.getSnapshot()
    );

    useEffect(() => offlineImageQueue.subscribe(setImageQueueSnap), []);

    const totalCnt = Math.max(1, imageQueueSnap.totalSpecies || totalSpeciesCount);
    const cachedCnt = Math.min(totalCnt, imageQueueSnap.prefetchedThumbsCount);
    const pct = Math.round((cachedCnt / totalCnt) * 100);

    return (
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full field-card text-xs">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {imageQueueSnap.networkMode === 'offline' ? (
            <WifiOff className="w-4 h-4 text-[var(--brand-accent)] shrink-0" />
          ) : (
            <Download className={`w-4 h-4 text-[var(--brand-primary)] shrink-0 ${imageQueueSnap.isPrefetching ? 'animate-bounce' : ''}`} />
          )}
          <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-bold text-[var(--text-primary)] tabular-nums truncate">
              {currentLang === 'mr'
                ? `ऑफलाइन फोटो संच: ${toMarathiNumerals(cachedCnt)}/${toMarathiNumerals(totalCnt)}`
                : currentLang === 'hi'
                ? `ऑफ़लाइन फोटो संच: ${toMarathiNumerals(cachedCnt)}/${toMarathiNumerals(totalCnt)}`
                : `Offline Photo Cache: ${cachedCnt}/${totalCnt}`}
            </span>
            <div className="w-24 sm:w-32 h-1.5 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden shrink-0">
              <div
                className="h-full rounded-full bg-[var(--brand-primary)] transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${Math.max(0.04, pct / 100)})` }}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => offlineImageQueue.setManualLowBandwidth(!imageQueueSnap.manualLowBandwidth)}
          className={`px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 border transition-transform active:scale-95 cursor-pointer shrink-0 ${
            imageQueueSnap.networkMode === 'low-bandwidth' || imageQueueSnap.manualLowBandwidth
              ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] border-[var(--brand-accent)]/30'
              : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
          }`}
          title={
            currentLang === 'mr'
              ? 'कमी इंटरनेटवर फक्त हलके थंबनेल दाखवा; प्रजाती उघडल्यावर पूर्ण फोटो लोड होईल'
              : 'Toggle Low-Bandwidth thumbnail mode (full-res loads only when a species is opened)'
          }
        >
          <Gauge className="w-3.5 h-3.5 shrink-0" />
          <span>
            {currentLang === 'mr'
              ? imageQueueSnap.manualLowBandwidth
                ? 'डेटा सेव्हर: चालू'
                : 'डेटा सेव्हर'
              : currentLang === 'hi'
              ? imageQueueSnap.manualLowBandwidth
                ? 'डेटा सेवर: चालू'
                : 'डेटा सेवर'
              : imageQueueSnap.manualLowBandwidth
              ? 'Data Saver: On'
              : 'Data Saver'}
          </span>
        </button>
      </div>
    );
  }
);
OfflinePhotoCacheBar.displayName = 'OfflinePhotoCacheBar';

interface SpeciesTileCardProps {
  sp: GrassSpecies;
  meta: PrecomputedSpeciesMeta;
  speciesCachedPhotos: GrassPhoto[] | undefined;
  currentLang: Language;
  isFav: boolean;
  onSelect: (sp: GrassSpecies) => void;
  onCompare?: (sp: GrassSpecies) => void;
  onToggleFavorite: (speciesId: string, e?: React.MouseEvent) => void;
}

function upgradeTilePhotoUrl(url?: string): string {
  if (!url) return '';
  if (
    url.includes('inaturalist-open-data.s3.amazonaws.com/photos/') ||
    url.includes('static.inaturalist.org/photos/')
  ) {
    return url.replace(/\/(?:square|small)\.(jpe?g|png|webp)(\?.*)?$/i, '/medium.$1$2');
  }
  return url;
}

const SpeciesTileCard = React.memo<SpeciesTileCardProps>(
  ({ sp, meta, speciesCachedPhotos, currentLang, isFav, onSelect, onCompare, onToggleFavorite }) => {
    const isTree = meta.category === 'tree';
    const isMed = meta.category === 'medicinal';
    const isWeed = meta.category === 'weed';
    const isClimber = meta.category === 'climber_parasite';
    const isFungi = meta.category === 'fungi_algae_lichen';
    const isLegume = meta.category === 'legume';

    const localizedName = meta.nameByLang[currentLang] || sp.marathiName || sp.englishName;

    const { cardPhotoUrl, fallbackUrls } = useMemo(() => {
      const cardCandidates: Array<{ src: string; score: number }> = [];
      if (speciesCachedPhotos && speciesCachedPhotos.length > 0) {
        for (const p of speciesCachedPhotos) {
          const score = getBotanicalPhotoPriorityScore(p);
          if (score < 0) continue;
          const preferredSrc = upgradeTilePhotoUrl(p.url || p.thumbnailUrl);
          if (preferredSrc) {
            cardCandidates.push({ src: preferredSrc, score });
          }
        }
      }
      for (const c of meta.curatedCandidates) {
        if (c.score >= 0) {
          cardCandidates.push(c);
        }
      }
      if (cardCandidates.length > 1) {
        cardCandidates.sort((a, b) => b.score - a.score);
      }
      const orderedUniqueUrls = Array.from(new Set(cardCandidates.map((c) => c.src).filter(Boolean)));
      const svgFallback = generateBotanicalSvg(sp.inflorescenceLook, localizedName, sp.scientificName);
      return {
        cardPhotoUrl: orderedUniqueUrls[0] || svgFallback,
        fallbackUrls: [...orderedUniqueUrls.slice(1), svgFallback]
      };
    }, [speciesCachedPhotos, meta.curatedCandidates, sp.inflorescenceLook, sp.scientificName, localizedName]);

    const localizedPalatability =
      palatabilityTranslations[sp.palatability]?.[currentLang] || sp.palatability;
    const heightLabel = formatBotanicalHeight(sp.heightRange, currentLang);
    const wildlifeOrForageLabel = isTree
      ? (currentLang === 'en'
          ? [...(sp.treeWildlife?.animalsEn || []), ...(sp.treeWildlife?.birdsEn || [])].slice(0, 2).join(', ') || 'Wildlife Host'
          : [...(sp.treeWildlife?.animalsMr || []), ...(sp.treeWildlife?.birdsMr || [])].slice(0, 2).join(', ') || 'वन्यजीव आधार')
      : isMed
      ? currentLang === 'mr'
        ? sp.partsUsedMr || sp.partsUsed || 'वनौषधी'
        : sp.partsUsed || 'Medicinal'
      : isWeed
      ? sp.palatability === 'Toxic'
        ? currentLang === 'mr'
          ? 'विषारी धोका'
          : 'Toxic Risk'
        : currentLang === 'mr'
        ? 'आक्रमक तण'
        : 'Invasive'
      : localizedPalatability;

    const seasonLabel =
      getSeedHarvestMonths(sp, currentLang) || localizeSeason(sp.floweringSeason, currentLang);

    const regionLabel = meta.isKeystone
      ? currentLang === 'mr' ? 'पेंच प्रमुख' : 'Keystone'
      : meta.isPenchLocal
      ? currentLang === 'mr' ? 'पेंच स्थानिक' : 'Pench'
      : currentLang === 'mr' ? 'महाराष्ट्र' : 'MH';

    const statusAccentClass =
      sp.palatability === 'Toxic' || isWeed
        ? 'text-rose-300'
        : sp.palatability === 'High'
        ? 'text-emerald-300'
        : 'text-amber-300';

    return (
      <div
        id={`species-card-${sp.id}`}
        role="button"
        tabIndex={0}
        onClick={() => onSelect(sp)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(sp);
          }
        }}
        className="species-tile-glass rounded-[20px] p-2.5 sm:p-3 cursor-pointer flex flex-row items-stretch gap-3 sm:gap-3.5 select-none group text-white"
      >
        {/* Uncropped Natural-Fit Rectangular Species Photo Frame */}
        <div
          data-photo-overlay="true"
          className="relative w-[112px] sm:w-[140px] self-center rounded-[14px] overflow-hidden shrink-0 bg-[#0A2618]/85 border border-white/15 shadow-sm flex items-center justify-center"
        >
          <CachedImg
            src={cardPhotoUrl}
            fallbackSrcs={fallbackUrls}
            speciesId={sp.id}
            lowBandwidthMode="thumbnail"
            alt={localizedName}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-auto max-h-[150px] sm:max-h-[180px] object-contain object-center block"
          />
        </div>

        {/* Right Scannable Transparent Tile Content */}
        <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5 py-0.5">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <h3 className="font-display-atlas font-bold text-[15px] sm:text-[17px] text-white break-words whitespace-normal line-clamp-2 group-hover:text-emerald-300 leading-snug">
                  {localizedName}
                </h3>
                <SpeciesSafetyChip species={sp} currentLang={currentLang} />
              </div>

              <p
                className="text-[11.5px] sm:text-[13px] text-emerald-100/75 truncate leading-snug"
                data-no-dom-translate="true"
              >
                <span className="italic font-medium text-emerald-300">{sp.scientificName}</span>
                <span className="mx-1 text-white/30" aria-hidden="true">·</span>
                <span>
                  {isTree || isMed || isWeed || isClimber || isFungi
                    ? sp.family
                    : isLegume
                    ? 'Fabaceae'
                    : sp.tribe || 'Poaceae'}
                </span>
              </p>
            </div>

            {/* Compact Circular Favorite & Compare Buttons */}
            <div className="flex items-center gap-1 shrink-0">
              {onCompare && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCompare(sp);
                  }}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-emerald-500/30 border border-white/15 text-emerald-100 hover:text-white flex items-center justify-center transition-transform cursor-pointer active:scale-95"
                  title={currentLang === 'mr' ? 'दुसऱ्या प्रजातीशी तुलना करा' : 'Compare species'}
                  aria-label={currentLang === 'mr' ? 'तुलना करा' : 'Compare'}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={(e) => onToggleFavorite(sp.id, e)}
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-transform cursor-pointer active:scale-95 ${
                  isFav
                    ? 'bg-amber-400 text-[#1A1202] border-amber-300 shadow-xs'
                    : 'bg-white/10 hover:bg-white/20 text-white/85 border-white/15'
                }`}
                title={
                  currentLang === 'mr'
                    ? isFav ? 'आवडत्या यादीतून काढा' : 'आवडत्या यादीत जोडा'
                    : isFav ? 'Remove favorite' : 'Add favorite'
                }
                aria-label={isFav ? 'Remove favorite' : 'Add favorite'}
              >
                <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Clean Unboxed Botanical Metadata Line */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs leading-snug">
            <span className="inline-flex items-center gap-1 font-semibold text-white/90 shrink-0">
              {isTree ? (
                <TreePine className="w-3 h-3 text-amber-300 shrink-0" />
              ) : isMed ? (
                <HeartPulse className="w-3 h-3 text-teal-300 shrink-0" />
              ) : isClimber ? (
                <Flower2 className="w-3 h-3 text-fuchsia-300 shrink-0" />
              ) : isFungi ? (
                <Sparkles className="w-3 h-3 text-cyan-300 shrink-0" />
              ) : isWeed ? (
                <AlertTriangle className="w-3 h-3 text-rose-300 shrink-0" />
              ) : (
                <Sprout className="w-3 h-3 text-emerald-300 shrink-0" />
              )}
              <span>{regionLabel}</span>
            </span>

            {wildlifeOrForageLabel && (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className={`font-semibold truncate max-w-[130px] sm:max-w-[165px] ${statusAccentClass}`}>
                  {wildlifeOrForageLabel}
                </span>
              </>
            )}

            {heightLabel && (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-emerald-50/90 font-medium tabular-nums truncate max-w-[95px]">
                  {heightLabel}
                </span>
              </>
            )}

            {seasonLabel && (
              <>
                <span className="text-white/30 hidden sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-emerald-100/75 font-medium truncate max-w-[140px]">
                  {seasonLabel}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }
);
SpeciesTileCard.displayName = 'SpeciesTileCard';

export const SpeciesList: React.FC<SpeciesListProps> = ({
  species,
  cachedPhotos,
  currentLang,
  onSelectSpecies,
  onCompareSpecies,
  onReportSpeciesImage,
  onBackToHome,
  lastViewedSpeciesId,
  initialScrollTop,
  initialShowMonthBar = false,
  searchTerm: controlledSearchTerm,
  onSearchTermChange,
  forageFilter: controlledForageFilter,
  onForageFilterChange,
  plantTypeFilter: controlledPlantTypeFilter,
  onPlantTypeFilterChange,
  treeSubFilter: controlledTreeSubFilter,
  onTreeSubFilterChange,
  weedSubFilter: controlledWeedSubFilter,
  onWeedSubFilterChange,
  medicinalSubFilter: controlledMedicinalSubFilter,
  onMedicinalSubFilterChange,
  tasteFilter: controlledTasteFilter,
  onTasteFilterChange,
  showTastePills: controlledShowTastePills,
  onShowTastePillsChange,
  onlyFavorites: controlledOnlyFavorites,
  onOnlyFavoritesChange,
  selectedMonthId: controlledSelectedMonthId,
  onSelectedMonthIdChange
}) => {
  const [localSearchTerm, setLocalSearchTerm] = useState('');
  const [localForageFilter, setLocalForageFilter] = useState<'all' | 'High' | 'Medium' | 'Low'>('all');
  const [localPlantTypeFilter, setLocalPlantTypeFilter] = useState<PlantTypeFilterType>('grass');
  const [localTreeSubFilter, setLocalTreeSubFilter] = useState<TreeCategory | 'all'>('all');
  const [localWeedSubFilter, setLocalWeedSubFilter] = useState<WeedCategory | 'all'>('all');
  const [localMedicinalSubFilter, setLocalMedicinalSubFilter] = useState<MedicinalSubCategory | 'all'>('all');
  const [climberSubFilter, setClimberSubFilter] = useState<ClimberParasiteCategory | 'all'>('all');
  const [fungiSubFilter, setFungiSubFilter] = useState<FungiAlgaeLichenCategory | 'all'>('all');
  const [localTasteFilter, setLocalTasteFilter] = useState<TasteFilterType>('all');
  const [localShowTastePills, setLocalShowTastePills] = useState<boolean>(false);
  const [localOnlyFavorites, setLocalOnlyFavorites] = useState<boolean>(false);
  const [favCategoryFilter, setFavCategoryFilter] = useState<'all' | PlantTypeFilterType>('all');
  const [localSelectedMonthId, setLocalSelectedMonthId] = useState<number | null>(null);
  const [showMonthBar, setShowMonthBar] = useState<boolean>(
    initialShowMonthBar || (controlledSelectedMonthId !== undefined && controlledSelectedMonthId !== null)
  );
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_RENDER_BATCH);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialShowMonthBar || (controlledSelectedMonthId !== undefined && controlledSelectedMonthId !== null)) {
      setShowMonthBar(true);
    }
  }, [initialShowMonthBar, controlledSelectedMonthId]);

  const searchTerm = controlledSearchTerm !== undefined ? controlledSearchTerm : localSearchTerm;
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const setSearchTerm = (v: string) => {
    setLocalSearchTerm(v);
    onSearchTermChange?.(v);
  };

  const forageFilter = controlledForageFilter !== undefined ? controlledForageFilter : localForageFilter;
  const setForageFilter = (v: 'all' | 'High' | 'Medium' | 'Low') => {
    startTransition(() => {
      setLocalForageFilter(v);
      onForageFilterChange?.(v);
    });
  };

  const plantTypeFilter = controlledPlantTypeFilter !== undefined ? controlledPlantTypeFilter : localPlantTypeFilter;
  const setPlantTypeFilter = (v: PlantTypeFilterType) => {
    startTransition(() => {
      setLocalPlantTypeFilter(v);
      onPlantTypeFilterChange?.(v);
    });
  };

  const treeSubFilter = controlledTreeSubFilter !== undefined ? controlledTreeSubFilter : localTreeSubFilter;
  const setTreeSubFilter = (v: TreeCategory | 'all') => {
    startTransition(() => {
      setLocalTreeSubFilter(v);
      onTreeSubFilterChange?.(v);
    });
  };

  const weedSubFilter = controlledWeedSubFilter !== undefined ? controlledWeedSubFilter : localWeedSubFilter;
  const setWeedSubFilter = (v: WeedCategory | 'all') => {
    startTransition(() => {
      setLocalWeedSubFilter(v);
      onWeedSubFilterChange?.(v);
    });
  };

  const medicinalSubFilter = controlledMedicinalSubFilter !== undefined ? controlledMedicinalSubFilter : localMedicinalSubFilter;
  const setMedicinalSubFilter = (v: MedicinalSubCategory | 'all') => {
    startTransition(() => {
      setLocalMedicinalSubFilter(v);
      onMedicinalSubFilterChange?.(v);
    });
  };

  const tasteFilter = controlledTasteFilter !== undefined ? controlledTasteFilter : localTasteFilter;
  const setTasteFilter = (v: TasteFilterType) => {
    startTransition(() => {
      setLocalTasteFilter(v);
      onTasteFilterChange?.(v);
    });
  };

  const showTastePills = controlledShowTastePills !== undefined ? controlledShowTastePills : localShowTastePills;
  const setShowTastePills = (v: boolean) => {
    setLocalShowTastePills(v);
    onShowTastePillsChange?.(v);
  };

  const onlyFavorites = controlledOnlyFavorites !== undefined ? controlledOnlyFavorites : localOnlyFavorites;
  const setOnlyFavorites = (v: boolean) => {
    startTransition(() => {
      setLocalOnlyFavorites(v);
      if (v) setFavCategoryFilter('all');
      onOnlyFavoritesChange?.(v);
    });
  };

  const selectedMonthId = controlledSelectedMonthId !== undefined ? controlledSelectedMonthId : localSelectedMonthId;
  const setSelectedMonthId = (v: number | null) => {
    startTransition(() => {
      setLocalSelectedMonthId(v);
      onSelectedMonthIdChange?.(v);
    });
  };

  // Favorites state persisted in localStorage
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('fav_species_ids');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const toggleFavorite = useCallback((speciesId: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setFavorites((prev) => {
      const updated = prev.includes(speciesId)
        ? prev.filter((id) => id !== speciesId)
        : [...prev, speciesId];
      setTimeout(() => {
        try {
          localStorage.setItem('fav_species_ids', JSON.stringify(updated));
        } catch (err) {
          console.error(err);
        }
      }, 0);
      return updated;
    });
  }, []);

  // Pre-compute EVERY species category, bitmask months, localized names, importance score, and curated photos ONCE on catalog load
  const { speciesMetaMap, categoryCounts } = useMemo(() => {
    const map = new Map<string, PrecomputedSpeciesMeta>();
    const counts: Record<PlantTypeFilterType, number> = {
      grass: 0,
      tree: 0,
      medicinal: 0,
      legume: 0,
      weed: 0,
      climber_parasite: 0,
      fungi_algae_lichen: 0
    };

    for (const sp of species) {
      const category = classifySpeciesCategory(sp);
      counts[category] += 1;

      let monthMask = 0;
      for (let m = 1; m <= 12; m++) {
        if (matchesSpeciesMonth(sp, m)) {
          monthMask |= 1 << m;
        }
      }

      const curatedCandidates: Array<{ src: string; score: number }> = [];
      const curatedRaw = getCuratedPhotoForSpecies(sp.id, sp.scientificName);
      if (
        curatedRaw &&
        !dbService.isBadOrBrokenImageUrl(curatedRaw.photoUrl, sp.id) &&
        !dbService.isBadOrBrokenImageUrl(curatedRaw.thumbnailUrl, sp.id)
      ) {
        const primaryTileUrl = upgradeTilePhotoUrl(curatedRaw.thumbnailUrl || curatedRaw.photoUrl);
        curatedCandidates.push({
          src: primaryTileUrl,
          score: getBotanicalPhotoPriorityScore(curatedRaw)
        });
        if (curatedRaw.photoUrl && curatedRaw.photoUrl !== primaryTileUrl) {
          curatedCandidates.push({
            src: curatedRaw.photoUrl,
            score: getBotanicalPhotoPriorityScore(curatedRaw) - 1
          });
        }
      }
      const curatedGallery = getCuratedPhotoGalleryForSpecies(sp.id, sp.scientificName);
      let galleryAdded = 0;
      for (const g of curatedGallery) {
        if (galleryAdded >= 3) break;
        if (g.photoUrl && !dbService.isBadOrBrokenImageUrl(g.photoUrl, sp.id)) {
          curatedCandidates.push({
            src: upgradeTilePhotoUrl(g.thumbnailUrl || g.photoUrl),
            score: getBotanicalPhotoPriorityScore(g) - 2
          });
          galleryAdded += 1;
        }
      }
      if (sp.defaultPhotoUrl && !dbService.isBadOrBrokenImageUrl(sp.defaultPhotoUrl, sp.id)) {
        curatedCandidates.push({
          src: upgradeTilePhotoUrl(sp.defaultPhotoUrl),
          score: getBotanicalPhotoPriorityScore({ url: sp.defaultPhotoUrl, attribution: sp.photoAttribution })
        });
      }

      map.set(sp.id, {
        category,
        medicinalSub: category === 'medicinal' ? classifyMedicinalSubCategory(sp) : null,
        tasteDominantNote: category === 'grass' ? getSpeciesTasteProfile(sp).dominantNote : '',
        isPenchLocal: isPenchLocalSpecies(sp),
        isKeystone: isPenchKeystoneSpecies(sp),
        importanceScore: calculateBotanicalImportance(sp),
        monthMask,
        nameByLang: {
          mr: getLocalizedSpeciesName(sp, 'mr'),
          hi: getLocalizedSpeciesName(sp, 'hi'),
          en: getLocalizedSpeciesName(sp, 'en')
        },
        curatedCandidates
      });
    }

    return { speciesMetaMap: map, categoryCounts: counts };
  }, [species]);

  // Pre-group clean cachedPhotos by speciesId ONCE (eliminates O(N*M) nested filtering per card)
  const cachedPhotosBySpecies = useMemo(() => {
    const map = new Map<string, GrassPhoto[]>();
    for (const p of cachedPhotos) {
      if (
        !p.speciesId ||
        p.isManualUpload ||
        !p.url ||
        dbService.isBadOrBrokenImageUrl(p.url, p.speciesId) ||
        (p.thumbnailUrl && dbService.isBadOrBrokenImageUrl(p.thumbnailUrl, p.speciesId))
      ) {
        continue;
      }
      const list = map.get(p.speciesId);
      if (list) list.push(p);
      else map.set(p.speciesId, [p]);
    }
    return map;
  }, [cachedPhotos]);

  // O(1) category lookup helpers backed by precomputed index
  const isTreeSpecies = (sp: GrassSpecies): boolean => (speciesMetaMap.get(sp.id)?.category ?? sp.plantType) === 'tree';
  const isMedicinalSpecies = (sp: GrassSpecies): boolean => (speciesMetaMap.get(sp.id)?.category ?? sp.plantType) === 'medicinal';
  const isWeedSpecies = (sp: GrassSpecies): boolean => (speciesMetaMap.get(sp.id)?.category ?? sp.plantType) === 'weed';
  const isClimberParasiteSpecies = (sp: GrassSpecies): boolean => (speciesMetaMap.get(sp.id)?.category ?? sp.plantType) === 'climber_parasite';
  const isFungiAlgaeLichenSpecies = (sp: GrassSpecies): boolean => (speciesMetaMap.get(sp.id)?.category ?? sp.plantType) === 'fungi_algae_lichen';
  const isLegumeSpecies = (sp: GrassSpecies): boolean => (speciesMetaMap.get(sp.id)?.category ?? classifySpeciesCategory(sp)) === 'legume';

  const matchesCategoryType = (sp: GrassSpecies, category: PlantTypeFilterType): boolean =>
    (speciesMetaMap.get(sp.id)?.category ?? classifySpeciesCategory(sp)) === category;

  const matchesActiveCategory = (sp: GrassSpecies): boolean => matchesCategoryType(sp, plantTypeFilter);

  // Offline MiniSearch full-text fuzzy index lookup (uses deferred search term so typing never lags)
  const searchScoreMap = useMemo<Map<string, number> | null>(() => {
    const trimmed = deferredSearchTerm.trim();
    if (!trimmed) {
      return null;
    }
    return speciesSearchIndex.searchScoreMap(species, trimmed);
  }, [species, deferredSearchTerm]);

  // Fast O(1)-per-species filtering using precomputed metadata & month bitmask
  const filteredSpecies = useMemo(() => {
    const monthBit = selectedMonthId !== null ? 1 << selectedMonthId : 0;
    return species.filter((sp) => {
      const meta = speciesMetaMap.get(sp.id);
      const cat = meta ? meta.category : classifySpeciesCategory(sp);

      if (onlyFavorites) {
        if (!favoritesSet.has(sp.id)) return false;
        if (favCategoryFilter !== 'all' && cat !== favCategoryFilter) return false;
      } else {
        if (cat !== plantTypeFilter) return false;

        if (plantTypeFilter === 'tree' && treeSubFilter !== 'all') {
          if (sp.treeCategory !== treeSubFilter) return false;
        }
        if (plantTypeFilter === 'weed' && weedSubFilter !== 'all') {
          if (sp.weedCategory !== weedSubFilter) return false;
        }
        if (plantTypeFilter === 'climber_parasite' && climberSubFilter !== 'all') {
          if (sp.climberParasiteCategory !== climberSubFilter) return false;
        }
        if (plantTypeFilter === 'fungi_algae_lichen' && fungiSubFilter !== 'all') {
          if (sp.fungiAlgaeLichenCategory !== fungiSubFilter) return false;
        }
        if (plantTypeFilter === 'medicinal' && medicinalSubFilter !== 'all') {
          if ((meta?.medicinalSub ?? classifyMedicinalSubCategory(sp)) !== medicinalSubFilter) return false;
        }

        if (plantTypeFilter === 'grass' || plantTypeFilter === 'legume') {
          if (forageFilter === 'High' && sp.palatability !== 'High') return false;
          if (forageFilter === 'Medium' && sp.palatability !== 'Medium') return false;
          if (forageFilter === 'Low' && (sp.palatability === 'High' || sp.palatability === 'Medium')) return false;

          if (plantTypeFilter === 'grass' && tasteFilter !== 'all') {
            const dominant = meta?.tasteDominantNote ?? getSpeciesTasteProfile(sp).dominantNote;
            if (tasteFilter === 'sweet' || tasteFilter === 'succulent') {
              if (dominant !== 'sweet' && dominant !== 'succulent') return false;
            } else if (dominant !== tasteFilter) {
              return false;
            }
          }
        }
      }

      if (monthBit !== 0) {
        if (!meta || (meta.monthMask & monthBit) === 0) return false;
      }

      if (searchScoreMap) {
        return searchScoreMap.has(sp.id);
      }
      return true;
    });
  }, [species, speciesMetaMap, searchScoreMap, forageFilter, plantTypeFilter, treeSubFilter, weedSubFilter, medicinalSubFilter, climberSubFilter, fungiSubFilter, tasteFilter, onlyFavorites, favCategoryFilter, favoritesSet, selectedMonthId]);

  // Priority Sorting backed by O(1) precomputed importanceScore & localized names
  const sortedSpecies = useMemo(() => {
    return [...filteredSpecies].sort((a, b) => {
      if (searchScoreMap) {
        const rA = searchScoreMap.get(a.id) ?? 0;
        const rB = searchScoreMap.get(b.id) ?? 0;
        if (Math.abs(rA - rB) > 0.01) {
          return rB - rA;
        }
      }

      const aFav = favoritesSet.has(a.id);
      const bFav = favoritesSet.has(b.id);
      if (aFav !== bFav) return aFav ? -1 : 1;

      const metaA = speciesMetaMap.get(a.id);
      const metaB = speciesMetaMap.get(b.id);
      const scoreA = aFav ? 100000 : (metaA?.importanceScore ?? getSpeciesImportanceScore(a, false));
      const scoreB = bFav ? 100000 : (metaB?.importanceScore ?? getSpeciesImportanceScore(b, false));
      if (scoreA !== scoreB) {
        return scoreB - scoreA;
      }
      const nameA = metaA?.nameByLang[currentLang] ?? a.marathiName;
      const nameB = metaB?.nameByLang[currentLang] ?? b.marathiName;
      return nameA.localeCompare(nameB);
    });
  }, [filteredSpecies, favoritesSet, speciesMetaMap, searchScoreMap, currentLang]);

  // Reset rendered window on filter/category change, expanding if lastViewedSpeciesId sits deeper
  useEffect(() => {
    if (lastViewedSpeciesId) {
      const idx = sortedSpecies.findIndex((s) => s.id === lastViewedSpeciesId);
      if (idx >= INITIAL_RENDER_BATCH) {
        setVisibleCount(idx + LOAD_MORE_STEP);
        return;
      }
    }
    setVisibleCount(INITIAL_RENDER_BATCH);
  }, [plantTypeFilter, onlyFavorites, favCategoryFilter, forageFilter, treeSubFilter, weedSubFilter, medicinalSubFilter, climberSubFilter, fungiSubFilter, tasteFilter, selectedMonthId, deferredSearchTerm, lastViewedSpeciesId]);

  // Auto-expand progressive window smoothly as the user scrolls near the bottom sentinel
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || visibleCount >= sortedSpecies.length) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startTransition(() => {
            setVisibleCount((prev) => Math.min(sortedSpecies.length, prev + LOAD_MORE_STEP));
          });
        }
      },
      { rootMargin: '420px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, sortedSpecies.length]);

  const visibleSpecies = useMemo(
    () => sortedSpecies.slice(0, visibleCount),
    [sortedSpecies, visibleCount]
  );

  // Restore scroll position when returning back from SpeciesDetail
  useEffect(() => {
    if (lastViewedSpeciesId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`species-card-${lastViewedSpeciesId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-4', 'ring-[#2E7D32]/50');
          setTimeout(() => {
            el.classList.remove('ring-4', 'ring-[#2E7D32]/50');
          }, 2200);
        } else if (initialScrollTop && initialScrollTop > 0) {
          scrollAppViewportTo(initialScrollTop, 'instant');
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [lastViewedSpeciesId, initialScrollTop]);

  // Selected month preview species within the active separate category
  const selectedMonthPreviewGrasses = useMemo(() => {
    if (selectedMonthId === null) return [];
    const monthBit = 1 << selectedMonthId;
    return species
      .filter((sp) => {
        const meta = speciesMetaMap.get(sp.id);
        return meta ? meta.category === plantTypeFilter && (meta.monthMask & monthBit) !== 0 : false;
      })
      .slice(0, 8);
  }, [species, speciesMetaMap, selectedMonthId, plantTypeFilter]);

  const activeMonth = selectedMonthId !== null ? MONTHS_DATA.find((m) => m.id === selectedMonthId) : null;

  const currentMonthNum = new Date().getMonth() + 1;
  const isCurrentMonthActive = selectedMonthId === currentMonthNum;

  return (
    <div className="space-y-4 w-full max-w-6xl mx-auto pb-6 min-w-0 animate-in fade-in duration-150">
      {/* Top Breadcrumb Row: Back to Home + Month Calendar + Add */}
      {onBackToHome && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full field-card field-card-hover text-[var(--text-primary)] text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
            <span>{currentLang === 'mr' ? 'मुख्यपान' : currentLang === 'hi' ? 'मुख्य पृष्ठ' : 'Home'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMonthBar(!showMonthBar)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                showMonthBar || selectedMonthId !== null
                  ? 'bg-[var(--brand-accent)] text-white dark:text-[#1A1202] border-transparent shadow-xs'
                  : 'field-card field-card-hover text-[var(--text-primary)]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeMonth
                  ? (currentLang === 'mr' ? activeMonth.shortMr : currentLang === 'hi' ? activeMonth.shortHi : activeMonth.shortEn)
                  : (currentLang === 'mr' ? 'महिना' : currentLang === 'hi' ? 'माह' : 'Month')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Streamlined Sticky Search + Single Horizontal Scrollable Filter Chip Bar */}
      <div className="sticky top-1 sm:top-2 z-30 glass-sticky-bar w-full max-w-full px-3 sm:px-4 pt-2.5 pb-3 space-y-2.5 rounded-[22px]">
        {/* Pill Search Input with Voice Search */}
        <div className="relative">
          <Search className="w-4 h-4 sm:w-5 sm:h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--brand-primary)] pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              currentLang === 'mr'
                ? 'प्रजाती शोधा किंवा बोला (उदा. मारवेल, सागवान, गुळवेल, Dichanthium)...'
                : currentLang === 'hi'
                ? 'प्रजाति खोजें या बोलें (उदा. मारवेल, सागौन, गिलोय, Dichanthium)...'
                : 'Search or speak species (e.g. Marvel, Teak, Dichanthium)...'
            }
            className="w-full pl-10 pr-20 h-11 rounded-full bg-[var(--bg-surface-muted)]/75 border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/80 focus:outline-none focus:bg-[var(--bg-surface)] focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary-soft)] text-xs sm:text-sm transition-all"
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] flex items-center justify-center transition-colors cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <VoiceSearchButton
              currentLang={currentLang}
              onTranscript={(spoken) => setSearchTerm(spoken)}
              compact
            />
          </div>
        </div>

        {/* Single Smooth Horizontal Scrollable Chip Bar + Active Season Pill */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {/* Dedicated Active Season Filter Pill */}
          <button
            type="button"
            onClick={() => setSelectedMonthId(isCurrentMonthActive ? null : currentMonthNum)}
            aria-pressed={isCurrentMonthActive}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              isCurrentMonthActive
                ? 'bg-[var(--brand-accent)] text-white dark:text-[#1A1202] border-transparent shadow-xs'
                : 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] border-[var(--brand-accent)]/25 hover:opacity-90'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>
              {currentLang === 'mr'
                ? 'या महिन्यात सक्रिय'
                : currentLang === 'hi'
                ? 'इस माह सक्रिय'
                : 'Active Season'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('grass');
              setForageFilter('all');
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'grass'
                ? 'bg-[var(--brand-primary)] text-white dark:text-[#071A10] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-primary-soft)]'
            }`}
          >
            <Sprout className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'गवत' : currentLang === 'hi' ? 'घास' : 'Grasses'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.grass)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('tree');
              setForageFilter('all');
              setTasteFilter('all');
              setShowTastePills(false);
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'tree'
                ? 'bg-[var(--brand-primary)] text-white dark:text-[#071A10] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-primary-soft)]'
            }`}
          >
            <TreePine className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'वनवृक्ष' : currentLang === 'hi' ? 'वन वृक्ष' : 'Forest Trees'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.tree)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('medicinal');
              setForageFilter('all');
              setTasteFilter('all');
              setShowTastePills(false);
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'medicinal'
                ? 'bg-[var(--brand-primary)] text-white dark:text-[#071A10] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-primary-soft)]'
            }`}
          >
            <HeartPulse className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'वनौषधी' : currentLang === 'hi' ? 'औषधीय' : 'Medicinal'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.medicinal)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('legume');
              setForageFilter('all');
              setTasteFilter('all');
              setShowTastePills(false);
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'legume'
                ? 'bg-[var(--brand-primary)] text-white dark:text-[#071A10] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-primary-soft)]'
            }`}
          >
            <Leaf className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'द्विदल शिंबी' : currentLang === 'hi' ? 'दलहनी' : 'Legumes'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.legume)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('climber_parasite');
              setClimberSubFilter('all');
              setForageFilter('all');
              setTasteFilter('all');
              setShowTastePills(false);
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'climber_parasite'
                ? 'bg-[var(--brand-primary)] text-white dark:text-[#071A10] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-primary-soft)]'
            }`}
          >
            <Flower2 className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'रानवांदा व वेली' : currentLang === 'hi' ? 'वांदा व लताएँ' : 'Vanda & Creepers'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.climber_parasite)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('fungi_algae_lichen');
              setFungiSubFilter('all');
              setForageFilter('all');
              setTasteFilter('all');
              setShowTastePills(false);
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'fungi_algae_lichen'
                ? 'bg-[var(--brand-primary)] text-white dark:text-[#071A10] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-primary-soft)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'बुरशी व दगडफूल' : currentLang === 'hi' ? 'कवक व लाइकेन' : 'Fungi & Lichens'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.fungi_algae_lichen)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyFavorites(false);
              setPlantTypeFilter('weed');
              setForageFilter('all');
              setTasteFilter('all');
              setShowTastePills(false);
            }}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              !onlyFavorites && plantTypeFilter === 'weed'
                ? 'bg-rose-600 text-white border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-rose-500/10'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? 'तणे' : currentLang === 'hi' ? 'खरपतवार' : 'Weeds'}</span>
            <span className="text-[11px] opacity-80 font-mono tabular-nums">({toMarathiNumerals(categoryCounts.weed)})</span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyFavorites(!onlyFavorites)}
            className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
              onlyFavorites
                ? 'bg-[var(--brand-accent)] text-white dark:text-[#1A1202] border-transparent font-bold shadow-xs'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--brand-accent-soft)]'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : favorites.length > 0 ? 'fill-[var(--brand-accent)] text-[var(--brand-accent)]' : ''}`} />
            <span>{currentLang === 'mr' ? 'आवडते' : currentLang === 'hi' ? 'पसंदीदा' : 'Bookmarks'} ({toMarathiNumerals(favorites.length)})</span>
          </button>
        </div>
      </div>

      {/* Scrollable Secondary Filter Strip: Cross-Category Study Bookmarks Deck OR Category Context Panel */}
      <div className="space-y-2.5">
        {onlyFavorites ? (
          (() => {
            const favSpeciesAll = species.filter((sp) => favorites.includes(sp.id));
            const favCategories: Array<{
              id: 'all' | PlantTypeFilterType;
              labelMr: string;
              labelHi: string;
              labelEn: string;
              count: number;
            }> = [
              { id: 'all', labelMr: 'सर्व आवडत्या', labelHi: 'सभी पसंदीदा', labelEn: 'All Saved', count: favSpeciesAll.length },
              { id: 'grass', labelMr: 'गवत', labelHi: 'घास', labelEn: 'Grasses', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'grass')).length },
              { id: 'tree', labelMr: 'वनवृक्ष', labelHi: 'वन वृक्ष', labelEn: 'Forest Trees', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'tree')).length },
              { id: 'medicinal', labelMr: 'वनौषधी', labelHi: 'औषधीय', labelEn: 'Medicinal', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'medicinal')).length },
              { id: 'legume', labelMr: 'द्विदल शिंबी', labelHi: 'दलहनी', labelEn: 'Legumes', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'legume')).length },
              { id: 'climber_parasite', labelMr: 'रानवांदा व वेली', labelHi: 'वांदा व लताएँ', labelEn: 'Vanda & Creepers', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'climber_parasite')).length },
              { id: 'fungi_algae_lichen', labelMr: 'बुरशी व दगडफूल', labelHi: 'कवक व लाइकेन', labelEn: 'Fungi & Lichens', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'fungi_algae_lichen')).length },
              { id: 'weed', labelMr: 'तणे', labelHi: 'खरपतवार', labelEn: 'Weeds', count: favSpeciesAll.filter((s) => matchesCategoryType(s, 'weed')).length },
            ];
            return (
              <div className="glass-crystal-dark p-3 sm:p-3.5 rounded-[22px] space-y-2.5 text-xs text-amber-100 border border-amber-400/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" />
                    <span className="font-bold text-white">
                      {currentLang === 'mr'
                        ? `वैयक्तिक अभ्यास संच — सर्व ७ गटांतील ${toMarathiNumerals(favSpeciesAll.length)} आवडत्या प्रजाती`
                        : currentLang === 'hi'
                        ? `अध्ययन बुकमार्क — सभी ७ श्रेणियों की ${toMarathiNumerals(favSpeciesAll.length)} पसंदीदा प्रजातियाँ`
                        : `Study Bookmark Deck — ${favSpeciesAll.length} starred species across all 7 categories`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites(false)}
                    className="text-xs font-bold text-emerald-200 hover:text-white bg-white/10 hover:bg-white/18 border border-white/15 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                  >
                    {currentLang === 'mr' ? 'सर्व प्रजाती पहा' : currentLang === 'hi' ? 'सभी प्रजातियाँ देखें' : 'Browse All'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {favCategories.map((fc) => (
                    <button
                      key={fc.id}
                      type="button"
                      onClick={() => setFavCategoryFilter(fc.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                        favCategoryFilter === fc.id
                          ? 'bg-amber-400 text-[#1F1404] font-bold shadow-xs'
                          : 'bg-white/8 text-amber-100 border border-white/12 hover:bg-white/15'
                      }`}
                    >
                      <span>{currentLang === 'mr' ? fc.labelMr : currentLang === 'hi' ? fc.labelHi : fc.labelEn}</span>
                      <span className="text-xs opacity-85 font-mono tabular-nums">({toMarathiNumerals(fc.count)})</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()
        ) : plantTypeFilter === 'medicinal' ? (
          (() => {
            const allMeds = species.filter(isMedicinalSpecies);
            const activeSubMeta = MEDICINAL_SUB_CATEGORIES.find((m) => m.id === medicinalSubFilter);
            return (
              <div className="glass-crystal-dark p-3.5 sm:p-4 rounded-[22px] space-y-2.5 text-sm text-teal-100">
                <div className="flex items-start space-x-2">
                  <HeartPulse className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug">
                      {currentLang === 'mr'
                        ? `महाराष्ट्रातील ${toMarathiNumerals(allMeds.length)} वनौषधी — औषधी रोपटी (भुईनिंब इ.), झुडुपे, वेली व कंद.`
                        : currentLang === 'hi'
                        ? `${allMeds.length} वनौषधियाँ — औषधीय जड़ी-बूटियाँ (भुईनीम आदि), झाड़ियाँ, बेलें व कंद।`
                        : `${allMeds.length} Medicinal Flora — Herbs (Bhuineem etc.), Shrubs, Vines & Tubers.`}
                    </p>
                    {activeSubMeta && medicinalSubFilter !== 'all' && (
                      <p className="text-xs text-teal-200/80 mt-0.5">
                        {currentLang === 'mr'
                          ? activeSubMeta.hintMr
                          : currentLang === 'hi'
                          ? activeSubMeta.hintHi
                          : activeSubMeta.hintEn}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {MEDICINAL_SUB_CATEGORIES.map((mc) => {
                    const count =
                      mc.id === 'all'
                        ? allMeds.length
                        : allMeds.filter((m) => classifyMedicinalSubCategory(m) === mc.id).length;
                    return (
                      <button
                        key={mc.id}
                        type="button"
                        onClick={() => setMedicinalSubFilter(mc.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                          medicinalSubFilter === mc.id
                            ? 'bg-teal-400 text-[#041F1E] font-bold shadow-xs'
                            : 'bg-white/8 text-teal-100 border border-white/12 hover:bg-white/15'
                        }`}
                      >
                        <span>{currentLang === 'mr' ? mc.labelMr : currentLang === 'hi' ? mc.labelHi : mc.labelEn}</span>
                        <span className="text-xs opacity-85 font-mono tabular-nums">({toMarathiNumerals(count)})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : plantTypeFilter === 'tree' ? (
          (() => {
            const allTrees = species.filter(isTreeSpecies);
            const treeCategories: Array<{
              id: TreeCategory | 'all';
              labelMr: string;
              labelHi: string;
              labelEn: string;
              count: number;
            }> = [
              { id: 'all', labelMr: 'सर्व वनवृक्ष', labelHi: 'सभी वृक्ष', labelEn: 'All Trees', count: allTrees.length },
              { id: 'fruiting', labelMr: 'फळवृक्ष', labelHi: 'फलदार वृक्ष', labelEn: 'Fruiting Trees', count: allTrees.filter(t => t.treeCategory === 'fruiting').length },
              { id: 'timber', labelMr: 'इमारती व लाकूड', labelHi: 'इमारती लकड़ी', labelEn: 'Timber & Hardwoods', count: allTrees.filter(t => t.treeCategory === 'timber').length },
              { id: 'flowering_nectar', labelMr: 'फुलझाडे व मध', labelHi: 'फूल व मधु', labelEn: 'Flowering & Nectar', count: allTrees.filter(t => t.treeCategory === 'flowering_nectar').length },
              { id: 'medicinal_gum', labelMr: 'औषधी व डिंक', labelHi: 'औषधीय व गोंद', labelEn: 'Medicinal & Gum', count: allTrees.filter(t => t.treeCategory === 'medicinal_gum').length },
              { id: 'ficus_keystone', labelMr: 'वड-पिंपळ-उंबर', labelHi: 'बरगद-पीपल', labelEn: 'Ficus Keystone', count: allTrees.filter(t => t.treeCategory === 'ficus_keystone').length },
            ];
            return (
              <div className="glass-crystal-dark p-3.5 sm:p-4 rounded-[22px] space-y-2.5 text-sm text-amber-100">
                <div className="flex items-center space-x-2">
                  <TreePine className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="font-semibold">
                    {currentLang === 'mr'
                      ? `${toMarathiNumerals(allTrees.length)} प्रमुख वनवृक्ष — ३ ऋतुचक्र स्वरूप, साल, पर्ण, पुष्प, फळ व वन्यजीव संबंध.`
                      : `${allTrees.length} Forest Tree Monographs — 3-season phenology, bark, foliage, floral & wildlife associations.`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {treeCategories.map((tc) => (
                    <button
                      key={tc.id}
                      onClick={() => setTreeSubFilter(tc.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                        treeSubFilter === tc.id
                          ? 'bg-amber-400 text-[#1F1404] font-bold shadow-xs'
                          : 'bg-white/8 text-amber-100 border border-white/12 hover:bg-white/15'
                      }`}
                    >
                      <span>{currentLang === 'mr' ? tc.labelMr : currentLang === 'hi' ? tc.labelHi : tc.labelEn}</span>
                      <span className="text-xs opacity-85 font-mono">({toMarathiNumerals(tc.count)})</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()
        ) : plantTypeFilter === 'weed' ? (
          (() => {
            const allWeeds = species.filter(isWeedSpecies);
            const weedCategories: Array<{
              id: WeedCategory | 'all';
              labelMr: string;
              labelHi: string;
              labelEn: string;
              count: number;
            }> = [
              { id: 'all', labelMr: 'सर्व तणे', labelHi: 'सभी खरपतवार', labelEn: 'All Weeds', count: allWeeds.length },
              { id: 'invasive_forest', labelMr: 'जंगल व कुरण', labelHi: 'जंगल व चरागाह', labelEn: 'Forest & Meadow', count: allWeeds.filter(w => w.weedCategory === 'invasive_forest').length },
              { id: 'kharif_crop', labelMr: 'खरीप तण', labelHi: 'खरीफ खरपतवार', labelEn: 'Kharif Crop', count: allWeeds.filter(w => w.weedCategory === 'kharif_crop').length },
              { id: 'rabi_crop', labelMr: 'रब्बी व फळबाग', labelHi: 'रबी व बागवानी', labelEn: 'Rabi & Orchard', count: allWeeds.filter(w => w.weedCategory === 'rabi_crop').length },
              { id: 'fallow_wasteland', labelMr: 'पडीक जमीन', labelHi: 'परती भूमि', labelEn: 'Wasteland', count: allWeeds.filter(w => w.weedCategory === 'fallow_wasteland').length },
              { id: 'parasitic', labelMr: 'परजीवी तण', labelHi: 'परजीवी', labelEn: 'Parasitic', count: allWeeds.filter(w => w.weedCategory === 'parasitic').length },
              { id: 'aquatic', labelMr: 'पाणतण', labelHi: 'जलीय', labelEn: 'Aquatic', count: allWeeds.filter(w => w.weedCategory === 'aquatic').length },
            ];
            return (
              <div className="glass-crystal-dark p-3.5 sm:p-4 rounded-[22px] space-y-2.5 text-sm text-rose-100">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span className="font-semibold">
                    {currentLang === 'mr'
                      ? `${toMarathiNumerals(allWeeds.length)} प्रमुख आक्रमक व क्षेत्रीय तण प्रजाती — निदान लक्षणे, परिसंस्था परिणाम व एकात्मिक नियंत्रण.`
                      : `${allWeeds.length} Invasive & Weed Taxa — Forest invasives, crop, parasitic & aquatic weeds with impact and management.`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {weedCategories.map((wc) => (
                    <button
                      key={wc.id}
                      onClick={() => setWeedSubFilter(wc.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                        weedSubFilter === wc.id
                          ? 'bg-rose-400 text-[#280710] font-bold shadow-xs'
                          : 'bg-white/8 text-rose-100 border border-white/12 hover:bg-white/15'
                      }`}
                    >
                      <span>{currentLang === 'mr' ? wc.labelMr : currentLang === 'hi' ? wc.labelHi : wc.labelEn}</span>
                      <span className="text-xs opacity-85 font-mono">({toMarathiNumerals(wc.count)})</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()
        ) : plantTypeFilter === 'climber_parasite' ? (
          (() => {
            const allClimbers = species.filter(isClimberParasiteSpecies);
            const climberCategories: Array<{
              id: ClimberParasiteCategory | 'all';
              labelMr: string;
              labelHi: string;
              labelEn: string;
              count: number;
            }> = [
              { id: 'all', labelMr: 'सर्व प्रजाती', labelHi: 'सभी प्रजातियाँ', labelEn: 'All', count: allClimbers.length },
              { id: 'epiphyte_vanda', labelMr: 'रानवांदा (अधिपादप)', labelHi: 'वांदा ऑर्किड', labelEn: 'Wild Vanda', count: allClimbers.filter(c => c.climberParasiteCategory === 'epiphyte_vanda').length },
              { id: 'forest_creeper', labelMr: 'रानवेली व महावेली', labelHi: 'वन लताएँ', labelEn: 'Forest Creepers', count: allClimbers.filter(c => c.climberParasiteCategory === 'forest_creeper').length },
              { id: 'parasitic_plant', labelMr: 'परजीवी वनस्पती', labelHi: 'परजीवी पौधे', labelEn: 'Parasitic Plants', count: allClimbers.filter(c => c.climberParasiteCategory === 'parasitic_plant').length }
            ];
            return (
              <div className="glass-crystal-dark p-3.5 sm:p-4 rounded-[22px] space-y-2.5 text-sm text-fuchsia-100">
                <div className="flex items-center space-x-2">
                  <Flower2 className="w-4 h-4 text-fuchsia-300 shrink-0" />
                  <span className="font-semibold">
                    {currentLang === 'mr'
                      ? `${toMarathiNumerals(allClimbers.length)} रानवांदा (ऑर्किड), पेंच रानवेली व परजीवी वनस्पती — आश्रयदाते वृक्ष, ओळख व परिसंस्था भूमिका.`
                      : currentLang === 'hi'
                      ? `${toMarathiNumerals(allClimbers.length)} जंगली वांदा (ऑर्किड), वन लताएँ व परजीवी पौधे — आश्रय वृक्ष, पहचान व पारिस्थितिकी।`
                      : `${allClimbers.length} Wild Vanda Orchids, Forest Creepers & Parasitic Plants — Host trees, ID cues & forest ecology.`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {climberCategories.map((cc) => (
                    <button
                      key={cc.id}
                      type="button"
                      onClick={() => setClimberSubFilter(cc.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                        climberSubFilter === cc.id
                          ? 'bg-fuchsia-400 text-[#22072B] font-bold shadow-xs'
                          : 'bg-white/8 text-fuchsia-100 border border-white/12 hover:bg-white/15'
                      }`}
                    >
                      <span>{currentLang === 'mr' ? cc.labelMr : currentLang === 'hi' ? cc.labelHi : cc.labelEn}</span>
                      <span className="text-xs opacity-85 font-mono">({toMarathiNumerals(cc.count)})</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()
        ) : plantTypeFilter === 'fungi_algae_lichen' ? (
          (() => {
            const allFungiGroup = species.filter(isFungiAlgaeLichenSpecies);
            const fungiCategories: Array<{
              id: FungiAlgaeLichenCategory | 'all';
              labelMr: string;
              labelHi: string;
              labelEn: string;
              count: number;
            }> = [
              { id: 'all', labelMr: 'सर्व प्रजाती', labelHi: 'सभी प्रजातियाँ', labelEn: 'All', count: allFungiGroup.length },
              { id: 'forest_fungi', labelMr: 'वन बुरशी व अळंबी', labelHi: 'वन कवक व खुंबी', labelEn: 'Forest Fungi', count: allFungiGroup.filter(f => f.fungiAlgaeLichenCategory === 'forest_fungi').length },
              { id: 'forest_algae', labelMr: 'वन शैवाल', labelHi: 'वन शैवाल', labelEn: 'Forest Algae', count: allFungiGroup.filter(f => f.fungiAlgaeLichenCategory === 'forest_algae').length },
              { id: 'forest_lichen', labelMr: 'दगडफूल / लायकेन', labelHi: 'छड़ीला / लाइकेन', labelEn: 'Forest Lichens', count: allFungiGroup.filter(f => f.fungiAlgaeLichenCategory === 'forest_lichen').length }
            ];
            return (
              <div className="glass-crystal-dark p-3.5 sm:p-4 rounded-[22px] space-y-2.5 text-sm text-cyan-100">
                <div className="flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span className="font-semibold">
                    {currentLang === 'mr'
                      ? `${toMarathiNumerals(allFungiGroup.length)} पेंच व विदर्भातील वन बुरशी, शैवाल व दगडफूल (लायकेन) — वाढण्याचे माध्यम, निसर्ग भूमिका व सुरक्षा खबरदारी.`
                      : currentLang === 'hi'
                      ? `${toMarathiNumerals(allFungiGroup.length)} पेंच व विदर्भ के वन कवक (खुंबी), शैवाल व लाइकेन — उगने का स्थान, पारिस्थितिकी व सावधानी।`
                      : `${allFungiGroup.length} Pench Forest Fungi, Algae & Bio-Indicator Lichens — Substrate, forest ecology & field safety notes.`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {fungiCategories.map((fc) => (
                    <button
                      key={fc.id}
                      type="button"
                      onClick={() => setFungiSubFilter(fc.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                        fungiSubFilter === fc.id
                          ? 'bg-cyan-400 text-[#041F26] font-bold shadow-xs'
                          : 'bg-white/8 text-cyan-100 border border-white/12 hover:bg-white/15'
                      }`}
                    >
                      <span>{currentLang === 'mr' ? fc.labelMr : currentLang === 'hi' ? fc.labelHi : fc.labelEn}</span>
                      <span className="text-xs opacity-85 font-mono">({toMarathiNumerals(fc.count)})</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()
        ) : (() => {
          const baseForType = species.filter(s => {
            if (plantTypeFilter === 'grass') return !isLegumeSpecies(s) && !isMedicinalSpecies(s) && !isTreeSpecies(s) && !isWeedSpecies(s) && !isClimberParasiteSpecies(s) && !isFungiAlgaeLichenSpecies(s);
            return isLegumeSpecies(s);
          });

          const highCount = baseForType.filter(s => s.palatability === 'High').length;
          const medCount = baseForType.filter(s => s.palatability === 'Medium').length;
          const lowCount = baseForType.filter(s => s.palatability !== 'High' && s.palatability !== 'Medium').length;

          const scopeLabel = plantTypeFilter === 'grass'
            ? (currentLang === 'mr' ? 'गवत चारा प्रत' : 'Grass Forage Grade')
            : (currentLang === 'mr' ? 'द्विदल चारा प्रत' : 'Legume Forage Grade');

          return (
            <div className="glass-crystal-dark p-3.5 rounded-[20px] space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-semibold text-emerald-300 px-1 shrink-0 flex items-center space-x-1">
                  {plantTypeFilter === 'grass' ? <Sprout className="w-4 h-4" /> : <Leaf className="w-4 h-4" />}
                  <span>{scopeLabel}:</span>
                </span>

                <button
                  onClick={() => setForageFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    forageFilter === 'all'
                      ? 'bg-emerald-500 text-[#051B10] font-bold shadow-xs'
                      : 'bg-white/8 text-emerald-100 border border-white/12 hover:bg-white/15'
                  }`}
                >
                  {currentLang === 'mr' ? 'सर्व प्रत' : 'All Grades'} ({toMarathiNumerals(baseForType.length)})
                </button>

                <button
                  onClick={() => setForageFilter(forageFilter === 'High' ? 'all' : 'High')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                    forageFilter === 'High'
                      ? 'bg-emerald-500 text-[#051B10] font-bold shadow-xs'
                      : 'bg-white/8 text-emerald-200 border border-emerald-400/25 hover:bg-white/15'
                  }`}
                >
                  <span>{currentLang === 'mr' ? 'उच्च प्रतीचा चारा' : 'High Palatability'}</span>
                  <span className="text-xs opacity-90 font-mono">({toMarathiNumerals(highCount)})</span>
                </button>

                <button
                  onClick={() => setForageFilter(forageFilter === 'Medium' ? 'all' : 'Medium')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                    forageFilter === 'Medium'
                      ? 'bg-amber-400 text-[#1F1404] font-bold shadow-xs'
                      : 'bg-white/8 text-amber-200 border border-amber-400/25 hover:bg-white/15'
                  }`}
                >
                  <span>{currentLang === 'mr' ? 'मध्यम चारा' : 'Moderate Forage'}</span>
                  <span className="text-xs opacity-90 font-mono">({toMarathiNumerals(medCount)})</span>
                </button>

                <button
                  onClick={() => setForageFilter(forageFilter === 'Low' ? 'all' : 'Low')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                    forageFilter === 'Low'
                      ? 'bg-stone-300 text-stone-950 font-bold shadow-xs'
                      : 'bg-white/8 text-stone-200 border border-white/15 hover:bg-white/15'
                  }`}
                >
                  <span>{currentLang === 'mr' ? 'कमी / अखाद्य' : 'Low / Non-palatable'}</span>
                  <span className="text-xs opacity-90 font-mono">({toMarathiNumerals(lowCount)})</span>
                </button>
              </div>

              {/* Grass Taste Filter — Strictly inside Grass Category */}
              {plantTypeFilter === 'grass' && (
                <div className="pt-2 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="text-xs sm:text-sm font-semibold text-emerald-300 px-1 shrink-0 flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{currentLang === 'mr' ? 'गवताची चव:' : currentLang === 'hi' ? 'घास का स्वाद:' : 'Grass Taste:'}</span>
                  </span>
                  {[
                    { id: 'all', labelMr: 'सर्व चवी', labelHi: 'सभी स्वाद', labelEn: 'All' },
                    { id: 'sweet', labelMr: 'गोडसर', labelHi: 'मीठा', labelEn: 'Sweet' },
                    { id: 'succulent', labelMr: 'रसाळ', labelHi: 'रसीला', labelEn: 'Succulent' },
                    { id: 'aromatic', labelMr: 'सुगंधी', labelHi: 'सुगंधित', labelEn: 'Aromatic' },
                    { id: 'protein_rich', labelMr: 'प्रोटीनयुक्त', labelHi: 'प्रोटीनयुक्त', labelEn: 'Protein-rich' },
                    { id: 'starchy', labelMr: 'पिठाळ / दाणेदार', labelHi: 'दानेदार', labelEn: 'Starchy' },
                    { id: 'astringent', labelMr: 'तुरट / तंतुमय', labelHi: 'कसैला', labelEn: 'Astringent' },
                  ].map((item) => {
                    const isSelected = tasteFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTasteFilter(item.id as TasteFilterType)}
                        className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                          isSelected
                            ? 'bg-emerald-500 text-[#051B10] font-bold shadow-xs'
                            : 'bg-white/8 text-emerald-100 border border-white/12 hover:bg-white/15'
                        }`}
                      >
                        {currentLang === 'mr' ? item.labelMr : currentLang === 'hi' ? item.labelHi : item.labelEn}
                      </button>
                    );
                  })}
                  {tasteFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setTasteFilter('all')}
                      className="text-xs text-emerald-300 underline font-semibold px-1.5 shrink-0 cursor-pointer"
                    >
                      {currentLang === 'mr' ? 'रीसेट' : currentLang === 'hi' ? 'रीसेट' : 'Reset'}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Collapsible Monthly Phenology Bar (Opened via Month toggle or Home Calendar tile) */}
      {showMonthBar && (
      <div className="glass-crystal-dark rounded-[26px] p-4 sm:p-5 space-y-3.5 animate-in fade-in duration-150 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
              <Calendar className="w-4 h-4" />
            </span>
            <div>
              <h4 className="text-sm sm:text-base font-bold text-white flex items-center space-x-1.5">
                <span>
                  {currentLang === 'mr'
                    ? 'मासिक फुलोरा व बीज धारणा दिनदर्शिका'
                    : currentLang === 'hi'
                    ? 'मासिक पुष्पन एवं बीज धारण कैलेंडर'
                    : 'Monthly Phenology & Seed Calendar'}
                </span>
              </h4>
              <p className="text-xs sm:text-sm text-emerald-100/80">
                {currentLang === 'mr'
                  ? 'प्रत्येक महिन्याच्या चिन्हावरून त्याचा खास ऋतू-उद्देश ओळखा आणि सक्रिय प्रजाती पहा'
                  : currentLang === 'hi'
                  ? 'प्रत्येक महीने के प्रतीक से उसकी खासियत पहचानें और सक्रिय प्रजातियाँ देखें'
                  : 'See why each month is special via its phenology symbol, then tap to filter active species'}
              </p>
            </div>
          </div>

          {selectedMonthId !== null && (
            <button
              onClick={() => setSelectedMonthId(null)}
              className="text-xs font-bold text-emerald-200 hover:text-white px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 cursor-pointer shrink-0"
            >
              {currentLang === 'mr' ? 'सर्व महिने' : 'Show All'}
            </button>
          )}
        </div>

        {/* Phenology Symbol Legend so users immediately know what each month icon means */}
        <PhenologySymbolLegend currentLang={currentLang} />

        {/* 12-Month Horizontal Scrollable Selector Strip with Symbolic Representation */}
        <div className="flex items-stretch space-x-2 overflow-x-auto no-scrollbar pb-1.5">
          {MONTHS_DATA.map((m) => {
            const isSelected = selectedMonthId === m.id;
            const shortName = currentLang === 'mr' ? m.shortMr : currentLang === 'hi' ? m.shortHi : m.shortEn;
            const specialTag = getMonthSpecialTag(m, currentLang);

            return (
              <button
                key={m.id}
                onClick={() => setSelectedMonthId(isSelected ? null : m.id)}
                className={`flex flex-col items-center justify-between gap-1 min-w-[82px] py-2 px-2.5 rounded-2xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-500 text-[#051B10] border-emerald-300 shadow-md scale-[1.03]'
                    : 'bg-white/8 hover:bg-white/15 text-emerald-50 border-white/12'
                }`}
                title={`${currentLang === 'mr' ? m.nameMr : m.nameEn} — ${specialTag}`}
              >
                <span className="font-bold text-xs sm:text-sm tracking-tight">{shortName}</span>
                <MonthSymbolIcon
                  symbolType={m.symbolType}
                  active={isSelected}
                  className="w-4 h-4 shrink-0"
                />
                <span className={`text-xs font-semibold leading-tight text-center line-clamp-1 ${isSelected ? 'text-[#051B10]/90' : 'text-emerald-200/90'}`}>
                  {specialTag}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Month Preview Gallery (Flower & Seed Pictures Bar) */}
        {activeMonth && (
          <div className="bg-black/30 rounded-2xl p-3.5 border border-white/12 space-y-2.5 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-between text-xs sm:text-sm gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
                  <MonthSymbolIcon symbolType={activeMonth.symbolType} className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <span className="font-bold text-emerald-200 block">
                    {currentLang === 'mr' ? activeMonth.nameMr : currentLang === 'hi' ? activeMonth.nameHi : activeMonth.nameEn} · {getMonthSpecialTag(activeMonth, currentLang)}
                  </span>
                  <span className="text-xs text-emerald-50/85 block mt-0.5">
                    {currentLang === 'mr' ? activeMonth.seasonContextMr : currentLang === 'hi' ? activeMonth.seasonContextHi : activeMonth.seasonContextEn}
                  </span>
                </div>
              </div>
              <span className="text-xs text-emerald-300 font-bold shrink-0">
                {toMarathiNumerals(selectedMonthPreviewGrasses.length)} {currentLang === 'mr' ? 'प्रजाती सक्रिय' : 'active species'}
              </span>
            </div>

            {/* Horizontal Scroll of Botanical Photos for This Month */}
            <div className="flex items-center space-x-2.5 overflow-x-auto no-scrollbar py-1">
              {selectedMonthPreviewGrasses.map((sp) => {
                const curatedRaw = getCuratedPhotoForSpecies(sp.id, sp.scientificName);
                const curated =
                  curatedRaw &&
                  !dbService.isBadOrBrokenImageUrl(curatedRaw.photoUrl, sp.id) &&
                  !dbService.isBadOrBrokenImageUrl(curatedRaw.thumbnailUrl, sp.id)
                    ? curatedRaw
                    : null;
                const cleanCachedForMonth = cachedPhotos.filter(
                  (p) =>
                    p.speciesId === sp.id &&
                    p.url &&
                    !dbService.isBadOrBrokenImageUrl(p.url, sp.id) &&
                    !(p.thumbnailUrl && dbService.isBadOrBrokenImageUrl(p.thumbnailUrl, sp.id))
                );
                const realMonthDefault =
                  sp.defaultPhotoUrl && !dbService.isBadOrBrokenImageUrl(sp.defaultPhotoUrl, sp.id)
                    ? sp.defaultPhotoUrl
                    : '';
                const monthSvg = generateBotanicalSvg(sp.inflorescenceLook, sp.marathiName, sp.scientificName);
                const monthCandidates: Array<{ src: string; score: number }> = cleanCachedForMonth.map((p) => ({
                  src: p.thumbnailUrl || p.url,
                  score: getBotanicalPhotoPriorityScore(p)
                }));
                if (curated) {
                  monthCandidates.push({
                    src: curated.thumbnailUrl || curated.photoUrl,
                    score: getBotanicalPhotoPriorityScore(curated)
                  });
                }
                if (realMonthDefault) {
                  monthCandidates.push({
                    src: realMonthDefault,
                    score: getBotanicalPhotoPriorityScore({ url: realMonthDefault, attribution: sp.photoAttribution })
                  });
                }
                monthCandidates.sort((a, b) => b.score - a.score);
                const orderedMonthUrls = Array.from(new Set(monthCandidates.map((c) => c.src).filter(Boolean)));
                const photoSrc = orderedMonthUrls[0] || monthSvg;
                const monthFallbacks = [...orderedMonthUrls.slice(1), monthSvg];

                return (
                  <div
                    key={sp.id}
                    onClick={() => onSelectSpecies(sp)}
                    className="shrink-0 w-36 sm:w-40 bg-white/8 hover:bg-white/14 rounded-xl border border-white/14 overflow-hidden shadow-sm hover:border-emerald-400/50 cursor-pointer group transition-all flex flex-col"
                  >
                    <div className="h-24 bg-[#0A2618] overflow-hidden relative shrink-0 flex items-center justify-center">
                      <CachedImg
                        src={photoSrc}
                        fallbackSrcs={monthFallbacks}
                        speciesId={sp.id}
                        lowBandwidthMode="thumbnail"
                        alt={sp.marathiName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain object-center"
                      />
                      <span className="absolute bottom-1 right-1 bg-black/70 text-emerald-300 w-5 h-5 rounded-md flex items-center justify-center">
                        {isTreeSpecies(sp) ? <TreePine className="w-3 h-3 text-amber-300" /> : isMedicinalSpecies(sp) ? <HeartPulse className="w-3 h-3 text-teal-300" /> : isFungiAlgaeLichenSpecies(sp) ? <Sparkles className="w-3 h-3 text-cyan-300" /> : isWeedSpecies(sp) ? <AlertTriangle className="w-3 h-3 text-rose-300" /> : <Sprout className="w-3 h-3" />}
                      </span>
                    </div>
                    <div className="p-2 space-y-0.5">
                      <p className="font-bold text-xs text-white leading-snug break-words whitespace-normal">
                        {currentLang === 'en' ? sp.englishName : sp.marathiName}
                      </p>
                      <p className="text-[11px] text-emerald-100/75 italic leading-snug break-words whitespace-normal" data-no-dom-translate="true">
                        {sp.scientificName}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Results Count & Pench-First Ordering Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-100/85 px-1 font-medium">
        <span>
          {onlyFavorites
            ? currentLang === 'mr'
              ? `अभ्यास संचात ${toMarathiNumerals(sortedSpecies.length)} आवडत्या प्रजाती · सर्व ७ गट`
              : currentLang === 'hi'
              ? `बुकमार्क सूची में ${toMarathiNumerals(sortedSpecies.length)} पसंदीदा प्रजातियाँ · सभी ७ श्रेणियाँ`
              : `Showing ${sortedSpecies.length} bookmarked species · All 7 categories`
            : currentLang === 'mr'
            ? `एकूण प्रजाती: ${toMarathiNumerals(sortedSpecies.length)} उपलब्ध · पेंच स्थानिक प्रथम`
            : currentLang === 'hi'
            ? `कुल प्रजातियाँ: ${toMarathiNumerals(sortedSpecies.length)} · पेंच स्थानीय प्रथम`
            : `Showing ${sortedSpecies.length} species · Pench local first`}
        </span>
        {selectedMonthId !== null && activeMonth && (
          <span className="text-emerald-300 font-semibold inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>{currentLang === 'mr' ? activeMonth.nameMr : activeMonth.nameEn} {currentLang === 'mr' ? 'ऋतुचक्र' : 'Phenology'}</span>
          </span>
        )}
      </div>

      {/* Isolated Offline Photo Progress Pill (updates never re-render the species tile grid) */}
      <OfflinePhotoCacheBar totalSpeciesCount={species.length} currentLang={currentLang} />

      {/* Progressive Windowed Transparent Glass Species Tiles (Teak Plus Tree visible right through) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleSpecies.map((sp) => {
          const meta = speciesMetaMap.get(sp.id);
          if (!meta) return null;
          return (
            <SpeciesTileCard
              key={sp.id}
              sp={sp}
              meta={meta}
              speciesCachedPhotos={cachedPhotosBySpecies.get(sp.id)}
              currentLang={currentLang}
              isFav={favoritesSet.has(sp.id)}
              onSelect={onSelectSpecies}
              onCompare={onCompareSpecies}
              onToggleFavorite={toggleFavorite}
            />
          );
        })}

        {/* Progressive Load-More Sentinel + Instant Manual Button */}
        {visibleCount < sortedSpecies.length && (
          <div
            ref={loadMoreSentinelRef}
            className="md:col-span-2 flex items-center justify-center py-2"
          >
            <button
              type="button"
              onClick={() =>
                startTransition(() =>
                  setVisibleCount((prev) => Math.min(sortedSpecies.length, prev + LOAD_MORE_STEP * 2))
                )
              }
              className="px-5 py-2.5 rounded-full field-card field-card-hover text-xs sm:text-sm font-bold text-emerald-200 cursor-pointer"
            >
              {currentLang === 'mr'
                ? `आणखी प्रजाती पहा (${toMarathiNumerals(sortedSpecies.length - visibleCount)} शिल्लक)`
                : currentLang === 'hi'
                ? `और प्रजातियाँ देखें (${toMarathiNumerals(sortedSpecies.length - visibleCount)} शेष)`
                : `Show More Species (${sortedSpecies.length - visibleCount} remaining)`}
            </button>
          </div>
        )}

        {/* Empty State */}
        {sortedSpecies.length === 0 && (
          <div className="md:col-span-2 glass-crystal-dark rounded-[26px] p-8 sm:p-12 text-center space-y-3 mt-4 text-white">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center justify-center mx-auto">
              <Sprout className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {currentLang === 'mr'
                ? 'जुळणारी प्रजाती आढळली नाही'
                : 'No matching species found in this category'}
            </h3>
            <p className="text-xs sm:text-sm text-emerald-100/75 max-w-sm mx-auto">
              {currentLang === 'mr'
                ? 'दुसरे शास्त्रीय किंवा मराठी नाव शोधा अथवा वर्गीकरण गाळणी रीसेट करा.'
                : 'Try searching with another botanical or local name, or reset active filters.'}
            </p>
            <button
              onClick={() => {
                setSearchTerm('');
                setForageFilter('all');
                setTreeSubFilter('all');
                setWeedSubFilter('all');
                setMedicinalSubFilter('all');
                setClimberSubFilter('all');
                setFungiSubFilter('all');
                setTasteFilter('all');
                setOnlyFavorites(false);
                setSelectedMonthId(null);
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#051B10] font-bold text-xs shadow-sm transition-colors cursor-pointer"
            >
              {currentLang === 'mr' ? 'गाळणी रीसेट करा' : 'Reset Filters'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
