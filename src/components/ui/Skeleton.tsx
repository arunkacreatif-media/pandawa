/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export const SkeletonBox: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`}
  />
);

export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 5,
}) => (
  <div
    className="pdw-card overflow-hidden p-4 space-y-3"
    role="status"
    aria-label="Memuat data tabel..."
  >
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
      <SkeletonBox className="h-10 w-full sm:w-72" />
      <SkeletonBox className="h-10 w-36" />
    </div>
    <div className="space-y-2.5 pt-1">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className="grid gap-3 py-2 border-b border-slate-100 last:border-b-0"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, cIdx) => (
            <SkeletonBox key={cIdx} className="h-5 w-full" />
          ))}
        </div>
      ))}
    </div>
    <span className="sr-only">Sedang memuat data...</span>
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-label="Memuat ringkasan dasbor...">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="pdw-card p-5 space-y-3">
          <SkeletonBox className="h-4 w-28" />
          <SkeletonBox className="h-8 w-36" />
          <SkeletonBox className="h-3.5 w-24" />
        </div>
      ))}
    </div>
    <div className="pdw-card p-5 space-y-3">
      <SkeletonBox className="h-5 w-52" />
      <SkeletonBox className="h-3 w-full" />
      <SkeletonBox className="h-4 w-64" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 pdw-card p-5 space-y-3">
        <SkeletonBox className="h-5 w-48" />
        <SkeletonBox className="h-44 w-full" />
      </div>
      <div className="pdw-card p-5 space-y-3">
        <SkeletonBox className="h-5 w-36" />
        <SkeletonBox className="h-12 w-full" />
        <SkeletonBox className="h-12 w-full" />
        <SkeletonBox className="h-12 w-full" />
      </div>
    </div>
    <span className="sr-only">Sedang memuat dasbor...</span>
  </div>
);

export const PageSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-label="Memuat halaman...">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-2">
        <SkeletonBox className="h-7 w-64" />
        <SkeletonBox className="h-4 w-80 max-w-full" />
      </div>
      <SkeletonBox className="h-10 w-40" />
    </div>
    <TableSkeleton rows={5} cols={4} />
    <span className="sr-only">Sedang memuat halaman...</span>
  </div>
);
