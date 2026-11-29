// Photos are only resized and re-encoded on the phone — never retouched — so the jewellery stays authentic.
export const FULL_PX = 2048;
export const THUMB_PX = 480;
export const MAX_BYTES = 3 * 1024 * 1024; // matches the storage bucket limit

/** Scale down to fit within max×max, keeping the aspect ratio. Never enlarges. */
export function fitWithin(width: number, height: number, max: number) {
  if (width <= max && height <= max) return { width, height };
  const scale = max / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function toWebp(file: Blob, max: number, quality: number) {
  const bitmap = await createImageBitmap(file); // applies the photo's EXIF orientation
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot prepare photos.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", quality));
  if (!blob || blob.type !== "image/webp") throw new Error("This browser cannot save WebP photos. Please use Chrome.");
  if (blob.size > MAX_BYTES) throw new Error("This photo is still larger than 3 MB after resizing.");
  return { blob, width, height };
}
