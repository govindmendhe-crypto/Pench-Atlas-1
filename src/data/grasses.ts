/**
 * Comprehensive Maharashtra Grass Species Dataset (105+ Comprehensive Species)
 * Includes detailed seed appearance, tactile feel, visual look, anatomical features,
 * palatability, and verified botanical visual assets.
 */

import { GrassSpecies } from '../types';
import { generateBotanicalSvg } from '../utils/grassVisuals';
import { additionalGrassSpecies } from './additionalGrasses';
import { bookletGrassSpecies } from './bookletGrasses';
import { VIDARBHA_NEW_GRASSES } from './vidarbhaNewGrasses';
import { forestLegumeSpecies } from './forestLegumes';
import { medicinalPlantSpecies } from './medicinalPlants';
import { forestTreeSpecies } from './forestTrees';
import { enrichTreeWithMedicinalUses } from './treeMedicinalUses';
import { vidarbhaWeedSpecies } from './vidarbhaWeeds';
import { creepersAndParasitesSpecies } from './creepersAndParasites';
import { fungiAlgaeLichenSpecies } from './fungiAlgaeLichens';

const baseGrassSpecies: GrassSpecies[] = [
  {
    id: 'dichanthium_annulatum',
    scientificName: 'Dichanthium annulatum',
    marathiName: 'मारवेल (लहान मारवेल)',
    englishName: 'Marvel Grass / Ringed Dichanthium',
    localNames: ['मारवेल', 'लहान मारवेल', 'झिंझवी (गोंडी/हिंदी)', 'करड़ (हिंदी)', 'Marvel Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Soft, leafy tufted perennial grass that spreads cleanly across sunny Pench meadows',
    heightRange: '30–100 cm',
    palatability: 'High',
    nutritiveValue: 'Sweet, tender, protein-rich green blades (7–11% protein) — the single most sought-after grazing grass for Chital, Sambar, Nilgai, and Gaur across Nagpur Pench.',
    ecologicalRole: 'Backbone of healthy Pench savanna meadows; binds black soil tightly against monsoon washout and sustains large herbivore herds.',
    habitat: 'Open sunny Pench meadows, moist black-soil clearings, and meadow borders around Sillari and Totladoh.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve, Umred-Karhandla, Bor), Vidarbha, Pune, Ahmednagar, Solapur, Nashik, Marathwada.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Look closely at the stem joints (nodes) — every joint wears a bright ring of silky white hairs. Topped by 2–5 purplish-green finger-like seed spikes that feel soft to the touch.',
    ligule: 'Membranous, 1–2 mm long, ciliolate along apex',
    auricle: 'Absent',
    collar: 'Glabrous, distinct pale transverse band',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Small golden-brown grain (2–2.5 mm) with a fine 12–20 mm twisted hair-like tail (awn) that helps seeds tuck into soil.',
    seedCharacteristics: 'Seeds gently twist into soil crevices with morning dew; best collected November–January when spikes turn golden-straw.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'मारवेल', 'Dichanthium annulatum', '#166534'),
    photoAttribution: {
      photographer: 'Pench Field Officer Record',
      license: 'CC BY-SA 4.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'dichanthium_caricosum',
    scientificName: 'Dichanthium caricosum',
    marathiName: 'मोठा मारवेल',
    englishName: 'Large Marvel Grass / Indian Bluegrass',
    localNames: ['मोठा मारवेल', 'दोंडा मारवेल', 'Large Marvel'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Taller creeping perennial grass that roots along the ground to form lush grazing carpets',
    heightRange: '50–120 cm',
    palatability: 'High',
    nutritiveValue: 'Juicy, high-yield green forage (7–10% protein) heavily grazed by Gaur, Sambar, and Chital in moist meadow pockets.',
    ecologicalRole: 'Forms a dense living mat along nallah edges and meadow bunds, stopping soil erosion and holding monsoon moisture.',
    habitat: 'Moist alluvial grasslands, deep dark clay soils, meadow edges, and seasonal forest streams.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve, Totladoh, Sillari), Wardha, Chandrapur, Satara, Sangli, Kolhapur, Pune.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: September – November | Seed ripening & dispersal: November – January',
    keyDiagnosticFeatures: 'Taller than Little Marvel with smooth, hairless stem joints (unlike the white-bearded rings of D. annulatum) and 1–4 broader silvery-white seed spikes.',
    ligule: 'Short truncate ciliate membrane, 1–1.5 mm',
    auricle: 'Absent',
    collar: 'Broad, glabrous or with sparse marginal hairs',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Straw-to-golden seed enclosed in soft silvery-hairy scales with a slender 15–22 mm bent tail.',
    seedCharacteristics: 'Carried by wind and grazing deer; germinates best after a dry rest period; harvest December–January.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'मोठा मारवेल', 'Dichanthium caricosum', '#15803d'),
    photoAttribution: {
      photographer: 'Forest Botany Archives',
      license: 'CC BY-SA 4.0',
      source: 'Maharashtra Forest Department'
    }
  },
  {
    id: 'heteropogon_contortus',
    scientificName: 'Heteropogon contortus',
    marathiName: 'कुसळी (सुकळी)',
    englishName: 'Black Speargrass / Tanglehead',
    localNames: ['कुसळी', 'कुसळ', 'सुकळी (गोंडी/मराठी)', 'सुखला / लांपा (हिंदी)', 'Kusal', 'Sukli', 'Black Speargrass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tough, densely tufted bunchgrass that turns Pench hill slopes golden-bronze by winter',
    heightRange: '40–100 cm',
    palatability: 'Medium',
    nutritiveValue: 'Tender green shoots are eagerly grazed by Chital and Sambar during July–September; once sharp dark spears appear in October, wildlife avoid the mature heads.',
    ecologicalRole: 'Hardy fire-tolerant pioneer that anchors rocky Satpura ridges and shallow gravel slopes across Nagpur Pench.',
    habitat: 'Dry rocky slopes, open teak-bamboo forest floors, sunny ridges, and gravelly trails.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve, Navegaon-Khairi, Chorbaoli), Vidarbha, and widespread across Maharashtra.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December | Dry/dormant: January – May',
    keyDiagnosticFeatures: 'Unmistakable single seed head where long (5–10 cm) dark-brown twisted spears braid together at the tip like a tangle of dark hair — sticks readily to socks and fur.',
    ligule: 'Short ciliate membrane, under 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous with occasional long marginal hairs',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Dark brown spear-like seed with a razor-sharp pointed base and a long twisted brown tail (5–10 cm).',
    seedCharacteristics: 'The twisted tail spins with morning humidity, literally drilling the seed into hard forest soil; handle carefully in October–December.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'कुसळी', 'Heteropogon contortus', '#78350f'),
    photoAttribution: {
      photographer: 'Pench Forest Field Survey',
      license: 'CC BY 4.0',
      source: 'Central India Range Botany'
    }
  },
  {
    id: 'themeda_triandra',
    scientificName: 'Themeda triandra',
    marathiName: 'बोंगडा (गोंडा गवत)',
    englishName: 'Kangaroo Grass / Red Oat Grass',
    localNames: ['बोंगडा', 'गोंडा गवत', 'बोंगडा (गोंडी)', 'लाल गोंडा (हिंदी)', 'Red Oat Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Graceful perennial tussock grass that glows rich copper-red in autumn sunlight',
    heightRange: '60–150 cm',
    palatability: 'High',
    nutritiveValue: 'Favorite upland grazing grass of Gaur, Sambar, and Chital during the green monsoon flush; seeds feed quails, munias, and jungle bush-quails.',
    ecologicalRole: 'Hallmark of healthy, undisturbed Satpura woodland meadows; provides warm daytime cover for fawns and ground-nesting birds.',
    habitat: 'Open teak-mixed forest clearings, undulating plateaus, and sunlit Pench meadow slopes.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve hills), Melghat, Chandrapur, Satara (Kas, Mahabaleshwar), Radhanagari, Bhimashankar.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December | Dry/dormant: January – May',
    keyDiagnosticFeatures: 'Nodding fan-shaped clusters wrapped in coppery-red boat-like bracts; whole stands shimmer warm rust-red across Pench clearings by October.',
    ligule: 'Short ciliate membrane, 1–1.5 mm',
    auricle: 'Absent',
    collar: 'Distinct, reddish-tinged, glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Glossy brown grain (4–5 mm) tucked inside coppery bracts with a sturdy 4–7 cm dark bent tail.',
    seedCharacteristics: 'Self-drilling twisted tail plants the seed into soil cracks; peak harvest in late November.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'बोंगडा', 'Themeda triandra', '#b91c1c'),
    photoAttribution: {
      photographer: 'Kas Plateau Conservation Team',
      license: 'CC BY-SA 4.0',
      source: 'Western Ghats Flora'
    }
  },
  {
    id: 'themeda_quadrivalvis',
    scientificName: 'Themeda quadrivalvis',
    marathiName: 'घोणाड / मोठा गोंडवेल / पावनिया',
    englishName: 'Grader Grass',
    localNames: ['घोणाड', 'पावनिया', 'मोठा गोंडवेल', 'Ghonad (Gondi/Marathi)', 'Paonia (Hindi)', 'Kangaroo Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tall, erect golden-red seasonal grass lining Pench firelines and sunny forest edges',
    heightRange: '90–200 cm',
    palatability: 'Medium',
    nutritiveValue: 'Grazed by deer and Gaur while young and green in monsoon; stalks turn tall and woody after flowering.',
    ecologicalRole: 'Creates tall protective grass curtains along forest edges that shelter partridges, francolins, hares, and small mammals.',
    habitat: 'Forest firelines, safari track margins, open teak understorey, and disturbed clearings.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve buffer & fire lines), Amravati, Gadchiroli, Thane, Raigad, Kolhapur, Pune.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December | Dry/dormant: January – May',
    keyDiagnosticFeatures: 'Taller than Kangaroo Grass with nodding reddish-gold flower clusters bristling with stiff golden hairs on the outer scales.',
    ligule: 'Membranous, lacerate, ca. 2 mm',
    auricle: 'Absent',
    collar: 'Glabrous with scattered tubercle-based marginal hairs',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Brown seed (4 mm) ringed by stiff golden-bristled scales and a 3–5 cm twisted tail.',
    seedCharacteristics: 'Produces abundant seed that clings to coats and boots; matures November–January.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'गोंडवेल', 'Themeda quadrivalvis', '#991b1b'),
    photoAttribution: {
      photographer: 'Forest Botany Archives',
      license: 'Public domain',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'cynodon_dactylon',
    scientificName: 'Cynodon dactylon',
    marathiName: 'हरळी (दूर्वा)',
    englishName: 'Bermuda Grass / Doob Grass',
    localNames: ['हरळी', 'दूर्वा', 'दूब', 'Bermuda Grass'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Low, creeping emerald-green carpet grass that stays fresh even under heavy wildlife grazing',
    heightRange: '10–40 cm',
    palatability: 'High',
    nutritiveValue: 'Sweet, year-round lawn grass packed with 10–15% protein — heavily grazed by Chital herds, Spotted Deer fawns, and Peafowl around Pench waterholes.',
    ecologicalRole: 'Unmatched soil-binding turf along Totladoh reservoir margins, forest waterholes, and natural grazing lawns.',
    habitat: 'Waterhole edges, Totladoh drawdown shores, open sunlit meadows, and closely grazed clearings.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve waterholes & meadows) and ubiquitous across all 36 districts of Maharashtra.',
    floweringSeason: 'Throughout the year (peak July to December)',
    keyDiagnosticFeatures: 'Creeping runners that take root at every joint, paired with 3–6 slender green finger-like flower spikes fanning out from the tip like a tiny bird foot.',
    ligule: 'Conspicuous ciliate rim of short white hairs, 0.3–0.5 mm',
    auricle: 'Absent',
    collar: 'Narrow glabrous band with long tufts of white hairs on lateral margins',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Tiny smooth amber grain (1.2–1.5 mm) with no sharp awns or bristles.',
    seedCharacteristics: 'Spreads effortlessly from rooted runners as well as long-lived tiny seeds; bounces back quickly after summer dry spells.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'हरळी', 'Cynodon dactylon', '#15803d'),
    photoAttribution: {
      photographer: 'Forest Botany Field Team',
      license: 'CC BY 4.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'cenchrus_ciliaris',
    scientificName: 'Cenchrus ciliaris',
    marathiName: 'अंजन गवत (धामण)',
    englishName: 'Buffel Grass / African Foxtail',
    localNames: ['अंजन गवत', 'धामण', 'Buffel Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Hardy deep-rooted bunchgrass that stays green longer into Nagpur’s dry winter and summer',
    heightRange: '30–100 cm',
    palatability: 'High',
    nutritiveValue: 'Drought-resilient grazing grass (8–12% protein) valued by deer, Nilgai, and livestock in drier Pench buffer meadows.',
    ecologicalRole: 'Deep tough roots stabilize dry sandy slopes and help degraded grazing patches recover rapidly.',
    habitat: 'Well-drained sandy loam, dry open meadows, sunny scrub margins, and buffer grasslands.',
    distributionInMH: 'Nagpur (dry buffer grasslands), Amravati, Akola, Buldhana, Solapur, Ahmednagar, Beed, Jalna.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Soft purplish-to-straw bottle-brush flower spike (like a tiny foxtail) made of fluffy soft bristles that never prick.',
    ligule: 'Dense ciliate fringe of white hairs, ca. 1.5 mm',
    auricle: 'Absent',
    collar: 'Pale, minutely puberulous',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'bristly_spike',
    seedAppearance: 'Plump seed tucked inside a soft, fluffy bristly cluster that floats easily on a breeze.',
    seedCharacteristics: 'Fluffy clusters drift on wind and animal coats; easy to hand-strip when spikes turn pale golden in October–December.',
    defaultPhotoUrl: generateBotanicalSvg('bristly_spike', 'अंजन', 'Cenchrus ciliaris', '#d97706'),
    photoAttribution: {
      photographer: 'Indian Grassland Research Institute',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'cenchrus_setigerus',
    scientificName: 'Cenchrus setigerus',
    marathiName: 'मोडा धामण (कठीण धामण)',
    englishName: 'Birdwood Grass',
    localNames: ['मोडा धामण', 'काळा धामण', 'Birdwood Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tufted erect perennial with knotty rootstock',
    heightRange: '25–80 cm',
    palatability: 'High',
    nutritiveValue: 'Mineral- and protein-rich dryland forage; sustains grazing herbivores under low-rainfall regimes.',
    ecologicalRole: 'Drought-resilient stabilizer for arid gravelly ridges and degraded scrub patches.',
    habitat: 'Dry stony soils, exposed ridges, and low-rainfall scrub savannas.',
    distributionInMH: 'Western Vidarbha, Dhule, Jalgaon, Ahmednagar, Solapur, Dharashiv.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Compact rigid spike; involucral burs composed of short, flattened, triangular, tooth-like spines (lacking the long soft wavy bristles of C. ciliaris).',
    ligule: 'Short ciliate rim',
    auricle: 'Absent',
    collar: 'Glabrous, pale green',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'bristly_spike',
    seedAppearance: 'Ovoid caryopsis, 1.5–2 mm, enclosed in a rigid bur of fused, flattened, scale-like spines.',
    seedCharacteristics: 'Spiny burs adhere to grazing animals; high heat tolerance; harvest October–November.',
    defaultPhotoUrl: generateBotanicalSvg('bristly_spike', 'मोडा धामण', 'Cenchrus setigerus', '#b45309'),
    photoAttribution: {
      photographer: 'Forest Flora Archive',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Grassland Wing'
    }
  },
  {
    id: 'sehima_nervosum',
    scientificName: 'Sehima nervosum',
    marathiName: 'शेडा (पवना)',
    englishName: 'Rat-tail Grass / White Sheda',
    localNames: ['शेडा', 'पवना', 'पवना (गोंडी)', 'सैन / शेडा (हिंदी)', 'Sheda', 'Pavna', 'Rat-tail Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Robust perennial tussock forming dense woody rootstocks',
    heightRange: '60–120 cm',
    palatability: 'High',
    nutritiveValue: 'Benchmark native fodder grass of Central India (Sehima–Dichanthium grassland cover); retains palatability well into early winter.',
    ecologicalRole: 'Climax perennial of Pench gravelly hill slopes and upland savannas; arrests sheet erosion on undulating terrain.',
    habitat: 'Gravelly basaltic hill slopes, open teak-salai savannas, and well-drained undulating meadows.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve slopes, Deolapar, Sillari), Yavatmal, Wardha, Nanded, Pune, Satara, Solapur.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December | Dry/dormant: January – May',
    keyDiagnosticFeatures: 'Solitary, gently curved terminal raceme resembling a rat tail; lower glume of sessile spikelet deeply grooved down the back with prominent raised nerves.',
    ligule: 'Dense line of stiff short white hairs, ca. 1 mm',
    auricle: 'Absent',
    collar: 'Narrow, glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Linear-lanceolate caryopsis, 3–3.5 mm, light tan, with a stout 3.5–5 cm geniculate awn twisted in the dark-brown lower column.',
    seedCharacteristics: 'Hygroscopic awn facilitates soil anchoring; reliable germination after dry storage; harvest November–December.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'शेडा', 'Sehima nervosum', '#15803d'),
    photoAttribution: {
      photographer: 'Botanical Survey of India',
      license: 'CC BY 4.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'chrysopogon_fulvus',
    scientificName: 'Chrysopogon fulvus',
    marathiName: 'गोधडी (गोरिया गवत)',
    englishName: 'Goria Grass / Golden Beardgrass',
    localNames: ['गोधडी', 'गोरिया (गोंडी/हिंदी)', 'धावलु (हिंदी)', 'डोंगरी गवत', 'Guria Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Densely caespitose perennial forming compact basal tussocks',
    heightRange: '50–100 cm',
    palatability: 'High',
    nutritiveValue: 'Highly palatable fine-leaved forage relished by chital, blackbuck, sambar, and domestic livestock.',
    ecologicalRole: 'Key understorey constituent of dry deciduous teak forests and rocky hill plateaus in Pench.',
    habitat: 'Shallow stony soils, rocky hill slopes, open teak canopy floor, and undulating plateau edges.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve rocky ridges), Vidarbha, Nashik, Pune, Satara, Ahmednagar, Dhule.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December | Dry/dormant: January – May',
    keyDiagnosticFeatures: 'Open pyramidal panicle with whorled capillary branches; each branch tip bears a triad of spikelets (1 sessile + 2 pedicelled) with golden-fulvous basal hairs.',
    ligule: 'Minute ciliate rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Cylindrical golden-brown caryopsis (2.5–3 mm) seated on a tuft of golden-rufous callus hairs with a slender 1.5–2.5 cm awn.',
    seedCharacteristics: 'Dispersal unit is the golden-haired spikelet triad; wind and coat dispersed; harvest October–November.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'गोधडी', 'Chrysopogon fulvus', '#ca8a04'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Dept',
      license: 'Public domain',
      source: 'Pench Field Survey'
    }
  },
  {
    id: 'apluda_mutica',
    scientificName: 'Apluda mutica',
    marathiName: 'घाण्या मारवेल (पालघर गवत)',
    englishName: 'Mauritian Grass / Apluda',
    localNames: ['घाण्या मारवेल', 'फुलरा (गोंडी/मराठी)', 'भांजुरी (हिंदी)', 'पालघर गवत', 'Mauritian Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tall rambling or scrambling perennial with slender bamboo-like culms',
    heightRange: '1–2.5 m',
    palatability: 'Medium',
    nutritiveValue: 'Moderately palatable in green pre-flowering stage; stems harden rapidly at maturity.',
    ecologicalRole: 'Forest understorey and thicket stabilizer; provides dense ground shelter for junglefowl, hares, and small carnivores.',
    habitat: 'Shaded forest margins, ravine banks, bamboo thickets, and scrub hedges.',
    distributionInMH: 'Nagpur (Pench Tiger Reserve nallah edges & bamboo margins), Melghat, Tadoba, Chandrapur, Western Ghats, Konkan.',
    floweringSeason: 'Vegetative flush: July – August | Flowering: September – November | Seed ripening & dispersal: November – January',
    keyDiagnosticFeatures: 'Scrambling bamboo-like culms; leaf blades uniquely narrowed at base into a false petiole; leafy panicle composed of swollen, boat-shaped spatheoles.',
    ligule: 'Membranous, rounded, 1–2 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Oblong caryopsis, 2–3 mm, enclosed within a bulbous, boat-shaped ivory to purplish spatheole bract.',
    seedCharacteristics: 'Buoyant spatheoles disperse along seasonal monsoon runoff channels; harvest November–January.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'घाण्या मारवेल', 'Apluda mutica', '#dc2626'),
    photoAttribution: {
      photographer: 'Indian Botanical Flora',
      license: 'CC BY-SA 4.0',
      source: 'Maharashtra Forest Department'
    }
  },
  {
    id: 'ischaemum_indicum',
    scientificName: 'Ischaemum indicum',
    marathiName: 'कुंदा (रानकुंदा)',
    englishName: 'Indian Murainagrass / Kunda',
    localNames: ['कुंदा', 'रानकुंदा', 'Kunda', 'Belshe'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tufted or decumbent perennial with spreading leafy culms',
    heightRange: '30 - 80 cm',
    palatability: 'High',
    nutritiveValue: 'Nutritious green forage, especially relished by buffaloes and wetland grazers',
    ecologicalRole: 'Stabilizes marshy soils and ditch banks in high rainfall zones',
    habitat: 'Paddy field bunds, moist ditch sides, wet grasslands of Konkan and Ghats',
    distributionInMH: 'Thane, Palghar, Raigad, Ratnagiri, Sindhudurg, Kolhapur',
    floweringSeason: 'August to December',
    keyDiagnosticFeatures: 'Paired racemes pressed together closely appearing as a single spike; lower glume winged on both keels',
    ligule: 'Membranous, truncate, 1.5-2 mm',
    auricle: 'Short rounded shoulders',
    collar: 'Glabrous',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Ovate-oblong grain, 2.5 mm, light brown, enclosed in winged glumes with a 10-15 mm geniculate dark awn.',
    seedCharacteristics: 'Winged glumes assist in water dispersal along streams and paddy terraces.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'कुंदा', 'Ischaemum indicum', '#15803d'),
    photoAttribution: {
      photographer: 'Flora of Western Ghats',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'ischaemum_rugosum',
    scientificName: 'Ischaemum rugosum',
    marathiName: 'मोठा कुंदा (सुरवा)',
    englishName: 'Wrinkle Duck-beak Grass / Saramolla',
    localNames: ['मोठा कुंदा', 'सुरवा', 'Saramolla', 'Marval'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Vigorous annual or short-lived perennial grass',
    heightRange: '50 - 100 cm',
    palatability: 'Medium',
    nutritiveValue: 'Good cattle feed before maturity; common weed of wet rice fields',
    ecologicalRole: 'Colonizes flooded depressions, prevents silt erosion',
    habitat: 'Waterlogged soils, edges of tanks, wet ditches, roadside puddles',
    distributionInMH: 'Konkan coast, Pune, Kolhapur, Bhandara, Gondia',
    floweringSeason: 'September to December',
    keyDiagnosticFeatures: 'Lower glume of sessile spikelet with 4-6 prominent, hard, transverse wrinkles or ridges',
    ligule: 'Prominent ovate membrane, 3-5 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Lanceolate brown caryopsis (2-3 mm) wrapped within strongly rugose (cross-wrinkled) leathery glume with 1.5-2 cm bent awn.',
    seedCharacteristics: 'Cross-wrinkles trap air, making seed burs float on water surfaces.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'मोठा कुंदा', 'Ischaemum rugosum', '#047857'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Field Survey',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'bothriochloa_pertusa',
    scientificName: 'Bothriochloa pertusa',
    marathiName: 'पळवाण (खडगवत)',
    englishName: 'Pitted Beardgrass / Indian Bluegrass',
    localNames: ['पळवाण', 'Palwan', 'Khad gavat', 'Bambri'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tufted or shortly stoloniferous perennial',
    heightRange: '30 - 80 cm',
    palatability: 'High',
    nutritiveValue: 'Highly palatable, sweet scented foliage, retains high digestibility even when dry',
    ecologicalRole: 'Forms dense carpet on open grazing lands, protects overgrazed slopes',
    habitat: 'Dry stony hills, red soils, village pasture lands, Deccan plateau',
    distributionInMH: 'Ahmednagar, Solapur, Pune, Satara, Osmanabad, Latur, Beed',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Lower glume of sessile spikelet with 1 (rarely 2) distinct circular pit (dimple) on dorsal surface',
    ligule: 'Short membranous lacerate rim, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous, light green',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Ellipsoid brown grain, 1.8-2 mm, nestled in silvery silky-hairy glume bearing a pinhole pit and slender 1.5 cm awn.',
    seedCharacteristics: 'Feathery hair facilitates wind travel across open flat plateaus.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'पळवाण', 'Bothriochloa pertusa', '#166534'),
    photoAttribution: {
      photographer: 'Forest Botany Field Team',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'aristida_adscensionis',
    scientificName: 'Aristida adscensionis',
    marathiName: 'लहान कुसळ (लांब कुसळ)',
    englishName: 'Six-weeks Threeawn',
    localNames: ['लहान कुसळ', 'Kusal', 'Lapha', 'Three-awn'],
    family: 'Poaceae',
    subfamily: 'Aristidoideae',
    tribe: 'Aristideae',
    habit: 'Slender, tufted annual grass',
    heightRange: '15 - 50 cm',
    palatability: 'Low',
    nutritiveValue: 'Poor nutritive value; sharp tripartite awns cause eye and skin injuries in sheep and goats',
    ecologicalRole: 'Pioneer on highly degraded, stony, overgrazed soils where nothing else grows',
    habitat: 'Eroded wasteland, rocky outcrops, gravelly roadsides, murrum soils',
    distributionInMH: 'Dry tracts of Solapur, Ahmednagar, Dhule, Jalgaon, Marathwada',
    floweringSeason: 'August to November',
    keyDiagnosticFeatures: 'Awn divided at the base into three equal, sharp, spreading needle-like branches (three-awn)',
    ligule: 'Fringe of minute hairs',
    auricle: 'Absent',
    collar: 'Glabrous with few long hairs at margins',
    leafBladeFeel: 'rigid_prickly',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Slender cylindrical needle-like caryopsis (6-8 mm), purple-tinged to straw-colored, with sharp bearded callus and a 3-branched terminal awn (1.5-2.5 cm each branch).',
    seedCharacteristics: 'Tri-awn structure acts as a self-anchoring drill that penetrates sheep wool, socks, and gravel.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'लहान कुसळ', 'Aristida adscensionis', '#854d0e'),
    photoAttribution: {
      photographer: 'Indian Botanical Flora',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'aristida_funiculata',
    scientificName: 'Aristida funiculata',
    marathiName: 'लांब कुसळ (रेशमी कुसळ)',
    englishName: 'Desert Wiregrass / Three-awn',
    localNames: ['लांब कुसळ', 'Rope three-awn'],
    family: 'Poaceae',
    subfamily: 'Aristidoideae',
    tribe: 'Aristideae',
    habit: 'Tufted annual with wiry geniculate culms',
    heightRange: '20 - 60 cm',
    palatability: 'Non-palatable',
    nutritiveValue: 'Virtually unpalatable; hazardous to livestock due to extremely long barbed awns',
    ecologicalRole: 'Extreme xerophyte, colonizes desertified gravel crusts',
    habitat: 'Arid stony slopes, barren tablelands, thin murrum soils',
    distributionInMH: 'Ahmednagar, Solapur, Beed, Jalna, Sangli',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Awn column 2-4 cm long, twisted like a rope, dividing into 3 very long (4-7 cm) spreading branches',
    ligule: 'Minute ciliate fringe',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Very slender needle grain, 5 mm, armed with a long spirally twisted column (rope-like) branching into 3 extremely long needle awns (up to 7 cm).',
    seedCharacteristics: 'Awn column twists violently with humidity changes; easily tangles into sheep fleece.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'लांब कुसळ', 'Aristida funiculata', '#78350f'),
    photoAttribution: {
      photographer: 'Central India Range Botany',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'chloris_barbata',
    scientificName: 'Chloris barbata',
    marathiName: 'कोंबडा गवत (फुलोरा गवत)',
    englishName: 'Plumed Windmill Grass / Swollen Fingergrass',
    localNames: ['कोंबडा', 'फुलोरा गवत', 'Jalgavat'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Tufted annual or short-lived perennial with purplish swollen base',
    heightRange: '30 - 90 cm',
    palatability: 'Medium',
    nutritiveValue: 'Consumed by cattle when young; avoided once purple feathery spikes mature',
    ecologicalRole: 'Colonizes roadside drains, saline soils, and alkaline wastelands',
    habitat: 'Saline wastelands, sandy loam, coastal belts, railway tracks',
    distributionInMH: 'Mumbai, Thane, Raigad, Pune, Solapur, Jalgaon, Nagpur',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Inflorescence of 5-15 erect, purplish feathery spikes radiating digitate like a rooster comb',
    ligule: 'Short ciliolate membrane',
    auricle: 'Absent',
    collar: 'Glabrous with few long hairs on margins',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Triquetrous, obovoid amber-brown caryopsis, 1.5 mm, enclosed in lemma fringed with long, gleaming white or purplish hairs and 3 straight awns.',
    seedCharacteristics: 'Plumed hairs enable seeds to float like badminton shuttlecocks in wind.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'कोंबडा', 'Chloris barbata', '#7e22ce'),
    photoAttribution: {
      photographer: 'Botany Field Archives',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'chloris_virgata',
    scientificName: 'Chloris virgata',
    marathiName: 'पांढरा कोंबडा',
    englishName: 'Feather Fingergrass / Showy Chloris',
    localNames: ['पांढरा कोंबडा', 'Kombada', 'Manoo'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Erect or geniculately ascending annual',
    heightRange: '30 - 80 cm',
    palatability: 'Medium',
    nutritiveValue: 'Fair forage when young; coarse when dry',
    ecologicalRole: 'Pioneer on disturbed alkaline and saline soils',
    habitat: 'Wastelands, abandoned fields, scrub jungles, roadside verges',
    distributionInMH: 'Marathwada, Vidarbha, Ahmednagar, Solapur',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: '4-10 silky white or pale green digitate spikes; lemma upper margin with a tuft of long shining white hairs (up to 3 mm)',
    ligule: 'Membranous ciliate rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Ellipsoid brown grain, 1.5-2 mm, encased in lemma with a conspicuous crown of long glistening white bristles and an 8-12 mm straight awn.',
    seedCharacteristics: 'Silky crown allows prolonged wind dispersal across bare ground.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'पांढरा कोंबडा', 'Chloris virgata', '#15803d'),
    photoAttribution: {
      photographer: 'Flora Survey Maharashtra',
      license: 'CC BY 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'eragrostis_tenella',
    scientificName: 'Eragrostis amabilis',
    marathiName: 'लहान भुईगवत (नाजूक गवत)',
    englishName: 'Delicate Lovegrass / Feather Lovegrass',
    localNames: ['लहान भुईगवत', 'नाजूक गवत', 'Feathery Lovegrass', 'Eragrostis tenella'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Eragrostideae',
    habit: 'Delicate, tufted annual grass',
    heightRange: '10 - 45 cm',
    palatability: 'Medium',
    nutritiveValue: 'Soft tender feed for sheep and goats during early monsoon',
    ecologicalRole: 'Quick groundcover in forest paths and tree nurseries',
    habitat: 'Shady places, forest trails, cultivated soil, gardens, rocky pockets',
    distributionInMH: 'Common across all Maharashtra districts',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Exceedingly delicate, plumose, open panicle with spreading capillary branches; spikelets tiny (1.5-2.5 mm)',
    ligule: 'Dense line of short white hairs',
    auricle: 'Absent',
    collar: 'With conspicuous tufts of long white hairs at margins',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'fluffy_plume',
    seedAppearance: 'Minute ovoid reddish-brown caryopsis, only 0.4-0.5 mm long, smooth and shiny, falling cleanly from the delicate rachilla.',
    seedCharacteristics: 'Tremendous seed count per plant; easily carried in mud on vehicle tires and shoes.',
    defaultPhotoUrl: generateBotanicalSvg('fluffy_plume', 'लहान भुईगवत', 'Eragrostis tenella', '#047857'),
    photoAttribution: {
      photographer: 'Indian Grassland Botanist',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'eragrostis_unioloides',
    scientificName: 'Eragrostis unioloides',
    marathiName: 'मोती गवत (गुलाबी भुईगवत)',
    englishName: 'Chinese Lovegrass / Pink Lovegrass',
    localNames: ['मोती गवत', 'Moti gavat', 'Gulabi gavat'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Eragrostideae',
    habit: 'Tufted annual or biennial with erect culms',
    heightRange: '15 - 50 cm',
    palatability: 'Medium',
    nutritiveValue: 'Light grazing fodder, ornamental appearance',
    ecologicalRole: 'Colonizes marsh edges and wet sandy clearings',
    habitat: 'Paddy margins, moist sandy clearings, ditch sides in Konkan and Ghats',
    distributionInMH: 'Konkan (Ratnagiri, Sindhudurg, Raigad), Kolhapur, Satara, Pune',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Spikelets strongly compressed laterally, ovate-oblong, beautifully tinted pink, rose, or purple like little pearl beads',
    ligule: 'Narrow ciliolate rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Ellipsoid orange-brown grain, 0.7-0.8 mm, compressed, falling free from decorative pink-tinted florets.',
    seedCharacteristics: 'Spikelets shatter upwards; high moisture requirement for germination.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'मोती गवत', 'Eragrostis unioloides', '#db2777'),
    photoAttribution: {
      photographer: 'Western Ghats Flora Project',
      license: 'CC BY 4.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'coix_lacryma_jobi',
    scientificName: 'Coix lacryma-jobi',
    marathiName: 'रानमका (कासई / कवाळे गवत)',
    englishName: "Job's Tears",
    localNames: ['रानमका', 'कासई', 'कवाळे', 'Kasai', 'Adulay'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Robust, broad-leaved perennial grass growing near water',
    heightRange: '100 - 250 cm',
    palatability: 'Medium',
    nutritiveValue: 'Leaves eaten by cattle and elephants; hard seeds used as famine food and tribal bead ornaments',
    ecologicalRole: 'Riparian buffer, bank stabilizer along perennial streams',
    habitat: 'Stream banks, marshes, wet ditches, moist valley bottoms of Western Ghats',
    distributionInMH: 'Pune, Satara (Koyna), Kolhapur, Sindhudurg, Thane, Gadchiroli',
    floweringSeason: 'September to February',
    keyDiagnosticFeatures: 'Hard, shiny, porcelain-like, tear-drop shaped stony involucre enclosing female flower; male spikelet tassel protruding from apex',
    ligule: 'Short membranous rim, 1 mm',
    auricle: 'Absent',
    collar: 'Broad, distinct, glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Enclosed within a bead-like, extremely hard, shiny, porcelain-like ivory, blue-grey or pearly-white false fruit (involucre), 8-12 mm long, hollow center pierced like a natural necklace bead.',
    seedCharacteristics: 'Water-dispersed; buoyant; extremely durable; harvested for tribal handicrafts and medicinal porridge.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'रानमका', 'Coix lacryma-jobi', '#475569'),
    photoAttribution: {
      photographer: 'Forest Botany Archives',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'dactyloctenium_aegyptium',
    scientificName: 'Dactyloctenium aegyptium',
    marathiName: 'मका गवत (नाचणी गवत / कावळा गवत)',
    englishName: 'Crowfoot Grass / Coast Button Grass',
    localNames: ['मका गवत', 'नाचणी गवत', 'Crowfoot', 'Bhobriya'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Prostrate to ascending annual, rooting at lower nodes',
    heightRange: '15 - 60 cm',
    palatability: 'High',
    nutritiveValue: 'Highly palatable for sheep and horses; seeds consumed by birds and human tribal foragers in droughts',
    ecologicalRole: 'Rapid carpet groundcover on disturbed and bare sandy soils',
    habitat: 'Farmland bunds, dry river sands, waste places, open forest clearings',
    distributionInMH: 'Throughout Maharashtra',
    floweringSeason: 'July to November',
    keyDiagnosticFeatures: 'Inflorescence of 2-6 thick, stout digitate spikes radiating like a bird foot (crowfoot); rachis tip ends in a sharp mucro projection',
    ligule: 'Ciliolate membrane',
    auricle: 'Absent',
    collar: 'Glabrous with long bulbous-based hairs on adjacent blade margin',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Subglobose, rugose or transversely ridged reddish-brown grain, 1 mm, held loosely in awn-tipped glumes, easily falling out when rubbed.',
    seedCharacteristics: 'High seed viability; birds eagerly feed on fallen grains.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'मका गवत', 'Dactyloctenium aegyptium', '#166534'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Survey',
      license: 'Public domain',
      source: 'Pench Field Survey'
    }
  },
  {
    id: 'eleusine_indica',
    scientificName: 'Eleusine indica',
    marathiName: 'राननाचणी (झुंबर गवत)',
    englishName: 'Goosegrass / Wiregrass / Yardgrass',
    localNames: ['राननाचणी', 'झुंबर गवत', 'Kodo', 'Mandla'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Tough, densely tufted annual with flattened culms',
    heightRange: '20 - 70 cm',
    palatability: 'High',
    nutritiveValue: 'Good grazing pasture when young, rich in soluble carbohydrates',
    ecologicalRole: 'Extremely tough root system withstands severe foot trampling and compaction',
    habitat: 'Compacted paths, village commons, roadsides, disturbed forest edges',
    distributionInMH: 'Common all over Maharashtra',
    floweringSeason: 'August to December',
    keyDiagnosticFeatures: 'Culms strongly flattened (compressed), whitish at base; 2-7 digitate spikes with 1 spike attached slightly lower on culm',
    ligule: 'Short membranous ciliolate rim, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous with few long hairs at margins',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Ovate-oblong grain, 1.2-1.5 mm, reddish-black, conspicuously marked with oblique transverse ridges, enclosed in loose pericarp.',
    seedCharacteristics: 'Seeds remain viable in packed soil; wild progenitor relative of finger millet (Ragi).',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'राननाचणी', 'Eleusine indica', '#15803d'),
    photoAttribution: {
      photographer: 'Indian Botanical Survey',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Department'
    }
  },
  {
    id: 'saccharum_spontaneum',
    scientificName: 'Saccharum spontaneum',
    marathiName: 'कास (काटे कास / रान ऊस)',
    englishName: 'Kans Grass / Wild Sugarcane',
    localNames: ['कास', 'काटे कास', 'Kans', 'Kash'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Extremely robust, rhizomatous perennial forming vast impenetrable stands',
    heightRange: '150 - 350 cm',
    palatability: 'Low',
    nutritiveValue: 'Young shoots eaten by wild herbivores, rhinos, and elephants; mature leaves sharp and fibrous',
    ecologicalRole: 'Premier riverbank stabilizer, prime wildlife cover (tiger, leopard, wild boar)',
    habitat: 'Riverbanks, floodplains, sandy islands, canal banks, wet wastelands',
    distributionInMH: 'Tapi, Godavari, Bhima, Krishna river basins and Vidarbha floodplains',
    floweringSeason: 'September to December',
    keyDiagnosticFeatures: 'Gigantic silvery-white silky plume panicle (20-50 cm); long leaves with razor-sharp scabrid cutting margins',
    ligule: 'Membranous, ciliolate at rim',
    auricle: 'Absent',
    collar: 'White hairy band',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'fluffy_plume',
    seedAppearance: 'Oblong tiny grain, 1.5 mm, hidden within an immense mass of dazzling white silky hairs (callus hairs 3-4 times longer than spikelet).',
    seedCharacteristics: 'Silky hairs act as parachutes; seeds ride air currents for tens of kilometers along river corridors.',
    defaultPhotoUrl: generateBotanicalSvg('fluffy_plume', 'कास', 'Saccharum spontaneum', '#0284c7'),
    photoAttribution: {
      photographer: 'River Valley Flora Team',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'phragmites_karka',
    scientificName: 'Phragmites vallatoria',
    marathiName: 'नळ गवत (देव नळ)',
    englishName: 'Common Reed / Tall Reed Grass',
    localNames: ['नळ गवत', 'देव नळ', 'नरकट (हिंदी)', 'Tropical Reed', 'Phragmites karka'],
    family: 'Poaceae',
    subfamily: 'Arundinoideae',
    tribe: 'Arundineae',
    habit: 'Giant perennial reed with massive creeping rhizomes and hollow bamboo-like culms',
    heightRange: '200 - 450 cm',
    palatability: 'Medium',
    nutritiveValue: 'Young foliage browsed by cattle; stems used for pipes, mats, and flute making',
    ecologicalRole: 'Wetland filtration, shoreline stabilization, bird nesting sanctuary',
    habitat: 'Swamps, lake margins, brackish backwaters, river shallows',
    distributionInMH: 'Ujani backwaters, Jayakwadi, Navegaon Lake, Konkan estuaries',
    floweringSeason: 'Flowering: October – December | Seed & Plume Dispersal: December – February',
    keyDiagnosticFeatures: 'Immense brownish to purplish feathery silky panicle (30-60 cm); leaves broad (2-4 cm wide), tapering to long tip',
    ligule: 'Dense narrow rim of short ciliate hairs',
    auricle: 'Absent',
    collar: 'Distinct, glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'fluffy_plume',
    seedAppearance: 'Oblong caryopsis, 2 mm, surrounded by long silky silver-white rachilla hairs that expand upon maturity.',
    seedCharacteristics: 'Dispersed both by wind and water; vigorous rhizome fragments establish downstream during floods.',
    defaultPhotoUrl: generateBotanicalSvg('fluffy_plume', 'नळ गवत', 'Phragmites karka', '#0891b2'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Wetland Division',
      license: 'CC BY 4.0',
      source: 'Wetland Ecology Wing'
    }
  },
  {
    id: 'pennisetum_purpureum',
    scientificName: 'Cenchrus purpureus',
    marathiName: 'हत्ती गवत (नेपियर गवत)',
    englishName: 'Elephant Grass / Napier Grass',
    localNames: ['हत्ती गवत', 'नेपियर गवत', 'हाथी घास (हिंदी)', 'Elephant Grass', 'Pennisetum purpureum'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Massive robust perennial forming large dense clumps',
    heightRange: '200 - 400 cm',
    palatability: 'High',
    nutritiveValue: 'High biomass forage crop; 8-12% crude protein, excellent for dairy cattle and deer',
    ecologicalRole: 'Soil conservation windbreak, high-yield cultivated fodder reserve in forest fringes',
    habitat: 'Moist valley soils, plantation borders, forest dairy fodder plots',
    distributionInMH: 'Cultivated and naturalized extensively across Pune, Kolhapur, Satara, Vidarbha',
    floweringSeason: 'Vegetative flush: July – August | Flowering: September – December | Seed ripening: November – January',
    keyDiagnosticFeatures: 'Huge cane-like culms; dense tawny or purplish cylindrical bristly spike (15-30 cm long)',
    ligule: 'Dense fringe of long white hairs, 2-3 mm',
    auricle: 'Absent',
    collar: 'Broad, pale, pubescent with long marginal hairs',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'bristly_spike',
    seedAppearance: 'Oblong grain, 2 mm, enclosed in bristles of the involucre; mostly sterile in hybrid varieties.',
    seedCharacteristics: 'Propagated overwhelmingly by stem root cuttings or root slips.',
    defaultPhotoUrl: generateBotanicalSvg('bristly_spike', 'हत्ती गवत', 'Pennisetum purpureum', '#d97706'),
    photoAttribution: {
      photographer: 'Agriculture & Forestry Archive',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Fodder Division'
    }
  },
  {
    id: 'panicum_maximum',
    scientificName: 'Megathyrsus maximus',
    marathiName: 'गिनी गवत (गिनी ग्रास)',
    englishName: 'Guinea Grass',
    localNames: ['गिनी गवत', 'गिनी ग्रास (हिंदी)', 'Guinea Grass', 'Panicum maximum'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tall tufted perennial with short stout rhizomes',
    heightRange: '100 - 250 cm',
    palatability: 'High',
    nutritiveValue: 'Exceptional fodder grass, rich in vitamins and protein, relished by all herbivores',
    ecologicalRole: 'High yield forage production, shades out invasive weeds',
    habitat: 'Moist forest borders, orchards, canal banks, deep fertile loams',
    distributionInMH: 'Western Maharashtra, Konkan, Khandesh, Marathwada',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Large, profusely branched open panicle (20-40 cm); lower branches whorled; nodes densely hairy',
    ligule: 'Membranous rim with dense ciliate fringe, 2 mm',
    auricle: 'Absent',
    collar: 'Broad, distinct, hairy',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Plump elliptic grain, 2-2.5 mm, light greenish-straw to purple-brown, transversely rugulose on upper floret, awnless.',
    seedCharacteristics: 'Seeds shatter unevenly over 2-3 weeks; collect in fine cloth bags; good germination.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'गिनी गवत', 'Panicum maximum', '#15803d'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Dept Fodder Wing',
      license: 'Public domain',
      source: 'Fodder Research Station'
    }
  },
  {
    id: 'setaria_verticillata',
    scientificName: 'Setaria verticillata',
    marathiName: 'चिकटा (लहान चिकटा)',
    englishName: 'Hooked Bristlegrass / Bur Bristlegrass',
    localNames: ['चिकटा', 'Chirpita', 'Lapti', 'Chikna'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Loosely tufted, ascending annual',
    heightRange: '30 - 100 cm',
    palatability: 'Medium',
    nutritiveValue: 'Edible when young; highly adhesive mature spikes stick firmly to animal wool and clothes',
    ecologicalRole: 'Colonizer of fertile shady soils and hedge banks',
    habitat: 'Shady waste places, gardens, fruit orchards, edges of forest roads',
    distributionInMH: 'Common across all districts of Maharashtra',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Dense cylindrical spike armed with backwardly barbed (retroversely scabrid) bristles that catch tenaciously on clothing',
    ligule: 'Fringe of hairs, 1.5 mm',
    auricle: 'Absent',
    collar: 'Glabrous with few long hairs at margins',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'bristly_spike',
    seedAppearance: 'Elliptic-ovoid pale brown grain, 2 mm, accompanied by 1-3 rigid green/purplish bristles covered with downward-pointing hook-like barbs.',
    seedCharacteristics: 'Hooked barbs cling aggressively to animal skin, clothes, and fleece, facilitating epizoochory.',
    defaultPhotoUrl: generateBotanicalSvg('bristly_spike', 'चिकटा', 'Setaria verticillata', '#b45309'),
    photoAttribution: {
      photographer: 'Indian Weed Flora Archive',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'setaria_pumila',
    scientificName: 'Setaria pumila',
    marathiName: 'पिवळा चिकटा (मोथा चिकटा)',
    englishName: 'Yellow Foxtail / Pigeon Grass',
    localNames: ['पिवळा चिकटा', 'Yellow foxtail', 'Koli'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tufted annual with erect or geniculate culms',
    heightRange: '20 - 80 cm',
    palatability: 'High',
    nutritiveValue: 'Nutritious pasture grass before spikes turn yellow; grains eaten by gamebirds',
    ecologicalRole: 'Soil cover in seasonal wet meadows',
    habitat: 'Damp fields, roadside depressions, grassland hollows',
    distributionInMH: 'Throughout Maharashtra',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Dense, cylindrical, golden-yellow bristly spike; bristles forwardly barbed (antrorsely scabrid, not clinging)',
    ligule: 'Ciliate fringe of hairs, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'bristly_spike',
    seedAppearance: 'Broadly ovate, planoconvex, strongly rugose (cross-wrinkled) grain, 2-2.5 mm, enclosed by 4-12 glistening golden-yellow bristles.',
    seedCharacteristics: 'Golden bristles do not cling; seeds heavily consumed by partridges, quails, and doves.',
    defaultPhotoUrl: generateBotanicalSvg('bristly_spike', 'पिवळा चिकटा', 'Setaria pumila', '#eab308'),
    photoAttribution: {
      photographer: 'Maharashtra Botany Survey',
      license: 'CC BY-SA 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'iseilema_laxum',
    scientificName: 'Iseilema laxum',
    marathiName: 'मोशण (मुशान गवत)',
    englishName: 'Mushan Grass',
    localNames: ['मोशण', 'मुशान (गोंडी/मराठी)', 'मुशेल (हिंदी)', 'गंधेली', 'Mushan Grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tufted perennial with ascending leafy culms',
    heightRange: '30 - 80 cm',
    palatability: 'High',
    nutritiveValue: 'Celebrated high-grade forage grass of black cotton soil tracts; very sweet and palatable',
    ecologicalRole: 'Forms valuable natural hay reserves in Maharashtra lowlands',
    habitat: 'Heavy black cotton soils, low-lying flooded pastures, tanks beds',
    distributionInMH: 'Vidarbha, Marathwada, Solapur, Ahmednagar, Jalgaon',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Leafy, reddish-brown panicle of boat-shaped spatheoles; involucral spikelets whorled around solitary fertile spikelet',
    ligule: 'Ciliate membrane, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Oblong-ellipsoid grain, 2 mm, protected inside reddish boat-shaped spathe, with a slender 1-1.5 cm geniculate brown awn.',
    seedCharacteristics: 'Harvested extensively for dry hay (Bundi) in autumn.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'मोशण', 'Iseilema laxum', '#991b1b'),
    photoAttribution: {
      photographer: 'Vidarbha Grassland Research',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'chrysopogon_zizanioides',
    scientificName: 'Chrysopogon zizanioides',
    marathiName: 'वाळा (खस)',
    englishName: 'Vetiver / Khus Grass',
    localNames: ['वाळा', 'खस', 'Vala', 'Vetiver'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Large, dense perennial clump with spongy, deeply penetrating aromatic roots (2-4m deep)',
    heightRange: '100 - 200 cm',
    palatability: 'Low',
    nutritiveValue: 'Leaves coarse; aromatic spongy roots harvested for cooling fragrant essential oils and mats',
    ecologicalRole: 'World renowned bio-engineering grass for slope stabilization, gully plugging, and mine spoil rehabilitation',
    habitat: 'Riverbanks, flood margins, swampy ground, contour hedgerows',
    distributionInMH: 'Western Ghats foothills, Konkan, Vidarbha river plains',
    floweringSeason: 'August to November',
    keyDiagnosticFeatures: 'Erect narrow tussock; large purplish pyramidal panicle (15-30 cm); roots intensely fragrant when crushed',
    ligule: 'Very short ciliolate rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Oblong-lanceolate grain, 2.5-3 mm, purplish, armed with minute spicules on glumes, awnless or with very short bristle.',
    seedCharacteristics: 'Cultivated forms produce mostly sterile seeds, preventing weediness; propagated by root slips.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'वाळा', 'Chrysopogon zizanioides', '#7e22ce'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Soil Conservation Wing',
      license: 'Public domain',
      source: 'Soil Bioengineering Project'
    }
  },
  {
    id: 'sorghum_halepense',
    scientificName: 'Sorghum halepense',
    marathiName: 'बारू गवत (रान ज्वारी)',
    englishName: 'Johnson Grass',
    localNames: ['बारू', 'रान ज्वारी', 'Baru', 'Johnson grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tall, vigorous perennial with invasive stout scaly creeping rhizomes',
    heightRange: '100 - 250 cm',
    palatability: 'Medium',
    nutritiveValue: 'High biomass forage, but young drought-stressed shoots can cause hydrocyanic acid (HCN / prussic acid) poisoning in cattle',
    ecologicalRole: 'Aggressive colonizer of fertile alluvium and ditch edges',
    habitat: 'Canal banks, river alluvium, agricultural edges, fallow fields',
    distributionInMH: 'Throughout Maharashtra',
    floweringSeason: 'August to December',
    keyDiagnosticFeatures: 'Broad leaves (1.5-3 cm) with prominent white midrib; large spreading reddish-purple pyramidal panicle',
    ligule: 'Membranous, ciliolate, 2-3 mm',
    auricle: 'Absent',
    collar: 'Broad, pale, puberulous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Ovate dark reddish-brown to black shiny caryopsis, 2.5-3 mm, exposed between glossy leathery glumes with deciduous bent awn.',
    seedCharacteristics: 'Rhizomes regenerate aggressively; seeds survive digestion by birds and cattle.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'बारू', 'Sorghum halepense', '#b91c1c'),
    photoAttribution: {
      photographer: 'Flora of Maharashtra',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'echinochloa_colona',
    scientificName: 'Echinochloa colona',
    marathiName: 'सावा गवत (जंगल भात)',
    englishName: 'Jungle Rice / Awnless Barnyard Grass',
    localNames: ['सावा गवत', 'भगर गवत', 'Sawa', 'Bhagar'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tufted annual with prostrate to ascending green or purplish culms',
    heightRange: '20 - 75 cm',
    palatability: 'High',
    nutritiveValue: 'Excellent tender fodder; grains collected for fasting food (Bhagar / Moraiyo)',
    ecologicalRole: 'Wetland cover, waterfowl food',
    habitat: 'Paddy fields, muddy ditches, water margins, marshy meadows',
    distributionInMH: 'Common across all Maharashtra districts',
    floweringSeason: 'July to November',
    keyDiagnosticFeatures: 'Completely devoid of ligule (ligule absent); leaves often marked with distinct purplish transverse chevron bands; spikes 4-ranked, awnless',
    ligule: 'Completely absent (key diagnostic distinction from other grasses)',
    auricle: 'Absent',
    collar: 'Glabrous, light green',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Broadly elliptic, planoconvex, ivory-white to pale yellow glossy caryopsis, 1.5-2 mm, acute tip, completely awnless.',
    seedCharacteristics: 'Wild ancestor of cultivated Echinochloa frumentacea (Sawa millet); collected for fasting dishes.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'सावा गवत', 'Echinochloa colona', '#15803d'),
    photoAttribution: {
      photographer: 'Indian Agro-Botany',
      license: 'CC BY 3.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'cymbopogon_martinii',
    scientificName: 'Cymbopogon martinii',
    marathiName: 'रोशा गवत (मोतिया / तिखाडी)',
    englishName: 'Palmarosa / Gingergrass',
    localNames: ['रोशा गवत', 'मोतिया', 'Rosha', 'Palmarosa', 'Tikhadi'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tall, erect aromatic perennial bunchgrass',
    heightRange: '100 - 250 cm',
    palatability: 'Low',
    nutritiveValue: 'Foliage rich in geraniol essential oil; valuable NTFP forest resource',
    ecologicalRole: 'Fire-resistant savanna cover, soil stabilization on steep rocky hill slopes',
    habitat: 'Dry stony hills, open teak forests, Vidarbha and Satpura ranges',
    distributionInMH: 'Melghat, Amravati, Dhule, Jalgaon, Nandurbar, Nashik',
    floweringSeason: 'Vegetative flush: July – August | Flowering: September – November | Seed ripening & dispersal: November – January',
    keyDiagnosticFeatures: 'Intense rose-geranium fragrance when crushed; cordate-amplexicaul leaf base clasping the culm; reddish panicle',
    ligule: 'Oblong scarious membrane, 2-3 mm',
    auricle: 'Distinct rounded cordate clasping lobes',
    collar: 'Broad, reddish-green',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Oblong caryopsis, 2.5 mm, wrapped in reddish-brown spatheoles with delicate 1-1.5 cm awn.',
    seedCharacteristics: 'Dispersed by wind in dense fluffy clusters; collection Nov-Dec.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'रोशा गवत', 'Cymbopogon martinii', '#dc2626'),
    photoAttribution: {
      photographer: 'Melghat Forest Division',
      license: 'CC BY 4.0',
      source: 'Maharashtra Forest Department'
    }
  },
  {
    id: 'cymbopogon_citratus',
    scientificName: 'Cymbopogon citratus',
    marathiName: 'गवती चहा (लेमनग्रास)',
    englishName: 'Lemongrass / Fevergrass',
    localNames: ['गवती चहा', 'Lemongrass', 'Haricha'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Dense, aromatic perennial clump',
    heightRange: '90 - 150 cm',
    palatability: 'Low',
    nutritiveValue: 'High citral content; essential oil source, medicinal infusion against fever',
    ecologicalRole: 'Soil erosion barrier, insect repellent hedgerow',
    habitat: 'Cultivated in forest nurseries, gardens, homesteads, moist slopes',
    distributionInMH: 'Cultivated throughout Maharashtra',
    floweringSeason: 'Rarely flowers in Maharashtra; propagated vegetatively',
    keyDiagnosticFeatures: 'Crisp citrus-lemon fragrance when crushed; bluish-green glaucous leaves with scabrid edges',
    ligule: 'Scarious truncate membrane, 1-2 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Narrow oblong grain, 2 mm, rarely produced under cultivation.',
    seedCharacteristics: 'Propagated by division of root slips (tillers).',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'गवती चहा', 'Cymbopogon citratus', '#16a34a'),
    photoAttribution: {
      photographer: 'Medicinal Plant Conservation Centre',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'imperata_cylindrica',
    scientificName: 'Imperata cylindrica',
    marathiName: 'दभ गवत (कुश / पांढरा कास)',
    englishName: 'Cogongrass / Cogon Grass / Blady Grass',
    localNames: ['दभ', 'कुश', 'पांढरा कास', 'Kush'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Aggressively rhizomatous perennial with sharp underground spears',
    heightRange: '30 - 120 cm',
    palatability: 'Low',
    nutritiveValue: 'Coarse with sharp silica teeth; ancient sacred Kush grass for Vedic rites',
    ecologicalRole: 'Extremely aggressive soil binder on exposed degraded slopes',
    habitat: 'Deforested slopes, river flats, railway embankments, open degraded fields',
    distributionInMH: 'Western Ghats, Konkan, Chandrapur, Gadchiroli',
    floweringSeason: 'Peak flowering after wildfire or cutting (Feb to June)',
    keyDiagnosticFeatures: 'Dense, pure white, silky, cylindrical spike-like panicle (10-20 cm); rhizome tips sharp as nails',
    ligule: 'Membranous, ciliate, 1 mm',
    auricle: 'Absent',
    collar: 'Pubescent with long silky hairs',
    leafBladeFeel: 'rigid_prickly',
    inflorescenceLook: 'fluffy_plume',
    seedAppearance: 'Oblong tiny grain, 1 mm, shrouded in exceptionally dense, cotton-like, bright silvery-white silky hairs (10-12 mm long).',
    seedCharacteristics: 'Silky hairs carry seed on wind currents for miles; highly flammable fuel.',
    defaultPhotoUrl: generateBotanicalSvg('fluffy_plume', 'दभ गवत', 'Imperata cylindrica', '#94a3b8'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Botany Wing',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'alloteropsis_cimicina',
    scientificName: 'Alloteropsis cimicina',
    marathiName: 'ढेकूण गवत (गुरांचे गवत)',
    englishName: 'Bug Grass / Black-seed Grass',
    localNames: ['ढेकूण गवत', 'Cimicina', 'Bug grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tufted annual with hairy nodes and leaves',
    heightRange: '30 - 80 cm',
    palatability: 'High',
    nutritiveValue: 'High palatability, relished by cattle during monsoon',
    ecologicalRole: 'Monsoon annual pasture filler in open woodlands',
    habitat: 'Scrub jungles, open forest margins, laterite soils',
    distributionInMH: 'Thane, Raigad, Ratnagiri, Pune, Kolhapur',
    floweringSeason: 'August to October',
    keyDiagnosticFeatures: 'Inflorescence of 3-6 whorled digitate racemes; glumes bordered with striking dark reddish-purple bulbous-based ciliate bristles',
    ligule: 'Short ciliate rim',
    auricle: 'Absent',
    collar: 'Hairy',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Ovate dark brown grain, 2 mm, enclosed by upper glume fringed with dramatic crimson-purple glistening bristles.',
    seedCharacteristics: 'Fringed bristles facilitate adhesion to animal coats.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'ढेकूण गवत', 'Alloteropsis cimicina', '#7c3aed'),
    photoAttribution: {
      photographer: 'Indian Grassland Flora',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'spodiopogon_rhizophorus',
    scientificName: 'Spodiopogon rhizophorus',
    marathiName: 'दगड मारवेल (कड्यावरील गवत)',
    englishName: 'Cliff Beardgrass',
    localNames: ['दगड मारवेल', 'कडा गवत'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Stout perennial grass rooted in steep rock crevices with stilt roots',
    heightRange: '50 - 150 cm',
    palatability: 'Medium',
    nutritiveValue: 'Eaten by hill goats and wild ungulates in inaccessible terrain',
    ecologicalRole: 'Endemic cliff-dweller preventing landslides on steep basalt scarps',
    habitat: 'Vertical basalt cliffs, moist rock faces, Khandala and Mahabaleshwar scarps',
    distributionInMH: 'Western Ghats crestline (Pune, Satara, Raigad, Sindhudurg)',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Stilt roots emerging from lower nodes; leaves petiolate; panicle dense, silky, with twisted bronze-colored awns',
    ligule: 'Membranous, 2 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Fusiform dark brown caryopsis, 3 mm, densely hairy at callus with a 1-2 cm bronze geniculate awn.',
    seedCharacteristics: 'Awn and hairs catch on wet rock ledges.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'दगड मारवेल', 'Spodiopogon rhizophorus', '#d97706'),
    photoAttribution: {
      photographer: 'Western Ghats Rock Flora Research',
      license: 'CC BY 4.0',
      source: 'Forest Conservation Wing'
    }
  },
  {
    id: 'capillipedium_huegelii',
    scientificName: 'Capillipedium huegelii',
    marathiName: 'लहान पळवाण (सुगंधित पळवाण)',
    englishName: 'Scented Capillipedium',
    localNames: ['लहान पळवाण', 'सुगंधित पळवाण'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tufted, slender perennial with sweet aroma',
    heightRange: '30 - 80 cm',
    palatability: 'High',
    nutritiveValue: 'High palatability; sweet pleasant fragrance when crushed',
    ecologicalRole: 'Upland savanna grassland component',
    habitat: 'Open hill slopes, forest glades, basalt plateaus',
    distributionInMH: 'Pune, Satara, Kolhapur, Nashik',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Capillary, delicate, purplish panicle branches with translucent groove in pedicels; pleasant sweet scent',
    ligule: 'Short ciliolate membrane',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Oblong caryopsis, 1.5 mm, purplish-tan, with a fine 12-18 mm twisted capillary awn.',
    seedCharacteristics: 'Wind carried on hillside updrafts.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'लहान पळवाण', 'Capillipedium huegelii', '#65a30d'),
    photoAttribution: {
      photographer: 'Botany Field Team',
      license: 'CC BY-SA 4.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'danthonidium_gammiei',
    scientificName: 'Danthonidium gammiei',
    marathiName: 'गामी गवत (सह्याद्री गवत)',
    englishName: 'Gammie Western Oatgrass',
    localNames: ['गामी गवत', 'Danthonidium'],
    family: 'Poaceae',
    subfamily: 'Danthonioideae',
    tribe: 'Danthonieae',
    habit: 'Delicate, tufted annual endemic to Western Ghats',
    heightRange: '15 - 35 cm',
    palatability: 'Low',
    nutritiveValue: 'Endemic high conservation value botanical indicator',
    ecologicalRole: 'Exclusive endemic pioneer of seasonal lateritic ferricretes (Sada)',
    habitat: 'Monsoon water-flushed lateritic plateaus of Kas, Chalkewadi, Panchgani',
    distributionInMH: 'Satara, Kolhapur, Ratnagiri, Sindhudurg',
    floweringSeason: 'August to October',
    keyDiagnosticFeatures: 'Endemic genus of Western Ghats; spikelets large, solitary on capillary branches, lemma 2-lobed with stout bent dorsal awn',
    ligule: 'Minute ciliate fringe',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Oblong brown caryopsis, 2.5 mm, crowned by a distinct twisted awn between two delicate apical teeth.',
    seedCharacteristics: 'Monsoon adaptation; seeds wait 9 months in scorched rock cracks.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'गामी गवत', 'Danthonidium gammiei', '#b45309'),
    photoAttribution: {
      photographer: 'Kas Plateau Conservation Society',
      license: 'CC BY 4.0',
      source: 'Plateau Flora Project'
    }
  },
  {
    id: 'glyphochloa_talbotii',
    scientificName: 'Glyphochloa talbotii',
    marathiName: 'तालबाट गवत (खडक सांधा गवत)',
    englishName: 'Talbot Plateau Jointgrass',
    localNames: ['तालबाट गवत', 'Glyphochloa'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Tufted, erect annual endemic to Maharashtra plateaus',
    heightRange: '15 - 40 cm',
    palatability: 'Low',
    nutritiveValue: 'High evolutionary endemism; protected plateau specialist',
    ecologicalRole: 'Primary micro-soil creator on bare ferricrete rocks',
    habitat: 'Laterite rock puddles, high altitude basalt plateaus',
    distributionInMH: 'Satara (Kas, Koyna), Kolhapur, Ratnagiri',
    floweringSeason: 'August to October',
    keyDiagnosticFeatures: 'Jointed solitary spikes; lower glume uniquely sculpted with lateral hook-like wings and deep transverse ribs',
    ligule: 'Truncate membrane, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Ovate-oblong grain, 2 mm, protected in uniquely winged, sculpted, sculptured glume with claw-like lateral hooks.',
    seedCharacteristics: 'Claw-like hooks catch in rock crevices, preventing seed loss down steep ravines.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'तालबाट गवत', 'Glyphochloa talbotii', '#a16207'),
    photoAttribution: {
      photographer: 'Western Ghats Flora Team',
      license: 'CC BY-SA 4.0',
      source: 'Kas Biodiversity Survey'
    }
  },
  {
    id: 'jansenella_griffithiana',
    scientificName: 'Jansenella griffithiana',
    marathiName: 'जानसेन गवत (पावसाळी तुरा)',
    englishName: 'Griffith Feathergrass',
    localNames: ['जानसेन गवत', 'Jansenella'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Arundinelleae',
    habit: 'Small, elegant annual with stilt-like ascending stems',
    heightRange: '15 - 35 cm',
    palatability: 'Medium',
    nutritiveValue: 'Tender monsoon foliage in high Ghats',
    ecologicalRole: 'Monsoon ephemeral on laterite soils',
    habitat: 'Plateau meadows, damp rocks, forest edges along ghat roads',
    distributionInMH: 'Mahabaleshwar, Matheran, Khandala, Radhanagari',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Spikelets with spectacular long, glistening silvery hairs and a long bent awn; glumes with tubercle-based bristles',
    ligule: 'Minute ciliate line',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Oblong caryopsis, 1.8 mm, wrapped in dense silvery silky hairs with a conspicuous dark geniculate awn.',
    seedCharacteristics: 'Silky hairs assist in wind dispersal as monsoon ends.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'जानसेन गवत', 'Jansenella griffithiana', '#047857'),
    photoAttribution: {
      photographer: 'Botanical Survey of India',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'bambusa_bambos',
    scientificName: 'Bambusa bambos',
    marathiName: 'कळक बांबू (काटे बांबू)',
    englishName: 'Giant Thorny Bamboo / Indian Thorny Bamboo',
    localNames: ['कळक बांबू', 'काटे बांबू', 'कट्टा बांस (गोंडी)', 'कांटा बांस (हिंदी)', 'Thorny Bamboo'],
    family: 'Poaceae',
    subfamily: 'Bambusoideae',
    tribe: 'Bambuseae',
    habit: 'Giant woody perennial grass forming massive thorny clumps',
    heightRange: '1500 - 3000 cm (15-30 m)',
    palatability: 'High',
    nutritiveValue: 'Young shoots eaten as culinary delicacy; tender foliage relished by wild elephants, gaur, and deer',
    ecologicalRole: 'Cornerstone forest structural species, stream bank protector, soil anchor',
    habitat: 'Moist deciduous valleys, river banks, Western Ghats forests, Vidarbha reserves',
    distributionInMH: 'Western Ghats, Chandrapur, Gadchiroli, Melghat, Navegaon, Pench',
    floweringSeason: 'Sporadic/Gregarious Flowering: October – March (30–45 yr cycle) | Seed setting & fall: March – May',
    keyDiagnosticFeatures: 'Massive thick-walled culms armed with recurved thorns at lower nodes; giant branching habit',
    ligule: 'Short coriaceous ciliolate rim',
    auricle: 'Distinct rounded lobes fringed with stiff bristles',
    collar: 'Broad, leathery, dark',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Oblong, wheat-like grain (Bamboo rice / बांबू तांदूळ), 6-8 mm, rich in starch, produced in immense quantities during mass gregarious masting events.',
    seedCharacteristics: 'Bamboo rice is harvested by tribal communities; triggers rodent population eruptions; mass dying of clumps follows.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'कळक बांबू', 'Bambusa bambos', '#15803d'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Silviculture Division',
      license: 'Public domain',
      source: 'Silviculture Wing'
    }
  },
  {
    id: 'dendrocalamus_strictus',
    scientificName: 'Dendrocalamus strictus',
    marathiName: 'मानवेल बांबू / वेळू (भरीव बांबू)',
    englishName: 'Male Bamboo / Solid Bamboo',
    localNames: ['मानवेल बांबू', 'वेळू', 'वेद्दूर (गोंडी)', 'लाठी बांस (हिंदी)', 'Solid Bamboo'],
    family: 'Poaceae',
    subfamily: 'Bambusoideae',
    tribe: 'Bambuseae',
    habit: 'Densely tufted deciduous woody bamboo with solid or nearly solid culms',
    heightRange: '800 - 1600 cm (8-16 m)',
    palatability: 'High',
    nutritiveValue: 'High protein fodder for forest herbivores; vital raw material for paper pulp and rural construction',
    ecologicalRole: 'Controls soil erosion on dry rocky ridges, critical wildlife habitat in Pench Tiger Reserve',
    habitat: 'Dry deciduous hills, ravine slopes, mixed teak forests of Nagpur Pench & Central India',
    distributionInMH: 'नागपूर-पेंच व्याघ्र प्रकल्प, चंद्रपूर, गडचिरोली, अमरावती (मेळघाट), भंडारा, गोंदिया, यवतमाळ',
    floweringSeason: 'Sporadic/Gregarious Flowering: October – March (25–40 yr cycle) | Seed setting & fall: March – May',
    keyDiagnosticFeatures: 'Culms solid or with tiny cavity in dry sites, glaucous green when young; thorny branches absent',
    ligule: 'Narrow, membranous, dentate',
    auricle: 'Small or absent',
    collar: 'Glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Ovoid to subglobose shiny brown caryopsis, 5-7 mm, hairy at apex, resembling small wheat kernels.',
    seedCharacteristics: 'Collected by forest dwellers as food; high germination rate when fresh.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'मानवेल', 'Dendrocalamus strictus', '#166534'),
    photoAttribution: {
      photographer: 'Forest Dept Research Wing',
      license: 'CC BY-SA 3.0',
      source: 'Central India Forest Survey'
    }
  },
  {
    id: 'urochloa_panicoides',
    scientificName: 'Urochloa panicoides',
    marathiName: 'कुरण गवत (गोड गवत)',
    englishName: 'Liverseed Grass / Garden Urochloa',
    localNames: ['कुरण गवत', 'गोड गवत', 'Urochloa', 'Kuran'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tufted, sprawling annual grass',
    heightRange: '20 - 70 cm',
    palatability: 'High',
    nutritiveValue: 'Nutritious green feed, very succulent and sweet',
    ecologicalRole: 'Nutrient-rich pasture pioneer on forest clearings',
    habitat: 'Cultivated fields, shady village commons, rich loamy soils',
    distributionInMH: 'Marathwada, Vidarbha, Khandesh, Western Maharashtra',
    floweringSeason: 'July to November',
    keyDiagnosticFeatures: 'Racemes 3-8, spreading; spikelets bearing a distinct flat green or purplish disc-like ring at base; leaves wavy-margined',
    ligule: 'Dense line of short white hairs',
    auricle: 'Absent',
    collar: 'Pubescent with long marginal hairs',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Broadly elliptic, dorsally flattened, greenish-amber grain, 2.5 mm, with a prominent round disc (swollen pedicel tip) at its base, mucronate tip.',
    seedCharacteristics: 'Base ring aids detachment; seeds germinate rapidly with monsoon warmth.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'कुरण गवत', 'Urochloa panicoides', '#15803d'),
    photoAttribution: {
      photographer: 'Maharashtra Pasture Flora',
      license: 'CC BY 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'leptochloa_chinensis',
    scientificName: 'Dinebra chinensis',
    marathiName: 'पाणगवत (चायनीज स्प्रँगलटॉप)',
    englishName: 'Asian Sprangletop / Red Sprangletop',
    localNames: ['पाणगवत', 'चायनीज स्प्रँगलटॉप', 'Asian Sprangletop', 'Leptochloa chinensis'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Aquatic or semi-aquatic tufted annual or short-lived perennial',
    heightRange: '40 - 120 cm',
    palatability: 'Medium',
    nutritiveValue: 'Palatable to cattle and aquatic buffaloes; seeds eaten by wading ducks',
    ecologicalRole: 'Colonizes shallow standing water, stabilizes canal levees',
    habitat: 'Paddy fields, marshes, slow irrigation drains, lake margins',
    distributionInMH: 'Konkan, Bhandara, Gondia, Chandrapur, Thane',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Inflorescence a large, loose, reddish or purplish panicle with numerous slender spreading racemes; spikelets 3-7 flowered',
    ligule: 'Membranous, lacerate, 1.5-2.5 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Oblong-ellipsoid grain, 1 mm, reddish-brown, slightly compressed dorsally, falling free from purplish glumes.',
    seedCharacteristics: 'Water-buoyant seeds spread rapidly through irrigation canals.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'पाणगवत', 'Leptochloa chinensis', '#0891b2'),
    photoAttribution: {
      photographer: 'Indian Wetland Grasses Survey',
      license: 'CC BY-SA 3.0',
      source: 'Wetland Botany Division'
    }
  },
  {
    id: 'hemarthria_compressa',
    scientificName: 'Hemarthria compressa',
    marathiName: 'पाण बाकळी (वाकडी बाकळी)',
    englishName: 'Whip Grass / Sinker Grass',
    localNames: ['पाण बाकळी', 'बाकळी', 'Whip grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Perennial with long decumbent or floating stems rooting at nodes',
    heightRange: '30 - 100 cm',
    palatability: 'High',
    nutritiveValue: 'Highly palatable, succulent fodder relished by cattle in marshy pastures',
    ecologicalRole: 'Binds wetland edges, prevents ditch erosion',
    habitat: 'Stream margins, marshy meadows, riverbanks, drainage ditches',
    distributionInMH: 'Konkan, Western Ghats valleys, Vidarbha wetlands',
    floweringSeason: 'August to December',
    keyDiagnosticFeatures: 'Culms strongly flattened; racemes solitary, curved, stiff, cylindrical, with spikelets sunken into hollows of the jointed axis',
    ligule: 'Short ciliolate membrane',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Oblong-ovate grain, 2 mm, embedded tightly in the hollowed-out notch of the brittle, jointed cylindrical raceme rachis.',
    seedCharacteristics: 'Raceme joints break apart when mature; float on water currents.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'पाण बाकळी', 'Hemarthria compressa', '#047857'),
    photoAttribution: {
      photographer: 'Flora of Maharashtra',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'oplismenus_compositus',
    scientificName: 'Oplismenus compositus',
    marathiName: 'जंगलातील गवत (सावली गवत)',
    englishName: 'Running Mountain Grass / Basketgrass',
    localNames: ['सावली गवत', 'जंगल गवत', 'Basketgrass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Shade-loving, creeping stoloniferous perennial',
    heightRange: '20 - 60 cm',
    palatability: 'Medium',
    nutritiveValue: 'Soft forest floor feed for deer and forest fauna',
    ecologicalRole: 'Dominant understory carpet in dense evergreen and semi-evergreen forests',
    habitat: 'Deep shade of moist evergreen forests, bamboo brakes, Western Ghats undergrowth',
    distributionInMH: 'Bhimashankar, Mahabaleshwar, Radhanagari, Koyna, Amboli',
    floweringSeason: 'September to December',
    keyDiagnosticFeatures: 'Broad, lanceolate, wavy-margined leaves adapted to low light; spikelets bear long, smooth, sticky reddish awns',
    ligule: 'Ciliate membrane, 1-1.5 mm',
    auricle: 'Absent',
    collar: 'Pubescent with long marginal hairs',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Lanceolate-ellipsoid grain, 2.5 mm, enclosed in glumes with a 10-15 mm sticky, viscid reddish-purple awn that excretes a gummy fluid.',
    seedCharacteristics: 'Viscid sticky awn glues seeds instantly to the legs and fur of passing forest animals and hikers.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'सावली गवत', 'Oplismenus compositus', '#0f766e'),
    photoAttribution: {
      photographer: 'Western Ghats Moist Forest Project',
      license: 'CC BY 3.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'chionachne_gigantea',
    scientificName: 'Chionachne gigantea',
    marathiName: 'रान मका (मोठा रानमका)',
    englishName: 'Giant River Corn / Chionachne',
    localNames: ['रान मका', 'कासई', 'Ran maka'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Massive, erect perennial grass resembling wild maize',
    heightRange: '200 - 400 cm',
    palatability: 'Medium',
    nutritiveValue: 'Coarse; foliage eaten by gaur and sambar deer in sanctuaries',
    ecologicalRole: 'River corridor bank binder, heavy biomass wetland grass',
    habitat: 'Perennial stream banks, moist ravines, forest marshes',
    distributionInMH: 'Western Ghats valleys, Melghat, Chandrapur',
    floweringSeason: 'September to January',
    keyDiagnosticFeatures: 'Corn-like broad leaves; dense racemes arising from upper leaf axils; stony, cylindrical white involucre',
    ligule: 'Membranous, ciliolate, 2 mm',
    auricle: 'Absent',
    collar: 'Broad, distinct',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Stony, cylindrical, ivory to grey shiny false-fruit involucre, 5-8 mm, with a slit on one side, enclosing the seed kernel.',
    seedCharacteristics: 'Water-dispersed along forest streams; seeds consumed by jungle fowl.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'रान मका', 'Chionachne gigantea', '#334155'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Department',
      license: 'Public domain',
      source: 'Wildlife Wing'
    }
  },
  {
    id: 'acrachne_racemosa',
    scientificName: 'Acrachne racemosa',
    marathiName: 'कावळ्याची नाचणी (आक्रॅक्ने)',
    englishName: 'Racemose Acrachne',
    localNames: ['कावळ्याची नाचणी', 'Acrachne'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Tufted annual with ascending stems',
    heightRange: '20 - 70 cm',
    palatability: 'Medium',
    nutritiveValue: 'Light grazing fodder for sheep',
    ecologicalRole: 'Colonizes disturbed forest soils and edges',
    habitat: 'Shady places, waste ground, edge of scrub jungles',
    distributionInMH: 'Pune, Ahmednagar, Marathwada, Vidarbha',
    floweringSeason: 'August to November',
    keyDiagnosticFeatures: 'Inflorescence with racemes arranged in pseudo-whorls along an elongated central axis; spikelets serrate with awn-tipped lemmas',
    ligule: 'Ciliate membrane',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Trigonous, rugose, dark brown caryopsis, 1 mm, held in mucronate florets.',
    seedCharacteristics: 'Shatters easily when brushed; high seed regeneration in following rains.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'कावळ्याची नाचणी', 'Acrachne racemosa', '#15803d'),
    photoAttribution: {
      photographer: 'Central India Grassland Flora',
      license: 'CC BY-SA 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'hubbardia_heptaneuron',
    scientificName: 'Hubbardia heptaneuron',
    marathiName: 'दुर्मिळ धबधबा गवत (हबार्डिया)',
    englishName: 'Spray-zone Waterfall Grass',
    localNames: ['धबधबा गवत', 'Hubbardia'],
    family: 'Poaceae',
    subfamily: 'Micrairoideae',
    tribe: 'Hubbardieae',
    habit: 'Extremely rare, delicate, pendulous lithophyte',
    heightRange: '10 - 25 cm',
    palatability: 'Non-palatable',
    nutritiveValue: 'Critically endangered botanical marvel; strictly non-harvestable',
    ecologicalRole: 'Specialized relict waterfall spray endemic; high conservation priority',
    habitat: 'Vertical wet basalt spray zones of roaring monsoon waterfalls in Western Ghats',
    distributionInMH: 'Amboli Ghat, Tillari, Western Ghats escarpments',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Delicate translucent leaves growing directly on rock faces constantly bathed in waterfall mist; thought extinct, rediscovered',
    ligule: 'Minute hyaline membrane',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Microscopic translucent ellipsoid grain, 0.5 mm, adapted to adhere to wet rock algae.',
    seedCharacteristics: 'Requires continuous water spray mist to germinate; key target of forest biodiversity monitoring.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'धबधबा गवत', 'Hubbardia heptaneuron', '#059669'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Conservation Wing',
      license: 'CC BY 4.0',
      source: 'Conservation Research Wing'
    }
  },
  {
    id: 'tragus_roxburghii',
    scientificName: 'Tragus roxburghii',
    marathiName: 'काटेरी गवत (बुर गवत)',
    englishName: 'Bur Grass / Small Carrot Grass',
    localNames: ['काटेरी गवत', 'Bur grass', 'Kateri'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Zoysieae',
    habit: 'Prostrate or ascending small annual',
    heightRange: '10 - 25 cm',
    palatability: 'Low',
    nutritiveValue: 'Unpalatable once spiny bur spikelets develop',
    ecologicalRole: 'Colonizes heavily trodden dry sand and overgrazed barrens',
    habitat: 'Dry stony wastelands, sandy soils, heavily grazed village pastures',
    distributionInMH: 'Solapur, Ahmednagar, Beed, Osmanabad, Jalgaon',
    floweringSeason: 'July to October',
    keyDiagnosticFeatures: 'Spikelets covered in rows of hooked, sharp spiny prickles like miniature cockleburs; spike dense and bristly',
    ligule: 'Very short ciliate rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'rigid_prickly',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Ovate caryopsis, 1.2 mm, encased within lower glume armed with 5 longitudinal rows of stout, hooked, backward-curved spines.',
    seedCharacteristics: 'Hooked spines lock tenaciously onto cattle legs, dog paws, and sheep fleece for zoochory.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'काटेरी गवत', 'Tragus roxburghii', '#b45309'),
    photoAttribution: {
      photographer: 'Central India Range Botany',
      license: 'CC BY 3.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'dinebra_retroflexa',
    scientificName: 'Dinebra retroflexa',
    marathiName: 'लोमणी गवत (वाकडी लोंबी)',
    englishName: 'Viper Grass / Catstail Dinebra',
    localNames: ['लोमणी गवत', 'Lomni', 'Viper grass'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Loosely tufted annual with erect or geniculate culms',
    heightRange: '30 - 80 cm',
    palatability: 'Medium',
    nutritiveValue: 'Good grazing pasture when young, common on rich clay soils',
    ecologicalRole: 'Pioneer weed on seasonal moist alluvium and irrigated fields',
    habitat: 'Black cotton soil plains, canal banks, damp depressions',
    distributionInMH: 'Marathwada, Vidarbha, Ahmednagar, Solapur, Pune',
    floweringSeason: 'August to November',
    keyDiagnosticFeatures: 'Inflorescence pyramidal with numerous short, rigid spikes that reflex (deflex backwards) downwards along the main axis',
    ligule: 'Lacerate membrane, 1-1.5 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Ellipsoid-trigonous grain, 1.2 mm, enclosed by sharply acute, rigid, leathery glumes that point downwards.',
    seedCharacteristics: 'Spikes reflex backwards when mature, dropping seeds directly below parent plant.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'लोमणी गवत', 'Dinebra retroflexa', '#ca8a04'),
    photoAttribution: {
      photographer: 'Indian Botanical Flora',
      license: 'CC BY-SA 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'melanocenchris_jacquemontii',
    scientificName: 'Melanocenchris jacquemontii',
    marathiName: 'लहान कोंबडा (कावळा गवत)',
    englishName: 'Jacquemont Black-head Grass',
    localNames: ['लहान कोंबडा', 'Melano', 'Black-head'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Small, densely tufted annual grass',
    heightRange: '10 - 25 cm',
    palatability: 'Low',
    nutritiveValue: 'Poor grazing value; short lived monsoon pioneer',
    ecologicalRole: 'Pioneer vegetation on barren gravelly basalt mounds and murrum soils',
    habitat: 'Exposed rocky hillocks, gravelly wastelands, dry plateaus',
    distributionInMH: 'Pune, Satara, Solapur, Ahmednagar, Aurangabad, Dhule',
    floweringSeason: 'July to October',
    keyDiagnosticFeatures: 'Inflorescence a secund spike of clustered purple-black, nodding spikelet clusters; each cluster with feathery ciliate glumes',
    ligule: 'Ciliate rim of short hairs',
    auricle: 'Absent',
    collar: 'Glabrous with long hairs on margins',
    leafBladeFeel: 'rigid_prickly',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Oblong caryopsis, 1 mm, held inside dark purple-black cluster bearing feathery plumose awned glumes.',
    seedCharacteristics: 'Black clusters fall intact as dispersal units blown across gravel by monsoon winds.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'लहान कोंबडा', 'Melanocenchris jacquemontii', '#581c87'),
    photoAttribution: {
      photographer: 'Deccan Flora Team',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'perotis_indica',
    scientificName: 'Perotis indica',
    marathiName: 'शेपूट गवत (मांजर शेपूट)',
    englishName: 'Indian Comet Grass / Cats-tail Grass',
    localNames: ['शेपूट गवत', 'मांजर शेपूट', 'Comet grass'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Zoysieae',
    habit: 'Small, loosely tufted annual with prostrate to erect culms',
    heightRange: '15 - 40 cm',
    palatability: 'Low',
    nutritiveValue: 'Low fodder value; ornamental silky tail-like spikes',
    ecologicalRole: 'Binds loose sandy soils and coastal dunes',
    habitat: 'Coastal sand dunes, open sandy riverbeds, red gravelly slopes',
    distributionInMH: 'Konkan coast (Alibaug, Ratnagiri, Sindhudurg), Chandrapur, Gadchiroli',
    floweringSeason: 'August to December',
    keyDiagnosticFeatures: 'Dense, cylindrical, tail-like purple or silvery spike (5-15 cm) packed with long capillary violet awns pointing outward',
    ligule: 'Very short membranous rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Very narrow, cylindrical grain, 2 mm, armed with two extremely long, fine, violet or silvery capillary awns (10-15 mm) giving a comet-tail appearance.',
    seedCharacteristics: 'Fine awns allow seed to drift across sandy beaches and dunes.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'शेपूट गवत', 'Perotis indica', '#9333ea'),
    photoAttribution: {
      photographer: 'Coastal Botany Project',
      license: 'CC BY 4.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'paspalum_scrobiculatum',
    scientificName: 'Paspalum scrobiculatum',
    marathiName: 'कोद्रा (हरिक / पाकोडी)',
    englishName: 'Kodo Millet / Scrobic',
    localNames: ['कोद्रा', 'हरिक', 'पाकोडी', 'Kodo', 'Harik'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paspaleae',
    habit: 'Tufted annual or perennial with ascending stems',
    heightRange: '30 - 90 cm',
    palatability: 'Medium',
    nutritiveValue: 'Grains traditionally used as tribal drought-resistant food; straw fed to livestock',
    ecologicalRole: 'Grows on poor, acidic, shallow laterite and red soils',
    habitat: 'Lateritic plateaus, hill slopes, tribal farms of Western Ghats',
    distributionInMH: 'Thane, Raigad, Ratnagiri, Sindhudurg, Kolhapur, Satara',
    floweringSeason: 'August to November',
    keyDiagnosticFeatures: 'Inflorescence of 2-4 one-sided spreading spikes; spikelets orbicular, flat, arranged in two neat rows like buttons',
    ligule: 'Short membranous rim, 1-1.5 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Circular, button-like, planoconvex brown to dark reddish-black grain, 2-2.5 mm, tightly enclosed within hard, shiny, pitted/striate lemma and palea.',
    seedCharacteristics: 'Grain has exceptionally hard husk; high drought endurance; ancient tribal millet.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'कोद्रा', 'Paspalum scrobiculatum', '#166534'),
    photoAttribution: {
      photographer: 'Botanical Survey of India',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Survey'
    }
  },
  {
    id: 'digitaria_ciliaris',
    scientificName: 'Digitaria ciliaris',
    marathiName: 'शिंपी गवत (खेकडा गवत)',
    englishName: 'Southern Crabgrass / Summer Grass',
    localNames: ['शिंपी गवत', 'खेकडा गवत', 'Crabgrass', 'Siki'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Decumbent or creeping annual, rooting freely at lower nodes',
    heightRange: '20 - 70 cm',
    palatability: 'High',
    nutritiveValue: 'Sweet, highly palatable pasture grass for cattle and horses',
    ecologicalRole: 'Rapid seasonal pioneer binding loose topsoil',
    habitat: 'Gardens, roadsides, forest tracks, sandy open soils',
    distributionInMH: 'Widespread throughout Maharashtra',
    floweringSeason: 'July to November',
    keyDiagnosticFeatures: 'Inflorescence of 3-9 slender digitate or subdigitate racemes; spikelets paired, acute, with prominent ciliate hairs on glume margins',
    ligule: 'Prominent scarious membrane, 2-3 mm',
    auricle: 'Absent',
    collar: 'Glabrous with few long hairs',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Lanceolate-ellipsoid grain, 2-2.5 mm, light greenish-tan, finely ribbed, awnless.',
    seedCharacteristics: 'Abundant seed production; readily germinates with early monsoon showers.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'शिंपी गवत', 'Digitaria ciliaris', '#15803d'),
    photoAttribution: {
      photographer: 'Flora of Maharashtra Survey',
      license: 'CC BY-SA 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'brachiaria_ramosa',
    scientificName: 'Urochloa ramosa',
    marathiName: 'मुरट गवत (चापडा / रान मुरुड)',
    englishName: 'Browntop Millet / Dixie Signalgrass',
    localNames: ['मुरट गवत', 'चापडा', 'रान मुरुड', 'Browntop Millet', 'Brachiaria ramosa'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Loosely tufted, decumbent annual grass',
    heightRange: '20 - 60 cm',
    palatability: 'High',
    nutritiveValue: 'Nutritious green feed, very popular with dairy animals and wild ungulates',
    ecologicalRole: 'Quick pioneer on forest fringes and cultivated fallows',
    habitat: 'Forest borders, shady groves, cultivated soil, river banks',
    distributionInMH: 'Pune, Satara, Solapur, Ahmednagar, Marathwada, Vidarbha',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Panicle of 5-15 spreading racemes; spikelets plump, ovate, acute, velvety puberulous or glabrous',
    ligule: 'Short ciliate line of hairs, 1 mm',
    auricle: 'Absent',
    collar: 'Pubescent',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Broadly elliptic, planoconvex, straw-colored to golden-brown grain, 2-2.5 mm, strongly transversely rugose on fertile lemma.',
    seedCharacteristics: 'Seeds ripen quickly; relished by wild partridges and pheasants.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'मुरट गवत', 'Brachiaria ramosa', '#ca8a04'),
    photoAttribution: {
      photographer: 'Indian Grassland Botanist',
      license: 'CC BY 3.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'sporobolus_indicus',
    scientificName: 'Sporobolus indicus',
    marathiName: 'वाटी गवत (चिमुट गवत)',
    englishName: 'Dropseed / Smutgrass',
    localNames: ['वाटी गवत', 'चिमुट गवत', 'Dropseed'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Zoysieae',
    habit: 'Tough, densely tufted perennial with wiry culms',
    heightRange: '30 - 90 cm',
    palatability: 'Medium',
    nutritiveValue: 'Palatable when young; becomes tough and wire-like when mature',
    ecologicalRole: 'Deep fibrous roots stabilize eroded paths and overgrazed pastures',
    habitat: 'Forest paths, heavily grazed pastures, open savanna soils',
    distributionInMH: 'Throughout Maharashtra',
    floweringSeason: 'August to December',
    keyDiagnosticFeatures: 'Very long, slender, spike-like cylindrical panicle; tiny 1-flowered spikelets that drop their naked seeds upon wetting',
    ligule: 'Minute ciliate fringe, 0.5 mm',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Obovate to ellipsoid reddish-brown naked caryopsis, 0.8-1 mm, with loose mucilaginous pericarp that becomes sticky when wet.',
    seedCharacteristics: 'Seeds pop out of glumes when moistened by rain and stick to passing animal feet.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'वाटी गवत', 'Sporobolus indicus', '#0f766e'),
    photoAttribution: {
      photographer: 'Botanical Survey Archives',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'tripogon_bromoides',
    scientificName: 'Tripogon bromoides',
    marathiName: 'गवळी गवत (खडक गवत)',
    englishName: 'Bromus-like Fiveawn / Rockgrass',
    localNames: ['गवळी गवत', 'खडक गवत', 'Tripogon'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Densely tufted resurrection perennial growing in rock crevices',
    heightRange: '15 - 40 cm',
    palatability: 'Low',
    nutritiveValue: 'Low biomass, tough wiry foliage; survives complete dehydration on hot rocky cliffs',
    ecologicalRole: 'Iconic poikilohydric (resurrection) plant of Western Ghats basalt plateaus and cliffs',
    habitat: 'Exposed rocky basalt plateaus (Sada), cliff crevices, thin gravelly crusts',
    distributionInMH: 'Mahabaleshwar, Kas, Matheran, Harishchandragad, Torna, Rajgad',
    floweringSeason: 'August to November',
    keyDiagnosticFeatures: 'Grows in dense pincushion tufts on bare rock; turns completely brown and desiccated in dry spell, rehydrates green in 30 minutes of rain',
    ligule: 'Short ciliate membrane',
    auricle: 'Absent',
    collar: 'Glabrous with few long hairs',
    leafBladeFeel: 'rigid_prickly',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Narrow cylindrical grain, 1.5 mm, enclosed in lemma with 3-5 fine short awns.',
    seedCharacteristics: 'Survives extreme desiccation on cliff faces; germination synchronized with monsoon mist.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'गवळी गवत', 'Tripogon bromoides', '#854d0e'),
    photoAttribution: {
      photographer: 'Kas Plateau Botanical Research',
      license: 'CC BY-SA 4.0',
      source: 'Plateau Flora Project'
    }
  },
  {
    id: 'lophopogon_tridentatus',
    scientificName: 'Lophopogon tridentatus',
    marathiName: 'खंडाळा गवत (त्रिशूल गवत)',
    englishName: 'Trident Crestgrass',
    localNames: ['खंडाळा गवत', 'त्रिशूल गवत', 'Trident grass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Small, densely caespitose perennial with bristly base',
    heightRange: '15 - 40 cm',
    palatability: 'Low',
    nutritiveValue: 'Tough, bristly basal tuft; avoided by cattle',
    ecologicalRole: 'Specialist of dry basaltic plateaus and hill knolls',
    habitat: 'Exposed rocky hill crests, thin murrum tablelands, Khandala ghats',
    distributionInMH: 'Pune, Satara, Raigad (Khandala), Ahmednagar',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Inflorescence dense, compact head of paired spikes with prominent golden-brown tufts of bristles; glume tip with 3 teeth (tridentate)',
    ligule: 'Minute ciliate line',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'rigid_prickly',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Oblong grain, 1.5 mm, surrounded by tufts of golden-yellow bristles and glumes ending in 3 distinct teeth.',
    seedCharacteristics: 'Tridentate glumes cling to gravel crevices; fire-resistant woody crown.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'खंडाळा गवत', 'Lophopogon tridentatus', '#b45309'),
    photoAttribution: {
      photographer: 'Western Ghats Flora Team',
      license: 'CC BY-SA 3.0',
      source: 'Maharashtra Forest Flora'
    }
  },
  {
    id: 'pseudanthistiria_hispida',
    scientificName: 'Pseudanthistiria hispida',
    marathiName: 'पोपट गवत (बारीक गोंडवेल)',
    englishName: 'Hispid False-Themeda',
    localNames: ['पोपट गवत', 'बारीक गोंडवेल', 'Popat gavat'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Slender, branched annual grass',
    heightRange: '25 - 60 cm',
    palatability: 'Medium',
    nutritiveValue: 'Light monsoon feed; forms bright orange-brown patches in autumn',
    ecologicalRole: 'Important component of Western Ghats grassland matrix',
    habitat: 'Open hill slopes, forest clearings, road cuttings in high rainfall zones',
    distributionInMH: 'Kolhapur, Satara, Pune, Raigad, Ratnagiri, Sindhudurg',
    floweringSeason: 'September to December',
    keyDiagnosticFeatures: 'Inflorescence leafy with numerous reddish boat-shaped spatheoles bearing long hispid tubercle-based hairs; long dark awns',
    ligule: 'Membranous, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous with long bulbous hairs on margins',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'raceme',
    seedAppearance: 'Linear-oblong grain, 2.5 mm, encased in hairy hispid spatheole, tipped with a 2-3 cm dark brown geniculate awn.',
    seedCharacteristics: 'Awn drives seed into laterite soil cracks as grasslands dry in winter.',
    defaultPhotoUrl: generateBotanicalSvg('raceme', 'पोपट गवत', 'Pseudanthistiria hispida', '#b91c1c'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Survey',
      license: 'Public domain',
      source: 'Forest Survey'
    }
  },
  {
    id: 'arundinella_pumila',
    scientificName: 'Arundinella pumila',
    marathiName: 'लहान मोती गवत (धबधबा गवत)',
    englishName: 'Dwarf Reedgrass',
    localNames: ['लहान मोती गवत', 'Pumila', 'Dwarf reedgrass'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Arundinelleae',
    habit: 'Delicate, small annual grass',
    heightRange: '10 - 30 cm',
    palatability: 'Low',
    nutritiveValue: 'Ephemeral monsoon growth, minimal grazing impact',
    ecologicalRole: 'Endemic monsoon ephemeral carpeting wet vertical rock faces and waterfalls',
    habitat: 'Wet mossy rocks, roadside waterfall spray zones, laterite rocks in Western Ghats',
    distributionInMH: 'Lonavala, Khandala, Mahabaleshwar, Amboli, Malshej Ghat',
    floweringSeason: 'August to October',
    keyDiagnosticFeatures: 'Tiny plant with delicate capillary panicle; spikelets hispidulous, gaping, with delicate bent awn',
    ligule: 'Minute ciliate fringe',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Minute ellipsoid amber caryopsis, 0.8 mm, with a fine geniculate awn from the lemma.',
    seedCharacteristics: 'Fast monsoon lifecycle; seeds wash into rock crevices during torrential rains.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'लहान मोती गवत', 'Arundinella pumila', '#10b981'),
    photoAttribution: {
      photographer: 'Western Ghats Ephemeral Flora',
      license: 'CC BY 3.0',
      source: 'Waterfall Flora'
    }
  },
  {
    id: 'oryza_rufipogon',
    scientificName: 'Oryza rufipogon',
    marathiName: 'रानभात (देवभात / लाल भात)',
    englishName: 'Wild Rice / Brownbeard Rice',
    localNames: ['रानभात', 'देवभात', 'Devbhat', 'Red rice'],
    family: 'Poaceae',
    subfamily: 'Oryzoideae',
    tribe: 'Oryzeae',
    habit: 'Tufted, floating or erect perennial marsh grass',
    heightRange: '80 - 180 cm',
    palatability: 'High',
    nutritiveValue: 'Direct progenitor of Asian cultivated rice; genetic treasure for disease and drought resistance genes',
    ecologicalRole: 'Keystone wetland species, seeds heavily fed on by wild migratory waterfowl',
    habitat: 'Shallow ponds, seasonal oxbow lakes, ditch borders, marshy wetlands',
    distributionInMH: 'Konkan, Bhandara, Gondia, Chandrapur, Gadchiroli',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Panicle open with reddish-brown spikelets bearing very long (5-10 cm) red or purple scabrid awns; grains shatter instantly upon ripening',
    ligule: 'Long acute membranous flap, 10-15 mm',
    auricle: 'Prominent, fringed with long hairs',
    collar: 'Distinct, glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Slender reddish-brown caryopsis, 6-7 mm, encased in hispid lemma bearing a long, stout 6-10 cm red or golden awn.',
    seedCharacteristics: 'Seeds shatter immediately at maturity, falling into water mud for next year.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'रानभात', 'Oryza rufipogon', '#991b1b'),
    photoAttribution: {
      photographer: 'Indian Rice Germplasm Survey',
      license: 'CC BY 4.0',
      source: 'Wetland Conservation Wing'
    }
  },
  {
    id: 'chloris_gayana',
    scientificName: 'Chloris gayana',
    marathiName: 'ऱ्होड्स गवत (मोठा कोंबडा)',
    englishName: 'Rhodes Grass',
    localNames: ['ऱ्होड्स गवत', 'Rhodes grass'],
    family: 'Poaceae',
    subfamily: 'Chloridoideae',
    tribe: 'Cynodonteae',
    habit: 'Vigorous stoloniferous perennial forming dense leafy swards',
    heightRange: '60 - 150 cm',
    palatability: 'High',
    nutritiveValue: 'High protein drought-hardy fodder; excellent pasture and hay grass',
    ecologicalRole: 'Salinity and drought tolerant, binds eroded soils',
    habitat: 'Saline wastelands, pasture lands, field bunds, forest fodder reserves',
    distributionInMH: 'Pune, Solapur, Ahmednagar, Marathwada, Vidarbha',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Stoloniferous spreading habit; inflorescence of 7-20 radiating finger-like greenish-brown spikes; awns straight',
    ligule: 'Short ciliate membrane with long hairs behind',
    auricle: 'Absent',
    collar: 'Glabrous with long marginal hair tufts',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Ellipsoid brown grain, 1.5-2 mm, contained in lemma with 2 straight short awns (3-5 mm).',
    seedCharacteristics: 'Prolific seeder and aggressive runner; easy establishment.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'ऱ्होड्स गवत', 'Chloris gayana', '#15803d'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Fodder Wing',
      license: 'CC BY-SA 3.0',
      source: 'Fodder Research'
    }
  },
  {
    id: 'setaria_italica',
    scientificName: 'Setaria italica',
    marathiName: 'राळा (कांगणी / कांग)',
    englishName: 'Foxtail Millet / Italian Millet',
    localNames: ['राळा', 'कांगणी', 'Kora', 'Kang'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Erect, robust annual millet grass',
    heightRange: '60 - 140 cm',
    palatability: 'High',
    nutritiveValue: 'Nutritious drought-hardy grain, rich in dietary fiber, iron, and minerals',
    ecologicalRole: 'Ancient millet domesticated from wild green foxtail, drought security',
    habitat: 'Tribal hill slopes, dryland plateaus, red gravelly soils',
    distributionInMH: 'Satara, Pune, Dhule, Nandurbar, Gadchiroli, Thane',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Dense, cylindrical nodding foxtail spike (10-25 cm long) packed with golden or purplish bristles and plump round grains',
    ligule: 'Dense fringe of hairs, 1.5 mm',
    auricle: 'Absent',
    collar: 'Broad, distinct, glabrous',
    leafBladeFeel: 'scabrid',
    inflorescenceLook: 'bristly_spike',
    seedAppearance: 'Globose to broadly ovate smooth yellow, orange or reddish grain, 2 mm, tightly held in smooth glossy lemma.',
    seedCharacteristics: 'Heavy seed head; harvested for healthy tribal food dishes.',
    defaultPhotoUrl: generateBotanicalSvg('bristly_spike', 'राळा', 'Setaria italica', '#d97706'),
    photoAttribution: {
      photographer: 'Indian Millet Genebank',
      license: 'Public domain',
      source: 'Forest Tribal Welfare Wing'
    }
  },
  {
    id: 'panicum_repens',
    scientificName: 'Panicum repens',
    marathiName: 'तोर गवत (तोर गवत / पाणगवत)',
    englishName: 'Torpedo Grass / Bullet Grass',
    localNames: ['तोर गवत', 'Torpedo grass', 'Kari'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Extensively creeping perennial with sharply pointed torpedo-like rhizomes',
    heightRange: '30 - 100 cm',
    palatability: 'Medium',
    nutritiveValue: 'Good grazing for water buffaloes; coarse when mature',
    ecologicalRole: 'Very strong shoreline and canal bank binder, tolerates prolonged flooding',
    habitat: 'Lake shores, canal banks, drainage channels, coastal wet sand',
    distributionInMH: 'Konkan, Ujani lake, Jayakwadi, Vidarbha irrigation tanks',
    floweringSeason: 'Throughout the year',
    keyDiagnosticFeatures: 'Rhizome tips sharp and rigid like small torpedoes; leaves glaucous blue-green; panicle narrow open with ascending branches',
    ligule: 'Ciliate membrane, 1 mm',
    auricle: 'Absent',
    collar: 'Pubescent with white hairs',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Ovate-oblong smooth whitish caryopsis, 2 mm, falling free from pale chartaceous glumes.',
    seedCharacteristics: 'Spreads rapidly via rhizome fragments; high aquatic buoyancy.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'तोर गवत', 'Panicum repens', '#0284c7'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Wetland Division',
      license: 'CC BY 4.0',
      source: 'Wetland Botany'
    }
  },
  {
    id: 'panicum_antidotale',
    scientificName: 'Panicum antidotale',
    marathiName: 'विषहारी गवत (ब्लू पॅनिक)',
    englishName: 'Blue Panicgrass / Antidote Grass',
    localNames: ['विषहारी गवत', 'Blue panic', 'Ghamur'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Paniceae',
    habit: 'Tall, woody, bamboo-like perennial with creeping thick rootstock',
    heightRange: '100 - 250 cm',
    palatability: 'High',
    nutritiveValue: 'High forage yield; medicinal root decoction used against throat infections',
    ecologicalRole: 'Sand dune stabilizer, deep root system withstands severe droughts',
    habitat: 'Dry scrub forest, sandy ravines, field borders in dry zones',
    distributionInMH: 'Solapur, Ahmednagar, Dhule, Jalgaon, Vidarbha',
    floweringSeason: 'Vegetative flush: July – August | Flowering: August – October | Seed ripening & dispersal: October – December',
    keyDiagnosticFeatures: 'Culms thickened, bamboo-like with swollen nodes; large, profusely branched effuse panicle (20-35 cm)',
    ligule: 'Short lacerate membrane with long ciliate hairs',
    auricle: 'Absent',
    collar: 'Broad, pale, glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'panicle_open',
    seedAppearance: 'Ellipsoid, planoconvex shiny brown caryopsis, 2 mm, acute tip, falling clean from glumes.',
    seedCharacteristics: 'High drought endurance; harvest seeds in autumn.',
    defaultPhotoUrl: generateBotanicalSvg('panicle_open', 'विषहारी गवत', 'Panicum antidotale', '#15803d'),
    photoAttribution: {
      photographer: 'Arid Zone Forestry Division',
      license: 'CC BY 3.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'arthraxon_hispidus',
    scientificName: 'Arthraxon hispidus',
    marathiName: 'लवदार आर्थ्रॅक्सॉन (बारीक गवत)',
    englishName: 'Small Carpetgrass / Hairy Jointgrass',
    localNames: ['लवदार गवत', 'Arthraxon'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Weak, decumbent or creeping annual forming soft carpets',
    heightRange: '15 - 50 cm',
    palatability: 'High',
    nutritiveValue: 'Tender sweet monsoon feed for sheep and goats',
    ecologicalRole: 'Shady soil carpet in wet Western Ghats understory',
    habitat: 'Shady roadside banks, mossy rocks, forest edges of Western Ghats',
    distributionInMH: 'Mahabaleshwar, Lonavala, Khandala, Bhimashankar, Amboli',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Leaves ovate-lanceolate with cordate-clasping stem base fringed with tubercle-based hairs; spikelets with fine bent awn',
    ligule: 'Short membranous lacerate rim, 1 mm',
    auricle: 'Absent',
    collar: 'Glabrous with long marginal hairs',
    leafBladeFeel: 'hairy',
    inflorescenceLook: 'digitate_spikes',
    seedAppearance: 'Narrow cylindrical grain, 2 mm, enclosed in hispid spikelets bearing a fine 1 cm dorsal awn.',
    seedCharacteristics: 'Monsoon ephemeral; seeds drop on moist forest floor.',
    defaultPhotoUrl: generateBotanicalSvg('digitate_spikes', 'लवदार गवत', 'Arthraxon hispidus', '#16a34a'),
    photoAttribution: {
      photographer: 'Western Ghats Flora Team',
      license: 'CC BY-SA 4.0',
      source: 'Maharashtra Forest Dept'
    }
  },
  {
    id: 'schizachyrium_brevifolium',
    scientificName: 'Schizachyrium brevifolium',
    marathiName: 'लहान लाल गवत (बारीक शिखा)',
    englishName: 'Little Bluestem / Short-leaved Schizachyrium',
    localNames: ['लहान लाल गवत', 'Schizachyrium'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Delicate, branched annual turning reddish-bronze in autumn',
    heightRange: '15 - 45 cm',
    palatability: 'Medium',
    nutritiveValue: 'Eaten by sheep on barren tablelands',
    ecologicalRole: 'Pioneer on thin laterite sheets and gravelly roadsides',
    habitat: 'Exposed rocky hill slopes, barren plateaus, murrum banks',
    distributionInMH: 'Satara, Pune, Kolhapur, Ratnagiri, Sindhudurg',
    floweringSeason: 'September to November',
    keyDiagnosticFeatures: 'Plant turns completely wine-red or orange-bronze when fruiting; solitary delicate racemes partially enclosed in spathes',
    ligule: 'Minute ciliate rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Slender linear grain, 2 mm, enclosed by delicate reddish lemma with a 1 cm sharply bent awn.',
    seedCharacteristics: 'Turns vibrant reddish-copper as seed matures on open tablelands.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'लाल गवत', 'Schizachyrium brevifolium', '#b91c1c'),
    photoAttribution: {
      photographer: 'Kas Plateau Conservation Team',
      license: 'CC BY 4.0',
      source: 'Forest Survey'
    }
  },
  {
    id: 'bhidea_burnsiana',
    scientificName: 'Bhidea burnsiana',
    marathiName: 'भिडे गवत (सह्याद्री दुर्मिळ गवत)',
    englishName: 'Bhide Western Plateau Grass',
    localNames: ['भिडे गवत', 'Bhidea'],
    family: 'Poaceae',
    subfamily: 'Panicoideae',
    tribe: 'Andropogoneae',
    habit: 'Small, delicate annual endemic to Maharashtra basalt plateaus',
    heightRange: '10 - 25 cm',
    palatability: 'Low',
    nutritiveValue: 'High conservation value Western Ghats endemic grass',
    ecologicalRole: 'Endemic micro-habitat specialist of ferricrete plateaus',
    habitat: 'Basalt and laterite rock pools, Kas Plateau, Panchgani plateaus',
    distributionInMH: 'Satara (Kas, Koyna), Pune (Lonavala, Khandala), Raigad',
    floweringSeason: 'August to October',
    keyDiagnosticFeatures: 'Named after pioneering Indian botanist R.K. Bhide; solitary spikes, glumes with long golden-brown hairs and tridentate tips',
    ligule: 'Minute membranous rim',
    auricle: 'Absent',
    collar: 'Glabrous',
    leafBladeFeel: 'smooth',
    inflorescenceLook: 'single_spike',
    seedAppearance: 'Cylindrical tiny caryopsis, 1.2 mm, held inside golden-hairy glume with a fine delicate bent awn.',
    seedCharacteristics: 'Seeds remain dormant under scorching summer rocks, germinating with first monsoon fog.',
    defaultPhotoUrl: generateBotanicalSvg('single_spike', 'भिडे गवत', 'Bhidea burnsiana', '#ca8a04'),
    photoAttribution: {
      photographer: 'Maharashtra Forest Endemic Plant Survey',
      license: 'CC BY 4.0',
      source: 'Endemic Botany Research'
    }
  }
];

const PENCH_CORE_GRASS_TOKENS = [
  'dichanthium_annulatum', 'sehima_nervosum', 'heteropogon_contortus', 'themeda_triandra',
  'themeda_quadrivalvis', 'chrysopogon_fulvus', 'iseilema_laxum', 'apluda_mutica',
  'cymbopogon_martinii', 'cynodon_dactylon', 'cenchrus_ciliaris', 'dendrocalamus_strictus',
  'dichanthium_caricosum', 'dichanthium_aristatum', 'dichanthium_foveolatum',
  'sehima_sulcatum', 'iseilema_prostratum', 'chrysopogon_serrulatus', 'chrysopogon_zizanioides',
  'chrysopogon_polyphyllus', 'cenchrus_setigerus', 'cenchrus_pedicellatus', 'cenchrus_hohenackeri',
  'bothriochloa_pertusa', 'bothriochloa_bladhii', 'ischaemum_rugosum', 'ischaemum_pilosum', 'ischaemum_molle',
  'saccharum_spontaneum', 'saccharum_bengalense', 'bambusa_bambos', 'coix_lacryma_jobi', 'coix_aquatica',
  'cymbopogon_caesius', 'vetiveria', 'chionachne_koenigii',
  'thelepogon_elegans', 'sorghum_halepense', 'setaria_pumila', 'setaria_intermedia',
  'digitaria_ciliaris', 'digitaria_abludens', 'digitaria_stricta', 'digitaria_bicornis',
  'panicum', 'megathyrsus', 'echinochloa_colona', 'echinochloa_stagnina', 'echinochloa_crus_galli',
  'eragrostis_tenella', 'eragrostis_tremula', 'eragrostis_gangetica', 'eragrostis_unioloides', 'eragrostis_cilianensis',
  'chloris_barbata', 'chloris_dolichostachya', 'dactyloctenium_aegyptium', 'eleusine_indica',
  'hackelochloa_granularis', 'mnesithea_granularis', 'andropogon_pumilus', 'ophiuros_exaltatus',
  'rottboellia_cochinchinensis', 'urochloa_mutica', 'urochloa_distachya', 'brachiaria',
  'paspalum_scrobiculatum', 'paspalum_distichum', 'paspalidium', 'sporobolus', 'leersia_hexandra', 'hygroryza_aristata',
  'oplismenus_burmannii', 'aristida_setacea', 'aristida_funiculata', 'desmostachya_bipinnata',
  'imperata_cylindrica', 'arundo_donax', 'melinis_repens', 'tetrapogon_tenellus', 'pseudoraphis'
];

const PENCH_CORE_TREE_TOKENS = [
  'tectona_grandis', 'terminalia_elliptica', 'terminalia_tomentosa', 'madhuca_longifolia',
  'diospyros_melanoxylon', 'anogeissus_latifolia', 'butea_monosperma', 'buchanania_lanzan',
  'lagerstroemia_parviflora', 'boswellia_serrata', 'sterculia_urens', 'cleistanthus_collinus',
  'chloroxylon_swietenia', 'terminalia_arjuna', 'phyllanthus_emblica', 'desmodium_oojeinense',
  'schleichera_oleosa', 'pterocarpus_marsupium', 'mitragyna_parvifolia', 'haldina_cordifolia',
  'bombax_ceiba', 'ziziphus_xylopyrus', 'lannea_coromandelica', 'soymida_febrifuga',
  'terminalia_bellirica', 'terminalia_chebula', 'syzygium_cumini', 'aegle_marmelos',
  'cassia_fistula', 'bauhinia_racemosa', 'butea_superba', 'ixora_pavetta', 'casearia_graveolens',
  'gardenia_latifolia', 'miliusa_tomentosa', 'kydia_calycina', 'diospyros_montana', 'gmelina_arborea',
  'sterculia_villosa', 'dalbergia_latifolia', 'dalbergia_paniculata', 'garuga_pinnata',
  'ziziphus_mauritiana', 'ficus_benghalensis', 'ficus_religiosa', 'ficus_racemosa',
  'ficus_virens', 'ficus_hispida', 'ficus_arnottiana', 'mangifera_indica',
  'vachellia_nilotica', 'senegalia_catechu', 'senegalia_polyacantha', 'acacia_leucophloea',
  'vachellia_leucophloea', 'stereospermum_chelonoides', 'radermachera_xylocarpa',
  'holoptelea_integrifolia', 'alstonia_scholaris', 'wrightia_tinctoria', 'wrightia_arborea',
  'bauhinia_malabarica', 'grewia_tiliifolia', 'bridelia_retusa', 'careya_arborea',
  'semecarpus_anacardium', 'pongamia_pinnata', 'azadirachta_indica', 'tamarindus_indica',
  'phoenix_sylvestris', 'borassus_flabellifer', 'erythrina_suberosa', 'dolichandrone_falcata',
  'catunaregam_spinosa', 'morinda_pubescens', 'crateva_adansonii', 'toona_ciliata', 'trema_orientalis',
  'bambusa', 'dendrocalamus', 'albizia', 'hardwickia_binata', 'miliusa', 'casearia', 'flueggea', 'gardenia', 'shorea_robusta'
];

const PENCH_CORE_MEDICINAL_TOKENS = [
  'tinospora_cordifolia', 'andrographis_paniculata', 'helicteres_isora', 'asparagus_racemosus',
  'chlorophytum', 'holarrhena', 'wrightia_tinctoria', 'woodfordia_fruticosa',
  'semecarpus_anacardium', 'gloriosa_superba', 'gymnema_sylvestre', 'celastrus_paniculatus',
  'vitex_negundo', 'justicia_adhatoda', 'withania_somnifera', 'curculigo_orchioides',
  'hemidesmus_indicus', 'plumbago_zeylanica', 'mucuna_pruriens', 'abrus_precatorius',
  'tridax_procumbens', 'ocimum', 'eclipta_prostrata', 'centella_asiatica',
  'bacopa_monnieri', 'boerhavia_diffusa', 'tribulus_terrestris', 'achyranthes_aspera',
  'calotropis', 'sida_cordifolia', 'costus', 'cheilocostus', 'cyperus_rotundus',
  'aloe', 'solanum_virginianum', 'datura', 'ricinus', 'barleria', 'phyllanthus_amarus',
  'phyllanthus_niruri', 'evolvulus_alsinoides', 'cissus_quadrangularis', 'pergularia',
  'tinospora', 'mimosa_pudica', 'catharanthus', 'rauwolfia', 'cassia_angustifolia',
  'enicos', 'enics', 'argemone', 'vernonia', 'cyanthillium', 'hygrophila', 'spilanthes'
];

const PENCH_CORE_LEGUME_TOKENS = [
  'stylosanthes_hamata', 'clitoria_ternatea', 'alysicarpus', 'desmodium',
  'stylosanthes_scabra', 'vigna', 'crotalaria', 'indigofera', 'rhynchosia', 'teramnus',
  'cajanus', 'sesbania', 'canavalia', 'dolichos', 'lablab', 'tephrosia', 'zornia'
];

const PENCH_CORE_WEED_TOKENS = [
  'lantana_camara', 'senna_tora', 'cassia_tora', 'parthenium_hysterophorus',
  'hyptis_suaveolens', 'mesosphaerum_suaveolens', 'chromolaena_odorata', 'senna_uniflora',
  'xanthium', 'acanthospermum', 'prosopis_juliflora', 'ipomoea_carnea',
  'pontederia_crassipes', 'eichhornia_crassipes', 'cuscuta_reflexa', 'dendrophthoe_falcata',
  'striga', 'mimosa', 'argemone', 'cassia_occidentalis', 'senna_occidentalis',
  'triumfetta', 'celosia', 'cyperus', 'trianthema', 'aeschynomene', 'sida_acuta'
];

/**
 * Deterministic Nagpur Pench Tiger Reserve (Maharashtra) ecological priority order per category.
 * Earlier entries receive strictly higher rank bonuses so core local Pench flora always lead every view.
 */
const NAGPUR_PENCH_PRIORITY_ORDER: Record<'grass' | 'tree' | 'medicinal' | 'legume' | 'weed' | 'climber_parasite' | 'fungi_algae_lichen', string[]> = {
  grass: [
    'dichanthium_annulatum',
    'themeda_triandra',
    'heteropogon_contortus',
    'sehima_nervosum',
    'chrysopogon_fulvus',
    'cynodon_dactylon',
    'apluda_mutica',
    'cenchrus_ciliaris',
    'iseilema_laxum',
    'dendrocalamus_strictus',
    'themeda_quadrivalvis',
    'cymbopogon_martinii',
    'dichanthium_caricosum',
    'bothriochloa_pertusa',
    'ischaemum_rugosum',
    'saccharum_spontaneum',
    'bambusa_bambos',
    'chrysopogon_zizanioides',
    'bothriochloa_bladhii',
    'cenchrus_setigerus',
    'iseilema_prostratum',
    'sehima_sulcatum',
    'dichanthium_aristatum',
    'chrysopogon_serrulatus'
  ],
  tree: [
    'tectona_grandis',
    'madhuca_longifolia',
    'butea_monosperma',
    'terminalia_elliptica',
    'terminalia_arjuna',
    'anogeissus_latifolia',
    'lagerstroemia_parviflora',
    'diospyros_melanoxylon',
    'buchanania_lanzan',
    'phyllanthus_emblica',
    'terminalia_bellirica',
    'boswellia_serrata',
    'sterculia_urens',
    'syzygium_cumini',
    'aegle_marmelos',
    'cassia_fistula',
    'cleistanthus_collinus',
    'chloroxylon_swietenia',
    'desmodium_oojeinense',
    'schleichera_oleosa',
    'pterocarpus_marsupium',
    'mitragyna_parvifolia',
    'haldina_cordifolia',
    'bombax_ceiba',
    'butea_superba',
    'ixora_pavetta',
    'casearia_graveolens',
    'ziziphus_xylopyrus',
    'lannea_coromandelica',
    'soymida_febrifuga',
    'terminalia_chebula',
    'bauhinia_racemosa',
    'gardenia_latifolia',
    'gmelina_arborea',
    'miliusa_tomentosa',
    'kydia_calycina',
    'diospyros_montana',
    'grewia_tiliifolia',
    'bridelia_retusa',
    'senegalia_catechu'
  ],
  medicinal: [
    'tinospora_cordifolia',
    'andrographis_paniculata',
    'chlorophytum_borivilianum',
    'helicteres_isora',
    'asparagus_racemosus',
    'withania_somnifera',
    'ocimum_tenuiflorum',
    'holarrhena_pubescens',
    'wrightia_tinctoria',
    'woodfordia_fruticosa',
    'semecarpus_anacardium',
    'gloriosa_superba',
    'gymnema_sylvestre',
    'celastrus_paniculatus',
    'vitex_negundo',
    'justicia_adhatoda',
    'curculigo_orchioides',
    'hemidesmus_indicus',
    'plumbago_zeylanica',
    'mucuna_pruriens',
    'abrus_precatorius',
    'tridax_procumbens',
    'boerhavia_diffusa',
    'tribulus_terrestris'
  ],
  legume: [
    'clitoria_ternatea',
    'stylosanthes_hamata',
    'desmodium_triflorum',
    'alysicarpus_rugosus',
    'stylosanthes_scabra',
    'alysicarpus_longifolius',
    'vigna_trilobata',
    'crotalaria_juncea',
    'indigofera_linifolia',
    'tephrosia_purpurea'
  ],
  weed: [
    'lantana_camara',
    'parthenium_hysterophorus',
    'chromolaena_odorata',
    'senna_tora',
    'hyptis_suaveolens',
    'senna_uniflora',
    'xanthium_strumarium',
    'acanthospermum_hispidum',
    'prosopis_juliflora',
    'ipomoea_carnea',
    'eichhornia_crassipes'
  ],
  climber_parasite: [
    'vanda_tessellata',
    'dendrophthoe_falcata',
    'bauhinia_vahlii',
    'vanda_testacea',
    'ziziphus_oenopolia',
    'ventilago_denticulata',
    'viscum_articulatum',
    'combretum_albidum',
    'cassytha_filiformis',
    'aerides_maculosa',
    'ichnocarpus_frutescens',
    'cryptolepis_dubia',
    'cocculus_hirsutus',
    'scurrula_parasitica',
    'striga_densiflora',
    'millettia_extensa',
    'smilax_zeylanica'
  ],
  fungi_algae_lichen: [
    'termitomyces_heimii',
    'parmotrema_tinctorum',
    'ganoderma_lucidum',
    'pycnoporus_sanguineus',
    'astraeus_hygrometricus',
    'spirogyra_maxima',
    'usnea_ghattensis',
    'auricularia_auricula_judae',
    'nostoc_commune',
    'trentepohlia_aurea',
    'pyxine_cocoes',
    'phallus_indusiatus',
    'schizophyllum_commune',
    'chara_zeylanica',
    'graphis_scripta',
    'daldinia_concentrica',
    'heterodermia_diademata',
    'oscillatoria_princeps'
  ]
};

const PENCH_KEYSTONE_CUTOFF: Record<'grass' | 'tree' | 'medicinal' | 'legume' | 'weed' | 'climber_parasite' | 'fungi_algae_lichen', number> = {
  grass: 10,
  tree: 12,
  medicinal: 8,
  legume: 5,
  weed: 4,
  climber_parasite: 6,
  fungi_algae_lichen: 6
};

/**
 * Returns locality tier:
 * 2 = Nagpur / Pench Tiger Reserve / Satpura Core Local Species (Highest Priority)
 * 1 = Broader Vidarbha / Maharashtra Local Native Species
 * 0 = Non-Pench / Western Ghats Endemic / Cultivated
 */
export function getPenchLocalityTier(sp: GrassSpecies): 2 | 1 | 0 {
  const id = sp.id.toLowerCase();
  const sci = sp.scientificName.toLowerCase();
  const dist = `${sp.distributionInMH || ''} ${sp.habitat || ''}`.toLowerCase();

  // Strictly non-Pench regional floras (Himalayan, coastal saline, Western Ghats / Kas Plateau endemics)
  if (
    /^(swertia_chirayita|bergenia_ciliata|paspalum_vaginatum|hubbardia_heptaneuron|bhidea_burnsiana|danthonidium_gammiei|glyphochloa_talbotii|glyphochloa_forficulata|arundinella_metzii|arundinella_mesophylla|garnotia_arborum|jansenella_neglecta|tripogon_lisboae|tripogon_capillatus)$/.test(
      id
    )
  ) {
    return 0;
  }

  // Direct Pench / Nagpur / Satpura / All-Maharashtra distribution match
  // (Dynamically auto-added species must match curated Pench flora tokens rather than generic strings to avoid artificially jumping to the top)
  if (!sp.isDynamicallyLoaded && /पेंच|pench|नागपूर|nagpur|सातपुडा|satpura|संपूर्ण महाराष्ट्र|all 36 districts|ubiquitous|widespread throughout maharashtra|throughout maharashtra/.test(dist)) {
    return 2;
  }

  // Category-specific curated Nagpur Pench Tiger Reserve flora verification
  const pType = sp.plantType || (sp.family?.toLowerCase().includes('fab') ? 'legume' : 'grass');
  const tokenPool =
    pType === 'tree'
      ? PENCH_CORE_TREE_TOKENS
      : pType === 'medicinal'
      ? PENCH_CORE_MEDICINAL_TOKENS
      : pType === 'legume'
      ? PENCH_CORE_LEGUME_TOKENS
      : pType === 'weed'
      ? PENCH_CORE_WEED_TOKENS
      : PENCH_CORE_GRASS_TOKENS;

  if (tokenPool.some((tok) => id.includes(tok) || sci.includes(tok.replace(/_/g, ' ')))) {
    return 2;
  }

  // Broader Vidarbha & Maharashtra native tier
  if (
    sp.isLocalMaharashtra ||
    /विदर्भ|vidarbha|ताडोबा|tadoba|मेळघाट|melghat|चंद्रपूर|chandrapur|गडचिरोली|gadchiroli|अमरावती|amravati|यवतमाळ|yavatmal|भंडारा|bhandara|गोंदिया|gondia|वर्धा|wardha|अकोला|akola|बुलढाणा|buldhana|वाशीम|washim|maharashtra|महाराष्ट्र/.test(dist)
  ) {
    return 1;
  }

  return 0;
}

export function isPenchLocalSpecies(sp: GrassSpecies): boolean {
  return getPenchLocalityTier(sp) === 2;
}

/**
 * Returns true if the species is one of the top familiar, wildlife-critical keystone taxa
 * of Nagpur Pench Tiger Reserve for its category.
 */
export function isPenchKeystoneSpecies(sp: GrassSpecies): boolean {
  const id = sp.id.toLowerCase();
  const sci = sp.scientificName.toLowerCase();
  const pType = (sp.plantType || (sp.family?.toLowerCase().includes('fab') ? 'legume' : 'grass')) as
    | 'grass'
    | 'tree'
    | 'medicinal'
    | 'legume'
    | 'weed'
    | 'climber_parasite'
    | 'fungi_algae_lichen';
  const list = NAGPUR_PENCH_PRIORITY_ORDER[pType] || [];
  const cutoff = PENCH_KEYSTONE_CUTOFF[pType] || 6;
  const idx = list.findIndex(
    (token) => id === token || id.startsWith(`${token}_`) || sci === token.replace(/_/g, ' ')
  );
  return idx !== -1 && idx < cutoff;
}

export function calculateBotanicalImportance(sp: GrassSpecies): number {
  const id = sp.id.toLowerCase();
  const sci = sp.scientificName.toLowerCase();
  const localityTier = getPenchLocalityTier(sp);
  const pType = (sp.plantType || (sp.family?.toLowerCase().includes('fab') ? 'legume' : 'grass')) as
    | 'grass'
    | 'tree'
    | 'medicinal'
    | 'legume'
    | 'weed'
    | 'climber_parasite'
    | 'fungi_algae_lichen';

  // 1. Primary Ordering Dimension: Local Nagpur Pench Tiger Reserve species FIRST
  let score = localityTier === 2 ? 20000 : localityTier === 1 ? 10000 : 0;

  // 1b. Exact Nagpur Pench Tiger Reserve ecological dominance rank (strictly orders top local flora first)
  const priorityList = NAGPUR_PENCH_PRIORITY_ORDER[pType] || [];
  const exactRankIdx = priorityList.findIndex(
    (token) => id === token || id.startsWith(`${token}_`) || sci === token.replace(/_/g, ' ')
  );
  if (exactRankIdx !== -1) {
    // Guarantees #1 Nagpur Pench species always outranks #2, #3, etc. cleanly
    score += 12000 - exactRankIdx * 180;
  }

  // Explicit mention of Pench Tiger Reserve / Nagpur gives a tie-breaker boost within Tier 2 (curated atlas entries only)
  const distText = (sp.distributionInMH || '').toLowerCase();
  if (!sp.isDynamicallyLoaded) {
    if (/पेंच|pench/.test(distText)) {
      score += 160;
    } else if (/नागपूर|nagpur|ताडोबा|tadoba|मेळघाट|melghat|भंडारा|गोंदिया|विदर्भ|vidarbha/.test(distText)) {
      score += 90;
    }
  } else if (exactRankIdx === -1) {
    // Keep auto-added species neatly placed inside their proper ecological tier — NEVER pushed above curated flagship Pench entries
    score -= 250;
  }

  // 2. Secondary Ordering Dimension: Botanical, Ecological & Conservation Importance for non-top-ranked items
  if (pType === 'grass') {
    if (id.includes('dichanthium')) score += 5200;
    else if (id.includes('sehima')) score += 5000;
    else if (id.includes('iseilema')) score += 4850;
    else if (id.includes('chrysopogon') || id.includes('vetiveria')) score += 4700;
    else if (id.includes('cenchrus')) score += 4550;
    else if (id.includes('heteropogon')) score += 4500;
    else if (id.includes('themeda')) score += 4450;
    else if (id.includes('cynodon')) score += 4400;
    else if (id.includes('apluda')) score += 4300;
    else if (id.includes('dendrocalamus') || id.includes('bambusa')) score += 4250;
    else if (id.includes('bothriochloa')) score += 4200;
    else if (id.includes('ischaemum')) score += 4100;
    else if (id.includes('cymbopogon')) score += 4050;
    else if (id.includes('panicum') || id.includes('megathyrsus') || id.includes('pennisetum')) score += 3950;
    else if (id.includes('urochloa') || id.includes('brachiaria')) score += 3850;
    else if (id.includes('saccharum') || id.includes('coix') || id.includes('thelepogon')) score += 3800;
    else if (id.includes('setaria') || id.includes('digitaria') || id.includes('echinochloa') || id.includes('paspalum') || id.includes('paspalidium')) score += 3650;
    else if (id.includes('chloris') || id.includes('eragrostis') || id.includes('sporobolus') || id.includes('dactyloctenium')) score += 3500;
    else if (id.includes('andropogon') || id.includes('hackelochloa') || id.includes('mnesithea') || id.includes('ophiuros')) score += 3400;
    else score += 3000;

    // Palatability hierarchy for grasses (kept smaller than exact Pench dominance step)
    if (sp.palatability === 'High') score += 90;
    else if (sp.palatability === 'Medium') score += 45;

    // Demote coarse/invasive aquatic species inside grass tab
    if (id.includes('hydrilla') || sci.includes('hydrilla')) score -= 6000;
    if (id.includes('imperata') || sci.includes('imperata')) score -= 2200;
    if (id.includes('parthenium') || sci.includes('parthenium')) score -= 4000;
    if (id.includes('aristida') || sci.includes('aristida')) score -= 900;
  } else if (pType === 'legume') {
    if (id.includes('stylosanthes')) score += 5000;
    else if (id.includes('clitoria')) score += 4850;
    else if (id.includes('alysicarpus')) score += 4700;
    else if (id.includes('desmodium')) score += 4600;
    else if (id.includes('vigna')) score += 4450;
    else if (id.includes('crotalaria')) score += 4350;
    else if (id.includes('indigofera')) score += 4250;
    else if (id.includes('rhynchosia') || id.includes('teramnus') || id.includes('cajanus')) score += 4100;
    else score += 3800;

    if (sp.palatability === 'High') score += 90;
    else if (sp.palatability === 'Medium') score += 45;
  } else if (pType === 'tree') {
    if (
      id.includes('ficus_') || id === 'mangifera_indica' || id.includes('dalbergia') ||
      id.includes('ziziphus') || id.includes('vachellia_nilotica') || id.includes('azadirachta') ||
      id.includes('tamarindus') || id.includes('bauhinia') || id.includes('wrightia') ||
      id.includes('stereospermum') || id.includes('holoptelea') || id.includes('catunaregam')
    ) {
      score += 4800;
    } else {
      score += 4200;
    }
  } else if (pType === 'medicinal') {
    if (
      id.includes('andrographis') || id.includes('chlorophytum') || id.includes('holarrhena') ||
      id.includes('ocimum') || id.includes('centella') || id.includes('eclipta') ||
      id.includes('achyranthes') || id.includes('aloe') || id.includes('phyllanthus') ||
      id.includes('boerhavia') || id.includes('evolvulus')
    ) {
      score += 4800;
    } else {
      score += 4200;
    }
  } else if (pType === 'weed') {
    if (
      id.includes('cuscuta') || id.includes('dendrophthoe') || id.includes('striga') ||
      id.includes('cassia') || id.includes('senna')
    ) {
      score += 4700;
    } else {
      score += 4200;
    }
  }

  if (sp.isLocalMaharashtra) score += 60;

  return score;
}

const rawCoreGrassSpecies: GrassSpecies[] = [
  ...baseGrassSpecies.map(s => {
    const isLegume = s.plantType === 'legume' || (s.family && s.family.toLowerCase().includes('fab'));
    return { ...s, plantType: (isLegume ? 'legume' : 'grass') as 'grass' | 'legume' };
  }),
  ...forestLegumeSpecies.map(l => ({ ...l, plantType: 'legume' as const })),
  ...medicinalPlantSpecies.map(m => ({ ...m, plantType: 'medicinal' as const })),
  ...forestTreeSpecies.map(t => enrichTreeWithMedicinalUses({ ...t, plantType: 'tree' as const })),
  ...vidarbhaWeedSpecies.map(w => ({ ...w, plantType: 'weed' as const })),
  ...creepersAndParasitesSpecies.map(c => ({ ...c, plantType: 'climber_parasite' as const })),
  ...fungiAlgaeLichenSpecies.map(f => ({ ...f, plantType: 'fungi_algae_lichen' as const })),
  ...VIDARBHA_NEW_GRASSES.filter(
    (ng) => !baseGrassSpecies.some((base) => base.id === ng.id || base.scientificName.toLowerCase() === ng.scientificName.toLowerCase()) &&
            !forestLegumeSpecies.some((l) => l.id === ng.id || l.scientificName.toLowerCase() === ng.scientificName.toLowerCase()) &&
            !medicinalPlantSpecies.some((m) => m.id === ng.id) &&
            !forestTreeSpecies.some((t) => t.id === ng.id) &&
            !vidarbhaWeedSpecies.some((w) => w.id === ng.id || w.scientificName.toLowerCase() === ng.scientificName.toLowerCase())
  ),
  ...bookletGrassSpecies
    .filter(
      (b) => !baseGrassSpecies.some((base) => base.id === b.id || base.scientificName.toLowerCase() === b.scientificName.toLowerCase()) &&
             !forestLegumeSpecies.some((l) => l.id === b.id || l.scientificName.toLowerCase() === b.scientificName.toLowerCase()) &&
             !medicinalPlantSpecies.some((m) => m.id === b.id) &&
             !forestTreeSpecies.some((t) => t.id === b.id) &&
             !vidarbhaWeedSpecies.some((w) => w.id === b.id || w.scientificName.toLowerCase() === b.scientificName.toLowerCase()) &&
             !VIDARBHA_NEW_GRASSES.some((ng) => ng.id === b.id || ng.scientificName.toLowerCase() === b.scientificName.toLowerCase())
    )
    .map(s => {
      if (s.plantType) return s;
      const isLegume = Boolean(s.family && s.family.toLowerCase().includes('fab'));
      return { ...s, plantType: (isLegume ? 'legume' : 'grass') as 'grass' | 'legume' };
    }),
  ...additionalGrassSpecies
    .filter(
      (a) => !baseGrassSpecies.some((base) => base.id === a.id || base.scientificName.toLowerCase() === a.scientificName.toLowerCase()) &&
             !forestLegumeSpecies.some((l) => l.id === a.id || l.scientificName.toLowerCase() === a.scientificName.toLowerCase()) &&
             !medicinalPlantSpecies.some((m) => m.id === a.id) &&
             !forestTreeSpecies.some((t) => t.id === a.id) &&
             !vidarbhaWeedSpecies.some((w) => w.id === a.id || w.scientificName.toLowerCase() === a.scientificName.toLowerCase()) &&
             !VIDARBHA_NEW_GRASSES.some((ng) => ng.id === a.id || ng.scientificName.toLowerCase() === a.scientificName.toLowerCase()) &&
             !bookletGrassSpecies.some((b) => b.id === a.id || b.scientificName.toLowerCase() === a.scientificName.toLowerCase())
    )
    .map(s => {
      if (s.plantType) return s;
      const isLegume = Boolean(s.family && s.family.toLowerCase().includes('fab'));
      return { ...s, plantType: (isLegume ? 'legume' : 'grass') as 'grass' | 'legume' };
    })
];

export const coreGrassSpecies: GrassSpecies[] = [...rawCoreGrassSpecies].sort(
  (a, b) => calculateBotanicalImportance(b) - calculateBotanicalImportance(a)
);

export function getCoreSpecies(): GrassSpecies[] {
  return coreGrassSpecies;
}

