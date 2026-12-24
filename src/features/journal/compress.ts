import { ATTACHMENT_MAX_BYTES } from '@shared/domain';

const MAX_IMAGE_DIMENSION = 1600;
const WEBP_QUALITY = 0.82;

export interface PreparedAttachmentFile {
  blob: Blob;
  fileName: string;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png' | 'application/pdf';
  fileSizeBytes: number;
  wasCompressed: boolean;
}

/**
 * Compresses JPEG/PNG/WebP photos client-side into WebP (<= 1600px) so mobile camera
 * captures stay crisp and well under the 2 MB Storage ceiling. PDFs pass through unchanged.
 */
export async function prepareAttachmentFile(file: File): Promise<PreparedAttachmentFile> {
  if (file.type === 'application/pdf') {
    if (file.size > ATTACHMENT_MAX_BYTES) {
      throw new Error('PDF file exceeds the 2 MB maximum size limit.');
    }
    return {
      blob: file,
      fileName: file.name,
      mimeType: 'application/pdf',
      fileSizeBytes: file.size,
      wasCompressed: false,
    };
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Unsupported file type. Upload a WebP, JPEG, PNG image, or PDF.');
  }

  // Fallback gracefully in non-browser / JSDOM environments without full Canvas decoding
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    if (file.size > ATTACHMENT_MAX_BYTES) {
      throw new Error('Image exceeds the 2 MB limit.');
    }
    const mime =
      file.type === 'image/webp' || file.type === 'image/jpeg' || file.type === 'image/png'
        ? file.type
        : 'image/png';
    return {
      blob: file,
      fileName: file.name,
      mimeType: mime,
      fileSizeBytes: file.size,
      wasCompressed: false,
    };
  }

  const bitmap = await createImageBitmap(file);
  try {
    let targetW = bitmap.width;
    let targetH = bitmap.height;

    if (targetW > MAX_IMAGE_DIMENSION || targetH > MAX_IMAGE_DIMENSION) {
      const ratio = Math.min(MAX_IMAGE_DIMENSION / targetW, MAX_IMAGE_DIMENSION / targetH);
      targetW = Math.max(1, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize image compression canvas.');
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', WEBP_QUALITY),
    );

    if (webpBlob && webpBlob.size > 0 && webpBlob.size <= ATTACHMENT_MAX_BYTES) {
      const baseName = file.name.replace(/\.[^.]+$/, '');
      return {
        blob: webpBlob,
        fileName: `${baseName || 'proof'}.webp`,
        mimeType: 'image/webp',
        fileSizeBytes: webpBlob.size,
        wasCompressed: true,
      };
    }

    if (file.size <= ATTACHMENT_MAX_BYTES) {
      const mime =
        file.type === 'image/webp' || file.type === 'image/jpeg' || file.type === 'image/png'
          ? file.type
          : 'image/jpeg';
      return {
        blob: file,
        fileName: file.name,
        mimeType: mime,
        fileSizeBytes: file.size,
        wasCompressed: false,
      };
    }

    throw new Error('Compressed image still exceeds 2 MB. Please choose a smaller photo.');
  } finally {
    bitmap.close();
  }
}
