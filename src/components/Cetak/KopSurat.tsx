/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Desa, ProfilDesa } from '../../types/pbj';

export interface KopSuratProps {
  profilDesa?: ProfilDesa | Desa | null;
  namaDesa?: string;
  kecamatan?: string;
  kabupaten?: string;
  alamatKop?: string;
  emailDesa?: string;
  websiteDesa?: string;
  logoUrl?: string;
  className?: string;
}

export const KopSurat: React.FC<KopSuratProps> = ({
  profilDesa,
  namaDesa: propNamaDesa,
  kecamatan: propKecamatan,
  kabupaten: propKabupaten,
  alamatKop: propAlamat,
  emailDesa: propEmail,
  websiteDesa: propWebsite,
  logoUrl: propLogo,
  className = '',
}) => {
  const anyProfil = (profilDesa || {}) as any;
  const namaDesa = propNamaDesa || anyProfil.nama_desa || anyProfil.nama || 'Poncol';
  const kecamatan = propKecamatan || anyProfil.kecamatan || 'Poncol';
  const kabupaten = propKabupaten || anyProfil.kabupaten || 'Magetan';
  const alamatKop =
    propAlamat ||
    anyProfil.alamat_kop ||
    anyProfil.alamat ||
    `Jl. Slamet Riyadi, Desa ${namaDesa}, Kec. ${kecamatan}, Kab. ${kabupaten}`;
  const emailDesa =
    propEmail || anyProfil.email || `pemdes${namaDesa.toLowerCase().replace(/\s+/g, '')}@gmail.com`;
  const websiteDesa =
    propWebsite || anyProfil.website || `${namaDesa.toLowerCase().replace(/\s+/g, '')}.magetan.go.id`;
  const logoUrl =
    propLogo !== undefined
      ? propLogo
      : anyProfil.logo_url ||
        'https://res.cloudinary.com/maswardi/image/upload/v1772681855/magetan_u0plbg.png';

  return (
    <div
      className={`pb-2 border-b-4 border-double border-neutral-900 mb-5 flex items-center justify-between gap-4 ${className}`.trim()}
    >
      {logoUrl ? (
        <div className="w-20 shrink-0 flex items-center justify-center">
          <img
            src={logoUrl}
            alt={`Logo Kabupaten ${kabupaten}`}
            className="max-h-24 max-w-20 object-contain"
            referrerPolicy="no-referrer"
          />
        </div>
      ) : (
        <div className="w-12 shrink-0" />
      )}
      <div className="flex-1 text-center font-['Arial',sans-serif]">
        <h2 className="text-[13pt] font-bold uppercase tracking-wider text-black leading-tight">
          PEMERINTAH KABUPATEN {kabupaten.toUpperCase()}
        </h2>
        <h3 className="text-[13pt] font-bold uppercase tracking-wider text-black leading-tight">
          KECAMATAN {kecamatan.toUpperCase()}
        </h3>
        <h1 className="text-[16pt] font-extrabold uppercase tracking-widest text-black leading-tight">
          DESA {namaDesa.toUpperCase()}
        </h1>
        <p className="text-[8.5pt] text-black mt-1 leading-snug">
          {alamatKop}
          <br />
          Email: {emailDesa} | Website: {websiteDesa}
        </p>
      </div>
      <div className="w-20 shrink-0" />
    </div>
  );
};

export function renderKop(props: KopSuratProps): React.ReactElement {
  return <KopSurat {...props} />;
}
