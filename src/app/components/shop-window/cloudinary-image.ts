/**
 * Asks Cloudinary for a smaller, optimised copy of an image by adding a
 * transformation right after "/upload/" in its URL:
 *   f_auto  = best format for the browser (WebP, AVIF...)
 *   q_auto  = automatic compression quality
 *   w_<n>   = width in pixels
 *
 * The database keeps the plain URL. This helper builds the sized versions when pages need them.
 * A URL that isn't a Cloudinary upload link is returned unchanged.
 */
export function cloudinaryUrl(url: string, width: number): string {
  const marker = '/upload/';
  const at = url.indexOf(marker);
  if (at === -1) {
    return url;
  }
  const cut = at + marker.length;
  return `${url.slice(0, cut)}f_auto,q_auto,w_${width}/${url.slice(cut)}`;
}
