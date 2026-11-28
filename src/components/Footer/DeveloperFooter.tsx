/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { PENGEMBANG } from '../../config/pengembang';

interface DeveloperFooterProps {
  onNavigateTentang?: () => void;
  className?: string;
}

export const DeveloperFooter: React.FC<DeveloperFooterProps> = ({
  onNavigateTentang,
  className = '',
}) => {
  const [logoError, setLogoError] = useState(false);
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className={`footer-pengembang print:hidden w-full border-t border-slate-200 bg-white/85 py-3 px-4 sm:px-6 mt-auto ${className}`}
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-sm text-slate-600 text-center">
        {!logoError && PENGEMBANG.logoUrl && (
          <img
            src={PENGEMBANG.logoUrl}
            alt={`Logo ${PENGEMBANG.nama}`}
            width={28}
            height={28}
            loading="lazy"
            onError={() => setLogoError(true)}
            className="h-7 w-7 object-contain rounded shrink-0"
          />
        )}

        <div className="flex flex-wrap items-center justify-center gap-1.5 leading-normal">
          <span>Dikembangkan oleh</span>
          {onNavigateTentang ? (
            <button
              type="button"
              onClick={onNavigateTentang}
              className="font-bold text-slate-800 hover:text-[#1B4D3E] underline underline-offset-2 transition-colors cursor-pointer"
              title={`Lihat profil ${PENGEMBANG.nama}`}
            >
              {PENGEMBANG.nama}
            </button>
          ) : (
            <strong className="font-bold text-slate-800">{PENGEMBANG.nama}</strong>
          )}

          <span className="text-slate-400" aria-hidden="true">
            ·
          </span>

          <span className="text-slate-600 num-tabular">
            PANDAWA © {currentYear}
          </span>
        </div>
      </div>
    </footer>
  );
};
