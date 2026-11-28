/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X, RotateCcw } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  type: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
  onRetry?: () => void;
  retryLabel?: string;
}

interface ToastItem extends ToastOptions {
  id: string;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => string;
  dismissToast: (id: string) => void;
  toastSuccess: (message: string, title?: string) => string;
  toastError: (message: string, onRetry?: () => void, title?: string) => string;
  toastWarning: (message: string, title?: string) => string;
  toastInfo: (message: string, title?: string) => string;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TOAST_STYLES: Record<
  ToastType,
  { border: string; iconWrap: string; icon: React.ReactNode; defaultTitle: string }
> = {
  success: {
    border: 'border-[#A7F3D0] bg-white',
    iconWrap: 'bg-[#ECFDF5] text-[#15803D]',
    icon: <CheckCircle2 className="w-5 h-5" aria-hidden="true" />,
    defaultTitle: 'Berhasil',
  },
  error: {
    border: 'border-[#FECACA] bg-white',
    iconWrap: 'bg-[#FEF2F2] text-[#B91C1C]',
    icon: <XCircle className="w-5 h-5" aria-hidden="true" />,
    defaultTitle: 'Terjadi Kesalahan',
  },
  warning: {
    border: 'border-[#FDE68A] bg-white',
    iconWrap: 'bg-[#FFFBEB] text-[#B45309]',
    icon: <AlertTriangle className="w-5 h-5" aria-hidden="true" />,
    defaultTitle: 'Perhatian',
  },
  info: {
    border: 'border-[#BFDBFE] bg-white',
    iconWrap: 'bg-[#EFF6FF] text-[#1D4ED8]',
    icon: <Info className="w-5 h-5" aria-hidden="true" />,
    defaultTitle: 'Informasi',
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions): string => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = { ...options, id };
      setToasts((prev) => [...prev.slice(-3), item]);

      const defaultDuration = options.type === 'error' ? (options.onRetry ? 9000 : 6500) : 4500;
      const duration = options.durationMs ?? defaultDuration;
      if (duration > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast]
  );

  const toastSuccess = useCallback(
    (message: string, title?: string) => showToast({ type: 'success', message, title }),
    [showToast]
  );

  const toastError = useCallback(
    (message: string, onRetry?: () => void, title?: string) =>
      showToast({ type: 'error', message, onRetry, title }),
    [showToast]
  );

  const toastWarning = useCallback(
    (message: string, title?: string) => showToast({ type: 'warning', message, title }),
    [showToast]
  );

  const toastInfo = useCallback(
    (message: string, title?: string) => showToast({ type: 'info', message, title }),
    [showToast]
  );

  return (
    <ToastContext.Provider
      value={{ showToast, dismissToast, toastSuccess, toastError, toastWarning, toastInfo }}
    >
      {children}

      {/* Kontainer Notifikasi Toast */}
      <div
        data-toast-container="true"
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2.5 sm:w-[390px] pointer-events-none print:hidden"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto rounded-xl border shadow-lg p-3.5 flex items-start gap-3 ${style.border}`}
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${style.iconWrap}`}>
                {style.icon}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-900 leading-snug">
                  {toast.title || style.defaultTitle}
                </p>
                <p className="text-sm text-slate-600 mt-0.5 leading-snug break-words">
                  {toast.message}
                </p>

                {toast.onRetry && (
                  <button
                    type="button"
                    onClick={() => {
                      const retryFn = toast.onRetry;
                      dismissToast(toast.id);
                      retryFn?.();
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] text-xs font-semibold transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{toast.retryLabel || 'Coba lagi'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Tutup notifikasi"
                className="p-1.5 -mr-1 -mt-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam ToastProvider');
  }
  return ctx;
}
