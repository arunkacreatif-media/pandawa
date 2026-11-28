/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Inbox, AlertCircle, RotateCcw } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Tampilan keadaan kosong yang bersih, jelas, dan seragam di seluruh daftar.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  className = '',
}) => (
  <div
    className={`flex flex-col items-center justify-center text-center py-10 px-6 ${className}`}
  >
    <div
      className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center mb-3.5"
      aria-hidden="true"
    >
      {icon ?? <Inbox className="w-6 h-6" />}
    </div>
    <h3 className="text-base font-bold text-slate-900">{title}</h3>
    {description && (
      <p className="text-sm text-slate-600 mt-1 max-w-md leading-relaxed">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

/**
 * Tampilan keadaan galat dengan pesan jelas dan tombol coba lagi.
 */
export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Gagal Memuat Data',
  message,
  onRetry,
  retryLabel = 'Coba lagi',
  className = '',
}) => (
  <div
    role="alert"
    className={`rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${className}`}
  >
    <div className="flex items-start gap-3">
      <div
        className="w-10 h-10 rounded-xl bg-white border border-[#FECACA] text-[#B91C1C] flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <AlertCircle className="w-5 h-5" />
      </div>
      <div>
        <h4 className="text-sm font-bold text-[#991B1B]">{title}</h4>
        <p className="text-sm text-[#7F1D1D] mt-0.5 leading-relaxed">{message}</p>
      </div>
    </div>

    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="btn-secondary shrink-0 border-[#FECACA] text-[#991B1B] hover:bg-white"
      >
        <RotateCcw className="w-4 h-4" aria-hidden="true" />
        <span>{retryLabel}</span>
      </button>
    )}
  </div>
);
