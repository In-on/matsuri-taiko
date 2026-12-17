// 夜の神社の舞台：鳥居・拝殿・夜桜・金の雲・青海波・石灯籠・木の床。
// 動かない部分は一度だけ画像に描いておき（cache）、毎フレームは提灯のゆれ・灯りのまたたき・花びらだけを描く。
// 座標はゲームと同じ 1280×720 の仮想座標。L/R/T/B は横長・縦長の画面ではみ出す部分も含めた描画範囲。
import { VW, VH, TAU, rand, lerp, rr } from './engine.js';

const FONT_BRUSH = '"Yuji Syuku", serif';
export const HORIZON = 470;

// ---------------------------------------------------------------- 小さな部品
export function petalPath(c, s) {
  c.beginPath();
  c.moveTo(0, -s * 0.62);
  c.lineTo(s * 0.26, -s);
  c.bezierCurveTo(s * 0.95, -s * 0.72, s * 0.72, s * 0.5, 0, s);
  c.bezierCurveTo(-s * 0.72, s * 0.5, -s * 0.95, -s * 0.72, -s * 0.26, -s);
  c.closePath();
}

/** 桜の花（5枚の花びら） */
export function flower(c, x, y, r, { fill = '#ffc4d6', center = '#ff7aa2', alpha = 1, rot = 0 } = {}) {
  c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha *= alpha;
  c.fillStyle = fill;
  for (let i = 0; i < 5; i++) { c.save(); c.rotate((i / 5) * TAU); c.translate(0, -r * 0.55); petalPath(c, r * 0.5); c.fill(); c.restore(); }
  c.fillStyle = center; c.beginPath(); c.arc(0, 0, r * 0.18, 0, TAU); c.fill();
  c.restore();
}

function goldGrad(c, x0, y0, x1, y1) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fff1b0'); g.addColorStop(0.35, '#e8b64a'); g.addColorStop(0.6, '#b27a1c'); g.addColorStop(1, '#f4d27a');
  return g;
}

/** 金の雲（すやり霞）：角の丸い帯をずらして重ねる */
export function goldCloud(c, x, y, w, h, flip = false) {
  c.save(); c.translate(x, y); if (flip) c.scale(-1, 1);
  const bands = [[0, 0, w, h], [w * 0.18, h * 1.05, w * 0.7, h * 0.9], [-w * 0.12, -h * 1.0, w * 0.55, h * 0.85]];
  for (const [bx, by, bw, bh] of bands) {
    rr(c, bx, by, bw, bh, bh / 2);
    c.fillStyle = goldGrad(c, bx, by, bx + bw * 0.3, by + bh * 2.5); c.fill();
    c.strokeStyle = 'rgba(110,60,10,.7)'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = 'rgba(255,250,210,.55)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(bx + bh * 0.6, by + bh * 0.3); c.lineTo(bx + bw - bh * 0.6, by + bh * 0.3); c.stroke();
    // 端の渦
    c.strokeStyle = 'rgba(120,70,15,.6)'; c.lineWidth = 2;
    c.beginPath(); c.arc(bx + bh * 0.5, by + bh * 0.5, bh * 0.28, Math.PI * 0.2, Math.PI * 1.7); c.stroke();
  }
  c.restore();
}

/** 青海波（金の線） */
export function seigaiha(c, x0, y0, w, h, r, alpha = 0.7) {
  c.save();
  c.beginPath(); c.rect(x0, y0, w, h); c.clip();
  c.globalAlpha = alpha;
  for (let row = 0, y = y0 + h + r; y > y0 - r; row++, y -= r * 0.5) {
    for (let x = x0 - r + (row % 2) * r; x < x0 + w + r; x += r * 2) {
      c.fillStyle = '#1a0e24';
      c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.fill();
      for (let k = 1; k <= 4; k++) {
        c.strokeStyle = k % 2 ? '#e8b64a' : '#8a5a18'; c.lineWidth = k === 1 ? 2.2 : 1.4;
        c.beginPath(); c.arc(x, y, r * (1 - (k - 1) * 0.24), Math.PI, 0); c.stroke();
      }
    }
  }
  c.restore();
}

function stoneLantern(c, x, y, s) {
  const stone = c.createLinearGradient(x - 30 * s, 0, x + 30 * s, 0);
  stone.addColorStop(0, '#2a2430'); stone.addColorStop(0.5, '#4a4250'); stone.addColorStop(1, '#221c28');
  c.fillStyle = stone;
  c.fillRect(x - 22 * s, y - 20 * s, 44 * s, 20 * s);                       // 台
  c.fillRect(x - 8 * s, y - 70 * s, 16 * s, 50 * s);                         // 竿
  c.fillRect(x - 24 * s, y - 82 * s, 48 * s, 12 * s);                        // 中台
  c.fillStyle = '#ffcf7a'; c.fillRect(x - 15 * s, y - 116 * s, 30 * s, 34 * s);   // 火袋（灯り）
  c.fillStyle = stone;
  c.fillRect(x - 18 * s, y - 116 * s, 5 * s, 34 * s); c.fillRect(x + 13 * s, y - 116 * s, 5 * s, 34 * s);
  c.fillRect(x - 3 * s, y - 116 * s, 6 * s, 34 * s);
  c.beginPath(); c.moveTo(x - 38 * s, y - 112 * s); c.quadraticCurveTo(x, y - 150 * s, x + 38 * s, y - 112 * s); c.lineTo(x + 30 * s, y - 120 * s); c.lineTo(x - 30 * s, y - 120 * s); c.closePath(); c.fill();
  c.beginPath(); c.arc(x, y - 140 * s, 7 * s, 0, TAU); c.fill();
}

// ---------------------------------------------------------------- 背景（一度だけ描く）
function paintBackground(c, L, T, R, B) {
  const W = R - L;
  // 夜空
  const sky = c.createLinearGradient(0, T, 0, HORIZON);
  sky.addColorStop(0, '#0a0a26'); sky.addColorStop(0.55, '#241a4a'); sky.addColorStop(1, '#5a2a52');
  c.fillStyle = sky; c.fillRect(L, T, W, B - T);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) {
    const x = L + rnd() * W, y = T + rnd() * (HORIZON - 120 - T), r = rnd() * 1.3 + 0.3;
    c.globalAlpha = 0.3 + rnd() * 0.6; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
  // 月のにじみ
  const mg = c.createRadialGradient(VW * 0.72, 120, 10, VW * 0.72, 120, 260);
  mg.addColorStop(0, 'rgba(255,230,200,.25)'); mg.addColorStop(1, 'rgba(255,200,160,0)');
  c.fillStyle = mg; c.fillRect(L, T, W, 500);
  // 遠くの山
  c.fillStyle = '#1c1434';
  c.beginPath(); c.moveTo(L, HORIZON - 40);
  for (let x = L; x <= R + 40; x += 40) c.lineTo(x, HORIZON - 70 - Math.sin(x * 0.006) * 40 - Math.sin(x * 0.017) * 14);
  c.lineTo(R, HORIZON); c.lineTo(L, HORIZON); c.fill();

  // 拝殿（奥の社）
  const hx = VW / 2;
  c.fillStyle = '#1a1022';
  c.fillRect(hx - 260, 270, 520, 200);
  // 屋根（反りのある入母屋）
  const roof = c.createLinearGradient(0, 170, 0, 290);
  roof.addColorStop(0, '#2c2036'); roof.addColorStop(1, '#120a18');
  c.fillStyle = roof;
  c.beginPath(); c.moveTo(hx - 380, 290); c.quadraticCurveTo(hx - 300, 270, hx - 200, 210); c.lineTo(hx - 120, 170); c.lineTo(hx + 120, 170); c.lineTo(hx + 200, 210);
  c.quadraticCurveTo(hx + 300, 270, hx + 380, 290); c.lineTo(hx + 330, 298); c.lineTo(hx - 330, 298); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,180,100,.25)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(hx - 380, 290); c.quadraticCurveTo(hx - 300, 270, hx - 200, 210); c.lineTo(hx - 120, 170); c.lineTo(hx + 120, 170); c.lineTo(hx + 200, 210); c.quadraticCurveTo(hx + 300, 270, hx + 380, 290); c.stroke();
  // 格子窓の灯り
  for (let i = -3; i <= 3; i++) {
    const wx = hx + i * 70;
    const wg = c.createLinearGradient(0, 320, 0, 430);
    wg.addColorStop(0, 'rgba(255,170,80,.55)'); wg.addColorStop(1, 'rgba(255,120,40,.15)');
    c.fillStyle = wg; c.fillRect(wx - 26, 320, 52, 110);
    c.strokeStyle = 'rgba(30,14,10,.8)'; c.lineWidth = 2;
    for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(wx - 26 + k * 13, 320); c.lineTo(wx - 26 + k * 13, 430); c.stroke(); }
    for (let k = 1; k < 6; k++) { c.beginPath(); c.moveTo(wx - 26, 320 + k * 18); c.lineTo(wx + 26, 320 + k * 18); c.stroke(); }
  }

  // 鳥居
  const tor = c.createLinearGradient(0, 0, 0, HORIZON);
  tor.addColorStop(0, '#a8321e'); tor.addColorStop(1, '#5a160c');
  const px = [hx - 250, hx + 250];
  for (const x of px) {
    c.fillStyle = tor; c.beginPath(); c.moveTo(x - 20, 140); c.lineTo(x + 20, 140); c.lineTo(x + 26, HORIZON + 30); c.lineTo(x - 26, HORIZON + 30); c.closePath(); c.fill();
    c.fillStyle = '#1a0e0a'; c.fillRect(x - 30, HORIZON + 10, 60, 24);
    c.fillStyle = 'rgba(255,200,140,.18)'; c.fillRect(x - 16, 140, 7, HORIZON - 120);
  }
  c.fillStyle = tor; c.fillRect(hx - 330, 196, 660, 22);                // 貫
  c.fillStyle = '#5a160c'; c.fillRect(hx - 22, 150, 44, 50);             // 額束
  c.fillStyle = tor;
  c.beginPath(); c.moveTo(hx - 400, 112); c.quadraticCurveTo(hx, 140, hx + 400, 112); c.lineTo(hx + 380, 146); c.quadraticCurveTo(hx, 168, hx - 380, 146); c.closePath(); c.fill();   // 島木
  c.fillStyle = '#140a0a';
  c.beginPath(); c.moveTo(hx - 420, 96); c.quadraticCurveTo(hx, 128, hx + 420, 96); c.lineTo(hx + 404, 116); c.quadraticCurveTo(hx, 144, hx - 404, 116); c.closePath(); c.fill();  // 笠木
  // しめ縄
  c.strokeStyle = '#c9a86a'; c.lineWidth = 9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(hx - 230, 226); c.quadraticCurveTo(hx, 262, hx + 230, 226); c.stroke();
  c.strokeStyle = 'rgba(90,60,20,.6)'; c.lineWidth = 2;
  for (let i = 0; i < 30; i++) { const u = i / 29, x = lerp(hx - 230, hx + 230, u), y = 226 + Math.sin(u * Math.PI) * 18; c.beginPath(); c.moveTo(x - 5, y - 5); c.lineTo(x + 5, y + 5); c.stroke(); }
  c.fillStyle = '#f4efe2';
  for (const u of [0.2, 0.4, 0.6, 0.8]) {
    const x = lerp(hx - 230, hx + 230, u), y = 230 + Math.sin(u * Math.PI) * 18;
    c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 6, y); c.lineTo(x + 2, y + 12); c.lineTo(x + 8, y + 12); c.lineTo(x + 2, y + 26); c.lineTo(x + 8, y + 26); c.lineTo(x - 2, y + 42); c.lineTo(x - 4, y + 28); c.lineTo(x - 8, y + 28); c.lineTo(x - 2, y + 14); c.lineTo(x - 8, y + 14); c.closePath(); c.fill();
  }

  // 夜桜（左右）
  const tree = (bx, dir) => {
    c.strokeStyle = '#1e1016'; c.lineCap = 'round';
    c.lineWidth = 34; c.beginPath(); c.moveTo(bx, HORIZON + 40); c.quadraticCurveTo(bx + dir * 20, 320, bx + dir * 80, 220); c.stroke();
    c.lineWidth = 16;
    for (const [ex, ey] of [[140, 150], [220, 260], [40, 130], [260, 180]]) { c.beginPath(); c.moveTo(bx + dir * 40, 300); c.quadraticCurveTo(bx + dir * ex * 0.5, ey + 60, bx + dir * ex, ey); c.stroke(); }
    let s2 = Math.abs(bx) * 13 + 5; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) {
      const a = r2() * TAU, d = Math.sqrt(r2());
      const x = bx + dir * (110 + Math.cos(a) * 190 * d), y = 210 + Math.sin(a) * 120 * d, r = 22 + r2() * 30;
      const gl = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r);
      const light = 0.55 + r2() * 0.35;
      gl.addColorStop(0, `rgba(255,${Math.round(205 + 30 * light)},${Math.round(225 + 20 * light)},${0.55 * light + 0.2})`);
      gl.addColorStop(0.6, `rgba(232,120,170,${0.35 * light + 0.1})`); gl.addColorStop(1, 'rgba(120,40,90,0)');
      c.fillStyle = gl; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    for (let i = 0; i < 40; i++) {
      const a = r2() * TAU, d = Math.sqrt(r2());
      flower(c, bx + dir * (110 + Math.cos(a) * 180 * d), 210 + Math.sin(a) * 110 * d, 7 + r2() * 6, { alpha: 0.75, rot: r2() * TAU });
    }
  };
  tree(L + 70, 1); tree(R - 70, -1);

  // 欄干と木の床
  const deck = c.createLinearGradient(0, HORIZON + 40, 0, B);
  deck.addColorStop(0, '#3a2018'); deck.addColorStop(1, '#140a0c');
  c.fillStyle = deck; c.fillRect(L, HORIZON + 40, W, B - HORIZON - 40);
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2;
  for (let i = -14; i <= 14; i++) { c.beginPath(); c.moveTo(VW / 2 + i * 26, HORIZON + 40); c.lineTo(VW / 2 + i * 150, B); c.stroke(); }
  for (let y = HORIZON + 60, k = 1; y < B; y += 14 * k, k *= 1.25) { c.strokeStyle = 'rgba(255,180,120,.06)'; c.beginPath(); c.moveTo(L, y); c.lineTo(R, y); c.stroke(); }
  // 床に映る灯り
  for (const x of [VW / 2 - 250, VW / 2 + 250, VW / 2]) {
    const rg = c.createLinearGradient(0, HORIZON + 50, 0, B);
    rg.addColorStop(0, 'rgba(255,160,70,.32)'); rg.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = rg; c.fillRect(x - 40, HORIZON + 50, 80, B - HORIZON - 50);
  }
  // 欄干
  const rail = c.createLinearGradient(0, HORIZON, 0, HORIZON + 50);
  rail.addColorStop(0, '#6a2a18'); rail.addColorStop(1, '#2a0e08');
  c.fillStyle = rail; c.fillRect(L, HORIZON + 2, W, 12); c.fillRect(L, HORIZON + 30, W, 10);
  for (let x = Math.floor(L / 80) * 80; x < R; x += 80) { c.fillRect(x - 6, HORIZON - 6, 12, 48); c.fillStyle = '#c9a050'; c.fillRect(x - 7, HORIZON - 10, 14, 6); c.fillStyle = rail; }
  c.fillStyle = 'rgba(255,190,120,.25)'; c.fillRect(L, HORIZON + 2, W, 2);
  // 石灯籠
  for (const x of stoneXs(L, R)) stoneLantern(c, x, HORIZON + 44, 0.9);

  // 金の雲と青海波（四隅）
  seigaiha(c, L, B - 70, 300, 70, 34);
  seigaiha(c, R - 300, B - 70, 300, 70, 34);
  seigaiha(c, R - 260, T, 260, 70, 30, 0.55);
  goldCloud(c, L - 30, 34, 230, 24);
  goldCloud(c, L - 10, 232, 150, 18);
  goldCloud(c, R + 30, 30, 250, 24, true);
  goldCloud(c, R + 10, 232, 150, 18, true);
  goldCloud(c, L - 20, B - 120, 200, 22);
  goldCloud(c, R + 20, B - 120, 210, 22, true);
}

function stoneXs(L, R) { return [L + 60, VW / 2 - 340, VW / 2 + 340, R - 60]; }

// ---------------------------------------------------------------- 毎フレーム描く部分
export class Scene {
  constructor() {
    this.cache = null; this.key = '';
    this.petals = Array.from({ length: 46 }, () => this._petal(true));
  }

  _petal(anywhere = false) {
    return { x: rand(-200, VW + 200), y: anywhere ? rand(-50, VH) : rand(-80, -20), s: rand(5, 11), vx: rand(-30, 30), vy: rand(30, 70),
      rot: rand(0, TAU), vr: rand(-2, 2), flip: rand(0, TAU), vf: rand(2, 5), col: Math.random() < 0.3 ? '#ffe0ea' : Math.random() < 0.5 ? '#ffb3cb' : '#ff94b8' };
  }

  /** 舞い散る花びらを増やす（演出用） */
  gust(n = 30, x = VW / 2, y = VH / 2) {
    for (let i = 0; i < n; i++) {
      const p = this._petal(); const a = rand(0, TAU), sp = rand(150, 520);
      p.x = x; p.y = y; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.burst = 1; p.life = rand(1.4, 2.4);
      this.petals.push(p);
    }
  }

  update(dt, wind = 1) {
    for (const p of this.petals) {
      if (p.burst) { p.vx *= Math.exp(-2.2 * dt); p.vy = p.vy * Math.exp(-2.2 * dt) + 40 * dt; p.life -= dt; }
      else { p.vx += Math.sin(p.flip * 0.3) * 6 * dt; }
      p.x += (p.vx + (p.burst ? 0 : 25 * wind)) * dt; p.y += p.vy * dt * (p.burst ? 1 : wind);
      p.rot += p.vr * dt; p.flip += p.vf * dt;
    }
    this.petals = this.petals.filter((p) => (p.burst ? p.life > 0 : true));
    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i];
      if (!p.burst && (p.y > VH + 40 || p.x > VW + 260)) this.petals[i] = this._petal();
    }
  }

  drawBackground(c, L, T, R, B, pxScale) {
    const key = [L, T, R, B, pxScale].map((v) => Math.round(v * 100)).join(',');
    if (key !== this.key) {
      this.key = key;
      const cv = this.cache || document.createElement('canvas');
      cv.width = Math.max(1, Math.round((R - L) * pxScale)); cv.height = Math.max(1, Math.round((B - T) * pxScale));
      const x = cv.getContext('2d');
      x.setTransform(pxScale, 0, 0, pxScale, -L * pxScale, -T * pxScale);
      paintBackground(x, L, T, R, B);
      this.cache = cv;
    }
    c.drawImage(this.cache, L, T, R - L, B - T);
  }

  /** 灯り（石灯籠・床の映り込み）と提灯の列。beat = 拍の光り具合 0〜1、hot = お祭りモード */
  drawLights(c, L, R, t, beat = 0, hot = 0) {
    c.globalCompositeOperation = 'lighter';
    for (const x of stoneXs(L, R)) {
      const f = 0.75 + Math.sin(t * 9 + x) * 0.08 + Math.sin(t * 23 + x * 2) * 0.05;
      const g = c.createRadialGradient(x, HORIZON - 52, 4, x, HORIZON - 52, 110);
      g.addColorStop(0, `rgba(255,200,110,${0.55 * f})`); g.addColorStop(1, 'rgba(255,140,50,0)');
      c.fillStyle = g; c.fillRect(x - 110, HORIZON - 162, 220, 220);
    }
    if (hot > 0) {
      const g = c.createRadialGradient(VW / 2, 360, 40, VW / 2, 360, 620);
      g.addColorStop(0, `rgba(255,200,80,${0.22 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
      c.fillStyle = g; c.fillRect(L, 0, R - L, VH);
    }
    c.globalCompositeOperation = 'source-over';
    // 提灯の列（しめ縄から下がる）
    const n = 12, span = (R - L) - 40;
    c.strokeStyle = 'rgba(20,10,8,.9)'; c.lineWidth = 2;
    c.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30; c.lineTo(L + 20 + u * span, 74 + Math.sin(u * Math.PI) * 26); } c.stroke();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = L + 20 + u * span, y = 78 + Math.sin(u * Math.PI) * 26;
      if (Math.abs(x - VW / 2) < 60) continue;
      lantern(c, x, y, 1, t, i, beat, hot);
    }
  }

  drawPetals(c) {
    for (const p of this.petals) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.flip) * 0.8 + 0.2 * Math.sign(Math.cos(p.flip) || 1));
      c.fillStyle = p.col; c.globalAlpha = p.burst ? Math.min(1, p.life) : 0.9;
      petalPath(c, p.s); c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
  }
}

/** 提灯（ちょうちん）：ゆれながら灯る */
export function lantern(c, x, y, s, t, i, beat = 0, hot = 0) {
  const sw = Math.sin(t * 1.4 + i * 1.7) * 0.07;
  const f = 0.85 + Math.sin(t * 7 + i * 3) * 0.06 + beat * 0.25 + hot * 0.2;
  c.save(); c.translate(x, y); c.rotate(sw); c.scale(s, s);
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(0, 44, 4, 0, 44, 95);
  g.addColorStop(0, `rgba(255,170,80,${0.5 * f})`); g.addColorStop(1, 'rgba(255,110,40,0)');
  c.fillStyle = g; c.fillRect(-95, -51, 190, 190);
  c.globalCompositeOperation = 'source-over';
  c.strokeStyle = '#1a0c08'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 10); c.stroke();
  c.fillStyle = '#1e100c'; rr(c, -14, 8, 28, 8, 3); c.fill(); rr(c, -14, 78, 28, 8, 3); c.fill();
  const body = c.createRadialGradient(-8, 36, 3, 0, 46, 36);
  body.addColorStop(0, `rgba(255,${Math.round(236 + f * 10)},190,1)`); body.addColorStop(0.45, '#ffa040'); body.addColorStop(1, '#b8380e');
  c.fillStyle = body; c.beginPath(); c.ellipse(0, 47, 25, 33, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(120,30,0,.35)'; c.lineWidth = 1.2;
  for (let k = -3; k <= 3; k++) { c.beginPath(); c.ellipse(0, 47 + k * 9, 25 * Math.cos(k * 0.32), 3, 0, 0, TAU); c.stroke(); }
  c.fillStyle = 'rgba(140,20,10,.75)'; c.font = `22px ${FONT_BRUSH}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('祭', 0, 48);
  c.fillStyle = '#c9a050'; c.beginPath(); c.moveTo(-3, 86); c.lineTo(3, 86); c.lineTo(2, 100); c.lineTo(-2, 100); c.fill();
  c.restore();
}

