/**
 * Expressive Botanical & Documentary Speech Prosody Helper
 *
 * Delegates text sanitization, unit expansion, Latin binomial pausing, and
 * word/clause deduplication to `formatTextForNarration`, and chunks long scripts
 * strictly along natural sentence boundaries (`.`, `।`, `?`, `!`) with calm,
 * documentary-style inter-sentence and inter-paragraph pauses.
 */

import { Language } from '../types';
import {
  formatTextForNarration,
  formatBotanicalNameForNarration,
  applyBotanicalPronunciationOverrides,
  deduplicateNarrationBuffer,
  type NarrationFormatOptions
} from './narrationFormatter';

export {
  formatTextForNarration,
  formatBotanicalNameForNarration,
  applyBotanicalPronunciationOverrides,
  deduplicateNarrationBuffer,
  type NarrationFormatOptions
};

export interface MelodicPhrase {
  text: string;
  pauseAfterMs: number;
  prePauseMs?: number;
  isSafetyAlert?: boolean;
  paragraphIndex: number;
}

export type SpeechChunkMode = 'native_paragraph' | 'web_sentence';

const SAFETY_ALERT_RE =
  /(?:विषारी|धोकादायक|तीव्र\s*अ‍ॅलर्जी|सावधान|इशारा|काळजी\s*घ्या|खाऊ\s*नका|ज़हरील|विषैल|खतरनाक|चेतावनी|सावधान|एलर्जी|न\s*खाएँ|\btoxic\b|\bpoisonous\b|\bwarning\b|\bcaution\b|\bhazard\b|\bdo\s+not\s+(?:eat|consume|ingest)\b|\bsevere\s+allergy\b)/i;

export function isSafetyAlertText(text: string): boolean {
  return SAFETY_ALERT_RE.test(String(text || ''));
}

/**
 * Backward-compatible alias for isolated Latin scientific name formatting.
 */
export function formatBotanicalNameForSpeech(scientificName: string): string {
  return formatBotanicalNameForNarration(scientificName, true);
}

/**
 * Cleans Markdown, symbols, units, Latin names, and repeated words/clauses while
 * preserving paragraph boundaries (`\n\n`) for natural documentary delivery.
 */
export function formatExpressiveSpeechText(
  rawText: string,
  lang: Language,
  isBotanicalName = false
): string {
  return formatTextForNarration(rawText, lang, {
    isBotanicalName,
    applyOfflinePhonetics: true
  });
}

/**
 * Splits an extraordinarily long single sentence only at natural comma/clause pauses
 * (or word boundaries as a last resort — never mid-word).
 */
function splitLongSentenceSafe(sentence: string, maxChars: number): string[] {
  if (sentence.length <= maxChars) return [sentence];

  const clauses = sentence
    .split(/(?<=,)\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  if (clauses.length <= 1) {
    const words = sentence.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    let buf = '';
    for (const w of words) {
      const candidate = buf ? `${buf} ${w}` : w;
      if (candidate.length > maxChars && buf) {
        chunks.push(buf);
        buf = w;
      } else {
        buf = candidate;
      }
    }
    if (buf) chunks.push(buf);
    return chunks;
  }

  const chunks: string[] = [];
  let buf = '';
  for (const clause of clauses) {
    const candidate = buf ? `${buf} ${clause}` : clause;
    if (candidate.length > maxChars && buf) {
      chunks.push(buf);
      buf = clause;
    } else {
      buf = candidate;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

/**
 * Splits formatted narration text strictly along natural sentence boundaries (`.`, `।`, `?`, `!`)
 * with subtle silence intervals between sentences and paragraphs so delivery sounds calm,
 * authoritative, and immersive — never cutting off mid-word or repeating the last chunk.
 */
export function splitIntoFluentParagraphChunks(
  formattedText: string,
  mode: SpeechChunkMode = 'native_paragraph',
  isBotanicalName = false
): MelodicPhrase[] {
  const clean = String(formattedText || '').trim();
  if (!clean) return [];

  if (isBotanicalName) {
    return [{ text: clean, pauseAfterMs: 0, paragraphIndex: 0 }];
  }

  // Keep sentence-boundary chunks compact (~8-11s each) so Pause/Resume and -10s/+10s seek
  // stay crisp and accurate while keeping natural flow with brief inter-sentence pauses.
  const maxChunkChars = mode === 'native_paragraph' ? 155 : 145;
  const maxSingleSentenceChars = mode === 'native_paragraph' ? 150 : 140;
  const interSentencePauseMs = mode === 'native_paragraph' ? 75 : 70;
  const interParagraphPauseMs = mode === 'native_paragraph' ? 210 : 220;

  const paragraphs = clean
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: MelodicPhrase[] = [];
  let lastChunkNorm = '';

  const pushChunk = (phrase: MelodicPhrase) => {
    const trimmed = deduplicateNarrationBuffer(phrase.text);
    if (!trimmed) return;
    const norm = trimmed
      .toLowerCase()
      .replace(/[^a-z\u0900-\u097f0-9]+/g, ' ')
      .trim();
    if (!norm || norm === lastChunkNorm) return;
    lastChunkNorm = norm;
    chunks.push({ ...phrase, text: trimmed });
  };

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx];
    const isLastPara = pIdx === paragraphs.length - 1;
    const paraIsAlert = isSafetyAlertText(para);

    // Always split along true sentence endings (`.`, `।`, `?`, `!`)
    const rawSentences = para
      .split(/(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const safeSentences: string[] = [];
    for (const s of rawSentences) {
      safeSentences.push(...splitLongSentenceSafe(s, maxSingleSentenceChars));
    }

    if (safeSentences.length === 0) continue;

    // Group consecutive sentences inside the same paragraph cleanly so delivery flows smoothly,
    // without ever splitting inside a sentence or exceeding maxChunkChars.
    let buffer = '';
    let firstChunkOfPara = true;
    for (let sIdx = 0; sIdx < safeSentences.length; sIdx++) {
      const sent = safeSentences[sIdx];
      const isLastSentInPara = sIdx === safeSentences.length - 1;
      const candidate = buffer ? `${buffer} ${sent}` : sent;

      if (candidate.length <= maxChunkChars) {
        buffer = candidate;
      } else {
        if (buffer) {
          const chunkAlert = paraIsAlert || isSafetyAlertText(buffer);
          pushChunk({
            text: buffer,
            pauseAfterMs: interSentencePauseMs,
            prePauseMs: firstChunkOfPara && chunkAlert && chunks.length > 0 ? 120 : 0,
            isSafetyAlert: chunkAlert,
            paragraphIndex: pIdx
          });
          firstChunkOfPara = false;
        }
        buffer = sent;
      }

      if (isLastSentInPara && buffer) {
        const chunkAlert = paraIsAlert || isSafetyAlertText(buffer);
        pushChunk({
          text: buffer,
          pauseAfterMs: isLastPara ? 0 : interParagraphPauseMs,
          prePauseMs: firstChunkOfPara && chunkAlert && chunks.length > 0 ? 120 : 0,
          isSafetyAlert: chunkAlert,
          paragraphIndex: pIdx
        });
        firstChunkOfPara = false;
        buffer = '';
      }
    }
  }

  // Ensure the very last chunk has zero trailing pause
  if (chunks.length > 0) {
    chunks[chunks.length - 1].pauseAfterMs = 0;
  }

  return chunks;
}

/**
 * Backward-compatible alias using fluent sentence chunking.
 */
export function splitIntoMelodicPhrases(
  formattedText: string,
  isBotanicalName = false
): MelodicPhrase[] {
  return splitIntoFluentParagraphChunks(formattedText, 'web_sentence', isBotanicalName);
}

/**
 * Builds a deterministic, collision-resistant snippet ID for caching & active highlighting.
 */
export function buildSnippetId(scope: string, text: string): string {
  const normalized = String(text || '').trim().slice(0, 140);
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `snip::${scope}::${(hash >>> 0).toString(36)}`;
}
