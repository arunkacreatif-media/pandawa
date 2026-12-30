/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Kegiatan,
  Pengadaan,
  ProfilDesa,
  TransaksiDokumen,
  Notulen,
  Penerimaan,
  PenerimaanPeserta,
} from '../types/pbj';
import { formatRupiah } from '../utils/formatters';
import { spreadsheetService } from '../services/spreadsheet';
import { StatusBadge, StatusTone } from './ui/StatusBadge';
import {
  FolderKanban,
  ShoppingCart,
  Printer,
  PlusCircle,
  ArrowUpRight,
  FileText,
  CheckCircle2,
  ClipboardList,
  ChevronRight,
  FileCheck2,
  ReceiptText,
} from 'lucide-react';

interface DashboardProps {
  kegiatanList: Kegiatan[];
  pengadaanList: Pengadaan[];
  notulenList?: Notulen[];
  penerimaanList?: Penerimaan[];
  profilDesa: ProfilDesa;
  onNavigate: (tab: any) => void;
  onOpenCreateKegiatan: () => void;
  onOpenCreatePengadaan: () => void;
  onPrintPengadaan?: (pengadaan: Pengadaan) => void;
}

type ChartMode = 'dokumen' | 'berkas';

interface ChartCategory {
  id: 'pl' | 'pp' | 'spj' | 'penerimaan';
  labelTop: string;
  labelBottom: string;
  fullLabel: string;
  dokumenCount: number;
  berkasCount: number;
  subDetail: string;
  color: string;
  hoverColor: string;
  targetTab: 'pengadaan' | 'notulen' | 'penerimaan';
}

interface ActionTaskItem {
  id: string;
  tone: StatusTone;
  badgeText: string;
  title: string;
  detail: string;
  targetTab: 'kegiatan' | 'pengadaan' | 'notulen' | 'penerimaan' | 'cetak';
  actionLabel: string;
}

function parseYearFromStrings(
  explicitYear?: string | number,
  ...dateCandidates: Array<string | undefined>
): number | null {
  if (explicitYear !== undefined && explicitYear !== null && String(explicitYear).trim() !== '') {
    const parsed = parseInt(String(explicitYear).trim(), 10);
    if (!isNaN(parsed) && parsed > 1990 && parsed < 2100) return parsed;
  }

  for (const raw of dateCandidates) {
    const val = String(raw || '').trim();
    if (!val) continue;
    const parts = val.split(/[-/]/);
    if (parts.length >= 3) {
      const first = parseInt(parts[0], 10);
      const last = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(first) && parts[0].length === 4 && first > 1990) return first;
      if (!isNaN(last) && parts[parts.length - 1].length === 4 && last > 1990) return last;
    }
    const match = val.match(/\b(20\d{2})\b/);
    if (match) return parseInt(match[1], 10);
  }
  return null;
}

const DashboardInner: React.FC<DashboardProps> = ({
  kegiatanList,
  pengadaanList,
  notulenList: propNotulenList,
  penerimaanList: propPenerimaanList,
  profilDesa,
  onNavigate,
  onOpenCreateKegiatan,
  onOpenCreatePengadaan,
}) => {
  const currentYear = new Date().getFullYear();
  const initialYear = useMemo(() => {
    const profYear = parseInt(String(profilDesa.tahun || ''), 10);
    return !isNaN(profYear) && profYear > 2000 ? profYear : currentYear;
  }, [profilDesa.tahun, currentYear]);

  const [selectedTahun, setSelectedTahun] = useState<number>(initialYear);
  const [chartMode, setChartMode] = useState<ChartMode>('dokumen');
  const [hoveredBarId, setHoveredBarId] = useState<string | null>(null);

  const notulenSource = useMemo<Notulen[]>(() => {
    if (propNotulenList) return propNotulenList;
    try {
      return spreadsheetService.getLocalData<Notulen>('NOTULEN') || [];
    } catch {
      return [];
    }
  }, [propNotulenList]);

  const penerimaanSource = useMemo<Penerimaan[]>(() => {
    if (propPenerimaanList) return propPenerimaanList;
    try {
      return spreadsheetService.getLocalData<Penerimaan>('PENERIMAAN') || [];
    } catch {
      return [];
    }
  }, [propPenerimaanList]);

  // Daftar tahun anggaran yang tersedia dari seluruh modul
  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>([currentYear, 2026]);
    const profY = parseYearFromStrings(profilDesa.tahun);
    if (profY) yearsSet.add(profY);

    kegiatanList.forEach((k) => {
      const y = parseYearFromStrings(k.tahun);
      if (y) yearsSet.add(y);
    });
    pengadaanList.forEach((p) => {
      const y = parseYearFromStrings((p as any).tahun, p.tanggal, p.nomor_surat);
      if (y) yearsSet.add(y);
    });
    notulenSource.forEach((n) => {
      const y = parseYearFromStrings(undefined, n.tgl_kegiatan, n.tgl_undangan, n.nomor_undangan, n.nomor);
      if (y) yearsSet.add(y);
    });
    penerimaanSource.forEach((p) => {
      const y = parseYearFromStrings(p.tahun, p.tanggal, p.tanggal_bayar);
      if (y) yearsSet.add(y);
    });

    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [kegiatanList, pengadaanList, notulenSource, penerimaanSource, profilDesa.tahun, currentYear]);

  // Filter data berdasarkan Tahun Anggaran aktif (sumber & rumus tidak diubah)
  const filteredKegiatan = useMemo(() => {
    return kegiatanList.filter((k) => {
      const y = parseYearFromStrings(k.tahun);
      return y === null || y === selectedTahun;
    });
  }, [kegiatanList, selectedTahun]);

  const filteredPengadaan = useMemo(() => {
    return pengadaanList.filter((p) => {
      const y = parseYearFromStrings((p as any).tahun, p.tanggal, p.nomor_surat);
      return y === null || y === selectedTahun;
    });
  }, [pengadaanList, selectedTahun]);

  const filteredNotulen = useMemo(() => {
    return notulenSource.filter((n) => {
      const y = parseYearFromStrings(undefined, n.tgl_kegiatan, n.tgl_undangan, n.nomor_undangan, n.nomor);
      return y === null || y === selectedTahun;
    });
  }, [notulenSource, selectedTahun]);

  const filteredPenerimaan = useMemo(() => {
    return penerimaanSource.filter((p) => {
      const y = parseYearFromStrings(p.tahun, p.tanggal, p.tanggal_bayar);
      return y === null || y === selectedTahun;
    });
  }, [penerimaanSource, selectedTahun]);

  // Metrik KPI Utama (rumus identik dengan sebelumnya)
  const { totalPagu, totalRealisasi, sisaPagu, persenRealisasi } = useMemo(() => {
    const pagu = filteredKegiatan.reduce((acc, curr) => acc + (Number(curr.pagu) || 0), 0);
    const realisasi = filteredPengadaan.reduce((acc, curr) => acc + (Number(curr.total) || 0), 0);
    const sisa = pagu - realisasi;
    const persen = pagu > 0 ? Math.min(100, Math.round((realisasi / pagu) * 100)) : 0;
    return { totalPagu: pagu, totalRealisasi: realisasi, sisaPagu: sisa, persenRealisasi: persen };
  }, [filteredKegiatan, filteredPengadaan]);

  const jumlahKegiatan = filteredKegiatan.length;
  const jumlahPengadaan = filteredPengadaan.length;

  // Ambil dokumen tahapan transaksi dari cache lokal
  const allTxDocs = useMemo<TransaksiDokumen[]>(() => {
    try {
      return spreadsheetService.getLocalData<TransaksiDokumen>('TRANSAKSI_DOKUMEN') || [];
    } catch {
      return [];
    }
  }, [filteredPengadaan]);

  // Rincian grafik dokumen aktual per kategori
  const documentChartData = useMemo<ChartCategory[]>(() => {
    const plList = filteredPengadaan.filter(
      (p) => p.metode === 'PEMBELIAN_LANGSUNG' || p.jenis === 'langsung'
    );
    const ppList = filteredPengadaan.filter(
      (p) => p.metode !== 'PEMBELIAN_LANGSUNG' && p.jenis !== 'langsung'
    );

    const plIds = new Set(plList.map((p) => p.id));
    const ppIds = new Set(ppList.map((p) => p.id));

    const isDated = (d: TransaksiDokumen) =>
      Boolean(d.tanggal && String(d.tanggal).trim() !== '' && String(d.tanggal).trim() !== '-');

    const datedPlDocs = allTxDocs.filter((d) => plIds.has(d.transaksi_id) && isDated(d)).length;
    const datedPpDocs = allTxDocs.filter((d) => ppIds.has(d.transaksi_id) && isDated(d)).length;

    const plDocCount = Math.max(datedPlDocs, plList.length);
    const ppDocCount = Math.max(datedPpDocs, ppList.length);
    const spjDocCount = filteredNotulen.length * 4;

    let transportCount = 0;
    let honorCount = 0;
    let insentifCount = 0;
    let barangCount = 0;
    let hadirCount = 0;
    for (const p of filteredPenerimaan) {
      const kat = String(p.kategori || p.jenis || '').toUpperCase();
      if (kat.includes('DAFTAR_HADIR') || kat.includes('DAFTAR HADIR')) hadirCount++;
      else if (kat.includes('INSENTIF')) insentifCount++;
      else if (kat.includes('BARANG')) barangCount++;
      else if (kat.includes('TRANSPORT')) transportCount++;
      else honorCount++;
    }

    return [
      {
        id: 'pl',
        labelTop: 'Pengadaan',
        labelBottom: 'Langsung',
        fullLabel: 'Dokumen Pengadaan Langsung',
        dokumenCount: plDocCount,
        berkasCount: plList.length,
        subDetail: `${plList.length} transaksi · ${datedPlDocs} tahapan ber-tanggal`,
        color: '#1B4D3E',
        hoverColor: '#143E32',
        targetTab: 'pengadaan',
      },
      {
        id: 'pp',
        labelTop: 'Permintaan',
        labelBottom: 'Penawaran',
        fullLabel: 'Dokumen Permintaan Penawaran',
        dokumenCount: ppDocCount,
        berkasCount: ppList.length,
        subDetail: `${ppList.length} transaksi · ${datedPpDocs} tahapan ber-tanggal`,
        color: '#2A7F62',
        hoverColor: '#226750',
        targetTab: 'pengadaan',
      },
      {
        id: 'spj',
        labelTop: 'SPJ Kegiatan',
        labelBottom: '(4 Dok/Keg)',
        fullLabel: 'Berkas SPJ Kegiatan Desa',
        dokumenCount: spjDocCount,
        berkasCount: filteredNotulen.length,
        subDetail: `${filteredNotulen.length} kegiatan × 4 dokumen (Undangan, Hadir, Notulen, Foto)`,
        color: '#C98A2C',
        hoverColor: '#AF7621',
        targetTab: 'notulen',
      },
      {
        id: 'penerimaan',
        labelTop: 'Berkas',
        labelBottom: 'Penerimaan',
        fullLabel: 'Daftar Penerimaan & Honorarium',
        dokumenCount: filteredPenerimaan.length,
        berkasCount: filteredPenerimaan.length,
        subDetail: [
          `${transportCount} Transport`,
          `${honorCount} Honorarium`,
          insentifCount > 0 ? `${insentifCount} Insentif` : null,
          barangCount > 0 ? `${barangCount} Barang` : null,
          hadirCount > 0 ? `${hadirCount} Daftar Hadir` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        color: '#334155',
        hoverColor: '#1E293B',
        targetTab: 'penerimaan',
      },
    ];
  }, [filteredPengadaan, filteredNotulen, filteredPenerimaan, allTxDocs]);

  const totalDokumenDibuat = useMemo(
    () => documentChartData.reduce((sum, item) => sum + item.dokumenCount, 0),
    [documentChartData]
  );
  const totalBerkasDibuat = useMemo(
    () => documentChartData.reduce((sum, item) => sum + item.berkasCount, 0),
    [documentChartData]
  );

  // Panel "Perlu Dikerjakan" berbasis data yang sudah ada (tanpa mengubah sumber angka/rumus)
  const todoItems = useMemo<ActionTaskItem[]>(() => {
    const items: ActionTaskItem[] = [];

    // 1. Peringatan pagu terlampaui
    if (sisaPagu < 0) {
      items.push({
        id: 'over-budget',
        tone: 'danger',
        badgeText: 'Melebihi Pagu',
        title: 'Realisasi melampaui pagu APBDes',
        detail: `Selisih ${formatRupiah(Math.abs(sisaPagu))} pada tahun anggaran ${selectedTahun}.`,
        targetTab: 'kegiatan',
        actionLabel: 'Periksa Pagu',
      });
    }

    // 2. Belum ada kegiatan sama sekali di tahun terpilih
    if (jumlahKegiatan === 0) {
      items.push({
        id: 'empty-kegiatan',
        tone: 'warning',
        badgeText: 'Langkah Awal',
        title: `Belum ada kegiatan tahun ${selectedTahun}`,
        detail: 'Catat kegiatan dan pagu APBDes agar transaksi pengadaan dapat dibuat.',
        targetTab: 'kegiatan',
        actionLabel: 'Tambah Kegiatan',
      });
    }

    // 3. Dokumen pengadaan dengan nomor penawaran penyedia belum diisi atau urutan tanggal bermasalah
    const activeTxIds = new Set(filteredPengadaan.map((p) => p.id));
    const txDocsTahun = allTxDocs.filter((d) => activeTxIds.has(d.transaksi_id));
    const belumNomorPenawaran = txDocsTahun.filter(
      (d) =>
        d.jenis === 'SURAT_PENAWARAN_PENYEDIA' &&
        (!d.nomor || d.nomor.includes('…..') || d.nomor.trim() === '')
    );
    if (belumNomorPenawaran.length > 0) {
      items.push({
        id: 'missing-penawaran-no',
        tone: 'warning',
        badgeText: 'Perlu Dilengkapi',
        title: `${belumNomorPenawaran.length} nomor surat penawaran penyedia masih kosong`,
        detail: 'Lengkapi nomor surat penawaran dari penyedia di detail transaksi agar berkas siap cetak.',
        targetTab: 'pengadaan',
        actionLabel: 'Buka Pengadaan',
      });
    }

    const pelanggaranTanggal = txDocsTahun.filter(
      (d) => d.pelanggaran_urutan === true || String(d.pelanggaran_urutan).toUpperCase() === 'TRUE'
    );
    if (pelanggaranTanggal.length > 0) {
      items.push({
        id: 'date-violation',
        tone: 'danger',
        badgeText: 'Urutan Tanggal',
        title: `${pelanggaranTanggal.length} tahapan dokumen memiliki catatan urutan tanggal`,
        detail: 'Sesuaikan tanggal tahapan agar kronologi administrasi pengadaan tertib.',
        targetTab: 'pengadaan',
        actionLabel: 'Periksa Tanggal',
      });
    }

    // 4. Berkas Notulensi / SPJ yang masih draf (belum lengkap foto/pembahasan/keputusan/waktu selesai)
    const drafNotulen = filteredNotulen.filter((n) => {
      const hasWaktuSelesai = Boolean(String(n.waktu_selesai || '').trim());
      let fotoCount = 0;
      try {
        const parsed =
          typeof n.fotos === 'string'
            ? JSON.parse(n.fotos || '[]')
            : Array.isArray(n.fotos)
            ? n.fotos
            : [];
        fotoCount = Array.isArray(parsed)
          ? parsed.filter((f: any) => f && String(f.url || '').trim() !== '').length
          : 0;
      } catch {
        fotoCount = 0;
      }
      return !hasWaktuSelesai || fotoCount === 0;
    });
    if (drafNotulen.length > 0) {
      items.push({
        id: 'draft-notulen',
        tone: 'warning',
        badgeText: 'Berkas Draf',
        title: `${drafNotulen.length} berkas Notulensi & Hadir belum lengkap`,
        detail: 'Lengkapi jam selesai rapat atau dokumentasi foto sebelum cetak final.',
        targetTab: 'notulen',
        actionLabel: 'Lengkapi SPJ',
      });
    }

    // 5. Daftar Penerimaan tanpa baris peserta
    try {
      const allPeserta = spreadsheetService.getLocalData<PenerimaanPeserta>('PENERIMAAN_PESERTA') || [];
      const penerimaanTanpaPeserta = filteredPenerimaan.filter(
        (pen) => !allPeserta.some((ps) => ps.penerimaan_id === pen.id)
      );
      if (penerimaanTanpaPeserta.length > 0) {
        items.push({
          id: 'empty-penerimaan-peserta',
          tone: 'warning',
          badgeText: 'Daftar Penerima',
          title: `${penerimaanTanpaPeserta.length} daftar penerimaan belum berisi nama penerima`,
          detail: 'Tambahkan daftar penerima honorarium atau transport agar siap ditandatangani.',
          targetTab: 'penerimaan',
          actionLabel: 'Isi Penerima',
        });
      }
    } catch {
      // abaikan bila cache peserta belum tersedia
    }

    // 6. Kegiatan yang belum memiliki transaksi pengadaan sama sekali
    if (jumlahKegiatan > 0) {
      const usedKegiatanIds = new Set(filteredPengadaan.map((p) => p.kegiatan_id));
      const belumPengadaan = filteredKegiatan.filter((k) => !usedKegiatanIds.has(k.id));
      if (belumPengadaan.length > 0 && items.length < 4) {
        items.push({
          id: 'kegiatan-no-tx',
          tone: 'info',
          badgeText: 'Belum Terealisasi',
          title: `${belumPengadaan.length} kegiatan belum memiliki transaksi pengadaan`,
          detail:
            belumPengadaan.length === 1
              ? `Kegiatan "${belumPengadaan[0].nama_kegiatan}" belum dicatat pengadaannya.`
              : `Termasuk "${belumPengadaan[0].nama_kegiatan}" dan ${belumPengadaan.length - 1} kegiatan lainnya.`,
          targetTab: 'pengadaan',
          actionLabel: 'Buat Pengadaan',
        });
      }
    }

    return items.slice(0, 4);
  }, [
    sisaPagu,
    selectedTahun,
    jumlahKegiatan,
    filteredKegiatan,
    filteredPengadaan,
    filteredNotulen,
    filteredPenerimaan,
    allTxDocs,
  ]);

  // Skala Y grafik SVG
  const maxChartValue = useMemo(() => {
    const rawMax = Math.max(
      ...documentChartData.map((d) => (chartMode === 'dokumen' ? d.dokumenCount : d.berkasCount)),
      0
    );
    if (rawMax <= 4) return 4;
    const step = Math.ceil(rawMax / 4);
    return step * 4;
  }, [documentChartData, chartMode]);

  const yTicks = useMemo(() => {
    const step = maxChartValue / 4;
    return [0, step, step * 2, step * 3, maxChartValue];
  }, [maxChartValue]);

  const activeHoveredItem = useMemo(
    () => documentChartData.find((d) => d.id === hoveredBarId) || null,
    [documentChartData, hoveredBarId]
  );

  const penyerapanTone: StatusTone =
    sisaPagu < 0 ? 'danger' : persenRealisasi >= 90 ? 'warning' : 'success';
  const penyerapanLabel =
    sisaPagu < 0
      ? 'Melebihi Pagu'
      : totalPagu === 0
      ? 'Belum Ada Pagu'
      : `${persenRealisasi}% Terserap`;

  return (
    <div className="space-y-4">
      {/* Baris 1: Header Desa Ringkas & Tombol Aksi Utama (Tanpa ID/Tautan Spreadsheet) */}
      <section className="pdw-card px-4 py-3.5 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {profilDesa.logo_url && (
            <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={profilDesa.logo_url}
                alt={`Lambang ${profilDesa.kabupaten} - Desa ${profilDesa.nama_desa}`}
                width={36}
                height={36}
                className="w-9 h-9 object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                Pemerintah Desa {profilDesa.nama_desa || 'Poncol'}
              </h1>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <div className="inline-flex items-center gap-1.5">
                <label
                  htmlFor="dashboard-tahun"
                  className="text-sm font-semibold text-[#B45309]"
                >
                  Tahun Anggaran
                </label>
                <select
                  id="dashboard-tahun"
                  value={selectedTahun}
                  onChange={(e) => setSelectedTahun(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-300 text-slate-900 text-sm font-bold rounded-lg px-2.5 py-1 cursor-pointer num-tabular"
                >
                  {availableYears.map((th) => (
                    <option key={th} value={th}>
                      {th}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-sm text-slate-600 mt-0.5 truncate">
              Kec. {profilDesa.kecamatan}, Kab. {profilDesa.kabupaten}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCreateKegiatan}
            className="btn-secondary flex-1 sm:flex-initial"
          >
            <FolderKanban className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
            <span>Tambah Kegiatan</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreatePengadaan}
            className="btn-primary flex-1 sm:flex-initial"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            <span>Buat Pengadaan</span>
          </button>
        </div>
      </section>

      {/* Baris 2: Ringkasan Tanpa Angka Ganda (1 Kartu Realisasi & 1 Bar Penyerapan + 2 Kartu Operasional) */}
      <section aria-label="Ringkasan anggaran dan dokumen" className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Kartu Tunggal Realisasi & Penyerapan Anggaran */}
        <div className="lg:col-span-6 pdw-card p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-600">
                Realisasi Pengadaan Tahun {selectedTahun}
              </p>
              <p className="mt-1 text-2xl sm:text-[26px] font-extrabold text-slate-900 num-tabular leading-tight">
                {formatRupiah(totalRealisasi)}
              </p>
            </div>
            <StatusBadge tone={penyerapanTone} label={penyerapanLabel} size="md" />
          </div>

          {/* Satu Bar Penyerapan Anggaran */}
          <div className="space-y-2">
            <div
              className="h-3 w-full bg-slate-100 border border-slate-200 rounded-full overflow-hidden"
              role="progressbar"
              aria-label="Persentase penyerapan pagu anggaran"
              aria-valuenow={persenRealisasi}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  sisaPagu < 0
                    ? 'bg-[#B91C1C]'
                    : persenRealisasi >= 90
                    ? 'bg-[#C98A2C]'
                    : 'bg-[#1B4D3E]'
                }`}
                style={{ width: `${Math.min(100, persenRealisasi)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 num-tabular">
              <span>
                Pagu APBDes:{' '}
                <strong className="font-bold text-slate-900">{formatRupiah(totalPagu)}</strong>
              </span>
              <span>
                {sisaPagu < 0 ? 'Melebihi Pagu:' : 'Sisa Pagu:'}{' '}
                <strong
                  className={`font-bold ${
                    sisaPagu < 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                  }`}
                >
                  {formatRupiah(Math.abs(sisaPagu))}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Kartu 2: Kegiatan & Transaksi */}
        <div className="lg:col-span-3 pdw-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-600">Kegiatan & Pengadaan</span>
            <div
              className="w-9 h-9 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>

          <div className="my-2">
            <p className="text-2xl font-extrabold text-slate-900 num-tabular leading-tight">
              {jumlahKegiatan}{' '}
              <span className="text-sm font-semibold text-slate-600">Kegiatan</span>
            </p>
            <p className="text-sm text-slate-600 mt-1 num-tabular">
              {jumlahPengadaan} transaksi pengadaan tercatat
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('kegiatan')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#1B4D3E] hover:underline cursor-pointer self-start"
          >
            <span>Lihat Kegiatan</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Kartu 3: Dokumen Siap Cetak */}
        <div className="lg:col-span-3 pdw-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-600">Dokumen A4 Dibuat</span>
            <div
              className="w-9 h-9 rounded-xl bg-[#FBF2E3] text-[#B45309] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <FileText className="w-4 h-4" />
            </div>
          </div>

          <div className="my-2">
            <p className="text-2xl font-extrabold text-slate-900 num-tabular leading-tight">
              {totalDokumenDibuat}{' '}
              <span className="text-sm font-semibold text-slate-600">Dokumen</span>
            </p>
            <p className="text-sm text-slate-600 mt-1 num-tabular">
              Dari {totalBerkasDibuat} berkas kegiatan & PBJ
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('cetak')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#1B4D3E] hover:underline cursor-pointer self-start"
          >
            <span>Buka Pusat Cetak</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Baris 3: Grafik Dokumen Dibuat (Kiri) & Panel "Perlu Dikerjakan" (Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Kiri: Grafik Dokumen yang Telah Dibuat Aplikasi */}
        <section className="lg:col-span-7 pdw-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Grafik Dokumen yang Telah Dibuat
              </h2>
              <p className="text-sm text-slate-600 mt-0.5 num-tabular">
                Rekapitulasi data terbaru tahun anggaran {selectedTahun}
              </p>
            </div>

            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200"
              role="tablist"
              aria-label="Mode tampilan grafik"
            >
              <button
                type="button"
                role="tab"
                aria-selected={chartMode === 'dokumen'}
                onClick={() => setChartMode('dokumen')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  chartMode === 'dokumen'
                    ? 'bg-white text-[#1B4D3E] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Dokumen A4
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chartMode === 'berkas'}
                onClick={() => setChartMode('berkas')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  chartMode === 'berkas'
                    ? 'bg-white text-[#1B4D3E] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Berkas
              </button>
            </div>
          </div>

          {/* Grafik Batang SVG Interaktif */}
          <div className="py-3 flex-1 flex flex-col justify-center">
            <svg
              viewBox="0 0 600 202"
              className="w-full h-[185px] sm:h-[200px] overflow-visible select-none"
              role="img"
              aria-label={`Grafik dokumen yang telah dibuat pada tahun ${selectedTahun}`}
            >
              {yTicks.map((tickVal) => {
                const plotTop = 24;
                const plotBottom = 152;
                const yPos = plotBottom - (tickVal / maxChartValue) * (plotBottom - plotTop);
                return (
                  <g key={tickVal}>
                    <line
                      x1="44"
                      y1={yPos}
                      x2="584"
                      y2={yPos}
                      stroke={tickVal === 0 ? '#CBD5E1' : '#E2E8F0'}
                      strokeWidth={tickVal === 0 ? 1.2 : 1}
                      strokeDasharray={tickVal === 0 ? undefined : '3 3'}
                    />
                    <text
                      x="36"
                      y={yPos + 4}
                      textAnchor="end"
                      className="fill-slate-600 text-[11px] font-semibold num-tabular"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {documentChartData.map((item, idx) => {
                const plotTop = 24;
                const plotBottom = 152;
                const plotHeight = plotBottom - plotTop;
                const slotWidth = (584 - 56) / 4;
                const barWidth = 64;
                const barX = 56 + idx * slotWidth + (slotWidth - barWidth) / 2;
                const centerX = barX + barWidth / 2;

                const val = chartMode === 'dokumen' ? item.dokumenCount : item.berkasCount;
                const rawH = maxChartValue > 0 ? (val / maxChartValue) * plotHeight : 0;
                const barH = val > 0 ? Math.max(8, rawH) : 3;
                const barY = plotBottom - barH;
                const r = val > 0 ? Math.min(7, barH) : 1.5;
                const isHovered = hoveredBarId === item.id;

                const pathD = `
                  M ${barX},${plotBottom}
                  L ${barX},${barY + r}
                  Q ${barX},${barY} ${barX + r},${barY}
                  L ${barX + barWidth - r},${barY}
                  Q ${barX + barWidth},${barY} ${barX + barWidth},${barY + r}
                  L ${barX + barWidth},${plotBottom}
                  Z
                `;

                return (
                  <g
                    key={item.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredBarId(item.id)}
                    onMouseLeave={() => setHoveredBarId(null)}
                    onClick={() => onNavigate(item.targetTab)}
                  >
                    <rect
                      x={barX - 14}
                      y={plotTop - 10}
                      width={barWidth + 28}
                      height={plotHeight + 12}
                      rx={8}
                      fill={isHovered ? '#F1F5F9' : 'transparent'}
                    />

                    <path
                      d={pathD}
                      fill={
                        val === 0
                          ? '#E2E8F0'
                          : isHovered
                          ? item.hoverColor
                          : item.color
                      }
                      className="transition-colors duration-150"
                    />

                    <text
                      x={centerX}
                      y={barY - 7}
                      textAnchor="middle"
                      className={`text-[13px] font-bold num-tabular ${
                        val === 0 ? 'fill-slate-500' : 'fill-slate-900'
                      }`}
                    >
                      {val}
                    </text>

                    <text
                      x={centerX}
                      y={plotBottom + 18}
                      textAnchor="middle"
                      className="fill-slate-800 text-[12px] font-semibold"
                    >
                      {item.labelTop}
                    </text>
                    <text
                      x={centerX}
                      y={plotBottom + 33}
                      textAnchor="middle"
                      className="fill-slate-600 text-[11px]"
                    >
                      {item.labelBottom}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Keterangan / Legenda Grafik */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            {activeHoveredItem ? (
              <div className="flex items-center gap-2 text-slate-700 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: activeHoveredItem.color }}
                  aria-hidden="true"
                />
                <span className="font-bold text-slate-900 truncate">
                  {activeHoveredItem.fullLabel}:
                </span>
                <span className="text-slate-600 num-tabular truncate">
                  {activeHoveredItem.subDetail}
                </span>
              </div>
            ) : totalBerkasDibuat === 0 ? (
              <div className="flex items-center justify-between w-full gap-2 text-slate-600 text-sm">
                <span>Belum ada dokumen tercatat pada tahun anggaran {selectedTahun}.</span>
                <button
                  type="button"
                  onClick={onOpenCreatePengadaan}
                  className="font-semibold text-[#1B4D3E] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Buat Pengadaan →
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-700">
                {documentChartData.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onNavigate(d.targetTab)}
                    onMouseEnter={() => setHoveredBarId(d.id)}
                    onMouseLeave={() => setHoveredBarId(null)}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: d.color }}
                      aria-hidden="true"
                    />
                    <span>{d.labelTop}:</span>
                    <strong className="num-tabular font-bold text-slate-900">
                      {chartMode === 'dokumen' ? d.dokumenCount : d.berkasCount}
                    </strong>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Kanan: Panel "Perlu Dikerjakan" (Memakai Data yang Sudah Ada) + Pintasan Cepat */}
        <section className="lg:col-span-5 pdw-card p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">Perlu Dikerjakan</h2>
              </div>
              <StatusBadge
                tone={todoItems.length === 0 ? 'success' : 'warning'}
                label={todoItems.length === 0 ? 'Semua Rapi' : `${todoItems.length} Tugas`}
              />
            </div>

            {todoItems.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 flex items-start gap-3">
                <CheckCircle2
                  className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-[#15803D]">
                    Tidak ada catatan tertunda
                  </p>
                  <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                    Seluruh berkas kegiatan, pengadaan, notulensi, dan penerimaan tahun{' '}
                    {selectedTahun} berada dalam kondisi tertib dan siap cetak.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {todoItems.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(task.targetTab)}
                      className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-[#1B4D3E]/50 hover:bg-[#F4F7F6] transition-colors flex items-start justify-between gap-3 cursor-pointer group"
                    >
                      <div className="min-w-0 space-y-1">
                        <StatusBadge tone={task.tone} label={task.badgeText} />
                        <p className="text-sm font-bold text-slate-900 group-hover:text-[#1B4D3E] leading-snug">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">{task.detail}</p>
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1B4D3E] shrink-0 mt-1">
                        <span>{task.actionLabel}</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pintasan Modul Harian Operator (tanpa link mentah Spreadsheet) */}
          <div className="border-t border-slate-100 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Pintasan Cepat
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={onOpenCreatePengadaan}
                className="min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-200 hover:border-[#1B4D3E] hover:bg-[#E6F0EC]/50 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                <span>Pengadaan</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('notulen')}
                className="min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-200 hover:border-[#1B4D3E] hover:bg-[#E6F0EC]/50 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                <span>Notulensi</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('penerimaan')}
                className="min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-200 hover:border-[#1B4D3E] hover:bg-[#E6F0EC]/50 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <ReceiptText className="w-3.5 h-3.5 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                <span>Penerimaan</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cetak')}
                className="min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-200 hover:border-[#1B4D3E] hover:bg-[#E6F0EC]/50 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                <span>Cetak A4</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export const Dashboard = React.memo(DashboardInner);
