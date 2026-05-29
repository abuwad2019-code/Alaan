import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export const openFileNatively = async (
    data: string, // Base64 or Blob URL
    fileName: string, 
    mimeType: string
) => {
    console.log('openFileNatively called', { fileName, mimeType });
    
    if (!Capacitor.isNativePlatform()) {
        // Web fallback
        const link = document.createElement('a');
        link.href = data;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
    }

    try {
        let base64Data = data;
        if (data.startsWith('data:')) {
            base64Data = data.split(',')[1];
        } else if (data.startsWith('blob:')) {
            const response = await fetch(data);
            const blob = await response.blob();
            base64Data = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const res = reader.result as string;
                    resolve(res.split(',')[1]);
                };
                reader.readAsDataURL(blob);
            });
        }

        // 1. Save to cache first
        const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const writeResult = await Filesystem.writeFile({
            path: cleanFileName,
            data: base64Data,
            directory: Directory.Cache,
            recursive: true
        });

        console.log('File written to:', writeResult.uri);
        
        // Verify file exists
        try {
            await Filesystem.stat({
                path: cleanFileName,
                directory: Directory.Cache
            });
            console.log('File existence verified');
        } catch (err) {
            console.error('File verification failed:', err);
        }

        // 2. Open using our custom native plugin (priority)
        try {
            const FileOpener = (window as any).Capacitor?.Plugins?.FileOpener;
            if (FileOpener) {
                console.log('Using custom FileOpener plugin:', writeResult.uri);
                await FileOpener.open({
                    path: writeResult.uri,
                    mimeType: mimeType
                });
                console.log('Custom FileOpener success');
                return;
            }
        } catch (err) {
            console.error('Custom FileOpener failed, trying fallback:', err);
        }

        // 3. Fallback to older methods if custom plugin fails or missing
        // Give the OS a moment to catch up
        await new Promise(resolve => setTimeout(resolve, 500));

        const win = window as any;
        if (win.cordova && win.cordova.plugins && win.cordova.plugins.fileOpener2) {
            let fileUri = writeResult.uri;
            
            // Normalize URI for the plugin
            if (Capacitor.getPlatform() === 'android') {
                // Ensure it has file:// prefix if it's a raw path
                if (!fileUri.includes('://')) {
                    fileUri = 'file://' + fileUri;
                }
            }
            
            console.log('Opening with fileOpener2:', fileUri, 'Mime:', mimeType);

            win.cordova.plugins.fileOpener2.open(
                fileUri,
                mimeType,
                {
                    showOpenWithDialog: true,
                    error: (e: any) => {
                        console.error('fileOpener2.open error:', e);
                        // Fallback to Share
                        Share.share({
                            title: fileName,
                            url: fileUri
                        }).catch(err => console.error('Fallback Share failed:', err));
                    },
                    success: () => {
                        console.log('fileOpener2.open triggered successfully');
                    }
                }
            );
        } else {
            console.warn('fileOpener2 plugin not available, falling back to Share');
            // Fallback to Share if plugin missing
            await Share.share({
                title: fileName,
                url: writeResult.uri
            });
        }
    } catch (e) {
        console.error('Error in openFileNatively:', e);
    }
};
