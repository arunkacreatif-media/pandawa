/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Receipt,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Bidang, Kegiatan, KodeBelanja, Pka } from '../../types/pbj';
import { spreadsheetService } from '../../services/spreadsheet';
import { formatRupiah } from '../../utils/formatters';
import {
  buildKegiatanImportPayloads,
  downloadKegiatanExcelTemplate,
  parseKegiatanExcelFile,
  type ParsedKegiatanImportItem,
} from '../../utils/kegiatanExcel';
import { StatusBadge } from '../ui/StatusBadge';
import { useToast } from '../ui/ToastContext';

interface KegiatanImportModalProps {
  open: boolean;
  existingKegiatan: Kegiatan[];
  bidangList: Bidang[];
  pkaList: Pka[];
  kodeBelanjaList: KodeBelanja[];
  createdBy: string;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export const KegiatanImportModal: React.FC<KegiatanImportModalProps> = ({
  open,
  existingKegiatan,
  bidangList,
  pkaList,
  kodeBelanjaList,
  createdBy,
  onClose,
  onImported,
}) => {
  const { toastSuccess, toastError } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [formatDetected, setFormatDetected] = useState<'single_sheet' | 'dual_sheet'>('single_sheet');
  const [parsedItems, setParsedItems] = useState<ParsedKegiatanImportItem[]>([]);
  const [skippedRows, setSkippedRows] = useState(0);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Reset saat modal ditutup/dibuka ulang
  useEffect(() => {
    if (!open) {
      setFileName(null);
      setParsedItems([]);
      setSkippedRows(0);
      setSkipDuplicates(true);
      setExpandedKey(null);
      setParseError(null);
      setIsParsing(false);
      setIsImporting(false);
      setIsDragging(false);
    }
  }, [open]);

  // Tutup dengan Escape bila tidak sedang menyimpan
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isImporting, onClose]);

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await downloadKegiatanExcelTemplate({
        bidangList,
        pkaList,
        kodeBelanjaList,
      });
      toastSuccess('Template Excel Kegiatan & Pagu berhasil diunduh.');
    } catch (err: any) {
      toastError(`Gagal mengunduh template Excel: ${err?.message || 'kesalahan tidak diketahui'}`);
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const processFile = async (file: File) => {
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls')) {
      setParseError('Format berkas tidak didukung. Gunakan berkas Excel berformat .xlsx atau .xls.');
      return;
    }

    setIsParsing(true);
    setParseError(null);
    try {
      const buffer = await file.arrayBuffer();
      const result = await parseKegiatanExcelFile(buffer, {
        existingKegiatan,
        bidangList,
        kodeBelanjaList,
        defaultPka: pkaList[0]?.nama || '',
      });

      if (result.items.length === 0) {
        setParseError(
          'Tidak ditemukan data kegiatan yang valid. Pastikan kolom kode_kegiatan atau nama_kegiatan sudah terisi sesuai template.'
        );
        setParsedItems([]);
        setFileName(null);
        return;
      }

      setFileName(file.name);
      setFormatDetected(result.formatDetected);
      setParsedItems(result.items);
      setSkippedRows(result.skippedRows);
      setExpandedKey(result.items.length === 1 ? result.items[0].tempKey : null);
    } catch (err: any) {
      setParseError(`Gagal membaca berkas Excel: ${err?.message || 'format tidak dikenali.'}`);
      setParsedItems([]);
      setFileName(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleRemoveParsedItem = (tempKey: string) => {
    setParsedItems((prev) => prev.filter((item) => item.tempKey !== tempKey));
    if (expandedKey === tempKey) {
      setExpandedKey(null);
    }
  };

  const duplicateCount = useMemo(
    () => parsedItems.filter((item) => item.isDuplicate).length,
    [parsedItems]
  );

  const itemsToImport = useMemo(
    () => parsedItems.filter((item) => !(skipDuplicates && item.isDuplicate)),
    [parsedItems, skipDuplicates]
  );

  const totalRincianToImport = useMemo(
    () => itemsToImport.reduce((sum, item) => sum + item.rincian.length, 0),
    [itemsToImport]
  );

  const totalPaguToImport = useMemo(
    () => itemsToImport.reduce((sum, item) => sum + (Number(item.pagu) || 0), 0),
    [itemsToImport]
  );

  const overPaguCount = useMemo(
    () => itemsToImport.filter((item) => item.isOverPagu).length,
    [itemsToImport]
  );

  const handleExecuteImport = async () => {
    if (itemsToImport.length === 0) {
      setParseError('Tidak ada kegiatan yang dipilih untuk diimpor.');
      return;
    }

    setIsImporting(true);
    setParseError(null);
    try {
      const { kegiatanRows, belanjaRows } = buildKegiatanImportPayloads(itemsToImport, createdBy);

      const kegRes = await spreadsheetService.importExcelData('KEGIATAN', kegiatanRows, 'append');
      if (!kegRes.success) {
        throw new Error(kegRes.message || 'Gagal menyimpan data kegiatan.');
      }

      if (belanjaRows.length > 0) {
        const belRes = await spreadsheetService.importExcelData('KEGIATAN_BELANJA', belanjaRows, 'append');
        if (!belRes.success) {
          throw new Error(belRes.message || 'Kegiatan tersimpan, namun gagal menyimpan rincian belanja.');
        }
      }

      toastSuccess(
        `Berhasil mengimpor ${kegiatanRows.length} kegiatan dan ${belanjaRows.length} rekening belanja ke Basis Data Cloud.`,
        'Impor Kegiatan Berhasil'
      );

      await onImported();
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Terjadi kesalahan saat mengimpor data kegiatan.';
      setParseError(msg);
      toastError(msg);
    } finally {
      setIsImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center z-50 p-2 sm:p-4 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-import-kegiatan-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 id="modal-import-kegiatan-title" className="text-base sm:text-lg font-bold text-slate-900">
                Impor Kegiatan &amp; Pagu dari Excel
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Tambah beberapa kegiatan APBDes beserta rincian belanjanya sekaligus dari berkas .xlsx atau .xls.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            aria-label="Tutup dialog impor Excel kegiatan"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileInputChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 overscroll-contain text-sm">
          {/* Panduan & Unduh Template */}
          <div className="p-4 rounded-xl bg-[#F4F7F6] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-bold text-slate-900 text-sm">Format Berkas Excel yang Didukung</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gunakan template resmi 1 sheet gabungan (baris dengan <strong>kode_kegiatan</strong> sama otomatis
                digabung menjadi 1 kegiatan) atau format 2 sheet (<code>KEGIATAN</code> &amp;{' '}
                <code>KEGIATAN_BELANJA</code>). Jika kolom <strong>pagu</strong> kosong, sistem otomatis menjumlahkan
                dari rincian belanja.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={isDownloadingTemplate || isImporting}
              className="btn-secondary shrink-0 self-start sm:self-center text-xs sm:text-sm"
            >
              {isDownloadingTemplate ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Unduh Template (.xlsx)</span>
            </button>
          </div>

          {/* Error Banner */}
          {parseError && (
            <div
              role="alert"
              className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-[#991B1B] text-sm flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Area Pilih / Tarik Berkas (tampil saat belum ada data ter-parse) */}
          {parsedItems.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors ${
                isDragging
                  ? 'border-[#1B4D3E] bg-[#E6F0EC]/40'
                  : 'border-slate-300 bg-slate-50/60 hover:border-[#1B4D3E]/60'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-[#1B4D3E] flex items-center justify-center mx-auto mb-3 shadow-2xs">
                {isParsing ? (
                  <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <p className="font-bold text-slate-900 text-sm sm:text-base">
                {isParsing ? 'Membaca berkas Excel...' : 'Pilih atau seret berkas Excel (.xlsx / .xls) ke sini'}
              </p>
              <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
                Data akan ditampilkan sebagai pratinjau terlebih dahulu untuk diperiksa sebelum disimpan ke Basis Data
                Cloud.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  disabled={isParsing}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-primary"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Pilih Berkas Excel</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Bar Info Berkas & Ganti File */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl bg-white border border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{fileName}</p>
                    <p className="text-xs text-slate-600">
                      Terdeteksi:{' '}
                      <strong>
                        {formatDetected === 'dual_sheet' ? 'Format 2 Sheet Terpisah' : 'Format 1 Sheet Gabungan'}
                      </strong>
                      {skippedRows > 0 ? ` · ${skippedRows} baris kosong dilewati` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary text-xs min-h-[38px] px-3 py-1.5 self-start sm:self-auto shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ganti Berkas</span>
                </button>
              </div>

              {/* Ringkasan Angka */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 block">Kegiatan Siap Diimpor</span>
                  <span className="text-lg font-extrabold text-[#1B4D3E] num-tabular">
                    {itemsToImport.length}{' '}
                    <span className="text-xs font-semibold text-slate-600">dari {parsedItems.length}</span>
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 block">Total Rincian Belanja</span>
                  <span className="text-lg font-extrabold text-slate-900 num-tabular">
                    {totalRincianToImport} <span className="text-xs font-semibold text-slate-600">rekening</span>
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 block">Total Pagu Anggaran</span>
                  <span className="text-lg font-extrabold text-slate-900 num-tabular">
                    {formatRupiah(totalPaguToImport)}
                  </span>
                </div>
              </div>

              {/* Opsi Lewati Duplikat */}
              {duplicateCount > 0 && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs sm:text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-[#1B4D3E] focus:ring-[#1B4D3E]"
                  />
                  <span>
                    <strong>Lewati {duplicateCount} kegiatan yang kodenya sudah terdaftar</strong> di daftar kegiatan
                    saat ini agar tidak terjadi data ganda.
                  </span>
                </label>
              )}

              {/* Peringatan Over Pagu */}
              {overPaguCount > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Terdapat <strong>{overPaguCount} kegiatan</strong> yang total rincian belanjanya melebihi pagu
                    anggaran. Anda tetap dapat mengimpornya atau memperbaiki berkas Excel terlebih dahulu.
                  </span>
                </div>
              )}

              {/* Daftar Pratinjau Kegiatan */}
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                {parsedItems.map((item) => {
                  const isSkippedByDup = skipDuplicates && item.isDuplicate;
                  const isExpanded = expandedKey === item.tempKey;

                  return (
                    <div
                      key={item.tempKey}
                      className={`p-3.5 sm:p-4 transition-colors ${
                        isSkippedByDup ? 'bg-slate-50/80 opacity-65' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-xs font-bold text-slate-700 num-tabular">
                              {item.kode_kegiatan || 'Tanpa Kode'}
                            </span>
                            {isSkippedByDup ? (
                              <StatusBadge tone="warning" label="Dilewati (Sudah Ada)" />
                            ) : item.isOverPagu ? (
                              <StatusBadge tone="danger" label="Melebihi Pagu" />
                            ) : item.warnings.length > 0 ? (
                              <StatusBadge tone="warning" label="Perlu Cek" />
                            ) : (
                              <StatusBadge tone="success" label="Siap Diimpor" />
                            )}
                          </div>

                          <p className="font-bold text-slate-900 leading-snug">
                            {item.nama_kegiatan || <span className="italic text-slate-500">(Nama kegiatan kosong)</span>}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span>
                              PKA: <strong className="text-slate-800">{item.pka || '-'}</strong>
                            </span>
                            <span>
                              Ketua TPK: <strong className="text-slate-800">{item.ketua_tpk || '-'}</strong>
                            </span>
                            <span className="num-tabular">
                              Pagu: <strong className="text-slate-900">{formatRupiah(item.pagu)}</strong>
                            </span>
                            <span className="num-tabular">
                              Rincian:{' '}
                              <strong className={item.isOverPagu ? 'text-[#B91C1C]' : 'text-[#15803D]'}>
                                {formatRupiah(item.totalBelanja)}
                              </strong>{' '}
                              ({item.rincian.length} rekening)
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                          {item.rincian.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedKey(isExpanded ? null : item.tempKey)}
                              aria-expanded={isExpanded}
                              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
                            >
                              <span>{isExpanded ? 'Tutup' : 'Rincian'}</span>
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isImporting}
                            onClick={() => handleRemoveParsedItem(item.tempKey)}
                            aria-label={`Keluarkan ${item.nama_kegiatan || item.kode_kegiatan} dari daftar impor`}
                            title="Keluarkan dari daftar impor"
                            className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 text-slate-500 hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Rincian Belanja Terbuka */}
                      {isExpanded && item.rincian.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-slate-100">
                          <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                            <Receipt className="w-3.5 h-3.5 text-[#1B4D3E]" aria-hidden="true" />
                            <span>Rincian Rekening Belanja ({item.rincian.length})</span>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                <tr>
                                  <th className="py-2 px-3 font-semibold">Kode</th>
                                  <th className="py-2 px-3 font-semibold">Jenis Belanja</th>
                                  <th className="py-2 px-3 font-semibold">Uraian Belanja</th>
                                  <th className="py-2 px-3 font-semibold text-right">Nilai</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {item.rincian.map((bel, idx) => (
                                  <tr key={`${item.tempKey}-bel-${idx}`}>
                                    <td className="py-2 px-3 font-semibold text-slate-700 num-tabular whitespace-nowrap">
                                      {bel.kode_belanja || '-'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600">{bel.jenis_belanja}</td>
                                    <td className="py-2 px-3 text-slate-900 font-medium">{bel.uraian_belanja}</td>
                                    <td className="py-2 px-3 text-right font-bold text-slate-900 num-tabular whitespace-nowrap">
                                      {formatRupiah(bel.nilai)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-600 num-tabular">
            {itemsToImport.length > 0 ? (
              <span>
                Siap menyimpan <strong className="text-[#1B4D3E]">{itemsToImport.length} kegiatan</strong> &amp;{' '}
                <strong className="text-slate-900">{totalRincianToImport} rekening</strong> ke Basis Data Cloud.
              </span>
            ) : (
              <span>Unggah berkas Excel untuk melihat pratinjau data sebelum disimpan.</span>
            )}
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="btn-secondary"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={isImporting || itemsToImport.length === 0}
              className="btn-primary disabled:opacity-50"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Mengimpor ke Basis Data...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Impor {itemsToImport.length > 0 ? `${itemsToImport.length} ` : ''}Kegiatan ke Basis Data
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
