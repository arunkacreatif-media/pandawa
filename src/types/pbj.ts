/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ProfilDesa {
  id?: string;
  nama_desa: string;
  kecamatan: string;
  kabupaten: string;
  kepala_desa: string;
  alamat: string;
  email: string;
  website: string;
  tahun: string;
  logo_url: string;
  kode_desa: string;
  kode_klasifikasi?: string;
  tempat_surat?: string;
}

// DESA tab schema
export interface Desa {
  id: string;
  nama: string;
  kecamatan: string;
  kabupaten: string;
  alamat_kop: string;
  alamat_lengkap: string;
  kode_pos: string;
  email: string;
  website: string;
  logo_url: string;
  kode_klasifikasi: string; // contoh: 403.401.02
  tempat_surat?: string;
}

// PEJABAT tab schema
export type PeranPejabat = 'KEPALA_DESA' | 'KASI_KAUR' | 'TPK';

export interface Pejabat {
  id: string;
  nama: string;
  jabatan: string;
  peran: PeranPejabat;
  aktif: boolean | string; // 'TRUE' | 'FALSE' | boolean
}

// COUNTER_NOMOR tab schema
export type CounterJenis = 'PBJ' | 'SURAT_KELUAR';

export interface CounterNomor {
  tahun: number;
  nilai_terakhir: number;
  jenis?: CounterJenis;
}

// LIBUR tab schema (Hari Libur Nasional / Cuti Bersama)
export interface Libur {
  id?: string;
  tanggal: string; // yyyy-mm-dd atau dd/mm/yyyy
  keterangan: string;
}

// KEGIATAN_APBDES & REKENING_BELANJA
export interface KegiatanApbdes {
  id: string;
  tahun: number | string;
  kode: string;
  nama: string;
  pagu: number;
}

export interface RekeningBelanja {
  id: string;
  kegiatan_id: string;
  kode: string;
  nama: string;
}

// TRANSAKSI
export type MetodePengadaan = 'PERMINTAAN_PENAWARAN' | 'PEMBELIAN_LANGSUNG';
export type StatusTransaksi = 'AKTIF' | 'BATAL';

export interface Transaksi {
  id: string;
  nomor_urut: number;
  tahun: number;
  metode: MetodePengadaan;
  status: StatusTransaksi;
  tanggal_pengadaan: string; // dd/mm/yyyy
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
  denda_persen: number; // default 0.1% = 1 permil
  denda_mode?: 'PERMIL' | 'PERSEN';
  denda_nilai?: number;
  nomor_sk_tpk: string;
  tanggal_sk_tpk: string;
  dibuat_oleh: string;
  dibuat_pada: string;
}

// PENGADAAN_ITEM
export interface TransaksiItem {
  id: string;
  transaksi_id: string;
  urutan: number;
  uraian: string;
  volume: number;
  satuan: string;
  spesifikasi: string;
  harga_satuan: number;
  harga_negosiasi: number;
  minggu_kirim: string; // contoh: '1,2' atau '1'
}

// TRANSAKSI_TPK
export type PeranTpk = 'KETUA' | 'SEKRETARIS' | 'ANGGOTA';

export interface TransaksiTpk {
  transaksi_id: string;
  pejabat_id: string;
  peran_tpk: PeranTpk;
}

// TRANSAKSI_DOKUMEN
export interface TransaksiDokumen {
  id: string;
  transaksi_id: string;
  jenis: string;
  nomor: string;
  tanggal: string; // dd/mm/yyyy
  data_tambahan?: string; // JSON string
  pelanggaran_urutan?: boolean | string;
}

export interface Bidang {
  id?: string;
  kode: string;
  bidang: string;
  sub_bidang: string;
  kegiatan: string;
}

export interface KodeBelanja {
  id?: string;
  kode: string;
  jenis_belanja: string;
  uraian_belanja: string;
}

export interface Penyedia {
  id: string;
  nama: string;
  jabatan: string;
  perusahaan: string;
  alamat_perusahaan: string;
  siup: string;
  npwp: string;
  no_telepon: string;
  // schema baru penamaan:
  nama_usaha?: string;
  nama_pimpinan?: string;
  jabatan_pimpinan?: string;
  alamat?: string;
  telepon?: string;
  no_izin_usaha?: string;
  kota_penyedia?: string;
}

export interface Satuan {
  id: string;
  nama: string;
  deskripsi: string;
}

export interface Pka {
  id: string;
  nama: string;
  jabatan: string;
}

export interface Kegiatan {
  id: string;
  kode_kegiatan: string;
  nama_kegiatan: string;
  pagu: number;
  pka: string;
  ketua_tpk: string;
  anggota_tpk_1: string;
  anggota_tpk_2: string;
  dibuat_oleh: string;
  dibuat_pada: string;
  tahun?: string;
}

export interface KegiatanBelanja {
  id: string;
  kegiatan_id: string;
  kode_belanja: string;
  jenis_belanja: string;
  uraian_belanja: string;
  nilai: number;
}

export interface Pengadaan {
  id: string;
  kegiatan_id: string;
  tanggal: string; // dd/mm/yyyy
  penyedia_id: string;
  kode_belanja: string;
  jenis: 'langsung' | 'penawaran';
  nomor_surat: string;
  nomor_perbandingan: string;
  total: number;
  dibuat_oleh?: string;
  // Extended fields for Transaksi compatibility
  nomor_urut?: number;
  metode?: MetodePengadaan;
  status?: StatusTransaksi;
  rekening_id?: string;
  nama_pekerjaan?: string;
  uraian_jenis_belanja?: string;
  jenis_belanja?: string;
  uraian_belanja?: string;
  batas_putus_hari?: number;
  pka_id?: string;
  kepala_desa_id?: string;
  jangka_waktu_hari?: number;
  denda_persen?: number;
  nomor_sk_tpk?: string;
  tanggal_sk_tpk?: string;
}

export interface PengadaanItem {
  id: string;
  pengadaan_id: string;
  uraian_barang: string;
  volume: number;
  satuan: string;
  harga: number;
  harga_negosiasi: number;
  spesifikasi: string;
  jumlah_harga?: number;
  urutan?: number;
  minggu_kirim?: string;
}

export interface SpjPembahasanItem {
  butirAcara: string;
  uraian: string;
}

export interface SpjKeputusanItem {
  keputusan: string;
  penanggungJawab?: string;
  batasWaktu?: string;
}

export interface SpjFotoItem {
  slot: number;
  url: string;
  fileId?: string;
  fileName?: string;
  caption: string;
}

export interface Notulen {
  id: string;
  nomor: string;
  kegiatan: string;
  tgl_undangan: string;
  tgl_kegiatan: string;
  tempat: string;
  catatan: string;
  waktu: string;
  pimpinan: string;
  notulis: string;
  jumlah_peserta: number;
  ringkasan_1: string;
  ringkasan_2: string;
  ringkasan_3: string;
  // Pelengkap 4 Dokumen Pertanggungjawaban (Terstruktur & Tanpa Teks Bawaan)
  jenis_kegiatan?: 'Rapat' | 'Musyawarah';
  nomor_undangan?: string;
  nomor_urut_surat_keluar?: number;
  perihal_undangan?: string;
  tujuan_undangan?: string;
  penerima_undangan?: string[];
  acara?: string;
  waktu_mulai?: string; // HH:mm atau HH.mm
  waktu_selesai?: string; // HH:mm atau HH.mm
  pimpinan_id?: string;
  pimpinan_jabatan?: string;
  notulis_id?: string;
  notulis_jabatan?: string;
  jumlah_hadir?: number;
  susunan_acara?: string;
  susunan_acara_items?: string[];
  pembahasan?: string;
  uraian_pembahasan_items?: SpjPembahasanItem[];
  keputusan_items?: SpjKeputusanItem[];
  jumlah_baris_hadir?: number;
  tampilkan_lp?: boolean;
  foto_jumlah_slot?: number;
  fotos?: SpjFotoItem[];
  foto_1_url?: string;
  foto_1_caption?: string;
  foto_2_url?: string;
  foto_2_caption?: string;
  foto_3_url?: string;
  foto_3_caption?: string;
  alasan_override_tanggal?: string;
  peserta_list?: Array<{ id?: string; nama: string; unsur: string; alamat: string }>;
}

export interface DaftarHadir {
  id: string;
  kegiatan: string;
  tanggal: string;
  nama: string;
  unsur: string;
  alamat: string;
}

export type JenisPenerimaanKategori =
  | 'TRANSPORT'
  | 'HONORARIUM'
  | 'INSENTIF'
  | 'BARANG'
  | 'DAFTAR_HADIR';

export interface Penerimaan {
  id: string;
  kegiatan: string;
  jenis: string;
  kategori?: JenisPenerimaanKategori;
  sub_judul?: string;
  tahun?: string;
  tanggal: string;
  tanggal_bayar?: string;
  tarif_pph21: number;
  kepala_desa?: string;
  sekretaris_desa?: string;
  bendahara_desa?: string;
}

export interface PenerimaanPeserta {
  id: string;
  penerimaan_id: string;
  nama: string;
  kedudukan: string;
  nominal: number;
  urutan?: number;
}

export interface Pengaturan {
  kunci: string;
  nilai: string;
}

export interface User {
  id?: string;
  email: string;
  nama: string;
  peran: 'admin' | 'operator';
  isSuperAdmin?: boolean;
  tenantId?: string;
}

export interface TenantPublicInfo {
  id: string;
  kodeDesa: string;
  namaDesa: string;
  kecamatan: string;
  kabupaten: string;
  logoUrl?: string;
  aktif: boolean;
  licenseExpiresAt?: string;
}

export interface ActivatedVillageInfo extends TenantPublicInfo {
  grant: string;
}

export interface ActiveTenantInfo extends TenantPublicInfo {
  spreadsheetId: string;
  webhookUrl: string;
}

export interface TenantManageRecord extends ActiveTenantInfo {
  adminEmail?: string;
  licenseKey: string;
  hasCustomAdminPasscode: boolean;
  hasCustomOperatorPasscode: boolean;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TabName =
  | 'DESA'
  | 'PEJABAT'
  | 'COUNTER_NOMOR'
  | 'LIBUR'
  | 'KEGIATAN_APBDES'
  | 'REKENING_BELANJA'
  | 'TRANSAKSI'
  | 'TRANSAKSI_TPK'
  | 'TRANSAKSI_DOKUMEN'
  | 'PROFIL_DESA'
  | 'BIDANG'
  | 'KODE_BELANJA'
  | 'PENYEDIA'
  | 'SATUAN'
  | 'PKA'
  | 'KEGIATAN'
  | 'KEGIATAN_BELANJA'
  | 'PENGADAAN'
  | 'PENGADAAN_ITEM'
  | 'NOTULEN'
  | 'DAFTAR_HADIR'
  | 'PENERIMAAN'
  | 'PENERIMAAN_PESERTA'
  | 'PENGATURAN'
  | 'USERS';

