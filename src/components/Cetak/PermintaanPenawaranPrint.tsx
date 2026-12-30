/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect } from 'react';
import {
  Transaksi,
  TransaksiItem,
  ProfilDesa,
  Desa,
  Kegiatan,
  Penyedia,
  Pejabat,
} from '../../types/pbj';
import { spreadsheetService } from '../../services/spreadsheet';
import {
  formatRupiah,
  formatRibuan,
  namaHari,
  tanggalHuruf,
  tanggalPanjang,
  terbilang,
  formatTanggalIndonesia,
  tambahHari,
  tgl,
  hariTanggalHuruf,
  rp,
  rujukAyat,
  bungkusKataPanjang,
  kalimatPembuka,
  renderDaftar,
  renderAyat,
  lintDokumen,
} from '../../utils/formatters';
import { Printer, X, FileText, CheckCircle2, AlertTriangle } from 'lucide-react';
import { printOrSavePdf } from '../../utils/printHelper';
import { KopSurat } from './KopSurat';

export type DokumenPpType =
  | 'SEMUA'
  | 'SURAT_PERMINTAAN_PENAWARAN'
  | 'LAMPIRAN_PERMINTAAN_PENAWARAN'
  | 'SURAT_PENAWARAN_PENYEDIA'
  | 'LAMPIRAN_PENAWARAN_RAB'
  | 'SURAT_PERNYATAAN_KEBENARAN'
  | 'UNDANGAN_NEGOSIASI'
  | 'BA_NEGOSIASI_PP'
  | 'SURAT_PERJANJIAN'
  | 'BA_PEMERIKSAAN_PHP'
  | 'BAST_HP'
  | 'BA_PEMBAYARAN_PKP';

export interface PermintaanPenawaranPrintModalProps {
  isOpen?: boolean;
  onClose: () => void;
  documentType?: DokumenPpType;
  transaksi?: Transaksi;
  items?: TransaksiItem[];
  tpk?: Array<{ pejabat: Pejabat; peran_tpk: 'KETUA' | 'SEKRETARIS' | 'ANGGOTA' }>;
  kegiatan?: Kegiatan | null;
  penyedia?: Penyedia | null;
  pka?: Pejabat | null;
  kepalaDesa?: Pejabat | null;
  desa?: Desa | ProfilDesa | null;
  nomorDokumenMap?: Record<string, string>;
  tanggalDokumenMap?: Record<string, string>;
  dataTambahanMap?: Record<string, any>;
  transaksiId?: string;
  profilDesa?: ProfilDesa;
}

const BULAN_NAMA = [
  '',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const getNamaBulanFromDdMmYyyy = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.includes('/') ? dateStr.split('/') : dateStr.split('-');
  if (parts.length === 3) {
    const idx = dateStr.includes('/') ? parseInt(parts[1], 10) : parseInt(parts[1], 10);
    return BULAN_NAMA[idx] || '';
  }
  return '';
};

export const PermintaanPenawaranPrintModal: React.FC<PermintaanPenawaranPrintModalProps> = ({
  isOpen = true,
  onClose,
  documentType = 'SEMUA',
  transaksi: initialTransaksi,
  items: initialItems,
  tpk: initialTpk,
  kegiatan: initialKegiatan,
  penyedia: initialPenyedia,
  pka: initialPka,
  kepalaDesa: initialKepalaDesa,
  desa: initialDesa,
  nomorDokumenMap: initialNomorMap = {},
  tanggalDokumenMap: initialTanggalMap = {},
  dataTambahanMap: initialDataTambahanMap = {},
  transaksiId,
  profilDesa,
}) => {
  const printAreaRef = useRef<HTMLDivElement>(null);
  const [selectedDoc, setSelectedDoc] = useState<DokumenPpType>(documentType);

  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [loadedDetail, setLoadedDetail] = useState<any | null>(null);
  const [loadedForId, setLoadedForId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDoc(documentType);
  }, [documentType]);

  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [printSuccessToast, setPrintSuccessToast] = useState(false);
  const [printStatus, setPrintStatus] = useState<string | null>(null);

  const hasInitialNomor = Object.keys(initialNomorMap).length > 0;
  const hasInitialTanggal = Object.keys(initialTanggalMap).length > 0;

  useEffect(() => {
    const needsDetailLoad =
      Boolean(transaksiId) &&
      loadedForId !== transaksiId &&
      (!initialPenyedia ||
        !initialKegiatan ||
        !initialPka ||
        !initialKepalaDesa ||
        !initialTpk ||
        initialTpk.length === 0 ||
        !hasInitialNomor ||
        !hasInitialTanggal ||
        !initialItems ||
        initialItems.length === 0 ||
        !initialTransaksi?.nomor_urut);

    if (!needsDetailLoad || !transaksiId) return;

    let cancelled = false;
    setIsLoadingDetail(true);
    spreadsheetService
      .getTransaksiDetail(transaksiId)
      .then((detail) => {
        if (!cancelled) {
          setLoadedDetail(detail);
          setLoadedForId(transaksiId);
        }
      })
      .catch((err) => {
        console.error('Gagal memuat detail transaksi:', err);
        if (!cancelled) {
          setLoadedForId(transaksiId);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingDetail(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    transaksiId,
    loadedForId,
    initialItems,
    initialTransaksi,
    initialPenyedia,
    initialKegiatan,
    initialPka,
    initialKepalaDesa,
    initialTpk,
    hasInitialNomor,
    hasInitialTanggal,
  ]);

  const activeTx: Transaksi = loadedDetail?.transaksi || initialTransaksi;
  const activeItems: TransaksiItem[] = (initialItems && initialItems.length > 0)
    ? initialItems
    : (loadedDetail?.items || []);
  const activeTpk: Array<{ pejabat: Pejabat; peran_tpk: 'KETUA' | 'SEKRETARIS' | 'ANGGOTA' }> =
    (initialTpk && initialTpk.length > 0) ? initialTpk : (loadedDetail?.tpk || []);
  const activeKegiatan = initialKegiatan !== undefined && initialKegiatan !== null ? initialKegiatan : loadedDetail?.kegiatan;
  const activePenyedia = initialPenyedia !== undefined && initialPenyedia !== null ? initialPenyedia : loadedDetail?.penyedia;
  const activePka = initialPka !== undefined && initialPka !== null ? initialPka : loadedDetail?.pka;
  const activeKepalaDesa = initialKepalaDesa !== undefined && initialKepalaDesa !== null ? initialKepalaDesa : loadedDetail?.kepalaDesa;
  const activeDesa = initialDesa !== undefined && initialDesa !== null ? initialDesa : (loadedDetail?.desa || profilDesa);

  // Document numbers and dates
  const nomorUrutVal = activeTx?.nomor_urut || (activeTx as any)?.urutan || (initialTransaksi as any)?.nomor_urut || 1;
  const urutStr = String(nomorUrutVal).padStart(3, '0');

  const handlePrint = async () => {
    setIsProcessingPdf(true);
    setPrintStatus(null);
    setPrintSuccessToast(false);
    try {
      const areaEl = document.getElementById('printable-area');
      if (areaEl) {
        const lintRes = lintDokumen(areaEl.innerHTML);
        if (!lintRes.valid) {
          console.warn('[LINT DOKUMEN]: Ditemukan catatan tata naskah:', lintRes.temuan);
        }
      }
      const docTitle = `PANDAWA_Permintaan_Penawaran_${urutStr}`;
      await printOrSavePdf({
        elementId: 'printable-area',
        documentTitle: docTitle,
        onComplete: () => {
          setIsProcessingPdf(false);
          setPrintSuccessToast(true);
          setTimeout(() => setPrintSuccessToast(false), 5000);
        },
        onError: (err) => {
          setIsProcessingPdf(false);
          setPrintStatus('Terjadi kendala saat memproses PDF: ' + (err?.message || 'Silakan ulangi'));
        },
      });
    } catch (err: any) {
      setIsProcessingPdf(false);
      setPrintStatus('Terjadi kendala: ' + (err?.message || 'Gagal'));
    }
  };

  if (!isOpen) return null;

  // Fallback maps
  const nomorDokumenMap = {
    ...(loadedDetail?.dokumen
      ? loadedDetail.dokumen.reduce((acc: any, curr: any) => ({ ...acc, [curr.jenis]: curr.nomor }), {})
      : {}),
    ...initialNomorMap,
  };

  const tanggalDokumenMap = {
    ...(loadedDetail?.dokumen
      ? loadedDetail.dokumen.reduce((acc: any, curr: any) => ({ ...acc, [curr.jenis]: curr.tanggal }), {})
      : {}),
    ...initialTanggalMap,
  };

  const dataTambahanMap = {
    ...(loadedDetail?.dokumen
      ? loadedDetail.dokumen.reduce((acc: any, curr: any) => ({ ...acc, ...curr.dataObj }), {})
      : {}),
    ...initialDataTambahanMap,
  };

  if (isLoadingDetail) {
    return (
      <div className="fixed inset-0 bg-neutral-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl p-6 shadow-xl flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-neutral-800">Menyiapkan dokumen cetak Permintaan Penawaran...</span>
        </div>
      </div>
    );
  }

  if (!activeTx) {
    return (
      <div className="fixed inset-0 bg-neutral-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl p-6 shadow-xl max-w-md w-full space-y-4">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h4 className="font-bold text-sm">Gagal Menyiapkan Dokumen</h4>
          </div>
          <p className="text-xs text-neutral-600 leading-relaxed">
            Data transaksi #{transaksiId} tidak ditemukan di database. Pastikan transaksi telah dibuat atau pilih dari daftar.
          </p>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-900 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Profile data resolution
  const namaDesa = (activeDesa as any)?.nama || (activeDesa as any)?.nama_desa || 'Poncol';
  const kecamatan = (activeDesa as any)?.kecamatan || 'Poncol';
  const kabupaten = (activeDesa as any)?.kabupaten || 'Magetan';
  const alamatKop = (activeDesa as any)?.alamat_kop || (activeDesa as any)?.alamat || 'Jl. Slamet Riyadi, Poncol Poncol Magetan';
  const emailDesa = (activeDesa as any)?.email || 'pemdesponcol@gmail.com';
  const websiteDesa = (activeDesa as any)?.website || 'https://poncol.magetan.go.id/';
  const logoUrl = (activeDesa as any)?.logo_url || (activeDesa as any)?.logo || 'https://res.cloudinary.com/maswardi/image/upload/v1772681855/magetan_u0plbg.png';
  const kodeKlasifikasi = (activeDesa as any)?.kode_klasifikasi || '403.401.02';
  const tempatSurat = (activeDesa as any)?.tempat_surat || (profilDesa as any)?.tempat_surat || 'Poncol';

  // Vendor resolution (tanpa fallback dummy agar selalu sesuai data transaksi)
  const namaPimpinan = activePenyedia?.nama || (activePenyedia as any)?.nama_pimpinan || '-';
  const jabatanPimpinan = activePenyedia?.jabatan || (activePenyedia as any)?.jabatan_pimpinan || 'Direktur/Pimpinan/Pemilik';
  const namaUsaha = activePenyedia?.perusahaan || (activePenyedia as any)?.nama_usaha || '-';
  const alamatUsaha = activePenyedia?.alamat_perusahaan || (activePenyedia as any)?.alamat || '-';
  const npwpUsaha = (activePenyedia as any)?.npwp || '-';
  const teleponUsaha = (activePenyedia as any)?.telepon || (activePenyedia as any)?.no_telepon || (activePenyedia as any)?.telepon_perusahaan || '-';
  const izinUsaha = (activePenyedia as any)?.no_izin_usaha || (activePenyedia as any)?.siup || '-';
  const kotaPenyedia = (activePenyedia as any)?.kota_penyedia || (activeDesa as any)?.kabupaten || '-';

  // Officials resolution
  const namaPka = activePka?.nama || '-';
  const jabatanPka = activePka?.jabatan || 'PKA';
  const namaKepalaDesa = activeKepalaDesa?.nama || '-';

  const ketuaTpkObj = activeTpk.find((t) => String(t.peran_tpk).toUpperCase() === 'KETUA')?.pejabat;
  const sekretarisTpkObj = activeTpk.find((t) => String(t.peran_tpk).toUpperCase() === 'SEKRETARIS')?.pejabat;
  const anggotaTpkObjs = activeTpk.filter((t) => String(t.peran_tpk).toUpperCase() === 'ANGGOTA').map((t) => t.pejabat);

  const namaKetuaTpk = ketuaTpkObj?.nama || '-';
  const namaSekretarisTpk = sekretarisTpkObj?.nama || '-';
  const namaAnggotaTpk1 = anggotaTpkObjs[0]?.nama || '-';
  const namaAnggotaTpk2 = anggotaTpkObjs[1]?.nama || '';

  // Daftar anggota TPK untuk blok tanda tangan
  const tpkMemberList: Array<{ no: number; label: string; nama: string }> = [];
  if (activeTpk && activeTpk.length > 0) {
    const ketua = activeTpk.find((t) => String(t.peran_tpk).toUpperCase() === 'KETUA');
    if (ketua) {
      tpkMemberList.push({
        no: tpkMemberList.length + 1,
        label: 'Ketua TPK',
        nama: ketua.pejabat?.nama || '-',
      });
    }
    const sekretaris = activeTpk.find((t) => String(t.peran_tpk).toUpperCase() === 'SEKRETARIS');
    if (sekretaris) {
      tpkMemberList.push({
        no: tpkMemberList.length + 1,
        label: 'Sekretaris TPK',
        nama: sekretaris.pejabat?.nama || '-',
      });
    }
    const anggotas = activeTpk.filter((t) => String(t.peran_tpk).toUpperCase() === 'ANGGOTA');
    anggotas.forEach((a) => {
      tpkMemberList.push({
        no: tpkMemberList.length + 1,
        label: 'Anggota TPK',
        nama: a.pejabat?.nama || '-',
      });
    });
  }

  // Fallback jika activeTpk kosong (gunakan placeholder kosong, bukan nama dummy)
  if (tpkMemberList.length === 0) {
    tpkMemberList.push(
      { no: 1, label: 'Ketua TPK', nama: namaKetuaTpk },
      { no: 2, label: 'Sekretaris TPK', nama: namaSekretarisTpk },
      { no: 3, label: 'Anggota TPK', nama: namaAnggotaTpk1 }
    );
  }

  // Activity & 3 Expense Fields: bersihkan tag (dipilih) dan typo JalanLingkungan
  const rawNamaPekerjaan = activeTx.nama_pekerjaan || activeKegiatan?.nama_kegiatan || '';
  const namaPekerjaan = rawNamaPekerjaan
    ? rawNamaPekerjaan
        .replace(/\(dipilih\)/gi, '')
        .replace(/JalanLingkungan/g, 'Jalan Lingkungan')
        .replace(/\s+/g, ' ')
        .trim()
    : 'Pembangunan Sarana dan Prasarana Lingkungan Pemukiman Masyarakat Desa';
  const jenisBelanja = (activeTx as any).jenis_belanja || 'Belanja Modal';
  const uraianBelanja = (activeTx as any).uraian_belanja || activeTx.uraian_jenis_belanja || 'Belanja Modal Bahan Baku';

  // Timing & Penalties (Section 4g)
  const jangkaWaktuHari = activeTx.jangka_waktu_hari || 15;
  const batasPutusHari = (activeTx as any).batas_putus_hari || 15;
  const nomorSkTpk = activeTx.nomor_sk_tpk || '188.4/01/KEP/403.401.02/2026';
  const tanggalSkTpk = activeTx.tanggal_sk_tpk || '02/01/2026';

  // Extract year strictly from transaction date or settings
  let tahunTx = String(new Date().getFullYear());
  if (activeTx?.tanggal_pengadaan) {
    const rawParts = activeTx.tanggal_pengadaan.includes('/')
      ? activeTx.tanggal_pengadaan.split('/')
      : activeTx.tanggal_pengadaan.split('-');
    if (rawParts.length === 3) {
      tahunTx = rawParts[2].length === 4 ? rawParts[2] : rawParts[0];
    }
  } else if (activeTx?.tahun) {
    tahunTx = String(activeTx.tahun);
  }

  // Calculations
  let totalPenawaran = 0;
  let totalNegosiasi = 0;
  const calculatedItems = activeItems.map((it) => {
    const vol = Number(it.volume) || 0;
    const hrgSat = Number(it.harga_satuan) || Number((it as any).harga) || 0;
    const hrgNego = Number(it.harga_negosiasi) > 0 ? Number(it.harga_negosiasi) : hrgSat;
    const jmlPenawaran = vol * hrgSat;
    const jmlNegosiasi = vol * hrgNego;
    totalPenawaran += jmlPenawaran;
    totalNegosiasi += jmlNegosiasi;
    const mingguKirim = it.minggu_kirim ? it.minggu_kirim.split(',').filter(Boolean) : [];
    return {
      ...it,
      vol,
      hrgSat,
      hrgNego,
      jmlPenawaran,
      jmlNegosiasi,
      mingguKirim,
    };
  });

  // Denda calculation following settings (Section 4g & Pasal 9: 1%)
  const dendaNilai: number = Number((activeTx as any).denda_nilai) || 1;
  const nominalDenda = Math.round(totalNegosiasi * (dendaNilai / 100));

  // Document dates (strictly staged)
  const docDates: Record<string, string> = {
    SURAT_PERMINTAAN_PENAWARAN: tanggalDokumenMap['SURAT_PERMINTAAN_PENAWARAN'] || activeTx.tanggal_pengadaan || `19/10/${tahunTx}`,
    SURAT_PENAWARAN_PENYEDIA: tanggalDokumenMap['SURAT_PENAWARAN_PENYEDIA'] || `20/10/${tahunTx}`,
    UNDANGAN_NEGOSIASI: tanggalDokumenMap['UNDANGAN_NEGOSIASI'] || `21/10/${tahunTx}`,
    BA_NEGOSIASI_PP: tanggalDokumenMap['BA_NEGOSIASI_PP'] || `22/10/${tahunTx}`,
    SURAT_PERJANJIAN: tanggalDokumenMap['SURAT_PERJANJIAN'] || `22/10/${tahunTx}`,
    BA_PEMERIKSAAN_PHP: tanggalDokumenMap['BA_PEMERIKSAAN_PHP'] || `06/11/${tahunTx}`,
    BAST_HP: tanggalDokumenMap['BAST_HP'] || `07/11/${tahunTx}`,
    BA_PEMBAYARAN_PKP: tanggalDokumenMap['BA_PEMBAYARAN_PKP'] || `08/11/${tahunTx}`,
  };

  // Vendor Quotation Number: Manual input from operator (Section 2b)
  const nomorPenawaranManual =
    (dataTambahanMap?.['SURAT_PENAWARAN_PENYEDIA'] as any)?.nomor_surat_penawaran ||
    nomorDokumenMap['SURAT_PENAWARAN_PENYEDIA'];

  const hasValidNomorPenawaran = Boolean(
    nomorPenawaranManual &&
    nomorPenawaranManual.trim() !== '' &&
    !nomorPenawaranManual.includes('undefined') &&
    !nomorPenawaranManual.startsWith('0008.1') &&
    !nomorPenawaranManual.startsWith('01/PENY')
  );

  const nomorPenawaranDisplay = hasValidNomorPenawaran
    ? nomorPenawaranManual.trim()
    : `…../…../${tahunTx}`;

  const docNumbers: Record<string, string> = {
    SURAT_PERMINTAAN_PENAWARAN: nomorDokumenMap['SURAT_PERMINTAAN_PENAWARAN'] || `${urutStr}/PP-PK/${kodeKlasifikasi}/${tahunTx}`,
    SURAT_PENAWARAN_PENYEDIA: nomorPenawaranDisplay,
    UNDANGAN_NEGOSIASI: nomorDokumenMap['UNDANGAN_NEGOSIASI'] || `${urutStr}/Udg-PK/${kodeKlasifikasi}/${tahunTx}`,
    BA_NEGOSIASI_PP: nomorDokumenMap['BA_NEGOSIASI_PP'] || `${urutStr}/BA-NH/PKA/${tahunTx}`,
    SURAT_PERJANJIAN: nomorDokumenMap['SURAT_PERJANJIAN'] || `${urutStr}/SP-PKA/${kodeKlasifikasi}/${tahunTx}`,
    BA_PEMERIKSAAN_PHP: nomorDokumenMap['BA_PEMERIKSAAN_PHP'] || `${urutStr}/BA-PHP/${kodeKlasifikasi}/${tahunTx}`,
    BAST_HP: nomorDokumenMap['BAST_HP'] || `${urutStr}/BAST-HP/${kodeKlasifikasi}/${tahunTx}`,
    BA_PEMBAYARAN_PKP: nomorDokumenMap['BA_PEMBAYARAN_PKP'] || `${urutStr}/BA-PKP/${kodeKlasifikasi}/${tahunTx}`,
  };

  const tglMulai = docDates.SURAT_PERJANJIAN;
  const tglSelesai = tambahHari(tglMulai, jangkaWaktuHari);

  // Common Header Kop Component
  const renderKopSurat = () => (
    <KopSurat
      namaDesa={namaDesa}
      kecamatan={kecamatan}
      kabupaten={kabupaten}
      alamatKop={alamatKop}
      emailDesa={emailDesa}
      websiteDesa={websiteDesa}
      logoUrl={logoUrl}
    />
  );

  // Kop Penyedia (Letterhead from Vendor)
  const renderKopPenyedia = () => (
    <div className="pb-3 border-b-2 border-black mb-5 text-center font-['Arial',sans-serif]">
      <h2 className="text-[14pt] font-black uppercase tracking-wider text-black">
        {namaUsaha}
      </h2>
      <p className="text-[9pt] font-semibold text-black mt-0.5">
        Penyedia Pengadaan Barang dan Jasa Pemerintah Desa
      </p>
      <p className="text-[8.5pt] text-neutral-800 mt-0.5">
        Alamat: {alamatUsaha} | Telp: {teleponUsaha}
      </p>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-neutral-900/80 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-hidden animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-neutral-300 w-full max-w-5xl h-[95vh] flex flex-col overflow-hidden">
        {/* Top Modal Navigation Header */}
        <div className="px-6 py-3.5 bg-white border-b border-neutral-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-50 text-emerald-800 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                Pratinjau Cetak PDF: Permintaan Penawaran (11 Dokumen Baku)
              </h3>
              <p className="text-[11px] text-neutral-500">
                Nomor Urut #{urutStr} · {namaPekerjaan}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isProcessingPdf}
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B4D3E] hover:bg-[#143e32] text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {isProcessingPdf ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  <span>Memproses PDF...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-xl transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Warning Notification if Vendor Quotation Number is empty */}
        {!hasValidNomorPenawaran && (
          <div className="px-6 py-2 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-amber-900 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Peringatan:</strong> Nomor surat penawaran belum diisi oleh operator. Dicetak sebagai format titik-titik (…../…../{tahunTx}).
            </span>
          </div>
        )}

        {/* Status / Success Toast */}
        {printSuccessToast && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2 text-emerald-900 text-xs animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Dokumen PDF berhasil diproses dan dikirim ke printer/unduhan.</span>
          </div>
        )}

        {printStatus && (
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between text-amber-900 text-xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{printStatus}</span>
            </div>
            <button
              type="button"
              onClick={() => setPrintStatus(null)}
              className="text-amber-800 hover:text-amber-950 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}

        {/* Horizontal Navigation Tabs: 11 Dokumen Baku */}
        <div className="px-6 py-2 bg-neutral-100 border-b border-neutral-200 flex items-center gap-1.5 overflow-x-auto shrink-0 text-xs">
          <button
            type="button"
            onClick={() => setSelectedDoc('SEMUA')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'SEMUA'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            Cetak Semua (11 Dokumen Lengkap)
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('SURAT_PERMINTAAN_PENAWARAN')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'SURAT_PERMINTAAN_PENAWARAN'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            1. Permintaan Penawaran
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('LAMPIRAN_PERMINTAAN_PENAWARAN')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'LAMPIRAN_PERMINTAAN_PENAWARAN'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            1a. Lampiran Permintaan (Spek & Jadwal)
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('SURAT_PENAWARAN_PENYEDIA')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'SURAT_PENAWARAN_PENYEDIA'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            2. Surat Penawaran
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('LAMPIRAN_PENAWARAN_RAB')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'LAMPIRAN_PENAWARAN_RAB'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            2a. Lampiran Penawaran (RAB & Jadwal)
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('SURAT_PERNYATAAN_KEBENARAN')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'SURAT_PERNYATAAN_KEBENARAN'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            2b. Pernyataan Kebenaran Usaha
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('UNDANGAN_NEGOSIASI')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'UNDANGAN_NEGOSIASI'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            3. Undangan Negosiasi
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('BA_NEGOSIASI_PP')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'BA_NEGOSIASI_PP'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            4. BA Negosiasi Harga
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('SURAT_PERJANJIAN')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'SURAT_PERJANJIAN'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            5. Kontrak 11 Pasal
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('BA_PEMERIKSAAN_PHP')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'BA_PEMERIKSAAN_PHP'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            6. BA Pemeriksaan (PHP)
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('BAST_HP')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'BAST_HP'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            7. BAST Hasil Pekerjaan
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('BA_PEMBAYARAN_PKP')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
              selectedDoc === 'BA_PEMBAYARAN_PKP'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            8. BA Pembayaran (PKP)
          </button>
        </div>

        {/* Scrollable A4 Document Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-neutral-200/80">
          <div ref={printAreaRef} id="printable-area" className="space-y-8 print:space-y-0" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
            
            {/* ======================================================== */}
            {/* DOKUMEN 1: SURAT PERMINTAAN PENAWARAN (HALAMAN 1 TEPAT)  */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'SURAT_PERMINTAAN_PENAWARAN') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[12mm_18mm] shadow-lg text-black font-['Arial',sans-serif] text-[9.5pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                {renderKopSurat()}

                <div className="flex justify-end text-[9.5pt] mb-2">
                  <span>{tempatSurat}, {tgl(docDates.SURAT_PERMINTAAN_PENAWARAN)}</span>
                </div>

                <div className="flex justify-between items-start text-[9.5pt] mb-3">
                  <table className="w-1/2">
                    <tbody>
                      <tr>
                        <td className="w-20 align-top">Nomor</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-mono font-semibold">{docNumbers.SURAT_PERMINTAAN_PENAWARAN}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Lampiran</td>
                        <td className="align-top">:</td>
                        <td>1 (satu) berkas</td>
                      </tr>
                      <tr>
                        <td className="align-top">Perihal</td>
                        <td className="align-top">:</td>
                        <td className="font-bold">Permintaan Penawaran</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="w-5/12 text-left">
                    <p>Kepada:</p>
                    <p className="font-bold">Yth. {namaPimpinan}</p>
                    <p className="font-semibold">{namaUsaha}</p>
                    <p>Di {alamatUsaha}</p>
                  </div>
                </div>

                <p className="text-justify mb-2 text-[9.5pt]">
                  Sehubungan dengan akan dilaksanakan kegiatan <strong>{bungkusKataPanjang(namaPekerjaan)}</strong> yang di dalamnya terdapat kegiatan <strong>{jenisBelanja}</strong>. Guna mendukung kegiatan tersebut diperlukan pengadaan kebutuhan <strong>{uraianBelanja}</strong> yang akan kami beli dari Toko Saudara:
                </p>

                <p className="text-[9.5pt] font-semibold mb-1">
                  Adapun jenis barang/jasa, volume, dan spesifikasi teknis yang kami perlukan adalah sebagai berikut:
                </p>

                {/* Table: Empty price cells, NO TOTAL ROW (Section 4b) */}
                <table className="w-full border-collapse border border-black text-[9pt] mb-1">
                  <thead>
                    <tr className="bg-neutral-100">
                      <th className="border border-black p-1 text-center w-8">NO</th>
                      <th className="border border-black p-1 text-left">Jenis Barang / Jasa</th>
                      <th className="border border-black p-1 text-center w-14">Volume</th>
                      <th className="border border-black p-1 text-center w-14">Satuan</th>
                      <th className="border border-black p-1 text-right w-24">Harga*) (Rp)</th>
                      <th className="border border-black p-1 text-right w-28">Jumlah Harga*) (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calculatedItems.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="border border-black p-1 text-center">{idx + 1}</td>
                        <td className="border border-black p-1 font-semibold">{it.uraian || (it as any).uraian_barang}</td>
                        <td className="border border-black p-1 text-center">{it.volume}</td>
                        <td className="border border-black p-1 text-center">{it.satuan}</td>
                        <td className="border border-black p-1 text-right font-mono"></td>
                        <td className="border border-black p-1 text-right font-mono"></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-[8pt] italic text-neutral-600 mb-2">
                  *) diisi oleh penyedia barang/jasa
                </p>

                <div
                  className="text-[9.5pt] mb-3 text-justify max-w-full box-border"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        {
                          teks: `Surat penawaran dialamatkan kepada Tim Pelaksana Kegiatan (TPK) Kegiatan ${bungkusKataPanjang(namaPekerjaan)}, ${jenisBelanja}, ${uraianBelanja} dengan ketentuan sebagai berikut`,
                          sub: [
                            `Surat penawaran dibuat rangkap 1 (satu) asli bermaterai ${rp(10000)} dan harus sudah kami terima pada tanggal Surat Penawaran`,
                            {
                              teks: 'Surat penawaran dilampiri',
                              sub: [
                                'Daftar penawaran harga/ Rincian Anggaran Biaya termasuk pajak',
                                'Waktu Pelaksanaan',
                                'Surat Pernyataan Kebenaran Usaha',
                                'Fotokopi Surat Izin Usaha Perdagangan (SIUP)',
                                'Fotokopi Nomor Pokok Wajib Pajak (NPWP)',
                              ],
                            },
                          ],
                        },
                        {
                          teks: 'Sebagai persyaratan teknis bersama ini kami lampirkan',
                          sub: [
                            'Spesifikasi Teknis',
                            'Waktu Pelaksanaan Pekerjaan',
                            'Formulir Surat Pernyataan Kebenaran Usaha',
                          ],
                        },
                      ],
                      { tingkat: 1, mode: 'butir', penghubung: 'dan', skema: 'surat', asHtml: true }
                    ),
                  }}
                />

                <div className="text-[9pt] space-y-1 mb-3 text-justify">
                  <p>
                    Maka apabila saudara berminat dan bersedia melaksanakan pekerjaan tersebut, diminta segera mengajukan Surat Penawaran harga.
                  </p>
                  <p>
                    Demikian Permintaan Penawaran ini kami sampaikan atas perhatian Saudara diucapkan terima kasih.
                  </p>
                </div>

                {/* Signatures */}
                <div className="flex justify-between items-start text-[9.5pt] mt-4 signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p>Mengetahui,</p>
                    <p className="font-semibold">{jabatanPka}</p>
                    <p className="text-[8.5pt]">selaku Pelaksana Kegiatan Anggaran</p>
                    <div className="h-14" />
                    <p className="font-bold underline uppercase">{namaPka}</p>
                  </div>

                  <div className="text-center w-5/12">
                    <p>Dikirim oleh,</p>
                    <p className="font-bold uppercase">TIM PELAKSANA KEGIATAN</p>
                    <p className="text-[8.5pt] font-semibold">KETUA TPK</p>
                    <div className="h-14" />
                    <p className="font-bold underline uppercase">{namaKetuaTpk}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 1a: LAMPIRAN PERMINTAAN PENAWARAN (HALAMAN 2)    */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'LAMPIRAN_PERMINTAAN_PENAWARAN') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-6">
                  <h3 className="font-bold uppercase text-[12pt]">LAMPIRAN SURAT PERMINTAAN PENAWARAN</h3>
                  <p className="text-[10pt] font-mono">Nomor: {docNumbers.SURAT_PERMINTAAN_PENAWARAN} &nbsp; Tanggal: {tgl(docDates.SURAT_PERMINTAAN_PENAWARAN)}</p>
                </div>

                <div className="mb-6">
                  <h4 className="font-bold text-[11pt] mb-2">1. Spesifikasi Teknis</h4>
                  <table className="w-full border-collapse border border-black text-[9pt]">
                    <thead>
                      <tr className="bg-neutral-100">
                        <th className="border border-black p-1 text-center w-8">NO</th>
                        <th className="border border-black p-1 text-left">Jenis Barang / Jasa</th>
                        <th className="border border-black p-1 text-center w-14">Vol</th>
                        <th className="border border-black p-1 text-center w-16">Sat</th>
                        <th className="border border-black p-1 text-left">Spesifikasi Teknis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="border border-black p-1 text-center">{idx + 1}</td>
                          <td className="border border-black p-1 font-semibold">{it.uraian || (it as any).uraian_barang}</td>
                          <td className="border border-black p-1 text-center">{it.volume}</td>
                          <td className="border border-black p-1 text-center">{it.satuan}</td>
                          <td className="border border-black p-1">{it.spesifikasi || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mb-8">
                  <h4 className="font-bold text-[11pt] mb-2">2. Waktu Pelaksanaan (Jadwal Pengiriman Barang)</h4>
                  <table className="w-full border-collapse border border-black text-[8pt]">
                    <thead>
                      <tr className="bg-neutral-100">
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-center w-6">NO</th>
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-left">Jenis Barang / Jasa</th>
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-center w-12">SAT</th>
                        <th colSpan={12} className="border border-black p-1 text-center">BAHAN / MATERIAL MINGGU KE-</th>
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-center w-14">TOTAL</th>
                      </tr>
                      <tr className="bg-neutral-50 text-[7pt]">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                          <th key={m} className="border border-black p-0.5 text-center w-6">{m}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="border border-black p-1 text-center">{idx + 1}</td>
                          <td className="border border-black p-1">{it.uraian || (it as any).uraian_barang}</td>
                          <td className="border border-black p-1 text-center">{it.satuan}</td>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
                            const isScheduled = it.mingguKirim.includes(String(m)) || (m === 1 && it.mingguKirim.length === 0);
                            return (
                              <td key={m} className="border border-black p-0.5 text-center font-bold">
                                {isScheduled ? '✓' : ''}
                              </td>
                            );
                          })}
                          <td className="border border-black p-1 text-center font-bold">{it.volume}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end text-[10pt] signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p className="font-bold uppercase">TIM PELAKSANA KEGIATAN</p>
                    <p className="font-semibold text-[9pt]">KETUA TPK</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaKetuaTpk}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 2: SURAT PENAWARAN HARGA DARI PENYEDIA (HALAMAN 3) */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'SURAT_PENAWARAN_PENYEDIA') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                {renderKopPenyedia()}

                <div className="flex justify-end text-[10pt] mb-3">
                  <span>{kotaPenyedia}, {tgl(docDates.SURAT_PENAWARAN_PENYEDIA)}</span>
                </div>

                <div className="flex justify-between items-start text-[10pt] mb-4">
                  <table className="w-1/2">
                    <tbody>
                      <tr>
                        <td className="w-20 align-top">Nomor</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-mono font-semibold">{docNumbers.SURAT_PENAWARAN_PENYEDIA}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Lampiran</td>
                        <td className="align-top">:</td>
                        <td>1 (satu) berkas</td>
                      </tr>
                      <tr>
                        <td className="align-top">Perihal</td>
                        <td className="align-top">:</td>
                        <td className="font-bold">Penawaran Harga</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="w-5/12 text-left max-w-[48%] overflow-hidden" style={{ overflowWrap: 'break-word' }}>
                    <p>Kepada:</p>
                    <p className="font-bold">Yth. TPK Kegiatan {bungkusKataPanjang(namaPekerjaan)}</p>
                    <p>Desa {namaDesa}</p>
                    <p>Di Tempat</p>
                  </div>
                </div>

                <p className="text-justify mb-3 text-[10pt]">
                  Menanggapi Permintaan Penawaran dari Tim Pelaksana Kegiatan (TPK) desa {namaDesa} Pekerjaan <strong>{bungkusKataPanjang(namaPekerjaan)}</strong>, <strong>{uraianBelanja}</strong> Nomor: {docNumbers.SURAT_PERMINTAAN_PENAWARAN} tanggal {tgl(docDates.SURAT_PERMINTAAN_PENAWARAN)} perihal Permintaan Penawaran, maka bersama ini kami mengajukan penawaran harga untuk melaksanakan pekerjaan tersebut.
                </p>

                <p className="text-justify mb-3 text-[10pt]">
                  Adapun harga penawaran yang kami ajukan sebesar <strong>{rp(totalPenawaran)}</strong> (<em>{terbilang(totalPenawaran)} rupiah</em>) dengan rincian sebagaimana terlampir.
                </p>

                <p className="text-[10pt] mb-1">
                  {kalimatPembuka('Sesuai dengan persyaratan yang diminta bersama ini kami sampaikan:')}
                </p>
                <div
                  className="text-[10pt] mb-4 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        'Daftar penawaran harga/ Rincian Anggaran Biaya termasuk pajak',
                        'Waktu Pelaksanaan',
                        'Surat Pernyataan Kebenaran Usaha',
                        'Fotokopi Surat Izin Usaha Perdagangan (SIUP)',
                        'Fotokopi Nomor Pokok Wajib Pajak (NPWP)',
                      ],
                      { tingkat: 1, mode: 'butir', penghubung: 'dan', skema: 'surat', asHtml: true }
                    ),
                  }}
                />

                <p className="text-justify text-[10pt] mb-8">
                  Demikian Surat Penawaran harga ini kami buat untuk menjadikan Periksa.
                </p>

                <div className="flex justify-end text-[10pt] mt-8 signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p className="font-semibold">{jabatanPimpinan}</p>
                    <p className="font-bold uppercase">{namaUsaha}</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaPimpinan}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 2a: LAMPIRAN SURAT PENAWARAN HARGA (HALAMAN 4)   */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'LAMPIRAN_PENAWARAN_RAB') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-5">
                  <h3 className="font-bold uppercase text-[12pt]">LAMPIRAN SURAT PENAWARAN HARGA</h3>
                  <p className="text-[10pt] font-mono">Nomor: {docNumbers.SURAT_PENAWARAN_PENYEDIA} &nbsp; Tanggal: {tgl(docDates.SURAT_PENAWARAN_PENYEDIA)}</p>
                </div>

                {/* Bagian 1: Daftar Penawaran Harga / RAB */}
                <div className="mb-5">
                  <h4 className="font-bold text-[10.5pt] mb-2">1. Daftar Penawaran Harga / Rincian Anggaran Biaya (Termasuk Pajak)</h4>
                  <table className="w-full border-collapse border border-black text-[8.5pt] mb-2">
                    <thead>
                      <tr className="bg-neutral-100">
                        <th className="border border-black p-1 text-center w-8">NO</th>
                        <th className="border border-black p-1 text-left">Jenis Barang / Jasa</th>
                        <th className="border border-black p-1 text-center w-14">Volume</th>
                        <th className="border border-black p-1 text-center w-14">Satuan</th>
                        <th className="border border-black p-1 text-right w-28">Harga Satuan (Rp)</th>
                        <th className="border border-black p-1 text-right w-32">Jumlah Harga (Rp)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="border border-black p-1 text-center">{idx + 1}</td>
                          <td className="border border-black p-1 font-semibold">{it.uraian || (it as any).uraian_barang}</td>
                          <td className="border border-black p-1 text-center">{it.volume}</td>
                          <td className="border border-black p-1 text-center">{it.satuan}</td>
                          <td className="border border-black p-1 text-right font-mono">{formatRibuan(it.hrgSat)}</td>
                          <td className="border border-black p-1 text-right font-mono font-semibold">{formatRibuan(it.jmlPenawaran)}</td>
                        </tr>
                      ))}
                      <tr className="bg-neutral-50 font-bold">
                        <td colSpan={5} className="border border-black p-1 text-right uppercase">JUMLAH TOTAL</td>
                        <td className="border border-black p-1 text-right font-mono">{formatRibuan(totalPenawaran)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[8.5pt] italic font-semibold">
                    Terbilang : {terbilang(totalPenawaran)} rupiah
                  </p>
                </div>

                {/* Bagian 2: Waktu Pelaksanaan (Jadwal Pengiriman Barang) - Section 5 Table Fix */}
                <div className="mb-6">
                  <h4 className="font-bold text-[10.5pt] mb-2">2. Waktu Pelaksanaan (Jadwal Pengiriman Barang)</h4>
                  <table className="w-full border-collapse border border-black text-[8pt]">
                    <thead>
                      <tr className="bg-neutral-100">
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-center w-6">NO</th>
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-left">Jenis Barang / Jasa</th>
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-center w-12">SAT</th>
                        <th colSpan={12} className="border border-black p-1 text-center">BAHAN / MATERIAL MINGGU KE-</th>
                        <th rowSpan={2} style={{ verticalAlign: 'middle', minHeight: '28px' }} className="border border-black p-1 text-center w-14">TOTAL</th>
                      </tr>
                      <tr className="bg-neutral-50 text-[7pt]">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                          <th key={m} className="border border-black p-0.5 text-center w-6">{m}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="border border-black p-1 text-center">{idx + 1}</td>
                          <td className="border border-black p-1 font-semibold">{it.uraian || (it as any).uraian_barang}</td>
                          <td className="border border-black p-1 text-center">{it.satuan}</td>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
                            const isScheduled = it.mingguKirim.includes(String(m)) || (m === 1 && it.mingguKirim.length === 0);
                            return (
                              <td key={m} className="border border-black p-0.5 text-center font-bold">
                                {isScheduled ? '✓' : ''}
                              </td>
                            );
                          })}
                          <td className="border border-black p-1 text-center font-bold">{it.volume}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Signature */}
                <div className="flex justify-end text-[10pt] mt-8 signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p>{kotaPenyedia}, {tgl(docDates.SURAT_PENAWARAN_PENYEDIA)}</p>
                    <p className="font-semibold">{jabatanPimpinan}</p>
                    <p className="font-bold uppercase">{namaUsaha}</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaPimpinan}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 2b: SURAT PERNYATAAN KEBENARAN USAHA (HALAMAN 5) */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'SURAT_PENAWARAN_PENYEDIA' || selectedDoc === 'SURAT_PERNYATAAN_KEBENARAN') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-6 pt-4">
                  <h3 className="font-bold uppercase text-[13pt] underline tracking-wide">SURAT PERNYATAAN KEBENARAN USAHA</h3>
                </div>

                <p className="text-[10pt] mb-3">Yang bertanda tangan di bawah ini :</p>
                <table className="w-full text-[10pt] mb-4">
                  <tbody>
                    <tr>
                      <td className="w-40 py-1">Nama</td>
                      <td className="w-3">:</td>
                      <td className="font-bold">{namaPimpinan}</td>
                    </tr>
                    <tr>
                      <td className="py-1">Jabatan</td>
                      <td>:</td>
                      <td>{jabatanPimpinan}</td>
                    </tr>
                    <tr>
                      <td className="py-1">Perusahaan</td>
                      <td>:</td>
                      <td className="font-bold">{namaUsaha}</td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">Alamat Perusahaan</td>
                      <td className="align-top">:</td>
                      <td>{alamatUsaha}</td>
                    </tr>
                    <tr>
                      <td className="py-1">Ijin Usaha (SIUP)</td>
                      <td>:</td>
                      <td className="font-mono">{izinUsaha}</td>
                    </tr>
                    <tr>
                      <td className="py-1">NPWP</td>
                      <td>:</td>
                      <td className="font-mono">{npwpUsaha}</td>
                    </tr>
                    <tr>
                      <td className="py-1">No. Telp / HP</td>
                      <td>:</td>
                      <td>{teleponUsaha}</td>
                    </tr>
                  </tbody>
                </table>

                <p className="text-justify text-[10pt] mb-3 leading-relaxed">
                  Dengan ini menyatakan kantor Perusahaan beralamat/berdomisili sebagaimana yang telah kami nyatakan diatas adalah benar adanya sesuai fakta dilapangan dan dokumen legalitas perusahaan kami.
                </p>
                
                <p className="text-justify text-[10pt] mb-8 leading-relaxed">
                  Demikian surat Pernyataan ini dibuat dengan sebenarnya dan penuh rasa tanggung jawab. Apabila dikemudian hari tidak benar dan / atau ada pemalsuan, maka perusahaan yang kami wakili tersebut diatas bersedia dikenakan sanksi berupa sanksi administratif, sanksi pencabutan SIUP/Ijin Usaha yang lain, gugatan secara perdata dan/atau sanksi lain sesuai ketentuan perundang-undangan yang berlaku.
                </p>

                {/* Signature */}
                <div className="flex justify-end text-[10pt] mt-8 signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p>{kotaPenyedia}, {tgl(docDates.SURAT_PENAWARAN_PENYEDIA)}</p>
                    <p className="font-semibold">Yang menyatakan,</p>
                    <p className="font-bold uppercase">{namaUsaha}</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaPimpinan}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 3: UNDANGAN NEGOSIASI HARGA (HALAMAN 6)          */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'UNDANGAN_NEGOSIASI') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                {renderKopSurat()}

                <div className="flex justify-end text-[10pt] mb-3">
                  <span>{tempatSurat}, {tgl(docDates.UNDANGAN_NEGOSIASI)}</span>
                </div>

                <div className="flex justify-between items-start text-[10pt] mb-4">
                  <table className="w-1/2">
                    <tbody>
                      <tr>
                        <td className="w-20 align-top">Nomor</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-mono font-semibold">{docNumbers.UNDANGAN_NEGOSIASI}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Lampiran</td>
                        <td className="align-top">:</td>
                        <td>-</td>
                      </tr>
                      <tr>
                        <td className="align-top">Perihal</td>
                        <td className="align-top">:</td>
                        <td className="font-bold">Undangan Negosiasi Harga</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="w-5/12 text-left">
                    <p>Kepada:</p>
                    <p className="font-bold">Yth. {namaPimpinan}</p>
                    <p className="font-semibold">{namaUsaha}</p>
                    <p>Di {alamatUsaha}</p>
                  </div>
                </div>

                {/* Quoting Vendor Offer Number & Date (Section 4e) */}
                <p className="text-justify mb-3 text-[10pt]">
                  Menanggapi Surat Penawaran harga Saudara Nomor <strong>{docNumbers.SURAT_PENAWARAN_PENYEDIA}</strong> tanggal <strong>{tgl(docDates.SURAT_PENAWARAN_PENYEDIA)}</strong> perihal Penawaran Harga untuk Kegiatan <strong>{bungkusKataPanjang(namaPekerjaan)}</strong>, Desa {namaDesa}, bersama ini kami sampaikan hal{'\u2011'}hal sebagai berikut:
                </p>

                <div
                  className="text-[10pt] mb-3 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        'Setelah menerima dan mempelajari isi surat penawaran harga Saudara pada prinsipnya kami tidak keberatan, tetapi berdasarkan harga penawaran yang Saudara ajukan kami perlu melakukan negosiasi harga.',
                        'Untuk keperluan dimaksud kami mengharapkan kehadiran Saudara besok pada:',
                      ],
                      { mode: 'paragraf', asHtml: true }
                    ),
                  }}
                />

                <table className="w-full pl-6 text-[10pt] mb-3">
                  <tbody>
                    <tr>
                      <td className="w-24 font-medium">Hari</td>
                      <td className="w-3">:</td>
                      <td className="font-semibold">{namaHari(docDates.BA_NEGOSIASI_PP)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Tanggal</td>
                      <td>:</td>
                      <td className="font-semibold">{tgl(docDates.BA_NEGOSIASI_PP)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Jam</td>
                      <td>:</td>
                      <td>10.00 WIB</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Tempat</td>
                      <td>:</td>
                      <td>Kantor Balai Desa {namaDesa}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Acara</td>
                      <td>:</td>
                      <td className="font-bold">Negosiasi Harga</td>
                    </tr>
                  </tbody>
                </table>
                <p className="text-[10pt] mb-4">
                  Demikian atas perhatian dan kerja samanya diucapkan terima kasih.
                </p>

                {/* Signatures */}
                <div className="flex justify-between items-start text-[10pt] mt-8 signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p>Mengetahui,</p>
                    <p className="font-semibold">{jabatanPka}</p>
                    <p className="text-[9pt]">selaku Pelaksana Kegiatan Anggaran</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaPka}</p>
                  </div>

                  <div className="text-center w-5/12">
                    <p>Dikirim oleh,</p>
                    <p className="font-bold uppercase">TIM PELAKSANA KEGIATAN</p>
                    <p className="text-[9pt] font-semibold">KETUA TPK</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaKetuaTpk}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 4: BERITA ACARA NEGOSIASI HARGA (HALAMAN 7)      */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'BA_NEGOSIASI_PP') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-4">
                  <h3 className="font-bold uppercase text-[13pt]">BERITA ACARA NEGOSIASI HARGA</h3>
                  <p className="font-mono text-[10pt] font-semibold">Nomor : {docNumbers.BA_NEGOSIASI_PP}</p>
                  <p className="text-[10pt]">Tanggal : {tgl(docDates.BA_NEGOSIASI_PP)}</p>
                  <p className="text-[10pt] font-semibold mt-1">PEKERJAAN : {bungkusKataPanjang(namaPekerjaan)}</p>
                </div>

                <p className="text-justify mb-2 text-[9pt]">
                  Pada hari ini <strong>{hariTanggalHuruf(docDates.BA_NEGOSIASI_PP)}</strong> dengan mengambil tempat di Desa {namaDesa}, kami yang bertanda tangan di bawah ini telah melakukan Negosiasi (Tawar Menawar) Harga atas pekerjaan <strong>{bungkusKataPanjang(namaPekerjaan)}</strong>, yang di dalamnya terdapat kegiatan <strong>{uraianBelanja}</strong>.
                </p>

                <p className="text-justify mb-2 text-[9pt]">
                  Rapat antara {jabatanPka} selaku Pelaksana Kegiatan Anggaran dengan pihak Penyedia Barang/Jasa yang dihadiri/diwakili oleh Sdr. <strong>{namaPimpinan}</strong> menyatakan hal{'\u2011'}hal sebagai berikut:
                </p>

                <div
                  className="text-[9pt] mb-3 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        `Bahwa pihak penyedia Barang/Jasa dari <strong>${namaUsaha}</strong> menyatakan telah mengisi/menyampaikan secara langsung daftar harga yang berkaitan dengan proses pekerjaan ${bungkusKataPanjang(namaPekerjaan)}, ${uraianBelanja}.`,
                        `Bahwa pihak penyedia Barang/Jasa dari <strong>${namaUsaha}</strong> menyambut baik dan mengucapkan terima kasih atas kepercayaan yang telah diberikan selama ini dan semoga kerja sama yang telah berjalan dapat dilanjutkan.`,
                        'Adapun mengenai daftar harga yang telah disampaikan, disepakati adanya pengurangan (harga yang lebih murah) menjadi harga negosiasi sebagai berikut:',
                      ],
                      { mode: 'paragraf', asHtml: true }
                    ),
                  }}
                />

                <table className="w-full border-collapse border border-black text-[8pt] mb-2" style={{ pageBreakInside: 'auto' }}>
                  <thead style={{ display: 'table-header-group' }}>
                    <tr className="bg-neutral-100">
                      <th className="border border-black p-1 text-center w-6">NO</th>
                      <th className="border border-black p-1 text-left">Jenis Barang / Jasa</th>
                      <th className="border border-black p-1 text-center w-8">Vol</th>
                      <th className="border border-black p-1 text-center w-8">Sat</th>
                      <th className="border border-black p-1 text-right w-16">Harga Penawaran</th>
                      <th className="border border-black p-1 text-right w-20">Jumlah Penawaran</th>
                      <th className="border border-black p-1 text-right w-16">Harga Negosiasi</th>
                      <th className="border border-black p-1 text-right w-20">Jumlah Negosiasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calculatedItems.map((it, idx) => (
                      <tr key={it.id || idx} style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                        <td className="border border-black p-1 text-center">{idx + 1}</td>
                        <td className="border border-black p-1 font-semibold">{it.uraian || (it as any).uraian_barang}</td>
                        <td className="border border-black p-1 text-center">{it.volume}</td>
                        <td className="border border-black p-1 text-center">{it.satuan}</td>
                        <td className="border border-black p-1 text-right font-mono">{formatRibuan(it.hrgSat)}</td>
                        <td className="border border-black p-1 text-right font-mono">{formatRibuan(it.jmlPenawaran)}</td>
                        <td className="border border-black p-1 text-right font-mono font-semibold text-black">{formatRibuan(it.hrgNego)}</td>
                        <td className="border border-black p-1 text-right font-mono font-bold">{formatRibuan(it.jmlNegosiasi)}</td>
                      </tr>
                    ))}
                    <tr className="bg-neutral-50 font-bold" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      <td colSpan={4} className="border border-black p-1 text-right uppercase">JUMLAH TOTAL</td>
                      <td className="border border-black p-1 text-right font-mono">-</td>
                      <td className="border border-black p-1 text-right font-mono">{formatRibuan(totalPenawaran)}</td>
                      <td className="border border-black p-1 text-right font-mono">-</td>
                      <td className="border border-black p-1 text-right font-mono font-bold text-black">{formatRibuan(totalNegosiasi)}</td>
                    </tr>
                  </tbody>
                </table>

                <p className="text-[8pt] italic mb-3">
                  *) Catatan: Harga tersebut sudah termasuk pajak-pajak yang berlaku (PPN/PPh).
                </p>

                {/* Closing sentence (Section 4f) */}
                <p className="text-justify text-[9pt] mb-2">
                  Selanjutnya masing-masing pihak bersepakat untuk menuangkan proses pengadaan ini dalam Surat Perjanjian atas nama Kasi/Kaur sebagai Pelaksana Kegiatan Anggaran.
                </p>
                <p className="text-justify text-[9pt] mb-6">
                  Demikian Berita Acara ini dibuat rangkap 2 (dua) dan mempunyai kekuatan hukum yang sama untuk dipertanggungjawabkan sesuai peraturan perundang-undangan yang berlaku.
                </p>

                {/* Signatures */}
                <div className="flex justify-between items-start text-[10pt] mt-6 signature-block page-break-inside-avoid">
                  <div className="text-center w-5/12">
                    <p className="font-semibold">{jabatanPimpinan}</p>
                    <p className="font-bold uppercase">{namaUsaha}</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaPimpinan}</p>
                  </div>

                  <div className="text-center w-5/12">
                    <p className="font-semibold">{jabatanPka}</p>
                    <p className="text-[9pt]">Pelaksana Kegiatan Anggaran</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaPka}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 5: SURAT PERJANJIAN (KONTRAK 11 PASAL BAKU)      */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'SURAT_PERJANJIAN') && (
              <>
                {/* ---------------------------------------------------- */}
                {/* SURAT PERJANJIAN: HALAMAN 1 (PASAL 1 S.D. PASAL 5)   */}
                {/* ---------------------------------------------------- */}
                <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[12mm_18mm] shadow-lg text-black font-['Arial',sans-serif] text-[9pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always flex flex-col justify-between">
                  <div>
                    <div className="text-center mb-3">
                      <h2 className="font-bold uppercase text-[13pt] mb-1" style={{ letterSpacing: '4px' }}>SURAT PERJANJIAN</h2>
                      <p className="font-mono text-[9.5pt] font-semibold">Nomor : {docNumbers.SURAT_PERJANJIAN}</p>
                      <p className="text-[9.5pt]">Tanggal : {tgl(docDates.SURAT_PERJANJIAN)}</p>
                      <p className="text-[9.5pt] font-semibold mt-0.5">PEKERJAAN : {bungkusKataPanjang(namaPekerjaan)}</p>
                    </div>

                    {/* Opening sentence: Single call to hariTanggalHuruf */}
                    <p className="text-justify mb-2.5 text-[8.5pt]">
                      Pada hari ini <strong>{hariTanggalHuruf(docDates.SURAT_PERJANJIAN)}</strong> bertempat di Desa {namaDesa}, kami yang bertanda tangan di bawah ini:
                    </p>

                    <div className="text-[8.5pt] space-y-2 mb-3 pl-2">
                      <table className="w-full">
                        <tbody>
                          <tr>
                            <td className="w-6 align-top font-bold">I.</td>
                            <td className="w-24 align-top">Nama</td>
                            <td className="w-3 align-top">:</td>
                            <td className="font-bold">{namaPka}</td>
                          </tr>
                          <tr>
                            <td></td>
                            <td>Jabatan</td>
                            <td>:</td>
                            <td>{jabatanPka}</td>
                          </tr>
                          <tr>
                            <td></td>
                            <td className="align-top">Alamat</td>
                            <td className="align-top">:</td>
                            <td>Desa {namaDesa} Kecamatan {kecamatan} Kabupaten {kabupaten}</td>
                          </tr>
                          <tr>
                            <td></td>
                            <td colSpan={3} className="pt-0.5 font-semibold italic text-[8pt]">
                              Selaku Pelaksana Kegiatan Anggaran, selanjutnya disebut PIHAK PERTAMA
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <table className="w-full pt-1">
                        <tbody>
                          <tr>
                            <td className="w-6 align-top font-bold">II.</td>
                            <td className="w-24 align-top">Nama</td>
                            <td className="w-3 align-top">:</td>
                            <td className="font-bold">{namaPimpinan}</td>
                          </tr>
                          <tr>
                            <td></td>
                            <td>Jabatan</td>
                            <td>:</td>
                            <td>{jabatanPimpinan}</td>
                          </tr>
                          <tr>
                            <td></td>
                            <td className="align-top">Alamat</td>
                            <td className="align-top">:</td>
                            <td>{alamatUsaha}</td>
                          </tr>
                          <tr>
                            <td></td>
                            <td colSpan={3} className="pt-0.5 font-semibold italic text-[8pt]">
                              Selaku Penyedia, selanjutnya disebut PIHAK KEDUA
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <p className="text-justify text-[8.5pt] mb-2.5">
                      Untuk selanjutnya PIHAK PERTAMA dan PIHAK KEDUA selanjutnya disebut <strong>PARA PIHAK</strong>. Bahwa PARA PIHAK telah sepakat dan setuju untuk mengadakan perjanjian, dengan ketentuan sebagai berikut:
                    </p>

                    {/* ARTICLES PASAL 1 S.D. 5 DENGAN RENDERAYAT */}
                    <div className="space-y-2 text-[8.5pt] text-justify">
                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 1,
                              judul: 'RUANG LINGKUP PEKERJAAN',
                              ayat: [
                                `Ruang lingkup pekerjaan dalam perjanjian ini adalah ${jenisBelanja}, ${uraianBelanja} untuk kegiatan ${bungkusKataPanjang(namaPekerjaan)}, di Desa ${namaDesa}.`,
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 2,
                              judul: 'NILAI PEKERJAAN',
                              ayat: [
                                `Nilai pekerjaan yang disepakati untuk penyelesaian pekerjaan dalam perjanjian ini adalah sebesar <strong>${rp(totalNegosiasi)}</strong> (<em>${terbilang(totalNegosiasi)} rupiah</em>).`,
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 3,
                              judul: 'HAK DAN KEWAJIBAN',
                              ayat: [
                                'PIHAK PERTAMA berhak menerima hasil pekerjaan tepat pada waktunya.',
                                'PIHAK PERTAMA berkewajiban membayar biaya penyelesaian pekerjaan sebagaimana dimaksud dalam Pasal 2.',
                                'PIHAK KEDUA berhak atas pembayaran untuk penyelesaian pekerjaan sebagaimana dimaksud dalam Pasal 2.',
                                'PIHAK KEDUA berkewajiban menyerahkan hasil pekerjaan tepat pada waktunya.',
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 4,
                              judul: 'JANGKA WAKTU PELAKSANAAN PEKERJAAN',
                              ayat: [
                                `Jangka waktu untuk menyelesaikan pekerjaan adalah <strong>${jangkaWaktuHari} hari</strong> mulai tanggal <strong>${tgl(tglMulai)}</strong> sampai dengan <strong>${tgl(tglSelesai)}</strong>.`,
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 5,
                              judul: 'PEMBAYARAN PEKERJAAN',
                              ayat: [
                                {
                                  teks: 'Pembayaran prestasi hasil pekerjaan yang disepakati dilakukan oleh PIHAK PERTAMA dengan ketentuan',
                                  sub: [
                                    'PIHAK KEDUA telah mengajukan tagihan disertai laporan kemajuan hasil pekerjaan;',
                                    'Pembayaran harus dipotong denda (apabila ada), dan pajak.',
                                  ],
                                },
                                'Pembayaran terakhir hanya dilakukan setelah pekerjaan selesai 100% (seratus persen) dan Berita Acara Serah Terima ditandatangani.',
                                'PIHAK PERTAMA dalam kurun waktu 7 (tujuh) hari kerja setelah pengajuan permintaan pembayaran dari PIHAK KEDUA harus sudah mengajukan Surat Permintaan Pembayaran kepada Bendahara Desa.',
                                `Bila terdapat ketidaksesuaian dalam perhitungan angsuran, tidak akan menjadi alasan untuk menunda pembayaran. PIHAK PERTAMA dapat meminta PIHAK KEDUA untuk menyampaikan perhitungan prestasi sementara dengan mengesampingkan hal${'\u2011'}hal yang sedang menjadi perselisihan.`,
                              ],
                            },
                            true
                          ),
                        }}
                      />
                    </div>
                  </div>

                  {/* Page number footer */}
                  <div className="pt-2 text-right text-[8pt] text-neutral-500">
                    - 1 -
                  </div>
                </div>

                {/* ---------------------------------------------------- */}
                {/* SURAT PERJANJIAN: HALAMAN 2 (PASAL 6 S.D. 11 & TTD)  */}
                {/* ---------------------------------------------------- */}
                <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[12mm_18mm] shadow-lg text-black font-['Arial',sans-serif] text-[9pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always flex flex-col justify-between">
                  <div>
                    <div className="text-right text-[8pt] text-neutral-500 mb-2">
                      - 2 -
                    </div>

                    {/* ARTICLES PASAL 6 S.D. 10 */}
                    <div className="space-y-2 text-[8.5pt] text-justify">
                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 6,
                              judul: 'PERUBAHAN SURAT PERJANJIAN',
                              ayat: [
                                'Surat perjanjian hanya dapat diubah melalui perubahan Surat Perjanjian (Addendum Surat Perjanjian) dengan persetujuan Kepala Desa.',
                                {
                                  teks: 'Perubahan Surat Perjanjian dapat dilakukan dalam hal',
                                  sub: [
                                    'Terjadi Keadaan Kahar; atau',
                                    'Terdapat perbedaan antara kondisi lapangan pada saat pelaksanaan dengan gambar dan/atau spesifikasi teknis/KAK.',
                                  ],
                                },
                                {
                                  teks: `Dalam hal terdapat perbedaan antara kondisi lapangan pada saat pelaksanaan dengan gambar dan/atau spesifikasi teknis/KAK sebagaimana dimaksud pada ${rujukAyat(2, 'b')} pada pasal ini, PIHAK PERTAMA bersama PIHAK KEDUA melakukan perubahan Surat Perjanjian meliputi perubahan`,
                                  sub: [
                                    'Spesifikasi teknis sesuai dengan kondisi lapangan;',
                                    'Menambah atau mengurangi volume yang tercantum dalam Surat Perjanjian; dan',
                                    'Mengubah jadwal pelaksanaan pekerjaan.',
                                  ],
                                },
                                'Untuk kepentingan perubahan Surat Perjanjian, PIHAK PERTAMA dapat meminta pertimbangan dari Tim Teknis (apabila ada).',
                                'Dalam hal perubahan Surat Perjanjian memerlukan perubahan anggaran, PIHAK PERTAMA dapat melakukan perubahan Surat Perjanjian setelah dilakukan penyesuaian Dokumen Anggaran.',
                                `Penyesuaian Dokumen Anggaran sebagaimana dimaksud pada ${rujukAyat(5)} pada pasal ini harus berdasarkan ketentuan Peraturan dan Perundang-undangan terkait Pengelolaan Keuangan Desa.`,
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 7,
                              judul: 'KEADAAN KAHAR (<i>FORCE MAJEURE</i>)',
                              ayat: [
                                'Yang dimaksud dengan Keadaan Kahar adalah suatu keadaan yang terjadi di luar kemampuan PARA PIHAK yang tidak dapat diperhitungkan sebelumnya.',
                                `Apabila terjadi Keadaan Kahar sebagaimana dimaksud pada ${rujukAyat(1)} pasal ini, maka PARA PIHAK terbebas dari kewajiban yang harus dilaksanakan.`,
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 8,
                              judul: 'PEMUTUSAN SURAT PERJANJIAN',
                              ayat: [
                                {
                                  teks: 'PIHAK PERTAMA secara sepihak dapat melakukan pemutusan Surat Perjanjian apabila',
                                  sub: [
                                    `Waktu keterlambatan pelaksanaan akibat kesalahan PIHAK KEDUA sudah melampaui ${batasPutusHari} hari kalender;`,
                                    'PIHAK KEDUA lalai/cidera janji dalam melaksanakan kewajiban dan tidak memperbaiki kelalaiannya dalam jangka waktu yang telah ditetapkan oleh PIHAK PERTAMA; dan',
                                    'PIHAK KEDUA terbukti melakukan Korupsi, Kolusi, Nepotisme, kecurangan dan/atau pemalsuan dalam proses pengadaan yang diputuskan oleh instansi yang berwenang.',
                                  ],
                                },
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 9,
                              judul: 'SANKSI',
                              ayat: [
                                `Apabila penyelesaian pekerjaan melebihi batas waktu yang disepakati maka PIHAK KEDUA harus membayar denda sebesar ${dendaNilai} %, perhari dari nilai pekerjaan sesuai Surat Perjanjian dengan nominal sebesar ${dendaNilai} % x ${rp(totalNegosiasi)} (${terbilang(totalNegosiasi)} rupiah) = <strong>${rp(nominalDenda)}</strong> (<em>${terbilang(nominalDenda)} rupiah</em>) per hari keterlambatan.`,
                              ],
                            },
                            true
                          ),
                        }}
                      />

                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderAyat(
                            {
                              nomor: 10,
                              judul: 'SERAH TERIMA PEKERJAAN',
                              ayat: [
                                'Setelah pekerjaan selesai 100% (seratus persen), PIHAK KEDUA mengajukan permintaan secara tertulis kepada PIHAK PERTAMA untuk penyerahan pekerjaan.',
                                'Sebelum dilakukan serah terima, PIHAK PERTAMA melakukan pemeriksaan terhadap hasil pekerjaan.',
                                'PIHAK PERTAMA dalam melakukan pemeriksaan hasil pekerjaan dibantu oleh Tim Pelaksana Kegiatan (TPK) dan tim teknis (apabila ada).',
                                `Apabila terdapat kekurangan${'\u2011'}kekurangan dan/atau cacat hasil pekerjaan, PIHAK KEDUA wajib memperbaiki/menyelesaikannya, atas perintah PIHAK PERTAMA.`,
                                'PIHAK PERTAMA menerima hasil pekerjaan setelah seluruh hasil pekerjaan dilaksanakan sesuai dengan ketentuan Surat Perjanjian.',
                                'Pembayaran dilakukan sebesar 100% (seratus persen) dari biaya sesuai Surat Perjanjian setelah pekerjaan selesai.',
                              ],
                            },
                            true
                          ),
                        }}
                      />
                    </div>
                  </div>

                  {/* Pasal 11 dan Blok Tanda Tangan utuh tanpa terbelah */}
                  <div className="tanpa-pecah mt-3" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                    <div
                      className="mb-2 text-justify text-[8.5pt]"
                      dangerouslySetInnerHTML={{
                        __html: renderAyat(
                          {
                            nomor: 11,
                            judul: 'KETENTUAN PENUTUP',
                            ayat: [
                              'Perjanjian ini dibuat rangkap 2 (dua) masing-masing bermaterai cukup dan mempunyai kekuatan hukum yang sama untuk dipertanggungjawabkan sesuai peraturan perundang-undangan yang berlaku.',
                            ],
                          },
                          true
                        ),
                      }}
                    />

                    {/* Signatures of Surat Perjanjian */}
                    <div className="mt-3 pt-1 signature-block">
                      <div className="flex justify-between items-start text-[9pt]">
                        <div className="text-center w-5/12">
                          <p className="font-bold uppercase">PIHAK KEDUA</p>
                          <p className="text-[8.5pt]">{jabatanPimpinan}</p>
                          <div className="h-16" />
                          <p className="font-bold underline uppercase">{namaPimpinan}</p>
                        </div>

                        <div className="text-center w-5/12">
                          <p className="font-bold uppercase">PIHAK PERTAMA</p>
                          <p className="text-[8.5pt]">{jabatanPka}</p>
                          <div className="h-16" />
                          <p className="font-bold underline uppercase">{namaPka}</p>
                        </div>
                      </div>

                      <div className="text-center text-[9pt] mt-3">
                        <p>Mengetahui,</p>
                        <p className="font-bold uppercase">Kepala Desa {namaDesa}</p>
                        <p className="text-[8pt]">selaku Pemegang Kekuasaan Pengelolaan Keuangan Desa</p>
                        <div className="h-10" />
                        <p className="font-bold underline uppercase">{namaKepalaDesa}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 6: BA PEMERIKSAAN HASIL PEKERJAAN (BA-PHP)       */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'BA_PEMERIKSAAN_PHP') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-4">
                  <h3 className="font-bold uppercase text-[13pt]">BERITA ACARA PEMERIKSAAN HASIL PEKERJAAN</h3>
                  <p className="font-mono text-[10pt] font-semibold">Nomor : {docNumbers.BA_PEMERIKSAAN_PHP}</p>
                  <p className="text-[10pt]">Tanggal : {tgl(docDates.BA_PEMERIKSAAN_PHP)}</p>
                  <p className="text-[10pt] font-semibold mt-1">PEKERJAAN : {bungkusKataPanjang(namaPekerjaan)}</p>
                </div>

                <p className="text-justify mb-3 text-[9pt]">
                  Pada hari ini <strong>{hariTanggalHuruf(docDates.BA_PEMERIKSAAN_PHP)}</strong> dengan mengambil tempat di Desa {namaDesa}, kami yang bertanda tangan di bawah ini:
                </p>

                {/* Table: ALL TPK members + Penyedia, Columns: NO | NAMA | JABATAN | PERAN (Section 4h) */}
                <table className="w-full border-collapse border border-black text-[8.5pt] mb-3">
                  <thead>
                    <tr className="bg-neutral-100">
                      <th className="border border-black p-1 text-center w-8">NO</th>
                      <th className="border border-black p-1 text-left">NAMA</th>
                      <th className="border border-black p-1 text-left">JABATAN</th>
                      <th className="border border-black p-1 text-left">PERAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black p-1 text-center">1</td>
                      <td className="border border-black p-1 font-semibold">{namaKetuaTpk}</td>
                      <td className="border border-black p-1">Ketua TPK</td>
                      <td className="border border-black p-1">Tim Pelaksana Kegiatan</td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 text-center">2</td>
                      <td className="border border-black p-1 font-semibold">{namaSekretarisTpk}</td>
                      <td className="border border-black p-1">Sekretaris TPK</td>
                      <td className="border border-black p-1">Tim Pelaksana Kegiatan</td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 text-center">3</td>
                      <td className="border border-black p-1 font-semibold">{namaAnggotaTpk1}</td>
                      <td className="border border-black p-1">Anggota TPK</td>
                      <td className="border border-black p-1">Tim Pelaksana Kegiatan</td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 text-center">4</td>
                      <td className="border border-black p-1 font-semibold">{namaAnggotaTpk2}</td>
                      <td className="border border-black p-1">Anggota TPK</td>
                      <td className="border border-black p-1">Tim Pelaksana Kegiatan</td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 text-center">5</td>
                      <td className="border border-black p-1 font-semibold">{namaPimpinan}</td>
                      <td className="border border-black p-1">{jabatanPimpinan}</td>
                      <td className="border border-black p-1">{namaUsaha} (Penyedia)</td>
                    </tr>
                  </tbody>
                </table>

                <p className="text-justify mb-2 text-[9pt]">
                  Berdasarkan Keputusan Kepala Desa {namaDesa} Nomor: <strong>{nomorSkTpk}</strong> tanggal {tgl(tanggalSkTpk)} tentang Pembentukan Tim Pelaksana Kegiatan (TPK) dan Surat Perjanjian Nomor: <strong>{docNumbers.SURAT_PERJANJIAN}</strong> tanggal {tgl(docDates.SURAT_PERJANJIAN)}.
                </p>

                <p className="text-justify mb-2 text-[9pt]">
                  Telah secara bersama-sama antara TPK dan Penyedia melakukan pemeriksaan atas hasil pelaksanaan pekerjaan pengadaan <strong>{uraianBelanja}</strong> yang telah dikerjakan oleh Penyedia.
                </p>

                <p className="text-[9pt] font-semibold mb-1">
                  {kalimatPembuka('Hasil Pemeriksaan tersebut adalah sebagai berikut:')}
                </p>
                <div
                  className="text-[9pt] mb-4 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        'Bahwa pelaksanaan pekerjaan telah dilaksanakan sesuai dengan spesifikasi teknis yang ditentukan dengan baik sebagaimana tertuang dalam surat perjanjian',
                        'Pelaksanaan pekerjaan telah mencapai kemajuan hasil sebesar 100% (seratus persen)',
                        'Berdasarkan hasil pemeriksaan tersebut maka pekerjaan dapat diterima',
                      ],
                      { tingkat: 1, mode: 'butir', penghubung: 'dan', skema: 'surat', asHtml: true }
                    ),
                  }}
                />

                {/* Paragraf Penutup & Blok Tanda Tangan (Utuh bersama penutup agar tidak terbelah / tidak ada halaman yang hanya berisi tanda tangan) */}
                <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mt-4">
                  <p className="text-justify text-[9pt] mb-4" style={{ textAlign: 'justify', marginBottom: '16px' }}>
                    Demikian Berita Acara ini dibuat rangkap 2 (dua) masing-masing bermaterai cukup dan mempunyai kekuatan hukum yang sama untuk dipertanggungjawabkan sesuai dengan peraturan perundang-undangan yang berlaku.
                  </p>

                  {/* Satu <table> 100% tanpa border (Bagian A: Kiri Penyedia 40%, Kanan TPK 60%; Bagian B: Colspan 2 Mengetahui) */}
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      border: 'none',
                      breakInside: 'avoid',
                      pageBreakInside: 'avoid',
                      fontFamily: 'Arial, sans-serif',
                      fontSize: '9pt',
                    }}
                  >
                    <tbody>
                      {/* Bagian A: dua kolom (kiri 40%, kanan 60%) */}
                      <tr>
                        {/* Kolom kiri: Penyedia (40%) */}
                        <td
                          style={{
                            width: '40%',
                            verticalAlign: 'top',
                            textAlign: 'center',
                            border: 'none',
                            padding: '0 8px 0 0',
                          }}
                        >
                          <p style={{ margin: 0, fontWeight: 'bold' }}>Penyedia</p>
                          <p style={{ margin: 0, fontWeight: 'bold', textTransform: 'uppercase' }}>{namaUsaha}</p>
                          <div style={{ height: '70px' }} />
                          <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline', textTransform: 'uppercase' }}>
                            {namaPimpinan}
                          </p>
                        </td>

                        {/* Kolom kanan: Tim Pelaksana Kegiatan (TPK) (60%) */}
                        <td
                          style={{
                            width: '60%',
                            verticalAlign: 'top',
                            textAlign: 'left',
                            border: 'none',
                            padding: '0 0 0 12px',
                          }}
                        >
                          <p style={{ margin: '0 0 8px 0', fontWeight: 'bold', textAlign: 'center' }}>
                            Tim Pelaksana Kegiatan (TPK)
                          </p>
                          {/* Tanda tangan TPK dicantumkan 3 orang saja: Ketua, Sekretaris, dan 1 Anggota TPK */}
                          <table style={{ width: '100%', borderCollapse: 'collapse', border: 'none', fontSize: '9pt' }}>
                            <tbody>
                              {tpkMemberList.slice(0, 3).map((m) => (
                                <tr key={m.no} style={{ height: '38px', border: 'none' }}>
                                  <td
                                    style={{
                                      width: '32%',
                                      verticalAlign: 'middle',
                                      border: 'none',
                                      padding: '2px 0',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {m.no}. {m.label}
                                  </td>
                                  <td
                                    style={{
                                      width: '3%',
                                      verticalAlign: 'middle',
                                      textAlign: 'center',
                                      border: 'none',
                                      padding: '2px',
                                    }}
                                  >
                                    :
                                  </td>
                                  <td
                                    style={{
                                      width: '33%',
                                      verticalAlign: 'middle',
                                      border: 'none',
                                      padding: '2px 0 2px 6px',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    <span
                                      style={{
                                        fontWeight: 'bold',
                                        textDecoration: 'underline',
                                        textTransform: 'uppercase',
                                      }}
                                    >
                                      {m.nama}
                                    </span>
                                  </td>
                                  <td
                                    style={{
                                      width: '32%',
                                      verticalAlign: 'middle',
                                      border: 'none',
                                      padding: '2px 0 2px 8px',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    <span style={{ letterSpacing: '1.5px', color: '#111' }}>
                                      ................................
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>

                      {/* Spacer antara Bagian A dan Bagian B */}
                      <tr>
                        <td colSpan={2} style={{ height: '24px', border: 'none' }} />
                      </tr>

                      {/* Bagian B: baris baru, colspan 2, rata tengah */}
                      <tr>
                        <td
                          colSpan={2}
                          style={{
                            textAlign: 'center',
                            verticalAlign: 'top',
                            border: 'none',
                            padding: 0,
                          }}
                        >
                          <p style={{ margin: 0 }}>Mengetahui,</p>
                          <p style={{ margin: 0, fontWeight: 600 }}>{jabatanPka} selaku Pelaksana Kegiatan Anggaran</p>
                          <div style={{ height: '60px' }} />
                          <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline', textTransform: 'uppercase' }}>
                            {namaPka}
                          </p>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 7: BAST HASIL PEKERJAAN (BAST-HP)                 */}
            {/* (NOTE: Strictly placed BEFORE BA Pembayaran)             */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'BAST_HP') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-4">
                  <h3 className="font-bold uppercase text-[13pt]">BERITA ACARA SERAH TERIMA HASIL PEKERJAAN</h3>
                  <p className="font-mono text-[10pt] font-semibold">Nomor : {docNumbers.BAST_HP}</p>
                  <p className="text-[10pt]">Tanggal : {tgl(docDates.BAST_HP)}</p>
                  <p className="text-[10pt] font-semibold mt-1">PEKERJAAN : {bungkusKataPanjang(namaPekerjaan)}</p>
                </div>

                <p className="text-justify mb-3 text-[9pt]">
                  Pada hari ini <strong>{hariTanggalHuruf(docDates.BAST_HP)}</strong> dengan mengambil tempat di Desa {namaDesa} telah dilaksanakan serah terima hasil pelaksanaan Pekerjaan antara:
                </p>

                <div className="text-[9pt] space-y-2 mb-4 pl-2">
                  <table className="w-full">
                    <tbody>
                      <tr>
                        <td className="w-6 align-top font-bold">I.</td>
                        <td className="w-24 align-top">Nama</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-bold">{namaPka}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Jabatan</td>
                        <td>:</td>
                        <td>{jabatanPka}, sebagai Pelaksana Kegiatan Anggaran</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Alamat</td>
                        <td>:</td>
                        <td>Desa {namaDesa} Kecamatan {kecamatan} Kabupaten {kabupaten}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td colSpan={3} className="pt-1 font-semibold italic">
                          Selaku Pelaksana Kegiatan Anggaran, selanjutnya disebut PIHAK PERTAMA
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full pt-2">
                    <tbody>
                      <tr>
                        <td className="w-6 align-top font-bold">II.</td>
                        <td className="w-24 align-top">Nama</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-bold">{namaPimpinan}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Jabatan</td>
                        <td>:</td>
                        <td>{jabatanPimpinan}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Alamat</td>
                        <td>:</td>
                        <td>{alamatUsaha}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td colSpan={3} className="pt-1 font-semibold italic">
                          Selaku Penyedia, selanjutnya disebut PIHAK KEDUA
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div
                  className="text-[9pt] mb-4 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        `PIHAK PERTAMA menyatakan bahwa telah memeriksa dan menerima hasil Pekerjaan yang dikerjakan oleh PIHAK KEDUA, sebagaimana tercantum dalam Berita Acara Pemeriksaan Hasil Pekerjaan, dalam keadaan baik dan sesuai dengan Surat Perjanjian Nomor: ${docNumbers.SURAT_PERJANJIAN} Tanggal: ${tgl(docDates.SURAT_PERJANJIAN)}.`,
                        `PIHAK KEDUA menyerahkan kepada PIHAK PERTAMA dan PIHAK PERTAMA menerima dari PIHAK KEDUA seluruh pekerjaan pengadaan ${uraianBelanja} dalam keadaan baik.`,
                      ],
                      { mode: 'paragraf', asHtml: true }
                    ),
                  }}
                />

                <p className="text-justify text-[9pt] mb-6">
                  Demikian Berita Acara ini dibuat rangkap 2 (dua) masing-masing bermaterai cukup dan mempunyai kekuatan hukum yang sama untuk dipertanggungjawabkan sesuai dengan peraturan perundang-undangan yang berlaku.
                </p>

                {/* Signatures */}
                <div className="mt-8 signature-block" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  <div className="flex justify-between items-start text-[10pt]">
                    <div className="text-center w-5/12">
                      <p className="font-bold uppercase">PIHAK KEDUA</p>
                      <p className="text-[9pt]">{jabatanPimpinan}</p>
                      <div className="h-16" />
                      <p className="font-bold underline uppercase">{namaPimpinan}</p>
                    </div>

                    <div className="text-center w-5/12">
                      <p className="font-bold uppercase">PIHAK PERTAMA</p>
                      <p className="text-[9pt]">{jabatanPka}</p>
                      <div className="h-16" />
                      <p className="font-bold underline uppercase">{namaPka}</p>
                    </div>
                  </div>

                  <div className="text-center text-[10pt] mt-6">
                    <p>Mengetahui,</p>
                    <p className="font-bold uppercase">Kepala Desa {namaDesa}</p>
                    <p className="text-[9pt]">selaku Pemegang Kekuasaan Pengelolaan Keuangan Desa</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaKepalaDesa}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 8: BA PEMBAYARAN KE PENYEDIA (BA-PKP)             */}
            {/* (NOTE: Strictly placed AFTER BAST)                       */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'BA_PEMBAYARAN_PKP') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                <div className="text-center mb-4">
                  <h3 className="font-bold uppercase text-[13pt]">BERITA ACARA PEMBAYARAN KE PENYEDIA</h3>
                  <p className="font-mono text-[10pt] font-semibold">Nomor : {docNumbers.BA_PEMBAYARAN_PKP}</p>
                  <p className="text-[10pt]">Tanggal : {tgl(docDates.BA_PEMBAYARAN_PKP)}</p>
                </div>

                <p className="text-justify mb-3 text-[9pt]">
                  Pada hari ini <strong>{hariTanggalHuruf(docDates.BA_PEMBAYARAN_PKP)}</strong> dengan mengambil tempat di Desa {namaDesa} telah dilaksanakan pembayaran Pekerjaan antara:
                </p>

                <div className="text-[9pt] space-y-2 mb-4 pl-2">
                  <table className="w-full">
                    <tbody>
                      <tr>
                        <td className="w-6 align-top font-bold">I.</td>
                        <td className="w-24 align-top">Nama</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-bold">{namaPka}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Jabatan</td>
                        <td>:</td>
                        <td>{jabatanPka}, sebagai Pelaksana Kegiatan Anggaran</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Alamat</td>
                        <td>:</td>
                        <td>Desa {namaDesa} Kecamatan {kecamatan} Kabupaten {kabupaten}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td colSpan={3} className="pt-1 font-semibold italic">
                          Selaku Pelaksana Kegiatan Anggaran, selanjutnya disebut PIHAK PERTAMA
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full pt-2">
                    <tbody>
                      <tr>
                        <td className="w-6 align-top font-bold">II.</td>
                        <td className="w-24 align-top">Nama</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-bold">{namaPimpinan}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Jabatan</td>
                        <td>:</td>
                        <td>{jabatanPimpinan}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td>Alamat</td>
                        <td>:</td>
                        <td>{alamatUsaha}</td>
                      </tr>
                      <tr>
                        <td></td>
                        <td colSpan={3} className="pt-1 font-semibold italic">
                          Selaku Penyedia, selanjutnya disebut PIHAK KEDUA
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div
                  className="text-[9pt] mb-4 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        `PIHAK PERTAMA berdasarkan Surat Perjanjian Nomor: ${docNumbers.SURAT_PERJANJIAN} Tanggal: ${tgl(docDates.SURAT_PERJANJIAN)} Pasal 2 atas Pekerjaan telah membayar untuk Pekerjaan kepada PIHAK KEDUA senilai tagihan yang diajukan yaitu sebesar ${rp(totalNegosiasi)} (${terbilang(totalNegosiasi)} rupiah).`,
                        `PIHAK KEDUA berdasarkan Surat Perjanjian Nomor: ${docNumbers.SURAT_PERJANJIAN} Tanggal: ${tgl(docDates.SURAT_PERJANJIAN)} Pasal 2 atas Pekerjaan telah melaksanakan Pekerjaan sesuai permintaan PIHAK PERTAMA dan telah menerima pembayaran atas pekerjaan tersebut senilai tagihan yang diajukan yaitu sebesar ${rp(totalNegosiasi)} (${terbilang(totalNegosiasi)} rupiah).`,
                        `Pembayaran tersebut disaksikan oleh ${namaKepalaDesa} Kepala Desa ${namaDesa} selaku Pemegang Kekuasaan Pengelolaan Keuangan Desa.`,
                      ],
                      { mode: 'paragraf', asHtml: true }
                    ),
                  }}
                />

                <p className="text-justify text-[9pt] mb-6">
                  Demikian Berita Acara ini dibuat rangkap 2 (dua) masing-masing bermaterai cukup dan mempunyai kekuatan hukum yang sama untuk dipertanggungjawabkan sesuai dengan peraturan perundang-undangan yang berlaku.
                </p>

                {/* Signatures */}
                <div className="mt-8 signature-block" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                  <div className="flex justify-between items-start text-[10pt]">
                    <div className="text-center w-5/12">
                      <p className="font-bold uppercase">PIHAK KEDUA</p>
                      <p className="text-[9pt]">{jabatanPimpinan}</p>
                      <div className="h-16" />
                      <p className="font-bold underline uppercase">{namaPimpinan}</p>
                    </div>

                    <div className="text-center w-5/12">
                      <p className="font-bold uppercase">PIHAK PERTAMA</p>
                      <p className="text-[9pt]">{jabatanPka}</p>
                      <div className="h-16" />
                      <p className="font-bold underline uppercase">{namaPka}</p>
                    </div>
                  </div>

                  <div className="text-center text-[10pt] mt-6">
                    <p>Mengetahui,</p>
                    <p className="font-bold uppercase">Kepala Desa {namaDesa}</p>
                    <p className="text-[9pt]">selaku Pemegang Kekuasaan Pengelolaan Keuangan Desa</p>
                    <div className="h-16" />
                    <p className="font-bold underline uppercase">{namaKepalaDesa}</p>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
};
