export async function processMedia(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 300;
  const ratio = Math.min(max / bitmap.width, max / bitmap.height, 1);
  const w = Math.max(1, Math.round(bitmap.width * ratio));
  const h = Math.max(1, Math.round(bitmap.height * ratio));
  
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to get canvas context");
  
  ctx.drawImage(bitmap, 0, 0, w, h);
  
  const dataUrl = canvas.toDataURL("image/jpeg", 0.4);
  return dataUrl.split(",")[1] ?? "";
}

export function chunkString(s: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += size) {
    out.push(s.slice(i, i + size));
  }
  return out;
}
