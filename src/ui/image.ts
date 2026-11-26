// Downscales a pasted or dropped screenshot before it goes anywhere (blueprint section 14, performance).

export interface PreparedImage { mimeType: 'image/jpeg'; base64: string; dataUrl: string }

export async function prepareImage(file: Blob, maxSide = 1280): Promise<PreparedImage> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot read images.');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return { mimeType: 'image/jpeg', base64: dataUrl.split(',')[1] ?? '', dataUrl };
}

export const isImageFile = (f: { type: string }) => f.type === 'image/png' || f.type === 'image/jpeg';
