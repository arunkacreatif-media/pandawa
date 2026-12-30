/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  TabName,
  ProfilDesa,
  Desa,
  Pejabat,
  CounterNomor,
  KegiatanApbdes,
  RekeningBelanja,
  Transaksi,
  TransaksiItem,
  TransaksiTpk,
  TransaksiDokumen,
  MetodePengadaan,
  StatusTransaksi,
  Bidang,
  KodeBelanja,
  Penyedia,
  Satuan,
  Pka,
  Kegiatan,
  KegiatanBelanja,
  Pengadaan,
  PengadaanItem,
  Notulen,
  DaftarHadir,
  Penerimaan,
  PenerimaanPeserta,
  Pengaturan,
  User,
  Libur,
} from '../types/pbj';
import { formatNomor, parseDateFlexible, NAMA_HARI, hitungJadwalDokumenPp, isWeekend, tambahHariKerja } from '../utils/formatters';
import {
  saveEmbeddedPhotosToIdb,
  loadAllEmbeddedPhotosFromIdb,
  deleteEmbeddedPhotosFromIdb,
} from '../utils/imageHelper';

const STORAGE_KEY_PREFIX = 'pbj_desa_tab_';
const CONFIG_KEY = 'pbj_desa_config';

/**
 * Mengubah kembali kode rekening / kode bidang yang terlanjur terformat menjadi ISO Date oleh Google Sheets
 * Contoh: "2000-12-31T17:00:00.000Z" -> "01.01.01" (WIB UTC+7)
 */
export function formatKodeIfDate(val: any): string {
  if (!val) return '';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      let targetDate = d;
      if (d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0) {
        // Sesuaikan jam UTC ke WIB (+7 jam)
        targetDate = new Date(d.getTime() + 7 * 60 * 60 * 1000);
      }
      const day = String(targetDate.getUTCDate()).padStart(2, '0');
      const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
      const year = String(targetDate.getUTCFullYear()).slice(-2);
      return `${day}.${month}.${year}`;
    }
  }
  return s;
}

export interface SpreadsheetConfig {
  spreadsheetId: string;
  webhookUrl: string; // Google Apps Script Web App URL
  lastSync?: string;
}

// Initial seed data if local storage is blank
export const DEFAULT_PROFIL_DESA: ProfilDesa = {
  nama_desa: 'Poncol',
  kecamatan: 'Poncol',
  kabupaten: 'Magetan',
  kepala_desa: 'Samsuhari',
  alamat: 'Jl. Slamet Riyadi, Desa Poncol, Kec. Poncol, Kab. Magetan',
  email: 'pemdesponcol@gmail.com',
  website: 'poncol.magetan.go.id',
  tahun: '2026',
  logo_url: 'https://res.cloudinary.com/maswardi/image/upload/v1772681855/magetan_u0plbg.png',
  kode_desa: '403.401.02',
  kode_klasifikasi: '403.401.02',
};

export const DEFAULT_DESA: Desa = {
  id: 'DESA-01',
  nama: 'Poncol',
  kecamatan: 'Poncol',
  kabupaten: 'Magetan',
  alamat_kop: 'Jl. Slamet Riyadi, Desa Poncol, Kec. Poncol, Kab. Magetan',
  alamat_lengkap: 'Jl. Slamet Riyadi, Desa Poncol, Kec. Poncol, Kab. Magetan',
  kode_pos: '63362',
  email: 'pemdesponcol@gmail.com',
  website: 'poncol.magetan.go.id',
  logo_url: 'https://res.cloudinary.com/maswardi/image/upload/v1772681855/magetan_u0plbg.png',
  kode_klasifikasi: '403.401.02',
};

export const DEFAULT_PEJABAT: Pejabat[] = [
  { id: 'PEJ-01', nama: 'Samsuhari', jabatan: 'Kepala Desa', peran: 'KEPALA_DESA', aktif: true },
  { id: 'PEJ-02', nama: 'Bambang Kusuma, S.T.', jabatan: 'Kasi Kesejahteraan (PKA)', peran: 'KASI_KAUR', aktif: true },
  { id: 'PEJ-03', nama: 'Siti Aminah, S.E.', jabatan: 'Kaur Perencanaan (PKA)', peran: 'KASI_KAUR', aktif: true },
  { id: 'PEJ-04', nama: 'Warnianto', jabatan: 'Kaur TU dan Umum (PKA)', peran: 'KASI_KAUR', aktif: true },
  { id: 'PEJ-05', nama: 'Dedi Sutisna', jabatan: 'Kasi Pemerintahan', peran: 'KASI_KAUR', aktif: true },
  { id: 'PEJ-06', nama: 'Joko Susanto', jabatan: 'Ketua Tim Pelaksana Kegiatan (TPK)', peran: 'TPK', aktif: true },
  { id: 'PEJ-07', nama: 'Ahmad Ridwan', jabatan: 'Sekretaris TPK', peran: 'TPK', aktif: true },
  { id: 'PEJ-08', nama: 'Tri Haryono', jabatan: 'Anggota TPK', peran: 'TPK', aktif: true },
  { id: 'PEJ-09', nama: 'Budi Santoso', jabatan: 'Anggota TPK', peran: 'TPK', aktif: true },
  { id: 'PEJ-10', nama: 'Supriyadi', jabatan: 'Anggota TPK', peran: 'TPK', aktif: true },
];

export const DEFAULT_COUNTER_NOMOR: CounterNomor[] = [
  { tahun: 2026, nilai_terakhir: 2, jenis: 'PBJ' },
];

const DEFAULT_USERS: User[] = [
  {
    email: 'arunkacreatif@gmail.com',
    nama: 'Admin Utama PBJ',
    peran: 'admin',
  },
  {
    email: 'operator@desa.id',
    nama: 'Operator Pengadaan Desa',
    peran: 'operator',
  },
];

export const DEFAULT_DOC_TEMPLATES: Record<string, string> = {
  template_permintaan_penawaran: '{urut}/PP-PK/{klasifikasi}/{YYYY}',
  template_undangan_negosiasi: '{urut}/Udg-PK/{klasifikasi}/{YYYY}',
  template_ba_negosiasi_pp: '{urut}/BA-NH/PKA/{YYYY}',
  template_surat_perjanjian: '{urut}/SP-PKA/{klasifikasi}/{YYYY}',
  template_ba_pemeriksaan: '{urut}/BA-PHP/{klasifikasi}/{YYYY}',
  template_bast: '{urut}/BAST-HP/{klasifikasi}/{YYYY}',
  template_ba_pembayaran: '{urut}/BA-PKP/{klasifikasi}/{YYYY}',
  template_surat_pembelian_langsung: '900/PL-PKA/ID-{urut}/{MM}/{YYYY}',
  template_ba_negosiasi_pl: '{urut}/BA-NH/PKA/{MM}/{YYYY}',
  template_surat_keluar: '{urut}/Udg/{klasifikasi}/{YYYY}',
};

export const DEFAULT_PENGATURAN: Pengaturan[] = [
  { kunci: 'template_permintaan_penawaran', nilai: '{urut}/PP-PK/{klasifikasi}/{YYYY}' },
  { kunci: 'template_undangan_negosiasi', nilai: '{urut}/Udg-PK/{klasifikasi}/{YYYY}' },
  { kunci: 'template_ba_negosiasi_pp', nilai: '{urut}/BA-NH/PKA/{YYYY}' },
  { kunci: 'template_surat_perjanjian', nilai: '{urut}/SP-PKA/{klasifikasi}/{YYYY}' },
  { kunci: 'template_ba_pemeriksaan', nilai: '{urut}/BA-PHP/{klasifikasi}/{YYYY}' },
  { kunci: 'template_bast', nilai: '{urut}/BAST-HP/{klasifikasi}/{YYYY}' },
  { kunci: 'template_ba_pembayaran', nilai: '{urut}/BA-PKP/{klasifikasi}/{YYYY}' },
  { kunci: 'template_surat_pembelian_langsung', nilai: '900/PL-PKA/ID-{urut}/{MM}/{YYYY}' },
  { kunci: 'template_ba_negosiasi_pl', nilai: '{urut}/BA-NH/PKA/{MM}/{YYYY}' },
  { kunci: 'template_surat_keluar', nilai: '{urut}/Udg/{klasifikasi}/{YYYY}' },
  { kunci: 'denda_persen_default', nilai: '1' },
  { kunci: 'denda_mode_default', nilai: 'PERMIL' },
  { kunci: 'denda_nilai_default', nilai: '1' },
  { kunci: 'batas_putus_hari_default', nilai: '15' },
  { kunci: 'jenis_belanja_default', nilai: 'Belanja Modal' },
  { kunci: 'uraian_belanja_default', nilai: 'Belanja Modal Bahan Baku' },
  { kunci: 'urut_surat_penawaran', nilai: '3' },
  { kunci: 'urut_perbandingan', nilai: '3' },
  { kunci: 'urut_notulen', nilai: '1' },
  { kunci: 'tarif_pph21_default', nilai: '5' },
];

const DEFAULT_BIDANG: Bidang[] = [
  {
    kode: '01',
    bidang: 'Penyelenggaraan Pemerintahan Desa',
    sub_bidang: 'Penyelenggaraan Belanja Penghasilan Tetap, Tunjangan dan Operasional',
    kegiatan: 'Penyediaan Sarana Prasarana Kantor Desa',
  },
  {
    kode: '02',
    bidang: 'Pelaksanaan Pembangunan Desa',
    sub_bidang: 'Kawasan Permukiman dan Perumahan',
    kegiatan: 'Pembangunan / Pemeliharaan Jalan Pemukiman',
  },
  {
    kode: '02.02',
    bidang: 'Pelaksanaan Pembangunan Desa',
    sub_bidang: 'Sarana dan Prasarana Desa',
    kegiatan: 'Pembangunan Saluran Drainase Desa',
  },
];

const DEFAULT_KODE_BELANJA: KodeBelanja[] = [
  { kode: '5.2.1.01', jenis_belanja: 'Belanja Barang dan Jasa', uraian_belanja: 'Belanja ATK dan Bahan Kantor' },
  { kode: '5.2.1.05', jenis_belanja: 'Belanja Barang dan Jasa', uraian_belanja: 'Belanja Barang Konsumsi (Makan Minum)' },
  { kode: '5.2.2.01', jenis_belanja: 'Belanja Modal', uraian_belanja: 'Belanja Modal Peralatan dan Mesin Komputer' },
  { kode: '5.2.2.02', jenis_belanja: 'Belanja Modal', uraian_belanja: 'Belanja Bahan Baku Material Jalan Beton' },
];

const DEFAULT_SATUAN: Satuan[] = [
  { id: '1', nama: 'Rim', deskripsi: 'Ukuran kertas dan dokumen' },
  { id: '2', nama: 'Paket', deskripsi: 'Paket pengadaan borongan' },
  { id: '3', nama: 'Unit', deskripsi: 'Barang fisik mandiri' },
  { id: '4', nama: 'Dus', deskripsi: 'Karton kemasan' },
  { id: '5', nama: 'Zak', deskripsi: 'Semen dan material zak' },
  { id: '6', nama: 'M3', deskripsi: 'Meter kubik pasir / batu' },
  { id: '7', nama: 'Org/Hari', deskripsi: 'Orang hari kerja / honor' },
];

const DEFAULT_PKA: Pka[] = [
  { id: '1', nama: 'Bambang Kusuma, S.T.', jabatan: 'Kasi Kesejahteraan (PKA)' },
  { id: '2', nama: 'Siti Aminah, S.E.', jabatan: 'Kaur Perencanaan (PKA)' },
  { id: '3', nama: 'Dedi Sutisna', jabatan: 'Kasi Pemerintahan' },
];

const DEFAULT_PENYEDIA: Penyedia[] = [
  {
    id: 'PENY-001',
    nama: 'H. Sudrajat',
    jabatan: 'Direktur Utama',
    perusahaan: 'CV. Bintang Mandiri Jaya',
    alamat_perusahaan: 'Jl. Otista No. 45, Subang',
    siup: '503/0142/SIUP-MB/DPMPTSP/2024',
    npwp: '01.345.678.9-439.000',
    no_telepon: '081234567890',
  },
  {
    id: 'PENY-002',
    nama: 'Ir. Hendra Gunawan',
    jabatan: 'Pemilik Toko',
    perusahaan: 'Toko Material Makmur Abadi',
    alamat_perusahaan: 'Jl. Raya Cisalak Km. 2, Subang',
    siup: '503/0891/SIUP-K/2023',
    npwp: '02.456.789.0-439.000',
    no_telepon: '085712345678',
  },
];

const SESSION_KEY_PREFIX = 'pbj_desa_sess_';

class SpreadsheetService {
  private activeTenantId: string = 'poncol';
  private activeTenantMeta: {
    namaDesa?: string;
    kecamatan?: string;
    kabupaten?: string;
    kodeDesa?: string;
    logoUrl?: string;
  } | null = null;
  private config: SpreadsheetConfig;
  private memoryCache = new Map<TabName, any[]>();
  private activeSyncPromise: Promise<{ success: boolean; message: string }> | null = null;

  constructor() {
    this.config = this.loadConfig();
    this.initializeLocalData();
  }

  private getStoragePrefix(): string {
    return this.activeTenantId === 'poncol'
      ? STORAGE_KEY_PREFIX
      : `pbj_desa_${this.activeTenantId}_tab_`;
  }

  private getSessionPrefix(): string {
    return this.activeTenantId === 'poncol'
      ? SESSION_KEY_PREFIX
      : `pbj_desa_${this.activeTenantId}_sess_`;
  }

  private getConfigKey(): string {
    return this.activeTenantId === 'poncol'
      ? CONFIG_KEY
      : `pbj_desa_${this.activeTenantId}_config`;
  }

  public getActiveTenantId(): string {
    return this.activeTenantId;
  }

  public setActiveTenant(
    tenantId: string,
    remoteConfig: {
      spreadsheetId: string;
      webhookUrl: string;
      namaDesa?: string;
      kecamatan?: string;
      kabupaten?: string;
      kodeDesa?: string;
      logoUrl?: string;
    }
  ): void {
    const normalizedId = String(tenantId || 'poncol').trim().toLowerCase() || 'poncol';
    this.activeTenantId = normalizedId;
    this.activeTenantMeta = {
      namaDesa: remoteConfig.namaDesa,
      kecamatan: remoteConfig.kecamatan,
      kabupaten: remoteConfig.kabupaten,
      kodeDesa: remoteConfig.kodeDesa,
      logoUrl: remoteConfig.logoUrl,
    };
    this.memoryCache.clear();
    this.activeSyncPromise = null;

    // Muat lastSync yang tersimpan khusus untuk desa ini (jika ada), lalu terapkan endpoint resmi dari server
    const existing = this.loadConfig();
    const sameEndpoint = existing.webhookUrl === remoteConfig.webhookUrl;
    this.config = {
      spreadsheetId: remoteConfig.spreadsheetId || existing.spreadsheetId || '',
      webhookUrl: remoteConfig.webhookUrl || existing.webhookUrl || '',
      lastSync: sameEndpoint ? existing.lastSync : undefined,
    };
    this.saveConfig(this.config);
    this.initializeLocalData();
  }

  public hasCachedData(): boolean {
    if (this.config.lastSync) return true;
    const keyTabs: TabName[] = ['KEGIATAN', 'PENGADAAN', 'TRANSAKSI', 'PROFIL_DESA', 'PENYEDIA'];
    return keyTabs.some((t) => this.getLocalData<any>(t).length > 0);
  }

  public getConfig(): SpreadsheetConfig {
    return { ...this.config };
  }

  public saveConfig(config: SpreadsheetConfig): void {
    this.config = config;
    try {
      localStorage.setItem(this.getConfigKey(), JSON.stringify(config));
    } catch {
      // ignore
    }
  }

  private loadConfig(): SpreadsheetConfig {
    const isDefaultPoncol = this.activeTenantId === 'poncol';
    const defaultConfig: SpreadsheetConfig = isDefaultPoncol
      ? {
          spreadsheetId: '1yaw5a-V-7rcUxa9QVy3Gqi2mHJ0572Smy-c-pkE1vgc',
          webhookUrl:
            'https://script.google.com/macros/s/AKfycbyEcbFrE26EdLypMjMG6SHYFgLCx_XmH3JanRHuhphEbIXs1OJBKD7m3K1zkNY7zizhDA/exec',
        }
      : {
          spreadsheetId: '',
          webhookUrl: '',
        };

    try {
      const stored = localStorage.getItem(this.getConfigKey());
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          spreadsheetId: parsed.spreadsheetId || defaultConfig.spreadsheetId,
          webhookUrl: parsed.webhookUrl || defaultConfig.webhookUrl,
          lastSync: parsed.lastSync,
        };
      }
    } catch {
      // ignore
    }
    return defaultConfig;
  }

  private initializeLocalData() {
    // Migrasi pembersihan: bersihkan seluruh cache dummy warisan bila belum dilakukan
    try {
      const purgeKey = 'pbj_purge_dummy_cache_v3';
      if (localStorage.getItem(purgeKey) !== 'true') {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(STORAGE_KEY_PREFIX)) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
        localStorage.setItem(purgeKey, 'true');
      }
    } catch {
      // ignore
    }

    // Inisialisasi seluruh tab sebagai array kosong jika belum ada (tanpa data dummy)
    const allTabs: TabName[] = [
      'DESA',
      'PEJABAT',
      'COUNTER_NOMOR',
      'LIBUR',
      'PROFIL_DESA',
      'USERS',
      'PENGATURAN',
      'BIDANG',
      'KODE_BELANJA',
      'SATUAN',
      'PKA',
      'PENYEDIA',
      'KEGIATAN_APBDES',
      'REKENING_BELANJA',
      'TRANSAKSI',
      'TRANSAKSI_TPK',
      'TRANSAKSI_DOKUMEN',
      'KEGIATAN',
      'KEGIATAN_BELANJA',
      'PENGADAAN',
      'PENGADAAN_ITEM',
      'NOTULEN',
      'DAFTAR_HADIR',
      'PENERIMAAN',
      'PENERIMAAN_PESERTA',
    ];

    const storagePrefix = this.getStoragePrefix();
    for (const tab of allTabs) {
      if (!localStorage.getItem(storagePrefix + tab)) {
        this.setLocalData(tab, []);
      }
    }
  }

  public getLocalData<T>(tab: TabName): T[] {
    // COUNTER_NOMOR tidak pernah menggunakan cache memori/sesi agar selalu membaca data terbaru
    if (tab !== 'COUNTER_NOMOR') {
      const memHit = this.memoryCache.get(tab);
      if (memHit) {
        return memHit.map((item) => (item && typeof item === 'object' ? { ...item } : item)) as T[];
      }
    }

    const storagePrefix = this.getStoragePrefix();
    const sessionPrefix = this.getSessionPrefix();

    try {
      let raw: string | null = null;
      if (tab !== 'COUNTER_NOMOR' && tab !== 'NOTULEN') {
        try {
          raw = sessionStorage.getItem(sessionPrefix + tab);
        } catch {
          raw = null;
        }
      }
      if (!raw) {
        raw = localStorage.getItem(storagePrefix + tab);
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        const cleaned = this.cleanTabRecords(tab, parsed);
        if (tab !== 'COUNTER_NOMOR') {
          this.memoryCache.set(tab, cleaned);
        }
        return cleaned.map((item) => (item && typeof item === 'object' ? { ...item } : item)) as T[];
      }
    } catch {
      // ignore
    }
    return [];
  }

  public setLocalData<T>(tab: TabName, data: T[]): void {
    const cleaned = this.cleanTabRecords(tab, data);
    if (tab !== 'COUNTER_NOMOR') {
      this.memoryCache.set(
        tab,
        cleaned.map((item) => (item && typeof item === 'object' ? { ...item } : item))
      );
    }

    const serialized = JSON.stringify(cleaned);
    const storagePrefix = this.getStoragePrefix();
    const sessionPrefix = this.getSessionPrefix();

    if (tab !== 'COUNTER_NOMOR' && tab !== 'NOTULEN') {
      try {
        sessionStorage.setItem(sessionPrefix + tab, serialized);
      } catch {
        // abaikan bila kuota sessionStorage penuh
      }
    }

    try {
      localStorage.setItem(storagePrefix + tab, serialized);
    } catch (err) {
      if (tab === 'NOTULEN') {
        const stripped = cleaned.map((row) => this.stripEmbeddedImagesFromNotulenRow(row));
        try {
          localStorage.setItem(storagePrefix + tab, JSON.stringify(stripped));
        } catch {
          console.warn('Kapasitas localStorage penuh; foto tersemat tetap tersimpan di IndexedDB.');
        }
      } else {
        throw err;
      }
    }
  }

  private stripEmbeddedImagesFromNotulenRow(row: any): any {
    if (!row || typeof row !== 'object') return row;
    const copy: any = { ...row };
    let parsedFotos: any[] = [];
    try {
      parsedFotos =
        typeof copy.fotos === 'string'
          ? JSON.parse(copy.fotos || '[]')
          : Array.isArray(copy.fotos)
          ? copy.fotos
          : [];
    } catch {
      parsedFotos = [];
    }
    if (Array.isArray(parsedFotos) && parsedFotos.length > 0) {
      const metaOnly = parsedFotos.map((f: any, idx: number) => ({
        slot: f?.slot || idx + 1,
        url: f?.url && String(f.url).startsWith('data:') ? '' : String(f?.url || ''),
        fileId: f?.url && String(f.url).startsWith('data:') ? 'EMBEDDED' : String(f?.fileId || ''),
        fileName: String(f?.fileName || ''),
        caption: String(f?.caption || ''),
      }));
      copy.fotos = JSON.stringify(metaOnly);
    }
    if (typeof copy.foto_1_url === 'string' && copy.foto_1_url.startsWith('data:')) copy.foto_1_url = 'EMBEDDED';
    if (typeof copy.foto_2_url === 'string' && copy.foto_2_url.startsWith('data:')) copy.foto_2_url = 'EMBEDDED';
    if (typeof copy.foto_3_url === 'string' && copy.foto_3_url.startsWith('data:')) copy.foto_3_url = 'EMBEDDED';
    return copy;
  }

  private async persistNotulenEmbeddedPhotos(row: any): Promise<void> {
    if (!row?.id) return;
    try {
      const parsed =
        typeof row.fotos === 'string'
          ? JSON.parse(row.fotos || '[]')
          : Array.isArray(row.fotos)
          ? row.fotos
          : [];
      if (Array.isArray(parsed)) {
        await saveEmbeddedPhotosToIdb(String(row.id), parsed);
      }
    } catch {
      // abaikan error parse
    }
  }

  private async hydrateNotulenList(rows: any[]): Promise<any[]> {
    if (!Array.isArray(rows) || rows.length === 0) return rows;
    const idbMap = await loadAllEmbeddedPhotosFromIdb();
    return rows.map((row) => {
      const slotUrls = row?.id ? idbMap[String(row.id)] : undefined;
      if (!slotUrls) return row;
      let parsed: any[] = [];
      try {
        parsed =
          typeof row.fotos === 'string'
            ? JSON.parse(row.fotos || '[]')
            : Array.isArray(row.fotos)
            ? row.fotos
            : [];
      } catch {
        parsed = [];
      }
      if (!Array.isArray(parsed) || parsed.length === 0) return row;
      let changed = false;
      const merged = parsed.map((f: any, idx: number) => {
        const slot = f?.slot || idx + 1;
        const currentUrl = String(f?.url || '').trim();
        if ((!currentUrl || currentUrl === 'EMBEDDED') && slotUrls[slot]) {
          changed = true;
          return { ...f, url: slotUrls[slot], fileId: f?.fileId || 'EMBEDDED' };
        }
        return f;
      });
      if (!changed) return row;
      return {
        ...row,
        fotos: JSON.stringify(merged),
      };
    });
  }

  // Sanitasi kode jika terlanjur diubah menjadi format Date ISO oleh Google Sheets
  public cleanTabRecords(tab: TabName, list: any[]): any[] {
    if (!Array.isArray(list)) return [];
    if (tab === 'BIDANG') {
      return list.map((item) => ({
        ...item,
        kode: formatKodeIfDate(item.kode),
      }));
    }
    if (tab === 'KEGIATAN') {
      return list.map((item) => ({
        ...item,
        kode_kegiatan: formatKodeIfDate(item.kode_kegiatan),
      }));
    }
    if (tab === 'KODE_BELANJA') {
      return list.map((item) => ({
        ...item,
        kode: formatKodeIfDate(item.kode),
      }));
    }
    if (tab === 'KEGIATAN_BELANJA') {
      return list.map((item) => ({
        ...item,
        kode_belanja: formatKodeIfDate(item.kode_belanja),
      }));
    }
    if (tab === 'PENGADAAN') {
      return list.map((item) => ({
        ...item,
        kode_belanja: formatKodeIfDate(item.kode_belanja),
      }));
    }
    return list;
  }

  // Test remote webhook connection
  public async testConnection(url?: string): Promise<{ success: boolean; message: string; title?: string }> {
    const targetUrl = url || this.config.webhookUrl;
    if (!targetUrl) {
      return { success: false, message: 'API Endpoint belum dikonfigurasi di menu Pengaturan.' };
    }
    try {
      const res = await fetch(`${targetUrl}?action=ping`, {
        method: 'GET',
      });
      const data = await res.json();
      if (data.status === 'success') {
        const rawMsg = String(data.message || '');
        const cleanMsg = /google\s*sheets?|spreadsheet/i.test(rawMsg)
          ? 'Koneksi ke Basis Data Cloud berhasil!'
          : rawMsg || 'Koneksi ke Basis Data Cloud berhasil!';
        return {
          success: true,
          message: cleanMsg,
          title: data.spreadsheetTitle,
        };
      }
      const errMsg = String(data.message || '');
      return {
        success: false,
        message: /google\s*sheets?|spreadsheet/i.test(errMsg)
          ? 'Gagal terhubung ke Basis Data Cloud.'
          : errMsg || 'Gagal terhubung ke Basis Data Cloud.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Koneksi gagal: ${err.message || 'Periksa API Endpoint atau izin akses deployment (Anyone)'}`,
      };
    }
  }

  // Initialize all 15 schemas on remote Google Sheet
  public async initRemoteSchema(): Promise<{ success: boolean; message: string }> {
    if (!this.config.webhookUrl) {
      return { success: false, message: 'API Endpoint belum dikonfigurasi.' };
    }
    try {
      const res = await fetch(this.config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'initSchema' }),
      });
      const json = await res.json();
      return {
        success: json.status === 'success',
        message: json.message || 'Inisialisasi berhasil.',
      };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }

  // Sync all data from Google Sheet (100% dari spreadsheet) dengan deduplikasi request bersamaan
  public async syncFromRemote(): Promise<{ success: boolean; message: string }> {
    if (!this.config.webhookUrl) {
      return { success: false, message: 'API Endpoint belum dikonfigurasi di menu Pengaturan.' };
    }
    if (this.activeSyncPromise) {
      return this.activeSyncPromise;
    }

    this.activeSyncPromise = (async () => {
      try {
        const res = await fetch(`${this.config.webhookUrl}?action=readAll`, {
          method: 'GET',
        });
        const json = await res.json();
        if ((json.status === 'success' || json.ok) && json.data) {
          // Tulis seluruh data tab dari remote ke penyimpanan lokal & memori (menimpa cache lama)
          for (const tab in json.data) {
            if (Array.isArray(json.data[tab])) {
              this.setLocalData(tab as TabName, json.data[tab]);
            }
          }

          // Sinkronisasi turunan cerdas:
          // 1. PEJABAT: Jika tab PEJABAT kosong di spreadsheet tetapi PKA & PROFIL_DESA ada
          const rawPejabat = this.getLocalData<any>('PEJABAT');
          const rawPka = this.getLocalData<any>('PKA');
          const rawProfil = this.getLocalData<any>('PROFIL_DESA');
          if (rawPejabat.length === 0 && rawPka.length > 0) {
            const derived: any[] = rawPka.map((p: any) => ({
              id: p.id,
              nama: p.nama,
              jabatan: p.jabatan,
              peran: 'KASI_KAUR',
              aktif: true,
            }));
            if (rawProfil.length > 0 && rawProfil[0].kepala_desa) {
              derived.unshift({
                id: 'PEJABAT-KADES',
                nama: rawProfil[0].kepala_desa,
                jabatan: 'Kepala Desa',
                peran: 'KEPALA_DESA',
                aktif: true,
              });
            }
            this.setLocalData('PEJABAT', derived);
          }

          // 2. DESA: Jika tab DESA kosong tetapi PROFIL_DESA ada
          const rawDesa = this.getLocalData<any>('DESA');
          if (rawDesa.length === 0 && rawProfil.length > 0) {
            const p = rawProfil[0];
            this.setLocalData('DESA', [
              {
                id: 'DESA-01',
                nama: p.nama_desa || 'Poncol',
                kecamatan: p.kecamatan || 'Poncol',
                kabupaten: p.kabupaten || 'Magetan',
                alamat_kop: p.alamat || '',
                alamat_lengkap: p.alamat || '',
                kode_pos: '',
                email: p.email || '',
                website: p.website || '',
                logo_url: p.logo_url || '',
                kode_klasifikasi: p.kode_desa || '403.401.02',
              },
            ]);
          }

          this.config.lastSync = new Date().toISOString();
          this.saveConfig(this.config);
          return { success: true, message: 'Data berhasil disinkronkan 100% langsung dari Basis Data Cloud.' };
        }
        return { success: false, message: json.message || 'Gagal menyinkronkan data dari Basis Data Cloud.' };
      } catch (err: any) {
        return { success: false, message: `Gagal terhubung ke Basis Data Cloud: ${err.message}` };
      } finally {
        this.activeSyncPromise = null;
      }
    })();

    return this.activeSyncPromise;
  }

  // Clear all local, session, and memory cache for active village and reload fresh 100% from remote
  public async clearCacheAndSync(): Promise<{ success: boolean; message: string }> {
    this.memoryCache.clear();
    const sessionPrefix = this.getSessionPrefix();
    const storagePrefix = this.getStoragePrefix();
    try {
      const sessionKeys: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(sessionPrefix)) {
          sessionKeys.push(k);
        }
      }
      sessionKeys.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // abaikan bila sessionStorage tidak tersedia
    }
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(storagePrefix)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch (e) {
      console.warn('Gagal membersihkan cache lokal:', e);
    }
    return await this.syncFromRemote();
  }

  // Generic Read Tab - Membaca langsung dari penyimpanan lokal (instan 0ms), fallback remote hanya bila diminta eksplisit
  public async read<T>(tab: TabName, forceRemote = false): Promise<T[]> {
    if (this.config.webhookUrl && forceRemote) {
      try {
        const res = await fetch(`${this.config.webhookUrl}?tab=${tab}`, { method: 'GET' });
        const json = await res.json();
        if ((json.status === 'success' || json.ok) && Array.isArray(json.data)) {
          this.setLocalData(tab, json.data);
          const cleaned = this.cleanTabRecords(tab, json.data);
          if (tab === 'NOTULEN') {
            return (await this.hydrateNotulenList(cleaned)) as T[];
          }
          return cleaned as T[];
        }
      } catch (err) {
        console.warn(`Gagal membaca live dari sheet ${tab}, beralih ke cache:`, err);
      }
    }
    const local = this.getLocalData<any>(tab);
    if (tab === 'NOTULEN') {
      return (await this.hydrateNotulenList(local)) as T[];
    }
    return local as T[];
  }

  // Generic Append Row
  public async append<T extends Record<string, any>>(tab: TabName, row: T): Promise<{ success: boolean; message: string }> {
    try {
      if (tab === 'NOTULEN') {
        await this.persistNotulenEmbeddedPhotos(row);
      }

      const current = this.getLocalData<T>(tab);
      current.push(row);
      this.setLocalData(tab, current);

      // If remote webhook configured, post to remote (gambar NOTULEN tetap disematkan lokal, tidak dikirim ke cloud)
      if (this.config.webhookUrl) {
        const remotePayload =
          tab === 'NOTULEN' ? this.stripEmbeddedImagesFromNotulenRow(row) : row;
        try {
          await fetch(this.config.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'append',
              tab,
              data: remotePayload,
            }),
          });
        } catch (remoteErr) {
          console.warn('Gagal sinkron remote append:', remoteErr);
        }
      }

      return { success: true, message: 'Data berhasil disimpan.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Gagal menyimpan data.' };
    }
  }

  // Batch Import Data from Excel (for BIDANG, KODE_BELANJA, etc.)
  public async importExcelData<T extends Record<string, any>>(
    tab: TabName,
    rows: T[],
    mode: 'replace' | 'append' = 'append'
  ): Promise<{ success: boolean; message: string; count: number }> {
    if (!rows || rows.length === 0) {
      return { success: false, message: 'Tidak ada baris data yang diimpor.', count: 0 };
    }

    try {
      // 1. Simpan ke local cache
      let updatedList: T[] = [];
      if (mode === 'replace') {
        updatedList = [...rows];
      } else {
        const current = this.getLocalData<T>(tab);
        const keyField =
          tab === 'BIDANG' || tab === 'KODE_BELANJA'
            ? 'kode'
            : tab === 'USERS'
            ? 'email'
            : tab === 'PENYEDIA'
            ? 'perusahaan'
            : tab === 'SATUAN' || tab === 'PKA'
            ? 'nama'
            : 'id';
        const existingKeys = new Set(current.map((item) => String(item[keyField] || '')));
        const newItems = rows.filter((r) => !existingKeys.has(String(r[keyField] || '')));
        updatedList = [...current, ...newItems];
      }
      this.setLocalData(tab, updatedList);

      // 2. Simpan ke Google Spreadsheet
      if (this.config.webhookUrl) {
        let remoteOk = false;
        try {
          const res = await fetch(this.config.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'importData',
              tab,
              rows,
              mode,
            }),
          });
          const json = await res.json().catch(() => null);
          if (json && json.status === 'success') {
            remoteOk = true;
          }
        } catch (e) {
          console.warn('Gagal call importData remote:', e);
        }

        // Jika skrip Apps Script lama belum mendukung importData, lakukan append berurutan
        if (!remoteOk) {
          for (const row of rows) {
            try {
              await fetch(this.config.webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                  action: 'append',
                  tab,
                  data: row,
                }),
              });
            } catch (err) {
              console.warn('Gagal append row remote:', err);
            }
          }
        }
      }

      return {
        success: true,
        message: `${rows.length} data berhasil diimpor dan disimpan ke tabel ${tab}.`,
        count: rows.length,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Gagal menyimpan data impor.',
        count: 0,
      };
    }
  }

  // Generic Update Row by ID (or 'kunci' for PENGATURAN, 'email' for USERS)
  public async update<T extends Record<string, any>>(tab: TabName, row: T): Promise<{ success: boolean; message: string }> {
    try {
      if (tab === 'NOTULEN') {
        await this.persistNotulenEmbeddedPhotos(row);
      }

      const keyCol = tab === 'PENGATURAN' ? 'kunci' : tab === 'USERS' ? 'email' : 'id';
      const keyValue = row[keyCol];

      const current = this.getLocalData<T>(tab);
      const index = current.findIndex((item) => String(item[keyCol]) === String(keyValue));

      if (index === -1) {
        // If not found (e.g. for PROFIL_DESA with single row), replace or append
        if (tab === 'PROFIL_DESA') {
          this.setLocalData(tab, [row]);
        } else {
          current.push(row);
          this.setLocalData(tab, current);
        }
      } else {
        current[index] = { ...current[index], ...row };
        this.setLocalData(tab, current);
      }

      if (this.config.webhookUrl) {
        const remotePayload =
          tab === 'NOTULEN' ? this.stripEmbeddedImagesFromNotulenRow(row) : row;
        try {
          await fetch(this.config.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'update',
              tab,
              data: remotePayload,
            }),
          });
        } catch (remoteErr) {
          console.warn('Gagal sinkron remote update:', remoteErr);
        }
      }

      return { success: true, message: 'Data berhasil diperbarui.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Gagal memperbarui data.' };
    }
  }

  // Generic Delete Row by ID
  public async delete(tab: TabName, id: string): Promise<{ success: boolean; message: string }> {
    try {
      if (tab === 'NOTULEN') {
        await deleteEmbeddedPhotosFromIdb(id);
      }

      const keyCol = tab === 'PENGATURAN' ? 'kunci' : tab === 'USERS' ? 'email' : 'id';
      const current = this.getLocalData<any>(tab);
      const filtered = current.filter((item) => String(item[keyCol]) !== String(id));
      this.setLocalData(tab, filtered);

      if (this.config.webhookUrl) {
        try {
          await fetch(this.config.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'delete',
              tab,
              id,
            }),
          });
        } catch (remoteErr) {
          console.warn('Gagal sinkron remote delete:', remoteErr);
        }
      }

      return { success: true, message: 'Data berhasil dihapus.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Gagal menghapus data.' };
    }
  }

  // Read Profil Desa (100% dari spreadsheet desa aktif, dengan fallback identitas desa aktif)
  public async getProfilDesa(): Promise<ProfilDesa> {
    try {
      const list = await this.read<ProfilDesa>('PROFIL_DESA');
      if (list.length > 0 && list[0].nama_desa) {
        return list[0];
      }
    } catch {
      // fallback
    }
    const local = this.getLocalData<ProfilDesa>('PROFIL_DESA');
    if (local.length > 0 && local[0].nama_desa) {
      return local[0];
    }
    if (this.activeTenantId !== 'poncol' && this.activeTenantMeta?.namaDesa) {
      return {
        ...DEFAULT_PROFIL_DESA,
        nama_desa: this.activeTenantMeta.namaDesa,
        kecamatan: this.activeTenantMeta.kecamatan || '',
        kabupaten: this.activeTenantMeta.kabupaten || '',
        kepala_desa: '',
        alamat: '',
        email: '',
        website: '',
        logo_url: this.activeTenantMeta.logoUrl || '',
        kode_desa: this.activeTenantMeta.kodeDesa || '',
        kode_klasifikasi: this.activeTenantMeta.kodeDesa || '',
      };
    }
    return DEFAULT_PROFIL_DESA;
  }

  public async saveProfilDesa(data: ProfilDesa): Promise<{ success: boolean; message: string }> {
    const currentList = this.getLocalData<ProfilDesa>('PROFIL_DESA');
    const oldNamaDesa = currentList[0]?.nama_desa || '';
    const existingDesa = this.getLocalData<Desa>('DESA')[0];
    const normalizedKode = String(data.kode_desa || data.kode_klasifikasi || '').trim();
    const normalizedData: ProfilDesa = {
      ...data,
      nama_desa: String(data.nama_desa || '').trim(),
      kecamatan: String(data.kecamatan || '').trim(),
      kabupaten: String(data.kabupaten || '').trim(),
      kepala_desa: String(data.kepala_desa || '').trim(),
      alamat: String(data.alamat || '').trim(),
      email: String(data.email || '').trim().toLowerCase(),
      website: String(data.website || '').trim().toLowerCase(),
      tahun: String(data.tahun || new Date().getFullYear()).trim(),
      logo_url: String(data.logo_url || '').trim(),
      kode_desa: normalizedKode,
      kode_klasifikasi: normalizedKode,
    };

    const syncedDesaRow: Desa = {
      id: existingDesa?.id || 'DESA-01',
      nama: normalizedData.nama_desa,
      kecamatan: normalizedData.kecamatan,
      kabupaten: normalizedData.kabupaten,
      alamat_kop: normalizedData.alamat,
      alamat_lengkap: normalizedData.alamat,
      kode_pos: existingDesa?.kode_pos || '',
      email: normalizedData.email || '',
      website: normalizedData.website || '',
      logo_url: normalizedData.logo_url || '',
      kode_klasifikasi: normalizedKode,
    };

    this.setLocalData('PROFIL_DESA', [normalizedData]);
    this.setLocalData('DESA', [syncedDesaRow]);

    if (!this.config.webhookUrl) {
      return { success: true, message: 'Profil Desa tersimpan di penyimpanan lokal.' };
    }

    const isSuccessPayload = (payload: any): boolean =>
      Boolean(payload && (payload.status === 'success' || payload.ok === true));

    const syncDesaSheet = async (): Promise<boolean> => {
      try {
        const desaRes = await fetch(this.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'replaceTab',
            tab: 'DESA',
            mode: 'replace',
            rows: [syncedDesaRow],
          }),
        });
        const desaJson = await desaRes.json().catch(() => null);
        return Boolean(desaRes.ok && isSuccessPayload(desaJson));
      } catch {
        return false;
      }
    };

    try {
      // 1. Simpan ke tab PROFIL_DESA dan tab DESA secara bersamaan memakai replaceTab (mode: 'replace').
      // Menjamin kedua tab selalu terisi dan selaras meski nama_desa berubah atau tab masih kosong.
      const [replaceRes, desaSynced] = await Promise.all([
        fetch(this.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'replaceTab',
            tab: 'PROFIL_DESA',
            mode: 'replace',
            rows: [normalizedData],
          }),
        }),
        syncDesaSheet(),
      ]);

      let replaceJson: any = null;
      try {
        replaceJson = await replaceRes.json();
      } catch {
        // Abaikan parse error
      }

      if (replaceRes.ok && isSuccessPayload(replaceJson)) {
        return {
          success: true,
          message: desaSynced
            ? 'Profil Desa & tab DESA berhasil disimpan ke Basis Data Cloud.'
            : 'Profil Desa berhasil disimpan ke Basis Data Cloud.',
        };
      }

      // 2. Fallback untuk skrip lama: gunakan action 'update' lalu 'append'
      const searchKey = oldNamaDesa || normalizedData.nama_desa;
      const updateRes = await fetch(this.config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update',
          tab: 'PROFIL_DESA',
          data: {
            ...normalizedData,
            id: searchKey,
          },
        }),
      });

      let updateJson: any = null;
      try {
        updateJson = await updateRes.json();
      } catch {
        // ignore
      }

      if (updateRes.ok && isSuccessPayload(updateJson)) {
        return { success: true, message: 'Profil Desa berhasil diperbarui di Basis Data Cloud.' };
      }

      const appendRes = await fetch(this.config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'append',
          tab: 'PROFIL_DESA',
          data: normalizedData,
        }),
      });

      let appendJson: any = null;
      try {
        appendJson = await appendRes.json();
      } catch {
        // ignore
      }

      if (appendRes.ok && isSuccessPayload(appendJson)) {
        return { success: true, message: 'Profil Desa berhasil ditambahkan ke Basis Data Cloud.' };
      }

      return {
        success: false,
        message:
          'Tersimpan di perangkat lokal, namun gagal sinkron ke Basis Data Cloud: ' +
          (replaceJson?.error ||
            replaceJson?.message ||
            updateJson?.error ||
            updateJson?.message ||
            appendJson?.error ||
            appendJson?.message ||
            'Periksa izin deployment API Endpoint'),
      };
    } catch (err: any) {
      console.warn('Remote sync profil desa error:', err);
      return {
        success: false,
        message: 'Tersimpan di perangkat lokal, namun koneksi ke Basis Data Cloud terputus: ' + (err.message || ''),
      };
    }
  }

  // Pengaturan values helper (sinkron dari cache lokal untuk render cepat)
  public getPengaturanSync(kunci: string, defaultValue = ''): string {
    const list = this.getLocalData<Pengaturan>('PENGATURAN');
    const item = list.find((p) => String(p.kunci || '').trim() === kunci);
    return item ? String(item.nilai ?? '') : defaultValue;
  }

  // Pengaturan values helper
  public async getPengaturan(kunci: string, defaultValue = ''): Promise<string> {
    return this.getPengaturanSync(kunci, defaultValue);
  }

  public async setPengaturan(kunci: string, nilai: string): Promise<void> {
    const list = this.getLocalData<Pengaturan>('PENGATURAN');
    const index = list.findIndex((p) => String(p.kunci || '').trim() === kunci);
    if (index >= 0) {
      list[index].nilai = nilai;
    } else {
      list.push({ kunci, nilai });
    }
    this.setLocalData('PENGATURAN', list);

    if (this.config.webhookUrl) {
      try {
        const updateRes = await fetch(this.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'update',
            tab: 'PENGATURAN',
            data: { kunci, nilai },
          }),
        });
        let updated = updateRes.ok;
        try {
          const json = await updateRes.json();
          if (json && json.ok === false) {
            updated = false;
          }
        } catch {
          // ignore non-json responses from Apps Script redirects
        }
        // Jika baris kunci belum ada di tab PENGATURAN spreadsheet, tambahkan otomatis (append)
        if (!updated) {
          await fetch(this.config.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'append',
              tab: 'PENGATURAN',
              data: { kunci, nilai },
            }),
          });
        }
      } catch (e) {
        console.warn('Gagal menyinkronkan pengaturan ke cloud:', e);
      }
    }
  }

  // Increment sequential number and generate official document number
  public async getNextDocNumber(
    type: 'surat_penawaran' | 'perbandingan' | 'notulen',
    profil: ProfilDesa
  ): Promise<{ nomor: string; nextNumber: number }> {
    const date = new Date();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear().toString();
    const kodeDesa = profil.kode_desa || 'DESA';
    const tahun = profil.tahun || yyyy;

    let key = '';
    if (type === 'surat_penawaran') key = 'urut_surat_penawaran';
    else if (type === 'perbandingan') key = 'urut_perbandingan';
    else if (type === 'notulen') key = 'urut_notulen';

    const currentStr = await this.getPengaturan(key, '1');
    const currentNum = parseInt(currentStr, 10) || 1;
    const pad3 = String(currentNum).padStart(3, '0');
    const pad2 = String(currentNum).padStart(2, '0');

    let nomor = '';
    if (type === 'surat_penawaran') {
      // 900/PL-PKA/ID-{urut}/{MM}/{YYYY}
      nomor = `900/PL-PKA/ID-${pad3}/${mm}/${yyyy}`;
    } else if (type === 'perbandingan') {
      // 0{urut}/PP-PK/{kode_desa}/{tahun}
      nomor = `0${pad2}/PP-PK/${kodeDesa}/${tahun}`;
    } else if (type === 'notulen') {
      // 0{urut}/Note/{kode_desa}/{tahun}
      nomor = `0${pad2}/Note/${kodeDesa}/${tahun}`;
    }

    return { nomor, nextNumber: currentNum + 1 };
  }

  public async commitDocNumberIncrement(type: 'surat_penawaran' | 'perbandingan' | 'notulen', nextVal: number): Promise<void> {
    let key = '';
    if (type === 'surat_penawaran') key = 'urut_surat_penawaran';
    else if (type === 'perbandingan') key = 'urut_perbandingan';
    else if (type === 'notulen') key = 'urut_notulen';
    await this.setPengaturan(key, String(nextVal));
  }

  // Setup Sheets structure on Google Apps Script Web App
  public async setupSheets(): Promise<{ success: boolean; message: string; createdTabs?: string[]; updatedTabs?: any[] }> {
    if (!this.config.webhookUrl) {
      return { success: false, message: 'API Endpoint belum dikonfigurasi di menu Pengaturan.' };
    }
    try {
      const res = await fetch(this.config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'setupSheets' }),
      });
      const json = await res.json();
      return {
        success: json.ok || json.status === 'success',
        message: json.data?.message || json.message || 'Struktur skema tabel berhasil diverifikasi dan diperbarui.',
        createdTabs: json.data?.createdTabs,
        updatedTabs: json.data?.updatedTabs,
      };
    } catch (err: any) {
      return { success: false, message: err.message || 'Gagal menjalankan inisialisasi skema pada Basis Data Cloud.' };
    }
  }

  public getLiburList(): Libur[] {
    return this.getLocalData<Libur>('LIBUR');
  }

  // Pratinjau & penguncian nomor SURAT_KELUAR untuk SPJ (terpisah dari PBJ)
  public async getNextSuratKeluarPreview(
    tahun: number = new Date().getFullYear(),
    tanggalRef?: string
  ): Promise<{ nomorUrut: number; nomorFormatted: string; template: string }> {
    const counters = this.getLocalData<CounterNomor>('COUNTER_NOMOR');
    const c = counters.find(
      (item) => Number(item.tahun) === Number(tahun) && String(item.jenis || '').toUpperCase() === 'SURAT_KELUAR'
    );
    let lastNum = c ? Number(c.nilai_terakhir) || 0 : 0;

    // Cek juga tab NOTULEN yang sudah ada agar nomor urut tidak mundur
    const notulens = this.getLocalData<Notulen>('NOTULEN');
    for (const n of notulens) {
      const nUrut = Number(n.nomor_urut_surat_keluar) || 0;
      const nYear = n.tgl_undangan ? parseInt(n.tgl_undangan.slice(0, 4), 10) : tahun;
      if (nYear === Number(tahun) && nUrut > lastNum) {
        lastNum = nUrut;
      }
      const matchPrefix = String(n.nomor_undangan || '').match(/^(\d{1,4})\//);
      if (matchPrefix && nYear === Number(tahun)) {
        const parsed = parseInt(matchPrefix[1], 10) || 0;
        if (parsed > lastNum) lastNum = parsed;
      }
    }

    const nextNumber = lastNum + 1;
    const settings = this.getLocalData<Pengaturan>('PENGATURAN');
    const tplSetting = settings.find((s) => s.kunci === 'template_surat_keluar');
    const template = tplSetting?.nilai || '{urut}/Udg/{klasifikasi}/{YYYY}';

    const desaList = this.getLocalData<Desa>('DESA');
    const profilList = this.getLocalData<ProfilDesa>('PROFIL_DESA');
    const klasifikasi =
      desaList[0]?.kode_klasifikasi || profilList[0]?.kode_klasifikasi || profilList[0]?.kode_desa || '403.401.02';

    const nomorFormatted = formatNomor(template, {
      urut: nextNumber,
      klasifikasi,
      tanggal: tanggalRef || `${tahun}-01-01`,
    });

    return {
      nomorUrut: nextNumber,
      nomorFormatted,
      template,
    };
  }

  public async commitSuratKeluarCounter(
    tahun: number = new Date().getFullYear(),
    tanggalRef?: string
  ): Promise<{ nomorUrut: number; nomorFormatted: string }> {
    const preview = await this.getNextSuratKeluarPreview(tahun, tanggalRef);
    let committedNum = preview.nomorUrut;

    if (this.config.webhookUrl) {
      try {
        const res = await fetch(this.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'nextCounterAtomic',
            tahun,
            jenis: 'SURAT_KELUAR',
          }),
        });
        const json = await res.json().catch(() => null);
        if (json?.ok && json?.data?.nilai_terakhir) {
          committedNum = Math.max(committedNum, Number(json.data.nilai_terakhir) || committedNum);
        }
      } catch (err) {
        console.warn('Gagal mengambil counter atomik SURAT_KELUAR remote, menggunakan counter lokal:', err);
      }
    }

    const counters = this.getLocalData<CounterNomor>('COUNTER_NOMOR');
    const idx = counters.findIndex(
      (item) => Number(item.tahun) === Number(tahun) && String(item.jenis || '').toUpperCase() === 'SURAT_KELUAR'
    );
    if (idx >= 0) {
      counters[idx] = { ...counters[idx], nilai_terakhir: committedNum, jenis: 'SURAT_KELUAR' };
    } else {
      counters.push({ tahun: Number(tahun), nilai_terakhir: committedNum, jenis: 'SURAT_KELUAR' });
    }
    this.setLocalData('COUNTER_NOMOR', counters);

    const desaList = this.getLocalData<Desa>('DESA');
    const profilList = this.getLocalData<ProfilDesa>('PROFIL_DESA');
    const klasifikasi =
      desaList[0]?.kode_klasifikasi || profilList[0]?.kode_klasifikasi || profilList[0]?.kode_desa || '403.401.02';

    const nomorFormatted = formatNomor(preview.template, {
      urut: committedNum,
      klasifikasi,
      tanggal: tanggalRef || `${tahun}-01-01`,
    });

    return { nomorUrut: committedNum, nomorFormatted };
  }

  public async uploadFotoSpj(payload: {
    base64Data: string;
    fileName: string;
    folderName?: string;
  }): Promise<{ success: boolean; fileId: string; fileName: string; url: string; message?: string }> {
    // Gambar dokumentasi SPJ disematkan langsung ke dokumen (tanpa diunggah ke cloud/Drive)
    return {
      success: true,
      fileId: 'EMBEDDED',
      fileName: payload.fileName,
      url: payload.base64Data,
      message: 'Foto disematkan langsung di dokumen.',
    };
  }

  // Get next sequential number preview for modal (KHUSUS PBJ, tidak mencampur SURAT_KELUAR)
  public async getCounterPreview(
    tahun: number,
    metode: MetodePengadaan = 'PERMINTAAN_PENAWARAN'
  ): Promise<{ nomorUrut: number; nomorFormatted: string; templates: Record<string, string> }> {
    // 1. Cek COUNTER_NOMOR lokal (khusus PBJ atau baris lama tanpa jenis)
    const counters = this.getLocalData<CounterNomor>('COUNTER_NOMOR');
    const c = counters.find(
      (item) => Number(item.tahun) === tahun && (!item.jenis || String(item.jenis).toUpperCase() === 'PBJ')
    );
    let lastNum = c ? Number(c.nilai_terakhir) : 0;

    // 2. Cek juga TRANSAKSI lokal bila ada transaksi dengan nomor lebih tinggi
    const trans = this.getLocalData<Transaksi>('TRANSAKSI');
    const txThisYear = trans.filter((t) => Number(t.tahun) === tahun);
    if (txThisYear.length > 0) {
      const maxTx = Math.max(...txThisYear.map((t) => Number(t.nomor_urut) || 0));
      if (maxTx > lastNum) lastNum = maxTx;
    }

    const nextNumber = lastNum + 1;
    const settings = this.getLocalData<Pengaturan>('PENGATURAN');
    const getSetting = (k: string, def: string) => {
      const found = settings.find((s) => s.kunci === k);
      return found ? found.nilai : def;
    };

    const desaList = this.getLocalData<Desa>('DESA');
    const profilList = this.getLocalData<ProfilDesa>('PROFIL_DESA');
    const klasifikasi =
      desaList[0]?.kode_klasifikasi || profilList[0]?.kode_klasifikasi || profilList[0]?.kode_desa || '403.401.02';

    const templateMap: Record<string, string> = {
      template_permintaan_penawaran: getSetting('template_permintaan_penawaran', '{urut}/PP-PK/{klasifikasi}/{YYYY}'),
      template_undangan_negosiasi: getSetting('template_undangan_negosiasi', '{urut}/Udg-PK/{klasifikasi}/{YYYY}'),
      template_ba_negosiasi_pp: getSetting('template_ba_negosiasi_pp', '{urut}/BA-NH/PKA/{YYYY}'),
      template_surat_perjanjian: getSetting('template_surat_perjanjian', '{urut}/SP-PKA/{klasifikasi}/{YYYY}'),
      template_ba_pemeriksaan: getSetting('template_ba_pemeriksaan', '{urut}/BA-PHP/{klasifikasi}/{YYYY}'),
      template_ba_pembayaran: getSetting('template_ba_pembayaran', '{urut}/BA-PKP/{klasifikasi}/{YYYY}'),
      template_bast: getSetting('template_bast', '{urut}/BAST-HP/{klasifikasi}/{YYYY}'),
      template_surat_pembelian_langsung: getSetting('template_surat_pembelian_langsung', '900/PL-PKA/ID-{urut}/{MM}/{YYYY}'),
      template_ba_negosiasi_pl: getSetting('template_ba_negosiasi_pl', '{urut}/BA-NH/PKA/{MM}/{YYYY}'),
    };

    const targetTemplate =
      metode === 'PEMBELIAN_LANGSUNG'
        ? templateMap.template_surat_pembelian_langsung
        : templateMap.template_permintaan_penawaran;

    const nomorFormatted = formatNomor(targetTemplate, nextNumber, klasifikasi, new Date().getMonth() + 1, tahun);

    return {
      nomorUrut: nextNumber,
      nomorFormatted,
      templates: templateMap,
    };
  }

  // Calculate Sisa Pagu for a Kegiatan
  public getSisaPagu(
    kegiatanId: string,
    currentTransaksiId?: string
  ): { pagu: number; terpakai: number; sisa: number } {
    const kegList = this.getLocalData<Kegiatan>('KEGIATAN');
    const kegApbdes = this.getLocalData<KegiatanApbdes>('KEGIATAN_APBDES');
    const keg = kegList.find((k) => k.id === kegiatanId) || kegApbdes.find((k) => k.id === kegiatanId);
    const pagu = keg ? Number(keg.pagu) || 0 : 0;

    const allTx = this.getLocalData<Transaksi>('TRANSAKSI');
    const activeTx = allTx.filter(
      (t) => t.kegiatan_id === kegiatanId && t.status === 'AKTIF' && t.id !== currentTransaksiId
    );
    const allItems = this.getLocalData<TransaksiItem>('PENGADAAN_ITEM');

    let terpakai = 0;
    for (const tx of activeTx) {
      const items = allItems.filter((i) => i.transaksi_id === tx.id);
      for (const it of items) {
        const pr = Number(it.harga_negosiasi) > 0 ? Number(it.harga_negosiasi) : Number(it.harga_satuan);
        terpakai += (Number(it.volume) || 0) * (pr || 0);
      }
    }

    // Also include legacy PENGADAAN if not already converted
    const legacyPengadaan = this.getLocalData<Pengadaan>('PENGADAAN');
    for (const lp of legacyPengadaan) {
      if (lp.kegiatan_id === kegiatanId && !activeTx.some((tx) => tx.id === lp.id)) {
        terpakai += Number(lp.total) || 0;
      }
    }

    return {
      pagu,
      terpakai,
      sisa: Math.max(0, pagu - terpakai),
    };
  }

  // Save transaction atomically (Fase 1)
  public async saveTransaksi(payload: {
    metode: MetodePengadaan;
    tanggal_pengadaan: string;
    kegiatan_id: string;
    rekening_id: string;
    penyedia_id: string;
    nama_pekerjaan: string;
    uraian_jenis_belanja: string;
    jenis_belanja?: string;
    uraian_belanja?: string;
    batas_putus_hari?: number;
    pka_id: string;
    kepala_desa_id: string;
    jangka_waktu_hari: number;
    denda_persen: number;
    denda_mode?: 'PERMIL' | 'PERSEN';
    denda_nilai?: number;
    nomor_sk_tpk: string;
    tanggal_sk_tpk: string;
    dibuat_oleh?: string;
    tpk: Array<{ pejabat_id: string; peran_tpk: 'KETUA' | 'SEKRETARIS' | 'ANGGOTA' }>;
    items: Array<{
      uraian: string;
      volume: number;
      satuan: string;
      spesifikasi: string;
      harga_satuan: number;
      harga_negosiasi: number;
      minggu_kirim: string;
    }>;
  }): Promise<{ success: boolean; message: string; transaksi?: Transaksi; pengadaan?: Pengadaan; items?: TransaksiItem[]; nomorUrut?: number }> {
    // Ekstrak tahun dari tanggal_pengadaan (dd/mm/yyyy)
    let tahun = new Date().getFullYear();
    const parts = (payload.tanggal_pengadaan || '').split('/');
    if (parts.length === 3 && parseInt(parts[2], 10) > 2000) {
      tahun = parseInt(parts[2], 10);
    }

    let remoteNomorUrut: number | null = null;
    let remoteTxId: string | null = null;

    // 1. Hitung nomor urut berikutnya secara sinkron & konsisten (khusus PBJ)
    const counters = this.getLocalData<CounterNomor>('COUNTER_NOMOR');
    let counterObj = counters.find(
      (c) => Number(c.tahun) === tahun && (!c.jenis || String(c.jenis).toUpperCase() === 'PBJ')
    );
    if (!counterObj) {
      counterObj = { tahun, nilai_terakhir: 0, jenis: 'PBJ' };
      counters.push(counterObj);
    }

    const existingTrans = this.getLocalData<Transaksi>('TRANSAKSI');
    const existingPeng = this.getLocalData<Pengadaan>('PENGADAAN');
    const maxTx = Math.max(
      0,
      ...existingTrans.filter((t) => Number(t.tahun) === tahun).map((t) => Number(t.nomor_urut) || 0),
      ...existingPeng.map((p) => Number(p.nomor_urut) || 0)
    );
    const baseNumber = Math.max(Number(counterObj.nilai_terakhir) || 0, maxTx);
    const nextNomorUrut = baseNumber + 1;
    counterObj.nilai_terakhir = nextNomorUrut;
    this.setLocalData('COUNTER_NOMOR', counters);

    const pad3 = String(nextNomorUrut).padStart(3, '0');
    const transaksiId = `TRX-${tahun}-${pad3}`;

    const newTransaksi: Transaksi = {
      id: transaksiId,
      nomor_urut: nextNomorUrut,
      tahun,
      metode: payload.metode,
      status: 'AKTIF',
      tanggal_pengadaan: payload.tanggal_pengadaan,
      kegiatan_id: payload.kegiatan_id,
      rekening_id: payload.rekening_id,
      penyedia_id: payload.penyedia_id,
      nama_pekerjaan: payload.nama_pekerjaan,
      uraian_jenis_belanja: payload.uraian_jenis_belanja,
      pka_id: payload.pka_id,
      kepala_desa_id: payload.kepala_desa_id,
      jangka_waktu_hari: payload.jangka_waktu_hari || 0,
      denda_persen: payload.denda_persen || 0.1,
      denda_mode: payload.denda_mode || 'PERMIL',
      denda_nilai: payload.denda_nilai || 1,
      nomor_sk_tpk: payload.nomor_sk_tpk || '',
      tanggal_sk_tpk: payload.tanggal_sk_tpk || '',
      jenis_belanja: payload.jenis_belanja || 'Belanja Modal',
      uraian_belanja: payload.uraian_belanja || payload.uraian_jenis_belanja || 'Belanja Modal Bahan Baku',
      batas_putus_hari: payload.batas_putus_hari || 15,
      dibuat_oleh: payload.dibuat_oleh || 'Operator Desa',
      dibuat_pada: new Date().toISOString(),
    };

    // Simpan ke tab TRANSAKSI lokal
    const allTransaksi = this.getLocalData<Transaksi>('TRANSAKSI');
    allTransaksi.push(newTransaksi);
    this.setLocalData('TRANSAKSI', allTransaksi);

    // Simpan ke tab PENGADAAN_ITEM lokal
    const allItems = this.getLocalData<TransaksiItem>('PENGADAAN_ITEM');
    let totalKalkulasi = 0;
    const newItems: TransaksiItem[] = payload.items.map((it, idx) => {
      const price = it.harga_negosiasi > 0 ? it.harga_negosiasi : it.harga_satuan;
      totalKalkulasi += it.volume * price;
      return {
        id: `${transaksiId}-ITM-${idx + 1}`,
        transaksi_id: transaksiId,
        urutan: idx + 1,
        uraian: it.uraian,
        volume: it.volume,
        satuan: it.satuan,
        spesifikasi: it.spesifikasi,
        harga_satuan: it.harga_satuan,
        harga_negosiasi: it.harga_negosiasi,
        minggu_kirim: it.minggu_kirim,
      };
    });
    allItems.push(...newItems);
    this.setLocalData('PENGADAAN_ITEM', allItems);

    // Simpan ke tab TRANSAKSI_TPK lokal
    const allTpk = this.getLocalData<TransaksiTpk>('TRANSAKSI_TPK');
    const newTpk: TransaksiTpk[] = (payload.tpk || []).map((t) => ({
      transaksi_id: transaksiId,
      pejabat_id: t.pejabat_id,
      peran_tpk: t.peran_tpk,
    }));
    allTpk.push(...newTpk);
    this.setLocalData('TRANSAKSI_TPK', allTpk);

    // Generate dan inisialisasi nomor dokumen ke TRANSAKSI_DOKUMEN lokal
    const previewData = await this.getCounterPreview(tahun, payload.metode);
    const desaList = this.getLocalData<Desa>('DESA');
    const profilList = this.getLocalData<ProfilDesa>('PROFIL_DESA');
    const klasifikasi =
      desaList[0]?.kode_klasifikasi || profilList[0]?.kode_klasifikasi || profilList[0]?.kode_desa || '403.401.02';
    const month = parts.length === 3 ? parseInt(parts[1], 10) : new Date().getMonth() + 1;

    const allDokumen = this.getLocalData<TransaksiDokumen>('TRANSAKSI_DOKUMEN');
    const initialDocs: TransaksiDokumen[] = [];

    const jadwalPp = hitungJadwalDokumenPp(payload.tanggal_pengadaan, payload.jangka_waktu_hari || 30);
    const tglSp = jadwalPp.tahapan.SURAT_PERMINTAAN_PENAWARAN?.tanggal || payload.tanggal_pengadaan;
    const tglPny = jadwalPp.tahapan.SURAT_PENAWARAN_PENYEDIA?.tanggal || payload.tanggal_pengadaan;
    const tglUdg = jadwalPp.tahapan.UNDANGAN_NEGOSIASI?.tanggal || payload.tanggal_pengadaan;
    const tglNego = jadwalPp.tahapan.BA_NEGOSIASI_PP?.tanggal || payload.tanggal_pengadaan;
    const tglKtr = jadwalPp.tahapan.SURAT_PERJANJIAN?.tanggal || payload.tanggal_pengadaan;
    const tglPhp = jadwalPp.tahapan.BA_PEMERIKSAAN_PHP?.tanggal || payload.tanggal_pengadaan;
    const tglBast = jadwalPp.tahapan.BAST_HP?.tanggal || payload.tanggal_pengadaan;
    const tglByr = jadwalPp.tahapan.BA_PEMBAYARAN_PKP?.tanggal || payload.tanggal_pengadaan;

    if (payload.metode === 'PEMBELIAN_LANGSUNG') {
      initialDocs.push(
        {
          id: `${transaksiId}-DOC-1`,
          transaksi_id: transaksiId,
          jenis: 'SURAT_PEMBELIAN_LANGSUNG',
          nomor: formatNomor(previewData.templates.template_surat_pembelian_langsung, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: payload.tanggal_pengadaan,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-2`,
          transaksi_id: transaksiId,
          jenis: 'BA_NEGOSIASI_PL',
          nomor: formatNomor(previewData.templates.template_ba_negosiasi_pl, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: payload.tanggal_pengadaan,
          pelanggaran_urutan: false,
        }
      );
    } else {
      initialDocs.push(
        {
          id: `${transaksiId}-DOC-1`,
          transaksi_id: transaksiId,
          jenis: 'SURAT_PERMINTAAN_PENAWARAN',
          nomor: formatNomor(previewData.templates.template_permintaan_penawaran, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglSp,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-2`,
          transaksi_id: transaksiId,
          jenis: 'SURAT_PENAWARAN_PENYEDIA',
          nomor: `…../…../${tahun}`,
          tanggal: tglPny,
          data_tambahan: JSON.stringify({ nomor_surat_penawaran: '' }),
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-3`,
          transaksi_id: transaksiId,
          jenis: 'UNDANGAN_NEGOSIASI',
          nomor: formatNomor(previewData.templates.template_undangan_negosiasi, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglUdg,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-4`,
          transaksi_id: transaksiId,
          jenis: 'BA_NEGOSIASI_PP',
          nomor: formatNomor(previewData.templates.template_ba_negosiasi_pp, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglNego,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-5`,
          transaksi_id: transaksiId,
          jenis: 'SURAT_PERJANJIAN',
          nomor: formatNomor(previewData.templates.template_surat_perjanjian, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglKtr,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-6`,
          transaksi_id: transaksiId,
          jenis: 'BA_PEMERIKSAAN_PHP',
          nomor: formatNomor(previewData.templates.template_ba_pemeriksaan, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglPhp,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-7`,
          transaksi_id: transaksiId,
          jenis: 'BAST_HP',
          nomor: formatNomor(previewData.templates.template_bast, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglBast,
          pelanggaran_urutan: false,
        },
        {
          id: `${transaksiId}-DOC-8`,
          transaksi_id: transaksiId,
          jenis: 'BA_PEMBAYARAN_PKP',
          nomor: formatNomor(previewData.templates.template_ba_pembayaran, nextNomorUrut, klasifikasi, month, tahun),
          tanggal: tglByr,
          pelanggaran_urutan: false,
        }
      );
    }

    allDokumen.push(...initialDocs);
    this.setLocalData('TRANSAKSI_DOKUMEN', allDokumen);

    // Simpan ke tab legacy PENGADAAN lokal
    const legacyPengadaanRow: Pengadaan = {
      id: transaksiId,
      kegiatan_id: payload.kegiatan_id,
      tanggal: payload.tanggal_pengadaan,
      penyedia_id: payload.penyedia_id,
      kode_belanja: payload.rekening_id,
      jenis: payload.metode === 'PEMBELIAN_LANGSUNG' ? 'langsung' : 'penawaran',
      nomor_surat: initialDocs[0]?.nomor || '',
      nomor_perbandingan: initialDocs[1]?.nomor || '',
      total: totalKalkulasi,
      dibuat_oleh: payload.dibuat_oleh || 'Operator Desa',
      nomor_urut: nextNomorUrut,
      metode: payload.metode,
      status: 'AKTIF',
      rekening_id: payload.rekening_id,
      nama_pekerjaan: payload.nama_pekerjaan,
      uraian_jenis_belanja: payload.uraian_jenis_belanja,
      pka_id: payload.pka_id,
      kepala_desa_id: payload.kepala_desa_id,
      jangka_waktu_hari: payload.jangka_waktu_hari,
      denda_persen: payload.denda_persen,
      nomor_sk_tpk: payload.nomor_sk_tpk,
      tanggal_sk_tpk: payload.tanggal_sk_tpk,
    };
    const legacyPengadaan = this.getLocalData<Pengadaan>('PENGADAAN');
    legacyPengadaan.push(legacyPengadaanRow);
    this.setLocalData('PENGADAAN', legacyPengadaan);

    // 2. Sinkronkan ke Google Spreadsheet (PENGADAAN dan PENGADAAN_ITEM) secara cepat & paralel
    if (this.config.webhookUrl) {
      const webhookUrl = this.config.webhookUrl;
      const remoteSync = async () => {
        try {
          // A. Kirim ke tab PENGADAAN (kompatibel penuh dengan Apps Script aktif)
          const pengadaanPromise = fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'append',
              tab: 'PENGADAAN',
              data: legacyPengadaanRow,
            }),
          }).catch((err) => console.warn('Gagal append PENGADAAN remote:', err));

          // B. Kirim setiap item ke tab PENGADAAN_ITEM dengan nama kolom lengkap
          const itemsPromises = newItems.map((it) =>
            fetch(webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'append',
                tab: 'PENGADAAN_ITEM',
                data: {
                  id: it.id,
                  pengadaan_id: transaksiId,
                  transaksi_id: transaksiId,
                  urutan: it.urutan,
                  uraian: it.uraian,
                  uraian_barang: it.uraian,
                  volume: it.volume,
                  satuan: it.satuan,
                  harga: it.harga_satuan,
                  harga_satuan: it.harga_satuan,
                  harga_negosiasi: it.harga_negosiasi > 0 ? it.harga_negosiasi : it.harga_satuan,
                  spesifikasi: it.spesifikasi,
                  jumlah_harga: (it.volume || 0) * (it.harga_negosiasi > 0 ? it.harga_negosiasi : it.harga_satuan),
                  minggu_kirim: it.minggu_kirim,
                },
              }),
            }).catch((err) => console.warn('Gagal append PENGADAAN_ITEM remote:', err))
          );

          // C. Update counter nomor di remote bila ada
          const counterPromise = fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'update',
              tab: 'COUNTER_NOMOR',
              data: counterObj,
            }),
          }).catch(() => null);

          // D. Coba juga action saveTransaksi atomic bila skrip mendukung
          const atomicPromise = fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'saveTransaksi',
              payload: {
                ...payload,
                tahun,
                transaksi_id: transaksiId,
                nomor_urut: nextNomorUrut,
              },
            }),
          }).catch(() => null);

          await Promise.all([pengadaanPromise, ...itemsPromises, counterPromise, atomicPromise]);
        } catch (err) {
          console.warn('Gagal sinkron remote transaksi:', err);
        }
      };

      // Beri toleransi tunggu maks 1.5 detik agar remote write sempat jalan, tanpa memperlambat UI jika lemot
      await Promise.race([
        remoteSync(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }

    return {
      success: true,
      message: `Transaksi berhasil disimpan secara atomik dengan Nomor Urut ${pad3}!`,
      transaksi: newTransaksi,
      pengadaan: legacyPengadaanRow,
      items: newItems,
      nomorUrut: nextNomorUrut,
    };
  }

  // Batalkan transaksi (soft delete dengan status BATAL)
  public async batalkanTransaksi(transaksiId: string): Promise<{ success: boolean; message: string }> {
    const list = this.getLocalData<Transaksi>('TRANSAKSI');
    const item = list.find((t) => t.id === transaksiId);
    if (!item) {
      return { success: false, message: 'Transaksi tidak ditemukan.' };
    }
    item.status = 'BATAL';
    this.setLocalData('TRANSAKSI', list);

    // Update juga di legacy PENGADAAN
    const legList = this.getLocalData<Pengadaan>('PENGADAAN');
    const legItem = legList.find((p) => p.id === transaksiId);
    if (legItem) {
      legItem.status = 'BATAL';
      this.setLocalData('PENGADAAN', legList);
    }

    if (this.config.webhookUrl) {
      const webhookUrl = this.config.webhookUrl;
      const remoteVoid = async () => {
        try {
          // Update status di tab PENGADAAN
          await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'update',
              tab: 'PENGADAAN',
              data: { id: transaksiId, status: 'BATAL' },
            }),
          });
        } catch (err) {
          console.warn('Gagal remote update status PENGADAAN:', err);
        }
      };

      await Promise.race([
        remoteVoid(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }

    return { success: true, message: `Transaksi ${transaksiId} berhasil dibatalkan (void).` };
  }

  // Definisi daftar tahapan dokumen per metode
  public getDokumenDefinisiList(metode: MetodePengadaan): Array<{
    id: string;
    jenis: string;
    urutan: number;
    nama: string;
    pihak: string;
    keterangan: string;
    templateKey?: string;
    defaultHariOffset: number;
  }> {
    if (metode === 'PEMBELIAN_LANGSUNG') {
      return [
        {
          id: 'DOC-PL-1',
          jenis: 'SURAT_PEMBELIAN_LANGSUNG',
          urutan: 1,
          nama: 'Surat Pembelian Langsung',
          pihak: 'PKA kepada Penyedia Barang/Jasa',
          keterangan: 'Surat resmi pemesanan barang dan kesepakatan spesifikasi',
          templateKey: 'template_surat_pembelian_langsung',
          defaultHariOffset: 0,
        },
        {
          id: 'DOC-PL-2',
          jenis: 'BA_NEGOSIASI_PL',
          urutan: 2,
          nama: 'Berita Acara Negosiasi Harga',
          pihak: 'PKA, TPK, dan Penyedia Barang/Jasa',
          keterangan: 'Berita acara kesepakatan harga negosiasi dan efisiensi anggaran',
          templateKey: 'template_ba_negosiasi_pl',
          defaultHariOffset: 0,
        },
      ];
    }

    return [
      {
        id: 'DOC-PP-1',
        jenis: 'SURAT_PERMINTAAN_PENAWARAN',
        urutan: 1,
        nama: 'Surat Permintaan Penawaran',
        pihak: 'PKA kepada Penyedia Barang/Jasa',
        keterangan: 'Penyampaian spesifikasi teknis dan permintaan penawaran harga',
        templateKey: 'template_permintaan_penawaran',
        defaultHariOffset: 0,
      },
      {
        id: 'DOC-PP-2',
        jenis: 'SURAT_PENAWARAN_PENYEDIA',
        urutan: 2,
        nama: 'Surat Penawaran Harga',
        pihak: 'Penyedia Barang/Jasa kepada TPK',
        keterangan: 'Pemasukan penawaran harga dan spesifikasi teknis dari penyedia',
        templateKey: 'template_surat_penawaran',
        defaultHariOffset: 1,
      },
      {
        id: 'DOC-PP-3',
        jenis: 'UNDANGAN_NEGOSIASI',
        urutan: 3,
        nama: 'Undangan Negosiasi Harga',
        pihak: 'PKA kepada Penyedia Barang/Jasa',
        keterangan: 'Undangan rapat negosiasi harga',
        templateKey: 'template_undangan_negosiasi',
        defaultHariOffset: 2,
      },
      {
        id: 'DOC-PP-4',
        jenis: 'BA_NEGOSIASI_PP',
        urutan: 4,
        nama: 'BA Negosiasi Harga',
        pihak: 'PKA, Tim TPK, dan Penyedia',
        keterangan: 'Berita acara kesepakatan harga negosiasi final',
        templateKey: 'template_ba_negosiasi_pp',
        defaultHariOffset: 3,
      },
      {
        id: 'DOC-PP-5',
        jenis: 'SURAT_PERJANJIAN',
        urutan: 5,
        nama: 'Surat Perjanjian (Kontrak 11 Pasal)',
        pihak: 'PKA dan Penyedia Barang/Jasa',
        keterangan: 'Perjanjian kerja mengikat mencakup hak, kewajiban, dan 11 pasal baku',
        templateKey: 'template_surat_perjanjian',
        defaultHariOffset: 3,
      },
      {
        id: 'DOC-PP-6',
        jenis: 'BA_PEMERIKSAAN_PHP',
        urutan: 6,
        nama: 'BA Pemeriksaan Hasil Pekerjaan (BA-PHP)',
        pihak: 'Tim Pelaksana Kegiatan (TPK) kepada PKA',
        keterangan: 'Hasil pengujian fisik barang/jasa dinyatakan 100% baik dan sesuai',
        templateKey: 'template_ba_pemeriksaan',
        defaultHariOffset: 10,
      },
      {
        id: 'DOC-PP-7',
        jenis: 'BAST_HP',
        urutan: 7,
        nama: 'BA Serah Terima Hasil Pekerjaan (BAST-HP)',
        pihak: 'PKA kepada Kepala Desa / Penyedia kepada PKA',
        keterangan: 'Serah terima hasil pekerjaan dari penyedia kepada PKA',
        templateKey: 'template_bast',
        defaultHariOffset: 11,
      },
      {
        id: 'DOC-PP-8',
        jenis: 'BA_PEMBAYARAN_PKP',
        urutan: 8,
        nama: 'BA Pembayaran ke Penyedia (BA-PKP)',
        pihak: 'PKA kepada Penyedia, disaksikan Kepala Desa',
        keterangan: 'Dasar pembayaran tagihan dan penyelesaian administrasi keuangan',
        templateKey: 'template_ba_pembayaran',
        defaultHariOffset: 12,
      },
    ];
  }

  // Mendapatkan rincian lengkap transaksi dan sinkronisasi seluruh dokumen tahapan
  public async getTransaksiDetail(transaksiId: string): Promise<{
    transaksi: Transaksi;
    items: TransaksiItem[];
    tpk: Array<{ pejabat: Pejabat; peran_tpk: 'KETUA' | 'SEKRETARIS' | 'ANGGOTA' }>;
    dokumen: Array<
      TransaksiDokumen & {
        urutan: number;
        nama: string;
        pihak: string;
        keterangan: string;
        isPelanggaranUrutan: boolean;
        pesanPelanggaran?: string;
        isWeekend?: boolean;
        pesanWeekend?: string;
        isCriticalViolation?: boolean;
        dataObj: Record<string, any>;
      }
    >;
    kegiatan: Kegiatan | null;
    penyedia: Penyedia | null;
    pka: Pejabat | null;
    kepalaDesa: Pejabat | null;
    desa: Desa | null;
    totalPenawaran: number;
    totalNegosiasi: number;
    selisihHemat: number;
  }> {
    const sameId = (a: unknown, b: unknown): boolean =>
      Boolean(a !== undefined && a !== null && b !== undefined && b !== null) &&
      String(a).trim() !== '' &&
      String(a).trim() === String(b).trim();
    const normText = (v: unknown): string =>
      String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');

    // 1. Ambil data transaksi utama
    const allTx = this.getLocalData<Transaksi>('TRANSAKSI');
    const legList = this.getLocalData<Pengadaan>('PENGADAAN');
    const foundTx = allTx.find((t) => sameId(t.id, transaksiId));
    const leg = legList.find((p) => sameId(p.id, transaksiId));
    let tx: Transaksi | undefined = foundTx
      ? {
          ...foundTx,
          kegiatan_id: String(foundTx.kegiatan_id || leg?.kegiatan_id || '').trim(),
          rekening_id: String(foundTx.rekening_id || leg?.kode_belanja || '').trim(),
          penyedia_id: String(foundTx.penyedia_id || leg?.penyedia_id || '').trim(),
          pka_id: String(foundTx.pka_id || leg?.pka_id || '').trim(),
          kepala_desa_id: String(foundTx.kepala_desa_id || leg?.kepala_desa_id || '').trim(),
          nama_pekerjaan: foundTx.nama_pekerjaan || leg?.nama_pekerjaan || '',
          uraian_jenis_belanja: foundTx.uraian_jenis_belanja || leg?.uraian_jenis_belanja || '',
        }
      : undefined;

    // Jika tidak ditemukan di TRANSAKSI, periksa di PENGADAAN (legacy)
    if (!tx && leg) {
      tx = {
        id: leg.id,
        nomor_urut: leg.nomor_urut || 1,
        tahun: parseInt(leg.tanggal?.split('/')[2] || '2026', 10),
        metode: leg.metode || (leg.jenis === 'langsung' ? 'PEMBELIAN_LANGSUNG' : 'PERMINTAAN_PENAWARAN'),
        status: leg.status || 'AKTIF',
        tanggal_pengadaan: leg.tanggal || '11/03/2026',
        kegiatan_id: String(leg.kegiatan_id || '').trim(),
        rekening_id: String(leg.kode_belanja || '').trim(),
        penyedia_id: String(leg.penyedia_id || '').trim(),
        nama_pekerjaan: leg.nama_pekerjaan || 'Pengadaan Barang dan Jasa Desa',
        uraian_jenis_belanja: leg.uraian_jenis_belanja || 'Belanja Barang dan Jasa',
        pka_id: String(leg.pka_id || '').trim(),
        kepala_desa_id: String(leg.kepala_desa_id || '').trim(),
        jangka_waktu_hari: leg.jangka_waktu_hari || 30,
        denda_persen: leg.denda_persen || 0.1,
        nomor_sk_tpk: leg.nomor_sk_tpk || '188.4/01/KEP/403.401.02/2026',
        tanggal_sk_tpk: leg.tanggal_sk_tpk || '02/01/2026',
        dibuat_oleh: leg.dibuat_oleh || 'Operator Desa',
        dibuat_pada: new Date().toISOString(),
      };
    }

    if (!tx) {
      throw new Error(`Transaksi dengan ID ${transaksiId} tidak ditemukan.`);
    }

    // 2. Ambil rincian item
    const allItems = this.getLocalData<TransaksiItem>('PENGADAAN_ITEM');
    let items = allItems.filter((i) => sameId(i.transaksi_id, tx!.id));
    if (items.length === 0) {
      // Coba periksa pengadaan_id
      items = allItems.filter((i) => sameId((i as any).pengadaan_id, tx!.id));
    }

    // Hitung total penawaran dan negosiasi secara dinamis (tanpa menyimpan ke DB)
    let totalPenawaran = 0;
    let totalNegosiasi = 0;
    for (const it of items) {
      const vol = Number(it.volume) || 0;
      const hrgSat = Number(it.harga_satuan) || Number((it as any).harga) || 0;
      const hrgNego = Number(it.harga_negosiasi) > 0 ? Number(it.harga_negosiasi) : hrgSat;
      totalPenawaran += vol * hrgSat;
      totalNegosiasi += vol * hrgNego;
    }
    const selisihHemat = Math.max(0, totalPenawaran - totalNegosiasi);

    // 3. Ambil data pejabat TPK
    const allTpk = this.getLocalData<TransaksiTpk>('TRANSAKSI_TPK');
    const tpkRows = allTpk.filter((t) => sameId(t.transaksi_id, tx!.id));
    const allPejabat = this.getLocalData<Pejabat>('PEJABAT');
    const allPka = this.getLocalData<Pka>('PKA');

    const tpkMembers: Array<{ pejabat: Pejabat; peran_tpk: 'KETUA' | 'SEKRETARIS' | 'ANGGOTA' }> = [];
    for (const tr of tpkRows) {
      const p = allPejabat.find((pj) => sameId(pj.id, tr.pejabat_id));
      if (p) {
        tpkMembers.push({ pejabat: p, peran_tpk: tr.peran_tpk });
      }
    }

    // 4. Ambil entitas terkait
    const allKeg = this.getLocalData<Kegiatan>('KEGIATAN');
    const allPeny = this.getLocalData<Penyedia>('PENYEDIA');
    const allDesa = this.getLocalData<Desa>('DESA');

    const kegiatan = allKeg.find((k) => sameId(k.id, tx!.kegiatan_id)) || null;
    const penyediaRefNorm = normText(tx.penyedia_id);
    const penyedia =
      allPeny.find((p) => sameId(p.id, tx!.penyedia_id)) ||
      (penyediaRefNorm
        ? allPeny.find(
            (p) =>
              normText(p.perusahaan) === penyediaRefNorm ||
              normText(p.nama_usaha) === penyediaRefNorm ||
              normText(p.nama) === penyediaRefNorm ||
              normText(p.nama_pimpinan) === penyediaRefNorm
          )
        : undefined) ||
      null;

    const pkaFromTable = (row: Pka | undefined): Pejabat | null =>
      row
        ? {
            id: row.id,
            nama: row.nama,
            jabatan: row.jabatan,
            peran: 'KASI_KAUR',
            aktif: true,
          }
        : null;
    const pkaNorm = normText(tx.pka_id);
    const kegPkaNorm = normText(kegiatan?.pka);
    const pka =
      allPejabat.find((p) => sameId(p.id, tx!.pka_id)) ||
      pkaFromTable(allPka.find((pk) => sameId(pk.id, tx!.pka_id))) ||
      (pkaNorm
        ? allPejabat.find((p) => normText(p.nama) === pkaNorm) ||
          pkaFromTable(allPka.find((pk) => normText(pk.nama) === pkaNorm))
        : null) ||
      (kegPkaNorm
        ? allPejabat.find((p) => normText(p.nama) === kegPkaNorm) ||
          pkaFromTable(allPka.find((pk) => normText(pk.nama) === kegPkaNorm))
        : null) ||
      (!tx.pka_id ? allPejabat.find((p) => p.peran === 'KASI_KAUR') || null : null);

    const kepalaDesa =
      allPejabat.find((p) => sameId(p.id, tx!.kepala_desa_id)) ||
      allPejabat.find((p) => p.peran === 'KEPALA_DESA') ||
      null;
    const desa = allDesa[0] || null;

    // 5. Inisialisasi dan sinkronisasi seluruh dokumen tahapan
    const docDefs = this.getDokumenDefinisiList(tx.metode);
    const allStoredDocs = this.getLocalData<TransaksiDokumen>('TRANSAKSI_DOKUMEN');
    const currentTxDocs = allStoredDocs.filter((d) => sameId(d.transaksi_id, tx!.id));

    const klasifikasi = desa?.kode_klasifikasi || '403.401.02';
    const settings = this.getLocalData<Pengaturan>('PENGATURAN');
    const getSetting = (k: string, def: string) => {
      const s = settings.find((item) => item.kunci === k);
      return s ? s.nilai : def;
    };

    let hasNewDocsToSave = false;
    const syncedDocs: Array<
      TransaksiDokumen & {
        urutan: number;
        nama: string;
        pihak: string;
        keterangan: string;
        isPelanggaranUrutan: boolean;
        pesanPelanggaran?: string;
        isWeekend?: boolean;
        pesanWeekend?: string;
        isCriticalViolation?: boolean;
        dataObj: Record<string, any>;
      }
    > = [];

    // Hitung jadwal dokumen otomatis berdasarkan hari kerja dan jangka waktu perjanjian
    const smartJadwalPp = hitungJadwalDokumenPp(tx.tanggal_pengadaan, tx.jangka_waktu_hari || 30);

    const baseDateParts = (tx.tanggal_pengadaan || '11/03/2026').split('/');
    const baseDay = parseInt(baseDateParts[0], 10) || 11;
    const baseMonth = parseInt(baseDateParts[1], 10) || 3;
    const baseYear = parseInt(baseDateParts[2], 10) || 2026;

    let previousDate: string | null = null;

    for (let i = 0; i < docDefs.length; i++) {
      const def = docDefs[i];
      let doc = currentTxDocs.find((d) => d.jenis === def.jenis);

      const targetDateObj = new Date(baseYear, baseMonth - 1, baseDay + def.defaultHariOffset);
      const dayStr = String(targetDateObj.getDate()).padStart(2, '0');
      const monthStr = String(targetDateObj.getMonth() + 1).padStart(2, '0');
      const yearStr = String(targetDateObj.getFullYear());

      const defaultDocDate =
        tx.metode === 'PERMINTAAN_PENAWARAN' && smartJadwalPp.tahapan[def.jenis]
          ? smartJadwalPp.tahapan[def.jenis].tanggal
          : `${dayStr}/${monthStr}/${yearStr}`;

      if (!doc) {
        // Buat dokumen baru bila belum tersimpan
        let docNomor = '';
        if (def.jenis === 'SURAT_PENAWARAN_PENYEDIA') {
          docNomor = `…../…../${yearStr}`;
        } else if (def.templateKey) {
          const defaultTpl = DEFAULT_DOC_TEMPLATES[def.templateKey] || '{urut}/PP-PK/{klasifikasi}/{YYYY}';
          const tpl = getSetting(def.templateKey, defaultTpl);
          docNomor = formatNomor(tpl, tx.nomor_urut, klasifikasi, parseInt(monthStr, 10), parseInt(yearStr, 10));
        } else {
          docNomor = `${String(tx.nomor_urut).padStart(3, '0')}/PP-PK/${klasifikasi}/${yearStr}`;
        }

        const newDocRecord: TransaksiDokumen = {
          id: `${tx.id}-DOC-${def.urutan}`,
          transaksi_id: tx.id,
          jenis: def.jenis,
          nomor: docNomor,
          tanggal: defaultDocDate,
          data_tambahan: JSON.stringify({
            catatan: '',
            nomor_surat_penawaran: '',
            tempat_pertemuan: desa?.nama ? `Kantor Balai Desa ${desa.nama}` : 'Kantor Balai Desa',
            waktu_pertemuan: '09:00 WIB',
            nama_bank: 'Bank Jatim',
            nomor_rekening: '0123456789',
            atas_nama_rekening: penyedia?.perusahaan || (penyedia as any)?.nama_usaha || 'Penyedia',
          }),
          pelanggaran_urutan: false,
        };

        allStoredDocs.push(newDocRecord);
        hasNewDocsToSave = true;
        doc = newDocRecord;
      }

      // Parse data tambahan JSON
      let dataObj: Record<string, any> = {};
      try {
        if (doc.data_tambahan) {
          dataObj = JSON.parse(doc.data_tambahan);
        }
      } catch {
        dataObj = {};
      }

      // Auto-repair nomor dokumen jika masih mengandung template '/DOC/' atau 'undefined'
      if (doc.nomor && (doc.nomor.includes('/DOC/') || doc.nomor.includes('undefined'))) {
        if (def.templateKey) {
          const defaultTpl = DEFAULT_DOC_TEMPLATES[def.templateKey] || '{urut}/PP-PK/{klasifikasi}/{YYYY}';
          const tpl = getSetting(def.templateKey, defaultTpl);
          doc.nomor = formatNomor(tpl, tx.nomor_urut, klasifikasi, parseInt(monthStr, 10), parseInt(yearStr, 10));
          hasNewDocsToSave = true;
        }
      }

      // Khusus Surat Penawaran Penyedia: input manual dari data_tambahan.nomor_surat_penawaran
      if (def.jenis === 'SURAT_PENAWARAN_PENYEDIA') {
        if (dataObj.nomor_surat_penawaran && dataObj.nomor_surat_penawaran.trim()) {
          doc.nomor = dataObj.nomor_surat_penawaran.trim();
        } else if (!doc.nomor || doc.nomor.startsWith('01/') || doc.nomor.includes('PENY')) {
          doc.nomor = `…../…../${yearStr}`;
          hasNewDocsToSave = true;
        }
      }

      // Validasi urutan tanggal terhadap tahapan sebelumnya
      let isViolation = false;
      let violationMsg: string | undefined;

      if (previousDate && doc.tanggal) {
        const dCurrent = parseDateFlexible(doc.tanggal);
        const dPrev = parseDateFlexible(previousDate);
        dCurrent.setHours(0, 0, 0, 0);
        dPrev.setHours(0, 0, 0, 0);

        if (dCurrent.getTime() < dPrev.getTime()) {
          isViolation = true;
          violationMsg = `Peringatan: Tanggal ${def.nama} (${doc.tanggal}) lebih awal dari tahapan sebelumnya (${docDefs[i - 1]?.nama || 'Tahap Sebelumnya'}, ${previousDate})`;
        }
      }

      let isCriticalViolation = false;
      // Validasi kritis khusus: BAST <= BA Pembayaran (Pasal 5 ayat 2)
      if (def.jenis === 'BA_PEMBAYARAN_PKP') {
        const bastDoc = currentTxDocs.find((d) => d.jenis === 'BAST_HP') || syncedDocs.find((d) => d.jenis === 'BAST_HP');
        if (bastDoc && bastDoc.tanggal && doc.tanggal) {
          const dBast = parseDateFlexible(bastDoc.tanggal);
          const dBayar = parseDateFlexible(doc.tanggal);
          dBast.setHours(0, 0, 0, 0);
          dBayar.setHours(0, 0, 0, 0);
          if (dBayar.getTime() < dBast.getTime()) {
            isViolation = true;
            isCriticalViolation = true;
            violationMsg = `Pelanggaran Kritis: Tanggal BA Pembayaran (${doc.tanggal}) mendahului tanggal BAST (${bastDoc.tanggal})! Sesuai Surat Perjanjian Pasal 5 ayat (2), pembayaran terakhir hanya dilakukan setelah BAST ditandatangani.`;
          }
        }
      }

      if (def.jenis === 'BAST_HP') {
        const bayarDoc = currentTxDocs.find((d) => d.jenis === 'BA_PEMBAYARAN_PKP');
        if (bayarDoc && bayarDoc.tanggal && doc.tanggal) {
          const dBast = parseDateFlexible(doc.tanggal);
          const dBayar = parseDateFlexible(bayarDoc.tanggal);
          dBast.setHours(0, 0, 0, 0);
          dBayar.setHours(0, 0, 0, 0);
          if (dBayar.getTime() < dBast.getTime()) {
            isViolation = true;
            isCriticalViolation = true;
            violationMsg = `Pelanggaran Kritis: Tanggal BAST (${doc.tanggal}) lebih lambat dari tanggal BA Pembayaran (${bayarDoc.tanggal})! Sesuai Surat Perjanjian Pasal 5 ayat (2), BAST wajib ditandatangani sebelum atau bersamaan dengan pembayaran.`;
          }
        }
      }

      // Peringatan bila tanggal jatuh pada akhir pekan (Sabtu atau Minggu)
      let isWeekend = false;
      let weekendMsg: string | undefined;
      if (doc.tanggal) {
        const d = parseDateFlexible(doc.tanggal);
        const dayOfWeek = d.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          isWeekend = true;
          weekendMsg = `Tanggal tahapan ini (${doc.tanggal}) jatuh pada hari ${NAMA_HARI[dayOfWeek]} (akhir pekan).`;
        }
      }

      previousDate = doc.tanggal || previousDate;

      syncedDocs.push({
        ...doc,
        urutan: def.urutan,
        nama: def.nama,
        pihak: def.pihak,
        keterangan: def.keterangan,
        isPelanggaranUrutan: isViolation,
        pesanPelanggaran: violationMsg,
        isWeekend,
        pesanWeekend: weekendMsg,
        isCriticalViolation,
        dataObj,
      });
    }

    if (hasNewDocsToSave) {
      this.setLocalData('TRANSAKSI_DOKUMEN', allStoredDocs);
    }

    return {
      transaksi: tx,
      items,
      tpk: tpkMembers,
      dokumen: syncedDocs,
      kegiatan,
      penyedia,
      pka,
      kepalaDesa,
      desa,
      totalPenawaran,
      totalNegosiasi,
      selisihHemat,
    };
  }

  // Update Dokumen per Tahapan dan simpan ke TRANSAKSI_DOKUMEN
  public async updateTransaksiDokumen(
    transaksiId: string,
    dokumenId: string,
    updateData: {
      nomor?: string;
      tanggal?: string;
      data_tambahan?: string;
    }
  ): Promise<{ success: boolean; message: string }> {
    const allDocs = this.getLocalData<TransaksiDokumen>('TRANSAKSI_DOKUMEN');
    const docIndex = allDocs.findIndex((d) => d.id === dokumenId || (d.transaksi_id === transaksiId && d.jenis === dokumenId));

    if (docIndex === -1) {
      return { success: false, message: 'Dokumen transaksi tidak ditemukan.' };
    }

    const currentDoc = allDocs[docIndex];
    if (updateData.nomor !== undefined) currentDoc.nomor = updateData.nomor;
    if (updateData.tanggal !== undefined) currentDoc.tanggal = updateData.tanggal;
    if (updateData.data_tambahan !== undefined) currentDoc.data_tambahan = updateData.data_tambahan;

    allDocs[docIndex] = currentDoc;
    this.setLocalData('TRANSAKSI_DOKUMEN', allDocs);

    // Sync to remote Google Sheet if webhook configured
    if (this.config.webhookUrl) {
      try {
        await fetch(this.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'update',
            tab: 'TRANSAKSI_DOKUMEN',
            data: currentDoc,
          }),
        });
      } catch (err) {
        console.warn('Gagal remote updateTransaksiDokumen:', err);
      }
    }

    return { success: true, message: 'Data tahapan dokumen berhasil diperbarui.' };
  }

  // Hitung ulang seluruh 8 tanggal dokumen pengadaan secara berantai (Smart Cascade)
  public async cascadeRecalculateDokumenDates(
    transaksiId: string,
    anchorDateStr?: string,
    jangkaWaktuHari?: number
  ): Promise<{ success: boolean; message: string }> {
    const allTx = this.getLocalData<Transaksi>('TRANSAKSI');
    const tx = allTx.find((t) => t.id === transaksiId);
    if (!tx) {
      return { success: false, message: 'Transaksi tidak ditemukan.' };
    }

    const tMulai = anchorDateStr || tx.tanggal_pengadaan;
    const durasi = jangkaWaktuHari !== undefined ? jangkaWaktuHari : (tx.jangka_waktu_hari || 30);

    const smartJadwal = hitungJadwalDokumenPp(tMulai, durasi);

    const allDocs = this.getLocalData<TransaksiDokumen>('TRANSAKSI_DOKUMEN');
    for (const d of allDocs) {
      if (d.transaksi_id === transaksiId) {
        const stage = smartJadwal.tahapan[d.jenis];
        if (stage) {
          d.tanggal = stage.tanggal;
          d.pelanggaran_urutan = false;
        }
      }
    }
    this.setLocalData('TRANSAKSI_DOKUMEN', allDocs);

    return { success: true, message: 'Seluruh 8 tanggal dokumen berhasil diselaraskan otomatis secara berantai!' };
  }
}

export const spreadsheetService = new SpreadsheetService();


