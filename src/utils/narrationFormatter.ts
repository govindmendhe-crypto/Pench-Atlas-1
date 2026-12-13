/**
 * Unified Narration Text Sanitization & TTS Pre-Processing Pipeline
 *
 * Cleans raw UI / botanical / AI text into warm, flowing wildlife-documentary speech
 * across Marathi (mr), Hindi (hi), and English (en):
 *  - Strips raw Markdown symbols (`**`, `##`, `*`, `-`, backticks, links), brackets,
 *    emojis, and bullet characters so TTS never reads punctuation or stumbles.
 *  - Converts abbreviated botanical units, measurements, and symbols into full spoken
 *    words matching the active language (`cm` -> `centimeters` / `सेंटीमीटर`, `&` -> `and` / `आणि` / `और`).
 *  - Formats Latin binomial scientific names gracefully with subtle comma pauses so TTS
 *    pronounces them smoothly without rushing or spelling them out.
 *  - Deduplicates consecutive identical words, repeated multi-word clauses/phrases, and
 *    accidental species title doubling before audio synthesis or TTS playback.
 */

import { Language } from '../types';

export interface NarrationFormatOptions {
  /**
   * Set to `true` when formatting an isolated scientific name button ("Madhuca longifolia").
   */
  isBotanicalName?: boolean;
  /**
   * Apply phonetic Latin genus respellings (e.g. `Dichanthium` -> `Dy-kan-thee-um`).
   * Keep `true` for offline device/WebView TTS, and `false` for Kore AI voice which
   * pronounces Latin binomials natively.
   */
  applyOfflinePhonetics?: boolean;
  /**
   * Insert a subtle breath comma between Latin Genus and species epithet for TTS pacing (default: true).
   * Pass `false` when formatting visible UI text so display scripts stay clean while TTS inserts pauses downstream.
   */
  insertBinomialPause?: boolean;
  /**
   * Strip conversational greetings/filler before speaking (handled cleanly by callers).
   */
  stripGreeting?: boolean;
  /**
   * Optional species title to prevent accidental immediate title echo
   * (e.g., "Mahua. Mahua is a..." -> "Mahua is a...").
   */
  speciesTitle?: string;
}

/**
 * Clean, UNHYPHENATED English phonetic pronunciation fixes for Pench Latin genera
 * with silent letters or Greek-Latin clusters.
 * Zero hyphens are used so neural TTS never stumbles, spells letters, or clicks.
 * Applied strictly to speech buffers — displayed scientific spelling is never modified.
 */
const BOTANICAL_ENGLISH_OVERRIDES: Array<[RegExp, string]> = [
  [/\bPterocarpus\b/g, 'Terocarpus'],
  [/\bWrightia\b/g, 'Rytia'],
  [/\bSchleichera\b/g, 'Shlykera'],
  [/\bChloroxylon\b/g, 'Klorozylon'],
  [/\bCleistanthus\b/g, 'Klystanthus'],
  [/\bBuchanania\b/g, 'Bukanania'],
  [/\bCymbopogon\b/g, 'Simbopogon'],
  [/\bHolarrhena\b/g, 'Holarina'],
  [/\bLagerstroemia\b/g, 'Lagerstreemia'],
  [/\bSyzygium\b/g, 'Sizigium'],
  [/\bAegle\b/g, 'Eegle'],
  [/\bChrysopogon\b/g, 'Krysopogon'],
  [/\bDichanthium\b/g, 'Dykanthium'],
  [/\bAnogeissus\b/g, 'Anogysus'],
  [/\bPhyllanthus\b/g, 'Filanthus'],
  [/\bRauvolfia\b/g, 'Rauwolfia'],
  [/\bCyperus\b/g, 'Syperus'],
  [/\bZiziphus\b/g, 'Zizifus'],
  [/\bThemeda\b/g, 'Thimida'],
  [/\bButea\b/g, 'Byutea'],
  [/\bDiospyros\b/g, 'Dyospyros'],
  [/\bMitragyna\b/g, 'Mytragyna'],
  [/\bGmelina\b/g, 'Melina'],
  [/\bEuphorbia\b/g, 'Yuforbia'],
  [/\bCynodon\b/g, 'Synodon'],
  [/\bAilanthus\b/g, 'Aylanthus'],
  [/\bSoymida\b/g, 'Soymida'],
  [/\bCelastrus\b/g, 'Selastrus'],
  [/\bCissus\b/g, 'Sisus'],
  [/\bEulaliopsis\b/g, 'Yulaliopsis'],
  [/\bOphiuros\b/g, 'Ofiyuros'],
  [/\bSchima\b/g, 'Skyma'],
  [/\bPhyla\b/g, 'Fyla'],
  [/\bPennisetum\b/g, 'Penisitum'],
  [/\bPaspalidium\b/g, 'Paspalidium'],
  [/\bEchinochloa\b/g, 'Ekynokloa']
];

/**
 * Curated Pench botanical genera and species epithets in smooth Devanagari phonetics.
 * Used ONLY inside Marathi (`mr`) and Hindi (`hi`) TTS speech buffers so `mr-IN`/`hi-IN`
 * neural voices never script-switch to Latin mid-sentence (eliminating clicks & misspellings).
 */
const BOTANICAL_DEVANAGARI_MAP: Record<string, string> = {
  // Major Pench Trees & Woody Genera
  madhuca: 'मधुका',
  tectona: 'टेक्टोना',
  terminalia: 'टर्मिनालिया',
  anogeissus: 'अ‍ॅनोगीसस',
  butea: 'ब्युटिया',
  diospyros: 'डायोस्पायरोस',
  lagerstroemia: 'लॅगरस्ट्रोमिया',
  pterocarpus: 'टेरोकार्पस',
  buchanania: 'बुकानॅनिया',
  boswellia: 'बॉस्वेलिया',
  chloroxylon: 'क्लोरोझायलॉन',
  cleistanthus: 'क्लाइस्टँथस',
  schleichera: 'श्लॅकेरा',
  mitragyna: 'मायट्रॅगायना',
  wrightia: 'राइटिया',
  holarrhena: 'होलॅरीना',
  aegle: 'ईग्ल',
  syzygium: 'सिझिगियम',
  phyllanthus: 'फिलँथस',
  ziziphus: 'झिझिफस',
  gmelina: 'मेलिना',
  bombax: 'बॉम्बॅक्स',
  pongamia: 'पॉन्गॅमिया',
  millettia: 'मिलेटिया',
  bauhinia: 'बौहिनिया',
  acacia: 'अकॅशिया',
  senegalia: 'सेनेगॅलिया',
  vachellia: 'वॅचेलिया',
  albizia: 'अल्बिझिया',
  cassia: 'कॅशिया',
  senna: 'सेना',
  dalbergia: 'डालबर्जिया',
  azadirachta: 'अझाडिरॅक्टा',
  ficus: 'फायकस',
  mangifera: 'मँजिफेरा',
  tamarindus: 'टॅमॅरिंडस',
  dendrocalamus: 'डेंड्रोकॅलॅमस',
  bambusa: 'बँबुसा',
  sterculia: 'स्टर्क्युलिया',
  lannea: 'लॅनिया',
  garuga: 'गरुगा',
  soymida: 'सोयमिडा',
  ailanthus: 'आयलँथस',
  haldina: 'हॅल्डिना',
  careya: 'कॅरिया',
  bridelia: 'ब्रिडेलिया',
  casearia: 'कॅसेरिया',
  flueggea: 'फ्लुजिया',
  gardenia: 'गार्डेनिया',
  grewia: 'ग्रुविया',
  helicteres: 'हेलिक्टेरेस',
  ixora: 'इक्सोरा',
  kydia: 'किडिया',
  mallotus: 'मॅलोटस',
  morinda: 'मोरिंडा',
  nyctanthes: 'निक्टँथेस',
  oroxylum: 'ओरोझायलम',
  semecarpus: 'सेमेकार्पस',
  strychnos: 'स्ट्रिक्नॉस',
  woodfordia: 'वुडफोर्डिया',
  // Major Pench Grasses, Sedges & Legumes
  dichanthium: 'डायकँथियम',
  heteropogon: 'हेटेरोपोगॉन',
  themeda: 'थिमेडा',
  cymbopogon: 'सिंबोपोगॉन',
  chrysopogon: 'क्रायसोपोगॉन',
  cynodon: 'सायनोडॉन',
  cyperus: 'सायपेरस',
  ischaemum: 'इस्कीमम',
  iseilema: 'आयसायलेमा',
  apocopis: 'अ‍ॅपोकॉपिस',
  aristida: 'अ‍ॅरिस्टिडा',
  bothriochloa: 'बॉथ्रिओक्लोआ',
  brachiaria: 'ब्रॅकियारिया',
  chloris: 'क्लोरिस',
  dactyloctenium: 'डॅक्टिलोक्टेनियम',
  desmostachya: 'डेस्मोस्टॅकिया',
  digitaria: 'डिजिटॅरिया',
  echinochloa: 'एकिनोक्लोआ',
  eleusine: 'इल्युसिन',
  eragrostis: 'इरागॉस्टिस',
  eulaliopsis: 'युलॅलिऑप्सिस',
  imperata: 'इम्पेराटा',
  ophiuros: 'ओफियुरॉस',
  panicum: 'पॅनिकम',
  paspalidium: 'पॅस्पॅलिडियम',
  paspalum: 'पॅस्पॅलम',
  pennisetum: 'पेनिसेटम',
  saccharum: 'सॅकरम',
  sehima: 'सेहिमा',
  setaria: 'सेटॅरिया',
  sorghum: 'सॉर्गम',
  sporobolus: 'स्पोरोबोलस',
  vetiveria: 'व्हेटिव्हेरिया',
  stylosanthes: 'स्टायलोसँथेस',
  desmodium: 'डेस्मोडियम',
  crotalaria: 'क्रोटॅलॅरिया',
  indigofera: 'इंडिगोफेरा',
  tephrosia: 'टेफ्रोसिया',
  alysicarpus: 'अ‍ॅलिसिकार्पस',
  // Herbs, Climbers, Weeds & Medicinal Genera
  lantana: 'लँटाना',
  parthenium: 'पार्थेनियम',
  chromolaena: 'क्रोमोलेना',
  euphorbia: 'युफोर्बिया',
  andrographis: 'अँड्रोग्राफिस',
  withania: 'विथॅनिया',
  asparagus: 'अ‍ॅस्पॅरॅगस',
  tinospora: 'टिनोस्पोरा',
  ocimum: 'ऑसिमम',
  rauvolfia: 'रौवोल्फिया',
  gloriosa: 'ग्लोरिओसा',
  mucuna: 'म्युसुना',
  abrus: 'अ‍ॅब्रस',
  celastrus: 'सेलॅस्ट्रस',
  cissus: 'सिसस',
  phyla: 'फायला',
  mimosa: 'मिमोसा',
  calotropis: 'कॅलोट्रॉपिस',
  datura: 'धतुरा',
  argemone: 'आर्जेमोन',
  achyranthes: 'अ‍ॅकिरँथेस',
  boerhavia: 'बोअरहॅव्हिया',
  tribulus: 'ट्रिब्युलस',
  solanum: 'सोलॅनम',
  sida: 'सायडा',
  abutilon: 'अ‍ॅब्युटिलॉन',
  hyptis: 'हिप्टिस',
  xanthium: 'झँथियम',
  // Frequent Botanical Epithets
  longifolia: 'लाँगिफोलिया',
  grandis: 'ग्रँडिस',
  annulatum: 'अ‍ॅन्युलॅटम',
  contortus: 'कॉन्टॉर्टस',
  monosperma: 'मोनोस्पर्मा',
  melanoxylon: 'मेलॅनोझायलॉन',
  parviflora: 'पार्विफ्लोरा',
  latifolia: 'लॅटिफोलिया',
  tomentosa: 'टोमेंटोसा',
  elliptica: 'एलिप्टिका',
  arjuna: 'अर्जुना',
  bellirica: 'बेलिरिका',
  chebula: 'चेबुला',
  marsupium: 'मार्सुपियम',
  cochinchinensis: 'कोचिनचायनेन्सिस',
  serrata: 'सेराटा',
  swietenia: 'स्वीटेनिया',
  collinus: 'कॉलिनस',
  oleosa: 'ओलिओसा',
  tinctoria: 'टिंक्टोरिया',
  pubescens: 'प्युबेसेन्स',
  marmelos: 'मार्मेलॉस',
  cumini: 'क्युमिनी',
  emblica: 'एम्बलिका',
  mauritiana: 'मॉरिशियाना',
  arborea: 'आर्बोरिया',
  ceiba: 'सीबा',
  pinnata: 'पिनॅटा',
  racemosa: 'रेसेमोसा',
  catechu: 'कॅटेचू',
  nilotica: 'निलोटिका',
  fistula: 'फिस्टुला',
  tora: 'टोरा',
  indica: 'इंडिका',
  indicus: 'इंडिकस',
  indicum: 'इंडिकम',
  strictus: 'स्ट्रिक्टस',
  urens: 'युरेन्स',
  coromandelica: 'कोरोमंडेलिका',
  camara: 'कमारा',
  hysterophorus: 'हिस्टेरोफोरस',
  odorata: 'ओडोराटा',
  martinii: 'मार्टिनी',
  fulvus: 'फल्वस',
  dactylon: 'डॅक्टिलॉन',
  triandra: 'ट्रायअँड्रा',
  quadrivalvis: 'क्वाड्रिव्हॅल्व्हिस',
  paniculata: 'पॅनिक्युलॅटा',
  somnifera: 'सोम्निफेरा',
  cordifolia: 'कॉर्डिफोलिया',
  serpentina: 'सर्पेंटिना',
  superba: 'सुपर्बा',
  pruriens: 'प्रुरियेन्स',
  rotundus: 'रोटुंडस',
  cylindrica: 'सिलिंड्रिका',
  spontaneum: 'स्पॉन्टेनियम',
  bengalensis: 'बेंगॉलेन्सिस',
  religiosa: 'रिलिजिओसा',
  benghalensis: 'बेंगॉलेन्सिस',
  nervosum: 'नर्व्होसम',
  nervosus: 'नर्व्होसस',
  pilosa: 'पायलोसा',
  pilosum: 'पायलोसम',
  officinalis: 'ऑफिसिनॅलिस',
  sativa: 'सॅटायव्हा',
  arvensis: 'आर्व्हेन्सिस',
  procumbens: 'प्रोकम्बेन्स',
  prostrata: 'प्रोस्ट्राटा',
  trifolia: 'ट्रायफोलिया',
  angustifolia: 'अँगुस्टिफोलिया',
  acuminata: 'अ‍ॅक्युमिनाटा',
  glabra: 'ग्लॅब्रा',
  hirsuta: 'हिर्सुटा',
  villosa: 'व्हिलोसा',
  spinosus: 'स्पायनोसस',
  spinosa: 'स्पायनोसा',
  tenuifolia: 'टेन्युइफोलिया',
  asiatica: 'एशियाटिका',
  orientalis: 'ओरिएंटॅलिस',
  malabarica: 'मलबारिका',
  zeylanica: 'झेलॅनिका',
  roxburghii: 'रॉक्सबर्गी',
  wallichii: 'वॉलिची',
  wightii: 'वायटी'
};

/**
 * Clean algorithmic Latin-to-Devanagari phonetic transliterator for botanical words
 * not yet listed in BOTANICAL_DEVANAGARI_MAP. Produces smooth, pronounceable Devanagari
 * with zero Latin script switching.
 */
function transliterateLatinBotanicalWordToDevanagari(rawWord: string): string {
  const clean = rawWord.replace(/[^a-zA-Z-]/g, '');
  if (!clean) return rawWord;
  const lower = clean.toLowerCase();
  if (BOTANICAL_DEVANAGARI_MAP[lower]) {
    return BOTANICAL_DEVANAGARI_MAP[lower];
  }
  if (lower.includes('-')) {
    return lower
      .split('-')
      .filter(Boolean)
      .map((part) => transliterateLatinBotanicalWordToDevanagari(part))
      .join(' ');
  }

  // Normalize classic botanical Greek/Latin silent-letter & digraph spellings
  let s = lower
    .replace(/^pt/, 't')
    .replace(/^ps/, 's')
    .replace(/^wr/, 'r')
    .replace(/^gn/, 'n')
    .replace(/^gm/, 'm')
    .replace(/^kn/, 'n')
    .replace(/^ae/, 'ee')
    .replace(/^oe/, 'ee')
    .replace(/^eu/, 'yu')
    .replace(/^x/, 'z')
    .replace(/ph/g, 'f')
    .replace(/ch/g, 'k')
    .replace(/sch/g, 'sh')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/ae/g, 'e')
    .replace(/oe/g, 'e')
    .replace(/rh/g, 'r')
    .replace(/ce/g, 'se')
    .replace(/ci/g, 'si')
    .replace(/cy/g, 'sy');

  const vowelsInit: Record<string, string> = {
    aa: 'आ',
    ee: 'ई',
    ii: 'ई',
    oo: 'ऊ',
    uu: 'ऊ',
    ai: 'ऐ',
    au: 'औ',
    ou: 'औ',
    a: 'अ',
    e: 'ए',
    i: 'इ',
    o: 'ओ',
    u: 'उ',
    y: 'य'
  };
  const vowelMatra: Record<string, string> = {
    aa: 'ा',
    ee: 'ी',
    ii: 'ी',
    oo: 'ू',
    uu: 'ू',
    ai: 'ै',
    au: 'ौ',
    ou: 'ौ',
    a: 'ा',
    e: 'े',
    i: 'ि',
    o: 'ो',
    u: 'ु',
    y: 'ि'
  };
  const consonants: Record<string, string> = {
    sh: 'श',
    th: 'थ',
    dh: 'ध',
    bh: 'भ',
    kh: 'ख',
    gh: 'घ',
    jh: 'झ',
    ng: 'ंग',
    k: 'क',
    c: 'क',
    q: 'क',
    g: 'ग',
    j: 'ज',
    t: 'ट',
    d: 'ड',
    n: 'न',
    p: 'प',
    f: 'फ',
    b: 'ब',
    m: 'म',
    r: 'र',
    l: 'ल',
    v: 'व्ह',
    w: 'व',
    s: 'स',
    z: 'झ',
    h: 'ह',
    x: 'क्स'
  };

  const isVowelChar = (ch: string) => /[aeiou]/.test(ch);
  let out = '';
  let i = 0;
  let lastWasConsonant = false;

  while (i < s.length) {
    const two = s.slice(i, i + 2);
    const one = s[i];

    // Check 2-char vowels first
    if (
      two === 'aa' ||
      two === 'ee' ||
      two === 'ii' ||
      two === 'oo' ||
      two === 'uu' ||
      two === 'ai' ||
      two === 'au' ||
      two === 'ou'
    ) {
      out += lastWasConsonant ? vowelMatra[two] : vowelsInit[two];
      lastWasConsonant = false;
      i += 2;
      continue;
    }

    // Check 1-char vowels (treat 'y' as vowel when after consonant)
    if (isVowelChar(one) || (one === 'y' && lastWasConsonant)) {
      if (lastWasConsonant) {
        if (one === 'a') {
          // Inherent 'a' unless at word end where botanical Latin -a is long 'आ' (e.g. Madhuca -> मधुका)
          if (i === s.length - 1) out += 'ा';
        } else {
          out += vowelMatra[one] || '';
        }
      } else {
        out += vowelsInit[one] || '';
      }
      lastWasConsonant = false;
      i += 1;
      continue;
    }

    // Double identical consonant -> emit once cleanly
    if (i + 1 < s.length && s[i] === s[i + 1] && !isVowelChar(one)) {
      i += 1;
      continue;
    }

    // Check 2-char consonants
    const cons2 = consonants[two];
    if (cons2) {
      if (lastWasConsonant && two !== 'ng') {
        out += '्';
      }
      out += cons2;
      lastWasConsonant = two !== 'ng';
      i += 2;
      continue;
    }

    // Check 1-char consonant (including word-initial 'y')
    const cons1 = one === 'y' ? 'य' : consonants[one];
    if (cons1) {
      if (lastWasConsonant) {
        // Use natural halant for crisp consonant clusters, except before 'h'
        out += '्';
      }
      out += cons1;
      lastWasConsonant = true;
      i += 1;
      continue;
    }

    i += 1;
  }

  return out || clean;
}

/**
 * Common capitalized English sentence starters that must NOT be mistaken for Latin genera
 * when detecting embedded binomials inside English sentences.
 */
const NON_GENUS_ENGLISH_WORDS = new Set([
  'The', 'This', 'That', 'These', 'Those', 'There', 'Their', 'They', 'When', 'Where', 'While',
  'Which', 'With', 'Within', 'Without', 'Across', 'After', 'Along', 'Also', 'Among', 'Around',
  'Because', 'Before', 'Beneath', 'Between', 'During', 'Early', 'Even', 'Every', 'Finally',
  'First', 'For', 'Forest', 'Fresh', 'From', 'Gently', 'Grazing', 'Green', 'Habitat', 'Here',
  'High', 'However', 'Important', 'Indian', 'India', 'Instead', 'Into', 'Its', 'Key', 'Large',
  'Late', 'Leaf', 'Leaves', 'Listen', 'Local', 'Locally', 'Long', 'Look', 'Low', 'Maharashtra',
  'Many', 'Mature', 'Meadow', 'Medicinal', 'Monsoon', 'More', 'Most', 'Native', 'Natural',
  'Near', 'Note', 'Often', 'Once', 'Only', 'Open', 'Other', 'Over', 'Pench', 'People', 'Plant',
  'Plants', 'Quietly', 'Rain', 'Rangers', 'Rare', 'Rich', 'Root', 'Roots', 'Safe', 'Safety',
  'Satpura', 'Season', 'Seasonally', 'Seed', 'Seeds', 'Short', 'Small', 'Smooth', 'Soft', 'Soil',
  'Some', 'Species', 'Summer', 'Sweet', 'Tall', 'Tender', 'Thick', 'Thin', 'Through', 'Tiger',
  'Together', 'Traditionally', 'Tree', 'Trees', 'Under', 'Unlike', 'Useful', 'Very', 'Vidarbha',
  'Village', 'Warm', 'Warning', 'Water', 'Weed', 'Weeds', 'Wild', 'Wildlife', 'Winter', 'Woody',
  'Yellow', 'Young', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December', 'Nagpur', 'Seoni', 'Tadoba', 'Melghat',
  'Konkan', 'Marathwada', 'Khandesh', 'Central', 'Western', 'Eastern', 'Northern', 'Southern',
  'Avoid', 'Beware', 'Caution', 'Check', 'Crush', 'Do', 'Dry', 'Eat', 'Field', 'Flowers',
  'Foliage', 'Forage', 'Fruits', 'Grass', 'Grasses', 'Grows', 'Herbs', 'In', 'It', 'Keep',
  'Known', 'Legumes', 'Moist', 'Never', 'Notice', 'Observe', 'Parts', 'Pods', 'Pollinators',
  'Remove', 'Removing', 'Rough', 'See', 'Shrubs', 'Smell', 'Stems', 'Touch', 'Watch', 'What',
  'Why', 'You', 'Your', 'Chital', 'Sambar', 'Gaur', 'Nilgai', 'Langur', 'Blackbuck', 'Peafowl',
  'Correct', 'Hello', 'Welcome', 'Mahua', 'Teak', 'Bamboo', 'Neem', 'Peepal', 'Banyan', 'Palas',
  'Bel', 'Ber', 'Jamun', 'Amla', 'Arjun', 'Behera', 'Harra', 'Tendu', 'Saja', 'Salai', 'Dhaora',
  'Kusum', 'Kullu', 'Semal', 'Karanj', 'Apta', 'Khair', 'Babul', 'Marvel', 'Pavana', 'Kusali',
  'Rosha', 'Stylo', 'Kans', 'Munj', 'Doob', 'Kalmegh', 'Ashwagandha', 'Shatavari', 'Giloy', 'Tulsi'
]);

const NON_EPITHET_ENGLISH_WORDS = new Set([
  'is', 'are', 'was', 'were', 'has', 'have', 'had', 'can', 'may', 'will', 'must', 'does', 'did',
  'for', 'from', 'with', 'into', 'onto', 'over', 'under', 'near', 'and', 'but', 'not', 'also',
  'often', 'usually', 'mostly', 'commonly', 'typically', 'grows', 'thrives', 'forms', 'gives',
  'bears', 'holds', 'helps', 'makes', 'takes', 'stays', 'turns', 'keeps', 'lives', 'feeds',
  'loves', 'needs', 'comes', 'goes', 'runs', 'sets', 'gets', 'uses', 'shows', 'looks', 'feels',
  'smells', 'tastes', 'sounds', 'forest', 'forests', 'grass', 'grasses', 'tree', 'trees', 'plant',
  'plants', 'shrub', 'shrubs', 'herb', 'herbs', 'weed', 'weeds', 'vine', 'vines', 'climber',
  'leaf', 'leaves', 'stem', 'stems', 'root', 'roots', 'bark', 'wood', 'seed', 'seeds', 'fruit',
  'fruits', 'pod', 'pods', 'flower', 'flowers', 'soil', 'soils', 'water', 'rain', 'sun', 'shade',
  'deer', 'birds', 'bees', 'wildlife', 'cattle', 'grazing', 'fodder', 'forage', 'medicine',
  'reserve', 'park', 'tiger', 'meadow', 'meadows', 'hills', 'slopes', 'plains', 'banks', 'edges',
  'species', 'variety', 'subspecies', 'family', 'native', 'wild', 'local', 'indian', 'central',
  'dry', 'moist', 'wet', 'green', 'yellow', 'white', 'red', 'brown', 'black', 'purple', 'pink',
  'tall', 'short', 'long', 'small', 'large', 'broad', 'narrow', 'rough', 'smooth', 'soft', 'hard',
  'sweet', 'bitter', 'sour', 'spicy', 'strong', 'light', 'dark', 'dense', 'open', 'deep', 'fine',
  'summer', 'winter', 'monsoon', 'autumn', 'spring', 'season', 'months', 'years', 'days',
  'meters', 'centimeters', 'millimeters', 'kilometers', 'percent', 'kilograms', 'grams',
  'during', 'between', 'across', 'along', 'around', 'through', 'before', 'after', 'about', 'above',
  'below', 'within', 'without', 'against', 'toward', 'towards', 'through', 'because', 'while',
  'where', 'when', 'that', 'which', 'whose', 'this', 'these', 'those', 'their', 'there', 'here',
  'both', 'each', 'every', 'other', 'another', 'such', 'very', 'more', 'most', 'less', 'much',
  'many', 'some', 'well', 'best', 'good', 'high', 'low', 'rich', 'poor', 'full', 'pure', 'real',
  'safe', 'toxic', 'bitter', 'sharp', 'tiny', 'thick', 'thin', 'wide', 'flat', 'round', 'pointed',
  'people', 'villagers', 'rangers', 'guards', 'animals', 'mammals', 'insects', 'reptiles'
]);

export function applyBotanicalPronunciationOverrides(text: string): string {
  let out = String(text || '');
  if (!out || !/[A-Z]/.test(out)) return out;
  for (const [rx, replacement] of BOTANICAL_ENGLISH_OVERRIDES) {
    out = out.replace(rx, replacement);
  }
  return out;
}

/**
 * Strips taxonomic author citations & infraspecific punctuation from a Latin scientific name.
 */
function stripBotanicalAuthorities(raw: string): string {
  let clean = String(raw || '').trim();
  if (!clean) return '';
  clean = clean.replace(/\([^)]*\)/g, ' ');
  clean = clean
    .replace(/\bvar\.\s*/gi, ' variety ')
    .replace(/\b(?:subsp|ssp)\.\s*/gi, ' subspecies ')
    .replace(/\bf\.\s*/gi, ' forma ')
    .replace(/\bspp?\.\s*/gi, ' species ')
    .replace(/\s*[×x]\s+(?=[a-z])/g, ' hybrid ');

  clean = clean.replace(
    /\s+(?:ex\s+)?(?:[A-Z][a-z]{0,5}\.|[A-Z]\.|Linn\.?|Roxb\.?|DC\.?|Willd\.?|Retz\.?|Pers\.?|Benth\.?|Hook\.?f\.?|Kuntze|Stapf|Wall\.?|Wight|Arn\.?|Lam\.?|Desf\.?|P\.Beauv\.?|J\.F\.Macbr\.?)(?:\s+.*)?$/,
    ''
  );
  return clean.replace(/[*_`~[\]{}<>]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Formats an isolated Latin botanical / scientific name for smooth, natural,
 * crystal-clear pronunciation (NO hyphens, NO forced mid-binomial comma glitches).
 */
export function formatBotanicalNameForNarration(
  scientificName: string,
  applyOfflinePhonetics = true
): string {
  let clean = stripBotanicalAuthorities(scientificName);
  if (!clean) return String(scientificName || '').trim();

  if (applyOfflinePhonetics) {
    clean = applyBotanicalPronunciationOverrides(clean);
  }

  return clean.endsWith('.') ? clean : `${clean}.`;
}

/**
 * Smoothly formats embedded Latin binomial names inside flowing prose:
 *  - For Marathi (`mr`) and Hindi (`hi`) speech buffers (`applyOfflinePhonetics = true`),
 *    converts Latin scientific names into smooth Devanagari phonetics so `mr-IN`/`hi-IN`
 *    neural TTS never script-switches mid-sentence (zero clicks, zero letter-spelling).
 *  - For English (`en`), applies clean unhyphenated silent-letter fixes with NO forced mid-binomial commas.
 */
function formatEmbeddedBinomialsForSpeech(
  text: string,
  lang: Language,
  applyOfflinePhonetics: boolean
): string {
  let out = text;

  const isDevanagariSpeech = applyOfflinePhonetics && (lang === 'mr' || lang === 'hi');

  // Strip trailing taxonomic authorities immediately after binomials (e.g. "Tectona grandis L.f.")
  out = out.replace(
    /\b([A-Z][a-z]{3,})\s+([a-z][a-z-]{3,})\s+(?:L\.f\.|Linn\.?|Roxb\.?|DC\.?|Willd\.?|Retz\.?|Pers\.?|Benth\.?|Hook\.?f\.?|Wall\.?|Lam\.?|Desf\.?|Stapf)\b/g,
    '$1 $2'
  );

  // Match Latin binomials: Capitalized Genus (4+ letters) + lowercase Latin epithet (4+ letters)
  // with optional infraspecific rank (var. / subsp. / ssp.).
  out = out.replace(
    /\b([A-Z][a-z]{3,})\s+([a-z][a-z-]{3,})(?:\s+(var\.|subsp\.|ssp\.|variety|subspecies)\s+([a-z][a-z-]{2,}))?\b/g,
    (full, genus: string, epithet: string, rank?: string, infra?: string) => {
      if (NON_GENUS_ENGLISH_WORDS.has(genus) || NON_EPITHET_ENGLISH_WORDS.has(epithet)) {
        return full;
      }
      if (isDevanagariSpeech) {
        const gDev = transliterateLatinBotanicalWordToDevanagari(genus);
        const eDev = transliterateLatinBotanicalWordToDevanagari(epithet);
        if (rank && infra) {
          const rankWord = /var/i.test(rank)
            ? lang === 'mr'
              ? 'प्रकार'
              : 'किस्म'
            : 'उपप्रजाति';
          const iDev = transliterateLatinBotanicalWordToDevanagari(infra);
          return `${gDev} ${eDev} ${rankWord} ${iDev}`;
        }
        return `${gDev} ${eDev}`;
      }

      const spokenGenus = applyOfflinePhonetics
        ? applyBotanicalPronunciationOverrides(genus)
        : genus;
      if (rank && infra) {
        const spokenRank = /var/i.test(rank) ? 'variety' : 'subspecies';
        return `${spokenGenus} ${epithet} ${spokenRank} ${infra}`;
      }
      return `${spokenGenus} ${epithet}`;
    }
  );

  // In Marathi/Hindi speech buffers, also convert any remaining isolated Latin botanical genera
  // (e.g., "Dichanthium" or "Madhuca" mentioned solo) into smooth Devanagari phonetics.
  if (isDevanagariSpeech) {
    out = out.replace(/\b([A-Z][a-z]{3,})\b/g, (word) => {
      const lower = word.toLowerCase();
      if (BOTANICAL_DEVANAGARI_MAP[lower]) {
        return BOTANICAL_DEVANAGARI_MAP[lower];
      }
      return word;
    });
  } else if (applyOfflinePhonetics) {
    out = applyBotanicalPronunciationOverrides(out);
  }

  return out;
}

/**
 * Normalizes a token for duplicate comparison without stripping Devanagari vowel signs.
 */
function normalizeTokenForCompare(token: string): string {
  return token
    .toLowerCase()
    .replace(/^[.,!?।:;'"\-–—()[\]{}]+|[.,!?।:;'"\-–—()[\]{}]+$/g, '');
}

/**
 * Deduplicates consecutive identical words AND consecutive repeated multi-word clauses
 * (2 to 6 words) so accidental doubling ("the the", "in the forest in the forest",
 * or repeated species titles) is cleanly removed before sending to TTS.
 */
export function deduplicateNarrationBuffer(raw: string): string {
  let text = String(raw || '')
    // Fix common Hindi / Marathi auxiliary verb doubling
    .replace(/होता है\s+हैं/g, 'होता है')
    .replace(/होती है\s+हैं/g, 'होती है')
    .replace(/होते हैं\s+हैं/g, 'होते हैं')
    .replace(/जाता है\s+हैं/g, 'जाता है')
    .replace(/जाती है\s+हैं/g, 'जाती है')
    .replace(/आहे\s+आहे/g, 'आहे')
    .replace(/आहेत\s+आहेत/g, 'आहेत')
    .replace(/असते\s+असते/g, 'असते')
    .replace(/असतात\s+असतात/g, 'असतात')
    .replace(/बोंड\s+शेंग/g, 'बोंड')
    .replace(/खडबडीत कागदासारखे खडबडीत/g, 'पॉलिश पेपरसारखे खडबडीत')
    .trim();

  if (!text) return '';

  // Step 1: Collapse consecutive identical single words (preserving trailing sentence punctuation)
  const rawTokens = text.split(/\s+/).filter(Boolean);
  const singleDeduped: string[] = [];
  for (const tok of rawTokens) {
    const prev = singleDeduped[singleDeduped.length - 1];
    const normTok = normalizeTokenForCompare(tok);
    const normPrev = prev ? normalizeTokenForCompare(prev) : '';
    if (
      prev &&
      normTok &&
      normTok === normPrev &&
      !/[.!?।]$/.test(prev)
    ) {
      if (/[.,!?।:;]$/.test(tok) && !/[.,!?।:;]$/.test(prev)) {
        singleDeduped[singleDeduped.length - 1] = tok;
      }
      continue;
    }
    singleDeduped.push(tok);
  }

  // Step 2: Collapse consecutive identical 2..6 word phrases/clauses
  let tokens = singleDeduped;
  for (let n = 6; n >= 2; n--) {
    if (tokens.length < n * 2) continue;
    const nextTokens: string[] = [];
    let i = 0;
    while (i < tokens.length) {
      if (i + n * 2 <= tokens.length) {
        let same = true;
        for (let k = 0; k < n; k++) {
          const a = normalizeTokenForCompare(tokens[i + k]);
          const b = normalizeTokenForCompare(tokens[i + n + k]);
          if (!a || a !== b) {
            same = false;
            break;
          }
        }
        if (same) {
          // Keep the second copy if it holds ending punctuation, otherwise keep the first
          const firstEnd = tokens[i + n - 1];
          const secondEnd = tokens[i + n * 2 - 1];
          const keepSecond = /[.!?।]$/.test(secondEnd) && !/[.!?।]$/.test(firstEnd);
          const sliceStart = keepSecond ? i + n : i;
          for (let k = 0; k < n; k++) {
            nextTokens.push(tokens[sliceStart + k]);
          }
          i += n * 2;
          continue;
        }
      }
      nextTokens.push(tokens[i]);
      i += 1;
    }
    tokens = nextTokens;
  }

  // Step 3: Deduplicate consecutive identical sentences (case/punctuation-insensitive)
  const joined = tokens.join(' ');
  const sentences = joined
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const uniqueSentences: string[] = [];
  let prevSentenceNorm = '';
  for (const sent of sentences) {
    const norm = sent
      .toLowerCase()
      .replace(/[^a-z\u0900-\u097f0-9]+/g, ' ')
      .trim();
    if (!norm) continue;
    if (norm === prevSentenceNorm) continue;
    // Also remove an isolated 1–3 word title stub if the very next sentence starts with that exact title
    uniqueSentences.push(sent);
    prevSentenceNorm = norm;
  }

  // Step 4: Remove leading echoed title fragment like "Mahua. Mahua is a..." -> "Mahua is a..."
  if (uniqueSentences.length >= 2) {
    const firstNorm = uniqueSentences[0]
      .toLowerCase()
      .replace(/[^a-z\u0900-\u097f0-9]+/g, ' ')
      .trim();
    const secondNorm = uniqueSentences[1]
      .toLowerCase()
      .replace(/[^a-z\u0900-\u097f0-9]+/g, ' ')
      .trim();
    const firstWordCount = firstNorm.split(' ').filter(Boolean).length;
    if (
      firstNorm &&
      firstWordCount <= 4 &&
      (secondNorm === firstNorm || secondNorm.startsWith(`${firstNorm} `))
    ) {
      uniqueSentences.shift();
    }
  }

  return uniqueSentences.join(' ').trim();
}

/**
 * Strips raw Markdown syntax, emojis, decorative bullets, links, and stray brackets
 * while preserving natural sentence breaks and paragraph boundaries.
 */
function stripMarkdownAndNoise(raw: string): string {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    // Remove emojis, pictographs, dingbats, variation selectors & zero-width joiners
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0E\uFE0F\u200D]/gu, '')
    // Markdown links & images: ![alt](url) -> alt, [label](url) -> label
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Raw URLs
    .replace(/https?:\/\/\S+/gi, ' ')
    // Markdown headings at line starts: ## Title -> Title
    .replace(/^\s*#{1,6}\s+/gm, '')
    // Markdown blockquotes
    .replace(/^\s*>\s+/gm, '')
    // Markdown / UI bullets and numbered list prefixes at line starts
    .replace(/^\s*(?:[-*+•▪►▸‣◦●○◆◇★☆✓✔→←–—]+|\d+[.)]|[०-९]+[.)])\s+/gm, '')
    // Inline markdown emphasis / code markers
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~`#]+/g, ' ')
    // Strip square, curly, and angle brackets completely so TTS never speaks them
    .replace(/[\[\]{}<>]/g, ' ');
}

/**
 * Expands botanical units, ranges, ratios, abbreviations, and symbols into full
 * natural spoken words matching the active language (`mr`, `hi`, or `en`).
 */
function expandUnitsAndSymbolsForLanguage(text: string, lang: Language): string {
  let out = text;

  const toWord = lang === 'mr' ? 'ते' : lang === 'hi' ? 'से' : 'to';
  const andWord = lang === 'mr' ? 'आणि' : lang === 'hi' ? 'और' : 'and';
  const orWord = lang === 'mr' ? 'किंवा' : lang === 'hi' ? 'या' : 'or';
  const byWord = lang === 'mr' ? 'गुणिले' : lang === 'hi' ? 'गुणा' : 'by';
  const aboutWord = lang === 'mr' ? 'सुमारे' : lang === 'hi' ? 'लगभग' : 'about';
  const perHaWord =
    lang === 'mr'
      ? 'किलोग्रॅम प्रति हेक्टर'
      : lang === 'hi'
      ? 'किलोग्राम प्रति हेक्टेयर'
      : 'kilograms per hectare';
  const cmWord = lang === 'mr' ? 'सेंटीमीटर' : lang === 'hi' ? 'सेंटीमीटर' : 'centimeters';
  const mmWord = lang === 'mr' ? 'मिलीमीटर' : lang === 'hi' ? 'मिलीमीटर' : 'millimeters';
  const kmWord = lang === 'mr' ? 'किलोमीटर' : lang === 'hi' ? 'किलोमीटर' : 'kilometers';
  const mWord = lang === 'mr' ? 'मीटर' : lang === 'hi' ? 'मीटर' : 'meters';
  const ftWord = lang === 'mr' ? 'फूट' : lang === 'hi' ? 'फीट' : 'feet';
  const inWord = lang === 'mr' ? 'इंच' : lang === 'hi' ? 'इंच' : 'inches';
  const kgWord = lang === 'mr' ? 'किलोग्रॅम' : lang === 'hi' ? 'किलोग्राम' : 'kilograms';
  const gmWord = lang === 'mr' ? 'ग्रॅम' : lang === 'hi' ? 'ग्राम' : 'grams';
  const mlWord = lang === 'mr' ? 'मिलीलिटर' : lang === 'hi' ? 'मिलीलीटर' : 'milliliters';
  const haWord = lang === 'mr' ? 'हेक्टर' : lang === 'hi' ? 'हेक्टेयर' : 'hectares';
  const pctWord = lang === 'mr' ? 'टक्के' : lang === 'hi' ? 'प्रतिशत' : 'percent';
  const degCWord =
    lang === 'mr'
      ? 'अंश सेल्सिअस'
      : lang === 'hi'
      ? 'डिग्री सेल्सियस'
      : 'degrees Celsius';
  const degFWord =
    lang === 'mr'
      ? 'अंश फॅरेनहाइट'
      : lang === 'hi'
      ? 'डिग्री फ़ारेनहाइट'
      : 'degrees Fahrenheit';

  const NUM = '(\\d+(?:\\.\\d+)?|[०-९]+(?:\\.[०-९]+)?)';

  // 1. Ranges with units first (e.g., "10-25 cm", "1.5–3 m", "60-120 kg/ha")
  out = out
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*kg\\s*\\/\\s*ha\\b`, 'gi'), `$1 ${toWord} $2 ${perHaWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:cm|सेमी\\.?|सेंमी\\.?)\\b`, 'gi'), `$1 ${toWord} $2 ${cmWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:mm|मिमी\\.?)\\b`, 'gi'), `$1 ${toWord} $2 ${mmWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:km|किमी\\.?)\\b`, 'gi'), `$1 ${toWord} $2 ${kmWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:ft|फीट)\\b`, 'gi'), `$1 ${toWord} $2 ${ftWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:kg|किलो)\\b`, 'gi'), `$1 ${toWord} $2 ${kgWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:gm|gms|g)\\b`, 'gi'), `$1 ${toWord} $2 ${gmWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*ml\\b`, 'gi'), `$1 ${toWord} $2 ${mlWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*(?:m|मी\\.)(?![a-zA-Z])`, 'gi'), `$1 ${toWord} $2 ${mWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*%`, 'g'), `$1 ${toWord} $2 ${pctWord}`)
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}\\s*°\\s*C\\b`, 'gi'), `$1 ${toWord} $2 ${degCWord}`);

  // 2. Dimensions with × or x (e.g., "1.5 x 1.0 m")
  out = out.replace(new RegExp(`${NUM}\\s*[×xX]\\s*${NUM}`, 'g'), `$1 ${byWord} $2`);

  // 3. Single numeric values with units (singular-aware in English)
  const enUnit = (numStr: string, singular: string, plural: string) =>
    lang === 'en' && (numStr === '1' || numStr === '1.0') ? `${numStr} ${singular}` : `${numStr} ${plural}`;

  out = out
    .replace(new RegExp(`${NUM}\\s*kg\\s*\\/\\s*ha\\b`, 'gi'), `$1 ${perHaWord}`)
    .replace(new RegExp(`${NUM}\\s*°\\s*C\\b`, 'gi'), `$1 ${degCWord}`)
    .replace(new RegExp(`${NUM}\\s*°\\s*F\\b`, 'gi'), `$1 ${degFWord}`)
    .replace(new RegExp(`${NUM}\\s*(?:cm|सेमी\\.?|सेंमी\\.?)\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'centimeter', cmWord) : `${n} ${cmWord}`
    )
    .replace(new RegExp(`${NUM}\\s*(?:mm|मिमी\\.?)\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'millimeter', mmWord) : `${n} ${mmWord}`
    )
    .replace(new RegExp(`${NUM}\\s*(?:km|किमी\\.?)\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'kilometer', kmWord) : `${n} ${kmWord}`
    )
    .replace(new RegExp(`${NUM}\\s*kg\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'kilogram', kgWord) : `${n} ${kgWord}`
    )
    .replace(new RegExp(`${NUM}\\s*(?:gms?|g)\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'gram', gmWord) : `${n} ${gmWord}`
    )
    .replace(new RegExp(`${NUM}\\s*ml\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'milliliter', mlWord) : `${n} ${mlWord}`
    )
    .replace(new RegExp(`${NUM}\\s*ha\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'hectare', haWord) : `${n} ${haWord}`
    )
    .replace(new RegExp(`${NUM}\\s*ft\\b`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'foot', ftWord) : `${n} ${ftWord}`
    )
    .replace(new RegExp(`${NUM}\\s*in\\.(?![a-zA-Z])`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'inch', inWord) : `${n} ${inWord}`
    )
    .replace(new RegExp(`${NUM}\\s*(?:m|मी\\.)(?![a-zA-Z])`, 'gi'), (_, n) =>
      lang === 'en' ? enUnit(n, 'meter', mWord) : `${n} ${mWord}`
    )
    .replace(new RegExp(`${NUM}\\s*%`, 'g'), `$1 ${pctWord}`)
    .replace(new RegExp(`${NUM}\\s*(?:yrs?|years?)\\b`, 'gi'), (_, n) =>
      lang === 'mr' ? `${n} वर्षे` : lang === 'hi' ? `${n} वर्ष` : enUnit(n, 'year', 'years')
    )
    .replace(new RegExp(`${NUM}\\s*(?:hrs?|hours?)\\b`, 'gi'), (_, n) =>
      lang === 'mr' ? `${n} तास` : lang === 'hi' ? `${n} घंटे` : enUnit(n, 'hour', 'hours')
    );

  // 4. Standalone unit abbreviations & botanical shorthand
  out = out
    .replace(/\bkg\/ha\b/gi, perHaWord)
    .replace(/\bcm\b/gi, cmWord)
    .replace(/\bmm\b/gi, mmWord)
    .replace(/\bkm\b/gi, kmWord)
    .replace(/सेमी\.?/g, cmWord)
    .replace(/सेंमी\.?/g, cmWord)
    .replace(/मिमी\.?/g, mmWord)
    .replace(/किमी\.?/g, kmWord)
    .replace(/\bapprox\.?(?=\s|,|$)/gi, aboutWord)
    .replace(/\be\.g\.,?\s*/gi, lang === 'mr' ? 'उदाहरणार्थ, ' : lang === 'hi' ? 'उदाहरण के लिए, ' : 'for example, ')
    .replace(/\bi\.e\.,?\s*/gi, lang === 'mr' ? 'म्हणजेच, ' : lang === 'hi' ? 'अर्थात, ' : 'that is, ')
    .replace(/\betc\.?(?=\s|,|$)/gi, lang === 'mr' ? 'इत्यादी' : lang === 'hi' ? 'आदि' : 'and so on')
    .replace(/\bvs\.?(?=\s|,|$)/gi, lang === 'mr' ? 'विरुद्ध' : lang === 'hi' ? 'बनाम' : 'versus')
    .replace(/\bspp\.(?=\s|,|$)/gi, lang === 'mr' ? 'प्रजाती' : lang === 'hi' ? 'प्रजातियाँ' : 'species')
    .replace(/\bsp\.(?=\s|,|$)/gi, lang === 'mr' ? 'प्रजाती' : lang === 'hi' ? 'प्रजाति' : 'species')
    .replace(/\bvar\.\s*/gi, lang === 'en' ? 'variety ' : 'प्रकार ')
    .replace(/\b(?:subsp|ssp)\.\s*/gi, lang === 'en' ? 'subspecies ' : 'उपप्रजाती ');

  // 5. Numeric and month ranges without units ("10-25", "October–December")
  out = out
    .replace(new RegExp(`${NUM}\\s*[–—-]\\s*${NUM}`, 'g'), `$1 ${toWord} $2`)
    .replace(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s*[–—-]\s*(January|February|March|April|May|June|July|August|September|October|November|December)\b/gi,
      `$1 ${toWord} $2`
    );

  // 6. Symbols -> natural spoken words
  out = out
    .replace(/\s*&\s*/g, ` ${andWord} `)
    .replace(/\s*\+\s*/g, ` ${andWord} `)
    .replace(/[≈~]\s*/g, `${aboutWord} `)
    .replace(/≤\s*/g, lang === 'mr' ? 'जास्तीत जास्त ' : lang === 'hi' ? 'अधिकतम ' : 'up to ')
    .replace(/≥\s*/g, lang === 'mr' ? 'किमान ' : lang === 'hi' ? 'कम से कम ' : 'at least ')
    .replace(/\s*=\s*/g, lang === 'mr' ? ', म्हणजेच ' : lang === 'hi' ? ', यानी ' : ', equal to ')
    .replace(/([^\s,;:.!?।/]+)\s*\/\s*([^\s,;:.!?।/]+)/g, `$1 ${orWord} $2`)
    .replace(/\s*\/\s*/g, ', ');

  return out;
}

/**
 * Formats a single paragraph for smooth, natural, documentary-grade TTS delivery.
 */
function formatSingleParagraphForNarration(
  rawPara: string,
  lang: Language,
  applyOfflinePhonetics: boolean,
  insertBinomialPause: boolean,
  speciesTitle?: string
): string {
  let text = stripMarkdownAndNoise(rawPara)
    .replace(/[\r\n]+/g, ' ')
    .trim();

  if (!text) return '';

  // Strip botanical taxonomic author citations right after binomials (e.g. "Madhuca longifolia (J.Konig) J.F.Macbr." -> "Madhuca longifolia")
  text = text.replace(
    /\b([A-Z][a-z]{3,}\s+[a-z][a-z-]{3,})(?:\s*\([A-Za-z.\s&'-]{1,24}\))?(?:\s+(?:ex\s+)?(?:(?:[A-Z]\.){1,3}\s*[A-Z][a-z]{1,12}\.?|[A-Z][a-z]{0,5}\.|Linn\.?|Roxb\.?|DC\.?|Willd\.?|Retz\.?|Pers\.?|Benth\.?|Hook\.?f\.?|Wall\.?|Lam\.?|Desf\.?|Stapf|Kuntze))+/g,
    '$1'
  );

  // Remove dangling empty parentheses and smooth informative parentheticals into comma pauses
  text = text
    .replace(/\(\s*\)/g, ' ')
    .replace(/\(\s*/g, ', ')
    .replace(/\s*\)/g, ', ');

  // Expand units, ranges, and symbols per language
  text = expandUnitsAndSymbolsForLanguage(text, lang);

  // Convert visual separators & inline punctuation into calm spoken pauses
  text = text
    .replace(/\s*[•▪►▸‣◦★☆✓✔→←·|]\s*/g, ', ')
    .replace(/\s+[—–-]\s+/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*;\s*/g, ', ')
    .replace(/:\s+/g, ', ')
    .replace(/["'“”‘’]/g, '')
    .replace(/,\s*,+/g, ', ')
    .replace(/\.{2,}/g, '.')
    .replace(/।{2,}/g, '।')
    .replace(/,\s*([.!?।])/g, '$1')
    .replace(/([.!?।])\s*[.,;:]+/g, '$1')
    .replace(/\s+([.,!?।])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Format embedded Latin scientific binomials smoothly (Devanagari phonetics for mr/hi TTS, clean Latin for en)
  if (insertBinomialPause || applyOfflinePhonetics) {
    text = formatEmbeddedBinomialsForSpeech(text, lang, applyOfflinePhonetics);
  }

  // Hindi Poorna Viram normalization so hi-IN TTS applies natural falling intonation
  if (lang === 'hi') {
    text = text.replace(/([\u0900-\u097F])\.(?=\s|$)/g, '$1।');
  }

  // Remove stray leading/trailing punctuation
  text = text
    .replace(/^[,;:\-–—\s]+/, '')
    .replace(/[,;:\-–—\s]+$/, '')
    .replace(/,\s*,+/g, ', ')
    .replace(/,\s*([.!?।])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Deduplicate repeated words, clauses, and echoed species titles
  text = deduplicateNarrationBuffer(text);

  // Prevent accidental repeated opening species title if provided
  if (speciesTitle && text) {
    const cleanTitle = speciesTitle.trim();
    if (cleanTitle.length >= 2) {
      const escaped = cleanTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const dupTitleRe = new RegExp(`^(${escaped})[.,।:\\s]+\\1\\b`, 'i');
      text = text.replace(dupTitleRe, '$1');
    }
  }

  // Ensure graceful final cadence punctuation
  if (text && !/[.!?।]$/.test(text)) {
    text += lang === 'hi' ? '।' : '.';
  }

  return text;
}

/**
 * Primary TTS Pre-Processing Pipeline:
 * Sanitizes raw UI/botanical/AI text into clean, deduplicated, naturally paced paragraphs
 * ready for either locked Kore AI audio synthesis or offline device/WebView TTS.
 */
export function formatTextForNarration(
  rawText: string,
  language: Language,
  options?: NarrationFormatOptions
): string {
  const applyOfflinePhonetics = options?.applyOfflinePhonetics ?? true;
  const insertBinomialPause = options?.insertBinomialPause ?? true;

  if (options?.isBotanicalName) {
    return formatBotanicalNameForNarration(rawText, applyOfflinePhonetics);
  }

  const raw = String(rawText || '').trim();
  if (!raw) return '';

  // Preserve intentional paragraph breaks (blank lines) so narration breathes between topics
  const rawParagraphs = raw
    .split(/\r?\n\s*\r?\n+/)
    .map((p) =>
      formatSingleParagraphForNarration(
        p,
        language,
        applyOfflinePhonetics,
        insertBinomialPause,
        options?.speciesTitle
      )
    )
    .filter(Boolean);

  if (rawParagraphs.length === 0) return '';

  // Deduplicate consecutive identical paragraphs across the whole narration buffer
  const uniqueParagraphs: string[] = [];
  let prevNorm = '';
  for (const para of rawParagraphs) {
    const norm = para
      .toLowerCase()
      .replace(/[^a-z\u0900-\u097f0-9]+/g, ' ')
      .trim();
    if (!norm || norm === prevNorm) continue;
    uniqueParagraphs.push(para);
    prevNorm = norm;
  }

  return uniqueParagraphs.join('\n\n');
}
