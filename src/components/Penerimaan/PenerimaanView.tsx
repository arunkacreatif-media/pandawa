/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Penerimaan,
  PenerimaanPeserta,
  Kegiatan,
  ProfilDesa,
  Pejabat,
  JenisPenerimaanKategori,
} from '../../types/pbj';
import { spreadsheetService } from '../../services/spreadsheet';
import {
  formatRupiah,
  formatRibuan,
  parseRupiah,
  toDdMmYyyy,
  ddMmYyyyToIso,
  isoToDdMmYyyy,
  tgl,
  namaHari,
} from '../../utils/formatters';
import {
  PenerimaanPrintModal,
  inferKategoriPenerimaan,
  resolvePenandatanganPenerimaan,
  getKategoriPenerimaanLabel,
  getKategoriPenerimaanTone,
  formatDaftarHadirMeta,
  parseDaftarHadirMeta,
  formatDaftarHadirRow,
  parseDaftarHadirRow,
} from '../Cetak/PenerimaanPrintModal';
import {
  Plus,
  Trash2,
  Printer,
  ArrowLeft,
  Pencil,
  Users,
  Wallet,
  Award,
  Coins,
  Package,
  ClipboardCheck,
  Check,
  FileSpreadsheet,
  Rows3,
  Search,
  X,
} from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';
import { TableSkeleton } from '../ui/Skeleton';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { Pagination } from '../ui/Pagination';

interface PenerimaanViewProps {
  profilDesa: ProfilDesa;
  kegiatanList: Kegiatan[];
  onPrintPenerimaan?: (penerimaan: Penerimaan, peserta: PenerimaanPeserta[]) => void;
  onRefreshData?: () => void;
}

type ViewStep = 'list' | 'choose_type' | 'builder';

interface RowDraft {
  id: string;
  nama: string;
  kedudukan: string;
  alamat?: string;
  nominal: number;
}

const HONOR_SUB_PRESETS = [
  'NARASUMBER',
  'TIM PELAKSANA KEGIATAN',
  'PANITIA KEGIATAN',
  'MODERATOR / NOTULIS',
];

const INSENTIF_SUB_PRESETS = [
  'RT / RW',
  'KADER POSYANDU',
  'LINMAS',
  'GURU PAUD / NGAJI',
];

const BARANG_SUB_PRESETS = [
  'SEMBAKO',
  'SERAGAM',
  'BIBIT / PUPUK',
  'ALAT TULIS / PERALATAN',
];

const PPH_PRESETS = [0, 5, 6, 15];
const LIST_PAGE_SIZE = 8;

const getSubPresets = (kat: JenisPenerimaanKategori): string[] => {
  if (kat === 'INSENTIF') return INSENTIF_SUB_PRESETS;
  if (kat === 'BARANG') return BARANG_SUB_PRESETS;
  return HONOR_SUB_PRESETS;
};

const getDefaultSubJudul = (kat: JenisPenerimaanKategori): string => {
  if (kat === 'HONORARIUM') return 'NARASUMBER';
  if (kat === 'INSENTIF') return 'RT / RW';
  if (kat === 'BARANG') return '';
  return '';
};

const getRoleColLabel = (kat: JenisPenerimaanKategori): string => {
  if (kat === 'TRANSPORT') return 'Kedudukan';
  if (kat === 'BARANG') return 'Kedudukan / Alamat';
  if (kat === 'INSENTIF') return 'Unsur / Jabatan';
  return 'Unsur';
};

const getRolePlaceholder = (kat: JenisPenerimaanKategori): string => {
  if (kat === 'TRANSPORT') return 'Ketua / Wakil / Anggota';
  if (kat === 'BARANG') return 'RT / RW / Alamat / Jabatan';
  if (kat === 'INSENTIF') return 'Ketua RT / Kader / Linmas';
  return 'Pemdes / BPD / Kecamatan';
};

const getNetColLabel = (kat: JenisPenerimaanKategori, full = false): string => {
  if (kat === 'TRANSPORT' || kat === 'BARANG') {
    return full ? 'Jumlah Penerimaan' : 'Jml Diterima';
  }
  return full ? 'Penerimaan Bersih' : 'Bersih';
};

const getTotalRowLabel = (kat: JenisPenerimaanKategori): string =>
  kat === 'TRANSPORT' ? 'JUMLAH' : 'TOTAL';

export const PenerimaanView: React.FC<PenerimaanViewProps> = ({
  profilDesa,
  kegiatanList,
  onRefreshData,
}) => {
  const { toastSuccess, toastError } = useToast();

  const [penerimaanList, setPenerimaanList] = useState<Penerimaan[]>([]);
  const [pesertaList, setPesertaList] = useState<PenerimaanPeserta[]>([]);
  const [pejabatList, setPejabatList] = useState<Pejabat[]>([]);
  const [selectedPenerimaanId, setSelectedPenerimaanId] = useState<string | null>(null);
  const [filterKategori, setFilterKategori] = useState<'ALL' | JenisPenerimaanKategori>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [currentPage, setCurrentPage] = useState(1);

  const [step, setStep] = useState<ViewStep>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Confirm delete dialog
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Preview & Print Modal state (Langkah 3)
  const [printPreviewData, setPrintPreviewData] = useState<{
    penerimaan: Penerimaan;
    peserta: PenerimaanPeserta[];
  } | null>(null);

  // Builder Form State (Langkah 2)
  const [kategori, setKategori] = useState<JenisPenerimaanKategori>('TRANSPORT');
  const [kegiatanJudul, setKegiatanJudul] = useState('');
  const [subJudul, setSubJudul] = useState('NARASUMBER');
  const [tahunDok, setTahunDok] = useState(
    String(profilDesa.tahun || new Date().getFullYear())
  );
  const [tanggalIso, setTanggalIso] = useState(ddMmYyyyToIso(toDdMmYyyy()));
  const [tanggalBayarIso, setTanggalBayarIso] = useState(ddMmYyyyToIso(toDdMmYyyy()));
  const [tarifPph21, setTarifPph21] = useState<number>(5);

  const [kepalaDesaNama, setKepalaDesaNama] = useState('');
  const [sekretarisDesaNama, setSekretarisDesaNama] = useState('');
  const [bendaharaDesaNama, setBendaharaDesaNama] = useState('');

  const defaultDhTempat = `Kantor Balai Desa ${String(profilDesa.nama_desa || '')
    .replace(/^Desa\s+/i, '')
    .trim()}`;
  const [dhWaktu, setDhWaktu] = useState('09.00 WIB - selesai');
  const [dhTempat, setDhTempat] = useState(defaultDhTempat);
  const [dhTampilkanLp, setDhTampilkanLp] = useState(false);

  const [formRows, setFormRows] = useState<RowDraft[]>([]);
  const [jumlahBarisInput, setJumlahBarisInput] = useState<number>(5);
  const [nominalMassal, setNominalMassal] = useState<number>(0);

  const loadData = async () => {
    setLoadError(null);
    if (penerimaanList.length === 0) {
      setIsInitialLoading(true);
    }
    try {
      const [pen, pes, pej] = await Promise.all([
        spreadsheetService.read<Penerimaan>('PENERIMAAN'),
        spreadsheetService.read<PenerimaanPeserta>('PENERIMAAN_PESERTA'),
        spreadsheetService.read<Pejabat>('PEJABAT'),
        spreadsheetService.read('PENGATURAN'),
      ]);
      setPenerimaanList(pen);
      setPesertaList(pes);
      setPejabatList(pej);
      if (pen.length > 0 && !selectedPenerimaanId) {
        setSelectedPenerimaanId(pen[0].id);
      }
    } catch (err: any) {
      const msg = err?.message || 'Gagal memuat data daftar penerimaan.';
      setLoadError(msg);
      toastError(msg, loadData, 'Gagal Memuat Data');
    } finally {
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterKategori, debouncedSearch]);

  const activePejabatList = useMemo(
    () => pejabatList.filter((p) => p.aktif === true || p.aktif === 'TRUE' || p.aktif === 'true'),
    [pejabatList]
  );

  // O(1) lookup peserta per penerimaan_id
  const pesertaByPenerimaanId = useMemo(() => {
    const map = new Map<string, PenerimaanPeserta[]>();
    for (const pes of pesertaList) {
      const arr = map.get(pes.penerimaan_id) || [];
      arr.push(pes);
      map.set(pes.penerimaan_id, arr);
    }
    return map;
  }, [pesertaList]);

  const initPenandatanganDefaults = (existing?: Penerimaan) => {
    const resolved = resolvePenandatanganPenerimaan(existing, profilDesa, pejabatList);
    setKepalaDesaNama(resolved.kepalaDesa);
    setSekretarisDesaNama(resolved.sekretarisDesa);
    setBendaharaDesaNama(resolved.bendaharaDesa);
  };

  const makeRowId = (idx: number) =>
    `PES-${Date.now().toString().slice(-5)}-${idx}-${Math.random().toString(36).slice(2, 5)}`;

  const handleStartCreate = () => {
    setEditingId(null);
    setStep('choose_type');
  };

  const handleSelectTypeForNew = (chosen: JenisPenerimaanKategori) => {
    const todayDdMm = toDdMmYyyy();
    const todayIso = ddMmYyyyToIso(todayDdMm);
    const isDh = chosen === 'DAFTAR_HADIR';
    const initialRows = isDh ? 15 : 5;
    setKategori(chosen);
    setEditingId(null);
    setKegiatanJudul(String(kegiatanList[0]?.nama_kegiatan ?? ''));
    setSubJudul(getDefaultSubJudul(chosen));
    setTahunDok(String(profilDesa.tahun || todayIso.slice(0, 4)));
    setTanggalIso(todayIso);
    setTanggalBayarIso(todayIso);
    setTarifPph21(chosen === 'INSENTIF' || chosen === 'BARANG' || isDh ? 0 : 5);
    setNominalMassal(0);
    setDhWaktu('09.00 WIB - selesai');
    setDhTempat(defaultDhTempat);
    setDhTampilkanLp(false);
    initPenandatanganDefaults();

    setJumlahBarisInput(initialRows);
    setFormRows(
      Array.from({ length: initialRows }, (_, i) => ({
        id: makeRowId(i + 1),
        nama: '',
        kedudukan: '',
        alamat: '',
        nominal: 0,
      }))
    );
    setStep('builder');
  };

  const handleStartEdit = (record: Penerimaan) => {
    const inferred = inferKategoriPenerimaan(record);
    const isDh = inferred === 'DAFTAR_HADIR';
    const existingRows = (pesertaByPenerimaanId.get(record.id) || [])
      .slice()
      .sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));

    const tglIso = ddMmYyyyToIso(record.tanggal) || ddMmYyyyToIso(toDdMmYyyy());
    const tglBayarIso = ddMmYyyyToIso(record.tanggal_bayar || record.tanggal) || tglIso;

    setEditingId(record.id);
    setKategori(inferred);
    setKegiatanJudul(String(record.kegiatan ?? ''));
    if (isDh) {
      const meta = parseDaftarHadirMeta(record.sub_judul);
      setDhWaktu(meta.waktu || '09.00 WIB - selesai');
      setDhTempat(meta.tempat || defaultDhTempat);
      setDhTampilkanLp(meta.tampilkanLp);
      setSubJudul('');
    } else {
      setSubJudul(String(record.sub_judul ?? getDefaultSubJudul(inferred)));
    }
    setTahunDok(String(record.tahun || tglIso.slice(0, 4) || profilDesa.tahun || '2026'));
    setTanggalIso(tglIso);
    setTanggalBayarIso(tglBayarIso);
    setTarifPph21(
      isDh
        ? 0
        : Number(record.tarif_pph21 ?? (inferred === 'INSENTIF' || inferred === 'BARANG' ? 0 : 5))
    );
    setNominalMassal(0);
    initPenandatanganDefaults(record);

    const fallbackLen = isDh ? 15 : 5;
    const loadedRows =
      existingRows.length > 0
        ? existingRows.map((r) => {
            if (isDh) {
              const parsed = parseDaftarHadirRow(r.kedudukan);
              return {
                id: r.id,
                nama: String(r.nama ?? ''),
                kedudukan: parsed.jabatan,
                alamat: parsed.alamat,
                nominal: 0,
              };
            }
            return {
              id: r.id,
              nama: String(r.nama ?? ''),
              kedudukan: String(r.kedudukan ?? ''),
              alamat: '',
              nominal: Number(r.nominal) || 0,
            };
          })
        : Array.from({ length: fallbackLen }, (_, i) => ({
            id: makeRowId(i + 1),
            nama: '',
            kedudukan: '',
            alamat: '',
            nominal: 0,
          }));
    setFormRows(loadedRows);
    setJumlahBarisInput(loadedRows.length);
    setStep('builder');
  };

  const handleAddRows = (count: number) => {
    const safeCount = Math.max(1, Math.min(200, Math.round(Number(count) || 1)));
    setFormRows((prev) => {
      const next = [
        ...prev,
        ...Array.from({ length: safeCount }, (_, idx) => ({
          id: makeRowId(prev.length + idx + 1),
          nama: '',
          kedudukan: '',
          alamat: '',
          nominal: 0,
        })),
      ];
      setJumlahBarisInput(next.length);
      return next;
    });
  };

  const handleSetRowCount = (targetCount: number, clearExisting = false) => {
    const safeCount = Math.max(1, Math.min(200, Math.round(Number(targetCount) || 1)));
    setJumlahBarisInput(safeCount);
    if (clearExisting) {
      setFormRows(
        Array.from({ length: safeCount }, (_, idx) => ({
          id: makeRowId(idx + 1),
          nama: '',
          kedudukan: '',
          alamat: '',
          nominal: 0,
        }))
      );
      return;
    }
    setFormRows((prev) => {
      if (safeCount === prev.length) return prev;
      if (safeCount < prev.length) return prev.slice(0, safeCount);
      return [
        ...prev,
        ...Array.from({ length: safeCount - prev.length }, (_, idx) => ({
          id: makeRowId(prev.length + idx + 1),
          nama: '',
          kedudukan: '',
          alamat: '',
          nominal: 0,
        })),
      ];
    });
  };

  const handleAppendFromPejabat = (pejabatId: string) => {
    if (!pejabatId) return;
    const found = activePejabatList.find((p) => p.id === pejabatId);
    if (!found) return;
    const defaultAlamat = kategori === 'DAFTAR_HADIR' ? profilDesa.nama_desa || '' : '';

    setFormRows((prev) => {
      const emptyIdx = prev.findIndex(
        (r) => !r.nama.trim() && !r.kedudukan.trim() && !(r.alamat || '').trim() && r.nominal === 0
      );
      if (emptyIdx !== -1) {
        const copy = [...prev];
        copy[emptyIdx] = {
          ...copy[emptyIdx],
          nama: found.nama,
          kedudukan: found.jabatan,
          alamat: copy[emptyIdx].alamat || defaultAlamat,
          nominal:
            kategori === 'DAFTAR_HADIR'
              ? 0
              : nominalMassal > 0
              ? nominalMassal
              : copy[emptyIdx].nominal,
        };
        return copy;
      }
      const next = [
        ...prev,
        {
          id: makeRowId(prev.length + 1),
          nama: found.nama,
          kedudukan: found.jabatan,
          alamat: defaultAlamat,
          nominal: kategori === 'DAFTAR_HADIR' ? 0 : nominalMassal > 0 ? nominalMassal : 0,
        },
      ];
      setJumlahBarisInput(next.length);
      return next;
    });
  };

  const handleApplyNominalMassal = () => {
    if (nominalMassal < 0) return;
    setFormRows((prev) => prev.map((r) => ({ ...r, nominal: nominalMassal })));
  };

  const handleRowChange = (index: number, field: keyof RowDraft, val: string | number) => {
    setFormRows((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleRemoveRow = (index: number) => {
    setFormRows((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setJumlahBarisInput(next.length);
      return next;
    });
  };

  const handleSave = async (openPreviewAfter: boolean) => {
    const kegiatanClean = String(kegiatanJudul ?? '').trim();
    const subJudulClean = String(subJudul ?? '').trim();
    const tahunClean = String(tahunDok ?? '').trim();
    const kadesClean = String(kepalaDesaNama ?? '').trim();
    const sekdesClean = String(sekretarisDesaNama ?? '').trim();
    const bendaharaClean = String(bendaharaDesaNama ?? '').trim();

    if (!kegiatanClean) {
      toastError('Nama / judul kegiatan wajib diisi.');
      return;
    }
    if (formRows.length === 0) {
      toastError('Minimal harus terdapat 1 baris tabel.');
      return;
    }

    setIsSaving(true);

    try {
      try {
        localStorage.setItem(
          'pbj_desa_penerimaan_penandatangan',
          JSON.stringify({
            sekretaris_desa: sekdesClean,
            bendahara_desa: bendaharaClean,
          })
        );
      } catch {
        // ignore storage error
      }

      const isDh = kategori === 'DAFTAR_HADIR';
      const targetId = editingId || `PEN-${Date.now().toString().slice(-6)}`;
      const tanggalFormatted = isoToDdMmYyyy(tanggalIso) || toDdMmYyyy();
      const tanggalBayarFormatted = isDh
        ? tanggalFormatted
        : isoToDdMmYyyy(tanggalBayarIso) || tanggalFormatted;
      const jenisLabel =
        isDh
          ? 'Daftar Hadir'
          : kategori === 'TRANSPORT'
          ? 'Daftar Penerimaan Bantuan Transport'
          : kategori === 'INSENTIF'
          ? subJudulClean
            ? `Daftar Penerimaan Insentif ${subJudulClean}`
            : 'Daftar Penerimaan Insentif'
          : kategori === 'BARANG'
          ? subJudulClean
            ? `Daftar Penerimaan Barang/${subJudulClean}`
            : 'Daftar Penerimaan Barang'
          : subJudulClean
          ? `Daftar Penerimaan Honorarium ${subJudulClean}`
          : 'Daftar Penerimaan Honorarium';

      const penerimaanPayload: Penerimaan = {
        id: targetId,
        kegiatan: kegiatanClean,
        jenis: jenisLabel,
        kategori,
        sub_judul: isDh
          ? formatDaftarHadirMeta(dhWaktu, dhTempat, dhTampilkanLp)
          : kategori === 'TRANSPORT'
          ? ''
          : subJudulClean.toUpperCase(),
        tahun: tahunClean || String(tanggalIso).slice(0, 4) || String(profilDesa.tahun || '2026'),
        tanggal: tanggalFormatted,
        tanggal_bayar: tanggalBayarFormatted,
        tarif_pph21: isDh ? 0 : Number(tarifPph21) || 0,
        kepala_desa: kadesClean,
        sekretaris_desa: sekdesClean,
        bendahara_desa: bendaharaClean,
      };

      if (editingId) {
        await spreadsheetService.update('PENERIMAAN', penerimaanPayload);
        const oldChilds = pesertaList.filter((p) => p.penerimaan_id === editingId);
        for (const c of oldChilds) {
          await spreadsheetService.delete('PENERIMAAN_PESERTA', c.id);
        }
      } else {
        await spreadsheetService.append('PENERIMAAN', penerimaanPayload);
      }

      const savedPeserta: PenerimaanPeserta[] = [];
      for (let idx = 0; idx < formRows.length; idx++) {
        const r = formRows[idx];
        const rowPayload: PenerimaanPeserta = {
          id: makeRowId(idx + 1),
          penerimaan_id: targetId,
          nama: String(r.nama ?? '').trim(),
          kedudukan: isDh
            ? formatDaftarHadirRow(String(r.kedudukan ?? ''), String(r.alamat ?? ''))
            : String(r.kedudukan ?? '').trim(),
          nominal: isDh ? 0 : Math.round(Number(r.nominal) || 0),
          urutan: idx + 1,
        };
        await spreadsheetService.append('PENERIMAAN_PESERTA', rowPayload);
        savedPeserta.push(rowPayload);
      }

      await loadData();
      setSelectedPenerimaanId(targetId);
      if (onRefreshData) onRefreshData();

      toastSuccess(`${jenisLabel} berhasil disimpan (${savedPeserta.length} baris).`);

      setStep('list');
      if (openPreviewAfter) {
        setPrintPreviewData({
          penerimaan: penerimaanPayload,
          peserta: savedPeserta,
        });
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyimpan daftar penerimaan.');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeletePenerimaan = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await spreadsheetService.delete('PENERIMAAN', deleteTarget.id);
      const childs = pesertaList.filter((p) => p.penerimaan_id === deleteTarget.id);
      for (const c of childs) {
        await spreadsheetService.delete('PENERIMAAN_PESERTA', c.id);
      }
      if (selectedPenerimaanId === deleteTarget.id) {
        setSelectedPenerimaanId(null);
      }
      toastSuccess(`Berkas "${deleteTarget.label}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghapus berkas daftar penerimaan.', confirmDeletePenerimaan);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtered list for left panel
  const filteredPenerimaanList = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return penerimaanList.filter((p) => {
      if (filterKategori !== 'ALL' && inferKategoriPenerimaan(p) !== filterKategori) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.kegiatan || '').toLowerCase().includes(q) ||
        String(p.jenis || '').toLowerCase().includes(q) ||
        String(p.sub_judul || '').toLowerCase().includes(q)
      );
    });
  }, [penerimaanList, filterKategori, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredPenerimaanList.length / LIST_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPenerimaanList = useMemo(() => {
    const start = (safePage - 1) * LIST_PAGE_SIZE;
    return filteredPenerimaanList.slice(start, start + LIST_PAGE_SIZE);
  }, [filteredPenerimaanList, safePage]);

  const activePenerimaan =
    filteredPenerimaanList.find((p) => p.id === selectedPenerimaanId) ||
    filteredPenerimaanList[0] ||
    null;

  const activePesertaList = useMemo(() => {
    if (!activePenerimaan) return [];
    return (pesertaByPenerimaanId.get(activePenerimaan.id) || [])
      .slice()
      .sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
  }, [activePenerimaan, pesertaByPenerimaanId]);

  const activeKategori = activePenerimaan ? inferKategoriPenerimaan(activePenerimaan) : 'HONORARIUM';
  const activeTarif = activePenerimaan ? Number(activePenerimaan.tarif_pph21 ?? 0) : 0;
  const activePenandatangan = useMemo(
    () =>
      activePenerimaan
        ? resolvePenandatanganPenerimaan(activePenerimaan, profilDesa, pejabatList)
        : null,
    [activePenerimaan, profilDesa, pejabatList]
  );

  // Rumus PPh 21 — TIDAK DIUBAH
  const activeTotals = useMemo(() => {
    return activePesertaList.reduce(
      (acc, curr) => {
        const bruto = Math.round(Number(curr.nominal) || 0);
        const pph = bruto > 0 && activeTarif > 0 ? Math.round((bruto * activeTarif) / 100) : 0;
        const bersih = bruto > 0 ? bruto - pph : 0;
        return {
          bruto: acc.bruto + bruto,
          pph: acc.pph + pph,
          bersih: acc.bersih + bersih,
        };
      },
      { bruto: 0, pph: 0, bersih: 0 }
    );
  }, [activePesertaList, activeTarif]);

  // Live totals for Builder Step 2 — TIDAK DIUBAH
  const builderTotals = useMemo(() => {
    return formRows.reduce(
      (acc, r) => {
        const bruto = Math.round(Number(r.nominal) || 0);
        const pph = bruto > 0 && tarifPph21 > 0 ? Math.round((bruto * tarifPph21) / 100) : 0;
        const bersih = bruto > 0 ? bruto - pph : 0;
        return {
          bruto: acc.bruto + bruto,
          pph: acc.pph + pph,
          bersih: acc.bersih + bersih,
        };
      },
      { bruto: 0, pph: 0, bersih: 0 }
    );
  }, [formRows, tarifPph21]);

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="pdw-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
            Daftar Penerimaan Kegiatan Desa
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Pilih format Transport, Honorarium, Insentif, Barang/..., atau Daftar Hadir mandiri, lalu pratinjau dan cetak A4.
          </p>
        </div>

        {step === 'list' ? (
          <button
            type="button"
            onClick={handleStartCreate}
            className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full sm:w-auto shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Buat Daftar Penerimaan</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep('list')}
            className="btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full sm:w-auto shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Kembali ke Daftar</span>
          </button>
        )}
      </div>

      {/* LANGKAH 1: PILIH JENIS DAFTAR PENERIMAAN */}
      {step === 'choose_type' && (
        <div className="pdw-card p-5 sm:p-6 space-y-5">
          {/* Stepper */}
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm pb-4 border-b border-[#E2E8F0]">
            <span className="px-3 py-1.5 rounded-lg bg-[#1B4D3E] text-white font-semibold">
              1. Pilih Jenis Daftar Penerimaan
            </span>
            <span className="text-[#64748B]" aria-hidden="true">
              →
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#F1F5F9] text-[#475569] font-medium">
              2. Susun Tabel &amp; Penandatangan
            </span>
            <span className="text-[#64748B]" aria-hidden="true">
              →
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#F1F5F9] text-[#475569] font-medium">
              3. Pratinjau &amp; Cetak A4
            </span>
          </div>

          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              Pilih jenis Daftar Penerimaan yang akan dibuat
            </h3>
            <p className="text-sm text-[#475569] mt-1">
              Struktur header dokumen, nama kolom tabel, dan baris jumlah akan menyesuaikan pilihan Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* PILIHAN 1: BANTUAN TRANSPORT */}
            <button
              type="button"
              onClick={() => handleSelectTypeForNew('TRANSPORT')}
              className="text-left bg-white border border-[#E2E8F0] hover:border-[#1B4D3E] rounded-xl p-5 transition-all hover:shadow-sm flex flex-col justify-between group cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-lg bg-[#E6F0EC] text-[#1B4D3E]">
                    <Wallet className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <StatusBadge tone="info" label="Format 1 · Transport" size="sm" />
                </div>

                <div>
                  <h4 className="text-base font-bold text-[#0F172A] group-hover:text-[#1B4D3E]">
                    Daftar Penerimaan Bantuan Transport
                  </h4>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Untuk uang transport peserta rapat koordinasi, BPD, musyawarah desa, atau kegiatan desa lainnya.
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-center text-[#334155] uppercase">
                    DAFTAR PENERIMAAN TRANSPORT · [NAMA KEGIATAN]
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-[10px] font-bold text-center border border-[#CBD5E1] bg-white py-1.5 px-1 text-[#334155]">
                    <span>NO</span>
                    <span>NAMA</span>
                    <span>KEDUDUKAN</span>
                    <span>PENERIMAAN</span>
                    <span>PPH 21</span>
                    <span>JUMLAH</span>
                    <span>TTD</span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center justify-between flex-wrap gap-1 pt-0.5">
                    <span>
                      Baris Total: <strong>JUMLAH</strong>
                    </span>
                    <span>Tanda Tangan: PKPKD · PPKD · Bendahara</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#1B4D3E]">
                <span>Buat Daftar Penerimaan Transport</span>
                <span className="group-hover:translate-x-0.5 transition-transform">Lanjut →</span>
              </div>
            </button>

            {/* PILIHAN 2: HONORARIUM */}
            <button
              type="button"
              onClick={() => handleSelectTypeForNew('HONORARIUM')}
              className="text-left bg-white border border-[#E2E8F0] hover:border-[#1B4D3E] rounded-xl p-5 transition-all hover:shadow-sm flex flex-col justify-between group cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-lg bg-[#FFFBEB] text-[#B45309]">
                    <Award className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <StatusBadge tone="warning" label="Format 2 · Honorarium" size="sm" />
                </div>

                <div>
                  <h4 className="text-base font-bold text-[#0F172A] group-hover:text-[#1B4D3E]">
                    Daftar Penerimaan Honorarium
                  </h4>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Untuk honorarium Narasumber, TPK, atau Panitia Kegiatan. Mendukung isian nominal maupun baris kosong siap tanda tangan.
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-center text-[#334155] uppercase">
                    DAFTAR PENERIMAAN HONORARIUM [NARASUMBER / TPK] · TAHUN
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-[10px] font-bold text-center border border-[#CBD5E1] bg-white py-1.5 px-1 text-[#334155]">
                    <span>NO</span>
                    <span>NAMA</span>
                    <span>UNSUR</span>
                    <span>PENERIMAAN</span>
                    <span>PPH 21</span>
                    <span>BERSIH</span>
                    <span>TTD</span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center justify-between flex-wrap gap-1 pt-0.5">
                    <span>
                      Baris Total: <strong>TOTAL</strong>
                    </span>
                    <span>Tanda Tangan: PKPKD · PPKD · Bendahara</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#1B4D3E]">
                <span>Buat Daftar Penerimaan Honorarium</span>
                <span className="group-hover:translate-x-0.5 transition-transform">Lanjut →</span>
              </div>
            </button>

            {/* PILIHAN 3: INSENTIF */}
            <button
              type="button"
              onClick={() => handleSelectTypeForNew('INSENTIF')}
              className="text-left bg-white border border-[#E2E8F0] hover:border-[#1B4D3E] rounded-xl p-5 transition-all hover:shadow-sm flex flex-col justify-between group cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-lg bg-[#ECFDF5] text-[#047857]">
                    <Coins className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <StatusBadge tone="success" label="Format 3 · Insentif" size="sm" />
                </div>

                <div>
                  <h4 className="text-base font-bold text-[#0F172A] group-hover:text-[#1B4D3E]">
                    Daftar Penerimaan Insentif
                  </h4>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Untuk insentif RT/RW, Kader Posyandu, Linmas, Guru PAUD/Ngaji, atau penerima insentif desa lainnya.
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-center text-[#334155] uppercase">
                    DAFTAR PENERIMAAN INSENTIF [RT/RW / KADER] · TAHUN
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-[10px] font-bold text-center border border-[#CBD5E1] bg-white py-1.5 px-1 text-[#334155]">
                    <span>NO</span>
                    <span>NAMA</span>
                    <span>UNSUR</span>
                    <span>PENERIMAAN</span>
                    <span>PPH 21</span>
                    <span>BERSIH</span>
                    <span>TTD</span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center justify-between flex-wrap gap-1 pt-0.5">
                    <span>
                      Baris Total: <strong>TOTAL</strong>
                    </span>
                    <span>Tanda Tangan: PKPKD · PPKD · Bendahara</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#1B4D3E]">
                <span>Buat Daftar Penerimaan Insentif</span>
                <span className="group-hover:translate-x-0.5 transition-transform">Lanjut →</span>
              </div>
            </button>

            {/* PILIHAN 4: BARANG/... */}
            <button
              type="button"
              onClick={() => handleSelectTypeForNew('BARANG')}
              className="text-left bg-white border border-[#E2E8F0] hover:border-[#1B4D3E] rounded-xl p-5 transition-all hover:shadow-sm flex flex-col justify-between group cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-lg bg-[#F1F5F9] text-[#334155]">
                    <Package className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <StatusBadge tone="neutral" label="Format 4 · Barang/..." size="sm" />
                </div>

                <div>
                  <h4 className="text-base font-bold text-[#0F172A] group-hover:text-[#1B4D3E]">
                    Daftar Penerimaan Barang/......
                  </h4>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Untuk tanda terima penyaluran barang, sembako, seragam, bibit/pupuk, atau bantuan barang lainnya (judul dapat disesuaikan).
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-center text-[#334155] uppercase">
                    DAFTAR PENERIMAAN BARANG/[JENIS BARANG] · TAHUN
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-[10px] font-bold text-center border border-[#CBD5E1] bg-white py-1.5 px-1 text-[#334155]">
                    <span>NO</span>
                    <span>NAMA</span>
                    <span>ALAMAT</span>
                    <span>PENERIMAAN</span>
                    <span>PPH 21</span>
                    <span>JUMLAH</span>
                    <span>TTD</span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center justify-between flex-wrap gap-1 pt-0.5">
                    <span>
                      Baris Total: <strong>TOTAL</strong>
                    </span>
                    <span>Tanda Tangan: PKPKD · PPKD · Bendahara</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#1B4D3E]">
                <span>Buat Daftar Penerimaan Barang/...</span>
                <span className="group-hover:translate-x-0.5 transition-transform">Lanjut →</span>
              </div>
            </button>

            {/* PILIHAN 5: DAFTAR HADIR MANDIRI */}
            <button
              type="button"
              onClick={() => handleSelectTypeForNew('DAFTAR_HADIR')}
              className="md:col-span-2 text-left bg-white border border-[#E2E8F0] hover:border-[#1B4D3E] rounded-xl p-5 transition-all hover:shadow-sm flex flex-col justify-between group cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                    <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <StatusBadge tone="info" label="Format 5 · Daftar Hadir" size="sm" />
                </div>

                <div>
                  <h4 className="text-base font-bold text-[#0F172A] group-hover:text-[#1B4D3E]">
                    Daftar Hadir Kegiatan (Mandiri)
                  </h4>
                  <p className="text-sm text-[#475569] mt-1 leading-relaxed">
                    Alternatif untuk membuat Daftar Hadir saja tanpa undangan, notulensi, dan foto kegiatan. Format kolom dan cetak A4 Portrait sama persis dengan menu Daftar Hadir / Notulensi.
                  </p>
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-center text-[#334155] uppercase">
                    KOP SURAT · DAFTAR HADIR · [KEGIATAN / HARI, TANGGAL / WAKTU / TEMPAT]
                  </div>
                  <div className="grid grid-cols-5 gap-1 text-[10px] font-bold text-center border border-[#CBD5E1] bg-white py-1.5 px-1 text-[#334155]">
                    <span>NO</span>
                    <span>NAMA LENGKAP</span>
                    <span>JABATAN / UNSUR</span>
                    <span>ALAMAT / INSTANSI</span>
                    <span>TANDA TANGAN</span>
                  </div>
                  <div className="text-xs text-[#475569] flex items-center justify-between flex-wrap gap-1 pt-0.5">
                    <span>
                      Orientasi: <strong>A4 Portrait</strong> · Opsional kolom L/P · Tanda tangan zig-zag
                    </span>
                    <span>Mengetahui: Kepala Desa</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#1B4D3E]">
                <span>Buat Daftar Hadir Saja</span>
                <span className="group-hover:translate-x-0.5 transition-transform">Lanjut →</span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* LANGKAH 2: BUAT TABEL & PENANDATANGAN SESUAI PILIHAN */}
      {step === 'builder' && (
        <div className="pdw-card p-4 sm:p-6 space-y-6">
          {/* Stepper + Switch Jenis */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setStep('choose_type')}
                className="px-3 py-1.5 rounded-lg bg-[#E6F0EC] text-[#1B4D3E] font-medium hover:underline cursor-pointer"
              >
                1. {getKategoriPenerimaanLabel(kategori)}
              </button>
              <span className="text-[#64748B]" aria-hidden="true">
                →
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#1B4D3E] text-white font-semibold">
                2. Susun Tabel &amp; Penandatangan
              </span>
              <span className="text-[#64748B]" aria-hidden="true">
                →
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#F1F5F9] text-[#475569] font-medium">
                3. Pratinjau &amp; Cetak A4
              </span>
            </div>

            <div className="inline-flex flex-wrap rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1 text-xs sm:text-sm gap-0.5">
              <button
                type="button"
                onClick={() => setKategori('TRANSPORT')}
                className={`px-3 py-1.5 min-h-[38px] rounded-md font-medium transition-colors cursor-pointer ${
                  kategori === 'TRANSPORT'
                    ? 'bg-white text-[#1B4D3E] shadow-2xs font-semibold'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Transport
              </button>
              <button
                type="button"
                onClick={() => {
                  setKategori('HONORARIUM');
                  if (!subJudul.trim()) setSubJudul('NARASUMBER');
                }}
                className={`px-3 py-1.5 min-h-[38px] rounded-md font-medium transition-colors cursor-pointer ${
                  kategori === 'HONORARIUM'
                    ? 'bg-white text-[#B45309] shadow-2xs font-semibold'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Honorarium
              </button>
              <button
                type="button"
                onClick={() => {
                  setKategori('INSENTIF');
                  if (!subJudul.trim()) setSubJudul('RT / RW');
                }}
                className={`px-3 py-1.5 min-h-[38px] rounded-md font-medium transition-colors cursor-pointer ${
                  kategori === 'INSENTIF'
                    ? 'bg-white text-[#047857] shadow-2xs font-semibold'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Insentif
              </button>
              <button
                type="button"
                onClick={() => setKategori('BARANG')}
                className={`px-3 py-1.5 min-h-[38px] rounded-md font-medium transition-colors cursor-pointer ${
                  kategori === 'BARANG'
                    ? 'bg-white text-[#0F172A] shadow-2xs font-semibold'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Barang/...
              </button>
              <button
                type="button"
                onClick={() => {
                  setKategori('DAFTAR_HADIR');
                  setTarifPph21(0);
                  if (!dhWaktu.trim()) setDhWaktu('09.00 WIB - selesai');
                  if (!dhTempat.trim()) setDhTempat(defaultDhTempat);
                }}
                className={`px-3 py-1.5 min-h-[38px] rounded-md font-medium transition-colors cursor-pointer ${
                  kategori === 'DAFTAR_HADIR'
                    ? 'bg-white text-[#1D4ED8] shadow-2xs font-semibold'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Daftar Hadir
              </button>
            </div>
          </div>

          {/* Section A: Identitas Dokumen */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              {kategori === 'DAFTAR_HADIR'
                ? 'A. Identitas Kegiatan Daftar Hadir'
                : 'A. Identitas Kegiatan & Pengaturan Pajak'}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pen-kegiatan-select"
                  className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                >
                  Ambil Cepat dari Kegiatan APBDes (Opsional)
                </label>
                <select
                  id="pen-kegiatan-select"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setKegiatanJudul(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                >
                  <option value="">-- Pilih kegiatan APBDes atau ketik manual --</option>
                  {kegiatanList.map((k) => (
                    <option key={k.id} value={k.nama_kegiatan}>
                      {k.kode_kegiatan ? `${k.kode_kegiatan} - ` : ''}
                      {k.nama_kegiatan}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pen-kegiatan-judul"
                  className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                >
                  Nama / Judul Kegiatan <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="pen-kegiatan-judul"
                  type="text"
                  required
                  value={kegiatanJudul}
                  onChange={(e) => setKegiatanJudul(e.target.value)}
                  placeholder={
                    kategori === 'DAFTAR_HADIR'
                      ? 'Contoh: Musyawarah Desa Pembahasan RKPDes Tahun 2026'
                      : kategori === 'TRANSPORT'
                      ? 'Contoh: RAPAT KOORDINASI BPD TAHUN 2026'
                      : kategori === 'INSENTIF'
                      ? 'Contoh: PENYALURAN INSENTIF RT/RW TAHUN 2026'
                      : kategori === 'BARANG'
                      ? 'Contoh: PENYALURAN BANTUAN SEMBAKO / SERAGAM TAHUN 2026'
                      : 'Contoh: MUSYAWARAH DESA KHUSUS BLT DD 2026'
                  }
                  className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-medium bg-white text-[#0F172A]"
                />
              </div>
            </div>

            {kategori === 'DAFTAR_HADIR' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="pen-dh-tanggal"
                      className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                    >
                      Tanggal Kegiatan
                    </label>
                    <input
                      id="pen-dh-tanggal"
                      type="date"
                      value={tanggalIso}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTanggalIso(val);
                        setTanggalBayarIso(val);
                        if (val.length >= 4) {
                          setTahunDok(val.slice(0, 4));
                        }
                      }}
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white text-[#0F172A]"
                    />
                    <span className="text-xs text-[#475569] mt-1 block">
                      Tercetak: {namaHari(isoToDdMmYyyy(tanggalIso))}, {tgl(isoToDdMmYyyy(tanggalIso))}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="pen-dh-waktu"
                      className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                    >
                      Waktu
                    </label>
                    <input
                      id="pen-dh-waktu"
                      type="text"
                      value={dhWaktu}
                      onChange={(e) => setDhWaktu(e.target.value)}
                      placeholder="Contoh: 09.00 WIB - selesai"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pen-dh-tempat"
                      className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                    >
                      Tempat
                    </label>
                    <input
                      id="pen-dh-tempat"
                      type="text"
                      value={dhTempat}
                      onChange={(e) => setDhTempat(e.target.value)}
                      placeholder="Contoh: Kantor Balai Desa Poncol"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer text-sm text-[#0F172A] select-none">
                  <input
                    type="checkbox"
                    checked={dhTampilkanLp}
                    onChange={(e) => setDhTampilkanLp(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4D3E]"
                  />
                  <span>Tampilkan kolom <strong>L/P</strong> (Jenis Kelamin) pada tabel cetak Daftar Hadir</span>
                </label>
              </div>
            ) : (
              <>
                {kategori !== 'TRANSPORT' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label
                        htmlFor="pen-sub-judul"
                        className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                      >
                        {kategori === 'INSENTIF'
                          ? 'Peruntukan Insentif (Sub-Judul)'
                          : kategori === 'BARANG'
                          ? 'Jenis / Keterangan Barang setelah "Barang/" (Sub-Judul)'
                          : 'Peruntukan Honorarium (Sub-Judul)'}
                      </label>
                      <input
                        id="pen-sub-judul"
                        type="text"
                        value={subJudul}
                        onChange={(e) => setSubJudul(e.target.value)}
                        placeholder={
                          kategori === 'INSENTIF'
                            ? 'Contoh: RT / RW, KADER POSYANDU (kosongkan jika hanya DAFTAR PENERIMAAN INSENTIF)'
                            : kategori === 'BARANG'
                            ? 'Contoh: SEMBAKO, SERAGAM, BIBIT (tercetak: DAFTAR PENERIMAAN BARANG/...)'
                            : 'Contoh: NARASUMBER (kosongkan jika hanya DAFTAR PENERIMAAN HONORARIUM)'
                        }
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                      />
                      {kategori === 'BARANG' && (
                        <span className="text-xs text-[#475569] mt-1 block">
                          Judul tercetak:{' '}
                          <strong className="uppercase">
                            {subJudul.trim()
                              ? `DAFTAR PENERIMAAN BARANG/${subJudul.trim().toUpperCase()}`
                              : 'DAFTAR PENERIMAAN BARANG'}
                          </strong>
                        </span>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {getSubPresets(kategori).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSubJudul(preset)}
                            className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                              subJudul.toUpperCase() === preset
                                ? 'bg-[#E6F0EC] border-[#1B4D3E] text-[#1B4D3E] font-semibold'
                                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="pen-tahun"
                        className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                      >
                        Tahun Anggaran
                      </label>
                      <input
                        id="pen-tahun"
                        type="text"
                        value={tahunDok}
                        onChange={(e) => setTahunDok(e.target.value)}
                        placeholder="2026"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white text-[#0F172A]"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="pen-tanggal"
                      className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                    >
                      Tanggal Daftar Penerimaan
                    </label>
                    <input
                      id="pen-tanggal"
                      type="date"
                      value={tanggalIso}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTanggalIso(val);
                        if (!tanggalBayarIso || tanggalBayarIso === tanggalIso) {
                          setTanggalBayarIso(val);
                        }
                        if (val.length >= 4 && (!tahunDok || tahunDok === tanggalIso.slice(0, 4))) {
                          setTahunDok(val.slice(0, 4));
                        }
                      }}
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white text-[#0F172A]"
                    />
                    <span className="text-xs text-[#475569] mt-1 block">
                      Tercetak: {tgl(isoToDdMmYyyy(tanggalIso))}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="pen-tanggal-bayar"
                      className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                    >
                      Tanggal Lunas Dibayar
                    </label>
                    <input
                      id="pen-tanggal-bayar"
                      type="date"
                      value={tanggalBayarIso}
                      onChange={(e) => setTanggalBayarIso(e.target.value)}
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white text-[#0F172A]"
                    />
                    <span className="text-xs text-[#475569] mt-1 block">
                      Tercetak: Lunas Dibayar, {tgl(isoToDdMmYyyy(tanggalBayarIso))}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="pen-tarif-pph"
                      className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                    >
                      Tarif PPh 21 (%)
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        id="pen-tarif-pph"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={tarifPph21}
                        onChange={(e) => setTarifPph21(Number(e.target.value))}
                        className="w-24 px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-bold num-tabular bg-white text-[#0F172A]"
                      />
                      <div className="flex items-center gap-1">
                        {PPH_PRESETS.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => setTarifPph21(rate)}
                            className={`px-2.5 py-2 min-h-[40px] text-xs font-semibold num-tabular rounded-lg border transition-colors cursor-pointer ${
                              tarifPph21 === rate
                                ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            {rate}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Section B: Penandatangan */}
          <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {kategori === 'DAFTAR_HADIR'
                  ? 'B. Penandatangan Dokumen (Mengetahui Kepala Desa)'
                  : 'B. Penandatangan Dokumen (PKPKD · Koordinator PPKD · Bendahara Desa)'}
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Otomatis terisi dari Master Data &gt; Profil Desa. Tetap dapat diubah khusus untuk dokumen ini bila ada pergantian atau Plt.
              </p>
            </div>

            {kategori === 'DAFTAR_HADIR' ? (
              <div className="max-w-md p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between gap-2">
                <label
                  htmlFor="pen-kades"
                  className="block text-xs font-semibold text-[#334155] leading-snug"
                >
                  Mengetahui · Kepala Desa
                </label>
                <input
                  id="pen-kades"
                  type="text"
                  value={kepalaDesaNama}
                  onChange={(e) => setKepalaDesaNama(e.target.value)}
                  placeholder="Nama Kepala Desa"
                  className="w-full px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white font-semibold text-[#0F172A] mt-auto"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between gap-2">
                  <label
                    htmlFor="pen-kades"
                    className="block text-xs font-semibold text-[#334155] leading-snug"
                  >
                    Mengetahui · Kepala Desa (PKPKD)
                  </label>
                  <input
                    id="pen-kades"
                    type="text"
                    value={kepalaDesaNama}
                    onChange={(e) => setKepalaDesaNama(e.target.value)}
                    placeholder="Nama Kepala Desa"
                    className="w-full px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white font-semibold text-[#0F172A] mt-auto"
                  />
                </div>

                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between gap-2">
                  <label
                    htmlFor="pen-sekdes"
                    className="block text-xs font-semibold text-[#334155] leading-snug"
                  >
                    Setuju dibayar · Sekretaris Desa (PPKD)
                  </label>
                  <input
                    id="pen-sekdes"
                    type="text"
                    value={sekretarisDesaNama}
                    onChange={(e) => setSekretarisDesaNama(e.target.value)}
                    placeholder="Nama Sekretaris Desa"
                    className="w-full px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white font-semibold text-[#0F172A] mt-auto"
                  />
                </div>

                <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col justify-between gap-2">
                  <label
                    htmlFor="pen-bendahara"
                    className="block text-xs font-semibold text-[#334155] leading-snug"
                  >
                    Lunas Dibayar · Bendahara Desa
                  </label>
                  <input
                    id="pen-bendahara"
                    type="text"
                    value={bendaharaDesaNama}
                    onChange={(e) => setBendaharaDesaNama(e.target.value)}
                    placeholder="Nama Bendahara Desa"
                    className="w-full px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white font-semibold text-[#0F172A] mt-auto"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section C: Pembuat Tabel Sesuai Format */}
          <div className="space-y-4 pt-4 border-t border-[#E2E8F0]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  {kategori === 'DAFTAR_HADIR'
                    ? 'C. Susun Daftar Peserta Hadir'
                    : `C. Susun Tabel Penerima (${getKategoriPenerimaanLabel(kategori)})`}
                </h3>
                <p className="text-sm text-[#475569] mt-0.5">
                  {kategori === 'DAFTAR_HADIR'
                    ? 'Isi nama lengkap, jabatan/unsur, dan alamat/instansi — atau biarkan kosong untuk formulir tanda tangan siap tulis tangan.'
                    : `Isi nama, ${getRoleColLabel(kategori).toLowerCase()}, dan nominal — atau biarkan kosong untuk membuat formulir tanda tangan siap tulis tangan.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activePejabatList.length > 0 && (
                  <>
                    <label htmlFor="pen-add-pejabat" className="sr-only">
                      Tambah penerima dari master pejabat
                    </label>
                    <select
                      id="pen-add-pejabat"
                      value=""
                      onChange={(e) => handleAppendFromPejabat(e.target.value)}
                      className="px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                    >
                      <option value="">+ Tambah dari Pejabat...</option>
                      {activePejabatList.map((pej) => (
                        <option key={pej.id} value={pej.id}>
                          {pej.nama} ({pej.jabatan})
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleAddRows(1)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] text-sm font-semibold"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tambah 1 Baris</span>
                </button>

                <div className="inline-flex flex-wrap items-center gap-1.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5">
                  <Rows3 className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                  <label htmlFor="pen-jumlah-baris" className="text-xs font-semibold text-[#334155]">
                    Jumlah Baris:
                  </label>
                  <input
                    id="pen-jumlah-baris"
                    type="number"
                    min={1}
                    max={200}
                    value={jumlahBarisInput || ''}
                    onChange={(e) => setJumlahBarisInput(Number(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSetRowCount(jumlahBarisInput || 1, false);
                      }
                    }}
                    className="w-16 px-2 py-1 min-h-[34px] border border-[#CBD5E1] rounded bg-white text-sm font-bold text-center num-tabular"
                    title="Masukkan jumlah baris yang diinginkan operator"
                  />
                  <button
                    type="button"
                    onClick={() => handleSetRowCount(jumlahBarisInput || 1, false)}
                    className="btn-primary px-3 py-1.5 text-xs font-semibold"
                    title="Sesuaikan jumlah baris tabel tanpa menghapus isian yang sudah ada"
                  >
                    Terapkan
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetRowCount(jumlahBarisInput || 1, true)}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold"
                    title="Buat sejumlah baris kosong baru siap tulis tangan"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>
            </div>

            {/* Alat bantu isi nominal seragam (bukan Daftar Hadir) */}
            {kategori !== 'DAFTAR_HADIR' && (
              <div className="flex flex-wrap items-center gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 text-sm">
                <label htmlFor="pen-nominal-massal" className="text-[#334155] font-medium">
                  Isi Nominal Massal (Opsional):
                </label>
                <input
                  id="pen-nominal-massal"
                  type="text"
                  inputMode="numeric"
                  value={nominalMassal > 0 ? formatRibuan(nominalMassal) : ''}
                  onChange={(e) => setNominalMassal(parseRupiah(e.target.value))}
                  placeholder="Mis. 100.000"
                  className="w-36 px-3 py-1.5 min-h-[40px] border border-[#CBD5E1] rounded-lg bg-white text-sm num-tabular font-semibold"
                />
                <button
                  type="button"
                  onClick={handleApplyNominalMassal}
                  className="btn-secondary px-3.5 py-2 min-h-[40px] text-sm font-semibold"
                >
                  Terapkan ke Semua Baris
                </button>
              </div>
            )}

            {/* Tabel Editor Desktop */}
            {kategori === 'DAFTAR_HADIR' ? (
              <div className="hidden md:block border border-[#E2E8F0] rounded-xl max-h-[55vh] overflow-y-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-[#F8FAFC] text-[#334155] border-b border-[#E2E8F0] font-bold text-xs uppercase sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-3 w-12 text-center">No</th>
                      <th className="px-3 py-3 w-[34%]">Nama Lengkap</th>
                      <th className="px-3 py-3 w-[26%]">Jabatan / Unsur</th>
                      <th className="px-3 py-3 w-[30%]">Alamat / Instansi</th>
                      <th className="px-3 py-3 w-14 text-center">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {formRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2 text-center text-[#475569] num-tabular">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            aria-label={`Nama lengkap peserta baris ${idx + 1}`}
                            value={row.nama}
                            onChange={(e) => handleRowChange(idx, 'nama', e.target.value)}
                            placeholder="Nama lengkap (boleh kosong)"
                            className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            aria-label={`Jabatan / Unsur baris ${idx + 1}`}
                            value={row.kedudukan}
                            onChange={(e) => handleRowChange(idx, 'kedudukan', e.target.value)}
                            placeholder="Kepala Desa / BPD / RT / Tokoh"
                            className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            aria-label={`Alamat / Instansi baris ${idx + 1}`}
                            value={row.alamat || ''}
                            onChange={(e) => handleRowChange(idx, 'alamat', e.target.value)}
                            placeholder="Desa / Dukuh / Instansi"
                            className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          {formRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(idx)}
                              aria-label={`Hapus baris peserta ke-${idx + 1}`}
                              className="p-2 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                              title="Hapus Baris"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="hidden md:block border border-[#E2E8F0] rounded-xl max-h-[55vh] overflow-y-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-[#F8FAFC] text-[#334155] border-b border-[#E2E8F0] font-bold text-xs uppercase sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-3 w-12 text-center">No</th>
                      <th className="px-3 py-3 w-[28%]">Nama</th>
                      <th className="px-3 py-3 w-[22%]">{getRoleColLabel(kategori)}</th>
                      <th className="px-3 py-3 w-[16%] text-right">Penerimaan (Rp)</th>
                      <th className="px-3 py-3 w-[13%] text-right">PPh 21 ({tarifPph21}%)</th>
                      <th className="px-3 py-3 w-[14%] text-right">{getNetColLabel(kategori)}</th>
                      <th className="px-3 py-3 w-14 text-center">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {formRows.map((row, idx) => {
                      const bruto = Math.round(Number(row.nominal) || 0);
                      const pph = bruto > 0 && tarifPph21 > 0 ? Math.round((bruto * tarifPph21) / 100) : 0;
                      const bersih = bruto > 0 ? bruto - pph : 0;
                      return (
                        <tr key={row.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-3 py-2 text-center text-[#475569] num-tabular">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              aria-label={`Nama penerima baris ${idx + 1}`}
                              value={row.nama}
                              onChange={(e) => handleRowChange(idx, 'nama', e.target.value)}
                              placeholder="Nama penerima (boleh kosong)"
                              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              aria-label={`${getRoleColLabel(kategori)} baris ${idx + 1}`}
                              value={row.kedudukan}
                              onChange={(e) => handleRowChange(idx, 'kedudukan', e.target.value)}
                              placeholder={getRolePlaceholder(kategori)}
                              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Nominal penerimaan baris ${idx + 1}`}
                              value={row.nominal > 0 ? formatRibuan(row.nominal) : ''}
                              onChange={(e) =>
                                handleRowChange(idx, 'nominal', parseRupiah(e.target.value))
                              }
                              placeholder="0"
                              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white text-right font-semibold num-tabular"
                            />
                          </td>
                          <td className="px-3 py-2 text-right text-[#B91C1C] num-tabular whitespace-nowrap">
                            {bruto > 0 ? (pph > 0 ? formatRupiah(pph) : '-') : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-[#0F172A] num-tabular whitespace-nowrap">
                            {bruto > 0 ? formatRupiah(bersih) : '-'}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {formRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(idx)}
                                aria-label={`Hapus baris penerima ke-${idx + 1}`}
                                className="p-2 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                                title="Hapus Baris"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-[#F8FAFC] border-t-2 border-[#CBD5E1] font-bold text-sm sticky bottom-0">
                    <tr>
                      <td colSpan={3} className="px-3 py-3 text-center uppercase text-[#334155]">
                        {getTotalRowLabel(kategori)}
                      </td>
                      <td className="px-3 py-3 text-right num-tabular text-[#0F172A]">
                        {builderTotals.bruto > 0 ? formatRupiah(builderTotals.bruto) : '-'}
                      </td>
                      <td className="px-3 py-3 text-right num-tabular text-[#B91C1C]">
                        {builderTotals.pph > 0 ? formatRupiah(builderTotals.pph) : '-'}
                      </td>
                      <td className="px-3 py-3 text-right num-tabular text-[#1B4D3E]">
                        {builderTotals.bersih > 0 ? formatRupiah(builderTotals.bersih) : '-'}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* Editor Kartu Mobile (1 kolom) */}
            {kategori === 'DAFTAR_HADIR' ? (
              <div className="md:hidden space-y-3">
                {formRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="p-3.5 border border-[#E2E8F0] rounded-xl bg-[#F8FAFC] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#334155] num-tabular">
                        Baris #{idx + 1}
                      </span>
                      {formRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          aria-label={`Hapus baris ${idx + 1}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-white border border-[#FECACA] rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <div>
                      <label htmlFor={`m-dh-nama-${row.id}`} className="block text-xs font-semibold text-[#334155] mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        id={`m-dh-nama-${row.id}`}
                        type="text"
                        value={row.nama}
                        onChange={(e) => handleRowChange(idx, 'nama', e.target.value)}
                        placeholder="Nama lengkap (boleh kosong)"
                        className="w-full px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor={`m-dh-jab-${row.id}`} className="block text-xs font-semibold text-[#334155] mb-1">
                        Jabatan / Unsur
                      </label>
                      <input
                        id={`m-dh-jab-${row.id}`}
                        type="text"
                        value={row.kedudukan}
                        onChange={(e) => handleRowChange(idx, 'kedudukan', e.target.value)}
                        placeholder="Kepala Desa / BPD / RT / Tokoh"
                        className="w-full px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor={`m-dh-alm-${row.id}`} className="block text-xs font-semibold text-[#334155] mb-1">
                        Alamat / Instansi
                      </label>
                      <input
                        id={`m-dh-alm-${row.id}`}
                        type="text"
                        value={row.alamat || ''}
                        onChange={(e) => handleRowChange(idx, 'alamat', e.target.value)}
                        placeholder="Desa / Dukuh / Instansi"
                        className="w-full px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="md:hidden space-y-3">
                {formRows.map((row, idx) => {
                  const bruto = Math.round(Number(row.nominal) || 0);
                  const pph = bruto > 0 && tarifPph21 > 0 ? Math.round((bruto * tarifPph21) / 100) : 0;
                  const bersih = bruto > 0 ? bruto - pph : 0;
                  return (
                    <div
                      key={row.id}
                      className="p-3.5 border border-[#E2E8F0] rounded-xl bg-[#F8FAFC] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#334155] num-tabular">
                          Baris #{idx + 1}
                        </span>
                        {formRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            aria-label={`Hapus baris ${idx + 1}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-white border border-[#FECACA] rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                      <div>
                        <label htmlFor={`m-nama-${row.id}`} className="block text-xs font-semibold text-[#334155] mb-1">
                          Nama Penerima
                        </label>
                        <input
                          id={`m-nama-${row.id}`}
                          type="text"
                          value={row.nama}
                          onChange={(e) => handleRowChange(idx, 'nama', e.target.value)}
                          placeholder="Nama penerima (boleh kosong)"
                          className="w-full px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor={`m-ked-${row.id}`} className="block text-xs font-semibold text-[#334155] mb-1">
                          {getRoleColLabel(kategori)}
                        </label>
                        <input
                          id={`m-ked-${row.id}`}
                          type="text"
                          value={row.kedudukan}
                          onChange={(e) => handleRowChange(idx, 'kedudukan', e.target.value)}
                          placeholder={getRolePlaceholder(kategori)}
                          className="w-full px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor={`m-nom-${row.id}`} className="block text-xs font-semibold text-[#334155] mb-1">
                          Penerimaan (Rp)
                        </label>
                        <input
                          id={`m-nom-${row.id}`}
                          type="text"
                          inputMode="numeric"
                          value={row.nominal > 0 ? formatRibuan(row.nominal) : ''}
                          onChange={(e) =>
                            handleRowChange(idx, 'nominal', parseRupiah(e.target.value))
                          }
                          placeholder="0"
                          className="w-full px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white font-semibold num-tabular"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] text-xs num-tabular">
                        <div>
                          <span className="text-[#475569] block">PPh 21 ({tarifPph21}%)</span>
                          <strong className="text-[#B91C1C]">
                            {bruto > 0 && pph > 0 ? formatRupiah(pph) : '-'}
                          </strong>
                        </div>
                        <div className="text-right">
                          <span className="text-[#475569] block">
                            {getNetColLabel(kategori, true)}
                          </span>
                          <strong className="text-[#1B4D3E]">
                            {bruto > 0 ? formatRupiah(bersih) : '-'}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Ringkasan Total Mobile */}
                <div className="p-3.5 rounded-xl bg-[#E6F0EC] border border-[#1B4D3E]/20 grid grid-cols-3 gap-2 text-center num-tabular">
                  <div>
                    <span className="text-[11px] text-[#334155] block">Total Bruto</span>
                    <strong className="text-xs text-[#0F172A]">
                      {builderTotals.bruto > 0 ? formatRupiah(builderTotals.bruto) : '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#334155] block">PPh 21</span>
                    <strong className="text-xs text-[#B91C1C]">
                      {builderTotals.pph > 0 ? formatRupiah(builderTotals.pph) : '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#334155] block">Total Bersih</span>
                    <strong className="text-xs text-[#1B4D3E]">
                      {builderTotals.bersih > 0 ? formatRupiah(builderTotals.bersih) : '-'}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep('list')}
              className="btn-secondary px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full sm:w-auto"
            >
              Batal
            </button>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSave(false)}
                className="btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-60"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan Data'}</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSave(true)}
                className="btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-60"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan & Pratinjau Cetak'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAMPILAN UTAMA: DAFTAR BERKAS & RINCIAN */}
      {step === 'list' && (
        isInitialLoading ? (
          <div className="pdw-card p-5">
            <TableSkeleton rows={5} cols={4} />
          </div>
        ) : loadError && penerimaanList.length === 0 ? (
          <div className="pdw-card p-6">
            <ErrorState
              title="Gagal Memuat Daftar Penerimaan"
              message={loadError}
              onRetry={loadData}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Kolom Kiri: Daftar Berkas Penerimaan */}
            <div className="pdw-card p-4 space-y-3 flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] num-tabular">
                  Berkas Penerimaan ({filteredPenerimaanList.length})
                </h3>
              </div>

              {/* Cari Berkas */}
              <div className="relative">
                <label htmlFor="pen-search" className="sr-only">
                  Cari daftar penerimaan
                </label>
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="pen-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kegiatan atau jenis..."
                  className="w-full pl-9 pr-8 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A] placeholder:text-[#64748B]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Filter Kategori */}
              <div className="flex flex-wrap gap-1 bg-[#F1F5F9] p-1 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setFilterKategori('ALL')}
                  className={`flex-1 min-w-[54px] px-2 py-2 min-h-[36px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterKategori === 'ALL'
                      ? 'bg-white text-[#0F172A] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setFilterKategori('TRANSPORT')}
                  className={`flex-1 min-w-[66px] px-2 py-2 min-h-[36px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterKategori === 'TRANSPORT'
                      ? 'bg-white text-[#1B4D3E] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Transport
                </button>
                <button
                  type="button"
                  onClick={() => setFilterKategori('HONORARIUM')}
                  className={`flex-1 min-w-[74px] px-2 py-2 min-h-[36px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterKategori === 'HONORARIUM'
                      ? 'bg-white text-[#B45309] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Honorarium
                </button>
                <button
                  type="button"
                  onClick={() => setFilterKategori('INSENTIF')}
                  className={`flex-1 min-w-[60px] px-2 py-2 min-h-[36px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterKategori === 'INSENTIF'
                      ? 'bg-white text-[#047857] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Insentif
                </button>
                <button
                  type="button"
                  onClick={() => setFilterKategori('BARANG')}
                  className={`flex-1 min-w-[58px] px-2 py-2 min-h-[36px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterKategori === 'BARANG'
                      ? 'bg-white text-[#0F172A] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Barang
                </button>
                <button
                  type="button"
                  onClick={() => setFilterKategori('DAFTAR_HADIR')}
                  className={`flex-1 min-w-[54px] px-2 py-2 min-h-[36px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filterKategori === 'DAFTAR_HADIR'
                      ? 'bg-white text-[#1D4ED8] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Hadir
                </button>
              </div>

              {filteredPenerimaanList.length === 0 ? (
                <div className="py-6">
                  <EmptyState
                    icon={<FileSpreadsheet className="w-6 h-6" aria-hidden="true" />}
                    title="Belum ada berkas penerimaan"
                    description={
                      searchQuery
                        ? `Tidak ada berkas yang cocok dengan "${searchQuery}".`
                        : 'Buat daftar penerimaan transport, honorarium, insentif, barang, atau daftar hadir baru.'
                    }
                    action={
                      <button
                        type="button"
                        onClick={handleStartCreate}
                        className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] text-sm"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Buat Daftar Penerimaan</span>
                      </button>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="space-y-2 flex-1">
                    {paginatedPenerimaanList.map((p) => {
                      const kat = inferKategoriPenerimaan(p);
                      const count = (pesertaByPenerimaanId.get(p.id) || []).length;
                      const isSelected = activePenerimaan?.id === p.id;
                      const labelName = p.kegiatan || p.jenis || 'Daftar Penerimaan';
                      return (
                        <div
                          key={p.id}
                          onClick={() => setSelectedPenerimaanId(p.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedPenerimaanId(p.id);
                            }
                          }}
                          className={`p-3 rounded-xl border text-left cursor-pointer transition flex items-start justify-between gap-2 ${
                            isSelected
                              ? 'border-[#1B4D3E] bg-[#E6F0EC]/50 shadow-2xs'
                              : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <StatusBadge
                                tone={getKategoriPenerimaanTone(kat)}
                                label={
                                  kat === 'TRANSPORT'
                                    ? 'Transport'
                                    : getKategoriPenerimaanLabel(kat)
                                }
                                size="sm"
                              />
                              {kat !== 'TRANSPORT' && kat !== 'DAFTAR_HADIR' && p.sub_judul && (
                                <span className="text-xs text-[#475569] font-medium truncate">
                                  {p.sub_judul}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-bold text-[#0F172A] truncate">{labelName}</p>
                            <span className="text-xs text-[#475569] mt-1 block num-tabular">
                              {kat === 'DAFTAR_HADIR'
                                ? `${tgl(p.tanggal)} · ${count} baris`
                                : `${tgl(p.tanggal)} · PPh ${p.tarif_pph21}% · ${count} baris`}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartEdit(p);
                              }}
                              aria-label={`Ubah tabel ${labelName}`}
                              className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-[#475569] hover:text-[#1B4D3E] hover:bg-white rounded-lg cursor-pointer"
                              title="Ubah Tabel"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget({ id: p.id, label: labelName });
                              }}
                              aria-label={`Hapus ${labelName}`}
                              className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                              title="Hapus Berkas"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {filteredPenerimaanList.length > LIST_PAGE_SIZE && (
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <Pagination
                        currentPage={safePage}
                        totalItems={filteredPenerimaanList.length}
                        pageSize={LIST_PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        itemLabel="berkas"
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Kolom Kanan: Rincian Tabel & Pratinjau Cetak */}
            <div className="lg:col-span-2 pdw-card overflow-hidden">
              {activePenerimaan ? (
                <div>
                  <div className="p-4 sm:p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge
                          tone={getKategoriPenerimaanTone(activeKategori)}
                          label={
                            activeKategori === 'TRANSPORT'
                              ? 'Bantuan Transport'
                              : activeKategori === 'BARANG'
                              ? activePenerimaan.sub_judul
                                ? `Barang/${activePenerimaan.sub_judul}`
                                : 'Barang'
                              : `${getKategoriPenerimaanLabel(activeKategori)} ${activePenerimaan.sub_judul || ''}`.trim()
                          }
                          size="sm"
                        />
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A] mt-1.5">
                        {activePenerimaan.kegiatan || activePenerimaan.jenis}
                      </h3>
                      <p className="text-sm text-[#475569] mt-0.5 num-tabular">
                        {activeKategori === 'DAFTAR_HADIR'
                          ? `${namaHari(activePenerimaan.tanggal)}, ${tgl(activePenerimaan.tanggal)}`
                          : `Tanggal: ${tgl(activePenerimaan.tanggal)} · Lunas Dibayar: ${tgl(activePenerimaan.tanggal_bayar || activePenerimaan.tanggal)}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(activePenerimaan)}
                        className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-sm font-semibold flex-1 sm:flex-initial"
                      >
                        <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Ubah Tabel</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPrintPreviewData({
                            penerimaan: activePenerimaan,
                            peserta: activePesertaList,
                          })
                        }
                        className="btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold flex-1 sm:flex-initial"
                      >
                        <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Pratinjau &amp; Cetak A4</span>
                      </button>
                    </div>
                  </div>

                  {/* Ringkasan */}
                  {activeKategori === 'DAFTAR_HADIR' ? (
                    (() => {
                      const meta = parseDaftarHadirMeta(activePenerimaan.sub_judul);
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          <div className="p-3.5 text-center">
                            <span className="text-xs font-medium text-[#475569] block">Waktu</span>
                            <span className="text-sm font-bold text-[#0F172A] mt-0.5 block">
                              {meta.waktu || '-'}
                            </span>
                          </div>
                          <div className="p-3.5 text-center">
                            <span className="text-xs font-medium text-[#475569] block">Tempat</span>
                            <span className="text-sm font-bold text-[#0F172A] mt-0.5 block">
                              {meta.tempat || '-'}
                            </span>
                          </div>
                          <div className="p-3.5 text-center">
                            <span className="text-xs font-medium text-[#475569] block">Jumlah Baris</span>
                            <span className="text-sm font-bold text-[#1B4D3E] num-tabular mt-0.5 block">
                              {activePesertaList.length} baris{meta.tampilkanLp ? ' · +L/P' : ''}
                            </span>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-b border-[#E2E8F0] bg-[#F8FAFC]">
                      <div className="p-3.5 text-center">
                        <span className="text-xs font-medium text-[#475569] block">Total Penerimaan</span>
                        <span className="text-base font-bold text-[#0F172A] num-tabular mt-0.5 block">
                          {activeTotals.bruto > 0 ? formatRupiah(activeTotals.bruto) : '-'}
                        </span>
                      </div>
                      <div className="p-3.5 text-center">
                        <span className="text-xs font-medium text-[#475569] block">
                          Potongan PPh 21 ({activeTarif}%)
                        </span>
                        <span className="text-base font-bold text-[#B91C1C] num-tabular mt-0.5 block">
                          {activeTotals.pph > 0 ? formatRupiah(activeTotals.pph) : '-'}
                        </span>
                      </div>
                      <div className="p-3.5 text-center">
                        <span className="text-xs font-medium text-[#475569] block">
                          {getNetColLabel(activeKategori, true)}
                        </span>
                        <span className="text-base font-bold text-[#1B4D3E] num-tabular mt-0.5 block">
                          {activeTotals.bersih > 0 ? formatRupiah(activeTotals.bersih) : '-'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Tabel Rincian Desktop */}
                  {activeKategori === 'DAFTAR_HADIR' ? (
                    <div className="hidden md:block max-h-[52vh] overflow-y-auto">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead className="bg-[#F8FAFC] text-[#334155] border-b border-[#E2E8F0] font-bold uppercase text-xs sticky top-0 z-10">
                          <tr>
                            <th className="px-3.5 py-3 w-12 text-center">No</th>
                            <th className="px-3.5 py-3">Nama Lengkap</th>
                            <th className="px-3.5 py-3">Jabatan / Unsur</th>
                            <th className="px-3.5 py-3">Alamat / Instansi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {activePesertaList.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="p-6 text-center text-[#475569]">
                                Belum ada baris peserta. Klik <strong>Ubah Tabel</strong> untuk mengisi atau membuat baris kosong.
                              </td>
                            </tr>
                          ) : (
                            activePesertaList.map((pes, idx) => {
                              const parsed = parseDaftarHadirRow(pes.kedudukan);
                              return (
                                <tr key={pes.id} className="hover:bg-[#F8FAFC]">
                                  <td className="px-3.5 py-3 text-center text-[#475569] num-tabular">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3.5 py-3 font-semibold text-[#0F172A]">
                                    {pes.nama || (
                                      <span className="text-[#64748B] italic font-normal">
                                        (Baris kosong siap tulis)
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-3 text-[#334155]">
                                    {parsed.jabatan || '-'}
                                  </td>
                                  <td className="px-3.5 py-3 text-[#334155]">
                                    {parsed.alamat || '-'}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="hidden md:block max-h-[52vh] overflow-y-auto">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead className="bg-[#F8FAFC] text-[#334155] border-b border-[#E2E8F0] font-bold uppercase text-xs sticky top-0 z-10">
                          <tr>
                            <th className="px-3.5 py-3 w-12 text-center">No</th>
                            <th className="px-3.5 py-3">Nama</th>
                            <th className="px-3.5 py-3">{getRoleColLabel(activeKategori)}</th>
                            <th className="px-3.5 py-3 text-right">Penerimaan</th>
                            <th className="px-3.5 py-3 text-right">PPh 21</th>
                            <th className="px-3.5 py-3 text-right">
                              {getNetColLabel(activeKategori)}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {activePesertaList.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-6 text-center text-[#475569]">
                                Belum ada baris penerima. Klik <strong>Ubah Tabel</strong> untuk mengisi atau membuat baris kosong.
                              </td>
                            </tr>
                          ) : (
                            activePesertaList.map((pes, idx) => {
                              const bruto = Math.round(Number(pes.nominal) || 0);
                              const pph =
                                bruto > 0 && activeTarif > 0
                                  ? Math.round((bruto * activeTarif) / 100)
                                  : 0;
                              const bersih = bruto > 0 ? bruto - pph : 0;
                              return (
                                <tr key={pes.id} className="hover:bg-[#F8FAFC]">
                                  <td className="px-3.5 py-3 text-center text-[#475569] num-tabular">
                                    {idx + 1}
                                  </td>
                                  <td className="px-3.5 py-3 font-semibold text-[#0F172A]">
                                    {pes.nama || (
                                      <span className="text-[#64748B] italic font-normal">
                                        (Baris kosong siap tulis)
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-3 text-[#334155]">
                                    {pes.kedudukan || '-'}
                                  </td>
                                  <td className="px-3.5 py-3 text-right num-tabular whitespace-nowrap">
                                    {bruto > 0 ? formatRupiah(bruto) : '-'}
                                  </td>
                                  <td className="px-3.5 py-3 text-right text-[#B91C1C] num-tabular whitespace-nowrap">
                                    {bruto > 0 && pph > 0 ? formatRupiah(pph) : '-'}
                                  </td>
                                  <td className="px-3.5 py-3 text-right font-bold text-[#0F172A] num-tabular whitespace-nowrap">
                                    {bruto > 0 ? formatRupiah(bersih) : '-'}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Daftar Rincian Mobile */}
                  {activeKategori === 'DAFTAR_HADIR' ? (
                    <div className="md:hidden divide-y divide-[#E2E8F0]">
                      {activePesertaList.length === 0 ? (
                        <div className="p-6 text-center text-sm text-[#475569]">
                          Belum ada baris peserta. Klik Ubah Tabel untuk mengisi atau membuat baris kosong.
                        </div>
                      ) : (
                        activePesertaList.map((pes, idx) => {
                          const parsed = parseDaftarHadirRow(pes.kedudukan);
                          return (
                            <div key={pes.id} className="p-3.5 space-y-1">
                              <div>
                                <span className="text-xs text-[#475569] num-tabular mr-1.5">
                                  #{idx + 1}
                                </span>
                                <span className="text-sm font-bold text-[#0F172A]">
                                  {pes.nama || '(Baris kosong siap tulis)'}
                                </span>
                              </div>
                              <div className="text-xs text-[#475569]">
                                {parsed.jabatan || '-'}
                                {parsed.alamat ? ` · ${parsed.alamat}` : ''}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    <div className="md:hidden divide-y divide-[#E2E8F0]">
                      {activePesertaList.length === 0 ? (
                        <div className="p-6 text-center text-sm text-[#475569]">
                          Belum ada baris penerima. Klik Ubah Tabel untuk mengisi atau membuat baris kosong.
                        </div>
                      ) : (
                        activePesertaList.map((pes, idx) => {
                          const bruto = Math.round(Number(pes.nominal) || 0);
                          const pph =
                            bruto > 0 && activeTarif > 0
                              ? Math.round((bruto * activeTarif) / 100)
                              : 0;
                          const bersih = bruto > 0 ? bruto - pph : 0;
                          return (
                            <div key={pes.id} className="p-3.5 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-xs text-[#475569] num-tabular mr-1.5">
                                    #{idx + 1}
                                  </span>
                                  <span className="text-sm font-bold text-[#0F172A]">
                                    {pes.nama || '(Baris kosong siap tulis)'}
                                  </span>
                                  <div className="text-xs text-[#475569]">
                                    {pes.kedudukan || '-'}
                                  </div>
                                </div>
                                <div className="text-right num-tabular shrink-0">
                                  <div className="text-sm font-bold text-[#1B4D3E]">
                                    {bruto > 0 ? formatRupiah(bersih) : '-'}
                                  </div>
                                  {bruto > 0 && (
                                    <div className="text-xs text-[#475569]">
                                      Bruto {formatRupiah(bruto)}
                                      {pph > 0 ? ` · PPh ${formatRupiah(pph)}` : ''}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Ringkasan Penandatangan */}
                  {activePenandatangan && (
                    activeKategori === 'DAFTAR_HADIR' ? (
                      <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] text-xs text-center">
                        <span className="text-[#475569] block">Mengetahui · Kepala Desa</span>
                        <span className="font-bold text-[#0F172A] uppercase mt-0.5 block">
                          {activePenandatangan.kepalaDesa}
                        </span>
                      </div>
                    ) : (
                      <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-center">
                        <div>
                          <span className="text-[#475569] block">Kepala Desa (PKPKD)</span>
                          <span className="font-bold text-[#0F172A] uppercase mt-0.5 block">
                            {activePenandatangan.kepalaDesa}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#475569] block">Sekretaris Desa (Koordinator PPKD)</span>
                          <span className="font-bold text-[#0F172A] uppercase mt-0.5 block">
                            {activePenandatangan.sekretarisDesa}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#475569] block">Bendahara Desa</span>
                          <span className="font-bold text-[#0F172A] uppercase mt-0.5 block">
                            {activePenandatangan.bendaharaDesa}
                          </span>
                        </div>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="p-10 text-center space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="max-w-md mx-auto space-y-1">
                    <h4 className="text-base font-bold text-[#0F172A]">
                      Mulai Buat Daftar Penerimaan
                    </h4>
                    <p className="text-sm text-[#475569]">
                      Pilih Transport, Honorarium, Insentif, Barang/..., atau Daftar Hadir mandiri untuk menyusun tabel dan langsung mencetak format A4.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSelectTypeForNew('TRANSPORT')}
                      className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                    >
                      <Wallet className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Bantuan Transport</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTypeForNew('HONORARIUM')}
                      className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                    >
                      <Award className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Honorarium</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTypeForNew('INSENTIF')}
                      className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                    >
                      <Coins className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Insentif</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTypeForNew('BARANG')}
                      className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                    >
                      <Package className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Barang/...</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTypeForNew('DAFTAR_HADIR')}
                      className="btn-secondary inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                    >
                      <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Daftar Hadir</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Daftar Penerimaan"
        description="Berkas daftar penerimaan beserta seluruh baris penerimanya akan dihapus dari sistem."
        itemName={deleteTarget?.label}
        confirmLabel="Hapus Berkas"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={confirmDeletePenerimaan}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* LANGKAH 3: MODAL PRATINJAU & CETAK */}
      {printPreviewData && (
        <PenerimaanPrintModal
          isOpen={true}
          onClose={() => setPrintPreviewData(null)}
          penerimaan={printPreviewData.penerimaan}
          pesertaList={printPreviewData.peserta}
          profilDesa={profilDesa}
          pejabatList={pejabatList}
        />
      )}
    </div>
  );
};
