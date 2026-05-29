import { useState, useRef } from 'react';
import { saveFile } from '../utils/fileUtils';

export const useFileHandler = (
  onSendFile: (data: ArrayBuffer | string | File, extraData: any) => Promise<void> | void, 
  onToast: (msg: string) => void,
  isOfflineMode: boolean = false
) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFile, setCurrentFile] = useState<{fileName: string, fileSize: string, fileType: string} | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(2))} ${['B', 'KB', 'MB', 'GB'][i]}`;
  };

  const compressImage = (file: File): Promise<{ data: ArrayBuffer, size: number, type: string }> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 1024;
                const MAX_HEIGHT = 1024;
                let width = img.width;
                let height = img.height;
                if (width > height) {
                    if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
                } else {
                    if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error("Failed to get canvas context"));
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                
                canvas.toBlob(async (blob) => {
                    if (!blob) {
                        reject(new Error("Failed to create blob"));
                        return;
                    }
                    const buffer = await blob.arrayBuffer();
                    resolve({ data: buffer, size: blob.size, type: 'image/jpeg' });
                }, 'image/jpeg', 0.7);
            };
            img.onerror = (err) => reject(err);
        };
        reader.onerror = (err) => reject(err);
    });
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>, replyTo?: any) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsProcessing(true);
    const fileList = Array.from(files);
    const maxLimit = isOfflineMode ? 50 * 1024 * 1024 * 1024 : 500 * 1024 * 1024;
    
    // Validate sizes of all files first to prevent half-way failures
    for (const file of fileList) {
        if (file.size > maxLimit) {
            if (isOfflineMode) {
                onToast(`الملف "${file.name}" كبير جداً. الحد الأقصى 50 جيجابايت.`);
            } else {
                onToast(`الملف "${file.name}" كبير جداً. الحد الأقصى 500 ميجابايت.`);
            }
            if (fileInputRef.current) fileInputRef.current.value = '';
            if (cameraInputRef.current) cameraInputRef.current.value = '';
            setIsProcessing(false);
            return;
        }
    }

    try {
        for (let i = 0; i < fileList.length; i++) {
            const file = fileList[i];
            setUploadProgress(0);
            
            // Provide a clear indicator of which file is sending out of the batch
            const fileIndicator = fileList.length > 1 ? `(${i + 1}/${fileList.length}) ` : '';
            setCurrentFile({ 
                fileName: `${fileIndicator}${file.name}`, 
                fileSize: formatBytes(file.size), 
                fileType: file.type 
            });

            let data: ArrayBuffer | string | File = file;
            let finalSize = file.size;
            let finalType = file.type;
            
            if (file.type.startsWith('image/')) {
                setUploadProgress(15);
                try {
                    const compressed = await compressImage(file);
                    data = compressed.data;
                    finalSize = compressed.size;
                    finalType = compressed.type;
                } catch (e) {
                    console.warn("Image compression failed, falling back to original", e);
                    data = file;
                }
                setUploadProgress(30);
            } else {
                data = file;
                setUploadProgress(30);
            }
            
            setUploadProgress(40);
            const extraData: any = { 
                fileName: file.name, 
                fileSize: formatBytes(finalSize), 
                fileType: finalType,
                onProgress: (progress: number) => {
                    // Map 0-100 progress to a 40-100 range for the UI meter
                    const mappedProgress = Math.round(40 + (progress * 0.6));
                    setUploadProgress(mappedProgress);
                }
            };
            if (replyTo) extraData.replyTo = replyTo;
            
            await onSendFile(data, extraData);
            
            onToast(`تم إرسال ${file.name} ✅`);
        }
    } catch (err) {
        console.error("File batch processing error:", err);
        onToast("حدث خطأ أثناء إرسال الملفات");
    } finally {
        setIsProcessing(false);
        setCurrentFile(null);
        setUploadProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  return {
      isProcessing,
      uploadProgress,
      currentFile,
      fileInputRef,
      cameraInputRef,
      handleFileSelect
  };
};
