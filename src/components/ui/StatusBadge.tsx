/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  icon?: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

const TONE_STYLES: Record<StatusTone, { wrapper: string; defaultIcon: React.ReactNode }> = {
  success: {
    wrapper: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
    defaultIcon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  warning: {
    wrapper: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    defaultIcon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  danger: {
    wrapper: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    defaultIcon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  info: {
    wrapper: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    defaultIcon: <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
  neutral: {
    wrapper: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
    defaultIcon: <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  },
};

/**
 * Lencana status seragam dengan ikon + teks (satu arti per warna).
 * Hijau = selesai/lengkap, Kuning = perlu tindakan, Merah = salah/bahaya, Biru = informasi.
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone,
  label,
  icon,
  size = 'sm',
  className = '',
}) => {
  const style = TONE_STYLES[tone];
  const sizeClass = size === 'md' ? 'px-2.5 py-1 text-sm' : 'px-2 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap ${style.wrapper} ${sizeClass} ${className}`}
    >
      {icon ?? style.defaultIcon}
      <span>{label}</span>
    </span>
  );
};
