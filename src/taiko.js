// 祭り太鼓：祭囃子に合わせて、左右から流れてくる印が太鼓のふちの輪に重なった瞬間にたたく。
// 左から来る印は画面の左側、右から来る印は右側をタップ。金色の「両」は左右いっしょに。
// 連続で当てるほど点数が上がり、ゲージがたまると「お祭りモード」で点数 2 倍。
import { VW, VH, TAU, clamp, lerp, rand, pick, rr, text, FONT_BRUSH, FONT_POP, easeOutCubic } from './engine.js';
import { PHRASES, EIGHTH, hz } from './audio.js';

// 1小節 = 8分音符 8 つ。L = 左、R = 右、B = 両方、. = なし
const CHARTS = {
  easy: [
    'L.......', 'R.......', 'L...R...', 'B.......',
    'L...L...', 'R...R...', 'L...R...', 'B.......',
    'L.R.....', 'R.L.....', 'L...R...', 'B...B...',
    'L.R.L...', 'R.L.R...', 'L...R...', 'B.......',
  ],
  normal: [
    'L...R...', 'L...R...', 'L.L.R...', 'B.......',
    'L.R.L.R.', 'L.R.L.R.', 'L.R.LLR.', 'B...B...',
    'LLR.LLR.', 'L.RRL.R.', 'LRLRL...', 'B.B.B...',
    'L.R.LRLR', 'L.RLR.L.', 'LLR.RRL.', 'B...LRLR',
    'LRLRLRL.', 'L.R.B.B.', 'LLRRLRB.', 'B.LRB...',
    'LRLRLLRR', 'LRLRLRLR', 'B.B.LRLR', 'B.......',
  ],
  hard: [
    'L.R.LRLR', 'L.R.LRLR', 'LLRRLRLR', 'B...B...',
    'LRLRLRLR', 'LLRRLLRR', 'LRRLRLLR', 'B.B.B.B.',
    'LLR.LLR.', 'RRL.RRL.', 'LRLRLRB.', 'B.LRB.LR',
    'LRLLRLRR', 'LRLRLLRR', 'B.LRLRB.', 'BBB.....',
    'LRLRLRLR', 'RLRLRLRL', 'LLRRLLRR', 'B.B.LRLR',
    'LRL.RLR.', 'LLRLRRLR', 'LRLRB.B.', 'B.LRLRLR',
    'LRLRLLRR', 'LRLRLRLR', 'B.B.LRLR', 'LLRRLLRR',
    'LRLRLRLR', 'B.LRB.LR', 'BLRBLRB.', 'B.......',
  ],
};
const SONGS = { easy: ['A', 'B', 'A', 'C'], normal: ['A', 'B', 'A', 'C', 'A', 'B'], hard: ['A', 'B', 'A', 'C', 'A', 'B', 'A', 'C'] };
const LEAD = 2.0;            // 曲が始まるまで
const JUDGE = { great: 0.06, ok: 0.12 };
const CY = 400, DR = 120;
const JL = VW / 2 - DR - 50, JR = VW / 2 + DR + 50;

const PRIZES = {
  easy: [['特賞', 'お祭りのお面', '🎭'], ['1等', '風鈴', '🎐'], ['2等', '鈴のキーホルダー', '🔔'], ['3等', 'わたあめ', '🍥'], ['参加賞', 'ラムネ菓子', '🍭']],
  normal: [['特賞', '本物のばち', '🥁'], ['1等', '祭りはっぴ', '🎽'], ['2等', 'お祭りうちわ', '🏮'], ['3等', '鈴のキーホルダー', '🔔'], ['参加賞', 'ラムネ菓子', '🍭']],
  hard: [['特賞', '金のばち', '🏆'], ['1等', '名人のはちまき', '🎌'], ['2等', '本物のばち', '🥁'], ['3等', '祭りはっぴ', '🎽'], ['参加賞', 'ラムネ菓子', '🍭']],
};
const NAMES = { easy: 'かんたん', normal: 'ふつう', hard: 'むずかしい' };
const SPEEDS = { easy: 300, normal: 360, hard: 450 };

function makeLevel(key) {
  const chart = CHARTS[key];
  const notes = [];
  chart.forEach((bar, b) => [...bar].forEach((ch, i) => { if (ch !== '.') notes.push({ t: LEAD + (b * 8 + i) * EIGHTH, s: ch }); }));
  // 全部「良」でつないだときの点数（ランクの基準）
  const max = notes.reduce((sum, n, i) => sum + 300 * (1 + Math.min(i, 50) / 50) * (n.s === 'B' ? 1.5 : 1), 0);
  const L = { key, notes, bars: chart.length, song: SONGS[key], speed: SPEEDS[key], end: LEAD + chart.length * 8 * EIGHTH, max };
  const cut = [0.95, 0.75, 0.5, 0.25, 0];
  return {
    id: 'taiko-' + key, title: `祭り太鼓（${NAMES[key]}）`, level: NAMES[key], notes: notes.length,
    how: ['祭囃子に合わせて、流れてくる印が太鼓の横の輪に重なった瞬間にたたこう。', '左から来る印は画面の左側、右から来る印は右側をタップ。',
      '金色の「両」は、左右いっしょにたたく。', '続けて当てるほど点が上がる。ゲージがたまると「お祭りモード」で点数2倍！'],
    controls: { touch: '画面の左半分＝左、右半分＝右をタップ（両手で！）', mouse: 'F キー＝左、J キー＝右（クリックでも可：画面の左右）' },
    ranks: PRIZES[key].map(([rank, name, icon], i) => ({ min: Math.round(max * cut[i]), rank, name, icon })),
    create(g) { return new Taiko(g, L); },
  };
}

export const LEVELS = ['easy', 'normal', 'hard'].map(makeLevel);
export default LEVELS[1];

class Taiko {
  constructor(g, L) {
    this.g = g; this.L = L;
    this.notes = this.L.notes.map((n) => ({ ...n, done: false, hitL: false, hitR: false }));
    this.combo = 0; this.maxCombo = 0;
    this.counts = { great: 0, ok: 0, miss: 0 };
    this.gauge = 0; this.fever = 0;
    this.started = false;
    this.drumHit = { L: 0, R: 0 };
    this.judgeTxt = null;
    this.crowd = Array.from({ length: 22 }, (_, i) => ({ x: (i / 21) * (VW + 200) - 100, h: rand(90, 140), ph: rand(0, TAU), j: 0 }));
    this.lanterns = Array.from({ length: 14 }, (_, i) => ({ x: (i / 13) * (VW + 160) - 80, y: 70 + Math.sin(i * 0.9) * 12 }));
  }

  start() {
    const a = this.g.audio, ctx = a.ctx;
    this.useAudio = !!ctx && ctx.state === 'running';
    this.t0p = performance.now() / 1000;
    if (this.useAudio) {
      a.musicOff = true;
      this.t0 = ctx.currentTime;
      this.out = ctx.createGain(); this.out.gain.value = 0.9; this.out.connect(a.sfx);
      this.schedule();
    }
    this.started = true;
  }

  get now() {
    if (!this.started) return 0;
    return this.useAudio ? this.g.audio.ctx.currentTime - this.t0 : performance.now() / 1000 - this.t0p;
  }

  schedule() {
    const a = this.g.audio, t0 = this.t0;
    // 篠笛の旋律
    let tt = t0 + LEAD;
    for (const k of this.L.song) for (const [semi, len] of PHRASES[k]) {
      if (semi !== null) a.flute(hz(semi), tt, len * EIGHTH, this.out);
      tt += len * EIGHTH;
    }
    // 伴奏の大太鼓（小さめ）：1拍目と3拍目
    for (let b = 0; b < this.L.bars; b++) for (const i of [0, 4]) a.drum(t0 + LEAD + (b * 8 + i) * EIGHTH, 0.35, this.out);
    // 最初のカウント
    for (let i = 0; i < 4; i++) a.drum(t0 + LEAD - 4 * EIGHTH * 2 + i * EIGHTH * 2, 0.25, this.out);
  }

  dispose() {
    if (this.out) { try { this.out.gain.setTargetAtTime(0, this.g.audio.ctx.currentTime, 0.05); setTimeout(() => this.out.disconnect(), 300); } catch { /* */ } }
    this.g.audio.musicOff = false;
  }

  down(p) { this.hit(p.x < VW / 2 ? 'L' : 'R'); }
  key(code, down) {
    if (!down) return;
    if (code === 'KeyF' || code === 'KeyD' || code === 'ArrowLeft') this.hit('L');
    if (code === 'KeyJ' || code === 'KeyK' || code === 'ArrowRight') this.hit('R');
    if (code === 'Space') { this.hit('L'); this.hit('R'); }
  }

  hit(side) {
    const g = this.g;
    if (!this.started) return;
    this.drumHit[side] = 1;
    g.sfx.don(0.8);
    const t = this.now;
    let best = null, bd = 9;
    for (const n of this.notes) {
      if (n.done) continue;
      if (n.s !== side && n.s !== 'B') continue;
      if (n.s === 'B' && (side === 'L' ? n.hitL : n.hitR)) continue;
      const d = Math.abs(n.t - t);
      if (d < bd) { bd = d; best = n; }
      if (n.t - t > 0.3) break;
    }
    if (!best || bd > JUDGE.ok) return;
    if (best.s === 'B') {
      if (side === 'L') best.hitL = true; else best.hitR = true;
      best.err = Math.max(best.err || 0, bd);
      if (best.hitL && best.hitR) this.judge(best, best.err <= JUDGE.great ? 'great' : 'ok', true);
      return;
    }
    this.judge(best, bd <= JUDGE.great ? 'great' : 'ok');
  }

  judge(n, kind, both = false) {
    const g = this.g;
    n.done = true; n.res = kind;
    const x = n.s === 'R' ? JR : n.s === 'L' ? JL : VW / 2;
    if (kind === 'miss') {
      this.combo = 0; this.counts.miss++;
      this.judgeTxt = { s: '不可', c: '#9aa0b0', t: 0 };
      return;
    }
    this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.counts[kind]++;
    const base = (kind === 'great' ? 300 : 120) * (1 + Math.min(this.combo - 1, 50) / 50) * (both ? 1.5 : 1) * (this.fever > 0 ? 2 : 1);
    g.score += Math.round(base); g.host._showScore(true);
    this.judgeTxt = { s: kind === 'great' ? '良' : '可', c: kind === 'great' ? '#ffd34d' : '#bfe6ff', t: 0 };
    const col = both ? '#ffd34d' : n.s === 'L' ? '#ff7a3a' : '#3ad0c0';
    const pts = both ? [JL, JR] : [x];
    for (const px of pts) {
      g.fx.ring(px, CY, col, 30, 110, 0.35, 8);
      g.fx.sparks(px, CY, col, kind === 'great' ? 16 : 8);
    }
    if (both) { g.fx.shake(8); g.sfx.don(1.2); g.fx.ring(VW / 2, CY, '#fff3c0', DR, DR + 120, 0.5, 10); }
    for (const c of this.crowd) if (Math.random() < 0.3) c.j = 1;
    if (this.fever <= 0) {
      this.gauge = Math.min(1, this.gauge + (kind === 'great' ? 0.045 : 0.025) * (both ? 1.5 : 1));
      if (this.gauge >= 1) {
        this.fever = 8; this.gauge = 1;
        g.fx.flash('#ffd34d', 0.4); g.fx.confetti(90);
        g.fx.pop(VW / 2, 200, 'お祭りモード！ 点数2倍', { color: '#ffd34d', size: 56, life: 1.6 });
        g.sfx.fanfare(false);
      }
    }
    if (this.combo % 25 === 0) { g.fx.pop(VW / 2, CY - DR - 70, `${this.combo} 連打！`, { color: '#fff', size: 50 }); g.fx.firework(rand(200, 400), rand(120, 220)); g.fx.firework(rand(880, 1080), rand(120, 220)); }
  }

  update(dt, playing) {
    const g = this.g;
    this.drumHit.L = Math.max(0, this.drumHit.L - dt * 6);
    this.drumHit.R = Math.max(0, this.drumHit.R - dt * 6);
    if (this.judgeTxt) this.judgeTxt.t += dt;
    for (const c of this.crowd) c.j = Math.max(0, c.j - dt * 3);
    if (!this.started) return;
    const t = this.now;
    if (this.fever > 0) {
      this.fever -= dt;
      this.gauge = Math.max(0, this.fever / 8);
      if (Math.random() < dt * 1.5) g.fx.firework(rand(150, VW - 150), rand(90, 230));
      if (this.fever <= 0) { this.fever = 0; this.gauge = 0; }
    }
    for (const n of this.notes) {
      if (!n.done && t - n.t > JUDGE.ok) {
        if (n.s === 'B' && (n.hitL || n.hitR)) this.judge(n, 'ok', true);
        else this.judge(n, 'miss');
      }
    }
    const total = this.notes.length, done = this.notes.filter((n) => n.done).length;
    g.info(`${this.combo} コンボ ・ ${done}/${total}`);
    if (playing && t > this.L.end + 0.8) g.finish(0.6);
  }

  result() {
    const c = this.counts;
    return { line: `良 ${c.great} ・ 可 ${c.ok} ・ 不可 ${c.miss} ／ 最大 ${this.maxCombo} コンボ${c.miss === 0 ? '（フルコンボ！）' : ''}` };
  }

  // ------------------------------------------------------------ 描画
  draw(c) {
    const g = this.g, t = this.started ? this.now : 0;
    const beat = this.started ? ((t - LEAD) / (EIGHTH * 2)) : g.t * 2;
    const pulse = Math.max(0, 1 - ((beat % 1) + 1) % 1 * 3);
    // 夜空
    const sky = c.createLinearGradient(0, g.T, 0, g.B);
    sky.addColorStop(0, this.fever > 0 ? '#2a0f3a' : '#0c0a24'); sky.addColorStop(1, '#3a1a28');
    c.fillStyle = sky; c.fillRect(g.L, g.T, g.R - g.L, g.B - g.T);
    // やぐらのシルエット
    c.fillStyle = '#140c18';
    c.beginPath(); c.moveTo(VW / 2 - 330, 640); c.lineTo(VW / 2 - 240, 200); c.lineTo(VW / 2 + 240, 200); c.lineTo(VW / 2 + 330, 640); c.closePath(); c.fill();
    c.fillRect(VW / 2 - 280, 180, 560, 30);
    // 提灯の列（拍に合わせて明るく）
    c.strokeStyle = '#2a1a10'; c.lineWidth = 2; c.beginPath(); c.moveTo(g.L, 60); c.quadraticCurveTo(VW / 2, 110, g.R, 60); c.stroke();
    for (const l of this.lanterns) {
      const y = l.y + 18;
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 + pulse * 0.35 + (this.fever > 0 ? 0.2 : 0);
      const gr = c.createRadialGradient(l.x, y, 0, l.x, y, 70); gr.addColorStop(0, '#ffb060'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      c.fillStyle = gr; c.fillRect(l.x - 70, y - 70, 140, 140);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      c.fillStyle = '#ff8a3a'; c.beginPath(); c.ellipse(l.x, y, 16, 22, 0, 0, TAU); c.fill();
      c.fillStyle = '#1a0a06'; c.fillRect(l.x - 9, y - 24, 18, 5); c.fillRect(l.x - 9, y + 19, 18, 5);
    }
    // 観客
    c.fillStyle = '#0a0610';
    for (const p of this.crowd) {
      const y = 720 - p.h + Math.sin(g.t * 4 + p.ph) * 3 - p.j * 24;
      c.beginPath(); c.arc(p.x, y, 26, 0, TAU); c.fill();
      c.fillRect(p.x - 34, y + 20, 68, p.h);
      if (p.j > 0.3) { c.fillRect(p.x - 46, y - 30, 12, 50); c.fillRect(p.x + 34, y - 30, 12, 50); }
    }
    // 流れのレーン
    for (const [x0, x1, col] of [[g.L, JL, '#ff7a3a'], [JR, g.R, '#3ad0c0']]) {
      c.fillStyle = 'rgba(10,6,20,.6)'; c.fillRect(x0, CY - 56, x1 - x0, 112);
      c.fillStyle = col; c.globalAlpha = 0.25; c.fillRect(x0, CY - 56, x1 - x0, 4); c.fillRect(x0, CY + 52, x1 - x0, 4); c.globalAlpha = 1;
    }
    // 拍の線
    if (this.started) {
      c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 2;
      const b0 = Math.floor((t - LEAD) / (EIGHTH * 2));
      for (let b = b0; b < b0 + 8; b++) {
        const bt = LEAD + b * EIGHTH * 2, dx = (bt - t) * this.L.speed;
        if (dx < 0) continue;
        c.beginPath(); c.moveTo(JL - dx, CY - 50); c.lineTo(JL - dx, CY + 50); c.moveTo(JR + dx, CY - 50); c.lineTo(JR + dx, CY + 50); c.stroke();
      }
    }
    // 判定の輪
    for (const [x, col, k] of [[JL, '#ff7a3a', this.drumHit.L], [JR, '#3ad0c0', this.drumHit.R]]) {
      c.strokeStyle = col; c.lineWidth = 6 + k * 6; c.globalAlpha = 0.8;
      c.beginPath(); c.arc(x, CY, 44 + k * 8, 0, TAU); c.stroke(); c.globalAlpha = 1;
      c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; c.beginPath(); c.arc(x, CY, 36, 0, TAU); c.stroke();
    }
    // 太鼓
    this.drawDrum(c, pulse);
    // 印
    if (this.started) {
      for (let i = this.notes.length - 1; i >= 0; i--) {
        const n = this.notes[i];
        if (n.done) continue;
        const dx = (n.t - t) * this.L.speed;
        if (dx > 900) continue;
        if (n.s === 'L' || n.s === 'B') this.drawNote(c, JL - dx, n.s === 'B' ? 'B' : 'L', n.s === 'B' && n.hitL);
        if (n.s === 'R' || n.s === 'B') this.drawNote(c, JR + dx, n.s === 'B' ? 'B' : 'R', n.s === 'B' && n.hitR);
      }
    }
    // 判定の文字
    if (this.judgeTxt && this.judgeTxt.t < 0.5) {
      const k = this.judgeTxt.t / 0.5;
      text(c, this.judgeTxt.s, VW / 2, CY - DR - 40 - k * 20, { size: 64 * (1 + (1 - k) * 0.2), color: this.judgeTxt.c, font: FONT_BRUSH, alpha: 1 - k * k });
    }
    if (this.combo >= 3) text(c, `${this.combo}`, VW / 2, CY + 10, { size: 72, color: this.fever > 0 ? '#ffd34d' : '#fff' });
    // ゲージ
    rr(c, VW / 2 - 220, 600, 440, 26, 13); c.fillStyle = 'rgba(10,6,20,.7)'; c.fill();
    rr(c, VW / 2 - 220, 600, Math.max(26, 440 * this.gauge), 26, 13);
    c.fillStyle = this.fever > 0 ? `hsl(${(g.t * 300) % 360},90%,60%)` : '#ffb347'; c.fill();
    text(c, this.fever > 0 ? 'お祭りモード！' : '祭りゲージ', VW / 2, 613, { size: 18, stroke: 'rgba(0,0,0,.6)' });
    // タップの目安（スマホ）
    if (g.touch) {
      for (const [x, s, col] of [[180, '左', '#ff7a3a'], [VW - 180, '右', '#3ad0c0']]) {
        c.globalAlpha = 0.18 + (s === '左' ? this.drumHit.L : this.drumHit.R) * 0.4;
        c.fillStyle = col; c.beginPath(); c.arc(x, 600, 90, 0, TAU); c.fill();
        c.globalAlpha = 0.7; text(c, s, x, 600, { size: 48, stroke: null }); c.globalAlpha = 1;
      }
    }
    if (this.started && t < LEAD) text(c, t < LEAD - 1 ? 'はじまるよ…' : 'それっ！', VW / 2, 200, { size: 56, color: '#ffe14d' });
  }

  drawDrum(c, pulse) {
    const x = VW / 2, y = CY, k = Math.max(this.drumHit.L, this.drumHit.R);
    const r = DR * (1 + k * 0.05);
    // 胴
    c.fillStyle = '#5a2a12'; c.beginPath(); c.ellipse(x, y + 26, r + 18, r + 10, 0, 0, TAU); c.fill();
    c.fillStyle = '#7a3a18'; c.beginPath(); c.arc(x, y, r + 16, 0, TAU); c.fill();
    // 鋲
    c.fillStyle = '#c9a050';
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; c.beginPath(); c.arc(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8), 4, 0, TAU); c.fill(); }
    // 皮
    const sk = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 10, x, y, r);
    sk.addColorStop(0, '#fff8e6'); sk.addColorStop(1, '#d9c8a2');
    c.fillStyle = sk; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    // 巴の紋
    c.save(); c.translate(x, y); c.rotate(this.g.t * 0.2 + k * 0.3);
    c.fillStyle = 'rgba(190,40,30,.85)';
    for (let i = 0; i < 3; i++) {
      c.rotate(TAU / 3);
      c.beginPath(); c.arc(0, -r * 0.3, r * 0.2, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(r * 0.2, -r * 0.3); c.quadraticCurveTo(r * 0.45, r * 0.05, r * 0.05, r * 0.2); c.quadraticCurveTo(r * 0.3, 0, 0, -r * 0.1); c.fill();
    }
    c.restore();
    if (k > 0 || pulse > 0) {
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = k * 0.5 + pulse * 0.12;
      const gl = c.createRadialGradient(x, y, r * 0.3, x, y, r * 1.6); gl.addColorStop(0, '#ffd08a'); gl.addColorStop(1, 'rgba(255,160,60,0)');
      c.fillStyle = gl; c.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
  }

  drawNote(c, x, kind, half) {
    const big = kind === 'B', r = big ? 40 : 32;
    const col = big ? '#ffc830' : kind === 'L' ? '#ff6a2a' : '#22c0b0';
    c.globalAlpha = half ? 0.4 : 1;
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(x + 3, CY + 5, r, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, CY, r, 0, TAU); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(x, CY, r - 5, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(x - r * 0.25, CY - r * 0.35, r * 0.45, r * 0.22, -0.4, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.font = `${big ? 34 : 26}px ${FONT_BRUSH}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(big ? '両' : kind === 'L' ? '左' : '右', x, CY + 2);
    c.globalAlpha = 1;
  }
}
