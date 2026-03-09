/**
 * Compresses an image file or base64 string using Canvas.
 * @param source The source image (File or string base64)
 * @param maxWidth Maximum width in pixels
 * @param quality Quality from 0.1 to 1.0
 * @returns A promise that resolves to a Blob or base64 string depending on input type
 */
export async function compressImage(source: File | string, maxWidth = 1200, quality = 0.7): Promise<Blob | string> {
    return new Promise((resolve, reject) => {
        const img = new Image();

        img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                reject(new Error('Failed to get canvas context'));
                return;
            }

            ctx.drawImage(img, 0, 0, width, height);

            if (source instanceof File) {
                canvas.toBlob(
                    (blob) => {
                        if (blob) resolve(blob);
                        else reject(new Error('Canvas toBlob failed'));
                    },
                    'image/webp',
                    quality
                );
            } else {
                const compressedBase64 = canvas.toDataURL('image/webp', quality);
                resolve(compressedBase64);
            }
        };

        img.onerror = (err) => reject(err);

        if (source instanceof File) {
            img.src = URL.createObjectURL(source);
        } else {
            img.src = source;
        }
    });
}
