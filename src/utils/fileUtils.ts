import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';

export const checkFilePermissions = async () => {
  if (!Capacitor.isNativePlatform()) return true;
  
  try {
    const status = await Filesystem.checkPermissions();
    if (status.publicStorage !== 'granted') {
      const request = await Filesystem.requestPermissions();
      return request.publicStorage === 'granted';
    }
    return true;
  } catch (e) {
    console.warn("Permission check failed", e);
    return true; // Fallback to try anyway
  }
};

export const saveFile = async (
  data: ArrayBuffer | string, 
  fileName: string, 
  mimeType: string = 'application/octet-stream',
  showShare: boolean = true,
  shareText?: string
) => {
  const isNative = Capacitor.isNativePlatform();

  if (isNative) {
    try {
      await checkFilePermissions();
      
      let base64Data: string;
      
      if (typeof data === 'string') {
          if (data.startsWith('data:')) {
              base64Data = data.split(',')[1];
          } else if (data.startsWith('blob:')) {
              const response = await fetch(data);
              const blob = await response.blob();
              base64Data = await new Promise((resolve) => {
                  const reader = new FileReader();
                  reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
                  reader.readAsDataURL(blob);
              });
          } else {
              base64Data = data;
          }
      } else {
          const blob = new Blob([data], { type: mimeType });
          base64Data = await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
              reader.readAsDataURL(blob);
          });
      }

      if (showShare) {
          const writeResult = await Filesystem.writeFile({
              path: fileName,
              data: base64Data,
              directory: Directory.Cache,
              recursive: true
          });

          await Share.share({
              title: fileName,
              text: shareText || `حفظ ${fileName}`,
              url: writeResult.uri,
              dialogTitle: 'مشاركة الملف'
          });
      } else {
          try {
              // Try to save to Documents first (External)
              await Filesystem.writeFile({
                  path: fileName,
                  data: base64Data,
                  directory: Directory.Documents,
                  recursive: true
              });
              console.log("Successfully saved to Documents");
          } catch (e) {
              console.warn("Direct save to Documents failed, trying Data directory", e);
              try {
                  // Fallback to internal data directory (always works)
                  await Filesystem.writeFile({
                      path: fileName,
                      data: base64Data,
                      directory: Directory.Data,
                      recursive: true
                  });
              } catch (innerError) {
                  console.error("All save attempts failed, falling back to share", innerError);
                  // Last resort fallback to share
                  const writeResult = await Filesystem.writeFile({
                      path: fileName,
                      data: base64Data,
                      directory: Directory.Cache,
                      recursive: true
                  });
                  await Share.share({
                      title: fileName,
                      text: `حفظ ${fileName}`,
                      url: writeResult.uri,
                      dialogTitle: 'تحميل الملف'
                  });
              }
          }
      }
    } catch (e) {
      console.error("Native save error:", e);
      throw e;
    }
  } else {
    // Web fallback
    let blob: Blob;
    if (data instanceof ArrayBuffer) {
        blob = new Blob([data], { type: mimeType });
    } else if (typeof data === 'string' && (data.startsWith('data:') || data.startsWith('blob:'))) {
        const response = await fetch(data);
        blob = await response.blob();
    } else {
        blob = new Blob([data], { type: mimeType });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
};

export const shareImage = async (dataUrl: string, fileName: string, text: string) => {
    if (Capacitor.isNativePlatform()) {
        try {
            const base64Data = dataUrl.split(',')[1];
            const writeResult = await Filesystem.writeFile({
                path: fileName,
                data: base64Data,
                directory: Directory.Cache,
                recursive: true
            });

            await Share.share({
                title: fileName,
                text: text,
                url: writeResult.uri,
                dialogTitle: 'مشاركة'
            });
        } catch (e) {
            console.error("Share image error:", e);
            // Fallback to simple share if file share fails
            await Share.share({ text });
        }
    } else {
        // Web fallback: copy text or try web share
        if (navigator.share) {
            navigator.share({ title: fileName, text });
        } else {
            navigator.clipboard.writeText(text);
        }
    }
};
