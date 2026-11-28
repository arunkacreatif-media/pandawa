/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect, useMemo } from 'react';
import { Notulen, ProfilDesa, DaftarHadir, Pejabat, Libur, SpjFotoItem } from '../../types/pbj';
import {
  tgl,
  namaHari,
  bungkusKataPanjang,
  formatRentangWaktuSpj,
  renderDaftar,
  lintDokumen,
  LintFinding,
} from '../../utils/formatters';
import {
  normalizeSpjRecord,
  validateSpjForFinalPrint,
} from '../../utils/spjHelper';
import {
  Printer,
  X,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Users,
  Camera,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import { printOrSavePdf } from '../../utils/printHelper';
import { KopSurat } from './KopSurat';

export type DokumenNotulenType = 'SEMUA' | 'UNDANGAN' | 'DAFTAR_HADIR' | 'NOTULENSI' | 'DOKUMENTASI';

export interface NotulensiPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  notulen: Notulen;
  daftarHadirList?: DaftarHadir[];
  pejabatList?: Pejabat[];
  liburList?: Libur[];
  profilDesa: ProfilDesa;
  initialDoc?: DokumenNotulenType;
}

const escapeHtml = (unsafe: string): string =>
  unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/**
 * Membagi baris Daftar Hadir menjadi halaman-halaman yang rapi.
 * Menjamin halaman terakhir selalu memiliki minimal 3 baris tabel agar tanda tangan
 * tidak pernah terisolasi sendirian pada halaman terakhir.
 */
function paginateDaftarHadir(totalRows: number): number[][] {
  const rows = Array.from({ length: totalRows }, (_, i) => i + 1);
  // Dengan jarak baris 30% lebih rapat (~25px/baris), maks 18 baris + Kop + Info Box + Tanda Tangan muat 1 halaman A4
  if (totalRows <= 18) {
    return [rows];
  }

  const pages: number[][] = [];
  const firstPageCap = 22;
  const nextPageCap = 28;

  pages.push(rows.slice(0, firstPageCap));
  let cursor = firstPageCap;
  while (cursor < rows.length) {
    pages.push(rows.slice(cursor, cursor + nextPageCap));
    cursor += nextPageCap;
  }

  // Halaman terakhir memuat tabel + tanda tangan (maks 18 di hal.1, maks 23 di hal.2+)
  // DAN minimal 3 baris tabel di atas tanda tangan agar tanda tangan tidak pernah sendirian
  const lastIdx = pages.length - 1;
  const maxRowsWithSignature = lastIdx === 0 ? 18 : 23;
  if (pages[lastIdx].length > maxRowsWithSignature) {
    const overflow = pages[lastIdx].splice(lastIdx === 0 ? 16 : 21);
    pages.push(overflow);
  }
  const finalIdx = pages.length - 1;
  if (finalIdx > 0 && pages[finalIdx].length < 3) {
    const need = 3 - pages[finalIdx].length;
    const prev = pages[finalIdx - 1];
    if (prev.length > need + 2) {
      const moved = prev.splice(prev.length - need, need);
      pages[finalIdx] = [...moved, ...pages[finalIdx]];
    }
  }

  return pages;
}

function paginateFotos(fotos: SpjFotoItem[]): SpjFotoItem[][] {
  if (fotos.length <= 3) return [fotos];
  const pages: SpjFotoItem[][] = [];
  for (let i = 0; i < fotos.length; i += 3) {
    pages.push(fotos.slice(i, i + 3));
  }
  return pages;
}

export const NotulensiPrintModal: React.FC<NotulensiPrintModalProps> = ({
  isOpen,
  onClose,
  notulen,
  pejabatList = [],
  liburList = [],
  profilDesa,
  initialDoc = 'SEMUA',
}) => {
  const [selectedDoc, setSelectedDoc] = useState<DokumenNotulenType>(initialDoc);
  const [isDraftMode, setIsDraftMode] = useState(false);
  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [printSuccessToast, setPrintSuccessToast] = useState(false);
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const [forceModalOpen, setForceModalOpen] = useState(false);
  const [lintFindings, setLintFindings] = useState<LintFinding[]>([]);
  const [forceConfirmed, setForceConfirmed] = useState(false);
  const [forceReason, setForceReason] = useState('');

  const printAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedDoc(initialDoc);
    setForceModalOpen(false);
    setForceConfirmed(false);
    setForceReason('');
    setPrintStatus(null);
  }, [initialDoc, isOpen, notulen?.id]);

  const norm = useMemo(() => normalizeSpjRecord(notulen), [notulen]);

  // Resolve nama pejabat dari master PEJABAT bila tersedia
  const pimpinanPejabat = pejabatList.find((p) => p.id === norm.pimpinan_id) ||
    pejabatList.find((p) => p.nama.toLowerCase() === norm.pimpinan_nama.toLowerCase());
  const notulisPejabat = pejabatList.find((p) => p.id === norm.notulis_id) ||
    pejabatList.find((p) => p.nama.toLowerCase() === norm.notulis_nama.toLowerCase());

  const pimpinanNama = pimpinanPejabat?.nama || norm.pimpinan_nama || '';
  const pimpinanJabatan = pimpinanPejabat?.jabatan || norm.pimpinan_jabatan || '';
  const notulisNama = notulisPejabat?.nama || norm.notulis_nama || '';
  const notulisJabatan = notulisPejabat?.jabatan || norm.notulis_jabatan || '';

  const finalCheck = useMemo(
    () => validateSpjForFinalPrint(norm, selectedDoc),
    [norm, selectedDoc]
  );

  if (!isOpen || !notulen) return null;

  const namaDesa = profilDesa.nama_desa || 'Poncol';
  const kecamatan = profilDesa.kecamatan || 'Poncol';
  const kabupaten = profilDesa.kabupaten || 'Magetan';
  const rawTempatSurat = profilDesa.tempat_surat || profilDesa.nama_desa || 'Magetan';
  const tempatSurat = rawTempatSurat.replace(/^Desa\s+/i, '').trim() || 'Magetan';
  const alamatKop = profilDesa.alamat || `Jl. Slamet Riyadi, Desa ${namaDesa}, Kec. ${kecamatan}, Kab. ${kabupaten}`;
  const emailDesa = profilDesa.email || `pemdes${namaDesa.toLowerCase().replace(/\s+/g, '')}@gmail.com`;
  const websiteDesa = profilDesa.website || `${namaDesa.toLowerCase().replace(/\s+/g, '')}.magetan.go.id`;
  const logoUrl = profilDesa.logo_url || 'https://res.cloudinary.com/maswardi/image/upload/v1772681855/magetan_u0plbg.png';
  const kepalaDesa =
    pejabatList.find((p) => p.peran === 'KEPALA_DESA')?.nama ||
    profilDesa.kepala_desa ||
    'Samsuhari';

  const tglUndanganIso = norm.tgl_undangan || norm.tgl_kegiatan || '2026-10-20';
  const tglKegiatanIso = norm.tgl_kegiatan || '2026-10-22';
  const nomorUndangan =
    norm.nomor_undangan ||
    `001/Udg/${profilDesa.kode_desa || '403.401.02'}/${profilDesa.tahun || '2026'}`;
  const namaKegiatan = norm.kegiatan || `Kegiatan Desa ${namaDesa}`;
  const perihalUndangan = `Undangan ${norm.jenis_kegiatan} ${namaKegiatan}`;
  const acaraKegiatan = norm.acara || namaKegiatan;
  const tempatKegiatan = norm.tempat || `Balai Desa ${namaDesa}`;
  const waktuKegiatan = formatRentangWaktuSpj(norm.waktu_mulai, norm.waktu_selesai);

  const uploadedPhotoCount = norm.fotos.filter((f) => Boolean(f.url && f.url.trim())).length;
  const hasPembahasan = norm.uraian_pembahasan_items.some(
    (p) => p.butirAcara.trim() && p.uraian.trim()
  );
  const hasKeputusan = norm.keputusan_items.some((k) => k.keputusan.trim());

  const daftarHadirPages = paginateDaftarHadir(norm.jumlah_baris_hadir);
  const fotoPages = paginateFotos(norm.fotos);

  const executePdfExport = async (draft: boolean) => {
    setIsProcessingPdf(true);
    setPrintStatus(null);
    setPrintSuccessToast(false);
    try {
      const cleanNomor = nomorUndangan.replace(/[^a-zA-Z0-9_-]/g, '_');
      const suffix = draft ? '_DRAF' : '';
      const docTitle = `PANDAWA_SPJ_${selectedDoc}_${cleanNomor}${suffix}`;
      await printOrSavePdf({
        elementId: 'printable-area-notulen',
        documentTitle: docTitle,
        onStart: () => setPrintStatus('Menyiapkan berkas cetak PDF...'),
        onComplete: () => {
          setIsProcessingPdf(false);
          setPrintSuccessToast(true);
          setTimeout(() => setPrintSuccessToast(false), 5000);
        },
        onError: (err) => {
          setIsProcessingPdf(false);
          setPrintStatus(`Kendala saat mencetak: ${err?.message || 'Gagal memproses PDF'}`);
        },
      });
    } catch (err: any) {
      setIsProcessingPdf(false);
      setPrintStatus(`Kendala: ${err?.message || 'Gagal memproses'}`);
    }
  };

  const handleRequestPrint = async (asDraft: boolean) => {
    setIsDraftMode(asDraft);

    if (!asDraft && !finalCheck.valid) {
      setPrintStatus(finalCheck.hardBlocks.join(' '));
      return;
    }

    // Tunggu 1 frame agar mode Draf / Final ter-render sebelum lint HTML DOM
    setTimeout(async () => {
      const areaEl = document.getElementById('printable-area-notulen');
      const htmlStr = areaEl?.innerHTML || '';
      const lintRes = lintDokumen(htmlStr, {
        isSpj: true,
        isDraft: asDraft,
        tanggalUndangan: tglUndanganIso,
        tanggalRapat: tglKegiatanIso,
        jumlahFoto: uploadedPhotoCount,
        hasPembahasan: selectedDoc === 'SEMUA' || selectedDoc === 'NOTULENSI' ? hasPembahasan : true,
        hasKeputusan: selectedDoc === 'SEMUA' || selectedDoc === 'NOTULENSI' ? hasKeputusan : true,
        waktuSelesai: selectedDoc === 'SEMUA' || selectedDoc === 'NOTULENSI' ? norm.waktu_selesai : '12:00',
        pimpinan: pimpinanNama,
        notulis: notulisNama,
      });

      if (!asDraft && !lintRes.valid) {
        setLintFindings(lintRes.temuan);
        setForceConfirmed(false);
        setForceReason('');
        setForceModalOpen(true);
        return;
      }

      await executePdfExport(asDraft);
    }, 50);
  };

  const renderDraftWatermark = () =>
    isDraftMode ? (
      <div
        className="absolute top-[10mm] right-[15mm] border-2 border-red-700 text-red-700 font-bold text-[9pt] px-2.5 py-0.5 tracking-widest uppercase"
        style={{ letterSpacing: '0.12em' }}
      >
        DRAF
      </div>
    ) : null;

  // Render daftar penerima undangan memakai renderDaftar()
  const penerimaHtml =
    norm.penerima_undangan.length > 0
      ? renderDaftar(
          norm.penerima_undangan.map((p) => escapeHtml(p)),
          { mode: 'butir', asHtml: true }
        )
      : '';

  // Render susunan acara memakai renderDaftar()
  const susunanAcaraHtml =
    norm.susunan_acara_items.length > 0
      ? renderDaftar(
          norm.susunan_acara_items.map((s) => escapeHtml(s)),
          { mode: 'paragraf', asHtml: true }
        )
      : '';

  // Render keputusan & tindak lanjut memakai renderDaftar()
  const keputusanHtml =
    norm.keputusan_items.length > 0
      ? renderDaftar(
          norm.keputusan_items.map((k) => {
            const extras: string[] = [];
            if (k.penanggungJawab) extras.push(`Penanggung jawab: ${escapeHtml(k.penanggungJawab)}`);
            if (k.batasWaktu) extras.push(`Batas waktu: ${escapeHtml(k.batasWaktu)}`);
            const suffix = extras.length > 0 ? ` (${extras.join(', ')})` : '';
            return `${escapeHtml(k.keputusan)}${suffix}`;
          }),
          { mode: 'paragraf', asHtml: true }
        )
      : '';

  // Render uraian pembahasan memakai renderDaftar()
  const pembahasanHtml =
    norm.uraian_pembahasan_items.length > 0
      ? renderDaftar(
          norm.uraian_pembahasan_items.map(
            (p) => `<strong>${escapeHtml(p.butirAcara)}</strong> — ${escapeHtml(p.uraian)}`
          ),
          { mode: 'paragraf', asHtml: true }
        )
      : '';

  const renderKop = () => (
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

  return (
    <div className="fixed inset-0 bg-neutral-900/80 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-hidden animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-neutral-300 w-full max-w-5xl h-[95vh] flex flex-col overflow-hidden">
        {/* Top Control Bar */}
        <div className="px-6 py-3.5 bg-white border-b border-neutral-200 flex items-center justify-between shrink-0 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-50 rounded-xl text-emerald-800">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-neutral-900">
                Pratinjau Dokumen SPJ Kegiatan Desa
              </h2>
              <p className="text-xs text-neutral-500">
                Nomor Undangan: <span className="font-mono font-semibold">{nomorUndangan}</span> · Pemerintah Desa {namaDesa}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Mode Toggle Preview */}
            <div className="flex items-center bg-neutral-100 p-0.5 rounded-lg border border-neutral-200 text-[11px]">
              <button
                type="button"
                onClick={() => setIsDraftMode(false)}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  !isDraftMode ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-500'
                }`}
              >
                Tampilan Final
              </button>
              <button
                type="button"
                onClick={() => setIsDraftMode(true)}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  isDraftMode ? 'bg-amber-600 text-white shadow-2xs' : 'text-neutral-500'
                }`}
              >
                Tampilan Draf
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleRequestPrint(true)}
              disabled={isProcessingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Draf</span>
            </button>

            <button
              type="button"
              onClick={() => handleRequestPrint(false)}
              disabled={isProcessingPdf || !finalCheck.valid}
              title={!finalCheck.valid ? finalCheck.hardBlocks.join(' ') : 'Cetak dokumen SPJ final'}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B4D3E] hover:bg-[#143e32] text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isProcessingPdf ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  <span>Memproses PDF...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>Cetak Final (PDF)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-xl transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status / Toast */}
        {printSuccessToast && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2 text-emerald-900 text-xs shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Dokumen PDF berhasil diproses dan disimpan.</span>
          </div>
        )}

        {printStatus && (
          <div className="px-6 py-2.5 bg-red-50 border-b border-red-200 flex items-center justify-between text-red-900 text-xs shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{printStatus}</span>
            </div>
            <button
              type="button"
              onClick={() => setPrintStatus(null)}
              className="text-red-800 hover:text-red-950 font-bold ml-4"
            >
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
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
            Semua (4 Dokumen)
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('UNDANGAN')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 ${
              selectedDoc === 'UNDANGAN'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>1. Undangan</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('DAFTAR_HADIR')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 ${
              selectedDoc === 'DAFTAR_HADIR'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>2. Daftar Hadir ({norm.jumlah_baris_hadir} Baris)</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('NOTULENSI')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 ${
              selectedDoc === 'NOTULENSI'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>3. Notulensi</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedDoc('DOKUMENTASI')}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 ${
              selectedDoc === 'DOKUMENTASI'
                ? 'bg-[#1B4D3E] text-white font-semibold shadow-2xs'
                : 'text-neutral-600 hover:bg-neutral-200/70'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>4. Dokumentasi Foto ({uploadedPhotoCount}/{norm.fotos.length})</span>
          </button>
        </div>

        {/* Document Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-neutral-200/80">
          <div
            ref={printAreaRef}
            id="printable-area-notulen"
            className="space-y-8 print:space-y-0"
            style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
          >
            {/* ======================================================== */}
            {/* DOKUMEN 1: SURAT UNDANGAN RAPAT / MUSYAWARAH             */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'UNDANGAN') && (
              <div className="printable-page spj-page relative bg-white w-[210mm] min-h-[297mm] h-auto p-[20mm_20mm_20mm_25mm] shadow-lg text-black font-['Arial',sans-serif] text-[10pt] leading-relaxed mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                {renderDraftWatermark()}
                {renderKop()}

                <div className="flex justify-end text-[10pt] mb-3">
                  <span>{tempatSurat}, {tgl(tglUndanganIso)}</span>
                </div>

                <div className="flex justify-between items-start gap-4 text-[10pt] mb-4">
                  <table className="w-[52%]">
                    <tbody>
                      <tr>
                        <td className="w-20 align-top">Nomor</td>
                        <td className="w-3 align-top">:</td>
                        <td className="font-semibold">{nomorUndangan}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Lampiran</td>
                        <td className="align-top">:</td>
                        <td>-</td>
                      </tr>
                      <tr>
                        <td className="align-top">Perihal</td>
                        <td className="align-top">:</td>
                        <td className="font-semibold">{bungkusKataPanjang(perihalUndangan)}</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="w-[46%] text-[10pt] leading-snug">
                    <p>Kepada</p>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-bold shrink-0">Yth.</span>
                      <span className="flex-1 border-b border-dotted border-black inline-block min-w-[20mm]" />
                    </div>
                    {penerimaHtml ? (
                      <div
                        className="mt-0.5 text-[9.5pt]"
                        dangerouslySetInnerHTML={{ __html: penerimaHtml }}
                      />
                    ) : (
                      <p className="font-semibold">Bapak/Ibu/Saudara</p>
                    )}
                    <p className="mt-1">Di Tempat</p>
                  </div>
                </div>

                <div className="text-justify text-[10pt] leading-relaxed space-y-3 mb-6">
                  <p className="indent-8">
                    Dengan hormat, kami mengharapkan kehadiran Bapak/Ibu/Saudara pada{' '}
                    {norm.jenis_kegiatan.toLowerCase()} untuk kegiatan{' '}
                    <strong>{bungkusKataPanjang(namaKegiatan)}</strong> yang akan dilaksanakan pada:
                  </p>

                  <table className="ml-8 my-3 text-[10pt]">
                    <tbody>
                      <tr>
                        <td className="w-24 font-medium align-top py-0.5">Hari</td>
                        <td className="w-4 align-top py-0.5">:</td>
                        <td className="font-bold py-0.5">{namaHari(tglKegiatanIso)}</td>
                      </tr>
                      <tr>
                        <td className="font-medium align-top py-0.5">Tanggal</td>
                        <td className="align-top py-0.5">:</td>
                        <td className="font-semibold py-0.5">{tgl(tglKegiatanIso)}</td>
                      </tr>
                      <tr>
                        <td className="font-medium align-top py-0.5">Waktu</td>
                        <td className="align-top py-0.5">:</td>
                        <td className="py-0.5">{waktuKegiatan}</td>
                      </tr>
                      <tr>
                        <td className="font-medium align-top py-0.5">Tempat</td>
                        <td className="align-top py-0.5">:</td>
                        <td className="py-0.5">{tempatKegiatan}</td>
                      </tr>
                      <tr>
                        <td className="font-medium align-top py-0.5">Acara</td>
                        <td className="align-top py-0.5">:</td>
                        <td className="font-semibold py-0.5">{acaraKegiatan || '-'}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="indent-8">
                    Demikian surat undangan ini kami sampaikan. Atas perhatian dan kehadiran Bapak/Ibu/Saudara, kami ucapkan terima kasih.
                  </p>
                </div>

                {/* Tanda Tangan: KEPALA DESA (tanpa teks cadangan) */}
                <div className="mt-10 flex justify-end tanpa-pecah">
                  <div className="w-64 text-center text-[10pt]">
                    <p className="font-semibold">Kepala Desa {namaDesa},</p>
                    <div className="h-[70px]" />
                    <p className="font-bold underline text-[10.5pt] uppercase">{kepalaDesa}</p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 2: DAFTAR HADIR (PAGINASI CERDAS MIN 3 BARIS)    */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'DAFTAR_HADIR') &&
              daftarHadirPages.map((pageRows, pageIdx) => {
                const isFirstPage = pageIdx === 0;
                const isLastPage = pageIdx === daftarHadirPages.length - 1;
                return (
                  <div
                    key={`dh-page-${pageIdx}`}
                    className="printable-page spj-page relative bg-white w-[210mm] min-h-[297mm] h-auto p-[20mm_20mm_20mm_25mm] shadow-lg text-black font-['Arial',sans-serif] text-[9.5pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always"
                  >
                    {renderDraftWatermark()}
                    {isFirstPage && renderKop()}

                    {isFirstPage ? (
                      <>
                        <div className="text-center font-bold mb-3">
                          <h3 className="text-[12pt] underline uppercase tracking-wider">
                            DAFTAR HADIR
                          </h3>
                        </div>

                        <div className="mb-3 text-[9.5pt] border border-black p-2.5">
                          <table className="w-full">
                            <tbody>
                              <tr>
                                <td className="w-32 font-semibold align-top py-0.5">Kegiatan</td>
                                <td className="w-3 align-top py-0.5">:</td>
                                <td className="font-bold py-0.5">{bungkusKataPanjang(namaKegiatan)}</td>
                              </tr>
                              <tr>
                                <td className="font-semibold align-top py-0.5">Hari, Tanggal</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="py-0.5">
                                  {namaHari(tglKegiatanIso)}, {tgl(tglKegiatanIso)}
                                </td>
                              </tr>
                              <tr>
                                <td className="font-semibold align-top py-0.5">Waktu</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="py-0.5">{waktuKegiatan}</td>
                              </tr>
                              <tr>
                                <td className="font-semibold align-top py-0.5">Tempat</td>
                                <td className="align-top py-0.5">:</td>
                                <td className="py-0.5">{tempatKegiatan}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <div className="text-center font-bold mb-2.5">
                        <h3 className="text-[11pt] underline uppercase tracking-wider">
                          DAFTAR HADIR (LANJUTAN)
                        </h3>
                      </div>
                    )}

                    {/* Tabel Daftar Hadir (jarak antar baris ~30% lebih rapat) */}
                    <table className="w-full border-collapse border border-black text-[8.5pt] mb-2">
                      <thead>
                        <tr className="bg-neutral-100 font-bold text-center">
                          <th className="border border-black py-1 px-1.5 w-8">No</th>
                          <th className="border border-black py-1 px-1.5 text-center">Nama Lengkap</th>
                          {norm.tampilkan_lp && (
                            <th className="border border-black py-1 px-1 w-10 text-center">L/P</th>
                          )}
                          <th className="border border-black py-1 px-1.5 text-center w-24">Jabatan / Unsur</th>
                          <th className="border border-black py-1 px-1.5 text-center w-28">Alamat / Instansi</th>
                          <th className="border border-black py-1 px-1.5 w-56" colSpan={2}>
                            Tanda Tangan
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((rowNum) => {
                          const isOdd = rowNum % 2 === 1;
                          return (
                            <tr
                              key={rowNum}
                              className="h-[25px]"
                              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                            >
                              <td className="border border-black py-0.5 px-1 text-center font-mono text-black">
                                {rowNum}
                              </td>
                              <td className="border border-black py-0.5 px-1.5"></td>
                              {norm.tampilkan_lp && <td className="border border-black py-0.5 px-1"></td>}
                              <td className="border border-black py-0.5 px-1.5"></td>
                              <td className="border border-black py-0.5 px-1.5"></td>
                              <td className="border border-black py-0.5 px-1.5 w-28 align-bottom font-mono text-[8pt] text-neutral-800">
                                {isOdd ? `${rowNum}. ............` : ''}
                              </td>
                              <td className="border border-black py-0.5 px-1.5 w-28 align-bottom font-mono text-[8pt] text-neutral-800">
                                {!isOdd ? `${rowNum}. ............` : ''}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {isLastPage && (
                      <div className="tanpa-pecah mt-2">
                        <p className="text-[9.5pt] font-semibold mb-3">
                          Jumlah hadir: ........ orang
                        </p>
                        <div className="flex justify-end">
                          <div className="w-64 text-center text-[10pt]">
                            <p className="text-[9.5pt]">
                              {tempatSurat}, {tgl(tglKegiatanIso)}
                            </p>
                            <p className="font-semibold">Mengetahui,</p>
                            <p className="font-semibold">Kepala Desa {namaDesa},</p>
                            <div className="h-[70px]" />
                            <p className="font-bold underline text-[10.5pt] uppercase">{kepalaDesa}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

            {/* ======================================================== */}
            {/* DOKUMEN 3: NOTULENSI RAPAT / MUSYAWARAH                  */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'NOTULENSI') && (
              <div className="printable-page spj-page relative bg-white w-[210mm] min-h-[297mm] h-auto p-[20mm_20mm_20mm_25mm] shadow-lg text-black font-['Arial',sans-serif] text-[9.5pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always">
                {renderDraftWatermark()}
                {renderKop()}

                <div className="text-center font-bold mb-4">
                  <h3 className="text-[12pt] underline uppercase tracking-wider">
                    NOTULENSI {norm.jenis_kegiatan.toUpperCase()}
                  </h3>
                </div>

                {/* Informasi Rapat Sejajar */}
                <table className="w-full text-[9.5pt] mb-4">
                  <tbody>
                    <tr>
                      <td className="w-36 font-semibold align-top py-0.5">Kegiatan</td>
                      <td className="w-3 align-top py-0.5">:</td>
                      <td className="font-bold py-0.5">{bungkusKataPanjang(namaKegiatan)}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold align-top py-0.5">Hari, Tanggal</td>
                      <td className="align-top py-0.5">:</td>
                      <td className="py-0.5">
                        {namaHari(tglKegiatanIso)}, {tgl(tglKegiatanIso)}
                      </td>
                    </tr>
                    <tr>
                      <td className="font-semibold align-top py-0.5">Waktu</td>
                      <td className="align-top py-0.5">:</td>
                      <td className="py-0.5">{waktuKegiatan}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold align-top py-0.5">Tempat</td>
                      <td className="align-top py-0.5">:</td>
                      <td className="py-0.5">{tempatKegiatan}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold align-top py-0.5">Pimpinan Rapat</td>
                      <td className="align-top py-0.5">:</td>
                      <td className="py-0.5 font-semibold">
                        {pimpinanNama || '-'}
                      </td>
                    </tr>
                    <tr>
                      <td className="font-semibold align-top py-0.5">Notulis</td>
                      <td className="align-top py-0.5">:</td>
                      <td className="py-0.5 font-semibold">
                        {notulisNama || '-'}
                      </td>
                    </tr>
                    <tr>
                      <td className="font-semibold align-top py-0.5">Peserta Hadir</td>
                      <td className="align-top py-0.5">:</td>
                      <td className="py-0.5">
                        {norm.jumlah_hadir && norm.jumlah_hadir > 0
                          ? `${norm.jumlah_hadir} orang`
                          : 'Sesuai daftar hadir terlampir'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* I. SUSUNAN ACARA */}
                <div className="mb-3">
                  <p className="font-bold underline text-[9.5pt] mb-1">I. SUSUNAN ACARA</p>
                  {susunanAcaraHtml ? (
                    <div
                      className="text-[9.5pt]"
                      dangerouslySetInnerHTML={{ __html: susunanAcaraHtml }}
                    />
                  ) : (
                    <p className="text-[9pt] italic text-neutral-500">Belum diisi.</p>
                  )}
                </div>

                {/* II. URAIAN PEMBAHASAN */}
                <div className="mb-3 text-justify text-[9.5pt] leading-relaxed">
                  <p className="font-bold underline text-[9.5pt] mb-1">II. URAIAN PEMBAHASAN</p>
                  {pembahasanHtml ? (
                    <div
                      className="text-[9.5pt]"
                      dangerouslySetInnerHTML={{ __html: pembahasanHtml }}
                    />
                  ) : (
                    <p className="text-[9pt] italic text-neutral-500">Belum diisi oleh operator.</p>
                  )}
                </div>

                {/* III. KEPUTUSAN DAN TINDAK LANJUT */}
                <div className="mb-6 text-justify text-[9.5pt] leading-relaxed">
                  <p className="font-bold underline text-[9.5pt] mb-1.5">
                    III. KEPUTUSAN DAN TINDAK LANJUT
                  </p>
                  {keputusanHtml ? (
                    <div
                      className="text-[9.5pt]"
                      dangerouslySetInnerHTML={{ __html: keputusanHtml }}
                    />
                  ) : (
                    <p className="text-[9pt] italic text-neutral-500">Belum diisi oleh operator.</p>
                  )}
                </div>

                {/* Tanda Tangan: Pimpinan Rapat (kiri) & Notulis (kanan), tanggal di atas */}
                <div className="tanpa-pecah mt-8">
                  <div className="text-right text-[9.5pt] mb-3 pr-4">
                    {tempatSurat}, {tgl(tglKegiatanIso)}
                  </div>
                  <div className="grid grid-cols-2 text-center text-[10pt]">
                    <div>
                      <p className="font-semibold">Pimpinan Rapat,</p>
                      <div className="h-[70px]" />
                      <p className="font-bold underline text-[10.5pt]">
                        {pimpinanNama || '........................'}
                      </p>
                      {pimpinanJabatan && (
                        <p className="text-[9pt]">{pimpinanJabatan}</p>
                      )}
                    </div>

                    <div>
                      <p className="font-semibold">Notulis,</p>
                      <div className="h-[70px]" />
                      <p className="font-bold underline text-[10.5pt]">
                        {notulisNama || '........................'}
                      </p>
                      {notulisJabatan && (
                        <p className="text-[9pt]">{notulisJabatan}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* DOKUMEN 4: DOKUMENTASI FOTO KEGIATAN (1-6 SLOT ASLI)     */}
            {/* ======================================================== */}
            {(selectedDoc === 'SEMUA' || selectedDoc === 'DOKUMENTASI') &&
              fotoPages.map((pageFotos, pageIdx) => {
                const isFirstPage = pageIdx === 0;
                const isLastPage = pageIdx === fotoPages.length - 1;
                return (
                  <div
                    key={`foto-page-${pageIdx}`}
                    className="printable-page spj-page relative bg-white w-[210mm] min-h-[297mm] h-auto p-[20mm_20mm_20mm_25mm] shadow-lg text-black font-['Arial',sans-serif] text-[9.5pt] leading-normal mx-auto print:shadow-none print:m-0 print:p-0 print:w-full print:min-h-0 page-break-after-always"
                  >
                    {renderDraftWatermark()}
                    {isFirstPage && renderKop()}

                    <div className="text-center font-bold mb-2.5">
                      <h3 className="text-[11.5pt] underline uppercase tracking-wider">
                        {isFirstPage ? 'DOKUMENTASI FOTO KEGIATAN' : 'DOKUMENTASI FOTO KEGIATAN (LANJUTAN)'}
                      </h3>
                    </div>

                    {isFirstPage && (
                      <div className="mb-2.5 text-[9pt] border border-black px-3 py-1.5">
                        <table className="w-full">
                          <tbody>
                            <tr>
                              <td className="w-28 font-semibold align-top">Kegiatan</td>
                              <td className="w-3 align-top">:</td>
                              <td className="font-bold">{bungkusKataPanjang(namaKegiatan)}</td>
                            </tr>
                            <tr>
                              <td className="font-semibold align-top">Hari, Tanggal</td>
                              <td className="align-top">:</td>
                              <td>
                                {namaHari(tglKegiatanIso)}, {tgl(tglKegiatanIso)}
                              </td>
                            </tr>
                            <tr>
                              <td className="font-semibold align-top">Waktu</td>
                              <td className="align-top">:</td>
                              <td>{waktuKegiatan}</td>
                            </tr>
                            <tr>
                              <td className="font-semibold align-top">Tempat</td>
                              <td className="align-top">:</td>
                              <td>{tempatKegiatan}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Foto Berjajar Vertikal (Tanpa Sudut Membulat, Tanpa Label 16:9 / FOTO n) */}
                    <div className="space-y-2">
                      {pageFotos.map((foto, fIdx) => {
                        const isVeryLastItem = isLastPage && fIdx === pageFotos.length - 1;
                        const photoBox = (
                          <div className="border border-black p-1.5 bg-white">
                            <div className="flex gap-3 items-start">
                              <div className="w-[68mm] shrink-0">
                                <div className="w-[68mm] h-[38.25mm] border border-black bg-white overflow-hidden flex items-center justify-center">
                                  {foto.url ? (
                                    <img
                                      src={foto.url}
                                      alt={`Foto ${foto.slot}`}
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                  ) : (
                                    <span className="text-[8.5pt] text-neutral-500">
                                      Foto belum diunggah
                                    </span>
                                  )}
                                </div>
                                <p className="text-[8.5pt] font-bold text-center mt-0.5">
                                  Foto {foto.slot}
                                </p>
                              </div>
                              <div className="flex-1 text-[9pt] leading-relaxed">
                                <p className="font-bold border-b border-black pb-0.5 mb-1">
                                  Keterangan
                                </p>
                                <p className="text-black text-justify">
                                  {foto.caption ? foto.caption : foto.url ? '-' : 'Belum ada keterangan foto.'}
                                </p>
                              </div>
                            </div>
                          </div>
                        );

                        if (isVeryLastItem) {
                          return (
                            <div key={`foto-${foto.slot}`} className="tanpa-pecah space-y-2.5">
                              {photoBox}
                              <div className="flex justify-end">
                                <div className="w-64 text-center text-[9.5pt]">
                                  <p className="text-[9pt]">
                                    {tempatSurat}, {tgl(tglKegiatanIso)}
                                  </p>
                                  <p className="font-semibold">Mengetahui,</p>
                                  <p className="font-semibold">Kepala Desa {namaDesa},</p>
                                  <div className="h-[60px]" />
                                  <p className="font-bold underline text-[10pt] uppercase">
                                    {kepalaDesa}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return <div key={`foto-${foto.slot}`}>{photoBox}</div>;
                      })}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Paksa Cetak bila ada temuan lintDokumen */}
      {forceModalOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-start gap-2.5 text-red-700">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold">Peringatan Pemeriksaan Tata Naskah</h3>
                <p className="text-[11px] text-neutral-600 mt-0.5">
                  Ditemukan ketidaksesuaian tata naskah/data berikut sebelum pencetakan final:
                </p>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto bg-red-50 border border-red-200 rounded-lg p-3 space-y-1.5 text-[11px] text-red-900">
              {lintFindings.map((f, i) => (
                <div key={i}>
                  <strong>{f.aturan}:</strong> {f.pesan}
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 font-medium text-neutral-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceConfirmed}
                  onChange={(e) => setForceConfirmed(e.target.checked)}
                />
                <span>Saya sudah memeriksa dan tetap ingin mencetak paksa dokumen ini</span>
              </label>
              {forceConfirmed && (
                <input
                  type="text"
                  value={forceReason}
                  onChange={(e) => setForceReason(e.target.value)}
                  placeholder="Tuliskan alasan cetak paksa (wajib minimal 5 karakter)..."
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setForceModalOpen(false)}
                className="px-3.5 py-2 border border-neutral-300 rounded-lg font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Perbaiki Dulu
              </button>
              <button
                type="button"
                disabled={!forceConfirmed || forceReason.trim().length < 5}
                onClick={async () => {
                  setForceModalOpen(false);
                  await executePdfExport(false);
                }}
                className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white rounded-lg font-semibold disabled:opacity-40 cursor-pointer"
              >
                Paksa Cetak PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
