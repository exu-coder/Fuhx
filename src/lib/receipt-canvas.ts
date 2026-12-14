import { loadCanvasFonts } from "@/lib/canvas-fonts";
export type ReceiptRow = [string, string];
export interface ReceiptData { title: string; ref: string; rows: ReceiptRow[]; total: string; status: string; date: string }

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
function hash(s: string) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).toUpperCase().padStart(8, "0"); }

const SANS = "Outfit, Rajdhani, sans-serif";
const DISPLAY = "Cinzel, Georgia, serif";

/** Ivory & champagne-gold luxury ticket receipt, rendered locally at 2x from data the user already sees. */
export async function renderReceipt(d: ReceiptData): Promise<Blob | null> {
  await loadCanvasFonts();
  try { await document.fonts?.ready; } catch { /* ignore */ }
  const S = 2, W = 900, rowsH = d.rows.length * 62, H = 680 + rowsH;
  const cv = document.createElement("canvas"); cv.width = W * S; cv.height = H * S;
  const c = cv.getContext("2d"); if (!c) return null;
  c.scale(S, S);
  const st = d.status.toLowerCase();
  const tone: [string, string] = st.includes("refund") ? ["#8c2f39", "#c9707a"] : st === "paid" || st.includes("complet") || st === "approved" ? ["#1f6b4a", "#5fbf8f"] : ["#a0661a", "#e3b05a"] as [string, string];
  const gold = c.createLinearGradient(0, 0, W, 0);
  gold.addColorStop(0, "#a77a2c"); gold.addColorStop(0.5, "#ecd08c"); gold.addColorStop(1, "#a77a2c");

  // backdrop
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#efe7d8"); bg.addColorStop(1, "#e4d8c2");
  c.fillStyle = bg; c.fillRect(0, 0, W, H);

  // ticket body with notches
  const x = 40, y = 40, w = W - 80, h = H - 80, notchY = 300;
  c.save();
  c.shadowColor = "rgba(60,40,10,.18)"; c.shadowBlur = 40; c.shadowOffsetY = 14;
  rr(c, x, y, w, h, 28); c.fillStyle = "#fcf8f0"; c.fill(); c.restore();
  c.save(); c.globalCompositeOperation = "destination-out";
  for (const cx of [x, x + w]) { c.beginPath(); c.arc(cx, notchY, 22, 0, Math.PI * 2); c.fill(); }
  c.restore();
  c.fillStyle = bg; for (const cx of [x, x + w]) { c.beginPath(); c.arc(cx, notchY, 22, 0, Math.PI * 2); c.fill(); }

  // micro grid
  c.save(); rr(c, x, y, w, h, 28); c.clip();
  c.strokeStyle = "rgba(167,122,44,.06)"; c.lineWidth = 1;
  for (let gx = x; gx < x + w; gx += 24) { c.beginPath(); c.moveTo(gx, y); c.lineTo(gx, y + h); c.stroke(); }
  for (let gy = y; gy < y + h; gy += 24) { c.beginPath(); c.moveTo(x, gy); c.lineTo(x + w, gy); c.stroke(); }
  // top gold sheen strip
  c.fillStyle = gold; c.fillRect(x, y, w, 8);
  c.restore();
  c.strokeStyle = "rgba(167,122,44,.45)"; c.lineWidth = 1.5; rr(c, x + 12, y + 12, w - 24, h - 24, 20); c.stroke();

  // header
  const logo = await loadImg("/favicon.png");
  if (logo) { c.save(); c.beginPath(); c.arc(W / 2, 112, 38, 0, Math.PI * 2); c.clip(); c.drawImage(logo, W / 2 - 38, 74, 76, 76); c.restore();
    c.strokeStyle = gold; c.lineWidth = 3; c.beginPath(); c.arc(W / 2, 112, 40, 0, Math.PI * 2); c.stroke(); }
  c.textAlign = "center"; c.fillStyle = "#2a1c08"; c.font = `700 44px ${DISPLAY}`; c.fillText("ARAFAT SHOP", W / 2, 200);
  c.fillStyle = "#a77a2c"; c.font = `600 15px ${SANS}`;
  const sub = d.title.toUpperCase().split("").join(String.fromCharCode(8202)); c.fillText(sub, W / 2, 230);
  c.fillStyle = "#7d6a4a"; c.font = `500 17px ${SANS}`; c.fillText(`${d.ref}   •   ${d.date}`, W / 2, 262);

  // perforation
  c.strokeStyle = "rgba(167,122,44,.5)"; c.lineWidth = 2; c.setLineDash([2, 10]); c.lineCap = "round";
  c.beginPath(); c.moveTo(x + 34, notchY); c.lineTo(x + w - 34, notchY); c.stroke(); c.setLineDash([]); c.lineCap = "butt";

  // rows
  let ry = notchY + 56;
  for (const [k, v] of d.rows) {
    c.textAlign = "left"; c.fillStyle = "#8a7656"; c.font = `500 20px ${SANS}`; c.fillText(k.toUpperCase(), 96, ry);
    c.textAlign = "right"; c.fillStyle = "#1e1405"; c.font = `600 23px ${SANS}`; c.fillText(v.slice(0, 38), W - 96, ry);
    c.strokeStyle = "rgba(167,122,44,.16)"; c.lineWidth = 1; c.beginPath(); c.moveTo(96, ry + 22); c.lineTo(W - 96, ry + 22); c.stroke();
    ry += 62;
  }

  // total
  ry += 8; const tg = c.createLinearGradient(80, 0, W - 80, 0);
  tg.addColorStop(0, "#2a1c08"); tg.addColorStop(1, "#4a3212");
  rr(c, 80, ry, W - 160, 96, 20); c.fillStyle = tg; c.fill();
  c.strokeStyle = gold; c.lineWidth = 2; rr(c, 86, ry + 6, W - 172, 84, 16); c.stroke();
  c.textAlign = "left"; c.fillStyle = "#ecd08c"; c.font = `600 16px ${SANS}`; c.fillText("TOTAL AMOUNT", 116, ry + 42);
  c.fillStyle = "rgba(236,208,140,.6)"; c.font = `500 14px ${SANS}`; c.fillText("Inclusive of all charges", 116, ry + 66);
  c.textAlign = "right"; c.fillStyle = gold; c.font = `700 40px ${DISPLAY}`; c.fillText(d.total, W - 116, ry + 62);

  // seal
  const sx = W - 170, sy = H - 140;
  c.save(); c.translate(sx, sy); c.rotate(-0.18);
  const sg = c.createRadialGradient(-12, -12, 6, 0, 0, 62); sg.addColorStop(0, tone[1]); sg.addColorStop(1, tone[0]);
  c.globalAlpha = 0.12; c.fillStyle = sg; c.beginPath(); c.arc(0, 0, 62, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  c.strokeStyle = tone[0]; c.lineWidth = 3.5; c.beginPath(); c.arc(0, 0, 62, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1.2; c.setLineDash([3, 4]); c.beginPath(); c.arc(0, 0, 52, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  c.fillStyle = tone[0]; c.textAlign = "center";
  c.font = `600 11px ${SANS}`; c.fillText("ARAFAT OFFICIAL", 0, -20);
  c.font = `700 19px ${SANS}`; c.fillText(d.status.toUpperCase().slice(0, 11), 0, 7);
  c.font = `600 11px ${SANS}`; c.fillText(st === "demo" ? "NOT A PAYMENT" : "VERIFIED", 0, 30);
  c.restore();

  // footer
  c.textAlign = "left"; c.fillStyle = "#8a7656"; c.font = `500 15px ${SANS}`;
  c.fillText("Thank you for shopping with ARAFAT SHOP", 96, H - 140);
  c.fillStyle = "#a77a2c"; c.font = `600 14px ${SANS}`; c.fillText(`SECURITY CODE  ARAFAT-${hash(d.ref + d.date + d.total)}`, 96, H - 112);
  c.fillStyle = "#a89676"; c.font = `500 14px ${SANS}`; c.fillText("example.com  ·  Digitally generated receipt", 96, H - 88);

  return new Promise((res) => cv.toBlob((b) => res(b), "image/png"));
}
