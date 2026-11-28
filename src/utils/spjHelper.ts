/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Notulen,
  SpjFotoItem,
  SpjKeputusanItem,
  SpjPembahasanItem,
} from '../types/pbj';

export const MASTER_PENERIMA_UNDANGAN: string[] = [
  'Badan Permusyawaratan Desa (BPD)',
  'Perangkat Desa',
  'Lembaga Pemberdayaan Masyarakat Desa (LPMD)',
  'Tim Penggerak PKK',
  'Karang Taruna',
  'Ketua RT dan RW',
  'Tokoh Masyarakat',
  'Pelaksana Kegiatan Anggaran (PKA)',
  'Tim Pelaksana Kegiatan (TPK)',
  'Penyedia Barang/Jasa',
];

export const CONTOH_SARAN_NOTULENSI = {
  susunanAcara: [
    'Pembukaan',
    'Sambutan dan pengarahan Kepala Desa',
    'Pemaparan rencana dan pembahasan materi rapat',
    'Tanya jawab dan tanggapan peserta',
    'Perumusan keputusan, tindak lanjut, dan penutup',
  ],
  uraianPembahasan: [
    {
      butirAcara: 'Pembukaan dan pengarahan Kepala Desa',
      uraian: 'Kepala Desa menyampaikan maksud, tujuan, serta hal pokok yang menjadi agenda pembahasan kegiatan.',
    },
    {
      butirAcara: 'Pembahasan teknis bersama peserta',
      uraian: 'Peserta rapat menyampaikan masukan mengenai jadwal pelaksanaan, kebutuhan dukungan, serta pembagian tugas.',
    },
  ],
  keputusan: [
    {
      keputusan: 'Menyetujui rencana pelaksanaan kegiatan sesuai hasil musyawarah.',
      penanggungJawab: 'Pelaksana Kegiatan',
      batasWaktu: '',
    },
  ],
};

export function parseJsonField<T>(raw: any, fallback: T): T {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    if (trimmed === 'TRUE') return true as unknown as T;
    if (trimmed === 'FALSE') return false as unknown as T;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

export interface NormalizedSpjData {
  id: string;
  jenis_kegiatan: 'Rapat' | 'Musyawarah';
  nomor_undangan: string;
  nomor_urut_surat_keluar: number;
  kegiatan: string;
  acara: string;
  tgl_undangan: string;
  tgl_kegiatan: string;
  waktu_mulai: string;
  waktu_selesai: string;
  tempat: string;
  penerima_undangan: string[];
  pimpinan_id: string;
  pimpinan_nama: string;
  pimpinan_jabatan: string;
  notulis_id: string;
  notulis_nama: string;
  notulis_jabatan: string;
  jumlah_hadir?: number;
  jumlah_baris_hadir: number;
  tampilkan_lp: boolean;
  susunan_acara_items: string[];
  uraian_pembahasan_items: SpjPembahasanItem[];
  keputusan_items: SpjKeputusanItem[];
  foto_jumlah_slot: number;
  fotos: SpjFotoItem[];
  alasan_override_tanggal: string;
}

const sanitizePhotoUrl = (url?: string): string => {
  const s = String(url || '').trim();
  if (!s || s === 'EMBEDDED' || s.includes('images.unsplash.com')) return '';
  return s;
};

export function normalizeSpjRecord(n: Notulen): NormalizedSpjData {
  const jenis_kegiatan: 'Rapat' | 'Musyawarah' =
    n.jenis_kegiatan === 'Musyawarah' ? 'Musyawarah' : 'Rapat';

  // Nomor undangan: hindari format /Note/
  let nomorUndangan = String(n.nomor_undangan || '').trim();
  if (!nomorUndangan || /\/Note\//i.test(nomorUndangan)) {
    const fallbackNum = String(n.nomor || '').replace(/\/Note\//gi, '/Udg/');
    nomorUndangan = fallbackNum && !/\/Note\//i.test(fallbackNum) ? fallbackNum : '';
  }

  // Penerima undangan
  const parsedPenerima = parseJsonField<string[]>(n.penerima_undangan, []);
  let penerimaList = Array.isArray(parsedPenerima) ? parsedPenerima.filter(Boolean) : [];
  if (penerimaList.length === 0 && n.tujuan_undangan) {
    penerimaList = n.tujuan_undangan
      .split('\n')
      .map((l) => l.replace(/^\d+[.)]\s*/, '').trim())
      .filter(Boolean);
  }

  // Waktu mulai & selesai
  let waktuMulai = String(n.waktu_mulai || '').trim();
  let waktuSelesai = String(n.waktu_selesai || '').trim();
  if (!waktuMulai && n.waktu) {
    const m = String(n.waktu).match(/(\d{1,2})[:.](\d{2})/);
    if (m) {
      waktuMulai = `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}`;
    }
    const matches = String(n.waktu).match(/(\d{1,2})[:.](\d{2})/g);
    if (matches && matches.length >= 2 && !/selesai/i.test(n.waktu)) {
      const m2 = matches[1].match(/(\d{1,2})[:.](\d{2})/);
      if (m2) waktuSelesai = `${m2[1].padStart(2, '0')}:${m2[2].padStart(2, '0')}`;
    }
  }

  // Susunan acara
  const parsedSusunan = parseJsonField<string[]>(n.susunan_acara_items, []);
  let susunanItems = Array.isArray(parsedSusunan) ? parsedSusunan.map((s) => String(s).trim()).filter(Boolean) : [];
  if (susunanItems.length === 0 && n.susunan_acara) {
    susunanItems = n.susunan_acara
      .split('\n')
      .map((l) => l.replace(/^\d+[.)]\s*/, '').trim())
      .filter(Boolean);
  }

  // Uraian pembahasan (tanpa teks contoh otomatis)
  const parsedPembahasan = parseJsonField<SpjPembahasanItem[]>(n.uraian_pembahasan_items, []);
  let pembahasanItems: SpjPembahasanItem[] = Array.isArray(parsedPembahasan)
    ? parsedPembahasan
        .map((p) => ({
          butirAcara: String(p?.butirAcara || '').trim(),
          uraian: String(p?.uraian || '').trim(),
        }))
        .filter((p) => p.butirAcara || p.uraian)
    : [];
  if (pembahasanItems.length === 0 && n.pembahasan && n.pembahasan.trim()) {
    pembahasanItems = [{ butirAcara: 'Pembahasan Kegiatan', uraian: n.pembahasan.trim() }];
  }

  // Keputusan & tindak lanjut (tanpa teks contoh otomatis)
  const parsedKeputusan = parseJsonField<SpjKeputusanItem[]>(n.keputusan_items, []);
  let keputusanItems: SpjKeputusanItem[] = Array.isArray(parsedKeputusan)
    ? parsedKeputusan
        .map((k) => ({
          keputusan: String(k?.keputusan || '').trim(),
          penanggungJawab: String(k?.penanggungJawab || '').trim(),
          batasWaktu: String(k?.batasWaktu || '').trim(),
        }))
        .filter((k) => k.keputusan)
    : [];
  if (keputusanItems.length === 0) {
    const legacyRings = [n.ringkasan_1, n.ringkasan_2, n.ringkasan_3]
      .map((r) => String(r || '').trim())
      .filter(Boolean);
    keputusanItems = legacyRings.map((k) => ({ keputusan: k, penanggungJawab: '', batasWaktu: '' }));
  }

  // Foto dokumentasi (hapus semua URL stok & penanda placeholder)
  const slotCount = Math.max(1, Math.min(6, Number(n.foto_jumlah_slot) || 3));
  const parsedFotos = parseJsonField<SpjFotoItem[]>(n.fotos, []);
  let fotos: SpjFotoItem[] = [];
  if (Array.isArray(parsedFotos) && parsedFotos.length > 0) {
    fotos = parsedFotos.slice(0, 6).map((f, idx) => ({
      slot: f.slot || idx + 1,
      url: sanitizePhotoUrl(f.url),
      fileId: f.fileId || '',
      fileName: f.fileName || '',
      caption: String(f.caption || ''),
    }));
  } else {
    const legacyUrls = [n.foto_1_url, n.foto_2_url, n.foto_3_url];
    const legacyCaptions = [n.foto_1_caption, n.foto_2_caption, n.foto_3_caption];
    for (let i = 0; i < slotCount; i++) {
      const cleanUrl = sanitizePhotoUrl(legacyUrls[i]);
      fotos.push({
        slot: i + 1,
        url: cleanUrl,
        fileId: '',
        fileName: '',
        caption: cleanUrl ? String(legacyCaptions[i] || '') : '',
      });
    }
  }
  while (fotos.length < slotCount) {
    fotos.push({ slot: fotos.length + 1, url: '', fileId: '', fileName: '', caption: '' });
  }

  const kegiatanClean = String(n.kegiatan || '').trim();
  const acaraClean =
    n.acara && n.acara.trim().toLowerCase() !== 'undangan'
      ? n.acara.trim()
      : kegiatanClean;

  return {
    id: n.id,
    jenis_kegiatan,
    nomor_undangan: nomorUndangan,
    nomor_urut_surat_keluar: Number(n.nomor_urut_surat_keluar) || 0,
    kegiatan: String(n.kegiatan || '').trim(),
    acara: acaraClean,
    tgl_undangan: String(n.tgl_undangan || '').trim(),
    tgl_kegiatan: String(n.tgl_kegiatan || '').trim(),
    waktu_mulai: waktuMulai || '09:00',
    waktu_selesai: waktuSelesai,
    tempat: String(n.tempat || '').trim(),
    penerima_undangan: penerimaList,
    pimpinan_id: String(n.pimpinan_id || '').trim(),
    pimpinan_nama: String(n.pimpinan || '').trim(),
    pimpinan_jabatan: String(n.pimpinan_jabatan || '').trim(),
    notulis_id: String(n.notulis_id || '').trim(),
    notulis_nama: String(n.notulis || '').trim(),
    notulis_jabatan: String(n.notulis_jabatan || '').trim(),
    jumlah_hadir:
      n.jumlah_hadir !== undefined && n.jumlah_hadir !== null && String(n.jumlah_hadir) !== ''
        ? Number(n.jumlah_hadir)
        : undefined,
    jumlah_baris_hadir: Math.max(1, Math.min(200, Number(n.jumlah_baris_hadir ?? n.jumlah_peserta ?? 15) || 15)),
    tampilkan_lp: n.tampilkan_lp === true || String(n.tampilkan_lp).toUpperCase() === 'TRUE',
    susunan_acara_items: susunanItems,
    uraian_pembahasan_items: pembahasanItems,
    keputusan_items: keputusanItems,
    foto_jumlah_slot: slotCount,
    fotos: fotos.slice(0, slotCount),
    alasan_override_tanggal: String(n.alasan_override_tanggal || '').trim(),
  };
}

export function validateSpjForFinalPrint(
  data: NormalizedSpjData,
  docType: 'SEMUA' | 'UNDANGAN' | 'DAFTAR_HADIR' | 'NOTULENSI' | 'DOKUMENTASI'
): { valid: boolean; hardBlocks: string[] } {
  const hardBlocks: string[] = [];

  if (docType === 'SEMUA' || docType === 'UNDANGAN') {
    const namaAcara = (data.acara || data.kegiatan || '').trim();
    if (!namaAcara || namaAcara.toLowerCase() === 'undangan') {
      hardBlocks.push('Nama Kegiatan wajib diisi (tidak boleh kosong atau bertuliskan "Undangan").');
    }
    if (data.penerima_undangan.length === 0) {
      hardBlocks.push('Pilih minimal 1 penerima undangan pada formulir.');
    }
  }

  if (docType === 'SEMUA' || docType === 'NOTULENSI') {
    if (!data.waktu_selesai.trim()) {
      hardBlocks.push('Waktu selesai rapat wajib diisi sebelum mencetak final Notulensi.');
    }
    if (!data.pimpinan_nama.trim() || ['kepala desa', 'sekretaris desa', 'kasi/kaur'].includes(data.pimpinan_nama.trim().toLowerCase())) {
      hardBlocks.push('Pimpinan rapat wajib dipilih dari master Pejabat (harus nama orang, bukan jabatan).');
    }
    if (!data.notulis_nama.trim() || ['kepala desa', 'sekretaris desa', 'kasi/kaur'].includes(data.notulis_nama.trim().toLowerCase())) {
      hardBlocks.push('Notulis wajib dipilih dari master Pejabat (harus nama orang, bukan jabatan).');
    }
    const validPembahasan = data.uraian_pembahasan_items.filter((p) => p.butirAcara.trim() && p.uraian.trim());
    if (validPembahasan.length === 0) {
      hardBlocks.push('Uraian pembahasan rapat wajib diisi minimal 1 butir sebelum mencetak final Notulensi.');
    }
    const validKeputusan = data.keputusan_items.filter((k) => k.keputusan.trim());
    if (validKeputusan.length === 0) {
      hardBlocks.push('Keputusan dan tindak lanjut wajib diisi minimal 1 butir sebelum mencetak final Notulensi.');
    }
  }

  if (docType === 'SEMUA' || docType === 'DOKUMENTASI') {
    const uploadedPhotos = data.fotos.filter((f) => Boolean(f.url && f.url.trim()));
    if (uploadedPhotos.length === 0) {
      hardBlocks.push('Unggah minimal 1 foto kegiatan.');
    } else {
      const invalidCaptions = uploadedPhotos.filter((f) => f.caption.trim().length < 10);
      if (invalidCaptions.length > 0) {
        hardBlocks.push('Setiap foto yang diunggah wajib memiliki keterangan dari operator minimal 10 karakter.');
      }
    }
  }

  return {
    valid: hardBlocks.length === 0,
    hardBlocks,
  };
}
