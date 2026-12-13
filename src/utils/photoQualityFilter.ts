/**
 * Shared Live Field Botanical Photo Quality Filter
 *
 * Strictly rejects herbarium sheets, pressed/mounted museum specimens,
 * botanical illustrations, line drawings, sketches, diagrams, vintage plates,
 * engravings, distribution maps, charts, and non-photographic assets across
 * static curated catalogs, IndexedDB caches, live fetchers, Photo Pack ZIPs,
 * and backend Vision/GBIF/Wikimedia pipelines.
 */

export const HERBARIUM_OR_DIAGRAM_HOSTS = [
  'object.jacq.org',
  'collections.nmnh.si.edu',
  'data.nhm.ac.uk',
  'huhspecimenimages',
  'huh.harvard.edu',
  'd2jcv3kl45hlgi.cloudfront.net',
  'images.mobot.org',
  'openherbarium.org',
  'iiif.rbge.org.uk',
  'data.rbge.org.uk',
  'ngcpr.org',
  'mediaphoto.mnhn.fr',
  'c.mnhn.fr',
  'science.mnhn.fr',
  'specimens.kew.org',
  'apps.kew.org/herbcat',
  'sweetgum.nybg.org',
  'bioportal.naturalis.nl',
  'medialib.naturalis.nl',
  'botanicalcollections.be',
  'recolnat.org',
  'idigbio.org',
  'biodiversitylibrary.org',
  'wellcomecollection.org',
  'wellcomeimages.org'
] as const;

export const HERBARIUM_OR_DIAGRAM_TOKENS = [
  // File formats / inline diagrams
  'data:image/svg+xml',
  '.svg',
  '.pdf',
  '.djvu',
  '.tif',
  '.tiff',
  'special:filepath',

  // Herbarium & pressed/mounted museum specimens
  'herbarium',
  'herbier',
  'herbario',
  'exsiccat',
  'specimen_sheet',
  'herbarium_sheet',
  'herbarium_specimen',
  'herbarium_box',
  'herbarium_label',
  'preserved_specimen',
  'mounted_specimen',
  'pressed_specimen',
  'type_specimen',
  'holotype',
  'isotype',
  'lectotype',
  'syntype',
  'paratype',
  'nmnhbotany',
  'mnhn-p-',
  'mhnt.bot',
  'museum de toulouse',
  'muséum de toulouse',
  'natural history museum',
  'conveyor belt',
  'tropicosimages',
  'indian_golden_oriole',
  'gbif (k)',
  'gbif (w)',
  'gbif (a)',
  'gbif (us)',
  'gbif (mo)',
  'gbif (nhmuk)',
  'barcode',
  'qr_code',
  'fungicoll',
  'bsmfungicoll',
  'catalogue_of_queensland',
  'florula_mortolensis',

  // Botanical illustrations, drawings, sketches, diagrams, vintage plates
  'illustration',
  'drawing',
  'sketch',
  'diagram',
  'schematic',
  'anatomy',
  'cross_section',
  'morphology_diagram',
  'line_art',
  'lineart',
  'clipart',
  'vector',
  'engraving',
  'lithograph',
  'woodcut',
  'watercolor',
  'watercolour',
  'painting',
  'botanical_art',
  'botanical_plate',
  'planche',
  'tafel',
  'plate_',
  '_plate',
  'medizinal-pflanzen',
  'medizinal_pflanzen',
  'koehler',
  'köhler',
  'k%c3%b6hler',
  'wellcome_v00',
  'curtis_botanical',
  'botanical_magazine',
  'wight_icon',
  'icones_plantarum',
  'blanco_flora',
  'hortus_malabaricus',
  'flora_von',
  'flora_indica',
  'lindman',
  'thomé',
  'thome_flora',
  'redouté',
  'redoute',
  'masclef',
  'sowerby',
  'bhl_page',
  'biodiversity_heritage',
  'microscope',
  'pollen_grain',
  'sem_image',

  // Maps, charts, logos, non-botanical junk
  'dist-map',
  'distribution',
  'range_map',
  'rangemap',
  'locator_map',
  'location_map',
  'world_map',
  'india_map',
  'carte',
  'karte',
  'mapa',
  'chart',
  'graph',
  'cladogram',
  'phylogeny'
] as const;

// Accession barcode patterns common to digitized museum herbarium sheets on Wikimedia Commons
const HERBARIUM_ACCESSION_RE =
  /(^|[_\-\/\s])(k00[0-9]{5,}|bm00[0-9]{5,}|ny0[0-9]{5,}|us0[0-9]{5,}|p0[0-9]{6,}|e0[0-9]{6,}|l0[0-9]{6,}|w0[0-9]{6,}|br0[0-9]{6,}|nmnh-[0-9]{5,})/i;

/**
 * Returns true if the URL or surrounding metadata (caption, title, photographer, source)
 * represents a herbarium sheet, pressed/mounted museum specimen, botanical illustration,
 * diagram, sketch, line drawing, vintage plate, distribution map, or SVG/PDF scan.
 */
export function isHerbariumOrDiagramAsset(url?: string, contextText: string = ''): boolean {
  const rawUrl = String(url || '').trim();
  const combined = `${rawUrl} ${contextText || ''}`.toLowerCase();
  if (!combined.trim()) return true;

  if (HERBARIUM_OR_DIAGRAM_HOSTS.some((host) => combined.includes(host))) {
    return true;
  }

  if (HERBARIUM_OR_DIAGRAM_TOKENS.some((tok) => combined.includes(tok))) {
    return true;
  }

  if (HERBARIUM_ACCESSION_RE.test(rawUrl)) {
    return true;
  }

  // Catch standalone word "plate" or "specimen" or "herbarium" or "diagram" in captions/filenames
  // while avoiding false positives on legitimate field photos (e.g. "iNaturalist", "Tragus roxburghii").
  let decodedPath = rawUrl;
  try {
    decodedPath = decodeURIComponent(rawUrl);
  } catch {}
  const inspectText = `${decodedPath} ${contextText || ''}`;
  if (
    /\b(herbarium|herbier|herbario|specimen|exsiccata|diagram|illustration|drawing|sketch|engraving|lithograph|botanical\s+plate|color\s+plate|colour\s+plate|tab\.\s*\d+|fig\.\s*\d+)\b/i.test(
      inspectText
    )
  ) {
    return true;
  }

  return false;
}
