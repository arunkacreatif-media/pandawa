import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'navbar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Sembunyikan tombol otomatis saat aplikasi sudah berjalan sebagai aplikasi terpasang (standalone)
  if (isInstalled) {
    return null;
  }

  // Chrome / Edge (Windows, macOS, Linux, Android)
  if (isInstallable) {
    if (variant === 'login') {
      return (
        <button
          type="button"
          onClick={() => {
            void install();
          }}
          className="print:hidden inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#CBE0D7] text-xs font-bold text-[#1B4D3E] hover:bg-[#E6F0EC] shadow-2xs transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Install Aplikasi PANDAWA di Perangkat Ini</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        title="Pasang PANDAWA sebagai aplikasi desktop/HP"
        aria-label="Install Aplikasi PANDAWA"
        className="print:hidden inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-[#1B4D3E] hover:bg-[#153D31] text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">Install Aplikasi</span>
      </button>
    );
  }

  // iOS / iPadOS Safari (WebKit tidak mendukung beforeinstallprompt)
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Cara memasang PANDAWA di iPhone / iPad"
          className={
            variant === 'login'
              ? 'print:hidden inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#CBE0D7] text-xs font-bold text-[#1B4D3E] hover:bg-[#E6F0EC] shadow-2xs transition-colors cursor-pointer'
              : 'print:hidden inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-[#CBE0D7] bg-[#E6F0EC] text-[#1B4D3E] hover:bg-[#D4E6DF] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap'
          }
        >
          <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Install di iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-guide-title"
            className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-200 text-left">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="ios-pwa-guide-title" className="text-base font-bold text-slate-900">
                    Pasang PANDAWA di iPhone / iPad
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Ikuti langkah singkat di browser Safari:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 list-decimal list-inside">
                <li>
                  Ketuk tombol <strong className="text-slate-900">Bagikan (Share)</strong> pada bilah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih{' '}
                  <strong className="text-slate-900">Tambahkan ke Layar Utama</strong> (<em>Add to Home Screen</em>).
                </li>
                <li>
                  Ketuk <strong className="text-slate-900">Tambah</strong> untuk menyimpan ikon PANDAWA.
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[42px] rounded-xl bg-[#1B4D3E] hover:bg-[#153D31] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
