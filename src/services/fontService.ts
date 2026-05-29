import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { settingsService } from './SettingsService';

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Tajawal:wght@300;400;500;700;800&display=swap';
const STORAGE_KEY = 'cached_font_css';
const FONT_FILE_NAME = 'offline_fonts.css';

export const fontService = {
  // Check if fonts are already cached
  isCached: async (): Promise<boolean> => {
    try {
      if (Capacitor.isNativePlatform()) {
        try {
            const result = await Filesystem.stat({
                path: FONT_FILE_NAME,
                directory: Directory.Data
            });
            return !!result;
        } catch (fsError) {
            return false;
        }
      } else {
        // Web fallback
        return !!(await settingsService.get(STORAGE_KEY));
      }
    } catch (e) {
      return false;
    }
  },

  // Load fonts from cache and inject into <head>
  loadSavedFonts: async () => {
    try {
      let cssContent: string | null = null;

      if (Capacitor.isNativePlatform()) {
        try {
            const file = await Filesystem.readFile({
                path: FONT_FILE_NAME,
                directory: Directory.Data,
                encoding: Encoding.UTF8
            });
            cssContent = file.data as string;
        } catch (err) {
            return false;
        }
      } else {
        cssContent = await settingsService.get(STORAGE_KEY) as string | null;
      }

      if (cssContent) {
        fontService.injectStyle(cssContent);
        console.log('Offline fonts loaded successfully.');
        return true;
      }
    } catch (e) {
      console.warn('Font load skipped:', e);
    }
    return false;
  },

  downloadAndCache: async (onProgress?: (percent: number) => void) => {
    try {
      onProgress?.(10);
      
      const cssResponse = await fetch(FONT_URL);
      if (!cssResponse.ok) throw new Error("Failed to fetch CSS");
      
      let cssText = await cssResponse.text();
      onProgress?.(30);

      const urlRegex = /url\((https?:\/\/[^)]+)\)/g;
      let match;
      const matches = [];
      while ((match = urlRegex.exec(cssText)) !== null) {
        matches.push({ fullMatch: match[0], url: match[1] });
      }

      let processed = 0;
      for (const item of matches) {
        try {
          // If in Web environment, we might hit CORS on font files depending on provider.
          // Google Fonts usually allows CORS.
          const fontResponse = await fetch(item.url);
          const blob = await fontResponse.blob();
          
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });

          cssText = cssText.replace(item.url, base64);
          
          processed++;
          const progress = 30 + Math.floor((processed / matches.length) * 60);
          onProgress?.(progress);
        } catch (err) {
          console.warn(`Failed to download font chunk: ${item.url}`, err);
          // Don't throw here, keep going with what we have
        }
      }

      // Save logic
      if (Capacitor.isNativePlatform()) {
        try {
            await Filesystem.writeFile({
                path: FONT_FILE_NAME,
                data: cssText,
                directory: Directory.Data,
                encoding: Encoding.UTF8
            });
        } catch(writeErr) {
            console.warn("Could not write fonts to disk", writeErr);
        }
      } else {
        try {
            // LocalStorage might be full, safe catch
            await settingsService.set(STORAGE_KEY, cssText);
        } catch(e) {
            console.warn("LocalStorage quota exceeded for fonts");
        }
      }

      fontService.injectStyle(cssText);
      onProgress?.(100);
      return true;

    } catch (e) {
      console.error('Font caching failed:', e);
      // Do not throw, return false so app can continue
      return false;
    }
  },

  injectStyle: (css: string) => {
    if (document.getElementById('offline-fonts-style')) return;
    const style = document.createElement('style');
    style.id = 'offline-fonts-style';
    style.textContent = css;
    document.head.appendChild(style);
  }
};