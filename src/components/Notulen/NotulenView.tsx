/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import {
  Notulen,
  DaftarHadir,
  Kegiatan,
  ProfilDesa,
  Pejabat,
  Libur,
  SpjPembahasanItem,
  SpjKeputusanItem,
  SpjFotoItem,
} from '../../types/pbj';
import { spreadsheetService } from '../../services/spreadsheet';
import {
  ddMmYyyyToIso,
  tgl,
  namaHari,
  formatRentangWaktuSpj,
  validasiTanggalSpj,
  suggestTanggalUndanganHMinus3,
} from '../../utils/formatters';
import { compressImageToJpeg } from '../../utils/imageHelper';
import {
  MASTER_PENERIMA_UNDANGAN,
  CONTOH_SARAN_NOTULENSI,
  normalizeSpjRecord,
  validateSpjForFinalPrint,
} from '../../utils/spjHelper';
import {
  FileCheck2,
  Plus,
  Trash2,
  Users,
  Printer,
  Mail,
  FileText,
  Camera,
  Edit3,
  Image as ImageIcon,
  ChevronRight,
  Upload,
  AlertTriangle,
  AlertCircle,
  Sparkles,
  CalendarClock,
  Search,
  X,
} from 'lucide-react';
import type { DokumenNotulenType } from '../Cetak/NotulensiPrintModal';
import { useDebounce } from '../../hooks/useDebounce';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';
import { TableSkeleton } from '../ui/Skeleton';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { Pagination } from '../ui/Pagination';

const NotulensiPrintModal = lazy(() =>
  import('../Cetak/NotulensiPrintModal').then((m) => ({ default: m.NotulensiPrintModal }))
);

interface NotulenViewProps {
  profilDesa: ProfilDesa;
  kegiatanList: Kegiatan[];
  onRefreshData?: () => void;
}

const PAGE_SIZE = 10;

const getTodayIso = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const normalizeToIsoDate = (val?: string): string => {
  if (!val) return getTodayIso();
  if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  if (val.includes('/')) return ddMmYyyyToIso(val);
  return getTodayIso();
};

export const NotulenView: React.FC<NotulenViewProps> = ({
  profilDesa,
  kegiatanList,
  onRefreshData,
}) => {
  const { toastSuccess, toastError } = useToast();

  const [notulenList, setNotulenList] = useState<Notulen[]>([]);
  const [daftarHadirList, setDaftarHadirList] = useState<DaftarHadir[]>([]);
  const [pejabatList, setPejabatList] = useState<Pejabat[]>([]);
  const [liburList, setLiburList] = useState<Libur[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);

  // Search & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [currentPage, setCurrentPage] = useState(1);

  // Delete Confirmation Dialog
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Print Modal State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [selectedNotulenForPrint, setSelectedNotulenForPrint] = useState<Notulen | null>(null);
  const [initialPrintDoc, setInitialPrintDoc] = useState<DokumenNotulenType>('SEMUA');

  // Dossier Modal (4 in 1)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [activeFormStep, setActiveFormStep] = useState<1 | 2 | 3 | 4>(1);
  const [customPenerimaInput, setCustomPenerimaInput] = useState('');
  const [tempatMode, setTempatMode] = useState<'balai' | 'aula' | 'lainnya'>('balai');
  const [konfirmasiTanggalTerbalik, setKonfirmasiTanggalTerbalik] = useState(false);

  // Form State
  const [formDossier, setFormDossier] = useState<{
    id: string;
    jenis_kegiatan: 'Rapat' | 'Musyawarah';
    nomor_undangan: string;
    nomor_urut_surat_keluar: number;
    kegiatan: string;
    acara: string;
    tgl_undangan: string;
    tgl_kegiatan: string;
    waktu_mulai: string;
    waktu_selesai: string;
    tempat: string;
    penerima_undangan: string[];
    pimpinan_id: string;
    pimpinan_nama: string;
    pimpinan_jabatan: string;
    notulis_id: string;
    notulis_nama: string;
    notulis_jabatan: string;
    jumlah_hadir: string;
    jumlah_baris_hadir: number;
    tampilkan_lp: boolean;
    susunan_acara_items: string[];
    uraian_pembahasan_items: SpjPembahasanItem[];
    keputusan_items: SpjKeputusanItem[];
    fotos: SpjFotoItem[];
    alasan_override_tanggal: string;
  }>({
    id: '',
    jenis_kegiatan: 'Rapat',
    nomor_undangan: '',
    nomor_urut_surat_keluar: 1,
    kegiatan: '',
    acara: '',
    tgl_undangan: getTodayIso(),
    tgl_kegiatan: getTodayIso(),
    waktu_mulai: '09:00',
    waktu_selesai: '',
    tempat: '',
    penerima_undangan: ['Badan Permusyawaratan Desa (BPD)', 'Perangkat Desa'],
    pimpinan_id: '',
    pimpinan_nama: '',
    pimpinan_jabatan: '',
    notulis_id: '',
    notulis_nama: '',
    notulis_jabatan: '',
    jumlah_hadir: '',
    jumlah_baris_hadir: 15,
    tampilkan_lp: false,
    susunan_acara_items: [''],
    uraian_pembahasan_items: [{ butirAcara: '', uraian: '' }],
    keputusan_items: [{ keputusan: '', penanggungJawab: '', batasWaktu: '' }],
    fotos: [
      { slot: 1, url: '', fileId: '', fileName: '', caption: '' },
      { slot: 2, url: '', fileId: '', fileName: '', caption: '' },
      { slot: 3, url: '', fileId: '', fileName: '', caption: '' },
    ],
    alasan_override_tanggal: '',
  });

  const activePejabatList = useMemo(() => {
    return pejabatList.filter(
      (p) => p.aktif === true || String(p.aktif).toUpperCase() === 'TRUE' || p.aktif === ''
    );
  }, [pejabatList]);

  const loadData = async () => {
    setLoadError(null);
    if (notulenList.length === 0) {
      setIsInitialLoading(true);
    }
    try {
      const [not, had, pej, lib] = await Promise.all([
        spreadsheetService.read<Notulen>('NOTULEN'),
        spreadsheetService.read<DaftarHadir>('DAFTAR_HADIR'),
        spreadsheetService.read<Pejabat>('PEJABAT'),
        spreadsheetService.read<Libur>('LIBUR'),
      ]);
      setNotulenList(not);
      setDaftarHadirList(had);
      setPejabatList(pej);
      setLiburList(lib);
    } catch (err: any) {
      const message = err?.message || 'Gagal memuat berkas notulensi dan daftar hadir.';
      setLoadError(message);
      toastError(message, loadData, 'Gagal Memuat Data');
    } finally {
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, isSaving]);

  const namaDesa = profilDesa.nama_desa || 'Poncol';
  const presetBalai = `Balai Desa ${namaDesa}`;
  const presetAula = `Aula Kantor Desa ${namaDesa}`;

  const dateValidation = useMemo(
    () => validasiTanggalSpj(formDossier.tgl_undangan, formDossier.tgl_kegiatan, liburList),
    [formDossier.tgl_undangan, formDossier.tgl_kegiatan, liburList]
  );

  const normalizedRows = useMemo(() => {
    return notulenList.map((n) => {
      const norm = normalizeSpjRecord(n);
      const uploadedCount = norm.fotos.filter((f) => f.url.trim()).length;
      const finalValidation = validateSpjForFinalPrint(norm, 'SEMUA');
      return { raw: n, norm, uploadedCount, finalValidation };
    });
  }, [notulenList]);

  const filteredRows = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return normalizedRows;
    return normalizedRows.filter(({ norm }) => {
      return (
        String(norm.nomor_undangan || '').toLowerCase().includes(q) ||
        String(norm.kegiatan || '').toLowerCase().includes(q) ||
        String(norm.jenis_kegiatan || '').toLowerCase().includes(q) ||
        String(norm.tempat || '').toLowerCase().includes(q) ||
        String(norm.pimpinan_nama || '').toLowerCase().includes(q) ||
        String(norm.notulis_nama || '').toLowerCase().includes(q)
      );
    });
  }, [normalizedRows, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const handleOpenAdd = async () => {
    setIsEditing(false);
    setActiveFormStep(1);
    setKonfirmasiTanggalTerbalik(false);

    const todayIso = getTodayIso();
    const tglRapatDefault = todayIso;
    const suggestedUndangan = suggestTanggalUndanganHMinus3(tglRapatDefault, liburList) || todayIso;
    const tahunRef = parseInt(suggestedUndangan.slice(0, 4), 10) || new Date().getFullYear();

    const preview = await spreadsheetService.getNextSuratKeluarPreview(tahunRef, suggestedUndangan);
    const kadesPejabat =
      activePejabatList.find((p) => p.peran === 'KEPALA_DESA') || activePejabatList[0];
    const notulisDefault = activePejabatList.find((p) => p.id !== kadesPejabat?.id);

    setTempatMode('balai');
    setFormDossier({
      id: `SPJ-${Date.now()}`,
      jenis_kegiatan: 'Rapat',
      nomor_undangan: preview.nomorFormatted,
      nomor_urut_surat_keluar: preview.nomorUrut,
      kegiatan: '',
      acara: '',
      tgl_undangan: suggestedUndangan,
      tgl_kegiatan: tglRapatDefault,
      waktu_mulai: '09:00',
      waktu_selesai: '',
      tempat: presetBalai,
      penerima_undangan: ['Badan Permusyawaratan Desa (BPD)', 'Perangkat Desa'],
      pimpinan_id: kadesPejabat?.id || '',
      pimpinan_nama: kadesPejabat?.nama || profilDesa.kepala_desa || '',
      pimpinan_jabatan: kadesPejabat?.jabatan || 'Kepala Desa',
      notulis_id: notulisDefault?.id || '',
      notulis_nama: notulisDefault?.nama || '',
      notulis_jabatan: notulisDefault?.jabatan || '',
      jumlah_hadir: '',
      jumlah_baris_hadir: 15,
      tampilkan_lp: false,
      susunan_acara_items: [''],
      uraian_pembahasan_items: [{ butirAcara: '', uraian: '' }],
      keputusan_items: [{ keputusan: '', penanggungJawab: '', batasWaktu: '' }],
      fotos: [
        { slot: 1, url: '', fileId: '', fileName: '', caption: '' },
        { slot: 2, url: '', fileId: '', fileName: '', caption: '' },
        { slot: 3, url: '', fileId: '', fileName: '', caption: '' },
      ],
      alasan_override_tanggal: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (n: Notulen) => {
    setIsEditing(true);
    setActiveFormStep(1);
    const norm = normalizeSpjRecord(n);

    if (norm.tempat === presetBalai) setTempatMode('balai');
    else if (norm.tempat === presetAula) setTempatMode('aula');
    else setTempatMode('lainnya');

    const matchPimpinan =
      activePejabatList.find((p) => p.id === norm.pimpinan_id) ||
      activePejabatList.find((p) => p.nama.toLowerCase() === norm.pimpinan_nama.toLowerCase());
    const matchNotulis =
      activePejabatList.find((p) => p.id === norm.notulis_id) ||
      activePejabatList.find((p) => p.nama.toLowerCase() === norm.notulis_nama.toLowerCase());

    setKonfirmasiTanggalTerbalik(Boolean(norm.alasan_override_tanggal));

    setFormDossier({
      id: norm.id,
      jenis_kegiatan: norm.jenis_kegiatan,
      nomor_undangan: norm.nomor_undangan || '',
      nomor_urut_surat_keluar: norm.nomor_urut_surat_keluar || 1,
      kegiatan: norm.kegiatan,
      acara: norm.acara,
      tgl_undangan: normalizeToIsoDate(norm.tgl_undangan || norm.tgl_kegiatan),
      tgl_kegiatan: normalizeToIsoDate(norm.tgl_kegiatan),
      waktu_mulai: norm.waktu_mulai || '09:00',
      waktu_selesai: norm.waktu_selesai || '',
      tempat: norm.tempat || presetBalai,
      penerima_undangan:
        norm.penerima_undangan.length > 0
          ? norm.penerima_undangan
          : ['Badan Permusyawaratan Desa (BPD)', 'Perangkat Desa'],
      pimpinan_id: matchPimpinan?.id || norm.pimpinan_id || '',
      pimpinan_nama: matchPimpinan?.nama || norm.pimpinan_nama || '',
      pimpinan_jabatan: matchPimpinan?.jabatan || norm.pimpinan_jabatan || '',
      notulis_id: matchNotulis?.id || norm.notulis_id || '',
      notulis_nama: matchNotulis?.nama || norm.notulis_nama || '',
      notulis_jabatan: matchNotulis?.jabatan || norm.notulis_jabatan || '',
      jumlah_hadir: norm.jumlah_hadir !== undefined ? String(norm.jumlah_hadir) : '',
      jumlah_baris_hadir: norm.jumlah_baris_hadir,
      tampilkan_lp: norm.tampilkan_lp,
      susunan_acara_items:
        norm.susunan_acara_items.length > 0 ? norm.susunan_acara_items : [''],
      uraian_pembahasan_items:
        norm.uraian_pembahasan_items.length > 0
          ? norm.uraian_pembahasan_items
          : [{ butirAcara: '', uraian: '' }],
      keputusan_items:
        norm.keputusan_items.length > 0
          ? norm.keputusan_items
          : [{ keputusan: '', penanggungJawab: '', batasWaktu: '' }],
      fotos: norm.fotos.map((f, i) => ({
        slot: i + 1,
        url: f.url || '',
        fileId: f.fileId || '',
        fileName: f.fileName || '',
        caption: f.caption || '',
      })),
      alasan_override_tanggal: norm.alasan_override_tanggal || '',
    });
    setIsModalOpen(true);
  };

  const handleTanggalRapatChange = async (newRapatIso: string) => {
    setFormDossier((prev) => ({
      ...prev,
      tgl_kegiatan: newRapatIso,
    }));
  };

  const handleUseSuggestedHMinus3 = async () => {
    const suggested = suggestTanggalUndanganHMinus3(formDossier.tgl_kegiatan, liburList);
    if (!suggested) return;
    if (!isEditing) {
      const tahunRef = parseInt(suggested.slice(0, 4), 10) || new Date().getFullYear();
      const preview = await spreadsheetService.getNextSuratKeluarPreview(tahunRef, suggested);
      setFormDossier((prev) => ({
        ...prev,
        tgl_undangan: suggested,
        nomor_undangan: preview.nomorFormatted,
        nomor_urut_surat_keluar: preview.nomorUrut,
      }));
    } else {
      setFormDossier((prev) => ({ ...prev, tgl_undangan: suggested }));
    }
  };

  const togglePenerima = (label: string) => {
    setFormDossier((prev) => {
      const exists = prev.penerima_undangan.includes(label);
      return {
        ...prev,
        penerima_undangan: exists
          ? prev.penerima_undangan.filter((x) => x !== label)
          : [...prev.penerima_undangan, label],
      };
    });
  };

  const addCustomPenerima = () => {
    const trimmed = customPenerimaInput.trim();
    if (!trimmed) return;
    if (!formDossier.penerima_undangan.includes(trimmed)) {
      setFormDossier((prev) => ({
        ...prev,
        penerima_undangan: [...prev.penerima_undangan, trimmed],
      }));
    }
    setCustomPenerimaInput('');
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    slotIdx: number
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSlot(slotIdx);
    try {
      const compressed = await compressImageToJpeg(file, 1280, 0.8);
      setFormDossier((prev) => {
        const nextFotos = [...prev.fotos];
        nextFotos[slotIdx] = {
          ...nextFotos[slotIdx],
          slot: slotIdx + 1,
          url: compressed.base64Data,
          fileId: 'EMBEDDED',
          fileName: compressed.fileName,
        };
        return { ...prev, fotos: nextFotos };
      });
      toastSuccess(`Foto ${slotIdx + 1} berhasil disematkan.`);
    } catch (err: any) {
      toastError(err?.message || 'Gagal memproses kompresi gambar.');
    } finally {
      setUploadingSlot(null);
      e.target.value = '';
    }
  };

  const handleSaveDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDossier.kegiatan.trim() || formDossier.kegiatan.trim().toLowerCase() === 'undangan') {
      setActiveFormStep(1);
      toastError('Nama Kegiatan wajib diisi dengan jelas (dilarang kosong atau hanya "Undangan").');
      return;
    }
    if (formDossier.penerima_undangan.length === 0) {
      setActiveFormStep(1);
      toastError('Pilih minimal 1 penerima undangan.');
      return;
    }
    if (dateValidation.blockRequiresConfirm) {
      if (!konfirmasiTanggalTerbalik || formDossier.alasan_override_tanggal.trim().length < 5) {
        setActiveFormStep(1);
        toastError(
          'Tanggal undangan harus lebih awal dari tanggal rapat. Jika tetap menyimpan, centang konfirmasi dan isi alasan (min. 5 karakter).'
        );
        return;
      }
    }

    // Validasi keterangan foto (>= 10 karakter) untuk foto yang sudah diunggah
    const invalidPhoto = formDossier.fotos.find(
      (f) => f.url.trim() && f.caption.trim().length < 10
    );
    if (invalidPhoto) {
      setActiveFormStep(4);
      toastError(`Keterangan Foto ${invalidPhoto.slot} wajib diisi minimal 10 karakter.`);
      return;
    }

    setIsSaving(true);
    try {
      let finalNomorUndangan = formDossier.nomor_undangan.trim();
      let finalUrut = formDossier.nomor_urut_surat_keluar;

      if (!isEditing) {
        const tahunRef =
          parseInt(formDossier.tgl_undangan.slice(0, 4), 10) || new Date().getFullYear();
        const committed = await spreadsheetService.commitSuratKeluarCounter(
          tahunRef,
          formDossier.tgl_undangan
        );
        finalUrut = committed.nomorUrut;
        if (!finalNomorUndangan || finalNomorUndangan.includes('/Note/')) {
          finalNomorUndangan = committed.nomorFormatted;
        }
      }

      const rowCount = Math.max(1, Math.min(200, Number(formDossier.jumlah_baris_hadir) || 15));
      const cleanSusunan = formDossier.susunan_acara_items.map((s) => s.trim()).filter(Boolean);
      const cleanPembahasan = formDossier.uraian_pembahasan_items
        .map((p) => ({ butirAcara: p.butirAcara.trim(), uraian: p.uraian.trim() }))
        .filter((p) => p.butirAcara || p.uraian);
      const cleanKeputusan = formDossier.keputusan_items
        .map((k) => ({
          keputusan: k.keputusan.trim(),
          penanggungJawab: (k.penanggungJawab || '').trim(),
          batasWaktu: (k.batasWaktu || '').trim(),
        }))
        .filter((k) => k.keputusan);
      const cleanFotos = formDossier.fotos.map((f, idx) => ({
        slot: idx + 1,
        url: f.url.trim(),
        fileId: f.fileId || '',
        fileName: f.fileName || '',
        caption: f.caption.trim(),
      }));

      const waktuText = formatRentangWaktuSpj(
        formDossier.waktu_mulai,
        formDossier.waktu_selesai
      );

      const row: Notulen = {
        id: formDossier.id,
        nomor: finalNomorUndangan, // rujuk nomor undangan, dilarang /Note/
        nomor_undangan: finalNomorUndangan,
        nomor_urut_surat_keluar: finalUrut,
        jenis_kegiatan: formDossier.jenis_kegiatan,
        kegiatan: formDossier.kegiatan.trim(),
        acara: formDossier.kegiatan.trim(),
        perihal_undangan: `Undangan ${formDossier.jenis_kegiatan} ${formDossier.kegiatan.trim()}`,
        tgl_undangan: formDossier.tgl_undangan,
        tgl_kegiatan: formDossier.tgl_kegiatan,
        waktu: waktuText,
        waktu_mulai: formDossier.waktu_mulai,
        waktu_selesai: formDossier.waktu_selesai,
        tempat: formDossier.tempat.trim() || presetBalai,
        tujuan_undangan: formDossier.penerima_undangan.join('\n'),
        penerima_undangan: JSON.stringify(formDossier.penerima_undangan) as any,
        pimpinan_id: formDossier.pimpinan_id,
        pimpinan: formDossier.pimpinan_nama,
        pimpinan_jabatan: formDossier.pimpinan_jabatan,
        notulis_id: formDossier.notulis_id,
        notulis: formDossier.notulis_nama,
        notulis_jabatan: formDossier.notulis_jabatan,
        jumlah_peserta: formDossier.jumlah_hadir ? Number(formDossier.jumlah_hadir) : rowCount,
        jumlah_hadir: formDossier.jumlah_hadir ? Number(formDossier.jumlah_hadir) : undefined,
        jumlah_baris_hadir: rowCount,
        tampilkan_lp: formDossier.tampilkan_lp,
        susunan_acara: cleanSusunan.join('\n'),
        susunan_acara_items: JSON.stringify(cleanSusunan) as any,
        pembahasan: cleanPembahasan.map((p) => `${p.butirAcara}: ${p.uraian}`).join('\n'),
        catatan: cleanPembahasan.map((p) => `${p.butirAcara}: ${p.uraian}`).join('\n'),
        uraian_pembahasan_items: JSON.stringify(cleanPembahasan) as any,
        keputusan_items: JSON.stringify(cleanKeputusan) as any,
        ringkasan_1: cleanKeputusan[0]?.keputusan || '',
        ringkasan_2: cleanKeputusan[1]?.keputusan || '',
        ringkasan_3: cleanKeputusan[2]?.keputusan || '',
        foto_jumlah_slot: cleanFotos.length,
        fotos: JSON.stringify(cleanFotos) as any,
        foto_1_url: cleanFotos[0]?.url?.startsWith('data:') ? 'EMBEDDED' : (cleanFotos[0]?.url || ''),
        foto_1_caption: cleanFotos[0]?.caption || '',
        foto_2_url: cleanFotos[1]?.url?.startsWith('data:') ? 'EMBEDDED' : (cleanFotos[1]?.url || ''),
        foto_2_caption: cleanFotos[1]?.caption || '',
        foto_3_url: cleanFotos[2]?.url?.startsWith('data:') ? 'EMBEDDED' : (cleanFotos[2]?.url || ''),
        foto_3_caption: cleanFotos[2]?.caption || '',
        alasan_override_tanggal: konfirmasiTanggalTerbalik
          ? formDossier.alasan_override_tanggal.trim()
          : '',
      };

      if (isEditing) {
        await spreadsheetService.update('NOTULEN', row);
        toastSuccess('Berkas dokumen SPJ kegiatan berhasil diperbarui.');
      } else {
        await spreadsheetService.append('NOTULEN', row);
        toastSuccess('Berkas dokumen SPJ kegiatan berhasil disimpan.');
      }

      setIsModalOpen(false);
      await loadData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyimpan berkas kegiatan.');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteNotulen = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await spreadsheetService.delete('NOTULEN', deleteTarget.id);
      toastSuccess(`Berkas "${deleteTarget.label}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghapus berkas kegiatan.', confirmDeleteNotulen);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenPrint = (n: Notulen, docType: DokumenNotulenType = 'SEMUA') => {
    setSelectedNotulenForPrint(n);
    setInitialPrintDoc(docType);
    setIsPrintModalOpen(true);
  };

  const previewRowCount = Math.max(1, Math.min(200, Number(formDossier.jumlah_baris_hadir) || 15));

  const customCheckedOnly = formDossier.penerima_undangan.filter(
    (p) => !MASTER_PENERIMA_UNDANGAN.includes(p)
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="pdw-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
              Dokumen SPJ Kegiatan Desa (Notulensi &amp; Hadir)
            </h2>
            <StatusBadge tone="info" label="4 Dokumen Terpadu" size="sm" />
          </div>
          <p className="text-sm text-[#475569] max-w-3xl">
            Berlaku untuk seluruh kegiatan Desa (Pemerintahan, Pembangunan, Pembinaan, Pemberdayaan, Musdes, maupun PBJ):{' '}
            <strong className="text-[#0F172A]">1. Undangan Rapat</strong>,{' '}
            <strong className="text-[#0F172A]">2. Daftar Hadir</strong>,{' '}
            <strong className="text-[#0F172A]">3. Notulensi</strong>, dan{' '}
            <strong className="text-[#0F172A]">4. Dokumentasi Foto Asli</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenAdd}
            className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Buat Berkas Kegiatan (4-in-1)</span>
          </button>
        </div>
      </div>

      {/* Main Berkas Card */}
      <div className="pdw-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#1B4D3E] shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Daftar Berkas Pertanggungjawaban Kegiatan Desa{' '}
              <span className="num-tabular text-[#475569] font-semibold">({filteredRows.length})</span>
            </h3>
          </div>

          <div className="relative w-full sm:w-80">
            <label htmlFor="notulen-search" className="sr-only">
              Cari nomor undangan, nama kegiatan, atau lokasi
            </label>
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="notulen-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor undangan, kegiatan, lokasi..."
              className="w-full pl-9 pr-9 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A] placeholder:text-[#64748B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus kata pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {isInitialLoading ? (
          <div className="p-4">
            <TableSkeleton rows={5} cols={5} />
          </div>
        ) : loadError && notulenList.length === 0 ? (
          <div className="p-6">
            <ErrorState
              title="Gagal Memuat Berkas Kegiatan"
              message={loadError}
              onRetry={loadData}
            />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<FileCheck2 className="w-6 h-6" aria-hidden="true" />}
              title={searchQuery ? 'Berkas tidak ditemukan' : 'Belum ada berkas kegiatan tercatat'}
              description={
                searchQuery
                  ? `Tidak ada berkas yang cocok dengan kata kunci "${searchQuery}".`
                  : 'Klik tombol "Buat Berkas Kegiatan (4-in-1)" untuk menyusun paket Undangan, Daftar Hadir, Notulensi, dan Dokumentasi Foto.'
              }
              action={
                searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="btn-secondary px-4 py-2 min-h-[44px] text-sm"
                  >
                    Tampilkan Semua Berkas
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenAdd}
                    className="btn-primary inline-flex items-center gap-2 px-4 py-2 min-h-[44px] text-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Buat Berkas Kegiatan (4-in-1)</span>
                  </button>
                )
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop Sticky Table (6 compact columns — no horizontal scroll on laptops) */}
            <div className="hidden md:block max-h-[68vh] overflow-y-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-[#F8FAFC] text-[#334155] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wide sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 w-[18%]">Nomor &amp; Tgl Surat</th>
                    <th className="px-4 py-3 w-[28%]">Kegiatan &amp; Pelaksana</th>
                    <th className="px-4 py-3 w-[19%]">Jadwal &amp; Lokasi</th>
                    <th className="px-4 py-3 w-[15%]">Kelengkapan</th>
                    <th className="px-4 py-3 text-center w-[13%]">Cetak A4</th>
                    <th className="px-4 py-3 text-center w-[7%]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {paginatedRows.map(({ raw: n, norm, uploadedCount, finalValidation }) => {
                    const itemLabel = `${norm.nomor_undangan || 'Tanpa Nomor'} — ${norm.kegiatan}`;
                    return (
                      <tr key={n.id} className="hover:bg-[#F8FAFC] transition-colors align-top">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#0F172A] num-tabular break-words">
                            {norm.nomor_undangan || '-'}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5 num-tabular">
                            Undangan: {norm.tgl_undangan ? tgl(norm.tgl_undangan) : '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-start gap-1.5 flex-wrap">
                            <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155] border border-[#E2E8F0] shrink-0">
                              {norm.jenis_kegiatan}
                            </span>
                            <span className="font-semibold text-[#0F172A] leading-snug">
                              {norm.kegiatan}
                            </span>
                          </div>
                          <div className="text-xs text-[#475569] mt-1">
                            Pimpinan: {norm.pimpinan_nama || '-'} · Notulis: {norm.notulis_nama || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[#334155]">
                          <div className="font-semibold text-[#0F172A] num-tabular">
                            {namaHari(norm.tgl_kegiatan)}, {tgl(norm.tgl_kegiatan)}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            {norm.tempat} ({formatRentangWaktuSpj(norm.waktu_mulai, norm.waktu_selesai)})
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-start gap-1.5">
                            {finalValidation.valid ? (
                              <StatusBadge tone="success" label="Siap Cetak Final" size="sm" />
                            ) : (
                              <span title={finalValidation.hardBlocks.join(' ')}>
                                <StatusBadge tone="warning" label="Draf Belum Lengkap" size="sm" />
                              </span>
                            )}
                            <div className="text-xs text-[#475569] num-tabular">
                              Foto: <strong className={uploadedCount > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}>{uploadedCount}/{norm.foto_jumlah_slot}</strong> · Hadir: <strong>{norm.jumlah_baris_hadir}</strong> baris
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenPrint(n, 'SEMUA')}
                              className="btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold w-full"
                              title="Pratinjau & Cetak 4 Dokumen Sekaligus"
                            >
                              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Cetak 4-in-1</span>
                            </button>
                            <div className="flex items-center gap-1 w-full">
                              <button
                                type="button"
                                onClick={() => handleOpenPrint(n, 'DAFTAR_HADIR')}
                                className="btn-secondary flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-xs"
                                title="Cetak Daftar Hadir Saja"
                                aria-label={`Cetak Daftar Hadir untuk ${norm.kegiatan}`}
                              >
                                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Hadir</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenPrint(n, 'DOKUMENTASI')}
                                className="btn-secondary flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-xs"
                                title="Cetak Dokumentasi Foto Saja"
                                aria-label={`Cetak Dokumentasi Foto untuk ${norm.kegiatan}`}
                              >
                                <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Foto</span>
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(n)}
                              className="btn-secondary inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs w-full"
                              title="Sunting Berkas"
                              aria-label={`Sunting berkas ${norm.kegiatan}`}
                            >
                              <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Sunting</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ id: n.id, label: itemLabel })}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors w-full cursor-pointer"
                              title="Hapus Berkas"
                              aria-label={`Hapus berkas ${norm.kegiatan}`}
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {paginatedRows.map(({ raw: n, norm, uploadedCount, finalValidation }) => {
                const itemLabel = `${norm.nomor_undangan || 'Tanpa Nomor'} — ${norm.kegiatan}`;
                return (
                  <div key={n.id} className="p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#475569] num-tabular">
                          {norm.nomor_undangan || '-'} · {norm.jenis_kegiatan}
                        </div>
                        <h4 className="text-sm font-bold text-[#0F172A] mt-0.5 leading-snug">
                          {norm.kegiatan}
                        </h4>
                      </div>
                      {finalValidation.valid ? (
                        <StatusBadge tone="success" label="Siap Cetak" size="sm" />
                      ) : (
                        <StatusBadge tone="warning" label="Draf" size="sm" />
                      )}
                    </div>

                    <div className="text-sm text-[#334155] space-y-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
                      <div className="num-tabular">
                        <span className="text-[#475569]">Pelaksanaan:</span>{' '}
                        <strong>
                          {namaHari(norm.tgl_kegiatan)}, {tgl(norm.tgl_kegiatan)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#475569]">Lokasi &amp; Waktu:</span>{' '}
                        {norm.tempat} ({formatRentangWaktuSpj(norm.waktu_mulai, norm.waktu_selesai)})
                      </div>
                      <div>
                        <span className="text-[#475569]">Pimpinan / Notulis:</span>{' '}
                        {norm.pimpinan_nama || '-'} / {norm.notulis_nama || '-'}
                      </div>
                      <div className="num-tabular">
                        <span className="text-[#475569]">Kelengkapan:</span>{' '}
                        <strong className={uploadedCount > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                          {uploadedCount}/{norm.foto_jumlah_slot} Foto
                        </strong>{' '}
                        · {norm.jumlah_baris_hadir} Baris Hadir
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenPrint(n, 'SEMUA')}
                        className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full"
                      >
                        <Printer className="w-4 h-4" aria-hidden="true" />
                        <span>Pratinjau &amp; Cetak 4 Dokumen</span>
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenPrint(n, 'DAFTAR_HADIR')}
                          className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-sm"
                        >
                          <Users className="w-4 h-4" aria-hidden="true" />
                          <span>Daftar Hadir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPrint(n, 'DOKUMENTASI')}
                          className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-sm"
                        >
                          <Camera className="w-4 h-4" aria-hidden="true" />
                          <span>Foto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(n)}
                          className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-sm"
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                          <span>Sunting</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: n.id, label: itemLabel })}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-sm font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={safePage}
              totalItems={filteredRows.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
              itemLabel="berkas"
            />
          </>
        )}
      </div>

      {/* ================================================================ */}
      {/* MODAL WIZARD: FORMULIR 4 DOKUMEN PERTANGGUNGJAWABAN KEGIATAN     */}
      {/* ================================================================ */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notulen-modal-title"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] max-w-4xl w-full my-4 p-4 sm:p-6 text-sm flex flex-col max-h-[92vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] shrink-0">
              <div>
                <h3 id="notulen-modal-title" className="text-base font-bold text-[#0F172A]">
                  {isEditing ? 'Sunting Berkas SPJ Kegiatan Desa' : 'Buat Berkas SPJ Kegiatan Desa (4-in-1)'}
                </h3>
                <p className="text-sm text-[#475569] mt-0.5">
                  Isi data kegiatan secara nyata. Pembahasan, keputusan, waktu selesai, dan foto wajib diisi langsung oleh operator.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup formulir berkas kegiatan"
                className="p-2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Wizard Tabs */}
            <div
              className="flex items-center gap-1.5 py-2.5 border-b border-[#E2E8F0] overflow-x-auto shrink-0 bg-[#F8FAFC] px-2 rounded-lg mt-3"
              role="tablist"
              aria-label="Tahapan formulir berkas kegiatan"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeFormStep === 1}
                onClick={() => setActiveFormStep(1)}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg font-semibold text-xs sm:text-sm transition cursor-pointer shrink-0 ${
                  activeFormStep === 1
                    ? 'bg-[#1B4D3E] text-white shadow-2xs'
                    : 'text-[#334155] hover:bg-[#E2E8F0]/70'
                }`}
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>1. Undangan</span>
              </button>
              <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />

              <button
                type="button"
                role="tab"
                aria-selected={activeFormStep === 2}
                onClick={() => setActiveFormStep(2)}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg font-semibold text-xs sm:text-sm transition cursor-pointer shrink-0 num-tabular ${
                  activeFormStep === 2
                    ? 'bg-[#1B4D3E] text-white shadow-2xs'
                    : 'text-[#334155] hover:bg-[#E2E8F0]/70'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>2. Daftar Hadir ({previewRowCount})</span>
              </button>
              <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />

              <button
                type="button"
                role="tab"
                aria-selected={activeFormStep === 3}
                onClick={() => setActiveFormStep(3)}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg font-semibold text-xs sm:text-sm transition cursor-pointer shrink-0 ${
                  activeFormStep === 3
                    ? 'bg-[#1B4D3E] text-white shadow-2xs'
                    : 'text-[#334155] hover:bg-[#E2E8F0]/70'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>3. Notulensi</span>
              </button>
              <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />

              <button
                type="button"
                role="tab"
                aria-selected={activeFormStep === 4}
                onClick={() => setActiveFormStep(4)}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg font-semibold text-xs sm:text-sm transition cursor-pointer shrink-0 num-tabular ${
                  activeFormStep === 4
                    ? 'bg-[#1B4D3E] text-white shadow-2xs'
                    : 'text-[#334155] hover:bg-[#E2E8F0]/70'
                }`}
              >
                <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  4. Foto ({formDossier.fotos.filter((f) => f.url).length}/{formDossier.fotos.length})
                </span>
              </button>
            </div>

            {/* Form Body Scrollable */}
            <form onSubmit={handleSaveDossier} className="flex-1 overflow-y-auto py-4 space-y-4">
              {/* STEP 1: UNDANGAN RAPAT */}
              {activeFormStep === 1 && (
                <div className="space-y-4">
                  <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-4">
                    {kegiatanList.length > 0 && (
                      <div>
                        <label
                          htmlFor="notulen-kegiatan-apbdes"
                          className="block text-sm font-medium text-[#334155] mb-1.5"
                        >
                          Ambil Cepat dari Daftar Kegiatan APBDes (Opsional)
                        </label>
                        <select
                          id="notulen-kegiatan-apbdes"
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              setFormDossier({
                                ...formDossier,
                                kegiatan: e.target.value,
                                acara: e.target.value,
                              });
                            }
                          }}
                          className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                        >
                          <option value="">
                            -- Pilih kegiatan APBDes atau ketik nama kegiatan di bawah --
                          </option>
                          {kegiatanList.map((k) => (
                            <option key={k.id} value={k.nama_kegiatan}>
                              {k.nama_kegiatan}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                          Jenis Kegiatan <span className="text-[#B91C1C]">*</span>
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {(['Rapat', 'Musyawarah'] as const).map((jk) => (
                            <button
                              key={jk}
                              type="button"
                              onClick={() => setFormDossier({ ...formDossier, jenis_kegiatan: jk })}
                              className={`py-2.5 px-3 min-h-[44px] rounded-lg border text-sm font-semibold cursor-pointer transition ${
                                formDossier.jenis_kegiatan === jk
                                  ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                                  : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                              }`}
                            >
                              {jk}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="notulen-nomor-undangan"
                          className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                        >
                          Nomor Undangan (Penghitung Surat Keluar)
                        </label>
                        <input
                          id="notulen-nomor-undangan"
                          type="text"
                          required
                          value={formDossier.nomor_undangan}
                          onChange={(e) =>
                            setFormDossier({ ...formDossier, nomor_undangan: e.target.value })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-semibold num-tabular bg-white text-[#0F172A]"
                        />
                        <span className="text-xs text-[#475569] mt-1 block">
                          Perihal otomatis: Undangan {formDossier.jenis_kegiatan}{' '}
                          {formDossier.kegiatan || '...'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="notulen-nama-kegiatan"
                        className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                      >
                        Nama Kegiatan / Acara {formDossier.jenis_kegiatan}{' '}
                        <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="notulen-nama-kegiatan"
                        type="text"
                        required
                        value={formDossier.kegiatan}
                        onChange={(e) =>
                          setFormDossier({
                            ...formDossier,
                            kegiatan: e.target.value,
                            acara: e.target.value,
                          })
                        }
                        placeholder="Contoh: Penyusunan RKPDes Tahun 2027 / Pra Perubahan APB Desa 2026"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                      />
                    </div>
                  </div>

                  {/* Tanggal Undangan & Tanggal Rapat + Validasi */}
                  <div className="p-4 border border-[#E2E8F0] rounded-xl bg-white space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                        <CalendarClock className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                        Jadwal Undangan &amp; Pelaksanaan
                      </span>
                      <button
                        type="button"
                        onClick={handleUseSuggestedHMinus3}
                        className="btn-secondary px-3 py-2 min-h-[40px] text-xs font-semibold"
                      >
                        Gunakan Saran Tanggal Undangan (H-3 Kerja)
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label
                          htmlFor="notulen-tgl-undangan"
                          className="block text-sm font-medium text-[#334155] mb-1.5"
                        >
                          Tanggal Undangan
                        </label>
                        <input
                          id="notulen-tgl-undangan"
                          type="date"
                          required
                          value={formDossier.tgl_undangan}
                          onChange={(e) =>
                            setFormDossier({ ...formDossier, tgl_undangan: e.target.value })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="notulen-tgl-kegiatan"
                          className="block text-sm font-medium text-[#334155] mb-1.5"
                        >
                          Tanggal Rapat
                        </label>
                        <input
                          id="notulen-tgl-kegiatan"
                          type="date"
                          required
                          value={formDossier.tgl_kegiatan}
                          onChange={(e) => handleTanggalRapatChange(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="notulen-waktu-mulai"
                          className="block text-sm font-medium text-[#334155] mb-1.5"
                        >
                          Waktu Mulai (WIB)
                        </label>
                        <input
                          id="notulen-waktu-mulai"
                          type="time"
                          required
                          value={formDossier.waktu_mulai}
                          onChange={(e) =>
                            setFormDossier({ ...formDossier, waktu_mulai: e.target.value })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="notulen-waktu-selesai"
                          className="block text-sm font-medium text-[#334155] mb-1.5"
                        >
                          Waktu Selesai (WIB)
                        </label>
                        <input
                          id="notulen-waktu-selesai"
                          type="time"
                          value={formDossier.waktu_selesai}
                          onChange={(e) =>
                            setFormDossier({ ...formDossier, waktu_selesai: e.target.value })
                          }
                          className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white"
                        />
                        <span className="text-xs text-[#475569] mt-1 block">
                          Wajib diisi sebelum cetak final Notulensi.
                        </span>
                      </div>
                    </div>

                    {dateValidation.errors.length > 0 && (
                      <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[#991B1B] space-y-2.5">
                        <div className="flex items-start gap-2 font-semibold text-sm">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            {dateValidation.errors.map((err, idx) => (
                              <p key={idx}>{err}</p>
                            ))}
                          </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={konfirmasiTanggalTerbalik}
                            onChange={(e) => setKonfirmasiTanggalTerbalik(e.target.checked)}
                            className="w-4 h-4"
                          />
                          <span>Saya mengonfirmasi ingin tetap menggunakan tanggal ini</span>
                        </label>
                        {konfirmasiTanggalTerbalik && (
                          <div>
                            <label htmlFor="notulen-alasan-override" className="sr-only">
                              Alasan pengecualian tanggal
                            </label>
                            <input
                              id="notulen-alasan-override"
                              type="text"
                              value={formDossier.alasan_override_tanggal}
                              onChange={(e) =>
                                setFormDossier({
                                  ...formDossier,
                                  alasan_override_tanggal: e.target.value,
                                })
                              }
                              placeholder="Tuliskan alasan pengecualian tanggal (wajib diisi)..."
                              className="w-full px-3 py-2 min-h-[44px] bg-white border border-[#FCA5A5] rounded-lg text-sm text-[#0F172A]"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {dateValidation.warnings.length > 0 && (
                      <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[#92400E] flex items-start gap-2">
                        <AlertTriangle
                          className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="space-y-1 text-sm">
                          {dateValidation.warnings.map((w, idx) => (
                            <p key={idx}>{w}</p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Tempat Acara */}
                  <div className="p-4 border border-[#E2E8F0] rounded-xl bg-white space-y-2.5">
                    <label
                      htmlFor="notulen-tempat"
                      className="block text-sm font-semibold text-[#0F172A]"
                    >
                      Tempat Pelaksanaan
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTempatMode('balai');
                          setFormDossier({ ...formDossier, tempat: presetBalai });
                        }}
                        className={`px-3 py-2 min-h-[40px] rounded-lg border text-sm font-medium cursor-pointer ${
                          tempatMode === 'balai'
                            ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {presetBalai}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTempatMode('aula');
                          setFormDossier({ ...formDossier, tempat: presetAula });
                        }}
                        className={`px-3 py-2 min-h-[40px] rounded-lg border text-sm font-medium cursor-pointer ${
                          tempatMode === 'aula'
                            ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {presetAula}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTempatMode('lainnya');
                          setFormDossier({ ...formDossier, tempat: '' });
                        }}
                        className={`px-3 py-2 min-h-[40px] rounded-lg border text-sm font-medium cursor-pointer ${
                          tempatMode === 'lainnya'
                            ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                            : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        Tulis Lokasi Lainnya
                      </button>
                    </div>
                    <input
                      id="notulen-tempat"
                      type="text"
                      required
                      value={formDossier.tempat}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === presetBalai) setTempatMode('balai');
                        else if (val === presetAula) setTempatMode('aula');
                        else setTempatMode('lainnya');
                        setFormDossier({ ...formDossier, tempat: val });
                      }}
                      placeholder={`Contoh: Balai Desa ${namaDesa}`}
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                    />
                  </div>

                  {/* Penerima Undangan Checklist */}
                  <div className="p-4 border border-[#E2E8F0] rounded-xl bg-white space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        Penerima Undangan (Hanya yang dicentang akan dicetak)
                      </span>
                      <span className="text-xs font-semibold text-[#15803D] num-tabular">
                        {formDossier.penerima_undangan.length} dipilih
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {MASTER_PENERIMA_UNDANGAN.map((item) => {
                        const checked = formDossier.penerima_undangan.includes(item);
                        return (
                          <label
                            key={item}
                            className={`flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded-lg border cursor-pointer text-sm ${
                              checked
                                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] font-medium'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePenerima(item)}
                              className="w-4 h-4 shrink-0"
                            />
                            <span>{item}</span>
                          </label>
                        );
                      })}
                      {customCheckedOnly.map((item) => (
                        <label
                          key={item}
                          className="flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded-lg border bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] text-sm font-medium cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={true}
                            onChange={() => togglePenerima(item)}
                            className="w-4 h-4 shrink-0"
                          />
                          <span>{item}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <label htmlFor="notulen-custom-penerima" className="sr-only">
                        Tambah unsur atau penerima undangan lain
                      </label>
                      <input
                        id="notulen-custom-penerima"
                        type="text"
                        value={customPenerimaInput}
                        onChange={(e) => setCustomPenerimaInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomPenerima();
                          }
                        }}
                        placeholder="Tambah unsur/penerima undangan lain..."
                        className="flex-1 px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                      />
                      <button
                        type="button"
                        onClick={addCustomPenerima}
                        className="btn-secondary px-4 py-2 min-h-[44px] text-sm font-semibold"
                      >
                        + Tambah
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: DAFTAR HADIR */}
              {activeFormStep === 2 && (
                <div className="space-y-4">
                  <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <label
                          htmlFor="notulen-jumlah-baris"
                          className="block font-bold text-[#0F172A] text-sm"
                        >
                          Jumlah Baris Tabel Daftar Hadir
                        </label>
                        <p className="text-sm text-[#475569] mt-0.5">
                          Isi kolom peserta dicetak kosong (hanya kolom Nomor &amp; Tanda Tangan yang terisi), ditandatangani Mengetahui Kepala Desa.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          id="notulen-jumlah-baris"
                          type="number"
                          min={1}
                          max={200}
                          required
                          value={formDossier.jumlah_baris_hadir}
                          onChange={(e) =>
                            setFormDossier({
                              ...formDossier,
                              jumlah_baris_hadir: Math.max(
                                1,
                                Math.min(200, Number(e.target.value) || 1)
                              ),
                            })
                          }
                          className="w-24 px-3 py-2 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-bold text-center num-tabular bg-white"
                        />
                        <span className="text-sm font-semibold text-[#334155]">Baris</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-medium text-[#475569] mr-1">Pilihan Cepat:</span>
                        {[10, 15, 20, 25, 30, 40, 50].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() =>
                              setFormDossier({ ...formDossier, jumlah_baris_hadir: num })
                            }
                            className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold num-tabular border transition cursor-pointer ${
                              formDossier.jumlah_baris_hadir === num
                                ? 'bg-[#1B4D3E] text-white border-[#1B4D3E]'
                                : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            {num} Baris
                          </button>
                        ))}
                      </div>

                      <label className="flex items-center gap-2 text-sm font-medium text-[#334155] cursor-pointer bg-white px-3 py-2 min-h-[44px] rounded-lg border border-[#CBD5E1]">
                        <input
                          type="checkbox"
                          checked={formDossier.tampilkan_lp}
                          onChange={(e) =>
                            setFormDossier({ ...formDossier, tampilkan_lp: e.target.checked })
                          }
                          className="w-4 h-4"
                        />
                        <span>Sertakan Kolom L/P (Opsional)</span>
                      </label>
                    </div>
                  </div>

                  {/* Preview Tabel */}
                  <div className="border border-[#CBD5E1] rounded-xl overflow-hidden bg-white">
                    <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between flex-wrap gap-2 text-xs">
                      <span className="font-bold text-[#0F172A] num-tabular">
                        Pratinjau Kolom Tabel Daftar Hadir ({previewRowCount} Baris Kosong)
                      </span>
                      <span className="text-[#475569]">Hanya kolom No &amp; Tanda Tangan terisi</span>
                    </div>

                    <div className="max-h-64 overflow-auto p-3">
                      <table className="w-full border-collapse border border-[#334155] text-xs">
                        <thead className="bg-[#F1F5F9] font-bold text-center text-[#0F172A]">
                          <tr>
                            <th className="border border-[#334155] p-1.5 w-10">No</th>
                            <th className="border border-[#334155] p-1.5 text-left">Nama Lengkap</th>
                            {formDossier.tampilkan_lp && (
                              <th className="border border-[#334155] p-1.5 w-12 text-center">L/P</th>
                            )}
                            <th className="border border-[#334155] p-1.5 text-left w-32">
                              Jabatan / Unsur
                            </th>
                            <th className="border border-[#334155] p-1.5 text-left w-32">
                              Alamat / Instansi
                            </th>
                            <th className="border border-[#334155] p-1.5 w-52" colSpan={2}>
                              Tanda Tangan
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: Math.min(previewRowCount, 10) }).map((_, idx) => {
                            const isOdd = idx % 2 === 0;
                            return (
                              <tr key={idx} className="h-8">
                                <td className="border border-[#334155] p-1 text-center num-tabular text-[#334155]">
                                  {idx + 1}
                                </td>
                                <td className="border border-[#334155] p-1"></td>
                                {formDossier.tampilkan_lp && (
                                  <td className="border border-[#334155] p-1"></td>
                                )}
                                <td className="border border-[#334155] p-1"></td>
                                <td className="border border-[#334155] p-1"></td>
                                <td className="border border-[#334155] p-1 w-26 align-bottom num-tabular text-[11px] text-[#475569]">
                                  {isOdd ? `${idx + 1}. ............` : ''}
                                </td>
                                <td className="border border-[#334155] p-1 w-26 align-bottom num-tabular text-[11px] text-[#475569]">
                                  {!isOdd ? `${idx + 1}. ............` : ''}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: NOTULENSI (INPUT NYATA OPERATOR) */}
              {activeFormStep === 3 && (
                <div className="space-y-4">
                  <div className="bg-[#FFFBEB] border border-[#FDE68A] p-3.5 rounded-xl text-[#92400E] text-sm flex items-center justify-between gap-3 flex-wrap">
                    <span>
                      Notulensi ditandatangani oleh <strong>Pimpinan Rapat (kiri)</strong> dan{' '}
                      <strong>Notulis (kanan)</strong> dari master Pejabat. Pembahasan, keputusan, dan waktu selesai wajib diisi nyata sebelum cetak final.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFormDossier((prev) => ({
                          ...prev,
                          susunan_acara_items: CONTOH_SARAN_NOTULENSI.susunanAcara,
                          uraian_pembahasan_items:
                            prev.uraian_pembahasan_items.every((p) => !p.butirAcara && !p.uraian)
                              ? CONTOH_SARAN_NOTULENSI.uraianPembahasan
                              : prev.uraian_pembahasan_items,
                          keputusan_items:
                            prev.keputusan_items.every((k) => !k.keputusan)
                              ? CONTOH_SARAN_NOTULENSI.keputusan
                              : prev.keputusan_items,
                        }));
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] bg-white hover:bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] rounded-lg font-semibold text-xs cursor-pointer shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Muat Saran Struktur (Harap Sesuaikan)</span>
                    </button>
                  </div>

                  {/* Pimpinan Rapat, Notulis (Master PEJABAT), Jumlah Hadir */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="notulen-pimpinan"
                        className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                      >
                        Pimpinan Rapat <span className="text-[#B91C1C]">*</span>
                      </label>
                      <select
                        id="notulen-pimpinan"
                        value={formDossier.pimpinan_id}
                        onChange={(e) => {
                          const p = activePejabatList.find((x) => x.id === e.target.value);
                          setFormDossier({
                            ...formDossier,
                            pimpinan_id: e.target.value,
                            pimpinan_nama: p?.nama || '',
                            pimpinan_jabatan: p?.jabatan || '',
                          });
                        }}
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                      >
                        <option value="">-- Pilih Pimpinan Rapat --</option>
                        {activePejabatList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} ({p.jabatan})
                          </option>
                        ))}
                      </select>
                      {formDossier.pimpinan_nama && (
                        <span className="text-xs text-[#475569] mt-1 block">
                          Tercetak: {formDossier.pimpinan_nama}
                          {formDossier.pimpinan_jabatan ? `, ${formDossier.pimpinan_jabatan}` : ''}
                        </span>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="notulen-notulis"
                        className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                      >
                        Notulis <span className="text-[#B91C1C]">*</span>
                      </label>
                      <select
                        id="notulen-notulis"
                        value={formDossier.notulis_id}
                        onChange={(e) => {
                          const p = activePejabatList.find((x) => x.id === e.target.value);
                          setFormDossier({
                            ...formDossier,
                            notulis_id: e.target.value,
                            notulis_nama: p?.nama || '',
                            notulis_jabatan: p?.jabatan || '',
                          });
                        }}
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white text-[#0F172A]"
                      >
                        <option value="">-- Pilih Notulis --</option>
                        {activePejabatList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} ({p.jabatan})
                          </option>
                        ))}
                      </select>
                      {formDossier.notulis_nama && (
                        <span className="text-xs text-[#475569] mt-1 block">
                          Tercetak: {formDossier.notulis_nama}
                          {formDossier.notulis_jabatan ? `, ${formDossier.notulis_jabatan}` : ''}
                        </span>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="notulen-jumlah-hadir"
                        className="block text-sm font-semibold text-[#0F172A] mb-1.5"
                      >
                        Jumlah Peserta Hadir Sebenarnya
                      </label>
                      <input
                        id="notulen-jumlah-hadir"
                        type="number"
                        min={0}
                        max={500}
                        value={formDossier.jumlah_hadir}
                        onChange={(e) =>
                          setFormDossier({ ...formDossier, jumlah_hadir: e.target.value })
                        }
                        placeholder="Kosongkan jika belum dihitung"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white text-[#0F172A]"
                      />
                    </div>
                  </div>

                  {/* I. Susunan Acara */}
                  <div className="p-4 border border-[#E2E8F0] rounded-xl bg-white space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[#0F172A]">I. SUSUNAN ACARA</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormDossier((prev) => ({
                            ...prev,
                            susunan_acara_items: [...prev.susunan_acara_items, ''],
                          }))
                        }
                        className="btn-secondary px-3 py-1.5 min-h-[38px] text-xs font-semibold"
                      >
                        + Tambah Acara
                      </button>
                    </div>
                    <div className="space-y-2">
                      {formDossier.susunan_acara_items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="w-6 text-right num-tabular text-sm text-[#475569] shrink-0">
                            {idx + 1}.
                          </span>
                          <label htmlFor={`susunan-${idx}`} className="sr-only">
                            Susunan acara ke-{idx + 1}
                          </label>
                          <input
                            id={`susunan-${idx}`}
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const next = [...formDossier.susunan_acara_items];
                              next[idx] = e.target.value;
                              setFormDossier({ ...formDossier, susunan_acara_items: next });
                            }}
                            placeholder="Contoh: Pembukaan / Pemaparan Rencana Kegiatan"
                            className="flex-1 px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                          />
                          {formDossier.susunan_acara_items.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormDossier((prev) => ({
                                  ...prev,
                                  susunan_acara_items: prev.susunan_acara_items.filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              aria-label={`Hapus susunan acara ke-${idx + 1}`}
                              className="p-2 min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* II. Uraian Pembahasan */}
                  <div className="p-4 border border-[#E2E8F0] rounded-xl bg-white space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-bold text-sm text-[#0F172A]">
                          II. URAIAN PEMBAHASAN <span className="text-[#B91C1C]">*</span>
                        </span>
                        <span className="block text-xs text-[#475569] mt-0.5">
                          Wajib diisi minimal 1 butir pembahasan nyata agar Notulensi dapat dicetak final.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormDossier((prev) => ({
                            ...prev,
                            uraian_pembahasan_items: [
                              ...prev.uraian_pembahasan_items,
                              { butirAcara: '', uraian: '' },
                            ],
                          }))
                        }
                        className="btn-secondary px-3 py-1.5 min-h-[38px] text-xs font-semibold"
                      >
                        + Tambah Pembahasan
                      </button>
                    </div>
                    <div className="space-y-3">
                      {formDossier.uraian_pembahasan_items.map((row, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor={`pembahasan-topik-${idx}`} className="sr-only">
                              Topik pembahasan ke-{idx + 1}
                            </label>
                            <input
                              id={`pembahasan-topik-${idx}`}
                              type="text"
                              value={row.butirAcara}
                              onChange={(e) => {
                                const next = [...formDossier.uraian_pembahasan_items];
                                next[idx] = { ...next[idx], butirAcara: e.target.value };
                                setFormDossier({ ...formDossier, uraian_pembahasan_items: next });
                              }}
                              placeholder={`Topik / Butir Acara ${idx + 1} (contoh: Penentuan Jadwal & Volume Pekerjaan)`}
                              className="flex-1 px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white font-semibold"
                            />
                            {formDossier.uraian_pembahasan_items.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormDossier((prev) => ({
                                    ...prev,
                                    uraian_pembahasan_items: prev.uraian_pembahasan_items.filter(
                                      (_, i) => i !== idx
                                    ),
                                  }))
                                }
                                aria-label={`Hapus pembahasan ke-${idx + 1}`}
                                className="p-2 min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          <label htmlFor={`pembahasan-uraian-${idx}`} className="sr-only">
                            Uraian pembahasan ke-{idx + 1}
                          </label>
                          <textarea
                            id={`pembahasan-uraian-${idx}`}
                            rows={2}
                            value={row.uraian}
                            onChange={(e) => {
                              const next = [...formDossier.uraian_pembahasan_items];
                              next[idx] = { ...next[idx], uraian: e.target.value };
                              setFormDossier({ ...formDossier, uraian_pembahasan_items: next });
                            }}
                            placeholder="Catat isi pembahasan, masukan peserta, dan poin klarifikasi yang benar-benar terjadi dalam rapat..."
                            className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* III. Keputusan dan Tindak Lanjut */}
                  <div className="p-4 border border-[#E2E8F0] rounded-xl bg-white space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-bold text-sm text-[#0F172A]">
                          III. KEPUTUSAN DAN TINDAK LANJUT <span className="text-[#B91C1C]">*</span>
                        </span>
                        <span className="block text-xs text-[#475569] mt-0.5">
                          Wajib diisi minimal 1 keputusan sebelum mencetak final Notulensi.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormDossier((prev) => ({
                            ...prev,
                            keputusan_items: [
                              ...prev.keputusan_items,
                              { keputusan: '', penanggungJawab: '', batasWaktu: '' },
                            ],
                          }))
                        }
                        className="btn-secondary px-3 py-1.5 min-h-[38px] text-xs font-semibold"
                      >
                        + Tambah Keputusan
                      </button>
                    </div>
                    <div className="space-y-3">
                      {formDossier.keputusan_items.map((row, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2"
                        >
                          <div className="flex items-start gap-2">
                            <span className="w-6 pt-2 text-right num-tabular text-sm text-[#475569] shrink-0">
                              {idx + 1}.
                            </span>
                            <div className="flex-1 space-y-2">
                              <label htmlFor={`keputusan-isi-${idx}`} className="sr-only">
                                Isi keputusan ke-{idx + 1}
                              </label>
                              <input
                                id={`keputusan-isi-${idx}`}
                                type="text"
                                value={row.keputusan}
                                onChange={(e) => {
                                  const next = [...formDossier.keputusan_items];
                                  next[idx] = { ...next[idx], keputusan: e.target.value };
                                  setFormDossier({ ...formDossier, keputusan_items: next });
                                }}
                                placeholder={`Isi keputusan/kesepakatan ke-${idx + 1} (contoh: Menyetujui usulan perubahan anggaran...)`}
                                className="w-full px-3 py-2 min-h-[42px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                              />
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  aria-label={`Penanggung jawab keputusan ke-${idx + 1}`}
                                  value={row.penanggungJawab || ''}
                                  onChange={(e) => {
                                    const next = [...formDossier.keputusan_items];
                                    next[idx] = { ...next[idx], penanggungJawab: e.target.value };
                                    setFormDossier({ ...formDossier, keputusan_items: next });
                                  }}
                                  placeholder="Penanggung jawab (opsional, mis. PKA / TPK)"
                                  className="px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                                />
                                <input
                                  type="text"
                                  aria-label={`Batas waktu keputusan ke-${idx + 1}`}
                                  value={row.batasWaktu || ''}
                                  onChange={(e) => {
                                    const next = [...formDossier.keputusan_items];
                                    next[idx] = { ...next[idx], batasWaktu: e.target.value };
                                    setFormDossier({ ...formDossier, keputusan_items: next });
                                  }}
                                  placeholder="Batas waktu (opsional, mis. 20 November 2026)"
                                  className="px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                                />
                              </div>
                            </div>
                            {formDossier.keputusan_items.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormDossier((prev) => ({
                                    ...prev,
                                    keputusan_items: prev.keputusan_items.filter((_, i) => i !== idx),
                                  }))
                                }
                                aria-label={`Hapus keputusan ke-${idx + 1}`}
                                className="p-2 min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: DOKUMENTASI FOTO ASLI (1 s.d. 6 SLOT) */}
              {activeFormStep === 4 && (
                <div className="space-y-4">
                  <div className="bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 rounded-xl text-[#1E3A8A] text-sm flex items-center justify-between flex-wrap gap-3">
                    <span className="flex items-start gap-2 max-w-2xl">
                      <Camera className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Unggah <strong>1 sampai 6 foto asli kegiatan</strong> (dikompresi otomatis maks 1280 px JPEG dan disematkan langsung di dokumen). Keterangan foto wajib diisi minimal 10 karakter.
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={formDossier.fotos.length <= 1}
                        onClick={() =>
                          setFormDossier((prev) => ({
                            ...prev,
                            fotos: prev.fotos.slice(0, Math.max(1, prev.fotos.length - 1)),
                          }))
                        }
                        className="btn-secondary px-3 py-2 min-h-[40px] text-xs font-semibold disabled:opacity-40"
                      >
                        - Kurangi Slot
                      </button>
                      <button
                        type="button"
                        disabled={formDossier.fotos.length >= 6}
                        onClick={() =>
                          setFormDossier((prev) => ({
                            ...prev,
                            fotos:
                              prev.fotos.length >= 6
                                ? prev.fotos
                                : [
                                    ...prev.fotos,
                                    {
                                      slot: prev.fotos.length + 1,
                                      url: '',
                                      fileId: '',
                                      fileName: '',
                                      caption: '',
                                    },
                                  ],
                          }))
                        }
                        className="btn-primary px-3 py-2 min-h-[40px] text-xs font-semibold disabled:opacity-40"
                      >
                        + Tambah Slot (Maks 6)
                      </button>
                    </div>
                  </div>

                  {formDossier.fotos.map((foto, idx) => (
                    <div
                      key={idx}
                      className="border border-[#E2E8F0] p-4 rounded-xl bg-white shadow-2xs space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F172A] text-sm flex items-center gap-2">
                          <span className="w-6 h-6 rounded-md bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center text-xs font-bold num-tabular">
                            {idx + 1}
                          </span>
                          Foto {idx + 1}
                        </span>
                        {foto.url && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...formDossier.fotos];
                              next[idx] = { ...next[idx], url: '', fileId: '', fileName: '' };
                              setFormDossier({ ...formDossier, fotos: next });
                            }}
                            className="text-xs font-semibold text-[#B91C1C] hover:underline px-2 py-1 cursor-pointer"
                          >
                            Hapus Foto
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                        <div className="aspect-video bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg overflow-hidden flex items-center justify-center relative">
                          {foto.url ? (
                            <img
                              src={foto.url}
                              alt={`Foto dokumentasi ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-center p-3 text-[#64748B]">
                              <ImageIcon className="w-6 h-6 mx-auto mb-1 text-[#94A3B8]" />
                              <span className="text-xs block">Belum ada foto diunggah</span>
                            </div>
                          )}
                        </div>

                        <div className="md:col-span-2 space-y-3">
                          <div>
                            <label
                              htmlFor={`foto-caption-${idx}`}
                              className="block text-sm font-medium text-[#334155] mb-1"
                            >
                              Keterangan Foto {idx + 1}{' '}
                              {foto.url ? (
                                <span className="text-[#B91C1C]">* (min. 10 karakter)</span>
                              ) : (
                                <span className="text-[#64748B]">(opsional jika belum diunggah)</span>
                              )}
                            </label>
                            <textarea
                              id={`foto-caption-${idx}`}
                              rows={2}
                              value={foto.caption}
                              onChange={(e) => {
                                const next = [...formDossier.fotos];
                                next[idx] = { ...next[idx], caption: e.target.value };
                                setFormDossier({ ...formDossier, fotos: next });
                              }}
                              placeholder={`Tuliskan keterangan foto ke-${idx + 1} sesuai kondisi kegiatan sebenarnya...`}
                              className="w-full px-3 py-2 border border-[#CBD5E1] rounded-lg text-sm bg-white"
                            />
                            {foto.url && foto.caption.trim().length < 10 && (
                              <span className="text-xs text-[#B91C1C] block mt-1 num-tabular">
                                Minimal 10 karakter (saat ini {foto.caption.trim().length} karakter).
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <label className="btn-primary px-3.5 py-2 min-h-[42px] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
                              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>
                                {uploadingSlot === idx
                                  ? 'Mengompres & Menyematkan...'
                                  : 'Pilih & Sematkan Foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                disabled={uploadingSlot !== null}
                                className="hidden"
                                onChange={(e) => handlePhotoUpload(e, idx)}
                              />
                            </label>
                            {foto.fileName && (
                              <span className="text-xs text-[#475569] bg-[#F1F5F9] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] truncate max-w-xs">
                                {foto.fileName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Modal Footer Controls */}
              <div className="pt-4 border-t border-[#E2E8F0] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  {activeFormStep > 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveFormStep((prev) => (prev - 1) as any)}
                      className="btn-secondary px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full sm:w-auto"
                    >
                      Sebelumnya
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {activeFormStep < 4 ? (
                    <button
                      type="button"
                      onClick={() => setActiveFormStep((prev) => (prev + 1) as any)}
                      className="btn-secondary px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                    >
                      Lanjut ke Tahap {activeFormStep + 1}
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={isSaving || uploadingSlot !== null}
                    className="btn-primary px-5 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50"
                  >
                    {isSaving
                      ? 'Menyimpan...'
                      : isEditing
                      ? 'Simpan Perubahan Berkas'
                      : 'Simpan Berkas (4 Dokumen)'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Berkas Kegiatan"
        description="Berkas undangan, daftar hadir, notulensi, dan foto yang terhubung akan dihapus dari daftar SPJ kegiatan."
        itemName={deleteTarget?.label}
        confirmLabel="Hapus Berkas"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={confirmDeleteNotulen}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* ================================================================ */}
      {/* INTEGRATED PRINT MODAL (4 DOKUMEN PERTANGGUNGJAWABAN)            */}
      {/* ================================================================ */}
      {isPrintModalOpen && selectedNotulenForPrint && (
        <Suspense fallback={null}>
          <NotulensiPrintModal
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            notulen={selectedNotulenForPrint}
            daftarHadirList={daftarHadirList}
            pejabatList={pejabatList}
            liburList={liburList}
            profilDesa={profilDesa}
            initialDoc={initialPrintDoc}
          />
        </Suspense>
      )}
    </div>
  );
};
