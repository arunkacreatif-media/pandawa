/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CompressedImageResult {
  base64Data: string;
  fileName: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Mengompres berkas gambar di browser:
 * - Sisi terpanjang maksimal 1280 px (rasio asli dipertahankan)
 * - Format output JPEG dengan kualitas 0.8
 * - Hasil berupa Data URL (data:image/jpeg;base64,...) untuk disematkan langsung di dokumen
 */
export function compressImageToJpeg(
  file: File,
  maxLongestSide = 1280,
  quality = 0.8
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        let targetWidth = img.width;
        let targetHeight = img.height;

        if (targetWidth > maxLongestSide || targetHeight > maxLongestSide) {
          if (targetWidth >= targetHeight) {
            targetHeight = Math.round((targetHeight * maxLongestSide) / targetWidth);
            targetWidth = maxLongestSide;
          } else {
            targetWidth = Math.round((targetWidth * maxLongestSide) / targetHeight);
            targetHeight = maxLongestSide;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, targetWidth);
        canvas.height = Math.max(1, targetHeight);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D tidak tersedia pada browser ini.'));
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const base64Data = canvas.toDataURL('image/jpeg', quality);
        const cleanBaseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${cleanBaseName || 'foto_kegiatan'}_${Date.now()}.jpg`;
        const approxBytes = Math.round(((base64Data.split(',')[1] || '').length * 3) / 4);

        resolve({
          base64Data,
          fileName,
          width: canvas.width,
          height: canvas.height,
          sizeBytes: approxBytes,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// Penyimpanan Lokal Browser (IndexedDB) untuk Foto yang Disematkan di Dokumen
// (Tidak diunggah ke cloud/Drive dan tidak membebani kuota sel Google Sheets)
// =========================================================================
const IDB_NAME = 'pandawa_spj_embedded_media';
const IDB_STORE = 'notulen_fotos';
const IDB_VERSION = 1;

function openEmbeddedDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'notulenId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveEmbeddedPhotosToIdb(
  notulenId: string,
  fotos: Array<{ slot: number; url: string; fileName?: string; caption?: string }>
): Promise<void> {
  if (!notulenId) return;
  const db = await openEmbeddedDb();
  if (!db) return;

  const slotMap: Record<number, string> = {};
  fotos.forEach((f, idx) => {
    const slotNum = f.slot || idx + 1;
    if (f.url && f.url.startsWith('data:')) {
      slotMap[slotNum] = f.url;
    }
  });

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ notulenId, slots: slotMap, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAllEmbeddedPhotosFromIdb(): Promise<Record<string, Record<number, string>>> {
  const db = await openEmbeddedDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const out: Record<string, Record<number, string>> = {};
        const records = Array.isArray(req.result) ? req.result : [];
        records.forEach((rec: any) => {
          if (rec?.notulenId && rec?.slots) {
            out[String(rec.notulenId)] = rec.slots;
          }
        });
        resolve(out);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function deleteEmbeddedPhotosFromIdb(notulenId: string): Promise<void> {
  if (!notulenId) return;
  const db = await openEmbeddedDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(notulenId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
