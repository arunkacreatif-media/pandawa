/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Penerimaan,
  PenerimaanPeserta,
  ProfilDesa,
  Pejabat,
  JenisPenerimaanKategori,
} from '../../types/pbj';
import { formatRibuan, parseDateFlexible, tgl } from '../../utils/formatters';
import { spreadsheetService } from '../../services/spreadsheet';
import { printOrSavePdf } from '../../utils/printHelper';
import { Printer, X, FileSpreadsheet, CheckCircle2 } from 'lucide-react';

export const PENGATURAN_KEY_SEKDES = 'penerimaan_sekretaris_desa';
export const PENGATURAN_KEY_BENDAHARA = 'penerimaan_bendahara_desa';

export interface PenerimaanPrintSheetProps {
  penerimaan: Penerimaan;
  pesertaList: PenerimaanPeserta[];
  profilDesa: ProfilDesa;
  pejabatList?: Pejabat[];
  orientation?: 'landscape' | 'portrait';
}

export function inferKategoriPenerimaan(p?: Partial<Penerimaan>): JenisPenerimaanKategori {
  if (!p) return 'HONORARIUM';
  if (
    p.kategori === 'TRANSPORT' ||
    p.kategori === 'HONORARIUM' ||
    p.kategori === 'INSENTIF' ||
    p.kategori === 'BARANG'
  ) {
    return p.kategori;
  }
  const text = `${p.jenis || ''} ${p.kegiatan || ''}`.toLowerCase();
  if (text.includes('insentif')) return 'INSENTIF';
  if (text.includes('barang')) return 'BARANG';
  if (text.includes('transport')) return 'TRANSPORT';
  return 'HONORARIUM';
}

export function getKategoriPenerimaanLabel(kat: JenisPenerimaanKategori): string {
  switch (kat) {
    case 'TRANSPORT':
      return 'Bantuan Transport';
    case 'HONORARIUM':
      return 'Honorarium';
    case 'INSENTIF':
      return 'Insentif';
    case 'BARANG':
      return 'Barang';
  }
}

export function getKategoriPenerimaanTone(
  kat: JenisPenerimaanKategori
): 'info' | 'warning' | 'success' | 'neutral' {
  switch (kat) {
    case 'TRANSPORT':
      return 'info';
    case 'HONORARIUM':
      return 'warning';
    case 'INSENTIF':
      return 'success';
    case 'BARANG':
      return 'neutral';
  }
}

export function resolvePenandatanganPenerimaan(
  penerimaan: Penerimaan | undefined,
  profilDesa: ProfilDesa,
  pejabatList: Pejabat[] = []
): {
  kepalaDesa: string;
  sekretarisDesa: string;
  bendaharaDesa: string;
} {
  const activePejabat = pejabatList.filter(
    (p) => p.aktif === true || p.aktif === 'TRUE' || p.aktif === 'true'
  );

  const kadesPejabat = activePejabat.find((p) => p.peran === 'KEPALA_DESA');
  const sekdesPejabat = activePejabat.find(
    (p) =>
      p.jabatan.toLowerCase().includes('sekretaris desa') ||
      (p.jabatan.toLowerCase().includes('sekdes') && !p.jabatan.toLowerCase().includes('tpk'))
  );
  const bendaharaPejabat = activePejabat.find(
    (p) =>
      p.jabatan.toLowerCase().includes('bendahara') ||
      p.jabatan.toLowerCase().includes('kaur keuangan')
  );

  let savedLocal: { sekretaris_desa?: string; bendahara_desa?: string } = {};
  try {
    const raw = localStorage.getItem('pbj_desa_penerimaan_penandatangan');
    if (raw) savedLocal = JSON.parse(raw);
  } catch {
    // ignore storage parse error
  }

  const cleanNonPlaceholder = (val: unknown, placeholder: string): string => {
    const s = String(val ?? '').trim();
    if (!s || s.toUpperCase() === placeholder.toUpperCase()) return '';
    return s;
  };

  const cloudSekdes = String(
    spreadsheetService.getPengaturanSync(PENGATURAN_KEY_SEKDES, '')
  ).trim();
  const cloudBendahara = String(
    spreadsheetService.getPengaturanSync(PENGATURAN_KEY_BENDAHARA, '')
  ).trim();

  return {
    kepalaDesa:
      cleanNonPlaceholder(penerimaan?.kepala_desa, 'KEPALA DESA') ||
      String(kadesPejabat?.nama ?? '').trim() ||
      String(profilDesa.kepala_desa ?? '').trim() ||
      'KEPALA DESA',
    sekretarisDesa:
      cleanNonPlaceholder(penerimaan?.sekretaris_desa, 'SEKRETARIS DESA') ||
      cloudSekdes ||
      String(sekdesPejabat?.nama ?? '').trim() ||
      cleanNonPlaceholder(savedLocal.sekretaris_desa, 'SEKRETARIS DESA') ||
      'SEKRETARIS DESA',
    bendaharaDesa:
      cleanNonPlaceholder(penerimaan?.bendahara_desa, 'BENDAHARA DESA') ||
      cloudBendahara ||
      String(bendaharaPejabat?.nama ?? '').trim() ||
      cleanNonPlaceholder(savedLocal.bendahara_desa, 'BENDAHARA DESA') ||
      'BENDAHARA DESA',
  };
}

export const PenerimaanPrintSheet: React.FC<PenerimaanPrintSheetProps> = ({
  penerimaan,
  pesertaList,
  profilDesa,
  pejabatList = [],
  orientation = 'landscape',
}) => {
  const kategori = inferKategoriPenerimaan(penerimaan);
  const isTransport = kategori === 'TRANSPORT';
  const isInsentif = kategori === 'INSENTIF';
  const isBarang = kategori === 'BARANG';

  const namaDesa = String(profilDesa.nama_desa || 'PONCOL').replace(/^Desa\s+/i, '').trim();
  const kecamatan = String(profilDesa.kecamatan || 'PONCOL').trim();
  const kabupaten = String(profilDesa.kabupaten || 'MAGETAN').trim();
  const tempatSurat = String(profilDesa.tempat_surat || namaDesa).replace(/^Desa\s+/i, '').trim();

  const tanggalDoc = tgl(penerimaan.tanggal);
  const tanggalBayar = tgl(penerimaan.tanggal_bayar || penerimaan.tanggal);

  const tahunDoc = useMemo(() => {
    const rawTahun = String(penerimaan.tahun ?? '').trim();
    if (rawTahun) return rawTahun;
    const d = parseDateFlexible(penerimaan.tanggal);
    return String(!isNaN(d.getTime()) ? d.getFullYear() : profilDesa.tahun || new Date().getFullYear());
  }, [penerimaan.tahun, penerimaan.tanggal, profilDesa.tahun]);

  const penandatangan = useMemo(
    () => resolvePenandatanganPenerimaan(penerimaan, profilDesa, pejabatList),
    [penerimaan, profilDesa, pejabatList]
  );

  const tarif = Number(penerimaan.tarif_pph21 ?? 0);

  // Urutkan peserta sesuai urutan jika ada
  const rows = useMemo(() => {
    const sorted = [...pesertaList].sort((a, b) => (Number(a.urutan) || 0) - (Number(b.urutan) || 0));
    return sorted.length > 0
      ? sorted
      : [
          { id: 'empty-1', penerimaan_id: penerimaan.id, nama: '', kedudukan: '', nominal: 0 },
          { id: 'empty-2', penerimaan_id: penerimaan.id, nama: '', kedudukan: '', nominal: 0 },
          { id: 'empty-3', penerimaan_id: penerimaan.id, nama: '', kedudukan: '', nominal: 0 },
          { id: 'empty-4', penerimaan_id: penerimaan.id, nama: '', kedudukan: '', nominal: 0 },
          { id: 'empty-5', penerimaan_id: penerimaan.id, nama: '', kedudukan: '', nominal: 0 },
        ];
  }, [pesertaList, penerimaan.id]);

  // Hitung total baris
  const computedRows = rows.map((row) => {
    const bruto = Math.round(Number(row.nominal) || 0);
    const pph = bruto > 0 && tarif > 0 ? Math.round((bruto * tarif) / 100) : 0;
    const bersih = bruto > 0 ? bruto - pph : 0;
    const isEmptyNominal = bruto <= 0;
    return {
      ...row,
      bruto,
      pph,
      bersih,
      isEmptyNominal,
    };
  });

  const totalBruto = computedRows.reduce((s, r) => s + r.bruto, 0);
  const totalPph = computedRows.reduce((s, r) => s + r.pph, 0);
  const totalBersih = computedRows.reduce((s, r) => s + r.bersih, 0);

  // Tentukan judul sesuai jenis dokumen & gambar referensi
  const subJudulHonor = String(penerimaan.sub_judul ?? '').trim().toUpperCase();
  const kegiatanRaw = String(penerimaan.kegiatan || penerimaan.jenis || '').trim();
  const kegiatanUpper = kegiatanRaw.toUpperCase();
  const kegiatanHonorLine = kegiatanUpper.startsWith('KEGIATAN ')
    ? kegiatanUpper
    : `KEGIATAN ${kegiatanUpper || 'DESA'}`;

  const renderCurrencyCell = (amount: number, isBlankRow: boolean, showDashIfZero = false) => {
    if (isBlankRow) return <span>&nbsp;</span>;
    if (amount === 0 && showDashIfZero) {
      return <div className="text-right tabular-nums">-</div>;
    }
    return (
      <div className="flex items-center justify-between gap-2 tabular-nums">
        <span>Rp</span>
        <span>{formatRibuan(amount)}</span>
      </div>
    );
  };

  const renderTotalCell = (amount: number) => {
    if (amount === 0) {
      return <div className="text-right pr-2 font-bold tabular-nums">-</div>;
    }
    return (
      <div className="flex items-center justify-between gap-2 font-bold tabular-nums">
        <span>Rp</span>
        <span>{formatRibuan(amount)}</span>
      </div>
    );
  };

  return (
    <div
      className={`printable-page ${orientation === 'landscape' ? 'landscape-page' : ''} bg-white text-black mx-auto shadow-md print:shadow-none`}
      style={{
        width: orientation === 'landscape' ? '297mm' : '210mm',
        minHeight: orientation === 'landscape' ? '200mm' : '285mm',
        padding: orientation === 'landscape' ? '12mm 14mm' : '15mm 14mm',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: orientation === 'landscape' ? '10pt' : '9pt',
        lineHeight: 1.35,
      }}
    >
      {/* HEADER DOKUMEN */}
      <div className="text-center font-bold uppercase mb-3 leading-snug">
        {isTransport ? (
          <>
            <div className="text-[11pt]">DAFTAR PENERIMAAN TRANSPORT</div>
            <div className="text-[11pt]">{kegiatanUpper || 'KEGIATAN DESA'}</div>
            <div className="text-[11pt]">
              DESA {namaDesa.toUpperCase()} KECAMATAN {kecamatan.toUpperCase()} KAB{' '}
              {kabupaten.toUpperCase()}
            </div>
          </>
        ) : isInsentif ? (
          <>
            <div className="text-[11pt]">
              {subJudulHonor
                ? `DAFTAR PENERIMAAN INSENTIF ${subJudulHonor}`
                : 'DAFTAR PENERIMAAN INSENTIF'}
            </div>
            <div className="text-[11pt]">{kegiatanHonorLine}</div>
            <div className="text-[11pt]">
              DESA {namaDesa.toUpperCase()} KECAMATAN {kecamatan.toUpperCase()} KABUPATEN{' '}
              {kabupaten.toUpperCase()}
            </div>
            <div className="text-[11pt]">TAHUN {tahunDoc}</div>
          </>
        ) : isBarang ? (
          <>
            <div className="text-[11pt]">
              {subJudulHonor
                ? `DAFTAR PENERIMAAN BARANG/${subJudulHonor}`
                : 'DAFTAR PENERIMAAN BARANG'}
            </div>
            <div className="text-[11pt]">{kegiatanHonorLine}</div>
            <div className="text-[11pt]">
              DESA {namaDesa.toUpperCase()} KECAMATAN {kecamatan.toUpperCase()} KABUPATEN{' '}
              {kabupaten.toUpperCase()}
            </div>
            <div className="text-[11pt]">TAHUN {tahunDoc}</div>
          </>
        ) : (
          <>
            <div className="text-[11pt]">
              {subJudulHonor
                ? `DAFTAR PENERIMAAN HONORARIUM ${subJudulHonor}`
                : 'DAFTAR PENERIMAAN HONORARIUM'}
            </div>
            <div className="text-[11pt]">{kegiatanHonorLine}</div>
            <div className="text-[11pt]">
              DESA {namaDesa.toUpperCase()} KECAMATAN {kecamatan.toUpperCase()} KABUPATEN{' '}
              {kabupaten.toUpperCase()}
            </div>
            <div className="text-[11pt]">TAHUN {tahunDoc}</div>
          </>
        )}
      </div>

      {/* TABEL DAFTAR PENERIMAAN */}
      <table
        className="w-full border-collapse border border-black"
        style={{ fontSize: orientation === 'landscape' ? '9.5pt' : '8.5pt' }}
      >
        <thead>
          <tr className="font-bold text-center">
            <th className="border border-black px-1.5 py-1.5 w-[4%]">NO</th>
            <th className="border border-black px-2 py-1.5 w-[22%]">NAMA</th>
            <th className="border border-black px-2 py-1.5 w-[15%]">
              {isTransport
                ? 'KEDUDUKAN'
                : isBarang
                ? 'KEDUDUKAN / ALAMAT'
                : isInsentif
                ? 'UNSUR / JABATAN'
                : 'UNSUR'}
            </th>
            <th className="border border-black px-2 py-1.5 w-[13%]">PENERIMAAN</th>
            <th className="border border-black px-2 py-1.5 w-[11%]">PPH 21</th>
            <th className="border border-black px-2 py-1.5 w-[15%] leading-tight">
              {isTransport || isBarang ? (
                <>
                  JUMLAH
                  <br />
                  PENERIMAAN
                </>
              ) : (
                <>
                  PENERIMAAN
                  <br />
                  BERSIH
                </>
              )}
            </th>
            <th className="border border-black px-2 py-1.5 w-[20%]" colSpan={2}>
              TANDA TANGAN
            </th>
          </tr>
        </thead>

        <tbody>
          {computedRows.map((row, idx) => {
            const no = idx + 1;
            const isOdd = no % 2 === 1;
            const rowMinHeight = isTransport ? '24px' : '26px';
            return (
              <tr key={row.id || idx} style={{ height: rowMinHeight }}>
                <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                  {no}
                </td>
                <td className="border border-black px-2 py-1 text-left">
                  {row.nama || ''}
                </td>
                <td className="border border-black px-2 py-1 text-left">
                  {row.kedudukan || ''}
                </td>
                <td className="border border-black px-2 py-1">
                  {renderCurrencyCell(row.bruto, row.isEmptyNominal)}
                </td>
                <td className="border border-black px-2 py-1">
                  {renderCurrencyCell(row.pph, row.isEmptyNominal, true)}
                </td>
                <td className="border border-black px-2 py-1">
                  {renderCurrencyCell(row.bersih, row.isEmptyNominal)}
                </td>

                {isTransport ? (
                  <>
                    <td className="border border-black px-1.5 py-1 w-[10%] text-left align-middle tabular-nums">
                      {isOdd ? `${no}.` : ''}
                    </td>
                    <td className="border border-black px-1.5 py-1 w-[10%] text-left align-middle tabular-nums">
                      {!isOdd ? `${no}.` : ''}
                    </td>
                  </>
                ) : (
                  <>
                    <td className="border-y border-l border-black px-2 py-1 w-[10%] text-left align-middle tabular-nums">
                      {isOdd ? `${no}` : ''}
                    </td>
                    <td className="border-y border-r border-black px-2 py-1 w-[10%] text-left align-middle tabular-nums">
                      {!isOdd ? `${no}` : ''}
                    </td>
                  </>
                )}
              </tr>
            );
          })}

          {/* BARIS TOTAL / JUMLAH */}
          <tr>
            <td
              colSpan={3}
              className="border border-black px-2 py-1.5 text-center font-bold uppercase"
            >
              {isTransport ? 'JUMLAH' : 'TOTAL'}
            </td>
            <td className="border border-black px-2 py-1.5">{renderTotalCell(totalBruto)}</td>
            <td className="border border-black px-2 py-1.5">{renderTotalCell(totalPph)}</td>
            <td className="border border-black px-2 py-1.5">{renderTotalCell(totalBersih)}</td>
            <td className="border border-black px-2 py-1.5" colSpan={2} />
          </tr>
        </tbody>
      </table>

      {/* BLOK TANDA TANGAN 3 KOLOM (PKPKD, Koordinator PPKD, Bendahara Desa) */}
      <div
        className="tanpa-pecah signature-block grid grid-cols-3 text-center mt-5 gap-4"
        style={{ fontSize: orientation === 'landscape' ? '9.5pt' : '8.5pt' }}
      >
        <div>
          <div>Mengetahui</div>
          <div>Kepala Desa {namaDesa}</div>
          <div>Selaku PKPKD</div>
          <div className="h-14" />
          <div className="font-bold uppercase">{penandatangan.kepalaDesa}</div>
        </div>

        <div>
          <div>Setuju dibayar</div>
          <div>Sekretaris Desa Selaku</div>
          <div>Koordinator PPKD</div>
          <div className="h-14" />
          <div className="font-bold uppercase">{penandatangan.sekretarisDesa}</div>
        </div>

        <div>
          <div>
            {tempatSurat}, {tanggalDoc}
          </div>
          <div>Lunas Dibayar, {tanggalBayar}</div>
          <div>Bendahara Desa</div>
          <div className="h-14" />
          <div className="font-bold uppercase">{penandatangan.bendaharaDesa}</div>
        </div>
      </div>
    </div>
  );
};

export interface PenerimaanPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  penerimaan: Penerimaan;
  pesertaList: PenerimaanPeserta[];
  profilDesa: ProfilDesa;
  pejabatList?: Pejabat[];
}

export const PenerimaanPrintModal: React.FC<PenerimaanPrintModalProps> = ({
  isOpen,
  onClose,
  penerimaan,
  pesertaList,
  profilDesa,
  pejabatList = [],
}) => {
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [isProcessingPdf, setIsProcessingPdf] = useState(false);
  const [printToast, setPrintToast] = useState(false);

  if (!isOpen || !penerimaan) return null;

  const kategori = inferKategoriPenerimaan(penerimaan);
  const labelKategori =
    kategori === 'TRANSPORT'
      ? 'Daftar Penerimaan Bantuan Transport'
      : kategori === 'INSENTIF'
      ? 'Daftar Penerimaan Insentif'
      : kategori === 'BARANG'
      ? penerimaan.sub_judul
        ? `Daftar Penerimaan Barang/${penerimaan.sub_judul}`
        : 'Daftar Penerimaan Barang'
      : 'Daftar Penerimaan Honorarium';

  const handlePrint = async () => {
    setIsProcessingPdf(true);
    const titleSlug =
      kategori === 'TRANSPORT'
        ? 'Daftar_Penerimaan_Transport'
        : kategori === 'INSENTIF'
        ? 'Daftar_Penerimaan_Insentif'
        : kategori === 'BARANG'
        ? 'Daftar_Penerimaan_Barang'
        : 'Daftar_Penerimaan_Honorarium';
    const ok = await printOrSavePdf({
      elementId: 'printable-area-penerimaan',
      documentTitle: `${titleSlug}_${penerimaan.kegiatan || penerimaan.jenis || 'Desa'}`,
      orientation,
    });
    setIsProcessingPdf(false);
    if (ok) {
      setPrintToast(true);
      setTimeout(() => setPrintToast(false), 3500);
    }
  };

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-neutral-100 rounded-2xl shadow-2xl border border-neutral-300 max-w-[1220px] w-full max-h-[95vh] flex flex-col overflow-hidden print:max-h-none print:border-none print:shadow-none print:bg-white">
        {/* Toolbar Kontrol Cetak */}
        <div className="bg-white border-b border-neutral-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-[#e6f0ec] text-[#1B4D3E] rounded-lg shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-neutral-900 truncate">
                Pratinjau & Cetak: {labelKategori}
              </h3>
              <p className="text-xs text-neutral-500 truncate">
                {penerimaan.kegiatan || penerimaan.jenis} · Desa {profilDesa.nama_desa}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch Orientasi */}
            <div className="inline-flex rounded-lg border border-neutral-300 bg-neutral-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  orientation === 'landscape'
                    ? 'bg-white text-[#1B4D3E] shadow-2xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                A4 Landscape
              </button>
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  orientation === 'portrait'
                    ? 'bg-white text-[#1B4D3E] shadow-2xs font-semibold'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                A4 Portrait
              </button>
            </div>

            {printToast && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                PDF Disimpan
              </span>
            )}

            <button
              type="button"
              onClick={handlePrint}
              disabled={isProcessingPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B4D3E] hover:bg-[#143e32] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors disabled:opacity-60"
            >
              <Printer className="w-4 h-4" />
              <span>{isProcessingPdf ? 'Memproses PDF...' : 'Cetak / Simpan PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors"
              title="Tutup Pratinjau"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Area Pratinjau Dokumen */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-neutral-200/70 print:p-0 print:bg-white">
          <div id="printable-area-penerimaan" className="w-fit mx-auto print:w-full">
            <PenerimaanPrintSheet
              penerimaan={penerimaan}
              pesertaList={pesertaList}
              profilDesa={profilDesa}
              pejabatList={pejabatList}
              orientation={orientation}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
