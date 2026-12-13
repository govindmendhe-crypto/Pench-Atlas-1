/**
 * Automated Kore AI Voice Pack ZIP Builder (Node / GitHub Actions)
 *
 * Builds `grass-ai-audio-pack.zip` (or `grass-ai-audio-update.zip`) using the exact same
 * locked `Kore` botanical documentary voice & `buildDetailedSpeciesVoiceScript` scripts
 * as the app, writing 24kHz mono 16-bit WAV files + `voice-manifest.json`.
 *
 * Supports `--merge-existing <existing.zip>` (inside `dist-packs/`) so incremental runs
 * automatically keep previously generated clips and only synthesize missing species/languages!
 *
 * Output ZIP format is 100% compatible with `extractAudioZipBuffer` in `src/services/nativeStorage.ts`.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { coreGrassSpecies } from '../src/data/grasses';
import { Language } from '../src/types';
import { buildDetailedSpeciesVoiceScript } from '../src/utils/speciesVoiceScript';
import { formatTextForNarration } from '../src/utils/narrationFormatter';
import {
  sanitizePureDevanagariVoice,
  simplifyEnglishBotanicalJargon
} from '../src/utils/plainLanguageSimplifier';
import { pcm16ToWavBytes } from '../src/utils/wavAudioHelper';

interface VoiceManifestEntry {
  speciesId: string;
  scientificName: string;
  marathiName: string;
  englishName: string;
  lang: Language;
  fileName: string;
  voicePersona: 'Kore';
  sampleRate: 24000;
  bytes: number;
}

const OUT_DIR = path.resolve(process.cwd(), 'dist-packs');
const SAFE_ZIP_NAME_RE = /^[a-zA-Z0-9._-]+\.zip$/;
const FAVOURITE_VOICE = 'Kore' as const;
const AUDIO_PACK_VERSION = 'v3-naturalist-2026';
const TTS_CANDIDATE_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const SCRIPT_POLISH_MODEL = 'gemini-4-hydrogen' as const;

const ORIGINAL_MADHUCA_STYLE_PROMPT = (lang: Language): string =>
  lang === 'mr'
    ? 'Warm, expressive Indian wildlife naturalist guiding a visitor along a Pench forest trail in 100% pure, natural Marathi—smooth, fluent conversational pace (neither too slow nor too fast), crisp rural-friendly clarity, engaging documentary warmth, and brief natural breaths between paragraphs'
    : lang === 'hi'
    ? 'Warm, expressive Indian wildlife naturalist guiding a visitor along a Pench forest trail in 100% pure, natural Hindi—smooth, fluent conversational pace (neither too slow nor too fast), crisp rural-friendly clarity, engaging documentary warmth, and brief natural breaths between paragraphs'
    : 'Warm, expressive Indian wildlife naturalist guiding a visitor along a Pench forest trail in clear, engaging documentary English—smooth, natural conversational pacing (neither slow nor rushed) with crisp pronunciation and brief natural breaths between paragraphs';

let ffmpegChecked = false;
let ffmpegAvailable = false;

function isFfmpegAvailable(): boolean {
  if (ffmpegChecked) return ffmpegAvailable;
  ffmpegChecked = true;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    ffmpegAvailable = true;
  } catch {
    ffmpegAvailable = false;
  }
  return ffmpegAvailable;
}

/**
 * Compresses a 24kHz mono WAV clip into compact 24 kbps mono MP3 (~16x smaller) using ffmpeg
 * when installed (standard on GitHub Actions ubuntu-latest), falling back cleanly to WAV.
 */
function compressWavToCompactMp3(wavBytes: Uint8Array, safeId: string): { bytes: Uint8Array; ext: 'mp3' | 'wav' } {
  if (!isFfmpegAvailable()) {
    return { bytes: wavBytes, ext: 'wav' };
  }
  const tmpDir = os.tmpdir();
  const stamp = `${process.pid}_${Date.now()}_${safeId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const inWav = path.join(tmpDir, `pench_in_${stamp}.wav`);
  const outMp3 = path.join(tmpDir, `pench_out_${stamp}.mp3`);
  try {
    fs.writeFileSync(inWav, wavBytes);
    execFileSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', inWav, '-ac', '1', '-ar', '24000', '-b:a', '24k', outMp3],
      { stdio: 'ignore', timeout: 25_000 }
    );
    const mp3Buf = fs.readFileSync(outMp3);
    if (mp3Buf.byteLength > 512) {
      return { bytes: new Uint8Array(mp3Buf), ext: 'mp3' };
    }
  } catch {
    // Fall back gracefully to WAV
  } finally {
    try { if (fs.existsSync(inWav)) fs.unlinkSync(inWav); } catch {}
    try { if (fs.existsSync(outMp3)) fs.unlinkSync(outMp3); } catch {}
  }
  return { bytes: wavBytes, ext: 'wav' };
}

function parseCliArgs(argv: string[]) {
  let outFile = 'grass-ai-audio-pack.zip';
  let langsRaw = 'mr';
  let limit = 0;
  let mergeExisting = '';
  let dryRun = false;
  let fresh = false;
  let checkStatus = false;
  let enablePolish = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      outFile = argv[++i].trim();
    } else if (arg === '--langs' && argv[i + 1]) {
      langsRaw = argv[++i].trim();
    } else if (arg === '--limit' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed > 0) limit = parsed;
    } else if (arg === '--merge-existing' && argv[i + 1]) {
      mergeExisting = argv[++i].trim();
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--fresh') {
      fresh = true;
    } else if (arg === '--check-status') {
      checkStatus = true;
    } else if (arg === '--no-polish') {
      enablePolish = false;
    }
  }

  if (!SAFE_ZIP_NAME_RE.test(outFile)) {
    throw new Error(`Invalid output filename "${outFile}". Only safe .zip filenames are permitted.`);
  }
  if (mergeExisting && !SAFE_ZIP_NAME_RE.test(mergeExisting)) {
    throw new Error(
      `Invalid --merge-existing filename "${mergeExisting}". Must be a safe .zip filename inside dist-packs/.`
    );
  }

  const parsedLangs = Array.from(
    new Set(
      langsRaw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s): s is Language => s === 'mr' || s === 'hi' || s === 'en')
    )
  );
  const languages: Language[] = parsedLangs.length > 0 ? parsedLangs : ['mr'];

  return { outFile, languages, limit, mergeExisting, dryRun, fresh, checkStatus, enablePolish };
}

function isWavBuffer(buf: Uint8Array): boolean {
  return (
    buf.byteLength > 44 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x41 &&
    buf[10] === 0x56 &&
    buf[11] === 0x45
  );
}

/**
 * Ensures every packed Kore WAV clip is genuine spoken narration (>= 1.2s at 24kHz mono 16-bit
 * with healthy non-silent waveform variance) so truncated/beep glitches never enter a Release ZIP.
 */
function isHealthyKoreWav(buf: Uint8Array): boolean {
  if (!isWavBuffer(buf)) return false;
  const pcmBytes = buf.byteLength - 44;
  // At 24000 Hz mono 16-bit (48,000 bytes/sec), 1.2s = 57,600 bytes
  if (pcmBytes < 57_600) return false;
  const sampleCount = Math.floor(pcmBytes / 2);
  const view = new DataView(buf.buffer, buf.byteOffset + 44, sampleCount * 2);
  const step = Math.max(1, Math.floor(sampleCount / 400));
  let sumSq = 0;
  let minVal = 32767;
  let maxVal = -32768;
  let checked = 0;
  for (let i = 0; i < sampleCount; i += step) {
    const s = view.getInt16(i * 2, true);
    if (s < minVal) minVal = s;
    if (s > maxVal) maxVal = s;
    const norm = s / 32768;
    sumSq += norm * norm;
    checked += 1;
  }
  if (checked === 0 || maxVal - minVal < 150) return false;
  return Math.sqrt(sumSq / checked) >= 0.0025;
}

function isQuotaError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string } | null;
  const status = e?.status ?? e?.code;
  const msg = String(e?.message || err || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

function isTransientError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string } | null;
  const status = e?.status ?? e?.code;
  const msg = String(e?.message || err || '').toLowerCase();
  return (
    (typeof status === 'number' && status >= 500) ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('500') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('econnreset')
  );
}

function truncateNarrationSafely(text: string, maxChars = 2550): string {
  const clean = String(text || '').trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const lastEnd = Math.max(
    slice.lastIndexOf('।'),
    slice.lastIndexOf('.'),
    slice.lastIndexOf('!'),
    slice.lastIndexOf('?')
  );
  if (lastEnd > Math.floor(maxChars * 0.6)) {
    return slice.slice(0, lastEnd + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > Math.floor(maxChars * 0.7) ? slice.slice(0, lastSpace) : slice).trim();
}

function extractInlineAudioBase64(response: any): string | undefined {
  const candidates = Array.isArray(response?.candidates) ? response.candidates : [];
  for (const cand of candidates) {
    const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    for (const part of parts) {
      const data = part?.inlineData?.data;
      if (typeof data === 'string' && data.length > 100) {
        return data;
      }
    }
  }
  return undefined;
}

/**
 * Validates that an AI-polished documentary narration stays clean, natural,
 * properly bounded in length, free of Markdown/greetings, and loyal to the target script.
 */
function isValidPolishedNarration(polished: string, baseline: string, lang: Language): boolean {
  const clean = polished.trim();
  if (!clean || clean.length < Math.max(120, Math.floor(baseline.length * 0.42))) return false;
  if (clean.length > 2500) return false;
  // Reject Markdown formatting, headings, or bullet markers
  if (/(?:^|\n)\s*(?:#{1,6}\s|[-*•]\s|\d+\.\s)|\*\*|__|`/.test(clean)) return false;
  // Reject cliché TV/radio greetings
  if (/^(?:नमस्कार|नमस्ते|राम\s*राम|आज\s*आपण|आज\s*हम|hello|welcome)\b/i.test(clean)) return false;
  if (lang === 'mr' || lang === 'hi') {
    const devChars = (clean.match(/[\u0900-\u097F]/g) || []).length;
    if (devChars < clean.length * 0.52) return false;
  }
  return true;
}

/**
 * Optional AI Documentary Script Polish pass (`gemini-4-hydrogen`, ThinkingLevel.LOW):
 * Transforms the verified deterministic field script into flowing, natural BBC-style
 * Pench wildlife naturalist prose in Marathi/Hindi while strictly locking EVERY verified
 * botanical fact, sensory clue, wildlife interaction, and flowering/seeding month.
 * Falls back silently to the deterministic script on any error or quota limit.
 */
async function polishScriptForNaturalistDocumentary(
  textAi: GoogleGenAI,
  baselineText: string,
  species: (typeof coreGrassSpecies)[number],
  lang: Language,
  polishCooldownUntilRef: { until: number }
): Promise<string> {
  if (Date.now() < polishCooldownUntilRef.until) {
    return baselineText;
  }

  const targetLangName = lang === 'mr' ? 'Marathi' : lang === 'hi' ? 'Hindi' : 'English';
  const langRule =
    lang === 'mr'
      ? 'Write in warm, eloquent, 100% natural spoken Marathi (अचूक शास्त्रीय पण गावकऱ्यांना व निसर्गप्रेमींना सहज समजणारी ओघवती, व्याकरणशुद्ध मराठी). Maintain exact Marathi grammatical gender (हा वृक्ष / हे गवत / ही वनौषधी / हे तण).'
      : lang === 'hi'
      ? 'Write in warm, eloquent, 100% natural spoken Hindi (सटीक वैज्ञानिक पर सहज, प्रवाहपूर्ण और व्याकरण-शुद्ध हिंदी). Maintain exact Hindi grammatical gender (यह वृक्ष बढ़ता है / यह घास बढ़ती है / यह वनौषधि पाई जाती है) and end sentences with Poorna Viram (।).'
      : 'Write in warm, authoritative wildlife-documentary English.';

  const systemInstruction = [
    'You are the Senior Wildlife Documentary Script Editor for Pench Tiger Reserve (Nagpur–Seoni, Central India).',
    `Polish the provided verified field script into 3 to 4 smooth, natural spoken ${targetLangName} paragraphs separated by blank lines so a voice narrator can take a gentle breath between topics.`,
    langRule,
    'ABSOLUTE FACT & PHENOLOGY LOCK:',
    '1. Keep EVERY verified botanical fact, local name, human-scale size, sensory clue, look-alike distinction, wildlife species, safety warning, and EXACT flowering/fruiting/seeding month from the input.',
    '2. NEVER invent new facts, NEVER guess medicinal doses, and NEVER reverse flowering and fruiting/seeding months.',
    '3. Keep total length close to the input (never exceed 2,350 characters).',
    '4. Output ONLY plain spoken narration paragraphs separated by a blank line. ZERO headings, ZERO bullet points, ZERO Markdown symbols, ZERO quotes, and ZERO greetings like "नमस्कार मंडळी" or "नमस्ते दोस्तों".'
  ].join('\n');

  try {
    const response = await textAi.models.generateContent({
      model: SCRIPT_POLISH_MODEL,
      contents: `Species: ${species.marathiName} (${species.scientificName}, ${species.plantType || 'grass'})\n\nVerified Field Script to Polish:\n${baselineText}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      }
    });

    const candidateRaw = String(response.text || '').trim();
    if (!candidateRaw) return baselineText;

    const sanitized =
      lang === 'mr' || lang === 'hi'
        ? sanitizePureDevanagariVoice(candidateRaw, lang)
        : simplifyEnglishBotanicalJargon(candidateRaw);
    const formatted = formatTextForNarration(sanitized, lang, {
      applyOfflinePhonetics: false,
      insertBinomialPause: false,
      stripGreeting: true
    }).trim();

    if (isValidPolishedNarration(formatted, baselineText, lang)) {
      return formatted;
    }
    return baselineText;
  } catch (err) {
    if (isQuotaError(err)) {
      polishCooldownUntilRef.until = Date.now() + 90_000;
      console.warn(
        `[VoicePack] Script polish quota reached on ${SCRIPT_POLISH_MODEL}; pausing polish for 90s and using verified deterministic narration.`
      );
    }
    return baselineText;
  }
}

async function synthesizeKoreWav(
  ai: GoogleGenAI,
  cleanText: string,
  lang: Language,
  modelCooldownUntil: Map<string, number>
): Promise<{ wavBytes: Uint8Array | null; quotaExhaustedAll: boolean }> {
  const now = Date.now();
  const availableModels = TTS_CANDIDATE_MODELS.filter(
    (m) => (modelCooldownUntil.get(m) || 0) <= now
  );
  if (availableModels.length === 0) {
    return { wavBytes: null, quotaExhaustedAll: true };
  }

  const stylePrompt = ORIGINAL_MADHUCA_STYLE_PROMPT(lang);
  const safeText = truncateNarrationSafely(cleanText, 2550);

  for (const modelName of availableModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const partPayload =
          attempt === 0
            ? ({
                text: safeText,
                speechMetadata: {
                  style: stylePrompt
                }
              } as any)
            : ({ text: safeText } as any);

        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [partPayload]
            }
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: FAVOURITE_VOICE }
              }
            }
          }
        });

        const base64Audio = extractInlineAudioBase64(response);
        if (base64Audio) {
          const rawBuf = new Uint8Array(Buffer.from(base64Audio, 'base64'));
          // Unary Gemini 3.8 TTS returns a complete WAV file (24kHz mono 16-bit);
          // guard by checking RIFF/WAVE header and wrapping only if raw PCM was returned.
          const wavBytes = isWavBuffer(rawBuf) ? rawBuf : pcm16ToWavBytes(rawBuf, 24000);
          return { wavBytes, quotaExhaustedAll: false };
        }
        if (attempt === 0) continue;
        break;
      } catch (err) {
        if (isQuotaError(err)) {
          // Cool down this model for 60s and immediately try the next candidate TTS model
          modelCooldownUntil.set(modelName, Date.now() + 60_000);
          console.warn(`[VoicePack] Quota hit on ${modelName}; cooling down and switching model.`);
          break;
        }
        if (isTransientError(err) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (attempt === 0) {
          continue;
        }
        console.warn(
          `[VoicePack] TTS error on ${modelName}:`,
          (err as Error)?.message || String(err)
        );
        break;
      }
    }
  }

  const stillAvailable = TTS_CANDIDATE_MODELS.some(
    (m) => (modelCooldownUntil.get(m) || 0) <= Date.now()
  );
  return { wavBytes: null, quotaExhaustedAll: !stillAvailable };
}

async function main() {
  const { outFile, languages, limit, mergeExisting, dryRun, fresh, checkStatus, enablePolish } = parseCliArgs(
    process.argv.slice(2)
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outputPath = path.resolve(OUT_DIR, outFile);
  if (!outputPath.startsWith(OUT_DIR + path.sep)) {
    throw new Error('Refusing to write outside dist-packs directory.');
  }

  const zip = new JSZip();
  const manifestByKey = new Map<string, VoiceManifestEntry>();
  const existingKeys = new Set<string>();
  let existingPackVersion = 'none';
  let stalePackDiscarded = false;

  // 1. Optional incremental merge: preserve every valid v2 WAV clip already present in the existing Release ZIP.
  //    If the existing ZIP predates AUDIO_PACK_VERSION ('v2-rectified-2026') or --fresh is passed,
  //    automatically discard ALL old clips so generation restarts cleanly from species #1!
  if (mergeExisting && !fresh) {
    const mergePath = path.resolve(OUT_DIR, mergeExisting);
    if (!mergePath.startsWith(OUT_DIR + path.sep)) {
      throw new Error('Refusing to read outside dist-packs directory.');
    }
    if (fs.existsSync(mergePath)) {
      const existingBuf = fs.readFileSync(mergePath);
      const existingZip = await JSZip.loadAsync(existingBuf);

      const oldManifestEntry = existingZip.file('voice-manifest.json');
      const oldManifestByFile = new Map<string, VoiceManifestEntry>();
      if (oldManifestEntry) {
        try {
          const parsed = JSON.parse(await oldManifestEntry.async('text'));
          existingPackVersion = String(parsed?.audioPackVersion || 'legacy-v1');
          const files = Array.isArray(parsed?.files) ? parsed.files : [];
          for (const item of files) {
            if (item?.fileName && item?.speciesId) {
              oldManifestByFile.set(String(item.fileName).toLowerCase(), item as VoiceManifestEntry);
            }
          }
        } catch {
          existingPackVersion = 'corrupt';
        }
      } else {
        existingPackVersion = 'legacy-no-manifest';
      }

      if (existingPackVersion !== AUDIO_PACK_VERSION) {
        stalePackDiscarded = true;
        console.log(
          `[VoicePack] Existing ZIP version is "${existingPackVersion}" (expected "${AUDIO_PACK_VERSION}") — discarding ALL old clips and rebuilding fresh from species #1.`
        );
      } else {
        console.log(
          `[VoicePack] Loading existing ${AUDIO_PACK_VERSION} release ZIP for incremental merge: ${mergeExisting}`
        );
        for (const entry of Object.values(existingZip.files)) {
          if (entry.dir || !/\.(wav|mp3|m4a)$/i.test(entry.name)) continue;
          const leaf = entry.name.split('/').pop() || entry.name;
          const bytes = await entry.async('uint8array');
          if (/\.wav$/i.test(leaf) && !isHealthyKoreWav(bytes)) {
            console.warn(`[VoicePack] Dropping short/corrupt WAV clip from merge: ${leaf}`);
            continue;
          }
          if (bytes.byteLength < 200) continue;

          zip.file(leaf, bytes);
          const mf = oldManifestByFile.get(leaf.toLowerCase());
          if (mf) {
            const key = `${mf.speciesId.toLowerCase()}::${mf.lang}`;
            existingKeys.add(key);
            manifestByKey.set(key, mf);
          } else {
            const stem = leaf.replace(/\.(wav|mp3|m4a)$/i, '').toLowerCase();
            const lang: Language = stem.endsWith('_en') ? 'en' : stem.endsWith('_hi') ? 'hi' : 'mr';
            const spId = stem.replace(/_(mr|hi|en)$/i, '');
            const key = `${spId}::${lang}`;
            existingKeys.add(key);
          }
        }
        console.log(`[VoicePack] Preserved ${existingKeys.size} valid ${AUDIO_PACK_VERSION} audio clip(s).`);
      }
    }
  } else if (fresh) {
    stalePackDiscarded = true;
    console.log('[VoicePack] --fresh requested — ignoring any previous ZIP and starting clean from species #1.');
  }

  // 2. Build queue of missing (species, lang) clips
  const targetTotal = coreGrassSpecies.length * languages.length;
  const allJobs: Array<{ sp: (typeof coreGrassSpecies)[number]; lang: Language; key: string }> = [];
  for (const sp of coreGrassSpecies) {
    for (const lang of languages) {
      const key = `${sp.id.toLowerCase()}::${lang}`;
      if (existingKeys.has(key)) continue;
      allJobs.push({ sp, lang, key });
    }
  }

  const validExistingForTarget = targetTotal - allJobs.length;
  const isComplete = allJobs.length === 0 && targetTotal > 0;

  // Zero-token status check mode for GitHub Actions auto-orchestration (Marathi -> Hindi -> Auto-Stop)
  if (checkStatus) {
    const statusPayload = {
      audioPackVersion: AUDIO_PACK_VERSION,
      existingPackVersion,
      stalePackDiscarded,
      languages,
      totalTarget: targetTotal,
      validCount: validExistingForTarget,
      missingCount: allJobs.length,
      complete: isComplete
    };
    console.log(`PACK_STATUS_JSON=${JSON.stringify(statusPayload)}`);
    return;
  }

  // Automatic zero-token stop when 100% of clips are already present in the v2 pack
  if (isComplete) {
    console.log(
      `[VoicePack] Already 100% complete (${validExistingForTarget}/${targetTotal} ${AUDIO_PACK_VERSION} Kore clips for ${languages.join(',')}). Skipping Gemini API (0 tokens spent).`
    );
    console.log('PACK_COMPLETE=true');
    console.log('PACK_NO_CHANGES=true');
    return;
  }

  const targetJobs = limit > 0 ? allJobs.slice(0, limit) : allJobs;
  console.log(
    `[VoicePack] Target: ${targetJobs.length} new Kore clip(s) to generate ` +
      `(langs=${languages.join(',')}, version=${AUDIO_PACK_VERSION}, alreadyCached=${validExistingForTarget}, totalPending=${allJobs.length}).`
  );

  if (dryRun) {
    console.log(
      `[VoicePack] Dry-run OK. Would synthesize ${targetJobs.length} clip(s) and write ${outputPath}.`
    );
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey && targetJobs.length > 0) {
    throw new Error(
      'GEMINI_API_KEY secret is required to synthesize Kore voice clips. Add GEMINI_API_KEY in GitHub Repo Settings → Secrets and variables → Actions.'
    );
  }

  // speechMetadata and speechConfig require v1beta on @google/genai >= 3.0.0
  const ai = apiKey
    ? new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      })
    : null;

  // Dedicated standard-version client for optional gemini-4-hydrogen documentary script polish
  const textAi = apiKey && enablePolish
    ? new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      })
    : null;

  const modelCooldownUntil = new Map<string, number>();
  const polishCooldownRef = { until: 0 };
  let generatedNow = 0;
  let polishedNow = 0;
  let skippedNow = 0;
  let consecutiveQuotaStops = 0;

  if (textAi) {
    console.log(`[VoicePack] Documentary AI Script Polish enabled (${SCRIPT_POLISH_MODEL}, fact-locked).`);
  }

  for (let i = 0; i < targetJobs.length; i++) {
    if (!ai) break;
    const { sp, lang, key } = targetJobs[i];
    const safeId = sp.id.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const fileName = lang === 'mr' ? `${safeId}.wav` : `${safeId}_${lang}.wav`;
    const script = buildDetailedSpeciesVoiceScript(sp, lang);
    const rawScript = script.fullScript || '';
    const sanitized =
      lang === 'mr' || lang === 'hi'
        ? sanitizePureDevanagariVoice(rawScript, lang)
        : simplifyEnglishBotanicalJargon(rawScript);
    const baselineClean = formatTextForNarration(sanitized, lang, {
      applyOfflinePhonetics: true,
      stripGreeting: true
    }).trim();
    if (!baselineClean) {
      skippedNow += 1;
      continue;
    }

    let cleanText = baselineClean;
    if (textAi) {
      const polished = await polishScriptForNaturalistDocumentary(
        textAi,
        baselineClean,
        sp,
        lang,
        polishCooldownRef
      );
      if (polished && polished !== baselineClean) {
        cleanText = formatTextForNarration(polished, lang, {
          applyOfflinePhonetics: true,
          stripGreeting: true
        }).trim() || polished;
        polishedNow += 1;
      }
    }

    const res = await synthesizeKoreWav(ai, cleanText, lang, modelCooldownUntil);
    if (res.wavBytes && isHealthyKoreWav(res.wavBytes)) {
      const packed = compressWavToCompactMp3(res.wavBytes, `${safeId}_${lang}`);
      const packedFileName = lang === 'mr' ? `${safeId}.${packed.ext}` : `${safeId}_${lang}.${packed.ext}`;
      zip.file(packedFileName, packed.bytes);
      manifestByKey.set(key, {
        speciesId: sp.id,
        scientificName: sp.scientificName,
        marathiName: sp.marathiName,
        englishName: sp.englishName,
        lang,
        fileName: packedFileName,
        voicePersona: FAVOURITE_VOICE,
        sampleRate: 24000,
        bytes: packed.bytes.byteLength
      });
      generatedNow += 1;
      consecutiveQuotaStops = 0;
    } else if (res.wavBytes && !isHealthyKoreWav(res.wavBytes)) {
      console.warn(
        `[VoicePack] Rejected short/corrupt Kore WAV (${res.wavBytes.byteLength} bytes) for ${sp.id} (${lang}) so it can be retried cleanly.`
      );
      skippedNow += 1;
    } else if (res.quotaExhaustedAll) {
      consecutiveQuotaStops += 1;
      if (consecutiveQuotaStops >= 2) {
        console.warn(
          `[VoicePack] API quota exhausted after generating ${generatedNow} new clip(s). Packing all completed clips safely so you can resume on the next run.`
        );
        break;
      }
      console.warn('[VoicePack] All TTS models cooling down — waiting 62s before resuming...');
      await new Promise((r) => setTimeout(r, 62_000));
      i -= 1; // retry this species once after cooldown
      continue;
    } else {
      skippedNow += 1;
    }

    if ((i + 1) % 10 === 0 || i + 1 === targetJobs.length) {
      console.log(
        `[VoicePack] Progress: ${i + 1}/${targetJobs.length} (+${generatedNow} generated, ${polishedNow} AI-polished, ${skippedNow} skipped, ${manifestByKey.size} total in ZIP)`
      );
    }

    // Gentle pacing to respect Gemini TTS RPM limits cleanly
    await new Promise((r) => setTimeout(r, 900));
  }

  const manifestEntries = Array.from(manifestByKey.values()).sort((a, b) =>
    a.fileName.localeCompare(b.fileName)
  );

  if (manifestEntries.length === 0) {
    throw new Error('No Kore voice clips were generated or merged. Aborting ZIP creation.');
  }

  const isPartial = outFile.includes('update');
  const remainingAfterRun = Math.max(0, targetTotal - manifestEntries.length);
  const manifest = {
    audioPackVersion: AUDIO_PACK_VERSION,
    generatedAt: new Date().toISOString(),
    mode: isPartial ? 'partial' : 'full',
    isPartialUpdate: isPartial,
    scope: limit > 0 ? `batch_${limit}` : 'all',
    languages,
    voicePersona: FAVOURITE_VOICE,
    format: 'audio/wav',
    sampleRate: 24000,
    channels: 1,
    bitsPerSample: 16,
    totalSpeciesTarget: targetTotal,
    totalFiles: manifestEntries.length,
    complete: remainingAfterRun === 0,
    files: manifestEntries
  };

  zip.file('voice-manifest.json', JSON.stringify(manifest, null, 2));

  console.log(`[VoicePack] Packing ${manifestEntries.length} Kore WAV clip(s) into ${outputPath}...`);
  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'STORE'
  });

  fs.writeFileSync(outputPath, zipBuffer);
  const mb = (zipBuffer.byteLength / (1024 * 1024)).toFixed(2);
  console.log(
    `[VoicePack] Done! Wrote ${outFile} (${mb} MB, ${manifestEntries.length}/${targetTotal} total v2 clips, +${generatedNow} new, ${skippedNow} skipped).`
  );
  console.log(`PACK_COMPLETE=${remainingAfterRun === 0 ? 'true' : 'false'}`);
  console.log(`PACK_NEW_CLIPS=${generatedNow}`);
}

main().catch((err) => {
  console.error('[VoicePack] Fatal error:', err?.message || err);
  process.exit(1);
});
