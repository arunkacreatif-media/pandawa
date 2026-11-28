/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const APP_VERSION = '1.0';

export const PANDAWA_LOGO_URL = '/pandawa-logo.png';
export const PANDAWA_ICON_URL = '/pandawa-icon-192.png';

export interface PengembangConfig {
  nama: string;
  logoUrl: string;
  deskripsi: string;
  waNomor: string;
  waLink: string;
  email?: string;
  website?: string;
}

export const PENGEMBANG: PengembangConfig = {
  nama: 'Arunika Kreatif Media',
  logoUrl: 'https://res.cloudinary.com/maswardi/image/upload/v1789812095/Gemini_Generated_Image_u5xoh7u5xoh7u5xo_ltbsgz.jpg',
  deskripsi: 'Arunika Kreatif Media adalah pengembang yang berfokus pada solusi digital untuk administrasi dan pelayanan publik, termasuk aplikasi desa.',
  waNomor: '0851-5061-7732',
  waLink: 'https://wa.me/6285150617732?text=Halo%20Arunika%20Kreatif%20Media%2C%20saya%20ingin%20bertanya%20tentang%20aplikasi%20PANDAWA',
};
