/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import {
  Transaksi,
  TransaksiItem,
  TransaksiDokumen,
  Pejabat,
  Kegiatan,
  Penyedia,
  ProfilDesa,
  Desa,
} from '../../types/pbj';
import { spreadsheetService } from '../../services/spreadsheet';
import {
  formatRupiah,
  terbilang,
  namaHari,
  tanggalHuruf,
  formatTanggalIndonesia,
  isoToDdMmYyyy,
  ddMmYyyyToIso,
  isTanggalLebihLampau,
  tambahHari,
  hitungJadwalDokumenPp,
  tanggalPanjang,
  parseDateFlexible,
} from '../../utils/formatters';
import {
  ArrowLeft,
  Calendar,
  Building,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Edit3,
  Clock,
  UserCheck,
  Sparkles,
  Save,
  Layers,
  Briefcase,
  X,
} from 'lucide-react';
import type { DokumenPpType } from '../Cetak/PermintaanPenawaranPrint';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';
import { PageSkeleton } from '../ui/Skeleton';
import { ErrorState } from '../ui/EmptyState';

const PembelianLangsungPrintModal = lazy(() =>
  import('../Cetak/PembelianLangsungPrint').then((m) => ({ default: m.PembelianLangsungPrintModal }))
);
const PermintaanPenawaranPrintModal = lazy(() =>
  import('../Cetak/PermintaanPenawaranPrint').then((m) => ({
    default: m.PermintaanPenawaranPrintModal,
  }))
);

interface DetailTransaksiViewProps {
  transaksiId: string;
  profilDesa: ProfilDesa;
  onBack: () => void;
  onPrintDokumen: (transaksi: Transaksi, dokumen: any, allItems: TransaksiItem[]) => void;
  onRefreshData?: () => void;
}

export const DetailTransaksiView: React.FC<DetailTransaksiViewProps> = ({
  transaksiId,
  profilDesa,
  onBack,
  onRefreshData,
}) => {
  const { toastSuccess, toastError } = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [data, setData] = useState<{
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
  } | null>(null);

  const [activePlPrint, setActivePlPrint] = useState<'SURAT_PEMBELIAN_LANGSUNG' | 'BA_NEGOSIASI_PL' | 'SEMUA' | null>(null);
  const [activePpPrint, setActivePpPrint] = useState<DokumenPpType | null>(null);

  // Edit Modal State for a Document Stage
  const [editingDoc, setEditingDoc] = useState<{
    id: string;
    jenis: string;
    urutan: number;
    nama: string;
    nomor: string;
    tanggal: string;
    dataObj: Record<string, any>;
    prevTanggal?: string;
    prevNama?: string;
    bastTanggal?: string;
    bayarTanggal?: string;
  } | null>(null);

  const [isSavingDoc, setIsSavingDoc] = useState(false);
  const [autoCascadeNext, setAutoCascadeNext] = useState(true);
  const [isRecalcConfirmOpen, setIsRecalcConfirmOpen] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await spreadsheetService.getTransaksiDetail(transaksiId);
      setData(res);
    } catch (err: any) {
      const msg = err?.message || 'Gagal memuat rincian transaksi.';
      setLoadError(msg);
      toastError(msg, () => {
        void loadDetail();
      });
    } finally {
      setLoading(false);
    }
  }, [transaksiId, toastError]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Close edit modal on Escape
  useEffect(() => {
    if (!editingDoc) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingDoc) {
        setEditingDoc(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [editingDoc, isSavingDoc]);

  // Jadwal standar acuan (dihitung sebelum early return agar urutan React Hook selalu konsisten)
  const durasiKontrakHariSafe = Number(data?.transaksi?.jangka_waktu_hari) || 30;
  const tglPengadaanSafe = data?.transaksi?.tanggal_pengadaan || '';
  const jadwalStandar = useMemo(() => {
    if (!tglPengadaanSafe) return null;
    return hitungJadwalDokumenPp(tglPengadaanSafe, durasiKontrakHariSafe);
  }, [tglPengadaanSafe, durasiKontrakHariSafe]);

  // Open Edit Modal for a stage
  const handleOpenEditDoc = (docItem: any, index: number) => {
    const prev = index > 0 && data ? data.dokumen[index - 1] : undefined;
    const relatedBast = data?.dokumen.find((d) => d.jenis === 'BAST_HP');
    const relatedBayar = data?.dokumen.find((d) => d.jenis === 'BA_PEMBAYARAN_PKP');

    setEditingDoc({
      id: docItem.id,
      jenis: docItem.jenis,
      urutan: docItem.urutan,
      nama: docItem.nama,
      nomor: docItem.nomor,
      tanggal: docItem.tanggal,
      dataObj: { ...docItem.dataObj },
      prevTanggal: prev ? prev.tanggal : undefined,
      prevNama: prev ? prev.nama : undefined,
      bastTanggal: relatedBast?.tanggal,
      bayarTanggal: relatedBayar?.tanggal,
    });
  };

  // Check sequence violation in edit modal in real-time
  const isEditingDocViolating = editingDoc && editingDoc.prevTanggal
    ? isTanggalLebihLampau(editingDoc.tanggal, editingDoc.prevTanggal)
    : false;

  // Save changes to Document Stage
  const handleSaveDocChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || !data) return;

    setIsSavingDoc(true);

    try {
      const updatedDataObj = { ...editingDoc.dataObj };
      if (editingDoc.jenis === 'SURAT_PENAWARAN_PENYEDIA') {
        updatedDataObj.nomor_surat_penawaran = editingDoc.nomor.trim();
      }

      const res = await spreadsheetService.updateTransaksiDokumen(data.transaksi.id, editingDoc.id, {
        nomor: editingDoc.nomor.trim(),
        tanggal: editingDoc.tanggal.trim(),
        data_tambahan: JSON.stringify(updatedDataObj),
      });

      if (res.success) {
        if (autoCascadeNext && data.transaksi.metode === 'PERMINTAAN_PENAWARAN') {
          await spreadsheetService.cascadeRecalculateDokumenDates(
            data.transaksi.id,
            editingDoc.jenis === 'SURAT_PERMINTAAN_PENAWARAN' ? editingDoc.tanggal.trim() : undefined,
            Number(data.transaksi.jangka_waktu_hari) || 30
          );
        }
        toastSuccess(`Tahapan "${editingDoc.nama}" berhasil diperbarui.`, 'Tahapan Diperbarui');
        setEditingDoc(null);
        await loadDetail();
        if (onRefreshData) onRefreshData();
      } else {
        toastError(res.message || 'Gagal memperbarui dokumen tahapan.');
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal memperbarui dokumen tahapan.');
    } finally {
      setIsSavingDoc(false);
    }
  };

  // Hitung ulang seluruh 8 tanggal otomatis berbasis hari kerja dan masa kontrak
  const executeRecalculateSmartCascade = async () => {
    if (!data) return;
    const durasi = Number(data.transaksi.jangka_waktu_hari) || 30;
    setIsRecalculating(true);
    try {
      const res = await spreadsheetService.cascadeRecalculateDokumenDates(
        data.transaksi.id,
        data.transaksi.tanggal_pengadaan,
        durasi
      );
      if (res.success) {
        setIsRecalcConfirmOpen(false);
        toastSuccess(res.message || 'Seluruh 8 penanggalan dokumen berhasil dihitung ulang.', 'Penanggalan Diperbarui');
        await loadDetail();
        if (onRefreshData) onRefreshData();
      } else {
        toastError(res.message || 'Gagal menghitung ulang tanggal dokumen.', () => {
          void executeRecalculateSmartCascade();
        });
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghitung ulang tanggal dokumen.', () => {
        void executeRecalculateSmartCascade();
      });
    } finally {
      setIsRecalculating(false);
    }
  };

  if (loading && !data) {
    return <PageSkeleton />;
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Transaksi Tidak Ditemukan"
          message={loadError || `Data transaksi dengan kode "${transaksiId}" tidak ditemukan di Basis Data.`}
          onRetry={() => {
            void loadDetail();
          }}
        />
        <button type="button" onClick={onBack} className="btn-secondary">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Daftar Pengadaan</span>
        </button>
      </div>
    );
  }

  const {
    transaksi,
    items,
    tpk,
    dokumen,
    kegiatan,
    penyedia,
    pka,
    kepalaDesa,
    totalPenawaran,
    totalNegosiasi,
    selisihHemat,
  } = data;

  const isBatal = transaksi.status === 'BATAL';
  const isPermintaanPenawaran = transaksi.metode === 'PERMINTAAN_PENAWARAN';

  // Find Surat Perjanjian for completion date calculation
  const spDoc = dokumen.find((d) => d.jenis === 'SURAT_PERJANJIAN');
  const durasiKontrakHari = Number(transaksi.jangka_waktu_hari) || 30;
  const tglMulaiKontrak = spDoc?.tanggal || transaksi.tanggal_pengadaan;
  const estimasiSelesai = tglMulaiKontrak && durasiKontrakHari
    ? tambahHari(tglMulaiKontrak, durasiKontrakHari)
    : '-';

  // Bast doc and late penalty calculation
  const bastDoc = dokumen.find((d) => d.jenis === 'BAST_HP');
  const isBastTerlambat = Boolean(
    bastDoc?.tanggal &&
    estimasiSelesai !== '-' &&
    isTanggalLebihLampau(estimasiSelesai, bastDoc.tanggal)
  );
  const hariKeterlambatan = isBastTerlambat && bastDoc?.tanggal && estimasiSelesai !== '-'
    ? Math.max(0, Math.round((parseDateFlexible(bastDoc.tanggal).getTime() - parseDateFlexible(estimasiSelesai).getTime()) / (1000 * 60 * 60 * 24)))
    : 0;
  const dendaPermil = Number((transaksi as any).denda_nilai) || 1;
  const nominalDendaKeterlambatan = Math.round(totalNegosiasi * (dendaPermil / 1000) * hariKeterlambatan);

  // Fallback for 3 expense fields if missing in old transactions (Point 5)
  const namaPekerjaanTampil = transaksi.nama_pekerjaan || kegiatan?.nama_kegiatan || 'Pengadaan Barang dan Jasa Desa';
  const jenisBelanjaTampil = (transaksi as any).jenis_belanja || 'Belanja Modal';
  const uraianBelanjaTampil = (transaksi as any).uraian_belanja || transaksi.uraian_jenis_belanja || 'Belanja Modal Bahan Baku';
  const isDataBelanjaLama = !transaksi.nama_pekerjaan || !(transaksi as any).jenis_belanja || !(transaksi as any).uraian_belanja;

  // Check vendor quotation number (Point 3)
  const penawaranDoc = dokumen.find((d) => d.jenis === 'SURAT_PENAWARAN_PENYEDIA');
  const nomorPenawaranStr = penawaranDoc?.dataObj?.nomor_surat_penawaran || penawaranDoc?.nomor || '';
  const isNomorPenawaranKosong = !nomorPenawaranStr ||
    nomorPenawaranStr.includes('…') ||
    nomorPenawaranStr.startsWith('0008.1') ||
    nomorPenawaranStr.startsWith('01/PENY') ||
    nomorPenawaranStr.trim() === '';

  // Check critical order violation between BAST and BA Pembayaran (Point 4)
  const bayarDoc = dokumen.find((d) => d.jenis === 'BA_PEMBAYARAN_PKP');
  const isBayarMendahuluiBast = Boolean(
    bastDoc &&
    bayarDoc &&
    bastDoc.tanggal &&
    bayarDoc.tanggal &&
    isTanggalLebihLampau(bayarDoc.tanggal, bastDoc.tanggal)
  );

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb & Header Action */}
      <div className="pdw-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke daftar transaksi pengadaan"
            className="btn-secondary shrink-0 px-3"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Kembali</span>
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 num-tabular">
              <span className="font-bold">{transaksi.id}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1B4D3E]">
                Nomor Urut {String(transaksi.nomor_urut).padStart(3, '0')}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 tracking-tight leading-snug">
              {namaPekerjaanTampil}
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {isBatal ? (
                <StatusBadge tone="danger" label="Dibatalkan" />
              ) : (
                <StatusBadge tone="success" label="Aktif" />
              )}
              <StatusBadge
                tone="info"
                label={isPermintaanPenawaran ? 'Permintaan Penawaran (11 Tahap)' : 'Pembelian Langsung (2 Tahap)'}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isPermintaanPenawaran ? (
            <button
              type="button"
              onClick={() => setActivePlPrint('SEMUA')}
              className="btn-primary w-full sm:w-auto"
              title="Cetak seluruh dokumen Pembelian Langsung (2 halaman A4)"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Cetak Semua Dokumen (2 Halaman)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActivePpPrint('SEMUA')}
              className="btn-primary w-full sm:w-auto"
              title="Cetak seluruh dokumen Permintaan Penawaran (11 dokumen A4)"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Cetak Semua Dokumen (11 Dokumen)</span>
            </button>
          )}
        </div>
      </div>

      {/* Critical Violation Alert: BAST vs Pembayaran */}
      {isBayarMendahuluiBast && (
        <div
          role="alert"
          className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#991B1B] flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h4 className="font-bold text-[#991B1B]">Pelanggaran Kritis Urutan Dokumen</h4>
            <p className="leading-relaxed">
              Tanggal BA Pembayaran (<strong className="num-tabular">{bayarDoc?.tanggal}</strong>) mendahului tanggal
              BAST (<strong className="num-tabular">{bastDoc?.tanggal}</strong>). Sesuai Surat Perjanjian Pasal 5 ayat
              (2), pembayaran terakhir hanya dilakukan setelah pekerjaan selesai 100% dan BAST ditandatangani. Silakan
              klik &quot;Sunting Tahapan&quot; untuk menyesuaikan tanggal dokumen.
            </p>
          </div>
        </div>
      )}

      {/* Quotation Number Warning Banner */}
      {isNomorPenawaranKosong && (
        <div
          role="status"
          className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-sm text-[#92400E] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          <span className="font-medium">
            <strong>Perhatian:</strong> Nomor surat penawaran dari penyedia belum diisi, sehingga Undangan Negosiasi
            belum final.
          </span>
        </div>
      )}

      {/* Legacy Data Warning Banner */}
      {isDataBelanjaLama && (
        <div
          role="status"
          className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-sm text-[#92400E] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Transaksi ini belum memiliki rincian nama pekerjaan, jenis belanja, atau uraian belanja lengkap (data
            transaksi lama). Menampilkan data bawaan dari nama kegiatan APBDes.
          </span>
        </div>
      )}

      {/* 4 Executive Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Pengadaan & Rekening */}
        <div className="pdw-card p-4 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-[#1B4D3E] pb-2 border-b border-slate-100">
            <Briefcase className="w-4 h-4" aria-hidden="true" />
            <h4 className="text-sm font-bold">Informasi Pengadaan</h4>
          </div>
          <div className="space-y-1">
            <div className="text-slate-600 text-xs">Tanggal Pengadaan</div>
            <div className="font-semibold text-slate-900 num-tabular">
              {formatTanggalIndonesia(transaksi.tanggal_pengadaan)}
            </div>
            <div className="text-xs text-[#15803D] capitalize">
              {namaHari(transaksi.tanggal_pengadaan)}, {tanggalHuruf(transaksi.tanggal_pengadaan)}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-1">
            <div className="text-slate-600 text-xs">Jenis &amp; Uraian Belanja</div>
            <div className="font-semibold text-slate-900">{jenisBelanjaTampil}</div>
            <div className="text-slate-700 truncate" title={uraianBelanjaTampil}>
              {uraianBelanjaTampil}
            </div>
            <div className="text-xs text-slate-600 num-tabular">Rekening: {transaksi.rekening_id}</div>
          </div>
        </div>

        {/* Card 2: Kegiatan APBDes */}
        <div className="pdw-card p-4 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-[#1B4D3E] pb-2 border-b border-slate-100">
            <Building className="w-4 h-4" aria-hidden="true" />
            <h4 className="text-sm font-bold">Kegiatan APBDes</h4>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900 line-clamp-2" title={kegiatan?.nama_kegiatan}>
              {kegiatan?.nama_kegiatan || '-'}
            </div>
            <div className="text-xs text-slate-600 num-tabular">
              Kode: {kegiatan?.kode_kegiatan || '-'}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-600 text-xs block">Pagu Kegiatan</span>
              <span className="font-bold text-slate-900 num-tabular text-sm">
                {formatRupiah(kegiatan?.pagu || 0)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-slate-600 text-xs block">Nilai Transaksi</span>
              <span className="font-bold text-[#15803D] num-tabular text-sm">
                {formatRupiah(totalNegosiasi)}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Penyedia Barang / Jasa */}
        <div className="pdw-card p-4 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-[#1B4D3E] pb-2 border-b border-slate-100">
            <Building className="w-4 h-4" aria-hidden="true" />
            <h4 className="text-sm font-bold">Penyedia Barang / Jasa</h4>
          </div>
          <div className="space-y-1">
            <div className="font-bold text-slate-900 truncate" title={penyedia?.perusahaan}>
              {penyedia?.perusahaan || (penyedia as any)?.nama_usaha || '-'}
            </div>
            <div className="text-xs text-slate-700">
              Pimpinan: <strong>{penyedia?.nama || (penyedia as any)?.nama_pimpinan || '-'}</strong>
            </div>
            <div className="text-xs text-slate-600 line-clamp-2" title={penyedia?.alamat_perusahaan}>
              {penyedia?.alamat_perusahaan || (penyedia as any)?.alamat || '-'}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-0.5 text-xs text-slate-600 num-tabular">
            <div>
              NPWP: <span className="text-slate-800 font-medium">{penyedia?.npwp || '-'}</span>
            </div>
            <div>
              Telepon:{' '}
              <span className="text-slate-800 font-medium">
                {penyedia?.no_telepon || (penyedia as any)?.telepon || '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Pejabat & Kontrak */}
        <div className="pdw-card p-4 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-[#1B4D3E] pb-2 border-b border-slate-100">
            <UserCheck className="w-4 h-4" aria-hidden="true" />
            <h4 className="text-sm font-bold">Pejabat &amp; Syarat Kontrak</h4>
          </div>
          <div className="space-y-1 text-xs text-slate-700">
            <div>
              PKA: <strong>{pka?.nama || '-'}</strong> ({pka?.jabatan || 'Kasi/Kaur'})
            </div>
            <div>
              Kepala Desa: <strong>{kepalaDesa?.nama || profilDesa.kepala_desa || '-'}</strong>
            </div>
            <div>
              Tim TPK: <strong>{tpk.length} Pejabat</strong> ({tpk.map((t) => t.pejabat.nama).join(', ')})
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-xs space-y-0.5 text-slate-600">
            {isPermintaanPenawaran && (
              <>
                <div>
                  Jangka Waktu:{' '}
                  <strong className="text-slate-900 num-tabular">
                    {transaksi.jangka_waktu_hari} Hari Kalender
                  </strong>
                </div>
                <div>
                  Denda:{' '}
                  <strong className="text-slate-900">
                    {transaksi.denda_mode === 'PERSEN'
                      ? `${transaksi.denda_nilai || 1}%`
                      : `${transaksi.denda_nilai || 1}/1000 (permil)`}{' '}
                    / Hari
                  </strong>
                </div>
                <div>
                  Estimasi Selesai:{' '}
                  <span className="text-slate-900 font-semibold num-tabular">{estimasiSelesai}</span>
                </div>
              </>
            )}
            <div className="truncate" title={transaksi.nomor_sk_tpk || '-'}>
              SK TPK: <span className="text-slate-800 num-tabular">{transaksi.nomor_sk_tpk || '-'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Rincian Item Barang / Jasa */}
      <div className="pdw-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="text-base font-bold text-slate-900">Rincian Barang &amp; Jasa Pengadaan</h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Perbandingan harga satuan penawaran dengan harga hasil negosiasi final.
            </p>
          </div>
          <span className="text-sm text-slate-700 font-semibold num-tabular shrink-0">
            {items.length} item barang / jasa
          </span>
        </div>

        {/* Tabel Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 font-bold text-xs uppercase tracking-wide text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-center w-12">No</th>
                <th className="px-4 py-3">Uraian &amp; Spesifikasi</th>
                <th className="px-4 py-3 text-center">Volume</th>
                <th className="px-4 py-3 text-right">Harga Penawaran</th>
                <th className="px-4 py-3 text-right">Harga Negosiasi</th>
                <th className="px-4 py-3 text-right">Subtotal Negosiasi</th>
                <th className="px-4 py-3 text-center">Jadwal Kirim</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((it, idx) => {
                const vol = Number(it.volume) || 0;
                const hrgSat = Number(it.harga_satuan) || Number((it as any).harga) || 0;
                const hrgNego = Number(it.harga_negosiasi) > 0 ? Number(it.harga_negosiasi) : hrgSat;
                const subtotal = vol * hrgNego;
                const mingguArr = it.minggu_kirim ? it.minggu_kirim.split(',').filter(Boolean) : [];

                return (
                  <tr key={it.id || idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 text-center text-slate-500 num-tabular">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{it.uraian || (it as any).uraian_barang}</p>
                      {it.spesifikasi && (
                        <p className="text-xs text-slate-600 mt-0.5">{it.spesifikasi}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-900 num-tabular whitespace-nowrap">
                      {vol} {it.satuan}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700 num-tabular whitespace-nowrap">
                      {formatRupiah(hrgSat)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#15803D] num-tabular whitespace-nowrap">
                      {formatRupiah(hrgNego)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 num-tabular whitespace-nowrap">
                      {formatRupiah(subtotal)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {mingguArr.length === 0 ? (
                        <span className="text-slate-500 text-xs">-</span>
                      ) : (
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          {mingguArr.map((w) => {
                            const roman = w === '1' ? 'I' : w === '2' ? 'II' : w === '3' ? 'III' : w === '4' ? 'IV' : 'V';
                            return (
                              <span
                                key={w}
                                className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0] font-semibold text-xs"
                              >
                                M-{roman}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Kartu Item Mobile */}
        <div className="md:hidden divide-y divide-slate-200">
          {items.map((it, idx) => {
            const vol = Number(it.volume) || 0;
            const hrgSat = Number(it.harga_satuan) || Number((it as any).harga) || 0;
            const hrgNego = Number(it.harga_negosiasi) > 0 ? Number(it.harga_negosiasi) : hrgSat;
            const subtotal = vol * hrgNego;
            const mingguArr = it.minggu_kirim ? it.minggu_kirim.split(',').filter(Boolean) : [];

            return (
              <div key={it.id || idx} className="p-4 space-y-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {idx + 1}. {it.uraian || (it as any).uraian_barang}
                  </p>
                  <span className="font-bold text-slate-900 num-tabular shrink-0">
                    {formatRupiah(subtotal)}
                  </span>
                </div>
                {it.spesifikasi && <p className="text-xs text-slate-600">{it.spesifikasi}</p>}
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs num-tabular">
                  <div>
                    <span className="text-slate-600 block">Volume</span>
                    <strong className="text-slate-900">
                      {vol} {it.satuan}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-600 block">Penawaran</span>
                    <strong className="text-slate-700">{formatRupiah(hrgSat)}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600 block">Negosiasi</span>
                    <strong className="text-[#15803D]">{formatRupiah(hrgNego)}</strong>
                  </div>
                </div>
                {mingguArr.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                    <span className="text-slate-600">Kirim:</span>
                    {mingguArr.map((w) => {
                      const roman = w === '1' ? 'I' : w === '2' ? 'II' : w === '3' ? 'III' : w === '4' ? 'IV' : 'V';
                      return (
                        <span
                          key={w}
                          className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0] font-semibold"
                        >
                          Minggu {roman}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Ringkasan Finansial & Terbilang */}
        <div className="p-5 bg-[#ECFDF5] border-t border-[#A7F3D0] flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-sm">
          <div>
            <span className="text-slate-700 text-xs block uppercase font-bold tracking-wide">
              Terbilang Nilai Transaksi
            </span>
            <p className="font-bold text-[#143E32] italic mt-1 max-w-xl">
              &quot;{terbilang(totalNegosiasi)}&quot;
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 sm:text-right">
            <div>
              <span className="text-slate-700 text-xs block">Total Penawaran</span>
              <span className="text-slate-900 font-semibold num-tabular">{formatRupiah(totalPenawaran)}</span>
            </div>
            <div>
              <span className="text-slate-700 text-xs block">Total Negosiasi</span>
              <span className="text-[#143E32] font-bold text-lg num-tabular">
                {formatRupiah(totalNegosiasi)}
              </span>
            </div>
            {selisihHemat > 0 && (
              <div className="sm:pl-4 sm:border-l sm:border-[#A7F3D0]">
                <span className="text-[#15803D] text-xs block font-bold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Hemat Anggaran
                </span>
                <span className="text-[#15803D] font-bold text-base num-tabular">
                  {formatRupiah(selisihHemat)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KARTU MASA PERJANJIAN & KETERKAITAN PENANGGALAN */}
      {isPermintaanPenawaran && (
        <div className="pdw-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#1B4D3E] text-white flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5 text-amber-300" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Masa Perjanjian &amp; Logika Penanggalan PBJ
                  </h3>
                  <StatusBadge tone="info" label={`${durasiKontrakHari} Hari Kalender`} />
                </div>
                <p className="text-sm text-slate-600 mt-0.5">
                  Pasal 4 Kontrak mengunci batas akhir pekerjaan. Seluruh 8 dokumen dihitung runtut berbasis hari kerja.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsRecalcConfirmOpen(true)}
              className="btn-primary shrink-0 self-start sm:self-auto"
              title="Hitung ulang seluruh 8 tanggal dokumen pengadaan mengikuti hari kerja dan masa kontrak"
            >
              <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span>Hitung Ulang 8 Penanggalan Otomatis</span>
            </button>
          </div>

          {/* 4 Pilar Timeline Kontrak */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200 text-sm">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-xs text-slate-600 font-medium block">Mulai Kontrak (Surat Perjanjian)</span>
              <span className="font-bold text-slate-900 block mt-1 num-tabular">
                {tglMulaiKontrak ? `${namaHari(tglMulaiKontrak)}, ${tanggalPanjang(tglMulaiKontrak)}` : '-'}
              </span>
              <span className="text-xs text-slate-600 block mt-0.5">Tahap #05 (Hari sama Negosiasi)</span>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-xs text-slate-600 font-medium block">Batas Selesai Kontrak (Pasal 4)</span>
              <span className="font-bold text-[#143E32] block mt-1 num-tabular">
                {estimasiSelesai !== '-' ? `${namaHari(estimasiSelesai)}, ${tanggalPanjang(estimasiSelesai)}` : '-'}
              </span>
              <span className="text-xs text-[#15803D] font-medium block mt-0.5">
                +{durasiKontrakHari} hari kalender dari SP
              </span>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-xs text-slate-600 font-medium block">Realisasi BAST (Tahap #07)</span>
              <span className="font-bold text-slate-900 block mt-1 num-tabular">
                {bastDoc?.tanggal ? `${namaHari(bastDoc.tanggal)}, ${tanggalPanjang(bastDoc.tanggal)}` : 'Belum Terisi'}
              </span>
              <span className="text-xs text-slate-600 block mt-0.5">Penyerahan fisik hasil pekerjaan</span>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-xs text-slate-600 font-medium block mb-1.5">Status Keterlambatan &amp; Denda</span>
              {isBastTerlambat ? (
                <div className="space-y-1">
                  <StatusBadge tone="danger" label={`Terlambat ${hariKeterlambatan} Hari`} />
                  <span className="text-xs text-[#B91C1C] font-semibold block num-tabular">
                    Denda: {formatRupiah(nominalDendaKeterlambatan)} ({dendaPermil}‰/hari)
                  </span>
                </div>
              ) : (
                <div className="space-y-1">
                  <StatusBadge tone="success" label="Tepat Waktu" />
                  <span className="text-xs text-[#15803D] font-medium block">
                    Bebas denda keterlambatan (Rp 0)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ALUR TAHAPAN & PROGRES DOKUMEN PBJ */}
      <div className="pdw-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#1B4D3E]" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">
                Alur Tahapan &amp; Kelengkapan Dokumen PBJ
              </h3>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              Periksa urutan nomor surat, tanggal tahapan, dan kelengkapan dokumen pengadaan.
            </p>
          </div>

          <span className="text-sm text-slate-600 num-tabular shrink-0">
            Total: <strong className="text-slate-900">{dokumen.length} Tahapan</strong>
          </span>
        </div>

        {/* Stepper Pipeline Cards */}
        <div className="space-y-3.5">
          {dokumen.map((doc, idx) => {
            const hasViolation = doc.isPelanggaranUrutan;
            const isCritical = Boolean(
              (doc as any).isCriticalViolation || (doc.jenis === 'BA_PEMBAYARAN_PKP' && doc.isPelanggaranUrutan)
            );
            const isWeekendDay = Boolean(
              (doc as any).isWeekend || namaHari(doc.tanggal) === 'Sabtu' || namaHari(doc.tanggal) === 'Minggu'
            );
            const isDocNomorPenawaranKosong =
              doc.jenis === 'SURAT_PENAWARAN_PENYEDIA' &&
              (!doc.nomor ||
                doc.nomor.includes('…') ||
                doc.nomor.startsWith('0008.1') ||
                doc.nomor.startsWith('01/PENY'));
            const romanStep = String(doc.urutan).padStart(2, '0');

            return (
              <div
                key={doc.id || doc.jenis}
                className={`p-4 rounded-xl border transition-all ${
                  isCritical
                    ? 'border-[#FECACA] bg-[#FEF2F2]/60 ring-1 ring-[#FECACA]'
                    : hasViolation
                    ? 'border-[#FDE68A] bg-[#FFFBEB]/60 ring-1 ring-[#FDE68A]'
                    : 'border-slate-200 bg-white hover:border-[#1B4D3E]/40'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  {/* Left: Step Info */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs num-tabular shrink-0 ${
                        isCritical
                          ? 'bg-[#B91C1C] text-white'
                          : hasViolation
                          ? 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
                          : 'bg-[#1B4D3E] text-white'
                      }`}
                    >
                      {romanStep}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-900 text-sm">{doc.nama}</h4>
                        {isCritical ? (
                          <StatusBadge tone="danger" label="Pelanggaran Kritis Urutan" />
                        ) : hasViolation ? (
                          <StatusBadge tone="warning" label="Perlu Perbaikan Tanggal" />
                        ) : (
                          <StatusBadge tone="success" label="Urutan Sesuai" />
                        )}

                        {isWeekendDay && (
                          <StatusBadge
                            tone="warning"
                            icon={<Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                            label={`Akhir Pekan (${namaHari(doc.tanggal)})`}
                          />
                        )}

                        {isDocNomorPenawaranKosong && (
                          <StatusBadge tone="warning" label="Nomor Penawaran Kosong" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700 num-tabular">
                        <div>
                          Nomor: <strong className="text-slate-900">{doc.nomor || '-'}</strong>
                        </div>
                        <div>
                          Tanggal: <strong className="text-slate-900">{doc.tanggal || '-'}</strong>
                          <span className="text-xs text-slate-600 ml-1.5">
                            ({namaHari(doc.tanggal)}, {tanggalHuruf(doc.tanggal)})
                          </span>
                        </div>
                      </div>

                      {/* Info Selisih Hari Kerja & Dasar Logika Alur */}
                      {isPermintaanPenawaran && jadwalStandar && (jadwalStandar.tahapan as any)[doc.jenis] && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          <span className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0] font-semibold">
                            Alur: {(jadwalStandar.tahapan as any)[doc.jenis].selisihLabel}
                          </span>
                          <span className="text-slate-600">
                            Dasar: {(jadwalStandar.tahapan as any)[doc.jenis].dasar}
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-slate-600">
                        {doc.keterangan} · Pihak: {doc.pihak}
                      </p>

                      {/* Warning texts */}
                      {isCritical && doc.pesanPelanggaran && (
                        <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B] font-semibold flex items-start gap-2 mt-1">
                          <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{doc.pesanPelanggaran}</span>
                        </div>
                      )}
                      {!isCritical && hasViolation && doc.pesanPelanggaran && (
                        <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] font-medium flex items-start gap-2 mt-1">
                          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{doc.pesanPelanggaran}</span>
                        </div>
                      )}
                      {doc.jenis === 'SURAT_PENAWARAN_PENYEDIA' && isDocNomorPenawaranKosong && (
                        <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] font-medium flex items-start gap-2 mt-1">
                          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Nomor surat penawaran belum diisi operator. Klik &quot;Sunting Tahapan&quot; untuk mengisi
                            nomor surat penawaran dari penyedia.
                          </span>
                        </div>
                      )}
                      {doc.jenis === 'UNDANGAN_NEGOSIASI' && isNomorPenawaranKosong && (
                        <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] font-medium flex items-start gap-2 mt-1">
                          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>Nomor surat penawaran belum diisi, Undangan Negosiasi belum final.</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditDoc(doc, idx)}
                      aria-label={`Sunting nomor dan tanggal tahapan ${doc.nama}`}
                      title="Sunting nomor dan tanggal tahapan"
                      className="btn-secondary min-h-[44px] sm:min-h-[38px] text-xs px-3"
                    >
                      <Edit3 className="w-4 h-4 text-slate-600" aria-hidden="true" />
                      <span>Sunting Tahapan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (doc.jenis === 'SURAT_PEMBELIAN_LANGSUNG' || doc.jenis === 'BA_NEGOSIASI_PL') {
                          setActivePlPrint(doc.jenis as 'SURAT_PEMBELIAN_LANGSUNG' | 'BA_NEGOSIASI_PL');
                        } else {
                          setActivePpPrint(doc.jenis as DokumenPpType);
                        }
                      }}
                      aria-label={`Cetak dokumen ${doc.nama}`}
                      title="Pratinjau dan cetak dokumen"
                      className="btn-primary min-h-[44px] sm:min-h-[38px] text-xs px-3"
                    >
                      <Printer className="w-4 h-4" aria-hidden="true" />
                      <span>Cetak Dokumen</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL SUNTING DOKUMEN TAHAPAN */}
      {editingDoc && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center z-50 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-edit-doc-title"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
              <div className="min-w-0 pr-3">
                <h4 id="modal-edit-doc-title" className="text-base font-bold text-slate-900 truncate">
                  Sunting Dokumen: {editingDoc.nama}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Tahapan ke-{editingDoc.urutan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                disabled={isSavingDoc}
                aria-label="Tutup dialog sunting tahapan"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDocChanges} className="p-5 space-y-4 text-sm overflow-y-auto flex-1">
              {/* Nomor Dokumen */}
              <div>
                <label htmlFor="doc-edit-nomor" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Nomor Dokumen <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="doc-edit-nomor"
                  type="text"
                  required
                  value={editingDoc.nomor}
                  onChange={(e) => setEditingDoc({ ...editingDoc, nomor: e.target.value })}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] font-bold text-slate-900 num-tabular bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                />
              </div>

              {/* Tanggal Dokumen */}
              <div>
                <label htmlFor="doc-edit-tanggal" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Tanggal Dokumen <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="doc-edit-tanggal"
                  type="date"
                  required
                  value={ddMmYyyyToIso(editingDoc.tanggal)}
                  onChange={(e) =>
                    setEditingDoc({ ...editingDoc, tanggal: isoToDdMmYyyy(e.target.value) })
                  }
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-slate-900 num-tabular bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                />

                <div className="mt-1.5 space-y-1.5">
                  <span className="text-xs text-[#15803D] font-semibold block capitalize">
                    {namaHari(editingDoc.tanggal)}, {tanggalHuruf(editingDoc.tanggal)}
                  </span>

                  {/* Weekend warning */}
                  {(namaHari(editingDoc.tanggal) === 'Sabtu' || namaHari(editingDoc.tanggal) === 'Minggu') && (
                    <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[#92400E] text-xs flex items-start gap-2">
                      <Clock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Tanggal ini ({editingDoc.tanggal}) jatuh pada hari {namaHari(editingDoc.tanggal)} (akhir pekan).
                      </span>
                    </div>
                  )}

                  {/* Critical violation for BA Pembayaran vs BAST */}
                  {editingDoc.jenis === 'BA_PEMBAYARAN_PKP' &&
                  (editingDoc.bastTanggal || editingDoc.prevTanggal) &&
                  isTanggalLebihLampau(editingDoc.tanggal, editingDoc.bastTanggal || editingDoc.prevTanggal) ? (
                    <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[#991B1B] text-xs flex items-start gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Pelanggaran Kritis: Tanggal BA Pembayaran ({editingDoc.tanggal}) tidak boleh mendahului tanggal
                        BAST ({editingDoc.bastTanggal || editingDoc.prevTanggal}).
                      </span>
                    </div>
                  ) : editingDoc.jenis === 'BAST_HP' &&
                    editingDoc.bayarTanggal &&
                    isTanggalLebihLampau(editingDoc.bayarTanggal, editingDoc.tanggal) ? (
                    <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[#991B1B] text-xs flex items-start gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Pelanggaran Kritis: Tanggal BAST ({editingDoc.tanggal}) tidak boleh lebih lambat dari tanggal BA
                        Pembayaran ({editingDoc.bayarTanggal}).
                      </span>
                    </div>
                  ) : isEditingDocViolating && editingDoc.prevTanggal ? (
                    <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[#92400E] text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Tanggal ini ({editingDoc.tanggal}) lebih awal dari tahapan sebelumnya ({editingDoc.prevNama},{' '}
                        {editingDoc.prevTanggal}).
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Input Nomor Surat Penawaran Penyedia Context */}
              {editingDoc.jenis === 'SURAT_PENAWARAN_PENYEDIA' && (
                <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl space-y-1 text-xs">
                  <span className="font-bold text-[#92400E] block">Nomor Surat Penawaran dari Penyedia</span>
                  <p className="text-[#92400E] leading-relaxed">
                    Masukkan nomor surat resmi dari penyedia/toko (contoh: 01/CV-MUL/X/2026). Jika belum diisi, dokumen
                    dicetak dengan garis titik-titik (…../…../{editingDoc.tanggal.split('/')[2] || '2026'}).
                  </p>
                </div>
              )}

              {/* Data Tambahan Spesifik per Dokumen */}
              {editingDoc.jenis === 'UNDANGAN_NEGOSIASI' && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <span className="font-bold text-slate-900 block text-xs uppercase tracking-wide">
                    Jadwal Pertemuan Klarifikasi &amp; Negosiasi
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="doc-waktu-nego" className="block text-xs font-semibold text-slate-700 mb-1">
                        Waktu Negosiasi
                      </label>
                      <input
                        id="doc-waktu-nego"
                        type="text"
                        value={editingDoc.dataObj.waktu_pertemuan || '09:00 WIB'}
                        onChange={(e) =>
                          setEditingDoc({
                            ...editingDoc,
                            dataObj: { ...editingDoc.dataObj, waktu_pertemuan: e.target.value },
                          })
                        }
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="doc-tempat-nego" className="block text-xs font-semibold text-slate-700 mb-1">
                        Tempat Pertemuan
                      </label>
                      <input
                        id="doc-tempat-nego"
                        type="text"
                        value={editingDoc.dataObj.tempat_pertemuan || 'Kantor Desa Poncol'}
                        onChange={(e) =>
                          setEditingDoc({
                            ...editingDoc,
                            dataObj: { ...editingDoc.dataObj, tempat_pertemuan: e.target.value },
                          })
                        }
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {editingDoc.jenis === 'SURAT_PERJANJIAN' && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <span className="font-bold text-slate-900 block text-xs uppercase tracking-wide">
                    Rekening Bank Pembayaran Penyedia (Pasal 5)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="doc-nama-bank" className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Bank
                      </label>
                      <input
                        id="doc-nama-bank"
                        type="text"
                        value={editingDoc.dataObj.nama_bank || 'Bank Jatim'}
                        onChange={(e) =>
                          setEditingDoc({
                            ...editingDoc,
                            dataObj: { ...editingDoc.dataObj, nama_bank: e.target.value },
                          })
                        }
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="doc-no-rek" className="block text-xs font-semibold text-slate-700 mb-1">
                        Nomor Rekening
                      </label>
                      <input
                        id="doc-no-rek"
                        type="text"
                        value={editingDoc.dataObj.nomor_rekening || '0123456789'}
                        onChange={(e) =>
                          setEditingDoc({
                            ...editingDoc,
                            dataObj: { ...editingDoc.dataObj, nomor_rekening: e.target.value },
                          })
                        }
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm num-tabular bg-white text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Opsi Sinkronisasi Otomatis Dokumen Berikutnya */}
              {isPermintaanPenawaran && (
                <label className="flex items-start gap-2.5 p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl cursor-pointer text-[#143E32]">
                  <input
                    type="checkbox"
                    checked={autoCascadeNext}
                    onChange={(e) => setAutoCascadeNext(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#1B4D3E] rounded border-slate-300 shrink-0"
                  />
                  <div className="space-y-0.5">
                    <span className="font-bold text-sm block">
                      Otomatis sesuaikan tanggal dokumen berikutnya
                    </span>
                    <span className="text-xs text-[#15803D] leading-relaxed block">
                      Menghitung ulang tanggal tahapan sesudahnya berdasarkan hari kerja &amp; masa kontrak (
                      {durasiKontrakHari} hari kalender) agar bebas denda.
                    </span>
                  </div>
                </label>
              )}

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  disabled={isSavingDoc}
                  className="btn-secondary"
                >
                  Batal
                </button>
                <button type="submit" disabled={isSavingDoc} className="btn-primary">
                  {isSavingDoc ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" aria-hidden="true" />
                      <span>Simpan Perubahan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Hitung Ulang 8 Penanggalan Otomatis */}
      <ConfirmDialog
        open={isRecalcConfirmOpen}
        title="Hitung Ulang 8 Penanggalan Otomatis?"
        description={`Seluruh 8 tanggal dokumen pengadaan akan disusun ulang secara berurutan mengikuti hari kerja dan masa kontrak (${durasiKontrakHari} hari kalender) agar tepat waktu dan bebas denda keterlambatan.`}
        itemName={`${transaksi.id} — ${namaPekerjaanTampil}`}
        confirmLabel="Ya, Hitung Ulang"
        cancelLabel="Batal"
        variant="warning"
        isLoading={isRecalculating}
        onCancel={() => setIsRecalcConfirmOpen(false)}
        onConfirm={() => {
          void executeRecalculateSmartCascade();
        }}
      />

      {/* Modal Cetak Dokumen Pembelian Langsung (Lazy-loaded, Isi Dokumen Tidak Diubah) */}
      {activePlPrint && (
        <Suspense fallback={null}>
          <PembelianLangsungPrintModal
            isOpen={true}
            transaksiId={transaksi.id}
            onClose={() => setActivePlPrint(null)}
            documentType={activePlPrint}
            transaksi={transaksi}
            items={items}
            kegiatan={kegiatan}
            penyedia={penyedia}
            pka={pka}
            desa={data.desa || profilDesa}
            nomorDokumenMap={dokumen.reduce((acc, curr) => ({ ...acc, [curr.jenis]: curr.nomor }), {})}
            tanggalDokumenMap={dokumen.reduce((acc, curr) => ({ ...acc, [curr.jenis]: curr.tanggal }), {})}
            dataTambahanMap={dokumen.reduce((acc, curr) => ({ ...acc, ...curr.dataObj }), {})}
          />
        </Suspense>
      )}

      {/* Modal Cetak Dokumen Permintaan Penawaran (Lazy-loaded, Isi Dokumen Tidak Diubah) */}
      {activePpPrint && (
        <Suspense fallback={null}>
          <PermintaanPenawaranPrintModal
            isOpen={true}
            transaksiId={transaksi.id}
            onClose={() => setActivePpPrint(null)}
            documentType={activePpPrint}
            transaksi={transaksi}
            items={items}
            tpk={tpk}
            kegiatan={kegiatan}
            penyedia={penyedia}
            pka={pka}
            kepalaDesa={kepalaDesa}
            desa={data.desa || profilDesa}
            nomorDokumenMap={dokumen.reduce((acc, curr) => ({ ...acc, [curr.jenis]: curr.nomor }), {})}
            tanggalDokumenMap={dokumen.reduce((acc, curr) => ({ ...acc, [curr.jenis]: curr.tanggal }), {})}
            dataTambahanMap={dokumen.reduce((acc, curr) => ({ ...acc, ...curr.dataObj }), {})}
          />
        </Suspense>
      )}
    </div>
  );
};

