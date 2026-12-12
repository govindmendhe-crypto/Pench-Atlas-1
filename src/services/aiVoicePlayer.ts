/**
 * Backward-compatible re-export of UniversalAudioPlayer as `aiVoicePlayer`.
 * All existing audio & TTS triggers across Flora and Grassland (Pench) automatically
 * execute through the unified 3-tier UniversalAudioPlayer engine.
 */
export {
  universalAudioPlayer,
  aiVoicePlayer,
  type AiVoicePersona,
  type AiVoiceStatus,
  type AiVoiceEngine,
  type AiSpeechSpeed,
  type AiBriefingMode,
  type AiVoiceSnapshot,
  type TtsQualityBlockInfo,
  type AudioDiagnosticReport
} from './universalAudioPlayer';
