/** Real-image check via file signature (magic bytes). */
export async function isRealImage(file: File) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const at = (o: number, sig: number[]) => sig.every((v, i) => b[o + i] === v);
  return at(0, [0xff, 0xd8, 0xff]) || at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    || (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) || at(0, [0x47, 0x49, 0x46, 0x38]);
}
/** Center-crop to a 256px JPEG data URL (accepted by set_my_avatar). */
export function shrinkAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = 256, c = document.createElement("canvas"); c.width = s; c.height = s;
      const m = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
      URL.revokeObjectURL(img.src); let q = 0.82, u = c.toDataURL("image/jpeg", q); while (u.length > 58000 && q > 0.3) { q -= 0.1; u = c.toDataURL("image/jpeg", q); } resolve(u);
    };
    img.onerror = reject; img.src = URL.createObjectURL(file);
  });
}
