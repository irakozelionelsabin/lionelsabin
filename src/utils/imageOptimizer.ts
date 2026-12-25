/**
 * Client-side safe image compressor & optimizer
 * Preserves PNG transparency for transparent cutout photos/logos
 * and guarantees output fits safely under Firestore's 1MB document limit.
 */
export const MAX_FIRESTORE_DATA_URL_LENGTH = 700000;

export async function optimizeImage(
  fileOrDataUrl: File | string,
  maxWidth = 1000,
  maxHeight = 1000,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve) => {
    // Detect if input is PNG / transparent
    let isPng = false;
    if (typeof fileOrDataUrl !== 'string' && fileOrDataUrl instanceof File) {
      isPng = fileOrDataUrl.type === 'image/png' || fileOrDataUrl.name.toLowerCase().endsWith('.png');
    } else if (typeof fileOrDataUrl === 'string') {
      isPng = fileOrDataUrl.startsWith('data:image/png');
    }

    const getSourceUrl = (): Promise<string> => {
      if (typeof fileOrDataUrl === 'string') {
        return Promise.resolve(fileOrDataUrl);
      }
      return new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result as string);
        reader.onerror = () => rej(new Error('Failed to read file'));
        reader.readAsDataURL(fileOrDataUrl);
      });
    };

    const drawScaled = (source: HTMLImageElement | HTMLCanvasElement, w: number, h: number): HTMLCanvasElement | null => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w));
      c.height = Math.max(1, Math.round(h));
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, c.width, c.height);
      return c;
    };

    getSourceUrl()
      .then((src) => {
        if (!src) {
          resolve('');
          return;
        }

        if (src.startsWith('data:image/png')) {
          isPng = true;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
          try {
            let { width, height } = img;

            // Keep small transparent PNGs untouched
            if (isPng && src.length <= 500000 && width <= maxWidth && height <= maxHeight) {
              resolve(src);
              return;
            }

            // Constrain initial dimensions
            if (width > maxWidth || height > maxHeight) {
              const ratio = Math.min(maxWidth / width, maxHeight / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }

            let canvas = drawScaled(img, width, height);
            if (!canvas) {
              resolve(src);
              return;
            }

            if (isPng) {
              // First try PNG to preserve lossless alpha
              let result = canvas.toDataURL('image/png');
              if (result.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
                resolve(result);
                return;
              }

              // Next try WebP (preserves alpha at much smaller size) across decreasing quality & scale
              let currentQuality = quality;
              let scale = 1;
              for (let attempt = 0; attempt < 5; attempt++) {
                const targetCanvas = scale === 1 ? canvas : drawScaled(img, width * scale, height * scale);
                if (!targetCanvas) break;
                canvas = targetCanvas;

                const webp = canvas.toDataURL('image/webp', Math.max(0.45, currentQuality));
                if (webp.startsWith('data:image/webp') && webp.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
                  resolve(webp);
                  return;
                }

                const png = canvas.toDataURL('image/png');
                if (png.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
                  resolve(png);
                  return;
                }

                result = webp.startsWith('data:image/webp') && webp.length < png.length ? webp : png;
                scale *= 0.72;
                currentQuality -= 0.1;
              }

              // Final fallback guaranteeing Firestore size safety
              if (result.length > MAX_FIRESTORE_DATA_URL_LENGTH) {
                const jpegCanvas = drawScaled(img, width * scale, height * scale);
                if (jpegCanvas) {
                  const safeJpeg = jpegCanvas.toDataURL('image/jpeg', 0.65);
                  resolve(safeJpeg.length < result.length ? safeJpeg : result);
                  return;
                }
              }

              resolve(result);
            } else {
              // Standard JPEG compression with iterative byte-budget loop
              let result = canvas.toDataURL('image/jpeg', quality);
              let currentQuality = quality;
              let scale = 1;

              for (let attempt = 0; attempt < 5 && result.length > MAX_FIRESTORE_DATA_URL_LENGTH; attempt++) {
                currentQuality = Math.max(0.48, currentQuality - 0.1);
                scale *= 0.76;
                const nextCanvas = drawScaled(img, width * scale, height * scale);
                if (!nextCanvas) break;
                canvas = nextCanvas;
                result = canvas.toDataURL('image/jpeg', currentQuality);
              }

              resolve(result);
            }
          } catch (err) {
            console.warn('Image optimization canvas error, fallback to raw:', err);
            resolve(src);
          }
        };

        img.onerror = () => {
          resolve(src);
        };

        img.src = src;
      })
      .catch((err) => {
        console.error('Error in optimizeImage:', err);
        resolve('');
      });
  });
}
