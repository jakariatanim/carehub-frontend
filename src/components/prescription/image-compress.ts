export const MAX_CLIENT_IMAGE_BYTES = 300 * 1024; // 300KB client compression target

/**
 * Compresses an image File in the browser using HTML5 Canvas to <= 300KB (WebP or JPEG).
 */
export async function compressImageTo300KB(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('কেবল ছবি ফাইল (JPEG, PNG, WebP) নির্বাচন করুন।');
  }

  const bitmap = await createImageBitmap(file);
  try {
    let width = bitmap.width;
    let height = bitmap.height;
    const maxDim = 1280;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ছবি প্রসেস করতে ব্রাউজার সমর্থন পাওয়া যায়নি।');
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    const qualities = [0.82, 0.72, 0.62, 0.5, 0.38];
    const mimeCandidates: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];

    for (const mime of mimeCandidates) {
      for (const quality of qualities) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), mime, quality),
        );
        if (blob && blob.size <= MAX_CLIENT_IMAGE_BYTES) {
          return blob;
        }
      }
    }

    // Final resize attempt if still above 300KB
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(width * 0.6));
    smallCanvas.height = Math.max(1, Math.round(height * 0.6));
    const smallCtx = smallCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      const smallBlob = await new Promise<Blob | null>((resolve) =>
        smallCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.6),
      );
      if (smallBlob && smallBlob.size <= MAX_CLIENT_IMAGE_BYTES) {
        return smallBlob;
      }
    }

    throw new Error('ছবিটি ৩০০KB-এর নিচে নামানো যায়নি। অনুগ্রহ করে ছোট ছবি নিন।');
  } finally {
    bitmap.close();
  }
}
