// Shrinks a picture taken from a phone/camera to a small JPEG so it stays light in the database.
export async function fileToJpegDataUrl(file: File, maxSide = 480): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Yeh photo khul nahi paayi."));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Photo process nahi ho paayi.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let quality = 0.82;
    let out = canvas.toDataURL("image/jpeg", quality);
    while (out.length > 600 * 1024 && quality > 0.4) {
      quality -= 0.1;
      out = canvas.toDataURL("image/jpeg", quality);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function normName(s: string): string {
  return s.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}
