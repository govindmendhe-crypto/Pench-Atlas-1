import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Mail,
  ShieldCheck,
  Lock,
  Unlock,
  Volume2,
  Image as ImageIcon,
  Link2,
  Activity,
  Download,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Loader2,
  CheckCircle2,
  Eye,
  EyeOff,
  ArrowLeft,
  Award,
  CloudUpload,
  ExternalLink,
  HardDriveDownload,
  RefreshCw,
  AlertCircle,
  Layers,
  FolderUp
} from 'lucide-react';
import { GrassSpecies, Language } from '../types';
import { PenchTigerReserveLogo } from './PenchTigerReserveLogo';
import { APP_VERSION } from '../services/mobileAppCapabilities';
import {
  DEFAULT_AUDIO_PACK_ZIP_URL,
  DEFAULT_AUDIO_UPDATE_ZIP_URL,
  DEFAULT_PHOTO_PACK_ZIP_URL,
  DEFAULT_PHOTO_UPDATE_ZIP_URL,
  getAudioPackZipUrl,
  getAudioUpdateZipUrl,
  getPhotoPackZipUrl,
  getPhotoUpdateZipUrl,
  isAdminWebPreviewMode,
  resetPackZipUrls,
  setAudioPackZipUrl,
  setAudioUpdateZipUrl,
  setPhotoPackZipUrl,
  setPhotoUpdateZipUrl
} from '../config/offlineMediaConfig';
import {
  AdminAudioExportProgress,
  AudioExportScope,
  buildCombinedAudioZipFromVault,
  clearExportedAudioHistory,
  downloadMergedZipFromServerBank,
  fetchServerAudioBankStatus,
  getActiveAdminAudioExportController,
  getExportedAudioHistoryCount,
  mergePartialAudioZipsIntoVault,
  publishMergedLanguageFromServerBank,
  pullGitHubReleaseIntoServerBank,
  ServerAudioBankStatus,
  startAdminAudioZipExport,
  subscribeAdminAudioExport
} from '../services/adminAudioExporter';
import {
  AdminPhotoExportProgress,
  clearExportedPhotoHistory,
  getActiveAdminPhotoExportController,
  getExportedPhotoHistoryCount,
  PhotoExportScope,
  startAdminPhotoZipExport,
  subscribeAdminPhotoExport
} from '../services/adminPhotoExporter';
import { syncCommunitySpeciesAudioBatch } from '../services/communitySpeciesAudio';
import { offlineCacheService } from '../services/offlineCacheService';
import {
  deleteSavedExportedZip,
  downloadZipBlobNow,
  EXPORTED_ZIP_VAULT_UPDATED_EVENT,
  ExportedZipSlot,
  getSavedExportedZip,
  listSavedExportedZips,
  SavedExportedZipMeta,
  ZIP_SLOT_CONFIG
} from '../services/exportedZipVault';
import {
  getOfflineVoiceVaultStats,
  OfflineVoiceVaultStats
} from '../services/offlineVoiceVault';
import { extractAudioZipBuffer, extractPhotoZipBuffer } from '../services/nativeStorage';
import {
  ApkAudioPackProgress,
  ApkGeneratedAudioZipInfo,
  clearApkRecordedHistory,
  DEFAULT_GITHUB_REPO,
  generatePhoneAudioPackOnApk,
  getApkRecordedSpeciesCount,
  hasNativeApkAudioPackBridge,
  publishLocalApkZipToGitHubDirect,
  publishZipBlobToGitHubDirect,
  saveApkZipToDownloads
} from '../services/apkDirectPackPublisher';

interface AboutDialogModalProps {
  allSpecies: GrassSpecies[];
  currentLang: Language;
  onClose: () => void;
  onOpenMonitor?: () => void;
  onPhotosUpdated?: () => void;
}

const ADMIN_SHA256 = '2cd427dcaeb6924b0a31a907da73234d610acf9d1cf99fac1f3b8869558b5f92';
const ADMIN_FNV_HEX = '6084d9a9';
const ADMIN_DJB_HEX = '1e4a4317';

async function verifyPasscode(input: string): Promise<boolean> {
  const value = input.trim();
  if (!value) return false;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(value);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return hex === ADMIN_SHA256;
    }
  } catch {}
  let h1 = 2166136261 >>> 0;
  let h2 = 5381 >>> 0;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (((h2 << 5) + h2) + c) >>> 0;
  }
  return h1.toString(16) === ADMIN_FNV_HEX && h2.toString(16) === ADMIN_DJB_HEX;
}

type ModalStage = 'about' | 'privacy' | 'passcode' | 'admin';
type AdminTab = 'audio' | 'photos' | 'urls' | 'system';

const SCOPE_OPTIONS: Array<{ id: AudioExportScope; label: string }> = [
  { id: 'all', label: 'All (Full)' },
  { id: 'missing_or_new', label: 'New / Missing' },
  { id: 'community_only', label: 'Community Added' },
  { id: 'grass', label: 'Grasses' },
  { id: 'tree', label: 'Trees' },
  { id: 'medicinal', label: 'Medicinal' },
  { id: 'legume', label: 'Legumes' },
  { id: 'weed', label: 'Weeds' },
  { id: 'climber_parasite', label: 'Vanda & Creepers' },
  { id: 'fungi_algae_lichen', label: 'Fungi & Lichens' }
];

export const AboutDialogModal: React.FC<AboutDialogModalProps> = ({
  allSpecies,
  currentLang,
  onClose,
  onOpenMonitor,
  onPhotosUpdated
}) => {
  const [stage, setStage] = useState<ModalStage>('about');
  const [passInput, setPassInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passError, setPassError] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('audio');

  // Keep latest onClose in a ref so Escape listener NEVER re-subscribes or cancels background exports!
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Persistent singleton exporter subscriptions (survive re-renders & modal close/reopen without cancelling!)
  const [audioExportProgress, setAudioExportProgress] = useState<AdminAudioExportProgress | null>(null);
  const [photoExportProgress, setPhotoExportProgress] = useState<AdminPhotoExportProgress | null>(null);

  // Audio Export Options (Full vs Partial Update — default to quota-friendly New/Missing + MR + 20/day)
  const [audioScope, setAudioScope] = useState<AudioExportScope>('missing_or_new');
  const [audioLangMode, setAudioLangMode] = useState<'all' | 'mr' | 'hi' | 'en' | 'mr_hi' | 'mr_en'>('mr');
  const [audioBatchLimit, setAudioBatchLimit] = useState<number>(20); // 20 = safe daily quota batch; 0 = All
  const [audioHistoryCount, setAudioHistoryCount] = useState<number>(() => getExportedAudioHistoryCount());

  // Photo Export Options (Full vs Partial Update)
  const [photoScope, setPhotoScope] = useState<PhotoExportScope>('missing_or_new');
  const [photoBatchLimit, setPhotoBatchLimit] = useState<number>(0); // 0 = All
  const [photoHistoryCount, setPhotoHistoryCount] = useState<number>(() => getExportedPhotoHistoryCount());

  // Community Species Cloud Kore Audio Sync & Server Publisher Audio Bank
  const [isSyncingCloudAudio, setIsSyncingCloudAudio] = useState(false);
  const [cloudAudioMsg, setCloudAudioMsg] = useState('');
  const [vaultVoiceStats, setVaultVoiceStats] = useState<OfflineVoiceVaultStats>({
    total: 0,
    byLang: { mr: 0, hi: 0, en: 0 }
  });
  const [serverBankStatus, setServerBankStatus] = useState<ServerAudioBankStatus | null>(null);
  const [showSavedClipsLang, setShowSavedClipsLang] = useState<'mr' | 'hi' | 'en' | null>(null);
  const [isPackingVault, setIsPackingVault] = useState(false);
  const [vaultPackMsg, setVaultPackMsg] = useState('');
  const mergeZipInputRef = useRef<HTMLInputElement>(null);

  // Admin: Pack URLs (Full + Partial Update)
  const [audioUrlInput, setAudioUrlInput] = useState<string>(() => getAudioPackZipUrl());
  const [audioUpdateUrlInput, setAudioUpdateUrlInput] = useState<string>(() => getAudioUpdateZipUrl());
  const [photoUrlInput, setPhotoUrlInput] = useState<string>(() => getPhotoPackZipUrl());
  const [photoUpdateUrlInput, setPhotoUpdateUrlInput] = useState<string>(() => getPhotoUpdateZipUrl());
  const [urlSavedMsg, setUrlSavedMsg] = useState('');

  // Admin: System Cache Reset
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheMsg, setCacheMsg] = useState('');

  // Admin: Memory-only server session token (never stored in localStorage/sessionStorage)
  const [adminBearerToken, setAdminBearerToken] = useState<string | null>(null);
  const adminBearerTokenRef = useRef<string | null>(null);
  useEffect(() => {
    adminBearerTokenRef.current = adminBearerToken;
  }, [adminBearerToken]);

  // Admin: Persistent In-App Exported ZIP Vault + Live GitHub Release Status
  const [savedZips, setSavedZips] = useState<SavedExportedZipMeta[]>([]);
  const [releaseStatus, setReleaseStatus] = useState<{
    repo: string;
    hasServerToken: boolean;
    assets: Record<ExportedZipSlot, { exists: boolean; status: number; sizeBytes: number; url: string }>;
  } | null>(null);
  const [isCheckingReleases, setIsCheckingReleases] = useState(false);
  const [activeZipAction, setActiveZipAction] = useState<{
    slot: ExportedZipSlot;
    action: 'install' | 'publish' | 'delete';
  } | null>(null);
  const [zipActionFeedback, setZipActionFeedback] = useState<
    Partial<Record<ExportedZipSlot, { ok: boolean; text: string }>>
  >({});

  const canExportPacks = isAdminWebPreviewMode();

  // Standalone APK Admin: Phone Zero-Token Voice Pack Generator + Option 2 Direct GitHub PAT (memory-only!)
  const [apkAudioLang, setApkAudioLang] = useState<Language>('mr');
  const [apkAudioScope, setApkAudioScope] = useState<'missing_or_new' | 'all'>('missing_or_new');
  const [apkGenRunning, setApkGenRunning] = useState(false);
  const [apkGenPaused, setApkGenPaused] = useState(false);
  const apkGenCancelledRef = useRef(false);
  const apkGenPausedRef = useRef(false);
  const [apkGenProgress, setApkGenProgress] = useState<ApkAudioPackProgress | null>(null);
  const [apkGeneratedZip, setApkGeneratedZip] = useState<ApkGeneratedAudioZipInfo | null>(null);
  const [apkRecordedCount, setApkRecordedCount] = useState<number>(() => getApkRecordedSpeciesCount('mr'));
  const [apkActionMsg, setApkActionMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [apkActionBusy, setApkActionBusy] = useState<'downloads' | 'github' | null>(null);
  const [apkUploadPercent, setApkUploadPercent] = useState<number>(0);

  // Security: Optional Admin-only GitHub PAT held strictly in React component state (never persisted, cleared on lock/unmount)
  const [apkGithubPat, setApkGithubPat] = useState('');
  const [showApkGithubPat, setShowApkGithubPat] = useState(false);

  useEffect(() => {
    setApkRecordedCount(getApkRecordedSpeciesCount(apkAudioLang));
  }, [apkAudioLang]);

  useEffect(() => {
    if (stage !== 'admin') {
      setApkGithubPat('');
      setShowApkGithubPat(false);
    }
  }, [stage]);

  useEffect(() => {
    return () => {
      apkGenCancelledRef.current = true;
      setApkGithubPat('');
    };
  }, []);

  const handleStartApkPhoneAudioPack = async () => {
    if (apkGenRunning) return;
    apkGenCancelledRef.current = false;
    apkGenPausedRef.current = false;
    setApkGenPaused(false);
    setApkGenRunning(true);
    setApkActionMsg(null);
    try {
      const info = await generatePhoneAudioPackOnApk({
        speciesList: allSpecies,
        lang: apkAudioLang,
        scope: apkAudioScope,
        isCancelled: () => apkGenCancelledRef.current,
        isPaused: () => apkGenPausedRef.current,
        onProgress: (p) => setApkGenProgress(p)
      });
      setApkRecordedCount(getApkRecordedSpeciesCount(apkAudioLang));
      if (info) {
        setApkGeneratedZip(info);
        setApkActionMsg({
          ok: true,
          text: `Packed ${info.fileCount} clips (${formatMb(info.sizeBytes)}) into ${info.assetName}. Save to Downloads or Publish to GitHub below.`
        });
      }
    } catch (err: any) {
      setApkActionMsg({
        ok: false,
        text: err?.message || 'Could not generate phone audio pack.'
      });
    } finally {
      setApkGenRunning(false);
      setApkGenPaused(false);
    }
  };

  const handleSaveApkZipToDownloads = async () => {
    if (!apkGeneratedZip || apkActionBusy) return;
    setApkActionBusy('downloads');
    setApkActionMsg({ ok: true, text: 'Saving ZIP to Android Downloads/PenchAtlas...' });
    try {
      const res = await saveApkZipToDownloads(apkGeneratedZip.zipRelPath, apkGeneratedZip.assetName);
      setApkActionMsg({
        ok: true,
        text: `Saved to ${res.savedPath} (${formatMb(res.sizeBytes)}).`
      });
    } catch (err: any) {
      setApkActionMsg({
        ok: false,
        text: err?.message || 'Could not save ZIP to Downloads.'
      });
    } finally {
      setApkActionBusy(null);
    }
  };

  const handleDirectPublishApkZipToGitHub = async () => {
    if (!apkGeneratedZip || apkActionBusy) return;
    if (apkGithubPat.trim().length < 10) {
      setApkActionMsg({
        ok: false,
        text: 'Enter your GitHub Personal Access Token (Contents: Read & Write) above first.'
      });
      return;
    }
    setApkActionBusy('github');
    setApkUploadPercent(5);
    setApkActionMsg({
      ok: true,
      text: `Publishing ${apkGeneratedZip.assetName} to ${DEFAULT_GITHUB_REPO} (${apkGeneratedZip.releaseTag})...`
    });
    try {
      const langTitle =
        apkGeneratedZip.lang === 'mr'
          ? 'Marathi (MR)'
          : apkGeneratedZip.lang === 'hi'
          ? 'Hindi (HI)'
          : 'English (EN)';
      const res = await publishLocalApkZipToGitHubDirect({
        zipRelPath: apkGeneratedZip.zipRelPath,
        repo: DEFAULT_GITHUB_REPO,
        tag: apkGeneratedZip.releaseTag,
        assetName: apkGeneratedZip.assetName,
        releaseTitle: `Pench Atlas Offline Voice Pack — ${langTitle}`,
        releaseNotes: `Compact 24 kbps AAC offline voice pack (${apkGeneratedZip.fileCount} species clips) published directly from Pench Atlas Admin.`,
        githubPat: apkGithubPat,
        onProgress: (pct, detail) => {
          setApkUploadPercent(pct);
          setApkActionMsg({ ok: true, text: detail });
        }
      });
      setApkUploadPercent(100);
      setApkActionMsg({
        ok: true,
        text: `Published live! ${res.assetName} (${formatMb(res.sizeBytes)}) is now live on GitHub Release ${res.tag}.`
      });
    } catch (err: any) {
      setApkActionMsg({
        ok: false,
        text: err?.message || 'Direct GitHub upload failed. Check token scope & network.'
      });
    } finally {
      setApkActionBusy(null);
    }
  };

  const refreshSavedZips = async (tokenOverride?: string | null) => {
    const token = tokenOverride !== undefined ? tokenOverride : adminBearerTokenRef.current;
    const [items, voiceStats, bankStatus] = await Promise.all([
      listSavedExportedZips(),
      getOfflineVoiceVaultStats('Kore'),
      canExportPacks && token ? fetchServerAudioBankStatus(token, allSpecies) : Promise.resolve(null)
    ]);
    setSavedZips(items);
    setVaultVoiceStats(voiceStats);
    if (bankStatus) {
      setServerBankStatus(bankStatus);
      setAudioHistoryCount(getExportedAudioHistoryCount());
    }
  };

  const refreshReleaseStatus = async (tokenOverride?: string | null) => {
    const token = tokenOverride !== undefined ? tokenOverride : adminBearerTokenRef.current;
    if (!canExportPacks || !token) return;
    setIsCheckingReleases(true);
    try {
      const resp = await fetch('/api/admin/github-release-status', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setReleaseStatus(data);
      }
    } catch {}
    finally {
      setIsCheckingReleases(false);
    }
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    const handleVaultUpdated = () => {
      void refreshSavedZips();
    };
    window.addEventListener('keydown', handleEsc);
    window.addEventListener(EXPORTED_ZIP_VAULT_UPDATED_EVENT, handleVaultUpdated);
    const unsubAudio = subscribeAdminAudioExport((snap) => {
      setAudioExportProgress(snap);
      if (snap) {
        setAudioHistoryCount(getExportedAudioHistoryCount());
        if (snap.status === 'done' || snap.status === 'cancelled' || snap.status === 'paused') {
          void refreshSavedZips();
        }
      }
    });
    const unsubPhoto = subscribeAdminPhotoExport((snap) => {
      setPhotoExportProgress(snap);
      if (snap && (snap.status === 'done' || snap.status === 'cancelled')) {
        setPhotoHistoryCount(getExportedPhotoHistoryCount());
        void refreshSavedZips();
      }
    });
    return () => {
      window.removeEventListener('keydown', handleEsc);
      window.removeEventListener(EXPORTED_ZIP_VAULT_UPDATED_EVENT, handleVaultUpdated);
      unsubAudio();
      unsubPhoto();
      // NEVER cancel active ZIP exports on unmount — let them finish reliably in background!
    };
  }, []);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawPass = passInput.trim();
    if (!rawPass) {
      setPassError(true);
      return;
    }

    let ok = false;
    let bearer: string | null = null;

    if (canExportPacks) {
      try {
        const resp = await fetch('/api/admin/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: rawPass })
        });
        if (resp.ok) {
          const data = await resp.json();
          if (typeof data?.token === 'string' && data.token.length > 10) {
            ok = true;
            bearer = data.token;
          }
        } else if (resp.status === 401) {
          ok = false;
        } else {
          ok = await verifyPasscode(rawPass);
        }
      } catch {
        ok = await verifyPasscode(rawPass);
      }
    } else {
      ok = await verifyPasscode(rawPass);
    }

    if (ok) {
      setPassInput('');
      setPassError(false);
      setAdminBearerToken(bearer);
      adminBearerTokenRef.current = bearer;
      setAudioHistoryCount(getExportedAudioHistoryCount());
      setPhotoHistoryCount(getExportedPhotoHistoryCount());
      setStage('admin');
      void refreshSavedZips(bearer);
      if (bearer) {
        void refreshReleaseStatus(bearer);
      }
    } else {
      setPassError(true);
    }
  };

  const resolveAudioLanguages = (): Language[] => {
    switch (audioLangMode) {
      case 'mr':
        return ['mr'];
      case 'hi':
        return ['hi'];
      case 'en':
        return ['en'];
      case 'mr_hi':
        return ['mr', 'hi'];
      case 'mr_en':
        return ['mr', 'en'];
      default:
        return ['mr', 'hi', 'en'];
    }
  };

  const handleStartAudioExport = () => {
    // Union of Server Publisher Audio Bank clips so Day 2+ NEVER re-generates Day 1 clips
    const alreadySavedKeys = new Set<string>();
    if (serverBankStatus?.byLang) {
      const idLookup = new Map<string, string>();
      for (const sp of allSpecies) {
        const safe = sp.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
        idLookup.set(safe, sp.id);
        idLookup.set(sp.id.toLowerCase(), sp.id);
      }
      for (const l of ['mr', 'hi', 'en'] as const) {
        for (const rawId of serverBankStatus.byLang[l]?.speciesIds || []) {
          const canonical = idLookup.get(rawId.toLowerCase()) || rawId;
          alreadySavedKeys.add(`${canonical}::${l}`);
        }
      }
    }
    startAdminAudioZipExport({
      speciesList: allSpecies,
      languages: resolveAudioLanguages(),
      scope: audioScope,
      maxCount: audioBatchLimit > 0 ? audioBatchLimit : undefined,
      alreadySavedKeys,
      adminBearerToken
    });
  };

  const handleStartPhotoExport = () => {
    startAdminPhotoZipExport({
      speciesList: allSpecies,
      scope: photoScope,
      maxCount: photoBatchLimit > 0 ? photoBatchLimit : undefined
    });
  };

  const handleSyncCommunityAudio = async () => {
    if (isSyncingCloudAudio) return;
    setIsSyncingCloudAudio(true);
    setCloudAudioMsg('Checking community species...');
    try {
      const languages = resolveAudioLanguages();
      const res = await syncCommunitySpeciesAudioBatch(
        allSpecies,
        languages,
        (info) => {
          if (info.total === 0) {
            setCloudAudioMsg('No newly added community species found.');
          } else {
            setCloudAudioMsg(`Cloud sync ${info.completed}/${info.total}: ${info.currentName}`);
          }
        },
        adminBearerToken
      );
      setCloudAudioMsg(
        res.total === 0
          ? 'No newly added community species found.'
          : `Synced ${res.published} Kore clip(s) to cloud (${res.skipped} already synced).`
      );
    } catch {
      setCloudAudioMsg('Cloud sync failed. Check network and retry.');
    } finally {
      setIsSyncingCloudAudio(false);
    }
  };

  const handleDownloadMergedLanguageZip = async (lang: 'mr' | 'hi' | 'en' | 'all') => {
    if (isPackingVault) return;
    setIsPackingVault(true);
    setVaultPackMsg(`Preparing 1 merged ${lang.toUpperCase()} ZIP...`);
    try {
      if (adminBearerToken) {
        const res = await downloadMergedZipFromServerBank(adminBearerToken, lang, (msg) => setVaultPackMsg(msg));
        if (res.ok) {
          setVaultPackMsg(res.message);
          await refreshSavedZips(adminBearerToken);
          return;
        }
      }
      // Fallback to local browser IndexedDB Vault packing if server token unavailable
      const res = await buildCombinedAudioZipFromVault({
        speciesList: allSpecies,
        lang,
        downloadLocal: true,
        onStatus: (msg) => setVaultPackMsg(msg)
      });
      setVaultPackMsg(res.message);
      setAudioHistoryCount(getExportedAudioHistoryCount());
      await refreshSavedZips();
    } catch (err: any) {
      setVaultPackMsg(err?.message || 'Could not download merged ZIP.');
    } finally {
      setIsPackingVault(false);
    }
  };

  const handlePublishMergedLanguageToGitHub = async (lang: 'mr' | 'hi' | 'en') => {
    if (isPackingVault) return;
    if (!adminBearerToken) {
      setVaultPackMsg('Lock and unlock Admin Panel in desktop preview to publish.');
      return;
    }
    setIsPackingVault(true);
    setVaultPackMsg(`Merging & publishing ${lang.toUpperCase()} pack to GitHub...`);
    try {
      const res = await publishMergedLanguageFromServerBank(adminBearerToken, lang, (msg) =>
        setVaultPackMsg(msg)
      );
      setVaultPackMsg(res.message);
      if (res.status) setServerBankStatus(res.status);
      await refreshSavedZips(adminBearerToken);
      void refreshReleaseStatus(adminBearerToken);
    } catch (err: any) {
      setVaultPackMsg(err?.message || 'GitHub publish failed.');
    } finally {
      setIsPackingVault(false);
    }
  };

  const handlePullGitHubIntoBank = async (lang: 'mr' | 'hi' | 'en') => {
    if (isPackingVault || !adminBearerToken) return;
    setIsPackingVault(true);
    setVaultPackMsg(`Checking live GitHub release audio-${lang}-v1...`);
    try {
      const res = await pullGitHubReleaseIntoServerBank(adminBearerToken, lang, allSpecies);
      setVaultPackMsg(res.message);
      if (res.status) setServerBankStatus(res.status);
      setAudioHistoryCount(getExportedAudioHistoryCount());
      await refreshSavedZips(adminBearerToken);
    } catch (err: any) {
      setVaultPackMsg(err?.message || 'Failed to sync from GitHub.');
    } finally {
      setIsPackingVault(false);
    }
  };

  const handleMergePartialZipsSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length || isPackingVault) return;
    setIsPackingVault(true);
    setVaultPackMsg(`Merging ${picked.length} partial ZIP file(s)...`);
    try {
      const res = await mergePartialAudioZipsIntoVault(picked, {
        speciesList: allSpecies,
        adminBearerToken,
        onStatus: (msg) => setVaultPackMsg(msg)
      });
      setVaultPackMsg(res.message);
      setAudioHistoryCount(getExportedAudioHistoryCount());
      await refreshSavedZips(adminBearerToken);
    } catch (err: any) {
      setVaultPackMsg(err?.message || 'Failed to merge partial ZIP files.');
    } finally {
      setIsPackingVault(false);
    }
  };

  const handleSaveUrls = () => {
    setAudioUrlInput(setAudioPackZipUrl(audioUrlInput));
    setAudioUpdateUrlInput(setAudioUpdateZipUrl(audioUpdateUrlInput));
    setPhotoUrlInput(setPhotoPackZipUrl(photoUrlInput));
    setPhotoUpdateUrlInput(setPhotoUpdateZipUrl(photoUpdateUrlInput));
    setUrlSavedMsg('Saved');
    setTimeout(() => setUrlSavedMsg(''), 2200);
  };

  const handleResetUrls = () => {
    resetPackZipUrls();
    setAudioUrlInput(DEFAULT_AUDIO_PACK_ZIP_URL);
    setAudioUpdateUrlInput(DEFAULT_AUDIO_UPDATE_ZIP_URL);
    setPhotoUrlInput(DEFAULT_PHOTO_PACK_ZIP_URL);
    setPhotoUpdateUrlInput(DEFAULT_PHOTO_UPDATE_ZIP_URL);
    setUrlSavedMsg('Restored defaults');
    setTimeout(() => setUrlSavedMsg(''), 2200);
  };

  const handleClearCaches = async () => {
    setIsClearingCache(true);
    setCacheMsg('');
    try {
      await offlineCacheService.clearOfflineCache();
      onPhotosUpdated?.();
      setCacheMsg('Cleared');
    } catch {
      setCacheMsg('Error');
    } finally {
      setIsClearingCache(false);
    }
  };

  const formatMb = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
  };

  const setSlotFeedback = (slot: ExportedZipSlot, ok: boolean, text: string) => {
    setZipActionFeedback((prev) => ({ ...prev, [slot]: { ok, text } }));
  };

  const handleRedownloadSavedZip = async (slot: ExportedZipSlot) => {
    const rec = await getSavedExportedZip(slot);
    if (!rec) {
      setSlotFeedback(slot, false, 'Saved ZIP not found. Export once first.');
      return;
    }
    downloadZipBlobNow(rec.blob, rec.filename);
    setSlotFeedback(slot, true, `Downloaded ${rec.filename} instantly (no re-export).`);
  };

  const handleInstallSavedZip = async (slot: ExportedZipSlot) => {
    if (activeZipAction) return;
    setActiveZipAction({ slot, action: 'install' });
    setSlotFeedback(slot, true, 'Installing into app offline storage...');
    try {
      const rec = await getSavedExportedZip(slot);
      if (!rec) {
        setSlotFeedback(slot, false, 'Saved ZIP not found.');
        return;
      }
      const ab = await rec.blob.arrayBuffer();
      const meta =
        rec.kind === 'photos'
          ? await extractPhotoZipBuffer(ab, `vault://${rec.filename}`, undefined, {
              isPartialUpdate: rec.isPartial,
              speciesList: allSpecies
            })
          : await extractAudioZipBuffer(ab, `vault://${rec.filename}`, undefined, {
              isPartialUpdate: rec.isPartial,
              speciesList: allSpecies
            });
      if (rec.kind === 'photos') onPhotosUpdated?.();
      setSlotFeedback(
        slot,
        true,
        `Installed ${meta.installedCount} ${rec.kind === 'photos' ? 'photos' : 'audio files'} into app.`
      );
    } catch (err: any) {
      setSlotFeedback(slot, false, err?.message || 'Install failed.');
    } finally {
      setActiveZipAction(null);
    }
  };

  const handlePublishSavedZip = async (slot: ExportedZipSlot) => {
    if (activeZipAction) return;
    const hasMemoryPat = apkGithubPat.trim().length >= 10;
    if (!adminBearerToken && !hasMemoryPat) {
      setSlotFeedback(
        slot,
        false,
        canExportPacks
          ? 'Lock and unlock again in desktop preview to publish.'
          : 'Enter your optional Admin GitHub PAT in the Audio tab first to publish directly from APK.'
      );
      return;
    }
    setActiveZipAction({ slot, action: 'publish' });
    setSlotFeedback(slot, true, 'Preparing upload...');
    try {
      const rec = await getSavedExportedZip(slot);
      if (!rec) {
        setSlotFeedback(slot, false, 'No saved ZIP in app yet. Export once first.');
        return;
      }

      // Option 2 (Direct from APK via memory-only Admin GitHub PAT)
      if (!adminBearerToken && hasMemoryPat) {
        await publishZipBlobToGitHubDirect({
          blob: rec.blob,
          repo: DEFAULT_GITHUB_REPO,
          tag: rec.releaseTag,
          assetName: rec.filename,
          releaseTitle: `Pench Atlas Pack (${rec.releaseTag})`,
          githubPat: apkGithubPat,
          onProgress: (msg) => setSlotFeedback(slot, true, msg)
        });
        setSlotFeedback(slot, true, `Published live to GitHub (${rec.releaseTag})!`);
        return;
      }

      const CHUNK_SIZE = 6 * 1024 * 1024; // 6 MB per chunk (safely below 32 MB proxy limit)
      const totalBytes = rec.blob.size;
      const totalChunks = Math.max(1, Math.ceil(totalBytes / CHUNK_SIZE));

      // 1. Initialize server upload session
      const initResp = await fetch('/api/admin/publish-github-release/init', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminBearerToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          releaseTag: rec.releaseTag,
          fileName: rec.filename,
          totalBytes,
          totalChunks
        })
      });
      const initData = await initResp.json().catch(() => ({}));
      if (!initResp.ok || !initData?.uploadId) {
        setSlotFeedback(
          slot,
          false,
          initData?.error ||
            (initResp.ok
              ? 'Server is still starting or GITHUB_TOKEN is missing in Secrets. Wait 5 seconds, refresh, and try again.'
              : `Upload init failed (HTTP ${initResp.status}).`)
        );
        return;
      }

      const uploadId: string = initData.uploadId;

      // 2. Upload each 6 MB chunk sequentially with 1 retry on transient network hiccup
      let uploadedBytes = 0;
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(totalBytes, start + CHUNK_SIZE);
        const slice = rec.blob.slice(start, end);
        const pct = Math.min(95, Math.round((uploadedBytes / Math.max(1, totalBytes)) * 95));
        setSlotFeedback(
          slot,
          true,
          `Uploading part ${i + 1}/${totalChunks} (${pct}% · ${formatMb(uploadedBytes)} / ${formatMb(totalBytes)})...`
        );

        let chunkOk = false;
        let lastErr = '';
        for (let attempt = 0; attempt < 2; attempt++) {
          const chunkResp = await fetch('/api/admin/publish-github-release/chunk', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${adminBearerToken}`,
              'Content-Type': 'application/octet-stream',
              'X-Upload-Id': uploadId,
              'X-Chunk-Index': String(i)
            },
            body: slice
          });
          if (chunkResp.ok) {
            chunkOk = true;
            break;
          }
          const errJson = await chunkResp.json().catch(() => ({}));
          lastErr = errJson?.error || `Part ${i + 1} failed (HTTP ${chunkResp.status}).`;
          if (chunkResp.status < 500 && chunkResp.status !== 429) break;
          await new Promise((r) => setTimeout(r, 800));
        }

        if (!chunkOk) {
          setSlotFeedback(slot, false, lastErr || 'Chunk upload failed.');
          return;
        }
        uploadedBytes = end;
      }

      // 3. Finalize & stream from server directly to GitHub Releases
      setSlotFeedback(slot, true, `Uploading ${formatMb(totalBytes)} to GitHub Release (${rec.releaseTag})...`);
      const completeResp = await fetch('/api/admin/publish-github-release/complete', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminBearerToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ uploadId })
      });
      const completeData = await completeResp.json().catch(() => ({}));
      if (!completeResp.ok) {
        setSlotFeedback(
          slot,
          false,
          completeData?.error || `GitHub publish failed (HTTP ${completeResp.status}).`
        );
        return;
      }

      setSlotFeedback(slot, true, `Published live to GitHub (${rec.releaseTag})!`);
      void refreshReleaseStatus();
    } catch (err: any) {
      setSlotFeedback(slot, false, err?.message || 'Upload error. Check network and retry.');
    } finally {
      setActiveZipAction(null);
    }
  };

  const handleDeleteSavedZip = async (slot: ExportedZipSlot) => {
    if (activeZipAction) return;
    setActiveZipAction({ slot, action: 'delete' });
    try {
      await deleteSavedExportedZip(slot);
      await refreshSavedZips();
      setSlotFeedback(slot, true, 'Removed saved ZIP from vault.');
    } finally {
      setActiveZipAction(null);
    }
  };

  const renderSavedZipsSection = (kind: 'audio' | 'photos') => {
    const slots: ExportedZipSlot[] =
      kind === 'photos'
        ? ['photos_full', 'photos_update']
        : ['audio_mr', 'audio_hi', 'audio_en', 'audio_full', 'audio_update'];
    const repo = releaseStatus?.repo || 'umapaulzagde-sys/Pench-Atlas';

    return (
      <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-white">Saved ZIPs &amp; GitHub Status</span>
          {canExportPacks && adminBearerToken && (
            <button
              type="button"
              onClick={() => void refreshReleaseStatus()}
              disabled={isCheckingReleases}
              className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isCheckingReleases ? 'animate-spin' : ''}`} />
              <span>Check</span>
            </button>
          )}
        </div>

        <div className="space-y-2">
          {slots.map((slot) => {
            const cfg = ZIP_SLOT_CONFIG[slot];
            const saved = savedZips.find((z) => z.slot === slot);
            const ghAsset = releaseStatus?.assets?.[slot];
            const feedback = zipActionFeedback[slot];
            const isBusy = activeZipAction?.slot === slot;

            return (
              <div
                key={slot}
                className="rounded-xl bg-black/30 border border-white/10 p-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {cfg.label}
                    </div>
                    <div className="font-mono text-[10px] text-emerald-200/70 truncate">
                      {cfg.releaseTag} / {cfg.filename}
                    </div>
                  </div>
                  {ghAsset ? (
                    ghAsset.exists ? (
                      <span className="shrink-0 text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 rounded-lg">
                        Live · {formatMb(ghAsset.sizeBytes)}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded-lg">
                        Not on GitHub
                      </span>
                    )
                  ) : null}
                </div>

                {saved ? (
                  <>
                    <div className="text-[11px] text-emerald-100/80 tabular-nums">
                      Saved in App: {saved.fileCount} files · {formatMb(saved.sizeBytes)} ·{' '}
                      {new Date(saved.savedAt).toLocaleDateString()}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleRedownloadSavedZip(slot)}
                        disabled={isBusy}
                        className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleInstallSavedZip(slot)}
                        disabled={isBusy}
                        className="min-h-[32px] px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy && activeZipAction?.action === 'install' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <HardDriveDownload className="w-3 h-3" />
                        )}
                        <span>Install</span>
                      </button>
                      {canExportPacks && (
                        <button
                          type="button"
                          onClick={() => void handlePublishSavedZip(slot)}
                          disabled={isBusy}
                          className="min-h-[32px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#1A1202] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy && activeZipAction?.action === 'publish' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <CloudUpload className="w-3 h-3" />
                          )}
                          <span>Publish</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteSavedZip(slot)}
                        disabled={isBusy}
                        aria-label={`Delete saved ${cfg.filename}`}
                        className="min-h-[32px] px-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-rose-200 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-emerald-200/55">
                    Not saved in app yet. Export once above and it stays permanently stored here.
                  </p>
                )}

                {feedback && (
                  <p
                    className={`text-[11px] flex items-start gap-1.5 ${
                      feedback.ok ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {!feedback.ok && <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    <span>{feedback.text}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {kind === 'photos' ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-2.5 space-y-1.5">
            <p className="text-[11px] text-emerald-100/90 leading-snug">
              Auto-build Photo Pack on GitHub (no local download or upload needed):
            </p>
            <a
              href={`https://github.com/${repo}/actions/workflows/publish-photo-pack.yml`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline"
            >
              <span>Open GitHub Actions → Run Workflow</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        ) : (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-2.5 space-y-1.5">
            <p className="text-[11px] text-amber-100/90 leading-snug">
              Auto-build Kore Voice Pack on GitHub (resumes &amp; merges clips automatically):
            </p>
            <a
              href={`https://github.com/${repo}/actions/workflows/publish-audio-pack.yml`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 hover:text-amber-200 underline"
            >
              <span>Open GitHub Actions → Run Audio Workflow</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {releaseStatus && !releaseStatus.hasServerToken && (
          <div className="text-[11px] text-amber-200/80 leading-snug space-y-1">
            <p>
              To enable 1-click Publish here, add <code className="font-mono">GITHUB_TOKEN</code> in
              server Secrets — or upload the downloaded ZIP directly on{' '}
              <a
                href={`https://github.com/${repo}/releases`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-300 underline font-semibold"
              >
                GitHub Releases
              </a>
              .
            </p>
          </div>
        )}
      </div>
    );
  };

  const audioIsRunning =
    Boolean(audioExportProgress) &&
    ['running', 'paused', 'packing'].includes(audioExportProgress!.status);
  const photoIsRunning =
    Boolean(photoExportProgress) &&
    ['running', 'paused', 'packing'].includes(photoExportProgress!.status);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="About"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/84 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-[28px] bg-[#081F15] border border-white/14 shadow-[0_24px_64px_rgba(0,0,0,0.65)] text-white overflow-hidden">
        {/* Compact Dialog Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            {stage !== 'about' && (
              <button
                type="button"
                onClick={() => {
                  setStage('about');
                  setAdminBearerToken(null);
                  setPassError(false);
                  setPassInput('');
                }}
                aria-label="Back"
                className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-emerald-100 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display-atlas text-base font-semibold tracking-tight text-white truncate">
              {stage === 'about'
                ? currentLang === 'mr'
                  ? 'अ‍ॅप माहिती'
                  : currentLang === 'hi'
                  ? 'ऐप परिचय'
                  : 'About'
                : stage === 'privacy'
                ? currentLang === 'mr'
                  ? 'गोपनीयता'
                  : currentLang === 'hi'
                  ? 'गोपनीयता'
                  : 'Privacy'
                : stage === 'passcode'
                ? 'Unlock'
                : 'Control Panel'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-emerald-100 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* STAGE 1: Clean About View */}
        {stage === 'about' && (
          <div className="p-5 space-y-5">
            <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
              <div className="p-2 rounded-full bg-white/[0.04] border border-emerald-400/20">
                <PenchTigerReserveLogo size={64} />
              </div>
              <div data-no-dom-translate="true">
                <h3 className="font-display-atlas text-base font-bold text-white">
                  Flora and Grassland (Pench)
                </h3>
                <p className="text-xs text-emerald-200/65 mt-0.5 tabular-nums">
                  v{APP_VERSION} · {allSpecies.length} Species
                </p>
              </div>
            </div>

            {/* Concise Attribution Block */}
            <div
              data-no-dom-translate="true"
              className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2.5 text-center"
            >
              <div className="inline-flex items-center justify-center gap-1.5 text-emerald-300">
                <Award className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold text-emerald-100">
                  Compiled and designed by Govind Mendhe
                </span>
              </div>
              <p className="text-xs text-emerald-200/75">
                Forest Guard, Pench Tiger Reserve
              </p>
              <a
                href="mailto:govind.mendhe@gmail.com"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 transition-colors pt-1"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>govind.mendhe@gmail.com</span>
              </a>
            </div>

            {/* Minimal Bottom Actions Row (Privacy + Discreet Unlabelled Lock Icon) */}
            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => setStage('privacy')}
                className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-emerald-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {currentLang === 'mr'
                    ? 'गोपनीयता'
                    : currentLang === 'hi'
                    ? 'गोपनीयता'
                    : 'Privacy'}
                </span>
              </button>

              {/* Subtle unlabelled lock trigger — zero text hint for regular users */}
              <button
                type="button"
                onClick={() => {
                  setPassInput('');
                  setPassError(false);
                  setStage('passcode');
                }}
                aria-label="Restricted access"
                className="w-9 h-9 rounded-xl text-emerald-100/25 hover:text-emerald-200/70 hover:bg-white/[0.06] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 2: Concise Privacy View (Play Store & AdMob Compliant) */}
        {stage === 'privacy' && (
          <div className="p-5 space-y-4 text-xs text-emerald-100/85 leading-relaxed">
            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  {currentLang === 'mr'
                    ? 'अ‍ॅप वापरण्यासाठी कोणतेही खाते किंवा Google लॉगिन आवश्यक नाही. आम्ही तुमचा कोणताही वैयक्तिक डेटा किंवा ईमेल गोळा करत नाही.'
                    : currentLang === 'hi'
                    ? 'ऐप उपयोग के लिए किसी खाते या Google साइन-इन की आवश्यकता नहीं है। हम आपका कोई भी व्यक्तिगत डेटा या ईमेल एकत्र नहीं करते।'
                    : 'No account or Google Sign-In is required anywhere in the app. We do not collect any personal profile, email, or login credentials.'}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  {currentLang === 'mr'
                    ? 'अँड्रॉइड अ‍ॅपमध्ये तळाशी Google AdMob ची लहान बॅनर जाहिरात दाखवली जाते. Google AdMob जाहिरात दाखवण्यासाठी डिव्हाइस अ‍ॅडव्हर्टायझिंग आयडी वापरू शकते.'
                    : currentLang === 'hi'
                    ? 'एंड्रॉइड ऐप में नीचे Google AdMob का छोटा बैनर विज्ञापन दिखाया जाता है। Google AdMob विज्ञापन हेतु डिवाइस एडवरटाइज़िंग आईडी का उपयोग कर सकता है।'
                    : 'The native Android app displays a small bottom banner ad via Google AdMob, which may use your device Advertising ID per Google Privacy & Ads Policy.'}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  {currentLang === 'mr'
                    ? 'ऑफलाईन फोटो व आवाज पॅक केवळ तुमच्या फोन स्टोरेजमध्ये (GrassFieldNotebook/) साठवले जातात आणि तुम्ही ते कधीही काढून टाकू शकता.'
                    : currentLang === 'hi'
                    ? 'ऑफ़लाइन फोटो और ऑडियो पैक केवल आपके फ़ोन स्टोरेज (GrassFieldNotebook/) में सहेजे जाते हैं और आप इन्हें कभी भी हटा सकते हैं।'
                    : 'Offline photo and audio packs are stored locally inside your device storage (GrassFieldNotebook/) and can be deleted anytime from Settings.'}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  {currentLang === 'mr'
                    ? 'हा स्वतंत्र शैक्षणिक वनस्पती अभ्यास अ‍ॅप आहे — कोणताही अधिकृत शासकीय किंवा वन विभागाचा अ‍ॅप नाही.'
                    : currentLang === 'hi'
                    ? 'यह एक स्वतंत्र शैक्षणिक वनस्पति अध्ययन ऐप है — यह कोई आधिकारिक सरकारी या वन विभाग ऐप नहीं है।'
                    : 'Independent educational botanical study atlas — not an official government or Forest Department application.'}
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-200/80">
              <a
                href="mailto:umapaulzagde@gmail.com"
                className="underline hover:text-white"
              >
                umapaulzagde@gmail.com
              </a>
              <a
                href="./privacy-policy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-white"
              >
                {currentLang === 'mr' ? 'संपूर्ण गोपनीयता धोरण' : currentLang === 'hi' ? 'पूर्ण गोपनीयता नीति' : 'Full Privacy Policy'}
              </a>
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-white"
              >
                Google Ads Privacy
              </a>
            </div>
          </div>
        )}

        {/* STAGE 3: Hidden Passcode Entry Dialog (Zero Hints) */}
        {stage === 'passcode' && (
          <form onSubmit={handleUnlockSubmit} className="p-5 space-y-4" data-no-dom-translate="true">
            <div className="flex flex-col items-center text-center gap-2 py-1">
              <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/12 flex items-center justify-center text-emerald-300">
                <Lock className="w-5 h-5" />
              </div>
            </div>

            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={passInput}
                onChange={(e) => {
                  setPassInput(e.target.value);
                  setPassError(false);
                }}
                autoFocus
                autoComplete="off"
                placeholder="••••••••"
                className={`w-full min-h-[44px] pl-4 pr-11 rounded-2xl bg-white/[0.07] border text-sm text-white placeholder:text-emerald-100/35 focus:outline-none focus:ring-2 transition-colors ${
                  passError
                    ? 'border-rose-400/70 focus:ring-rose-400'
                    : 'border-white/15 focus:ring-emerald-400'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-emerald-200/70 hover:text-white cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {passError && (
              <p className="text-xs text-rose-300 text-center font-medium">
                Incorrect password
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-[#041E11] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Unlock className="w-4 h-4" />
              <span>Unlock</span>
            </button>
          </form>
        )}

        {/* STAGE 4: Unlocked Admin Control Panel (Hidden until passcode verified) */}
        {stage === 'admin' && (
          <div className="p-4 sm:p-5 space-y-4 max-h-[78vh] overflow-y-auto" data-no-dom-translate="true">
            {/* Symbolic 4-Tab Bar */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-white/[0.06] border border-white/10">
              {(
                [
                  { id: 'audio', label: 'Audio', icon: Volume2 },
                  { id: 'photos', label: 'Photos', icon: ImageIcon },
                  { id: 'urls', label: 'URLs', icon: Link2 },
                  { id: 'system', label: 'System', icon: Activity }
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = adminTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAdminTab(tab.id)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-[#041E11]'
                        : 'text-emerald-100/75 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Audio ZIP Exporter (Full + Partial Update + Cloud Kore Sync) */}
            {adminTab === 'audio' && (
              <div className="space-y-3">
                <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">Kore Audio ZIP (WAV)</span>
                    <span className="text-xs font-mono text-emerald-300 tabular-nums">
                      {allSpecies.length} species
                    </span>
                  </div>

                  {!canExportPacks ? (
                    <div className="space-y-3 text-xs">
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-3 space-y-1">
                        <p className="font-bold text-emerald-200">
                          Phone Zero-Token Voice Pack Builder (Android APK)
                        </p>
                        <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                          Records your phone&apos;s Google neural voice offline with 0 AI tokens, compresses each species to ~55 KB AAC (.m4a), and packs a standard offline ZIP (~22–28 MB total) that works on every user&apos;s mobile.
                        </p>
                      </div>

                      {!hasNativeApkAudioPackBridge() && (
                        <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded-xl p-2.5">
                          This installed APK is an older build. Rebuild via GitHub Actions to enable on-phone audio pack recording &amp; direct GitHub upload.
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-emerald-200/80">
                            Voice Language
                          </label>
                          <select
                            value={apkAudioLang}
                            onChange={(e) => setApkAudioLang(e.target.value as Language)}
                            disabled={apkGenRunning}
                            className="w-full min-h-[36px] px-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                          >
                            <option value="mr" className="bg-[#081F15]">Marathi (MR · audio-mr-v1)</option>
                            <option value="hi" className="bg-[#081F15]">Hindi (HI · audio-hi-v1)</option>
                            <option value="en" className="bg-[#081F15]">English (EN · audio-en-v1)</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-emerald-200/80">
                            Scope ({apkRecordedCount} saved)
                          </label>
                          <select
                            value={apkAudioScope}
                            onChange={(e) => setApkAudioScope(e.target.value as 'missing_or_new' | 'all')}
                            disabled={apkGenRunning}
                            className="w-full min-h-[36px] px-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                          >
                            <option value="missing_or_new" className="bg-[#081F15]">New / Remaining Only</option>
                            <option value="all" className="bg-[#081F15]">Re-record All Species</option>
                          </select>
                        </div>
                      </div>

                      {apkGenProgress && (
                        <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-1.5">
                          <div className="flex items-center justify-between font-semibold">
                            <span className="tabular-nums">
                              {apkGenProgress.processed} / {apkGenProgress.total} · {apkGenProgress.generatedCount} OK
                              {apkGenProgress.failedCount > 0 ? ` · ${apkGenProgress.failedCount} skipped` : ''}
                            </span>
                            <span className="font-mono text-amber-300 tabular-nums">
                              {apkGenProgress.percent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-white/12 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-amber-400 rounded-full transition-all"
                              style={{ width: `${Math.max(3, Math.min(100, apkGenProgress.percent))}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-emerald-100/80 truncate">
                            {apkGenProgress.currentLabel}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {!apkGenRunning ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleStartApkPhoneAudioPack()}
                              disabled={!hasNativeApkAudioPackBridge()}
                              className="flex-1 min-h-[42px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#1A1202] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Volume2 className="w-4 h-4" />
                              <span>Generate {apkAudioLang.toUpperCase()} Voice Pack (0 Tokens)</span>
                            </button>
                            {apkRecordedCount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  clearApkRecordedHistory(apkAudioLang);
                                  setApkRecordedCount(0);
                                  setApkActionMsg({ ok: true, text: `Cleared ${apkAudioLang.toUpperCase()} recording history.` });
                                }}
                                title="Reset recorded progress for this language"
                                className="min-h-[42px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-emerald-100 text-xs inline-flex items-center justify-center cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const next = !apkGenPausedRef.current;
                                apkGenPausedRef.current = next;
                                setApkGenPaused(next);
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {apkGenPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                              <span>{apkGenPaused ? 'Resume' : 'Pause'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                apkGenCancelledRef.current = true;
                              }}
                              className="min-h-[40px] px-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Stop</span>
                            </button>
                          </>
                        )}
                      </div>

                      {/* Option 2 (Direct from APK): Optional Memory-Only Admin GitHub PAT */}
                      <div className="pt-2.5 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-200 inline-flex items-center gap-1.5">
                            <CloudUpload className="w-3.5 h-3.5" />
                            <span>Direct GitHub Release Upload (Admin PAT)</span>
                          </span>
                          {apkGithubPat && (
                            <button
                              type="button"
                              onClick={() => setApkGithubPat('')}
                              className="text-[10px] font-semibold text-rose-300 hover:underline cursor-pointer"
                            >
                              Clear Token
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-emerald-100/70 leading-snug">
                          Optional: paste a fine-grained GitHub PAT (Repository: <span className="font-mono text-emerald-200">{DEFAULT_GITHUB_REPO}</span>, Contents: Read &amp; Write). Kept in memory only—never saved or bundled in the APK.
                        </p>
                        <div className="relative">
                          <input
                            type={showApkGithubPat ? 'text' : 'password'}
                            value={apkGithubPat}
                            onChange={(e) => setApkGithubPat(e.target.value)}
                            placeholder="github_pat_... (memory only)"
                            autoComplete="off"
                            spellCheck={false}
                            className="w-full min-h-[38px] pl-3 pr-9 rounded-xl bg-black/45 border border-white/15 text-white text-xs font-mono placeholder:text-emerald-100/35 focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() => setShowApkGithubPat((v) => !v)}
                            aria-label="Toggle token visibility"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-200/70 hover:text-white cursor-pointer"
                          >
                            {showApkGithubPat ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>

                        {apkGeneratedZip && (
                          <div className="rounded-xl bg-black/35 border border-emerald-400/25 p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-white truncate">{apkGeneratedZip.assetName}</span>
                              <span className="font-mono text-emerald-300 shrink-0 tabular-nums">
                                {apkGeneratedZip.fileCount} clips · {formatMb(apkGeneratedZip.sizeBytes)}
                              </span>
                            </div>
                            {apkActionBusy === 'github' && apkUploadPercent > 0 && (
                              <div className="w-full h-1.5 bg-white/12 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-400 rounded-full transition-all"
                                  style={{ width: `${Math.min(100, Math.max(5, apkUploadPercent))}%` }}
                                />
                              </div>
                            )}
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSaveApkZipToDownloads()}
                                disabled={Boolean(apkActionBusy)}
                                className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/18 disabled:opacity-45 text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                {apkActionBusy === 'downloads' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5 text-emerald-300" />
                                )}
                                <span>Save to Downloads</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDirectPublishApkZipToGitHub()}
                                disabled={Boolean(apkActionBusy) || apkGithubPat.trim().length < 10}
                                className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 text-[#041E11] font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                {apkActionBusy === 'github' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CloudUpload className="w-3.5 h-3.5" />
                                )}
                                <span>Publish to GitHub ({apkGeneratedZip.releaseTag})</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {apkActionMsg && (
                          <p
                            className={`text-[11px] leading-relaxed rounded-lg px-2.5 py-2 border ${
                              apkActionMsg.ok
                                ? 'bg-emerald-500/12 border-emerald-400/25 text-emerald-200'
                                : 'bg-rose-500/12 border-rose-400/30 text-rose-200'
                            }`}
                          >
                            {apkActionMsg.text}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Scope + Language + Batch controls */}
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-emerald-200/80">
                            Scope (Full / Partial)
                          </label>
                          <select
                            value={audioScope}
                            onChange={(e) => setAudioScope(e.target.value as AudioExportScope)}
                            disabled={audioIsRunning}
                            className="w-full min-h-[36px] px-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                          >
                            {SCOPE_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id} className="bg-[#081F15]">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-emerald-200/80">
                            Language &amp; Batch
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={audioLangMode}
                              onChange={(e) =>
                                setAudioLangMode(
                                  e.target.value as 'all' | 'mr' | 'hi' | 'en' | 'mr_hi' | 'mr_en'
                                )
                              }
                              disabled={audioIsRunning}
                              className="min-h-[36px] px-2 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                            >
                              <option value="all" className="bg-[#081F15]">MR+HI+EN</option>
                              <option value="mr" className="bg-[#081F15]">MR</option>
                              <option value="hi" className="bg-[#081F15]">HI</option>
                              <option value="en" className="bg-[#081F15]">EN</option>
                              <option value="mr_hi" className="bg-[#081F15]">MR+HI</option>
                              <option value="mr_en" className="bg-[#081F15]">MR+EN</option>
                            </select>
                            <select
                              value={audioBatchLimit}
                              onChange={(e) => setAudioBatchLimit(Number(e.target.value))}
                              disabled={audioIsRunning}
                              className="min-h-[36px] px-2 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                            >
                              <option value={15} className="bg-[#081F15]">15 / day</option>
                              <option value={20} className="bg-[#081F15]">20 / day</option>
                              <option value={50} className="bg-[#081F15]">50</option>
                              <option value={100} className="bg-[#081F15]">100</option>
                              <option value={0} className="bg-[#081F15]">All</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {audioExportProgress && (
                        <div
                          className={`space-y-1.5 rounded-xl p-3 text-xs border ${
                            audioExportProgress.status === 'error'
                              ? 'bg-rose-950/40 border-rose-400/35'
                              : audioExportProgress.status === 'paused' &&
                                  audioExportProgress.pauseReason &&
                                  audioExportProgress.pauseReason !== 'manual'
                                ? 'bg-amber-950/40 border-amber-400/40'
                                : 'bg-black/35 border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="tabular-nums">
                              {audioExportProgress.completed} / {audioExportProgress.total} clips ·{' '}
                              {audioExportProgress.succeeded} OK
                              {audioExportProgress.skipped > 0
                                ? ` · ${audioExportProgress.skipped} skipped`
                                : ''}
                            </span>
                            <span className="font-mono text-amber-300 tabular-nums">
                              {audioExportProgress.percent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-white/12 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-amber-400 rounded-full transition-all"
                              style={{ width: `${Math.max(3, Math.min(100, audioExportProgress.percent))}%` }}
                            />
                          </div>
                          <p
                            className={`text-[11px] break-words leading-relaxed ${
                              audioExportProgress.status === 'error'
                                ? 'text-rose-200'
                                : audioExportProgress.status === 'paused' &&
                                    audioExportProgress.pauseReason &&
                                    audioExportProgress.pauseReason !== 'manual'
                                  ? 'text-amber-200 font-medium'
                                  : 'text-emerald-100/80'
                            }`}
                          >
                            {audioExportProgress.message}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {!audioIsRunning ? (
                          <>
                            <button
                              type="button"
                              onClick={handleStartAudioExport}
                              className="flex-1 min-h-[42px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1A1202] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>
                                {audioScope === 'all'
                                  ? 'Generate Full Audio Batch'
                                  : audioBatchLimit > 0
                                  ? `Generate Next ${audioBatchLimit} New Clips`
                                  : 'Generate All Missing Clips'}
                              </span>
                            </button>
                            {audioExportProgress?.hasBufferedFiles && audioExportProgress.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => void getActiveAdminAudioExportController()?.downloadCurrentZip()}
                                className="min-h-[42px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Save Ready</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const ctrl = getActiveAdminAudioExportController();
                                if (audioExportProgress?.status === 'paused') ctrl?.resume();
                                else ctrl?.pause();
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {audioExportProgress?.status === 'paused' ? (
                                <Play className="w-3.5 h-3.5" />
                              ) : (
                                <Pause className="w-3.5 h-3.5" />
                              )}
                              <span>{audioExportProgress?.status === 'paused' ? 'Resume' : 'Pause'}</span>
                            </button>
                            {audioExportProgress?.hasBufferedFiles && (
                              <button
                                type="button"
                                onClick={() => void getActiveAdminAudioExportController()?.downloadCurrentZip()}
                                className="min-h-[40px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Partial</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => getActiveAdminAudioExportController()?.cancel()}
                              aria-label="Cancel audio export"
                              className="min-h-[40px] px-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>

                      {/* Publisher Audio Bank: Auto-Saves Every Clip + 1-Click Auto-Merge Download & GitHub Publish */}
                      <div className="pt-2.5 border-t border-white/10 space-y-2.5">
                        <input
                          ref={mergeZipInputRef}
                          type="file"
                          multiple
                          accept=".zip,application/zip,application/x-zip-compressed"
                          className="hidden"
                          onChange={(e) => void handleMergePartialZipsSelected(e)}
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-amber-200 inline-flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" />
                            <span>Publisher Audio Bank (Auto-Merged)</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void refreshSavedZips(adminBearerToken)}
                            className="text-[10px] font-semibold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Refresh</span>
                          </button>
                        </div>
                        <p className="text-[11px] text-emerald-100/70 leading-snug">
                          Every clip is auto-compressed to ultra-tiny 16 kbps MP3 (~24× smaller than WAV) and auto-saved in the Server Bank. Daily batches auto-merge into 1 tiny ZIP per language.
                        </p>

                        <div className="space-y-2">
                          {(
                            [
                              { lang: 'mr', title: 'Marathi (MR)', tag: 'audio-mr-v1' },
                              { lang: 'hi', title: 'Hindi (HI)', tag: 'audio-hi-v1' },
                              { lang: 'en', title: 'English (EN)', tag: 'audio-en-v1' }
                            ] as const
                          ).map((item) => {
                            const bankLang = serverBankStatus?.byLang?.[item.lang];
                            const bankCount = bankLang?.count || 0;
                            const vaultCount = vaultVoiceStats.byLang[item.lang] || 0;
                            const mergedCount = Math.max(bankCount, vaultCount);
                            const pct = Math.min(100, Math.round((mergedCount / Math.max(1, allSpecies.length)) * 100));
                            const isExpanded = showSavedClipsLang === item.lang;
                            const savedIds = bankLang?.speciesIds || [];

                            return (
                              <div
                                key={item.lang}
                                className="rounded-xl bg-black/35 border border-white/10 p-2.5 space-y-2 text-[11px]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="font-bold text-white">{item.title}</span>
                                    <span className="ml-1.5 font-mono text-[10px] text-emerald-300 tabular-nums">
                                      {mergedCount} / {allSpecies.length} ({pct}%)
                                      {bankLang?.sizeBytes
                                        ? ` · ${
                                            bankLang.sizeBytes >= 1024 * 1024
                                              ? `${(bankLang.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                                              : `${Math.max(1, Math.round(bankLang.sizeBytes / 1024))} KB`
                                          }`
                                        : ''}
                                    </span>
                                  </div>
                                  {savedIds.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setShowSavedClipsLang(isExpanded ? null : item.lang)}
                                      className="text-[10px] font-semibold text-amber-200 hover:underline cursor-pointer shrink-0"
                                    >
                                      {isExpanded ? 'Hide list' : `View ${savedIds.length} saved`}
                                    </button>
                                  )}
                                </div>

                                <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 rounded-full transition-all"
                                    style={{ width: `${mergedCount > 0 ? Math.max(3, pct) : 0}%` }}
                                  />
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadMergedLanguageZip(item.lang)}
                                    disabled={isPackingVault || audioIsRunning || mergedCount === 0}
                                    className="min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/18 disabled:opacity-40 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Download className="w-3 h-3 text-emerald-300" />
                                    <span>1 Merged ZIP</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handlePublishMergedLanguageToGitHub(item.lang)}
                                    disabled={isPackingVault || audioIsRunning || mergedCount === 0}
                                    title={`Auto-merges with any existing ${item.tag} on GitHub and publishes 1 unified ZIP`}
                                    className="min-h-[30px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#1A1202] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <CloudUpload className="w-3 h-3" />
                                    <span>Merge &amp; Publish GH</span>
                                  </button>
                                  {adminBearerToken && (
                                    <button
                                      type="button"
                                      onClick={() => void handlePullGitHubIntoBank(item.lang)}
                                      disabled={isPackingVault || audioIsRunning}
                                      title={`Pull already-published clips from GitHub ${item.tag} so you never re-generate them`}
                                      className="min-h-[30px] px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-400/25 text-emerald-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <HardDriveDownload className="w-3 h-3" />
                                      <span>Pull GH</span>
                                    </button>
                                  )}
                                </div>

                                {isExpanded && savedIds.length > 0 && (
                                  <div className="max-h-28 overflow-y-auto rounded-lg bg-black/40 border border-white/10 p-2 text-[10px] text-emerald-100/80 space-y-0.5">
                                    {savedIds.map((sid, idx) => {
                                      const sp = allSpecies.find(
                                        (s) => s.id.toLowerCase().replace(/[^a-z0-9_-]/g, '_') === sid.toLowerCase()
                                      );
                                      return (
                                        <div key={sid} className="flex items-center justify-between gap-2 truncate">
                                          <span className="truncate">
                                            {idx + 1}. {sp ? `${sp.marathiName} (${sp.scientificName})` : sid}
                                          </span>
                                          <span className="font-mono text-emerald-300/80 shrink-0">.mp3</span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {adminBearerToken && (serverBankStatus?.total || 0) > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (isPackingVault) return;
                              setIsPackingVault(true);
                              setVaultPackMsg('Bundling compact Kore MP3 clips into app (zero-download offline)...');
                              try {
                                const resp = await fetch('/api/admin/audio-bank/bundle-local', {
                                  method: 'POST',
                                  headers: { Authorization: `Bearer ${adminBearerToken}` }
                                });
                                const d = await resp.json().catch(() => ({}));
                                if (!resp.ok) throw new Error(d?.error || `HTTP ${resp.status}`);
                                const sizeMb = ((d.totalBytes || 0) / (1024 * 1024)).toFixed(2);
                                setVaultPackMsg(
                                  `Bundled ${d.copied || 0} compact Kore MP3 clips (${sizeMb} MB) into app — plays offline without any ZIP download!`
                                );
                              } catch (err: any) {
                                setVaultPackMsg(err?.message || 'Local bundling failed.');
                              } finally {
                                setIsPackingVault(false);
                              }
                            }}
                            disabled={isPackingVault || audioIsRunning}
                            className="w-full min-h-[36px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <HardDriveDownload className="w-3.5 h-3.5 text-emerald-300" />
                            <span>Bundle Kore Clips Into App (No Sound Pack Needed)</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => mergeZipInputRef.current?.click()}
                          disabled={isPackingVault || audioIsRunning}
                          className="w-full min-h-[36px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isPackingVault ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FolderUp className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          <span>Import &amp; Merge Old Partial ZIPs from PC</span>
                        </button>
                        {vaultPackMsg && (
                          <p className="text-[11px] text-amber-200/95 leading-snug break-words">
                            {vaultPackMsg}
                          </p>
                        )}
                      </div>

                      {/* History reset + 1-click Cloud Kore Sync for new community species */}
                      <div className="pt-2 border-t border-white/10 space-y-2">
                        <button
                          type="button"
                          onClick={handleSyncCommunityAudio}
                          disabled={isSyncingCloudAudio || audioIsRunning}
                          className="w-full min-h-[38px] px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/30 text-emerald-200 font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {isSyncingCloudAudio ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CloudUpload className="w-3.5 h-3.5" />
                          )}
                          <span>Sync New Species Kore Audio to Cloud</span>
                        </button>

                        {cloudAudioMsg && (
                          <p className="text-[11px] text-emerald-200/85 text-center">{cloudAudioMsg}</p>
                        )}

                        {audioHistoryCount > 0 && (
                          <div className="flex items-center justify-between text-[11px] text-emerald-200/65">
                            <span className="tabular-nums">Exported history: {audioHistoryCount}</span>
                            <button
                              type="button"
                              onClick={() => {
                                clearExportedAudioHistory();
                                setAudioHistoryCount(0);
                              }}
                              className="text-amber-300 hover:underline cursor-pointer"
                            >
                              Reset history
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
                {renderSavedZipsSection('audio')}
              </div>
            )}

            {/* Tab 2: HD Photos ZIP Exporter (Full + Partial Update) */}
            {adminTab === 'photos' && (
              <div className="space-y-3">
                <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">HD Photos ZIP (5+ Photos / Species)</span>
                    <span className="text-xs font-mono text-emerald-300 tabular-nums">
                      {allSpecies.length} species
                    </span>
                  </div>

                  {!canExportPacks ? (
                    <p className="text-xs text-amber-200/85">
                      Run exporter in desktop web preview to build full or partial multi-photo HD ZIPs (5+ photos/species).
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="col-span-2 space-y-1">
                          <label className="text-[11px] font-semibold text-emerald-200/80">
                            Scope (Full / Partial)
                          </label>
                          <select
                            value={photoScope}
                            onChange={(e) => setPhotoScope(e.target.value as PhotoExportScope)}
                            disabled={photoIsRunning}
                            className="w-full min-h-[36px] px-2.5 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          >
                            {SCOPE_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id} className="bg-[#081F15]">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-emerald-200/80">
                            Batch
                          </label>
                          <select
                            value={photoBatchLimit}
                            onChange={(e) => setPhotoBatchLimit(Number(e.target.value))}
                            disabled={photoIsRunning}
                            className="w-full min-h-[36px] px-2 rounded-xl bg-black/40 border border-white/15 text-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          >
                            <option value={0} className="bg-[#081F15]">All</option>
                            <option value={50} className="bg-[#081F15]">50</option>
                            <option value={100} className="bg-[#081F15]">100</option>
                          </select>
                        </div>
                      </div>

                      {photoExportProgress && (
                        <div className="space-y-1.5 rounded-xl bg-black/35 border border-white/10 p-3 text-xs">
                          <div className="flex items-center justify-between font-semibold gap-2">
                            <span className="tabular-nums truncate">
                              Species {photoExportProgress.packed}/{photoExportProgress.total} · {photoExportProgress.totalImagesSaved} images saved
                            </span>
                            <span className="font-mono text-emerald-300 tabular-nums shrink-0">
                              {photoExportProgress.percent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-white/12 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-400 rounded-full transition-all"
                              style={{ width: `${Math.max(3, Math.min(100, photoExportProgress.percent))}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-emerald-100/85 break-words">
                            {photoExportProgress.message}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {!photoIsRunning ? (
                          <>
                            <button
                              type="button"
                              onClick={handleStartPhotoExport}
                              className="flex-1 min-h-[42px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#041E11] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>
                                {photoScope === 'all' ? 'Export Full Photos ZIP' : 'Export Partial ZIP'}
                              </span>
                            </button>
                            {photoExportProgress?.hasBufferedFiles && photoExportProgress.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => void getActiveAdminPhotoExportController()?.downloadCurrentZip()}
                                className="min-h-[42px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Save Ready</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const ctrl = getActiveAdminPhotoExportController();
                                if (photoExportProgress?.status === 'paused') ctrl?.resume();
                                else ctrl?.pause();
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {photoExportProgress?.status === 'paused' ? (
                                <Play className="w-3.5 h-3.5" />
                              ) : (
                                <Pause className="w-3.5 h-3.5" />
                              )}
                              <span>{photoExportProgress?.status === 'paused' ? 'Resume' : 'Pause'}</span>
                            </button>
                            {photoExportProgress?.hasBufferedFiles && (
                              <button
                                type="button"
                                onClick={() => void getActiveAdminPhotoExportController()?.downloadCurrentZip()}
                                className="min-h-[40px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Partial</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => getActiveAdminPhotoExportController()?.cancel()}
                              aria-label="Cancel photo export"
                              className="min-h-[40px] px-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>

                      {photoHistoryCount > 0 && (
                        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-emerald-200/65">
                          <span className="tabular-nums">Exported history: {photoHistoryCount}</span>
                          <button
                            type="button"
                            onClick={() => {
                              clearExportedPhotoHistory();
                              setPhotoHistoryCount(0);
                            }}
                            className="text-emerald-300 hover:underline cursor-pointer"
                          >
                            Reset history
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
                {renderSavedZipsSection('photos')}
              </div>
            )}

            {/* Tab 3: Cloud ZIP Pack URLs (Full + Partial Update) */}
            {adminTab === 'urls' && (
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="block font-semibold text-emerald-200">Full Audio ZIP URL</label>
                  <input
                    type="url"
                    value={audioUrlInput}
                    onChange={(e) => setAudioUrlInput(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-black/30 border border-white/15 text-white font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-amber-200">Partial Audio Update ZIP URL</label>
                  <input
                    type="url"
                    value={audioUpdateUrlInput}
                    onChange={(e) => setAudioUpdateUrlInput(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-black/30 border border-white/15 text-white font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-emerald-200">Full Photos ZIP URL</label>
                  <input
                    type="url"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-black/30 border border-white/15 text-white font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-amber-200">Partial Photos Update ZIP URL</label>
                  <input
                    type="url"
                    value={photoUpdateUrlInput}
                    onChange={(e) => setPhotoUpdateUrlInput(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-black/30 border border-white/15 text-white font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResetUrls}
                    className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/18 text-emerald-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                  <div className="flex items-center gap-2">
                    {urlSavedMsg && <span className="text-emerald-300 font-semibold">{urlSavedMsg}</span>}
                    <button
                      type="button"
                      onClick={handleSaveUrls}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#041E11] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: System Controls */}
            {adminTab === 'system' && (
              <div className="space-y-2.5">
                {onOpenMonitor && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMonitor();
                    }}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-between text-xs font-semibold text-white cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Activity className="w-4 h-4 text-emerald-300" />
                      <span>Health Monitor</span>
                    </span>
                    <span className="text-emerald-300">Open</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClearCaches}
                  disabled={isClearingCache}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-400/25 flex items-center justify-between text-xs font-semibold text-rose-200 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {isClearingCache ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    <span>Clear Media Cache</span>
                  </span>
                  {cacheMsg && <span className="text-emerald-300">{cacheMsg}</span>}
                </button>
              </div>
            )}

            {/* Lock Admin Session */}
            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setAdminBearerToken(null);
                  setStage('about');
                }}
                className="min-h-[36px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-emerald-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
