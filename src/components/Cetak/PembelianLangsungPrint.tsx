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
  formatTanggalIndonesia,
  tgl,
  hariTanggalHuruf,
  rp,
  kalimatPembuka,
  renderDaftar,
  lintDokumen,
  bungkusKataPanjang,
} from '../../utils/formatters';
import { Printer, X, FileText, CheckCircle2, AlertTriangle } from 'lucide-react';
import { printOrSavePdf } from '../../utils/printHelper';
import { KopSurat } from './KopSurat';

export interface PembelianLangsungPrintModalProps {
  isOpen?: boolean;
  onClose: () => void;
  documentType?: 'SURAT_PEMBELIAN_LANGSUNG' | 'BA_NEGOSIASI_PL' | 'SEMUA';
  transaksi?: Transaksi;
  items?: TransaksiItem[];
  kegiatan?: Kegiatan | null;
  penyedia?: Penyedia | null;
  pka?: Pejabat | null;
  desa?: Desa | ProfilDesa | null;
  nomorDokumenMap?: Record<string, string>;
  tanggalDokumenMap?: Record<string, string>;
  dataTambahanMap?: Record<string, any>;
  transaksiId?: string;
  profilDesa?: ProfilDesa;
}

export const PembelianLangsungPrintModal: React.FC<PembelianLangsungPrintModalProps> = ({
  isOpen = true,
  onClose,
  documentType = 'SEMUA',
  transaksi: initialTransaksi,
  items: initialItems,
  kegiatan: initialKegiatan,
  penyedia: initialPenyedia,
  pka: initialPka,
  desa: initialDesa,
  nomorDokumenMap: initialNomorMap = {},
  tanggalDokumenMap: initialTanggalMap = {},
  dataTambahanMap: initialDataTambahanMap = {},
  transaksiId,
  profilDesa,
}) => {
  const printAreaRef = useRef<HTMLDivElement>(null);

  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [loadedDetail, setLoadedDetail] = useState<any | null>(null);
  const [loadedForId, setLoadedForId] = useState<string | null>(null);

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
        console.error('Gagal load detail transaksi untuk cetak PL:', err);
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
    initialTransaksi,
    initialItems,
    initialPenyedia,
    initialKegiatan,
    initialPka,
    hasInitialNomor,
    hasInitialTanggal,
  ]);

  // Determine active objects
  const activeTx = loadedDetail?.transaksi || initialTransaksi;
  const activeItems: TransaksiItem[] = (initialItems && initialItems.length > 0)
    ? initialItems
    : (loadedDetail?.items || []);
  const activeKegiatan = initialKegiatan !== undefined && initialKegiatan !== null ? initialKegiatan : loadedDetail?.kegiatan;
  const activePenyedia = initialPenyedia !== undefined && initialPenyedia !== null ? initialPenyedia : loadedDetail?.penyedia;
  const activePka = initialPka !== undefined && initialPka !== null ? initialPka : loadedDetail?.pka;
  const activeDesa = initialDesa !== undefined && initialDesa !== null ? initialDesa : (loadedDetail?.desa || profilDesa);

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
      const docTitle = `PANDAWA_Pembelian_Langsung_${urutStr}`;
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
          <span className="text-xs font-semibold text-neutral-800">Menyiapkan dokumen cetak Pembelian Langsung...</span>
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
  const tempatSurat = (activeDesa as any)?.tempat_surat || (profilDesa as any)?.tempat_surat || 'Poncol';

  // Vendor resolution (tanpa fallback dummy agar selalu sesuai data transaksi)
  const namaPimpinan = activePenyedia?.nama || (activePenyedia as any)?.nama_pimpinan || '-';
  const jabatanPimpinan = activePenyedia?.jabatan || (activePenyedia as any)?.jabatan_pimpinan || 'Pimpinan/Pemilik';
  const namaUsaha = activePenyedia?.perusahaan || (activePenyedia as any)?.nama_usaha || '-';
  const alamatUsaha = activePenyedia?.alamat_perusahaan || (activePenyedia as any)?.alamat || '-';
  const kotaPenyedia = activePenyedia?.kota_penyedia || (activeDesa as any)?.kabupaten || '-';

  // Official resolution
  const namaPka = activePka?.nama || '-';

  // Activity & Job: bersihkan tag (dipilih) dan typo JalanLingkungan
  const rawNamaPekerjaan = activeTx.nama_pekerjaan || activeKegiatan?.nama_kegiatan || '';
  const namaPekerjaan = rawNamaPekerjaan
    ? rawNamaPekerjaan
        .replace(/\(dipilih\)/gi, '')
        .replace(/JalanLingkungan/g, 'Jalan Lingkungan')
        .replace(/\s+/g, ' ')
        .trim()
    : '-';
  const namaKegiatan = activeKegiatan?.nama_kegiatan || activeTx.nama_pekerjaan || '-';
  const uraianBelanja = activeTx.uraian_jenis_belanja || '-';

  // Numbering and urut
  const nomorUrutVal = activeTx?.nomor_urut || (activeTx as any)?.urutan || (initialTransaksi as any)?.nomor_urut || 1;
  const urutStr = String(nomorUrutVal).padStart(3, '0');

  // Document 1: Surat Pembelian Langsung
  const nomorSuratPl = nomorDokumenMap['SURAT_PEMBELIAN_LANGSUNG'] || `900/PL-PKA/ID-${urutStr}/10/${activeTx.tahun || '2026'}`;
  const tglSuratPl = tanggalDokumenMap['SURAT_PEMBELIAN_LANGSUNG'] || activeTx.tanggal_pengadaan || '10/10/2026';

  // Document 2: BA Negosiasi PL
  const nomorBaPl = nomorDokumenMap['BA_NEGOSIASI_PL'] || `${urutStr}/BA-NH/PKA/10/${activeTx.tahun || '2026'}`;
  const tglBaPl = tanggalDokumenMap['BA_NEGOSIASI_PL'] || activeTx.tanggal_pengadaan || '10/10/2026';

  // Calculation (WITH DEFECT FIX: never 0 for total negosiasi!)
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
    return {
      ...it,
      vol,
      hrgSat,
      hrgNego,
      jmlPenawaran,
      jmlNegosiasi,
    };
  });

  const tempatNegosiasi = dataTambahanMap['tempat_pertemuan'] || alamatUsaha;

  return (
    <div className="fixed inset-0 bg-neutral-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
      {/* Container Dialog */}
      <div className="bg-neutral-100 rounded-2xl shadow-2xl border border-neutral-300 max-w-5xl w-full max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="bg-white px-6 py-3.5 border-b border-neutral-200 flex items-center justify-between shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 text-emerald-800 rounded-lg">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Pratinjau Dokumen Cetak A4: Pembelian Langsung
              </h3>
              <p className="text-[11px] text-neutral-500">
                Nomor Urut #{urutStr} · {documentType === 'SEMUA'
                  ? '2 Dokumen: Surat Pembelian Langsung & Berita Acara Negosiasi Harga'
                  : documentType === 'SURAT_PEMBELIAN_LANGSUNG'
                  ? 'Surat Pembelian Langsung (Blangko Pemesanan)'
                  : 'Berita Acara Negosiasi Harga'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isProcessingPdf}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B4D3E] hover:bg-[#143e32] disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
              title="Cetak langsung atau simpan dokumen sebagai PDF A4 resmi"
            >
              {isProcessingPdf ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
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
              className="p-2 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition cursor-pointer"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Notifikasi Sukses Pembuatan PDF */}
        {printSuccessToast && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-2.5 text-xs text-emerald-900 flex items-center justify-between print:hidden">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              Dokumen PDF A4 resmi berhasil diproses dan disimpan ke komputer Anda.
            </span>
            <button
              type="button"
              onClick={() => setPrintSuccessToast(false)}
              className="text-emerald-700 hover:text-emerald-900 text-xs font-bold ml-3"
            >
              ✕
            </button>
          </div>
        )}

        {printStatus && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs text-amber-900 flex items-center justify-between print:hidden">
            <span>ℹ️ {printStatus}</span>
            <button
              type="button"
              onClick={() => setPrintStatus(null)}
              className="text-amber-700 hover:text-amber-900 text-xs font-bold ml-3"
            >
              ✕
            </button>
          </div>
        )}

        {/* Scrollable Document Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center gap-8 bg-neutral-300/70">
          <div ref={printAreaRef} id="printable-area" className="w-full flex flex-col items-center gap-8 print:gap-0 print:w-full">
            {/* =========================================================================
                DOKUMEN 1: SURAT PEMBELIAN LANGSUNG (Blangko Pembelian Langsung)
                ========================================================================= */}
            {(documentType === 'SURAT_PEMBELIAN_LANGSUNG' || documentType === 'SEMUA') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal relative mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                {/* KOP SURAT RESMI PEMERINTAH DESA */}
                <KopSurat
                  namaDesa={namaDesa}
                  kecamatan={kecamatan}
                  kabupaten={kabupaten}
                  alamatKop={alamatKop}
                  emailDesa={emailDesa}
                  websiteDesa={websiteDesa}
                  logoUrl={logoUrl}
                />

                {/* Nomor, Lampiran, Perihal (Kiri) & Tujuan (Kanan) */}
                <div className="grid grid-cols-12 gap-2 mb-4 text-[10pt]">
                  <div className="col-span-7 space-y-0.5">
                    <table className="w-full text-[10pt]">
                      <tbody>
                        <tr>
                          <td className="w-20 align-top py-0.5">Nomor</td>
                          <td className="w-3 align-top py-0.5">:</td>
                          <td className="align-top py-0.5 font-mono">{nomorSuratPl}</td>
                        </tr>
                        <tr>
                          <td className="align-top py-0.5">Lampiran</td>
                          <td className="align-top py-0.5">:</td>
                          <td className="align-top py-0.5">-</td>
                        </tr>
                        <tr>
                          <td className="align-top py-0.5">Perihal</td>
                          <td className="align-top py-0.5">:</td>
                          <td className="align-top py-0.5 font-bold underline">
                            Pembelian Langsung
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="col-span-5 text-[10pt] leading-snug">
                    <p className="text-right mb-2">
                      {tempatSurat}, {tgl(tglSuratPl)}
                    </p>
                    <p className="font-bold">Kepada:</p>
                    <p>Yth. {namaPimpinan}</p>
                    <p>{jabatanPimpinan}</p>
                    <p className="font-bold">{namaUsaha}</p>
                    <p className="mt-1 text-[9.5pt]">
                      Di {alamatUsaha}
                    </p>
                  </div>
                </div>

                {/* Paragraf Pembuka */}
                <div className="space-y-2 text-justify text-[10pt] leading-relaxed mb-3">
                  <p className="indent-8">
                    Sehubungan dengan akan dilaksanakan kegiatan {namaKegiatan} yang di dalamnya terdapat Pekerjaan {bungkusKataPanjang(namaPekerjaan)}. Guna mendukung kegiatan tersebut diperlukan pengadaan yang akan kami beli dari Toko Saudara.
                  </p>
                  <p>
                    {kalimatPembuka('Adapun Jenis barang/ jasa, volume, dan spesifikasi teknis yang kami perlukan adalah sebagai berikut:')}
                  </p>
                </div>

                {/* Tabel Barang/Jasa */}
                <div className="my-3">
                  <table className="w-full border-collapse border border-black text-[9.5pt]">
                    <thead>
                      <tr className="text-center font-bold">
                        <th className="border border-black px-2 py-1.5 w-10">NO</th>
                        <th className="border border-black px-3 py-1.5 text-center">Jenis Barang / Jasa</th>
                        <th className="border border-black px-2 py-1.5 w-16 text-center">Volume</th>
                        <th className="border border-black px-2 py-1.5 w-16 text-center">Satuan</th>
                        <th className="border border-black px-2 py-1.5 w-24 text-center">Harga*)<br />(Rp)</th>
                        <th className="border border-black px-2 py-1.5 w-24 text-center">Jumlah Harga*)<br />(Rp)</th>
                        <th className="border border-black px-3 py-1.5 text-center">Ket (Spesifikasi Teknis)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedItems.map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="border border-black px-2 py-1 text-center font-mono">{idx + 1}</td>
                          <td className="border border-black px-3 py-1 font-medium">{item.uraian || (item as any).uraian_barang}</td>
                          <td className="border border-black px-2 py-1 text-center font-mono">{item.vol}</td>
                          <td className="border border-black px-2 py-1 text-center">{item.satuan}</td>
                          <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">
                            {item.hrgSat > 0 ? formatRibuan(item.hrgSat) : ''}
                          </td>
                          <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">
                            {item.jmlPenawaran > 0 ? formatRibuan(item.jmlPenawaran) : ''}
                          </td>
                          <td className="border border-black px-3 py-1 text-[9pt]">{item.spesifikasi || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Paragraf Penutup */}
                <div className="space-y-2 text-justify text-[10pt] leading-relaxed mb-6">
                  <p className="indent-8">
                    Maka apabila saudara berminat dan bersedia melaksanakan pekerjaan yang di dalamnya terdapat kegiatan tersebut, mohon mengisi daftar harga dan jumlahnya pada blangko Pembelian Langsung tersebut.
                  </p>
                  <p className="indent-8">
                    Setelah ada Daftar Harga dari Sdr. maka akan dilakukan negosiasi (tawar menawar) untuk memperoleh harga yang lebih murah.
                  </p>
                  <p className="indent-8">
                    Demikian Blangko Pembelian Langsung ini kami sampaikan atas perhatian Saudara diucapkan terima kasih.
                  </p>
                </div>

                {/* Tanda Tangan Tunggal Kasi/Kaur/TPK */}
                <div className="flex justify-end text-center text-[10pt] mt-8 signature-block page-break-inside-avoid">
                  <div className="w-64">
                    <p>Kasi / Kaur / TPK</p>
                    <div className="h-20" />
                    <p className="font-bold underline uppercase">{namaPka}</p>
                  </div>
                </div>
              </div>
            )}

            {/* =========================================================================
                DOKUMEN 2: BERITA ACARA NEGOSIASI HARGA (PEMBELIAN LANGSUNG)
                ========================================================================= */}
            {(documentType === 'BA_NEGOSIASI_PL' || documentType === 'SEMUA') && (
              <div className="printable-page bg-white w-[210mm] min-h-[297mm] h-auto p-[15mm_20mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-normal relative mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0">
                {/* Header Judul */}
                <div className="text-center mb-4">
                  <h1 className="text-[13pt] font-bold uppercase underline tracking-wide">
                    BERITA ACARA NEGOSIASI HARGA
                  </h1>
                  <table className="mx-auto text-[10pt] mt-1 font-mono">
                    <tbody>
                      <tr>
                        <td className="text-right pr-2">Nomor :</td>
                        <td className="text-left font-bold">{nomorBaPl}</td>
                      </tr>
                      <tr>
                        <td className="text-right pr-2">Tanggal :</td>
                        <td className="text-left font-bold">{tgl(tglBaPl)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Keterangan Pekerjaan */}
                <div className="mb-3 text-[10pt]">
                  <p className="font-bold">
                    PEKERJAAN : {bungkusKataPanjang(namaPekerjaan)}, {uraianBelanja}
                  </p>
                </div>

                {/* Paragraf Pembuka */}
                <div className="space-y-2 text-justify text-[10pt] leading-relaxed mb-3">
                  <p className="indent-8">
                    Pada hari ini <strong>{hariTanggalHuruf(tglBaPl)}</strong> dengan mengambil tempat di {tempatNegosiasi}, kami yang bertanda tangan di bawah ini telah melakukan Negosiasi (Tawar Menawar) Harga atas pekerjaan {namaKegiatan} yang di dalamnya terdapat kegiatan {bungkusKataPanjang(namaPekerjaan)}.
                  </p>
                  <p>
                    {kalimatPembuka(`Rapat antara Pelaksana Kegiatan Anggaran dengan pihak Penyedia Barang/Jasa dari ${namaUsaha} yang dihadiri/diwakili oleh Sdr. ${namaPimpinan} menyatakan hal\u2011hal sebagai berikut:`)}
                  </p>
                </div>

                {/* Poin-Poin Kesepakatan */}
                <div
                  className="text-[10pt] mb-3 text-justify"
                  dangerouslySetInnerHTML={{
                    __html: renderDaftar(
                      [
                        `Bahwa pihak Penyedia Barang/Jasa dari ${namaUsaha}, ${alamatUsaha} menyatakan telah mengisi/menyampaikan secara langsung daftar harga yang berkaitan dengan proses pekerjaan ${bungkusKataPanjang(namaPekerjaan)}.`,
                        `Bahwa pihak Penyedia Barang/Jasa dari ${namaUsaha}, ${alamatUsaha} menyambut baik dan mengucapkan terima kasih atas kepercayaan yang telah diberikan selama ini dan semoga kerja sama yang telah berjalan dapat dilanjutkan.`,
                      ],
                      { mode: 'paragraf', asHtml: true }
                    ),
                  }}
                />
                <p className="indent-8 mt-1 text-[10pt]">
                  {kalimatPembuka('Adapun mengenai daftar harga yang telah disampaikan, disepakati adanya pengurangan (harga yang lebih murah) menjadi harga negosiasi sebagai berikut:')}
                </p>

                {/* Tabel Komparasi Negosiasi Harga (DEFECT FIX: JUMLAH HARGA NEGOSIASI TERHITUNG!) */}
                <div className="my-3">
                  <table className="w-full border-collapse border border-black text-[9.5pt]">
                    <thead>
                      <tr className="text-center font-bold">
                        <th className="border border-black px-2 py-1.5 w-10">No</th>
                        <th className="border border-black px-3 py-1.5 text-center">Jenis Barang / Jasa</th>
                        <th className="border border-black px-2 py-1.5 w-14 text-center">VOL</th>
                        <th className="border border-black px-2 py-1.5 w-16 text-center">Satuan</th>
                        <th className="border border-black px-2 py-1.5 w-24 text-center">Harga *)</th>
                        <th className="border border-black px-2 py-1.5 w-24 text-center">Jumlah Harga</th>
                        <th className="border border-black px-2 py-1.5 w-24 text-center">Harga Negosiasi</th>
                        <th className="border border-black px-2 py-1.5 w-28 text-center">Jumlah Harga Negosiasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedItems.map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="border border-black px-2 py-1 text-center font-mono">{idx + 1}</td>
                          <td className="border border-black px-3 py-1 font-medium">{item.uraian || (item as any).uraian_barang}</td>
                          <td className="border border-black px-2 py-1 text-center font-mono">{item.vol}</td>
                          <td className="border border-black px-2 py-1 text-center">{item.satuan}</td>
                          <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">{formatRibuan(item.hrgSat)}</td>
                          <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">{formatRibuan(item.jmlPenawaran)}</td>
                          <td className="border border-black px-2 py-1 text-right font-mono tabular-nums">{formatRibuan(item.hrgNego)}</td>
                          {/* CRITICAL FIX: Dihitung dari Volume x Harga Negosiasi (bukan 0 seperti bug di PDF contoh!) */}
                          <td className="border border-black px-2 py-1 text-right font-mono font-bold tabular-nums">
                            {formatRibuan(item.jmlNegosiasi)}
                          </td>
                        </tr>
                      ))}
                      {/* Baris Total / JUMLAH */}
                      <tr className="font-bold bg-neutral-50/50">
                        <td colSpan={5} className="border border-black px-3 py-1.5 text-center font-bold uppercase">
                          JUMLAH
                        </td>
                        <td className="border border-black px-2 py-1.5 text-right font-mono tabular-nums">
                          {formatRibuan(totalPenawaran)}
                        </td>
                        <td className="border border-black px-2 py-1.5 text-center bg-neutral-100">-</td>
                        {/* CRITICAL FIX: Total negosiasi harus 5.825.000 bukan 0! */}
                        <td className="border border-black px-2 py-1.5 text-right font-mono font-bold tabular-nums">
                          {formatRibuan(totalNegosiasi)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[9pt] italic mt-1 text-black">
                    *) Catatan: Harga tersebut sudah termasuk pajak-pajak yang berlaku
                  </p>
                </div>

                {/* Poin 3 & Penutup */}
                <div className="space-y-2 text-justify text-[10pt] leading-relaxed mb-4">
                  <div className="flex items-start gap-2">
                    <span className="w-5 shrink-0">3.</span>
                    <p>
                      Selanjutnya masing-masing pihak bersepakat untuk menuangkan proses pembelian langsung ini dalam bentuk pembelian berupa setruk/nota/kuitansi, atas nama Pelaksana Kegiatan Anggaran.
                    </p>
                  </div>
                  <p className="indent-8">
                    Demikian Berita Acara Negosiasi ini dibuat rangkap 2 (dua) dan mempunyai kekuatan hukum yang sama untuk dipertanggungjawabkan sesuai peraturan perundang-undangan yang berlaku.
                  </p>
                </div>

                {/* Tanda Tangan Dual: Direktur Penyedia & Pelaksana Kegiatan Anggaran */}
                <div className="grid grid-cols-2 text-center text-[10pt] mt-6 pt-2 signature-block page-break-inside-avoid">
                  <div className="px-4">
                    <p>{jabatanPimpinan}</p>
                    <div className="h-20" />
                    <p className="font-bold uppercase underline">{namaPimpinan}</p>
                  </div>

                  <div className="px-4">
                    <p>Pelaksana Kegiatan Anggaran</p>
                    <div className="h-20" />
                    <p className="font-bold uppercase underline">{namaPka}</p>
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
