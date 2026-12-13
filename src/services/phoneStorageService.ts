/**
 * Scoped Phone Folder & File System Service (Android 13–16 Scoped Storage Compliant)
 *
 * Uses `@capacitor/filesystem` with `Directory.Documents` (`Documents/FloraAndGrasslandPench/*`)
 * so user-exported files appear cleanly inside the Android File Manager without requesting
 * deprecated or Play-Store-restricted legacy storage permissions (`READ_EXTERNAL_STORAGE`,
 * `WRITE_EXTERNAL_STORAGE`, or `MANAGE_EXTERNAL_STORAGE`).
 *
 * Subfolders automatically initialized:
 * - Documents/FloraAndGrasslandPench/Exports
 * - Documents/FloraAndGrasslandPench/Backups
 * - Documents/FloraAndGrasslandPench/Reports
 *
 * Supports UTF-8 text, CSV, JSON, KML/GPX, and Base64 PDFs/images with native `@capacitor/share`
 * integration on Android/iOS and a clean browser `<a download>` fallback on desktop web.
 */

import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const PHONE_APP_FOLDER_NAME = 'FloraAndGrasslandPench';
export type PhoneSubfolder = 'Exports' | 'Backups' | 'Reports';

export const PHONE_APP_SUBFOLDERS: readonly PhoneSubfolder[] = [
  'Exports',
  'Backups',
  'Reports'
] as const;

export type SaveFileFormat = 'text' | 'csv' | 'json' | 'kml' | 'gpx' | 'pdf' | 'image' | 'binary';

export interface SaveFileToPhoneOptions {
  /** Destination filename (automatically sanitized against path traversal). */
  fileName: string;
  /** File content: UTF-8 string for text/csv/json/kml/gpx, or Base64 string / data URL / Blob for pdf/image/binary. */
  data: string | Blob;
  /** Target subfolder inside Documents/FloraAndGrasslandPench/ (default: 'Exports'). */
  subfolder?: PhoneSubfolder;
  /** Optional explicit format hint for MIME type & encoding detection. */
  format?: SaveFileFormat;
  /** Optional explicit MIME type override (e.g. 'application/pdf', 'image/png', 'text/csv'). */
  mimeType?: string;
  /** If true, opens the native Android/iOS Share Sheet after writing to Documents. */
  openShareSheet?: boolean;
  /** Share dialog title when `openShareSheet` is true. */
  shareTitle?: string;
  /** Share message text when `openShareSheet` is true. */
  shareText?: string;
}

export interface SaveFileToPhoneResult {
  success: boolean;
  mode: 'capacitor_documents' | 'capacitor_shared' | 'browser_download' | 'failed';
  fileName: string;
  relativePath: string;
  displayPath: string;
  uri?: string;
  error?: string;
}

export interface PhoneFolderSummary {
  rootDisplayPath: string;
  subfolders: Array<{
    name: PhoneSubfolder;
    displayPath: string;
  }>;
  isNativePlatform: boolean;
  initialized: boolean;
}

let foldersInitialized = false;

export function getOfflineFolderDisplayPath(subfolder?: PhoneSubfolder): string {
  return subfolder
    ? `Documents/${PHONE_APP_FOLDER_NAME}/${subfolder}`
    : `Documents/${PHONE_APP_FOLDER_NAME}`;
}

export function getPhoneFolderSummary(): PhoneFolderSummary {
  return {
    rootDisplayPath: getOfflineFolderDisplayPath(),
    subfolders: PHONE_APP_SUBFOLDERS.map((name) => ({
      name,
      displayPath: getOfflineFolderDisplayPath(name)
    })),
    isNativePlatform: Capacitor.isNativePlatform(),
    initialized: foldersInitialized
  };
}

/**
 * Sanitizes a filename to prevent directory traversal or invalid Android FAT/exFAT characters.
 */
export function sanitizePhoneFileName(rawName: string, fallbackExt = 'txt'): string {
  const base = (rawName || '').split(/[\\/]/).pop() || '';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
  if (!cleaned) {
    return `pench_export_${Date.now()}.${fallbackExt}`;
  }
  return cleaned;
}

function inferMimeType(fileName: string, format?: SaveFileFormat, explicitMime?: string): string {
  if (explicitMime) return explicitMime;
  if (format === 'json') return 'application/json;charset=utf-8';
  if (format === 'csv') return 'text/csv;charset=utf-8';
  if (format === 'kml') return 'application/vnd.google-earth.kml+xml;charset=utf-8';
  if (format === 'gpx') return 'application/gpx+xml;charset=utf-8';
  if (format === 'pdf') return 'application/pdf';
  if (format === 'text') return 'text/plain;charset=utf-8';

  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'json':
      return 'application/json;charset=utf-8';
    case 'csv':
      return 'text/csv;charset=utf-8';
    case 'kml':
      return 'application/vnd.google-earth.kml+xml;charset=utf-8';
    case 'gpx':
      return 'application/gpx+xml;charset=utf-8';
    case 'pdf':
      return 'application/pdf';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'zip':
      return 'application/zip';
    default:
      return 'text/plain;charset=utf-8';
  }
}

function isBinaryPayload(fileName: string, format?: SaveFileFormat, data?: string | Blob): boolean {
  if (data instanceof Blob) return true;
  if (format === 'pdf' || format === 'image' || format === 'binary') return true;
  if (typeof data === 'string' && /^data:[^;]+;base64,/i.test(data)) return true;
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'zip', 'mp3', 'wav'].includes(ext);
}

function stripDataUrlPrefix(value: string): string {
  const idx = value.indexOf(',');
  if (value.startsWith('data:') && idx !== -1) {
    return value.slice(idx + 1).trim();
  }
  return value.trim();
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(stripDataUrlPrefix(result));
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode file data'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const clean = stripDataUrlPrefix(base64);
  const byteChars = atob(clean);
  const byteNumbers = new Array<number>(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  return new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
}

function triggerBrowserDownload(blob: Blob, fileName: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  try {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      try {
        document.body.removeChild(anchor);
      } catch {
        // Ignore if already removed
      }
      URL.revokeObjectURL(url);
    }, 1500);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensures the app's Scoped Storage directory hierarchy exists inside `Directory.Documents`:
 * - Documents/FloraAndGrasslandPench/Exports
 * - Documents/FloraAndGrasslandPench/Backups
 * - Documents/FloraAndGrasslandPench/Reports
 */
export async function ensurePhoneAppFolders(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    foldersInitialized = true;
    return true;
  }

  let allReady = true;
  for (const sub of PHONE_APP_SUBFOLDERS) {
    const dirPath = `${PHONE_APP_FOLDER_NAME}/${sub}`;
    try {
      await Filesystem.mkdir({
        path: dirPath,
        directory: Directory.Documents,
        recursive: true
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (!/exist/i.test(msg)) {
        allReady = false;
      }
    }
  }
  foldersInitialized = allReady;
  return allReady;
}

/**
 * Shares an existing file written to `Directory.Documents` via `@capacitor/share`.
 */
export async function shareSavedPhoneFile(options: {
  relativePath: string;
  title?: string;
  text?: string;
  dialogTitle?: string;
}): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const uriResult = await Filesystem.getUri({
      path: options.relativePath,
      directory: Directory.Documents
    });
    if (!uriResult?.uri) return false;
    await Share.share({
      title: options.title || 'Flora and Grassland (Pench)',
      text: options.text || 'Shared from Flora and Grassland (Pench)',
      url: uriResult.uri,
      dialogTitle: options.dialogTitle || options.title || 'Share File'
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Saves UTF-8 text (TXT, CSV, JSON, KML, GPX) or Base64/Blob binary files (PDF, PNG/JPG, ZIP)
 * to `Documents/FloraAndGrasslandPench/<Subfolder>/` on Android/iOS with optional native Share,
 * or triggers a clean browser download fallback on desktop web.
 */
export async function saveFileToPhone(
  options: SaveFileToPhoneOptions
): Promise<SaveFileToPhoneResult> {
  const subfolder: PhoneSubfolder = options.subfolder || 'Exports';
  const safeName = sanitizePhoneFileName(options.fileName);
  const relativePath = `${PHONE_APP_FOLDER_NAME}/${subfolder}/${safeName}`;
  const displayPath = `${getOfflineFolderDisplayPath(subfolder)}/${safeName}`;
  const mimeType = inferMimeType(safeName, options.format, options.mimeType);
  const isBinary = isBinaryPayload(safeName, options.format, options.data);

  if (Capacitor.isNativePlatform()) {
    try {
      await ensurePhoneAppFolders();

      let payloadString: string;
      if (isBinary) {
        payloadString =
          options.data instanceof Blob
            ? await blobToBase64(options.data)
            : stripDataUrlPrefix(options.data);
      } else {
        payloadString =
          options.data instanceof Blob ? await options.data.text() : String(options.data ?? '');
      }

      const writeRes = await Filesystem.writeFile({
        path: relativePath,
        data: payloadString,
        directory: Directory.Documents,
        recursive: true,
        ...(isBinary ? {} : { encoding: Encoding.UTF8 })
      });

      let uri: string | undefined = writeRes.uri;
      if (!uri) {
        try {
          const uriLookup = await Filesystem.getUri({
            path: relativePath,
            directory: Directory.Documents
          });
          uri = uriLookup.uri;
        } catch {
          uri = undefined;
        }
      }

      if (options.openShareSheet && uri) {
        try {
          await Share.share({
            title: options.shareTitle || safeName,
            text: options.shareText || `Saved to ${displayPath}`,
            url: uri,
            dialogTitle: options.shareTitle || 'Share File'
          });
          return {
            success: true,
            mode: 'capacitor_shared',
            fileName: safeName,
            relativePath,
            displayPath,
            uri
          };
        } catch {
          // User dismissed share sheet; file is still saved safely in Documents
        }
      }

      return {
        success: true,
        mode: 'capacitor_documents',
        fileName: safeName,
        relativePath,
        displayPath,
        uri
      };
    } catch (err) {
      return {
        success: false,
        mode: 'failed',
        fileName: safeName,
        relativePath,
        displayPath,
        error: err instanceof Error ? err.message : 'Unable to save file to device Documents folder'
      };
    }
  }

  // Desktop / Web browser fallback download
  try {
    let blob: Blob;
    if (options.data instanceof Blob) {
      blob = options.data;
    } else if (isBinary) {
      blob = base64ToBlob(options.data, mimeType);
    } else {
      blob = new Blob([options.data], { type: mimeType });
    }

    const ok = triggerBrowserDownload(blob, safeName);
    return {
      success: ok,
      mode: ok ? 'browser_download' : 'failed',
      fileName: safeName,
      relativePath,
      displayPath,
      ...(ok ? {} : { error: 'Browser download blocked or unsupported' })
    };
  } catch (err) {
    return {
      success: false,
      mode: 'failed',
      fileName: safeName,
      relativePath,
      displayPath,
      error: err instanceof Error ? err.message : 'Unable to export file'
    };
  }
}

/**
 * Lists files inside one of the app's Scoped Storage Documents subfolders on native devices.
 */
export async function listSavedPhoneFiles(subfolder: PhoneSubfolder = 'Exports'): Promise<string[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    await ensurePhoneAppFolders();
    const res = await Filesystem.readdir({
      path: `${PHONE_APP_FOLDER_NAME}/${subfolder}`,
      directory: Directory.Documents
    });
    return (res.files || [])
      .filter((entry) => entry.type === 'file')
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}
