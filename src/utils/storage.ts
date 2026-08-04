import { SanitizationSettings, ProcessedImage } from '../types';

const SETTINGS_KEY = 'inkguard_sanitization_settings_v1';
const PRESETS_KEY = 'inkguard_saved_presets_v1';
const ACTIVE_TAB_KEY = 'inkguard_active_tab_v1';

// Default initial settings
export const DEFAULT_SETTINGS: SanitizationSettings = {
  stripMetadata: true,
  obfuscateAIWatermark: true,
  customMessage: 'Patreon: patreon.com/gooddinesai\nX/Twitter: https://x.com/GooddinesAI\nPixiv: https://www.pixiv.net/en/users/92558104',
  spoofDevice: 'krita',
  customDevice: 'Paint Tool SAI, v2.0',
  preserveResolution: true,
  exportQuality: 1.0,
  optimizeFileSize: true,
  exportFormat: 'jpeg',
  addVisualWatermark: true,
  visualWatermarkText: 'Patreon: patreon.com/gooddinesai\nX/Twitter: https://x.com/GooddinesAI\nPixiv: https://www.pixiv.net/en/users/92558104',
  visualWatermarkOpacity: 0.25,
  visualWatermarkPosition: 'auto',
  visualWatermarkStyle: 'social-pill',
  autoEnhance: false,
  aestheticNoise: true,
  artisticPreprocess: false,
};

// -------------------------------------------------------------
// LOCAL STORAGE - Settings & Configuration Presets
// -------------------------------------------------------------

/** Load stored sanitization settings or default */
export function loadSavedSettings(): SanitizationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch (err) {
    console.warn('[Storage] Failed to load settings from localStorage:', err);
    return DEFAULT_SETTINGS;
  }
}

/** Save current sanitization settings */
export function saveSettings(settings: SanitizationSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('[Storage] Failed to save settings to localStorage:', err);
  }
}

/** Load last active tab */
export function loadSavedTab(): string {
  try {
    return localStorage.getItem(ACTIVE_TAB_KEY) || 'processor';
  } catch {
    return 'processor';
  }
}

/** Save last active tab */
export function saveActiveTab(tab: string): void {
  try {
    localStorage.setItem(ACTIVE_TAB_KEY, tab);
  } catch (err) {
    console.warn('[Storage] Failed to save active tab:', err);
  }
}

export interface PresetProfile {
  id: string;
  name: string;
  createdAt: number;
  settings: SanitizationSettings;
}

/** Load all user saved preset profiles */
export function loadPresetProfiles(): PresetProfile[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** Save a new named preset profile */
export function savePresetProfile(name: string, settings: SanitizationSettings): PresetProfile[] {
  const current = loadPresetProfiles();
  const newPreset: PresetProfile = {
    id: 'preset_' + Date.now(),
    name: name.trim() || 'Preset Personalizado',
    createdAt: Date.now(),
    settings: { ...settings }
  };
  const updated = [newPreset, ...current.filter(p => p.name !== name)];
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[Storage] Failed to save preset:', err);
  }
  return updated;
}

/** Delete a saved preset profile */
export function deletePresetProfile(id: string): PresetProfile[] {
  const current = loadPresetProfiles();
  const updated = current.filter(p => p.id !== id);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[Storage] Failed to delete preset:', err);
  }
  return updated;
}

// -------------------------------------------------------------
// INDEXEDDB - Cache Directory for Session Files & Blobs
// -------------------------------------------------------------

const DB_NAME = 'InkGuard_Cache_Directory_v1';
const DB_VERSION = 1;
const STORE_IMAGES = 'cached_session_images';

let dbInstance: IDBDatabase | null = null;

function getDB(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        const store = db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      console.error('[IndexedDB] Error opening database:', (event.target as IDBOpenDBRequest).error);
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

export interface CachedImageRecord {
  id: string;
  name: string;
  originalSize: number;
  processedSize?: number;
  originalBlob: Blob;
  processedBlob?: Blob;
  status: 'pending' | 'processing' | 'processed' | 'failed';
  error?: string;
  metadataCleaned: string[];
  customMessageInjected: boolean;
  width?: number;
  height?: number;
  timestamp: number;
}

/** Save or update an image record in browser's IndexedDB cache directory */
export async function cacheImageInDirectory(img: ProcessedImage): Promise<void> {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);

    const record: CachedImageRecord = {
      id: img.id,
      name: img.name,
      originalSize: img.originalSize,
      processedSize: img.processedSize,
      originalBlob: img.originalBlob,
      processedBlob: img.processedBlob,
      status: img.status,
      error: img.error,
      metadataCleaned: img.metadataCleaned || [],
      customMessageInjected: img.customMessageInjected || false,
      width: img.width,
      height: img.height,
      timestamp: Date.now()
    };

    return new Promise((resolve, reject) => {
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] Failed to cache image:', err);
  }
}

/** Save multiple images to IndexedDB in batch */
export async function cacheAllImagesInDirectory(images: ProcessedImage[]): Promise<void> {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);

    for (const img of images) {
      const record: CachedImageRecord = {
        id: img.id,
        name: img.name,
        originalSize: img.originalSize,
        processedSize: img.processedSize,
        originalBlob: img.originalBlob,
        processedBlob: img.processedBlob,
        status: img.status,
        error: img.error,
        metadataCleaned: img.metadataCleaned || [],
        customMessageInjected: img.customMessageInjected || false,
        width: img.width,
        height: img.height,
        timestamp: Date.now()
      };
      store.put(record);
    }

    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
    });
  } catch (err) {
    console.warn('[IndexedDB] Failed batch cache:', err);
  }
}

/** Load all cached session images from IndexedDB */
export async function loadCachedImagesFromDirectory(): Promise<ProcessedImage[]> {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_IMAGES, 'readonly');
    const store = tx.objectStore(STORE_IMAGES);

    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const records: CachedImageRecord[] = req.result || [];
        const reconstructed: ProcessedImage[] = records.map(r => ({
          id: r.id,
          name: r.name,
          originalSize: r.originalSize,
          processedSize: r.processedSize,
          originalUrl: URL.createObjectURL(r.originalBlob),
          processedUrl: r.processedBlob ? URL.createObjectURL(r.processedBlob) : undefined,
          originalBlob: r.originalBlob,
          processedBlob: r.processedBlob,
          status: r.status,
          error: r.error,
          metadataCleaned: r.metadataCleaned,
          customMessageInjected: r.customMessageInjected,
          width: r.width,
          height: r.height,
        }));
        resolve(reconstructed);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('[IndexedDB] Failed to load cached images:', err);
    return [];
  }
}

/** Remove single image from IndexedDB directory */
export async function removeImageFromCacheDirectory(id: string): Promise<void> {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);
    return new Promise((resolve) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch (err) {
    console.warn('[IndexedDB] Failed to remove image:', err);
  }
}

/** Clear all cached images in IndexedDB */
export async function clearCacheDirectory(): Promise<void> {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);
    return new Promise((resolve) => {
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch (err) {
    console.warn('[IndexedDB] Failed to clear directory cache:', err);
  }
}

/** Estimate browser storage usage in Megabytes */
export async function getStorageEstimateMB(): Promise<{ usageMB: number; quotaMB: number }> {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      const usageMB = Math.round(((estimate.usage || 0) / (1024 * 1024)) * 10) / 10;
      const quotaMB = Math.round(((estimate.quota || 0) / (1024 * 1024)) * 10) / 10;
      return { usageMB, quotaMB };
    } catch {
      return { usageMB: 0, quotaMB: 0 };
    }
  }
  return { usageMB: 0, quotaMB: 0 };
}
