// HEIC с iPhone → JPEG. Сначала аппаратный декодер браузера (Chrome: ~0.5 с),
// если его нет (Edge без кодека HEVC, Firefox) — медленный WASM heic-to (~10 с).
// Обе библиотеки грузятся только когда пришёл HEIC.

// Обрезка отдаёт максимум 1200px, 2400 оставляет запас на приближение
const MAX_SIDE = 2400;

export const isHeicFile = (file: File) =>
  /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);

export default async function heicToJpeg(file: File): Promise<Blob> {
  try {
    const { decodeHeic } = await import("@su-engineering/heic");
    const decoded = await decodeHeic(file, { maxDimension: MAX_SIDE });
    try {
      const canvas = document.createElement("canvas");
      canvas.width = decoded.width;
      canvas.height = decoded.height;
      canvas.getContext("2d")!.drawImage(decoded.image, 0, 0);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
      if (blob) return blob;
    } finally {
      decoded.image.close();
    }
  } catch {
    // нет аппаратного декодера — идём в запасной вариант
  }
  const { heicTo } = await import("heic-to");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
}
