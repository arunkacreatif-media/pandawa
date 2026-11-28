/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ProfilDesa } from '../../types/pbj';
import { APP_VERSION, PANDAWA_LOGO_URL, PENGEMBANG } from '../../config/pengembang';
import { useToast } from '../ui/ToastContext';
import {
  FileText,
  ListOrdered,
  Sparkles,
  RefreshCw,
  Clock,
  Coins,
  Printer,
  Database,
  MessageCircle,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';

interface TentangViewProps {
  profilDesa: ProfilDesa;
}

export const TentangView: React.FC<TentangViewProps> = ({ profilDesa }) => {
  const [logoError, setLogoError] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const { toastSuccess } = useToast();

  const handleCopyWa = async () => {
    try {
      await navigator.clipboard.writeText(PENGEMBANG.waNomor.replace(/[^0-9]/g, ''));
      setCopiedWa(true);
      toastSuccess('Nomor WhatsApp pengembang berhasil disalin.');
      window.setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      // abaikan bila clipboard tidak tersedia
    }
  };

  const fiturUnggulan = [
    {
      icon: FileText,
      title: 'Dokumen otomatis',
      desc: '11 dokumen Permintaan Penawaran dan 2 dokumen Pembelian Langsung tersusun dari satu kali pencatatan.',
      badgeColor: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
    },
    {
      icon: ListOrdered,
      title: 'Penomoran satu urutan',
      desc: 'Satu transaksi memakai satu nomor urut yang sama di semua dokumen, berlanjut antar metode, dan diatur ulang setiap tahun.',
      badgeColor: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    },
    {
      icon: Sparkles,
      title: 'Terbilang dan tanggal otomatis',
      desc: 'Nilai rupiah, nama hari, dan tanggal dalam huruf terisi otomatis tanpa perlu diketik ulang.',
      badgeColor: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
    },
    {
      icon: RefreshCw,
      title: 'Angka selalu konsisten',
      desc: 'Ubah harga atau volume satu kali, seluruh perhitungan dan dokumen ikut menyesuaikan.',
      badgeColor: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    },
    {
      icon: Clock,
      title: 'Validasi urutan tanggal',
      desc: 'Memberi peringatan bila urutan tahap tidak wajar, misalnya pembayaran sebelum serah terima.',
      badgeColor: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    },
    {
      icon: Coins,
      title: 'Kontrol pagu anggaran',
      desc: 'Menampilkan sisa pagu kegiatan dan memberi peringatan apabila nilai transaksi melebihi pagu.',
      badgeColor: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    },
    {
      icon: Printer,
      title: 'Cetak A4 siap tanda tangan',
      desc: 'Dokumen berformat A4 dengan kop desa, tanda tangan tidak terpotong antar halaman, dan dapat dicetak sekaligus.',
      badgeColor: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    },
    {
      icon: Database,
      title: 'Basis data milik desa',
      desc: 'Tersimpan langsung di Basis Data Cloud milik desa sehingga dapat dikelola dan diaudit kapan saja.',
      badgeColor: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-4">
      {/* A. Header Aplikasi */}
      <section className="pdw-card p-6 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
        <div className="w-24 h-24 rounded-2xl bg-white p-2 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
          <img
            src={PANDAWA_LOGO_URL}
            alt="Logo PANDAWA"
            width={80}
            height={80}
            className="w-20 h-20 object-contain rounded-xl"
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mb-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1B4D3E] tracking-tight">
              PANDAWA
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#E6F0EC] text-[#1B4D3E] border border-[#A7F3D0] num-tabular">
              Versi {APP_VERSION}
            </span>
          </div>
          <p className="text-sm sm:text-base font-bold text-[#B45309] mb-3">
            Platform Administrasi dan Pengadaan Barang/Jasa Desa
          </p>

          <div className="space-y-2.5 text-sm text-slate-700 leading-relaxed max-w-3xl">
            <p>
              PANDAWA membantu pemerintah desa menjalankan administrasi pengadaan barang dan jasa
              secara tertib. Operator desa cukup memasukkan data sekali, lalu sistem menyusun seluruh
              dokumen yang dibutuhkan—mulai dari permintaan penawaran, negosiasi, surat perjanjian,
              hingga berita acara.
            </p>
            <p>
              Seluruh data disimpan di Basis Data Cloud milik Pemerintah Desa{' '}
              <strong className="font-semibold text-slate-900">
                {profilDesa.nama_desa || 'Poncol'}
              </strong>
              , sehingga kepemilikan dan kendali data tetap berada di desa.
            </p>
          </div>
        </div>
      </section>

      {/* B. Fitur Unggulan */}
      <section className="pdw-card p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1B4D3E]" aria-hidden="true" />
            <span>Fitur Unggulan PANDAWA</span>
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Dirancang khusus untuk ketertiban administrasi PBJ Desa yang ringkas, akurat, dan siap
            dipertanggungjawabkan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fiturUnggulan.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-[#1B4D3E]/40 transition-colors flex items-start gap-3.5"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${item.badgeColor}`}
                  aria-hidden="true"
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* C. Profil Pengembang */}
      <section className="pdw-card p-6 sm:p-8">
        <div className="mb-5">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#1B4D3E] bg-[#E6F0EC] px-2.5 py-1 rounded-md">
            Pengembang Sistem
          </span>
          <h2 className="text-lg font-bold text-slate-900 mt-2">Profil Pengembang</h2>
        </div>

        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 bg-[#F4F7F6] p-5 sm:p-6 rounded-2xl border border-slate-200">
          <div className="shrink-0">
            {!logoError && PENGEMBANG.logoUrl ? (
              <img
                src={PENGEMBANG.logoUrl}
                alt={`Logo ${PENGEMBANG.nama}`}
                width={96}
                height={96}
                loading="lazy"
                onError={() => setLogoError(true)}
                className="w-24 h-24 object-cover rounded-2xl shadow-xs border border-slate-200 bg-white"
              />
            ) : (
              <div className="w-24 h-24 rounded-2xl bg-[#1B4D3E] text-white flex items-center justify-center font-bold text-xl">
                AKM
              </div>
            )}
          </div>

          <div className="flex-1 text-center md:text-left min-w-0">
            <h3 className="text-xl font-bold text-slate-900">{PENGEMBANG.nama}</h3>
            <p className="text-sm text-slate-700 mt-2 leading-relaxed max-w-2xl">
              {PENGEMBANG.deskripsi}
            </p>

            {/* Kontak & WhatsApp */}
            <div className="mt-5 flex flex-wrap items-center justify-center md:justify-start gap-3">
              <a
                href={PENGEMBANG.waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary min-h-[44px]"
                title="Buka percakapan WhatsApp dengan pengembang"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Hubungi via WhatsApp</span>
              </a>

              <div className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-700">
                <span className="text-slate-600">WhatsApp:</span>
                <span className="font-bold text-slate-900 num-tabular">{PENGEMBANG.waNomor}</span>
                <button
                  type="button"
                  onClick={handleCopyWa}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#1B4D3E] hover:bg-[#E6F0EC] rounded-lg transition-colors cursor-pointer"
                  title="Salin nomor WhatsApp"
                  aria-label="Salin nomor WhatsApp pengembang"
                >
                  {copiedWa ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* D. Ringkasan Informasi Sistem */}
      <div className="pt-2 pb-1 text-center text-sm text-slate-600 flex flex-wrap items-center justify-center gap-2 sm:gap-3 border-t border-slate-200">
        <span className="num-tabular">Versi {APP_VERSION}</span>
        <span className="text-slate-400" aria-hidden="true">
          ·
        </span>
        <span>Penyimpanan data: Basis Data Cloud Desa</span>
        <span className="text-slate-400" aria-hidden="true">
          ·
        </span>
        <span className="num-tabular">
          Tahun anggaran aktif: {profilDesa.tahun || new Date().getFullYear()}
        </span>
      </div>
    </div>
  );
};
