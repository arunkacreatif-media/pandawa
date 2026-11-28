/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  ProfilDesa,
  Pengadaan,
  PengadaanItem,
  Kegiatan,
  Penyedia,
  Pka,
  Notulen,
  DaftarHadir,
  Penerimaan,
  PenerimaanPeserta,
} from '../../types/pbj';
import {
  formatRupiah,
  formatTanggalIndonesia,
  terbilangRupiah,
  toDdMmYyyy,
} from '../../utils/formatters';
import { Printer, X, FileText, CheckCircle2 } from 'lucide-react';
import { printOrSavePdf } from '../../utils/printHelper';
import { PenerimaanPrintModal } from './PenerimaanPrintModal';

export type DocType =
  | 'surat_penawaran'
  | 'perbandingan'
  | 'notulensi'
  | 'daftar_hadir'
  | 'daftar_penerimaan';

interface PrintModalProps {
  docType: DocType;
  profilDesa: ProfilDesa;
  pengadaan?: Pengadaan;
  items?: PengadaanItem[];
  kegiatan?: Kegiatan;
  penyedia?: Penyedia;
  pka?: Pka;
  notulen?: Notulen;
  daftarHadirList?: DaftarHadir[];
  penerimaan?: Penerimaan;
  penerimaanPesertaList?: PenerimaanPeserta[];
  onClose: () => void;
}

export const PrintModal: React.FC<PrintModalProps> = ({
  docType,
  profilDesa,
  pengadaan,
  items = [],
  kegiatan,
  penyedia,
  pka,
  notulen,
  daftarHadirList = [],
  penerimaan,
  penerimaanPesertaList = [],
  onClose,
}) => {
  const printAreaRef = useRef<HTMLDivElement>(null);

  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [printSuccessToast, setPrintSuccessToast] = useState(false);
  const [printStatus, setPrintStatus] = useState<string | null>(null);

  const handlePrint = async () => {
    setIsProcessingPdf(true);
    setPrintStatus(null);
    setPrintSuccessToast(false);
    try {
      const sanitizedNomor = (pengadaan?.nomor_surat || 'PBJ').replace(/[\/\\?%*:|"<>]/g, '_');
      const docTitle = `PANDAWA_${docType}_${sanitizedNomor}`;
      await printOrSavePdf({
        elementId: 'printable-document',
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

  const getDocTitle = () => {
    switch (docType) {
      case 'surat_penawaran':
        return 'Surat Permintaan Penawaran';
      case 'perbandingan':
        return 'Berita Acara Perbandingan Penawaran';
      case 'notulensi':
        return 'Notulensi Rapat PBJ';
      case 'daftar_hadir':
        return 'Daftar Hadir Rapat';
      case 'daftar_penerimaan':
        return 'Daftar Penerimaan Honorarium & PPh 21';
    }
  };

  if (docType === 'daftar_penerimaan') {
    const targetPenerimaan: Penerimaan = penerimaan || {
      id: 'DRAFT-PEN',
      kegiatan: kegiatan?.nama_kegiatan || 'KEGIATAN DESA',
      jenis: 'Daftar Penerimaan Honorarium',
      kategori: 'HONORARIUM',
      tanggal: pengadaan?.tanggal || toDdMmYyyy(),
      tarif_pph21: 5,
    };
    const filteredPeserta = penerimaan?.id
      ? penerimaanPesertaList.filter((ps) => ps.penerimaan_id === penerimaan.id)
      : penerimaanPesertaList;

    return (
      <PenerimaanPrintModal
        isOpen={true}
        onClose={onClose}
        penerimaan={targetPenerimaan}
        pesertaList={filteredPeserta}
        profilDesa={profilDesa}
      />
    );
  }

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
      {/* Container Dialog */}
      <div className="bg-neutral-100 rounded-xl shadow-2xl border border-neutral-300 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="bg-white px-5 py-3 border-b border-neutral-200 flex items-center justify-between shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-neutral-900">
              Pratinjau Cetak A4: {getDocTitle()}
            </h3>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isProcessingPdf}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B4D3E] hover:bg-[#143e32] disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              title="Cetak langsung atau simpan dokumen sebagai PDF A4 resmi"
            >
              {isProcessingPdf ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Memproses PDF...</span>
                </>
              ) : (
                <>
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / Simpan PDF</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Notifikasi Sukses Pembuatan PDF */}
        {printSuccessToast && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-5 py-2.5 text-xs text-emerald-900 flex items-center justify-between print:hidden">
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
          <div className="bg-amber-50 border-b border-amber-200 px-5 py-2 text-xs text-amber-900 flex items-center justify-between print:hidden">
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

        {/* Scrollable A4 Document Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-neutral-200/80">
          {/* A4 Sheet Container */}
          <div
            ref={printAreaRef}
            id="printable-document"
            className="bg-white w-[210mm] min-h-[297mm] p-[20mm] shadow-lg text-black font-['Arial',sans-serif] text-[12pt] leading-normal relative mx-auto print:shadow-none print:m-0 print:p-[15mm] print:w-full print:min-h-0"
          >
            {/* KOP SURAT RESMI PEMERINTAH DESA */}
            <div className="pb-2 border-b-4 border-double border-neutral-900 mb-6 flex items-center justify-between gap-3">
              {profilDesa.logo_url ? (
                <div className="w-20 shrink-0 flex items-center justify-center">
                  <img
                    src={profilDesa.logo_url}
                    alt={`Logo ${profilDesa.nama_desa}`}
                    className="max-h-24 max-w-20 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
                <div className="w-4 shrink-0" />
              )}

              <div className="flex-1 text-center px-1">
                <h2 className="text-[13pt] font-bold uppercase tracking-wider">
                  PEMERINTAH KABUPATEN {profilDesa.kabupaten.toUpperCase()}
                </h2>
                <h3 className="text-[13pt] font-bold uppercase tracking-wider">
                  KECAMATAN {profilDesa.kecamatan.toUpperCase()}
                </h3>
                <h1 className="text-[16pt] font-bold uppercase tracking-widest mt-0.5">
                  DESA {profilDesa.nama_desa.toUpperCase()}
                </h1>
                <p className="text-[10pt] font-sans text-neutral-800 mt-1">
                  Alamat: {profilDesa.alamat}
                </p>
                <p className="text-[9pt] font-sans text-neutral-600 lowercase">
                  email: {profilDesa.email || '-'} | website: {profilDesa.website || '-'}
                </p>
              </div>

              {profilDesa.logo_url ? (
                <div className="w-20 shrink-0 opacity-0 pointer-events-none" aria-hidden="true" />
              ) : (
                <div className="w-4 shrink-0" />
              )}
            </div>

            {/* DOKUMEN 1: SURAT PERMINTAAN PENAWARAN */}
            {docType === 'surat_penawaran' && (
              <div>
                {/* Tanggal surat kanan atas */}
                <div className="text-right text-[11pt] mb-4">
                  {profilDesa.nama_desa},{' '}
                  {pengadaan?.tanggal
                    ? formatTanggalIndonesia(pengadaan.tanggal, false)
                    : formatTanggalIndonesia(undefined, false)}
                </div>

                {/* Nomor & Tujuan */}
                <div className="grid grid-cols-2 gap-4 mb-6 text-[11pt]">
                  <div>
                    <table className="text-[11pt]">
                      <tbody>
                        <tr>
                          <td className="pr-2 align-top">Nomor</td>
                          <td className="pr-2 align-top">:</td>
                          <td className="font-mono font-bold align-top">
                            {pengadaan?.nomor_surat || '900/PL-PKA/ID-001/11/2026'}
                          </td>
                        </tr>
                        <tr>
                          <td className="pr-2 align-top">Sifat</td>
                          <td className="pr-2 align-top">:</td>
                          <td className="align-top">Penting</td>
                        </tr>
                        <tr>
                          <td className="pr-2 align-top">Lampiran</td>
                          <td className="pr-2 align-top">:</td>
                          <td className="align-top">1 (satu) Berkas</td>
                        </tr>
                        <tr>
                          <td className="pr-2 align-top">Perihal</td>
                          <td className="pr-2 align-top">:</td>
                          <td className="font-bold underline align-top">
                            Permintaan Penawaran Harga Pengadaan Barang/Jasa
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="pl-4">
                    <p>Kepada Yth.</p>
                    <p className="font-bold">{penyedia?.nama || 'Pimpinan Perusahaan'}</p>
                    <p className="font-semibold">{penyedia?.perusahaan || 'Penyedia Barang/Jasa'}</p>
                    <p className="text-[10pt] text-neutral-700">di</p>
                    <p className="pl-4 font-medium">{penyedia?.alamat_perusahaan || 'Tempat'}</p>
                  </div>
                </div>

                {/* Isi Surat */}
                <div className="space-y-3 text-justify text-[11pt] leading-relaxed">
                  <p>Dengan hormat,</p>
                  <p className="indent-8">
                    Sehubungan dengan pelaksanaan Anggaran Pendapatan dan Belanja Desa (APBDes) Pemerintah Desa{' '}
                    {profilDesa.nama_desa} Tahun Anggaran {profilDesa.tahun} untuk pelaksanaan kegiatan:{' '}
                    <strong>{kegiatan?.nama_kegiatan || 'Pengadaan Sarana Prasarana Desa'}</strong>{' '}
                    (Kode Rekening Belanja: <span className="font-mono">{pengadaan?.kode_belanja || '5.2.1.01'}</span>),
                    bersama ini kami mohon Saudara untuk dapat menyampaikan Surat Penawaran Harga bagi barang/jasa
                    dengan rincian spesifikasi sebagai berikut:
                  </p>
                </div>

                {/* Tabel Item Barang */}
                <div className="my-5">
                  <table className="w-full border-collapse border border-neutral-800 text-[10pt]">
                    <thead>
                      <tr className="bg-neutral-100 font-bold text-center">
                        <th className="border border-neutral-800 px-2 py-1.5 w-10">No</th>
                        <th className="border border-neutral-800 px-3 py-1.5 text-left">
                          Uraian Barang / Jasa
                        </th>
                        <th className="border border-neutral-800 px-3 py-1.5 text-left">
                          Spesifikasi Teknis
                        </th>
                        <th className="border border-neutral-800 px-2 py-1.5 w-16">Volume</th>
                        <th className="border border-neutral-800 px-2 py-1.5 w-16">Satuan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="border border-neutral-800 p-3 text-center italic text-neutral-500">
                            Belum ada rincian item pengadaan.
                          </td>
                        </tr>
                      ) : (
                        items.map((item, idx) => (
                          <tr key={item.id || idx}>
                            <td className="border border-neutral-800 px-2 py-1.5 text-center font-mono">
                              {idx + 1}
                            </td>
                            <td className="border border-neutral-800 px-3 py-1.5 font-medium">
                              {item.uraian_barang}
                            </td>
                            <td className="border border-neutral-800 px-3 py-1.5 text-neutral-700 text-[9.5pt]">
                              {item.spesifikasi || '-'}
                            </td>
                            <td className="border border-neutral-800 px-2 py-1.5 text-center font-mono font-bold">
                              {item.volume}
                            </td>
                            <td className="border border-neutral-800 px-2 py-1.5 text-center">
                              {item.satuan}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Ketentuan Surat */}
                <div className="space-y-2 text-justify text-[11pt] leading-relaxed">
                  <p className="indent-8">
                    Surat penawaran harga mohon disampaikan kepada Pelaksana Kegiatan Anggaran (PKA) Desa{' '}
                    {profilDesa.nama_desa} paling lambat 3 (tiga) hari kerja terhitung sejak diterimanya surat
                    permintaan penawaran ini, lengkap dengan rincian harga satuan, total harga, dan masa berlaku
                    penawaran.
                  </p>
                  <p className="indent-8">
                    Demikian surat permintaan penawaran ini kami sampaikan, atas perhatian dan kerja sama Saudara kami
                    ucapkan terima kasih.
                  </p>
                </div>

                {/* Tanda Tangan */}
                <div className="mt-8 pt-4 grid grid-cols-2 text-center text-[11pt]">
                  <div>
                    <p>Mengetahui,</p>
                    <p className="font-semibold">Kepala Desa {profilDesa.nama_desa}</p>
                    <div className="h-20" />
                    <p className="font-bold underline">{profilDesa.kepala_desa}</p>
                  </div>

                  <div>
                    <p>
                      {profilDesa.nama_desa},{' '}
                      {pengadaan?.tanggal
                        ? formatTanggalIndonesia(pengadaan.tanggal, false)
                        : formatTanggalIndonesia(undefined, false)}
                    </p>
                    <p className="font-semibold">Pelaksana Kegiatan Anggaran (PKA)</p>
                    <div className="h-20" />
                    <p className="font-bold underline">
                      {pka?.nama || kegiatan?.pka || 'Bambang Kusuma, S.T.'}
                    </p>
                    <p className="text-[10pt] text-neutral-600">
                      {pka?.jabatan || 'Kasi Kesejahteraan'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* DOKUMEN 2: PERBANDINGAN PENAWARAN */}
            {docType === 'perbandingan' && (
              <div>
                <div className="text-center font-bold mb-4">
                  <h3 className="text-[13pt] underline uppercase">
                    BERITA ACARA PERBANDINGAN & KLARIFIKASI PENAWARAN
                  </h3>
                  <p className="text-[11pt] font-mono mt-0.5">
                    Nomor: {pengadaan?.nomor_perbandingan || `001/PP-PK/${profilDesa.kode_desa}/${profilDesa.tahun}`}
                  </p>
                </div>

                <p className="text-justify text-[11pt] leading-relaxed indent-8 mb-4">
                  Pada hari ini, {pengadaan?.tanggal ? formatTanggalIndonesia(pengadaan.tanggal) : '-'}, bertempat
                  di Kantor Desa {profilDesa.nama_desa}, Tim Pelaksana Kegiatan (TPK) telah melaksanakan pemeriksaan,
                  klarifikasi, dan negosiasi harga penawaran untuk Kegiatan:{' '}
                  <strong>{kegiatan?.nama_kegiatan || '-'}</strong> bersama penyedia{' '}
                  <strong>{penyedia?.perusahaan || '-'}</strong> dengan rincian kesepakatan:
                </p>

                <table className="w-full border-collapse border border-neutral-800 text-[10pt] my-4">
                  <thead>
                    <tr className="bg-neutral-100 font-bold text-center">
                      <th className="border border-neutral-800 p-1.5 w-8">No</th>
                      <th className="border border-neutral-800 p-1.5 text-left">Uraian Barang</th>
                      <th className="border border-neutral-800 p-1.5">Vol</th>
                      <th className="border border-neutral-800 p-1.5">Sat</th>
                      <th className="border border-neutral-800 p-1.5 text-right">Harga Penawaran</th>
                      <th className="border border-neutral-800 p-1.5 text-right">Harga Negosiasi</th>
                      <th className="border border-neutral-800 p-1.5 text-right">Total Disepakati</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => {
                      const finalHrg = item.harga_negosiasi > 0 ? item.harga_negosiasi : item.harga;
                      const subTotal = item.volume * finalHrg;
                      return (
                        <tr key={item.id || idx}>
                          <td className="border border-neutral-800 p-1.5 text-center font-mono">{idx + 1}</td>
                          <td className="border border-neutral-800 p-1.5 font-medium">{item.uraian_barang}</td>
                          <td className="border border-neutral-800 p-1.5 text-center font-mono">{item.volume}</td>
                          <td className="border border-neutral-800 p-1.5 text-center">{item.satuan}</td>
                          <td className="border border-neutral-800 p-1.5 text-right font-mono tabular-nums">
                            {formatRupiah(item.harga, false)}
                          </td>
                          <td className="border border-neutral-800 p-1.5 text-right font-mono font-bold tabular-nums">
                            {formatRupiah(finalHrg, false)}
                          </td>
                          <td className="border border-neutral-800 p-1.5 text-right font-mono font-bold tabular-nums">
                            {formatRupiah(subTotal, false)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="font-bold bg-neutral-100">
                      <td colSpan={6} className="border border-neutral-800 p-2 text-right">
                        TOTAL KESEPAKATAN:
                      </td>
                      <td className="border border-neutral-800 p-2 text-right font-mono text-[11pt]">
                        {formatRupiah(pengadaan?.total || 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <p className="text-[10pt] italic text-neutral-700 mb-6">
                  Terbilang: {terbilangRupiah(pengadaan?.total || 0)}
                </p>

                <div className="grid grid-cols-2 text-center text-[11pt] mt-8">
                  <div>
                    <p className="font-semibold">Penyedia Barang / Jasa,</p>
                    <p className="font-bold">{penyedia?.perusahaan}</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{penyedia?.nama}</p>
                    <p className="text-[10pt]">{penyedia?.jabatan}</p>
                  </div>

                  <div>
                    <p className="font-semibold">Ketua Tim Pelaksana Kegiatan (TPK),</p>
                    <p className="font-bold">Desa {profilDesa.nama_desa}</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{kegiatan?.ketua_tpk || 'Ketua TPK'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* DOKUMEN 3: NOTULENSI RAPAT KEGIATAN DESA */}
            {docType === 'notulensi' && (
              <div>
                <div className="text-center font-bold mb-4">
                  <h3 className="text-[13pt] underline uppercase">NOTULENSI RAPAT / MUSYAWARAH KEGIATAN</h3>
                  <p className="text-[11pt] font-mono mt-0.5">
                    Nomor: {notulen?.nomor || `001/Note/${profilDesa.kode_desa}/${profilDesa.tahun}`}
                  </p>
                </div>

                <div className="space-y-2 text-[11pt] mb-5">
                  <p><strong>Kegiatan:</strong> {notulen?.kegiatan || kegiatan?.nama_kegiatan || '-'}</p>
                  <p><strong>Hari/Tanggal:</strong> {formatTanggalIndonesia(notulen?.tgl_kegiatan || pengadaan?.tanggal)}</p>
                  <p><strong>Waktu:</strong> {notulen?.waktu || '09:00 WIB s/d Selesai'}</p>
                  <p><strong>Tempat:</strong> {notulen?.tempat || `Aula Kantor Desa ${profilDesa.nama_desa}`}</p>
                  <p><strong>Pimpinan Rapat:</strong> {notulen?.pimpinan || profilDesa.kepala_desa}</p>
                  <p><strong>Notulis:</strong> {notulen?.notulis || 'Sekretaris Desa'}</p>
                  <p><strong>Peserta Hadir:</strong> Sesuai Daftar Hadir Terlampir</p>
                </div>

                <h4 className="font-bold text-[11pt] border-b border-neutral-400 pb-1 mb-2">
                  RINGKASAN & KESIMPULAN RAPAT:
                </h4>
                <div className="space-y-2 text-[11pt] text-justify leading-relaxed mb-6">
                  <p>1. {notulen?.ringkasan_1 || 'Disepakati rencana pelaksanaan kegiatan serta pembagian peran dan tanggung jawab unsur pelaksana di desa.'}</p>
                  <p>2. {notulen?.ringkasan_2 || 'Seluruh peserta menyetujui jadwal, lokasi, serta mekanisme pelaksanaan kegiatan agar berjalan tertib dan akuntabel.'}</p>
                  <p>3. {notulen?.ringkasan_3 || 'Hasil kesepakatan rapat menjadi dasar pelaksanaan kegiatan dan kelengkapan administrasi pertanggungjawaban desa.'}</p>
                </div>

                <div className="grid grid-cols-2 text-center text-[11pt] mt-8">
                  <div>
                    <p className="font-semibold">Mengetahui,</p>
                    <p className="font-semibold">Kepala Desa {profilDesa.nama_desa}</p>
                    <div className="h-16 flex items-center justify-center">
                      <span className="text-[8pt] text-neutral-300 italic">[Tanda Tangan & Stempel]</span>
                    </div>
                    <p className="font-bold underline uppercase">{profilDesa.kepala_desa}</p>
                  </div>
                  <div>
                    <p>{profilDesa.nama_desa}, {formatTanggalIndonesia(notulen?.tgl_kegiatan || pengadaan?.tanggal, false)}</p>
                    <p className="font-semibold">Notulis,</p>
                    <div className="h-16 flex items-center justify-center">
                      <span className="text-[8pt] text-neutral-300 italic">[Tanda Tangan]</span>
                    </div>
                    <p className="font-bold underline">{notulen?.notulis || 'Sekretaris Desa'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* DOKUMEN 4: DAFTAR HADIR (Header baku, kolom tabel kosong kecuali No & Tanda Tangan) */}
            {docType === 'daftar_hadir' && (
              <div>
                <div className="text-center font-bold mb-4">
                  <h3 className="text-[13pt] underline uppercase">DAFTAR HADIR PESERTA KEGIATAN</h3>
                  <p className="text-[11pt] mt-0.5">
                    Kegiatan: {notulen?.kegiatan || kegiatan?.nama_kegiatan || 'Kegiatan Desa'}
                  </p>
                </div>

                <div className="mb-4 text-[11pt]">
                  <p>Hari/Tanggal: {formatTanggalIndonesia(notulen?.tgl_kegiatan || pengadaan?.tanggal)}</p>
                  <p>Tempat: {notulen?.tempat || `Aula Kantor Desa ${profilDesa.nama_desa}`}</p>
                </div>

                <table className="w-full border-collapse border border-neutral-800 text-[10pt] mb-8">
                  <thead>
                    <tr className="bg-neutral-100 font-bold text-center">
                      <th className="border border-neutral-800 p-2 w-10">No</th>
                      <th className="border border-neutral-800 p-2 text-center">Nama Lengkap</th>
                      <th className="border border-neutral-800 p-2 text-center">Jabatan / Unsur</th>
                      <th className="border border-neutral-800 p-2 text-center">Alamat / Instansi</th>
                      <th className="border border-neutral-800 p-2 w-36" colSpan={2}>Tanda Tangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(
                      { length: Math.max(1, Number(notulen?.jumlah_baris_hadir ?? notulen?.jumlah_peserta ?? 15) || 15) },
                      (_, idx) => {
                        const rowNum = idx + 1;
                        const isOdd = idx % 2 === 0;
                        return (
                          <tr key={rowNum} className="h-10">
                            <td className="border border-neutral-800 p-2 text-center font-mono">{rowNum}</td>
                            <td className="border border-neutral-800 p-2"></td>
                            <td className="border border-neutral-800 p-2"></td>
                            <td className="border border-neutral-800 p-2"></td>
                            <td className="border border-neutral-800 p-1.5 w-18 align-bottom font-mono text-[8.5pt] text-neutral-600">
                              {isOdd ? `${rowNum}. .........` : ''}
                            </td>
                            <td className="border border-neutral-800 p-1.5 w-18 align-bottom font-mono text-[8.5pt] text-neutral-600">
                              {!isOdd ? `${rowNum}. .........` : ''}
                            </td>
                          </tr>
                        );
                      }
                    )}
                  </tbody>
                </table>

                <div className="text-right text-[11pt]">
                  <p>
                    {profilDesa.nama_desa},{' '}
                    {formatTanggalIndonesia(notulen?.tgl_kegiatan || pengadaan?.tanggal, false)}
                  </p>
                  <p className="font-semibold">Mengetahui,</p>
                  <p className="font-semibold">Kepala Desa {profilDesa.nama_desa}</p>
                  <div className="h-16 flex items-center justify-center">
                    <span className="text-[8pt] text-neutral-300 italic">[Tanda Tangan & Stempel]</span>
                  </div>
                  <p className="font-bold underline uppercase">{profilDesa.kepala_desa}</p>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
};
