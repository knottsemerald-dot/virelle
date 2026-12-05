/**
 * One picture for a pigeon to carry. The phone draws the chosen photo onto a
 * small canvas first, so what leaves the phone is already modest in size and is
 * only pixels: nothing the camera tucked inside the file comes along. The house
 * redraws it again before the bird flies.
 */
export type BirdPicture = { type: string; data: string };

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export function pictureFromDataUrl(url: string): BirdPicture | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  return match ? { type: match[1], data: match[2] } : null;
}

const CANT = 'That picture could not be opened. Try a different one.';
/** Draws a chosen image file small enough to send. Throws a plain message if it cannot. */
export async function pictureForBird(file: File, max = 1600): Promise<BirdPicture & { preview: string }> {
  if (!file.type.startsWith('image/')) throw new Error('Pick a picture.');
  const source = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(CANT));
      img.src = source;
    });
    const size = fitWithin(image.naturalWidth, image.naturalHeight, max);
    const canvas = document.createElement('canvas');
    canvas.width = size.width; canvas.height = size.height;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error(CANT);
    pen.drawImage(image, 0, 0, size.width, size.height);
    const preview = canvas.toDataURL('image/jpeg', 0.85);
    const picture = pictureFromDataUrl(preview);
    if (!picture) throw new Error(CANT);
    return { ...picture, preview };
  } finally { URL.revokeObjectURL(source); }
}
