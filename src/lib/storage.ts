import { DEFAULT_TRIPS } from '../data/japanHiroshimaTrip';
import type { PhotoMemory, Trip } from '../types/travel';

const DB_NAME = 'roamatlas-vault-v1';
const DB_VERSION = 1;
const TRIPS_STORE = 'trips';
const PHOTOS_STORE = 'photos';
const META_STORE = 'meta';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TRIPS_STORE)) {
        db.createObjectStore(TRIPS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
        const photoStore = db.createObjectStore(PHOTOS_STORE, { keyPath: 'id' });
        photoStore.createIndex('tripId', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
  });
}

export async function loadTrips(): Promise<Trip[]> {
  try {
    const db = await openDatabase();
    return await new Promise<Trip[]>((resolve, reject) => {
      const tx = db.transaction(TRIPS_STORE, 'readonly');
      const store = tx.objectStore(TRIPS_STORE);
      const req = store.getAll();
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const rows = (req.result as Trip[]) ?? [];
        if (rows.length === 0) {
          resolve(DEFAULT_TRIPS);
          return;
        }
        const existingIds = new Set(rows.map((r) => r.id));
        const missingDefaults = DEFAULT_TRIPS.filter((t) => !existingIds.has(t.id));
        resolve([...rows, ...missingDefaults]);
      };
    });
  } catch {
    return DEFAULT_TRIPS;
  }
}

export async function saveTrip(trip: Trip): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(TRIPS_STORE, 'readwrite');
    tx.objectStore(TRIPS_STORE).put(trip);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveAllTrips(trips: Trip[]): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(TRIPS_STORE, 'readwrite');
    const store = tx.objectStore(TRIPS_STORE);
    store.clear();
    for (const trip of trips) {
      store.put(trip);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadPhotos(tripId?: string): Promise<PhotoMemory[]> {
  try {
    const db = await openDatabase();
    return await new Promise<PhotoMemory[]>((resolve, reject) => {
      const tx = db.transaction(PHOTOS_STORE, 'readonly');
      const store = tx.objectStore(PHOTOS_STORE);
      const req = tripId ? store.index('tripId').getAll(tripId) : store.getAll();
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve((req.result as PhotoMemory[]) ?? []);
    });
  } catch {
    return [];
  }
}

export async function savePhoto(photo: PhotoMemory): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTOS_STORE, 'readwrite');
    tx.objectStore(PHOTOS_STORE).put(photo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePhoto(photoId: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTOS_STORE, 'readwrite');
    tx.objectStore(PHOTOS_STORE).delete(photoId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Compresses an uploaded image file to a crisp travel-journal JPEG Data URL
 * (~1400px max dimension, ~150-280 KB) for fast IndexedDB storage & JSON backup.
 */
export function compressImageFile(file: File, maxDimension = 1400, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
