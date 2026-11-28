/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Bidang, Kegiatan, KegiatanBelanja, KodeBelanja, Pka } from '../types/pbj';
import { formatKodeIfDate } from '../services/spreadsheet';
import { toDdMmYyyy } from './formatters';

const loadXlsx = () => import('xlsx');

export interface ParsedKegiatanImportItem {
  tempKey: string;
  kode_kegiatan: string;
  nama_kegiatan: string;
  pagu: number;
  pka: string;
  ketua_tpk: string;
  anggota_tpk_1: string;
  anggota_tpk_2: string;
  rincian: Array<{
    kode_belanja: string;
    jenis_belanja: string;
    uraian_belanja: string;
    nilai: number;
  }>;
  totalBelanja: number;
  isDuplicate: boolean;
  isOverPagu: boolean;
  warnings: string[];
}

export interface KegiatanExcelParseResult {
  items: ParsedKegiatanImportItem[];
  skippedRows: number;
  formatDetected: 'single_sheet' | 'dual_sheet';
}

const cleanKey = (k: string): string =>
  String(k || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const getColValue = (rowObj: Record<string, any>, aliases: string[]): string => {
  if (!rowObj || typeof rowObj !== 'object') return '';

  for (const alias of aliases) {
    if (rowObj[alias] !== undefined && rowObj[alias] !== null && String(rowObj[alias]).trim() !== '') {
      return String(rowObj[alias]).trim();
    }
  }

  const normAliases = aliases.map(cleanKey);
  for (const [key, val] of Object.entries(rowObj)) {
    if (val === undefined || val === null || String(val).trim() === '') continue;
    const cleaned = cleanKey(key);
    if (normAliases.includes(cleaned)) {
      return String(val).trim();
    }
  }

  for (const [key, val] of Object.entries(rowObj)) {
    if (val === undefined || val === null || String(val).trim() === '') continue;
    const cleaned = cleanKey(key);
    for (const norm of normAliases) {
      if (norm.length >= 5 && (cleaned === norm || cleaned.startsWith(norm) || cleaned.endsWith(norm))) {
        return String(val).trim();
      }
    }
  }

  return '';
};

/**
 * Mengubah nilai angka dari Excel (mis. "Rp 30.000.000", "30,000,000", "30.000.000,00", 30000000) menjadi number valid.
 */
export function parseExcelNumber(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;

  // Hilangkan simbol mata uang & spasi
  let cleaned = str.replace(/rp\.?/gi, '').replace(/\s+/g, '');

  // Kasus format Indonesia: "30.000.000,00" atau "30.000.000"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  }
  // Kasus format Inggris: "30,000,000.00" atau "30,000,000"
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  }
  // Kasus desimal koma tunggal: "1500000,50"
  else if (/^\d+,\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/[^0-9.-]/g, '');
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

/**
 * Unduh file template Excel (.xlsx) resmi untuk impor Kegiatan & Rincian Belanja APBDes.
 */
export async function downloadKegiatanExcelTemplate(options?: {
  bidangList?: Bidang[];
  pkaList?: Pka[];
  kodeBelanjaList?: KodeBelanja[];
}): Promise<void> {
  const XLSX = await loadXlsx();

  const sampleBidang1 = options?.bidangList?.[0];
  const sampleBidang2 = options?.bidangList?.[1];
  const samplePka = options?.pkaList?.[0]?.nama || 'Bambang Kusuma, S.T.';
  const sampleBel1 = options?.kodeBelanjaList?.[0];
  const sampleBel2 = options?.kodeBelanjaList?.[1];
  const sampleBel3 = options?.kodeBelanjaList?.[2];

  const kodeKeg1 = sampleBidang1 ? formatKodeIfDate(sampleBidang1.kode) : '02.03.11';
  const namaKeg1 =
    sampleBidang1?.kegiatan || 'Pembangunan/Rehabilitasi/Peningkatan/Pengerasan Jalan Lingkungan Permukiman';
  const kodeKeg2 = sampleBidang2 ? formatKodeIfDate(sampleBidang2.kode) : '01.01.01';
  const namaKeg2 = sampleBidang2?.kegiatan || 'Penyediaan Operasional Pemerintah Desa';

  const sampleRows = [
    {
      kode_kegiatan: kodeKeg1,
      nama_kegiatan: namaKeg1,
      pagu: 30000000,
      pka: samplePka,
      ketua_tpk: 'Joko Susanto',
      anggota_tpk_1: 'Ahmad Ridwan',
      anggota_tpk_2: 'Tri Haryono',
      kode_belanja: sampleBel3 ? formatKodeIfDate(sampleBel3.kode) : '5.3.5.03',
      jenis_belanja: sampleBel3?.jenis_belanja || 'Belanja Modal',
      uraian_belanja: sampleBel3?.uraian_belanja || 'Belanja Modal Jalan/Prasarana Jalan - Bahan Baku/Material',
      nilai: 22000000,
    },
    {
      kode_kegiatan: kodeKeg1,
      nama_kegiatan: namaKeg1,
      pagu: 30000000,
      pka: samplePka,
      ketua_tpk: 'Joko Susanto',
      anggota_tpk_1: 'Ahmad Ridwan',
      anggota_tpk_2: 'Tri Haryono',
      kode_belanja: sampleBel1 ? formatKodeIfDate(sampleBel1.kode) : '5.2.1.01',
      jenis_belanja: sampleBel1?.jenis_belanja || 'Belanja Barang dan Jasa',
      uraian_belanja: sampleBel1?.uraian_belanja || 'Belanja Perlengkapan Alat Tulis Kantor dan Benda Pos',
      nilai: 8000000,
    },
    {
      kode_kegiatan: kodeKeg2,
      nama_kegiatan: namaKeg2,
      pagu: 12500000,
      pka: samplePka,
      ketua_tpk: 'Budi Santoso',
      anggota_tpk_1: 'Supriyadi',
      anggota_tpk_2: '',
      kode_belanja: sampleBel2 ? formatKodeIfDate(sampleBel2.kode) : '5.2.1.05',
      jenis_belanja: sampleBel2?.jenis_belanja || 'Belanja Barang dan Jasa',
      uraian_belanja: sampleBel2?.uraian_belanja || 'Belanja Barang Konsumsi (Makan/Minum)',
      nilai: 12500000,
    },
  ];

  const guideRows = [
    {
      Kolom: 'kode_kegiatan',
      Wajib: 'Ya',
      Keterangan: 'Kode bidang/kegiatan APBDes (contoh: 02.03.11). Baris dengan kode yang sama otomatis digabung menjadi 1 kegiatan.',
    },
    {
      Kolom: 'nama_kegiatan',
      Wajib: 'Ya',
      Keterangan: 'Nama kegiatan APBDes. Jika dikosongkan, sistem mencoba mengisi otomatis dari Master Bidang.',
    },
    {
      Kolom: 'pagu',
      Wajib: 'Opsional',
      Keterangan: 'Total pagu anggaran kegiatan (angka tanpa Rp). Jika dikosongkan/0, otomatis dihitung dari jumlah kolom nilai rincian belanja.',
    },
    {
      Kolom: 'pka',
      Wajib: 'Opsional',
      Keterangan: 'Nama Pelaksana Kegiatan Anggaran (PKA).',
    },
    {
      Kolom: 'ketua_tpk / anggota_tpk_1 / anggota_tpk_2',
      Wajib: 'Opsional',
      Keterangan: 'Susunan Tim Pelaksana Kegiatan (TPK).',
    },
    {
      Kolom: 'kode_belanja',
      Wajib: 'Opsional',
      Keterangan: 'Kode rekening belanja (contoh: 5.2.1.01).',
    },
    {
      Kolom: 'jenis_belanja & uraian_belanja',
      Wajib: 'Opsional',
      Keterangan: 'Jenis dan uraian rekening belanja. Jika kosong, sistem melengkapi dari Master Kode Belanja bila kodenya cocok.',
    },
    {
      Kolom: 'nilai',
      Wajib: 'Disarankan',
      Keterangan: 'Nilai anggaran untuk masing-masing rekening belanja (angka penuh tanpa titik/Rp, atau format angka Excel).',
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(sampleRows);
  wsData['!cols'] = [
    { wch: 15 },
    { wch: 48 },
    { wch: 16 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 15 },
    { wch: 24 },
    { wch: 44 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, 'KEGIATAN_PAGU');

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 36 }, { wch: 12 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'PETUNJUK');

  XLSX.writeFile(wb, 'Format_Import_KEGIATAN_PBJ_Desa.xlsx');
}

/**
 * Parse berkas Excel (.xlsx / .xls) menjadi daftar Kegiatan beserta rincian belanja siap impor.
 * Mendukung format 1 sheet gabungan maupun 2 sheet terpisah (KEGIATAN & KEGIATAN_BELANJA).
 */
export async function parseKegiatanExcelFile(
  buffer: ArrayBuffer,
  context: {
    existingKegiatan: Kegiatan[];
    bidangList: Bidang[];
    kodeBelanjaList: KodeBelanja[];
    defaultPka?: string;
  }
): Promise<KegiatanExcelParseResult> {
  const XLSX = await loadXlsx();
  const workbook = XLSX.read(buffer, { type: 'array' });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Berkas Excel tidak memiliki lembar kerja (sheet).');
  }

  const bidangByKode = new Map<string, Bidang>();
  context.bidangList.forEach((b) => {
    const k = formatKodeIfDate(b.kode).trim().toLowerCase();
    if (k) bidangByKode.set(k, b);
  });

  const kodeBelanjaByKode = new Map<string, KodeBelanja>();
  context.kodeBelanjaList.forEach((kb) => {
    const k = formatKodeIfDate(kb.kode).trim().toLowerCase();
    if (k) kodeBelanjaByKode.set(k, kb);
  });

  const existingCodeSet = new Set(
    context.existingKegiatan
      .map((k) => formatKodeIfDate(k.kode_kegiatan).trim().toLowerCase())
      .filter(Boolean)
  );
  const existingNameSet = new Set(
    context.existingKegiatan
      .map((k) => String(k.nama_kegiatan || '').trim().toLowerCase())
      .filter(Boolean)
  );

  // Deteksi apakah berkas memakai format 2 sheet (KEGIATAN + KEGIATAN_BELANJA)
  const kegiatanSheetName = workbook.SheetNames.find(
    (name) => cleanKey(name) === 'kegiatan'
  );
  const belanjaSheetName = workbook.SheetNames.find(
    (name) => cleanKey(name) === 'kegiatanbelanja' || cleanKey(name) === 'rincianbelanja' || cleanKey(name) === 'belanja'
  );

  const grouped = new Map<string, ParsedKegiatanImportItem>();
  let skippedRows = 0;

  const ensureGroup = (
    groupKey: string,
    seed: {
      kode_kegiatan: string;
      nama_kegiatan: string;
      pagu: number;
      pka: string;
      ketua_tpk: string;
      anggota_tpk_1: string;
      anggota_tpk_2: string;
    }
  ): ParsedKegiatanImportItem => {
    const existing = grouped.get(groupKey);
    if (existing) {
      if (!existing.nama_kegiatan && seed.nama_kegiatan) existing.nama_kegiatan = seed.nama_kegiatan;
      if (existing.pagu <= 0 && seed.pagu > 0) existing.pagu = seed.pagu;
      if (!existing.pka && seed.pka) existing.pka = seed.pka;
      if (!existing.ketua_tpk && seed.ketua_tpk) existing.ketua_tpk = seed.ketua_tpk;
      if (!existing.anggota_tpk_1 && seed.anggota_tpk_1) existing.anggota_tpk_1 = seed.anggota_tpk_1;
      if (!existing.anggota_tpk_2 && seed.anggota_tpk_2) existing.anggota_tpk_2 = seed.anggota_tpk_2;
      return existing;
    }

    const masterBidang = seed.kode_kegiatan
      ? bidangByKode.get(seed.kode_kegiatan.toLowerCase())
      : undefined;

    const item: ParsedKegiatanImportItem = {
      tempKey: groupKey,
      kode_kegiatan: seed.kode_kegiatan,
      nama_kegiatan: seed.nama_kegiatan || masterBidang?.kegiatan || '',
      pagu: seed.pagu,
      pka: seed.pka || context.defaultPka || '',
      ketua_tpk: seed.ketua_tpk,
      anggota_tpk_1: seed.anggota_tpk_1,
      anggota_tpk_2: seed.anggota_tpk_2,
      rincian: [],
      totalBelanja: 0,
      isDuplicate: false,
      isOverPagu: false,
      warnings: [],
    };
    grouped.set(groupKey, item);
    return item;
  };

  const pushBelanjaToGroup = (
    group: ParsedKegiatanImportItem,
    rawBelanja: {
      kode_belanja: string;
      jenis_belanja: string;
      uraian_belanja: string;
      nilai: number;
    }
  ) => {
    const kodeClean = formatKodeIfDate(rawBelanja.kode_belanja).trim();
    const masterKb = kodeClean ? kodeBelanjaByKode.get(kodeClean.toLowerCase()) : undefined;
    const jenis = rawBelanja.jenis_belanja || masterKb?.jenis_belanja || 'Belanja Barang dan Jasa';
    const uraian = rawBelanja.uraian_belanja || masterKb?.uraian_belanja || '';
    const nilai = rawBelanja.nilai;

    if (!kodeClean && !uraian && nilai <= 0) return;

    group.rincian.push({
      kode_belanja: kodeClean,
      jenis_belanja: jenis,
      uraian_belanja: uraian || (kodeClean ? `Belanja Rekening ${kodeClean}` : 'Rincian Belanja'),
      nilai,
    });
  };

  let formatDetected: 'single_sheet' | 'dual_sheet' = 'single_sheet';

  if (kegiatanSheetName && belanjaSheetName) {
    formatDetected = 'dual_sheet';
    const kegRows: Record<string, any>[] = XLSX.utils.sheet_to_json(workbook.Sheets[kegiatanSheetName], {
      defval: '',
      raw: false,
    });
    const belRows: Record<string, any>[] = XLSX.utils.sheet_to_json(workbook.Sheets[belanjaSheetName], {
      defval: '',
      raw: false,
    });

    const idToGroupKey = new Map<string, string>();

    kegRows.forEach((row, idx) => {
      const rawId = getColValue(row, ['id', 'kegiatan_id', 'id_kegiatan']);
      const kode = formatKodeIfDate(
        getColValue(row, ['kode_kegiatan', 'kode kegiatan', 'kode_bidang', 'kode bidang', 'kd_kegiatan', 'kode'])
      ).trim();
      const nama = getColValue(row, ['nama_kegiatan', 'nama kegiatan', 'kegiatan', 'uraian_kegiatan', 'uraian']);
      const pagu = parseExcelNumber(
        getColValue(row, ['pagu', 'pagu_anggaran', 'pagu anggaran', 'anggaran', 'total_pagu'])
      );
      const pka = getColValue(row, ['pka', 'nama_pka', 'pejabat_pka', 'pelaksana']);
      const ketua_tpk = getColValue(row, ['ketua_tpk', 'ketua tpk', 'tpk', 'nama_tpk']);
      const anggota_tpk_1 = getColValue(row, ['anggota_tpk_1', 'anggota tpk 1', 'anggota_1', 'sekretaris_tpk']);
      const anggota_tpk_2 = getColValue(row, ['anggota_tpk_2', 'anggota tpk 2', 'anggota_2']);

      if (!kode && !nama) {
        skippedRows++;
        return;
      }

      const groupKey = (kode || nama || `row-${idx}`).toLowerCase();
      ensureGroup(groupKey, {
        kode_kegiatan: kode,
        nama_kegiatan: nama,
        pagu,
        pka,
        ketua_tpk,
        anggota_tpk_1,
        anggota_tpk_2,
      });

      if (rawId) idToGroupKey.set(rawId.toLowerCase(), groupKey);
      if (kode) idToGroupKey.set(kode.toLowerCase(), groupKey);
    });

    belRows.forEach((row) => {
      const refId = getColValue(row, ['kegiatan_id', 'id_kegiatan', 'kode_kegiatan', 'kode kegiatan']).toLowerCase();
      const groupKey = idToGroupKey.get(refId) || (grouped.has(refId) ? refId : undefined);
      if (!groupKey) return;
      const group = grouped.get(groupKey);
      if (!group) return;

      pushBelanjaToGroup(group, {
        kode_belanja: getColValue(row, [
          'kode_belanja',
          'kode belanja',
          'kode_rekening',
          'kode rekening',
          'kd_rek',
          'rekening',
        ]),
        jenis_belanja: getColValue(row, ['jenis_belanja', 'jenis belanja', 'kelompok_belanja', 'jenis']),
        uraian_belanja: getColValue(row, [
          'uraian_belanja',
          'uraian belanja',
          'uraian_rekening',
          'nama_belanja',
          'uraian',
        ]),
        nilai: parseExcelNumber(
          getColValue(row, ['nilai', 'nilai_belanja', 'nilai_anggaran', 'nominal', 'jumlah', 'pagu_belanja'])
        ),
      });
    });
  } else {
    // Format 1 Sheet Gabungan (default)
    const targetSheet =
      workbook.SheetNames.find((n) => cleanKey(n).includes('kegiatan')) || workbook.SheetNames[0];
    const worksheet = workbook.Sheets[targetSheet];
    const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, {
      defval: '',
      raw: false,
    });

    if (!rawRows || rawRows.length === 0) {
      throw new Error('Berkas Excel kosong atau tidak memiliki baris data.');
    }

    let lastGroupKey: string | null = null;

    rawRows.forEach((row, idx) => {
      const kode = formatKodeIfDate(
        getColValue(row, [
          'kode_kegiatan',
          'kode kegiatan',
          'kode_bidang',
          'kode bidang',
          'kd_kegiatan',
          'kd_bidang',
        ])
      ).trim();
      const nama = getColValue(row, ['nama_kegiatan', 'nama kegiatan', 'kegiatan', 'uraian_kegiatan']);
      const pagu = parseExcelNumber(
        getColValue(row, ['pagu', 'pagu_anggaran', 'pagu anggaran', 'total_pagu', 'anggaran_kegiatan'])
      );
      const pka = getColValue(row, ['pka', 'nama_pka', 'pejabat_pka', 'pelaksana']);
      const ketua_tpk = getColValue(row, ['ketua_tpk', 'ketua tpk', 'tpk', 'nama_tpk']);
      const anggota_tpk_1 = getColValue(row, ['anggota_tpk_1', 'anggota tpk 1', 'anggota_1', 'sekretaris_tpk']);
      const anggota_tpk_2 = getColValue(row, ['anggota_tpk_2', 'anggota tpk 2', 'anggota_2']);

      const kode_belanja = getColValue(row, [
        'kode_belanja',
        'kode belanja',
        'kode_rekening',
        'kode rekening',
        'kd_rek',
        'rekening',
      ]);
      const jenis_belanja = getColValue(row, ['jenis_belanja', 'jenis belanja', 'kelompok_belanja', 'jenis']);
      const uraian_belanja = getColValue(row, [
        'uraian_belanja',
        'uraian belanja',
        'uraian_rekening',
        'nama_belanja',
        'uraian',
      ]);
      const nilai = parseExcelNumber(
        getColValue(row, ['nilai', 'nilai_belanja', 'nilai_anggaran', 'nominal', 'jumlah', 'pagu_belanja'])
      );

      let activeGroupKey: string | null = null;

      if (kode || nama) {
        activeGroupKey = (kode || `${nama}-${idx}`).toLowerCase();
        ensureGroup(activeGroupKey, {
          kode_kegiatan: kode,
          nama_kegiatan: nama,
          pagu,
          pka,
          ketua_tpk,
          anggota_tpk_1,
          anggota_tpk_2,
        });
        lastGroupKey = activeGroupKey;
      } else if (lastGroupKey && (kode_belanja || uraian_belanja || nilai > 0)) {
        // Carry-forward: baris rincian belanja lanjutan dengan sel kegiatan dikosongkan
        activeGroupKey = lastGroupKey;
      } else {
        skippedRows++;
        return;
      }

      const targetGroup = grouped.get(activeGroupKey);
      if (targetGroup) {
        pushBelanjaToGroup(targetGroup, {
          kode_belanja,
          jenis_belanja,
          uraian_belanja,
          nilai,
        });
      }
    });
  }

  // Finalisasi pagu, totalBelanja, status duplikat, & validasi
  const items: ParsedKegiatanImportItem[] = [];
  grouped.forEach((item) => {
    const totalBelanja = item.rincian.reduce((sum, r) => sum + (Number(r.nilai) || 0), 0);
    const finalPagu = item.pagu > 0 ? item.pagu : totalBelanja;
    const warnings: string[] = [];

    if (!item.nama_kegiatan.trim()) {
      warnings.push('Nama kegiatan kosong');
    }
    if (finalPagu <= 0) {
      warnings.push('Pagu anggaran bernilai 0');
    }
    const isOverPagu = finalPagu > 0 && totalBelanja > finalPagu;
    if (isOverPagu) {
      warnings.push('Total rincian belanja melebihi pagu');
    }

    const codeNorm = item.kode_kegiatan.trim().toLowerCase();
    const nameNorm = item.nama_kegiatan.trim().toLowerCase();
    const isDuplicate =
      (codeNorm !== '' && existingCodeSet.has(codeNorm)) ||
      (codeNorm === '' && nameNorm !== '' && existingNameSet.has(nameNorm));

    items.push({
      ...item,
      pagu: finalPagu,
      totalBelanja,
      isDuplicate,
      isOverPagu,
      warnings,
    });
  });

  return {
    items,
    skippedRows,
    formatDetected,
  };
}

/**
 * Mengonversi item hasil parse menjadi payload resmi tab KEGIATAN dan KEGIATAN_BELANJA.
 */
export function buildKegiatanImportPayloads(
  items: ParsedKegiatanImportItem[],
  createdBy: string
): { kegiatanRows: Kegiatan[]; belanjaRows: KegiatanBelanja[] } {
  const baseTs = Date.now().toString().slice(-6);
  const todayStr = toDdMmYyyy();
  const kegiatanRows: Kegiatan[] = [];
  const belanjaRows: KegiatanBelanja[] = [];

  items.forEach((item, idx) => {
    const kegId = `KEG-${baseTs}-${idx + 1}`;
    kegiatanRows.push({
      id: kegId,
      kode_kegiatan: item.kode_kegiatan || `00.${String(idx + 1).padStart(2, '0')}`,
      nama_kegiatan: item.nama_kegiatan || `Kegiatan APBDes #${idx + 1}`,
      pagu: Number(item.pagu) || 0,
      pka: item.pka || '',
      ketua_tpk: item.ketua_tpk || '',
      anggota_tpk_1: item.anggota_tpk_1 || '',
      anggota_tpk_2: item.anggota_tpk_2 || '',
      dibuat_oleh: createdBy,
      dibuat_pada: todayStr,
    });

    item.rincian.forEach((bel, bIdx) => {
      belanjaRows.push({
        id: `BEL-${baseTs}-${idx + 1}-${bIdx + 1}`,
        kegiatan_id: kegId,
        kode_belanja: bel.kode_belanja || '',
        jenis_belanja: bel.jenis_belanja || 'Belanja Barang dan Jasa',
        uraian_belanja: bel.uraian_belanja || '',
        nilai: Number(bel.nilai) || 0,
      });
    });
  });

  return { kegiatanRows, belanjaRows };
}
