import { supabase } from "./supabase";
import { photoPaths } from "./catalogue";
import { FULL_PX, THUMB_PX, toWebp } from "./images";

const BUCKET = "product-images";
export type Photo = { id: string; path: string; thumb_path: string; sort_order: number };

/** Short-lived signed links for private photos (1 hour). */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error || !data) return {};
  return Object.fromEntries(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

/** Resize on the phone, upload full + thumbnail, then record the photo. Cleans up files if recording fails. */
export async function addPhoto(businessId: string, productId: string, file: File, sortOrder: number) {
  const full = await toWebp(file, FULL_PX, 0.9);
  const thumb = await toWebp(file, THUMB_PX, 0.8);
  const paths = photoPaths(businessId, productId, crypto.randomUUID());
  const store = supabase.storage.from(BUCKET);
  const opts = { contentType: "image/webp", upsert: false };
  const up1 = await store.upload(paths.path, full.blob, opts);
  if (up1.error) throw new Error("Photo upload failed. Please try again.");
  const up2 = await store.upload(paths.thumb_path, thumb.blob, opts);
  if (up2.error) {
    await store.remove([paths.path]);
    throw new Error("Photo upload failed. Please try again.");
  }
  const { error } = await supabase.from("product_images").insert({
    business_id: businessId, product_id: productId, ...paths,
    width: full.width, height: full.height, bytes: full.blob.size, sort_order: sortOrder,
  });
  if (error) {
    await store.remove([paths.path, paths.thumb_path]);
    throw new Error("Photo could not be saved. Please try again.");
  }
}

/** Remove files first (the storage rules need the product to still exist), then the photo records. */
export async function removePhotos(photos: Photo[]) {
  if (!photos.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(photos.flatMap((p) => [p.path, p.thumb_path]));
  if (error) throw new Error("Photos could not be removed. Nothing was deleted.");
  const { error: rowError } = await supabase.from("product_images").delete().in("id", photos.map((p) => p.id));
  if (rowError) throw new Error("Photo files were removed but their records were not. Please try again.");
}
