import { useEffect, useState } from 'react';

export const BRAND_NAME = 'SPARE PARTS INDUSTRIES';
export const BRAND_TAGLINE = 'Drive • Maintain • Perform.';
export const DEFAULT_BRAND_LOGO = '/assets/aistudio/ChatGPT_Image_Dec_8__2026__12_10_21_PM_d4243f1a.png';

const CUSTOM_LOGO_STORAGE_KEY = 'spi_custom_brand_logo';
const BRAND_LOGO_EVENT = 'spi-brand-logo-change';
export const SPLASH_PREVIEW_EVENT = 'spi-splash-preview';

export function triggerSplashPreview(): void {
  window.dispatchEvent(new Event(SPLASH_PREVIEW_EVENT));
}

export function getCustomBrandLogo(): string | null {
  try {
    return window.localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setCustomBrandLogo(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      window.localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
    } else {
      window.localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new Event(BRAND_LOGO_EVENT));
}

export function useBrandLogo(): {
  logoUrl: string;
  isCustom: boolean;
} {
  const [customLogo, setCustomLogo] = useState<string | null>(() => getCustomBrandLogo());

  useEffect(() => {
    const sync = () => setCustomLogo(getCustomBrandLogo());
    window.addEventListener(BRAND_LOGO_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BRAND_LOGO_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    logoUrl: customLogo || DEFAULT_BRAND_LOGO,
    isCustom: Boolean(customLogo),
  };
}
