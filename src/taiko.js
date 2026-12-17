// 祭り太鼓：祭囃子に合わせて、左右から流れてくる印が太鼓のふちの輪に重なった瞬間にたたく。
// 左から来る印は画面の左側、右から来る印は右側をタップ。金色の「両」は左右いっしょに。
// 連続で当てるほど点数が上がり、ゲージがたまると「お祭りモード」で点数 2 倍。
import { VW, VH, TAU, clamp, lerp, rand, pick, rr, text, FONT_BRUSH, FONT_POP, easeOutCubic, easeOutBack } from './engine.js';
import { Scene, flower, petalPath } from './scene.js';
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
const CY = 384, DR = 104;
const TY = CY - DR - 62;   // 上のレーンの輪
const TOPV = 0.5;          // 上から来る印の速さ（横の何倍か）
const JL = VW / 2 - DR - 62, JR = VW / 2 + DR + 62;
// 左右に「赤（ドン）」と「青（カッ）」のボタン。赤は内側、青は外側
const BTNS = [
  { side: 'L', c: 'blue', x: 138, y: 592, key: 'D' }, { side: 'L', c: 'red', x: 326, y: 592, key: 'F' },
  { side: 'R', c: 'red', x: VW - 326, y: 592, key: 'J' }, { side: 'R', c: 'blue', x: VW - 138, y: 592, key: 'K' },
  { side: 'U', c: 'red', x: VW / 2, y: 588, key: 'Space', r: 70 },
];
// 上から来る赤い印：小節ごとに、空いている8分の位置から選んで足す
const TOP_PLAN = {
  easy: { every: 2, n: 1, prefer: [6, 4, 2] },
  normal: { every: 1, n: 1, prefer: [6, 2, 4, 7, 3] },
  hard: { every: 1, n: 2, prefer: [6, 3, 2, 7, 5, 1] },
};
function topSlots(key, b, bar) {
  const p = TOP_PLAN[key];
  if (b === 0 || b % p.every !== p.every - 1 && p.every > 1) return [];
  // 横の印のすぐ隣は避けて、たたきやすくする
  const free = (i) => bar[i] === '.' && (key === 'hard' || (bar[i - 1] || '.') === '.' || (bar[i + 1] || '.') === '.');
  return p.prefer.filter(free).slice(0, p.n);
}
const BR = 82;
const COL = {
  red: { grad: ['#ffb080', '#ff4a2a', '#a8200a'], fx: '#ff6a3a', name: 'ドン' },
  blue: { grad: ['#b8e0ff', '#2a84f0', '#0a3a9a'], fx: '#4aa8ff', name: 'カッ' },
};
// 譜面の印に色をつける（決まった並びになるよう、乱数は小節ごとに固定）
function noteColor(key, bar, i, ch) {
  let h = (bar * 73856093) ^ (i * 19349663) ^ (key.length * 83492791);
  const r = () => { h = (h * 1103515245 + 12345) & 0x7fffffff; return h / 0x7fffffff; };
  r(); r();
  if (key === 'easy') return Math.floor(bar / 2) % 2 ? 'blue' : 'red';
  if (key === 'normal') { h = (bar * 2654435761 + (i >> 1) * 40503) & 0x7fffffff; r(); return ch === 'B' ? (bar % 8 === 7 ? 'blue' : 'red') : r() < 0.42 ? 'blue' : 'red'; }
  return ch === 'B' ? (r() < 0.35 ? 'blue' : 'red') : r() < 0.5 ? 'blue' : 'red';
}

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
  chart.forEach((bar, b) => {
    const tops = topSlots(key, b, bar);
    [...bar].forEach((ch, i) => {
      if (ch !== '.') notes.push({ t: LEAD + (b * 8 + i) * EIGHTH, s: ch, c: noteColor(key, b, i, ch) });
      else if (tops.includes(i)) notes.push({ t: LEAD + (b * 8 + i) * EIGHTH, s: 'U', c: 'red' });
    });
  });
  // 全部「良」でつないだときの点数（ランクの基準）
  const max = notes.reduce((sum, n, i) => sum + 300 * (1 + Math.min(i, 50) / 50) * (n.s === 'B' ? 1.5 : 1), 0);
  const L = { key, notes, bars: chart.length, song: SONGS[key], speed: SPEEDS[key], end: LEAD + chart.length * 8 * EIGHTH, max };
  const cut = [0.95, 0.75, 0.5, 0.25, 0];
  return {
    id: 'taiko-' + key, title: `祭り太鼓（${NAMES[key]}）`, level: NAMES[key], notes: notes.length,
    how: ['祭囃子に合わせて、流れてくる印が太鼓の横の輪に重なった瞬間にたたこう。', '左から来る印は左のボタン、右から来る印は右のボタン。',
      '赤い印（ドン）は赤いボタン、青い印（カッ）は青いボタン！', '金のふちの大きな印は、左右の同じ色をいっしょにたたく。', '上から来る赤い印は、まん中の「上」のボタン！', '続けて当てるほど点が上がる。ゲージがたまると「お祭りモード」で点数2倍！'],
    controls: { touch: '左右の赤・青のボタンと、まん中の上のボタンをタップ', mouse: '左：D＝青・F＝赤　右：J＝赤・K＝青　上：スペース（ボタンのクリックでも可）' },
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
    this.drumHit = { L: 0, R: 0, U: 0 };
    this.btnHit = { Lred: 0, Lblue: 0, Rred: 0, Rblue: 0, Ured: 0 };
    this.judgeTxt = null;
    this.scene = new Scene();
    this.laneFlash = { L: 0, R: 0, U: 0 };
    this.btnFlower = Array.from({ length: 5 }, () => ({ a: rand(0, TAU), d: rand(0.2, 0.75), r: rand(12, 22), rot: rand(0, TAU) }));
    this.feverT = 0;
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

  down(p) {
    // いちばん近いボタン。ボタンの外なら、左右の半分と外側／内側で決める
    let best = null, bd = BR * 1.35;
    for (const b of BTNS) { const d = Math.hypot(p.x - b.x, p.y - b.y) * BR / (b.r || BR); if (d < bd) { bd = d; best = b; } }
    if (best) return this.hit(best.side, best.c);
    if (Math.abs(p.x - VW / 2) < 150 && (p.y > 480 || p.y < TY + 60)) return this.hit('U', 'red');
    if (p.x < VW / 2) this.hit('L', p.x < 232 ? 'blue' : 'red');
    else this.hit('R', p.x > VW - 232 ? 'blue' : 'red');
  }
  key(code, down) {
    if (!down) return;
    const map = { Space: ['U', 'red'], KeyG: ['U', 'red'], KeyH: ['U', 'red'], KeyD: ['L', 'blue'], KeyF: ['L', 'red'], KeyJ: ['R', 'red'], KeyK: ['R', 'blue'], KeyS: ['L', 'blue'], KeyL: ['R', 'blue'] };
    if (map[code]) this.hit(...map[code]);
  }

  hit(side, color = 'red') {
    const g = this.g;
    if (!this.started) return;
    this.drumHit[side] = 1;
    this.btnHit[side + color] = 1;
    if (color === 'red') g.sfx.don(0.8); else g.sfx.ka();
    const t = this.now;
    let best = null, bd = 9;
    for (const n of this.notes) {
      if (n.done) continue;
      if (n.s !== side && !(n.s === 'B' && side !== 'U')) continue;
      if (n.c !== color) continue;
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
    const P = { L: [JL, CY], R: [JR, CY], U: [VW / 2, TY] };
    const spots = n.s === 'B' ? [P.L, P.R] : [P[n.s]];
    if (kind === 'miss') {
      if (this.combo >= 10) g.fx.pop(VW / 2, CY + 30, `${this.combo} コンボ とぎれた…`, { color: '#c8c0d8', size: 28, life: 0.9, rise: 20 });
      this.combo = 0; this.counts.miss++;
      this.judgeTxt = { s: '不可', c: '#e8e4f0', t: 0, miss: true, lane: n.s };
      for (const [px, py] of spots) g.fx.burst(px, py, { n: 8, colors: ['#6a6478', '#a8a0b8'], speed: [40, 140], size: [5, 9], life: [0.3, 0.6], g: 200, drag: 3 });
      return;
    }
    this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.counts[kind]++;
    const base = (kind === 'great' ? 300 : 120) * (1 + Math.min(this.combo - 1, 50) / 50) * (both ? 1.5 : 1) * (this.fever > 0 ? 2 : 1);
    g.score += Math.round(base); g.host._showScore(true);
    this.judgeTxt = { s: kind === 'great' ? '良' : '可', c: kind === 'great' ? '#ffd34d' : '#bfe6ff', t: 0, lane: n.s };
    const col = COL[n.c].fx;
    const great = kind === 'great';
    for (const [px, py] of spots) {
      g.fx.ring(px, py, col, 36, great ? 130 : 95, 0.38, great ? 10 : 6);
      if (great) g.fx.ring(px, py, '#fff6d8', 20, 80, 0.25, 4);
      g.fx.sparks(px, py, col, great ? 18 : 8);
      g.fx.burst(px, py, { n: great ? 10 : 4, colors: ['#ffd34d', '#fff1b0'], speed: [200, 520], size: [7, 12], life: [0.35, 0.7], g: 500, drag: 2.2, shape: 'star' });
      this.scene.gust(great ? 7 : 3, px, py);
      this.laneFlash[py < CY ? 'U' : px < VW / 2 ? 'L' : 'R'] = 1;
    }
    if (both) {
      g.fx.shake(9); g.sfx.don(1.2);
      g.fx.ring(VW / 2, CY, COL[n.c].fx, DR, DR + 170, 0.55, 12);
      g.fx.ring(VW / 2, CY, '#fff', DR, DR + 90, 0.35, 5);
      g.fx.burst(VW / 2, CY, { n: 26, colors: ['#ffd34d', '#ff9bd2', '#fff'], speed: [250, 700], size: [8, 14], life: [0.5, 1.0], g: 600, shape: 'rect' });
      this.scene.gust(18, VW / 2, CY);
    }
    if (this.combo > 0 && this.combo % 10 === 0) {
      const big = this.combo % 50 === 0;
      g.fx.pop(VW / 2, CY + 20, `${this.combo} コンボ！`, { color: big ? '#ffd34d' : '#fff1d0', size: big ? 64 : 46, life: 1.2, rise: 40 });
      this.scene.gust(big ? 60 : 24, VW / 2, CY - DR);
      if (big) { g.fx.firework(rand(200, 420), rand(110, 220)); g.fx.firework(rand(860, 1080), rand(110, 220)); g.fx.flash('#ffe8b0', 0.25); }
    }
    if (this.fever <= 0) {
      this.gauge = Math.min(1, this.gauge + (kind === 'great' ? 0.045 : 0.025) * (both ? 1.5 : 1));
      if (this.gauge >= 1) {
        this.fever = 8; this.gauge = 1; this.feverT = 0;
        g.fx.flash('#ffd34d', 0.45); g.fx.confetti(110);
        this.scene.gust(80, VW / 2, CY);
        g.fx.firework(300, 170); g.fx.firework(980, 170);
        g.sfx.fanfare(false);
      }
    }
      }

  update(dt, playing) {
    const g = this.g;
    this.drumHit.L = Math.max(0, this.drumHit.L - dt * 6);
    this.drumHit.R = Math.max(0, this.drumHit.R - dt * 6);
    this.drumHit.U = Math.max(0, this.drumHit.U - dt * 6);
    for (const k in this.btnHit) this.btnHit[k] = Math.max(0, this.btnHit[k] - dt * 6);
    if (this.judgeTxt) this.judgeTxt.t += dt;
    this.laneFlash.L = Math.max(0, this.laneFlash.L - dt * 4);
    this.laneFlash.R = Math.max(0, this.laneFlash.R - dt * 4);
    this.laneFlash.U = Math.max(0, this.laneFlash.U - dt * 4);
    this.feverT += dt;
    this.scene.update(dt, this.fever > 0 ? 2.2 : 1);
    if (!this.started) return;
    const t = this.now;
    if (this.fever > 0) {
      this.fever -= dt;
      this.gauge = Math.max(0, this.fever / 8);
      if (Math.random() < dt * 1.6) g.fx.firework(rand(150, VW - 150), rand(90, 230));
      if (this.fever <= 0) { this.fever = 0; this.gauge = 0; }
    }
    for (const n of this.notes) {
      if (!n.done && t - n.t > JUDGE.ok) {
        if (n.s === 'B' && (n.hitL || n.hitR)) this.judge(n, 'ok', true);
        else this.judge(n, 'miss');
      }
    }
    const total = this.notes.length, done = this.notes.filter((n) => n.done).length;
    g.info(`🌸 コンボ ${this.combo} ・ ${done}/${total}`);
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
    const pulse = Math.max(0, 1 - (((beat % 1) + 1) % 1) * 3);
    const hot = this.fever > 0 ? Math.min(1, this.feverT * 3, this.fever) : 0;
    const host = g.host;
    // 背景（神社・夜桜・金の雲）と灯り
    this.scene.drawBackground(c, g.L, g.T, g.R, g.B, Math.min(2.5, (host.k || 1) * (host.dpr || 1)));
    this.scene.drawLights(c, g.L, g.R, g.t, pulse * 0.6, hot);
    if (hot > 0) this.drawRays(c, hot);
    // 流れのレーン
    this.drawLanes(c, t);
    // 太鼓
    this.drawDrum(c, pulse, hot);
    // 印
    if (this.started) {
      for (let i = this.notes.length - 1; i >= 0; i--) {
        const n = this.notes[i];
        if (n.done) continue;
        const dx = (n.t - t) * this.L.speed;
        if (dx > 980) continue;
        if (n.s === 'U') { this.drawNote(c, VW / 2, TY - dx * TOPV, n.c, false, false, 0, -1); continue; }
        if (n.s === 'L' || n.s === 'B') this.drawNote(c, JL - dx, CY, n.c, n.s === 'B', n.s === 'B' && n.hitL, -1, 0);
        if (n.s === 'R' || n.s === 'B') this.drawNote(c, JR + dx, CY, n.c, n.s === 'B', n.s === 'B' && n.hitR, 1, 0);
      }
    }
    // 花びら（手前）
    this.scene.drawPetals(c);
    // 判定の文字
    this.drawJudge(c);
    // 祭りゲージ（帯）と左右のボタン
    this.drawBanner(c, hot);
    for (const b of BTNS) this.drawButton(c, b);
    if (this.started && t < LEAD) {
      const k = clamp(t / 0.4, 0, 1);
      c.save(); c.translate(VW / 2, 190); c.scale(easeOutBack(k), easeOutBack(k));
      text(c, t < LEAD - 1 ? 'はじまるよ…' : 'それっ！', 0, 0, { size: 64, color: '#ffe9a0', font: FONT_BRUSH, stroke: '#3a1206', sw: 0.12 });
      c.restore();
    }
  }

  drawRays(c, hot) {
    c.save(); c.translate(VW / 2, CY); c.rotate(this.g.t * 0.35);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      c.rotate(TAU / 16);
      const g = c.createLinearGradient(0, 0, 0, -620);
      g.addColorStop(0, `rgba(255,215,110,${0.22 * hot})`); g.addColorStop(1, 'rgba(255,180,60,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-14, 0); c.lineTo(-70, -620); c.lineTo(70, -620); c.lineTo(14, 0); c.fill();
    }
    c.restore();
  }

  drawLanes(c, t) {
    const g = this.g, H = 62;
    for (const [side, x0, x1, col, rgb] of [['L', g.L, JL, '#ffcf70', '255,207,112'], ['R', JR, g.R, '#ffcf70', '255,207,112']]) {
      const outer = side === 'L' ? x0 : x1, inner = side === 'L' ? x1 : x0;
      const bg = c.createLinearGradient(outer, 0, inner, 0);
      bg.addColorStop(0, 'rgba(8,4,18,.25)'); bg.addColorStop(1, 'rgba(8,4,18,.72)');
      c.fillStyle = bg; c.fillRect(x0, CY - H, x1 - x0, H * 2);
      const f = this.laneFlash[side];
      if (f > 0) {
        const fl = c.createLinearGradient(inner, 0, inner + (outer - inner) * 0.6, 0);
        fl.addColorStop(0, `rgba(${rgb},${0.35 * f})`); fl.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = fl; c.fillRect(x0, CY - H, x1 - x0, H * 2);
      }
      // 光る縁取り（外側ほど消える）
      const ln = c.createLinearGradient(outer, 0, inner, 0);
      ln.addColorStop(0, `rgba(${rgb},0)`); ln.addColorStop(0.5, `rgba(${rgb},.55)`); ln.addColorStop(1, col);
      c.fillStyle = ln; c.fillRect(x0, CY - H - 2, x1 - x0, 3); c.fillRect(x0, CY + H - 1, x1 - x0, 3);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35;
      c.fillRect(x0, CY - H - 5, x1 - x0, 9); c.fillRect(x0, CY + H - 4, x1 - x0, 9);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    // 上のレーン（赤だけ・上から下へ）
    {
      const x0 = VW / 2 - H, top = g.T, bot = TY;
      const bg = c.createLinearGradient(0, top, 0, bot);
      bg.addColorStop(0, 'rgba(8,4,18,.15)'); bg.addColorStop(1, 'rgba(8,4,18,.72)');
      c.fillStyle = bg; c.fillRect(x0, top, H * 2, bot - top);
      const f = this.laneFlash.U;
      if (f > 0) {
        const fl = c.createLinearGradient(0, bot, 0, bot - (bot - top) * 0.7);
        fl.addColorStop(0, `rgba(255,120,80,${0.4 * f})`); fl.addColorStop(1, 'rgba(255,120,80,0)');
        c.fillStyle = fl; c.fillRect(x0, top, H * 2, bot - top);
      }
      const ln = c.createLinearGradient(0, top, 0, bot);
      ln.addColorStop(0, 'rgba(255,150,110,0)'); ln.addColorStop(0.5, 'rgba(255,150,110,.55)'); ln.addColorStop(1, '#ff8a5a');
      c.fillStyle = ln; c.fillRect(x0 - 2, top, 3, bot - top); c.fillRect(x0 + H * 2 - 1, top, 3, bot - top);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35;
      c.fillRect(x0 - 5, top, 9, bot - top); c.fillRect(x0 + H * 2 - 4, top, 9, bot - top);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    // 拍の線
    if (this.started) {
      const b0 = Math.floor((t - LEAD) / (EIGHTH * 2));
      for (let b = b0; b < b0 + 10; b++) {
        const bt = LEAD + b * EIGHTH * 2, dx = (bt - t) * this.L.speed;
        if (dx < 0) continue;
        const strong = ((b % 4) + 4) % 4 === 0;
        c.fillStyle = strong ? 'rgba(255,230,190,.22)' : 'rgba(255,255,255,.08)';
        c.fillRect(JL - dx - 1, CY - 56, strong ? 3 : 2, 112); c.fillRect(JR + dx - 1, CY - 56, strong ? 3 : 2, 112);
        c.fillRect(VW / 2 - 56, TY - dx * TOPV - 1, 112, strong ? 3 : 2);
      }
    }
    // 判定の輪
    for (const [side, x, y, col] of [['L', JL, CY, '#ffc850'], ['R', JR, CY, '#ffc850'], ['U', VW / 2, TY, '#ff8a5a']]) {
      const k = this.drumHit[side];
      const r = 50 + k * 6;
      c.globalCompositeOperation = 'lighter';
      const gl = c.createRadialGradient(x, y, r - 10, x, y, r + 34 + k * 20);
      gl.addColorStop(0, col); gl.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = 0.45 + k * 0.4; c.fillStyle = gl; c.beginPath(); c.arc(x, y, r + 34 + k * 20, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      c.fillStyle = 'rgba(12,6,20,.82)'; c.beginPath(); c.arc(x, y, r - 4, 0, TAU); c.fill();
      c.strokeStyle = col; c.lineWidth = 9; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,240,210,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r - 9, 0, TAU); c.stroke();
    }
  }

  drawDrum(c, pulse, hot) {
    const x = VW / 2, y = CY, k = Math.max(this.drumHit.L, this.drumHit.R, this.drumHit.U);
    const r = DR * (1 + k * 0.04 + pulse * 0.012);
    // 後光
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(x, y, r * 0.8, x, y, r * 1.9);
    halo.addColorStop(0, `rgba(255,190,100,${0.28 + k * 0.35 + hot * 0.25})`); halo.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(x, y, r * 1.9, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    // 房（左右の飾りひも）
    for (const sd of [-1, 1]) {
      const sw = Math.sin(this.g.t * 2 + sd) * 4 + sd * k * 6;
      c.strokeStyle = '#b8201a'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(x + sd * (r + 14), y - 12); c.quadraticCurveTo(x + sd * (r + 30), y - 4, x + sd * (r + 26) + sw, y + 22); c.stroke();
      c.fillStyle = '#d8301e'; c.beginPath(); c.ellipse(x + sd * (r + 26) + sw, y + 26, 9, 7, 0, 0, TAU); c.fill();
      c.fillStyle = '#a81810';
      c.beginPath(); c.moveTo(x + sd * (r + 26) + sw - 8, y + 30); c.lineTo(x + sd * (r + 26) + sw * 1.4 + 9, y + 30); c.lineTo(x + sd * (r + 26) + sw * 1.6 + 6, y + 64); c.lineTo(x + sd * (r + 26) + sw * 1.6 - 6, y + 64); c.closePath(); c.fill();
      c.fillStyle = '#e8c060'; c.fillRect(x + sd * (r + 26) + sw - 8, y + 31, 17, 4);
    }
    // 胴（木）
    const body = c.createLinearGradient(x - r, y - r, x + r, y + r);
    body.addColorStop(0, '#8a3a18'); body.addColorStop(0.5, '#5a1e0c'); body.addColorStop(1, '#3a1206');
    c.fillStyle = '#2a0e06'; c.beginPath(); c.ellipse(x, y + 16, r + 24, r + 16, 0, 0, TAU); c.fill();
    c.fillStyle = body; c.beginPath(); c.arc(x, y, r + 22, 0, TAU); c.fill();
    c.strokeStyle = '#c99a48'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 21, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,220,160,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r + 21, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
    // 鋲（金）
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU, bx = x + Math.cos(a) * (r + 11), by = y + Math.sin(a) * (r + 11);
      const tg = c.createRadialGradient(bx - 1.5, by - 1.5, 0.5, bx, by, 5);
      tg.addColorStop(0, '#fff6c0'); tg.addColorStop(0.5, '#e0b050'); tg.addColorStop(1, '#7a5010');
      c.fillStyle = tg; c.beginPath(); c.arc(bx, by, 5, 0, TAU); c.fill();
    }
    // 皮
    const sk = c.createRadialGradient(x - r * 0.35, y - r * 0.35, 8, x, y, r);
    sk.addColorStop(0, '#fffaf0'); sk.addColorStop(0.7, '#f1e2c2'); sk.addColorStop(1, '#cdb48a');
    c.fillStyle = sk; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(120,80,30,.25)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r - 6, 0, TAU); c.stroke();
    // 三つ巴
    c.save(); c.translate(x, y); c.rotate(this.g.t * 0.25 + k * 0.4); c.scale(1 + k * 0.06, 1 + k * 0.06);
    const tm = c.createRadialGradient(-10, -10, 4, 0, 0, r * 0.5);
    tm.addColorStop(0, '#ff5a3a'); tm.addColorStop(1, '#c41e14');
    c.fillStyle = tm;
    // 勾玉の形：頭（円）から尾が時計回りに細く伸びる
    const rc = r * 0.28, hr = r * 0.135, sw = 1.95;
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * TAU;
      c.beginPath();
      const N = 18, outer = [], inner = [];
      for (let j = 0; j <= N; j++) {
        const u = j / N, a = a0 + u * sw, w = hr * Math.pow(1 - u, 1.1), rm = rc + hr * 0.35 * u;
        outer.push([Math.cos(a) * (rm + w), Math.sin(a) * (rm + w)]);
        inner.push([Math.cos(a) * (rm - w), Math.sin(a) * (rm - w)]);
      }
      c.moveTo(...outer[0]);
      for (const p of outer) c.lineTo(...p);
      for (let j = inner.length - 1; j >= 0; j--) c.lineTo(...inner[j]);
      c.closePath(); c.fill();
      c.beginPath(); c.arc(Math.cos(a0) * rc, Math.sin(a0) * rc, hr, 0, TAU); c.fill();
    }
    c.restore();
    // 光（拍・ヒット）
    if (k > 0 || pulse > 0) {
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = k * 0.45 + pulse * 0.1;
      const gl = c.createRadialGradient(x, y, r * 0.1, x, y, r);
      gl.addColorStop(0, '#fff0c8'); gl.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = gl; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    // コンボ数
    if (this.combo >= 5) {
      const big = this.combo >= 50;
      text(c, `${this.combo}`, x, y + r * 0.62, { size: big ? 40 : 34, color: hot ? '#ffd34d' : '#fff6e0', stroke: '#5a1a08', sw: 0.16 });
    }
  }

  drawNote(c, x, y, color, big, half, dx, dy) {
    const r = big ? 44 : 34;
    const col = COL[color].grad;
    if (x < this.g.L - 60 || x > this.g.R + 60 || y < this.g.T - 60) return;
    c.globalAlpha = half ? 0.45 : 1;
    // 尾（流れてくる向きの後ろ）
    c.globalCompositeOperation = 'lighter';
    const tl = c.createLinearGradient(x, y, x + dx * 110, y + dy * 110);
    tl.addColorStop(0, col[1]); tl.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = (half ? 0.15 : 0.35); c.fillStyle = tl;
    const px = -dy, py = dx;  // 尾の幅の向き
    c.beginPath(); c.moveTo(x + px * r * 0.7, y + py * r * 0.7); c.lineTo(x + dx * 110 + px * 4, y + dy * 110 + py * 4);
    c.lineTo(x + dx * 110 - px * 4, y + dy * 110 - py * 4); c.lineTo(x - px * r * 0.7, y - py * r * 0.7); c.fill();
    const gl = c.createRadialGradient(x, y, r * 0.6, x, y, r * 1.7);
    gl.addColorStop(0, col[1]); gl.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = half ? 0.2 : 0.55; c.fillStyle = gl; c.beginPath(); c.arc(x, y, r * 1.7, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = half ? 0.45 : 1;
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(x + 2, y + 5, r, 0, TAU); c.fill();
    c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    const bg = c.createRadialGradient(x - r * 0.3, y - r * 0.35, 2, x, y, r - 4);
    bg.addColorStop(0, col[0]); bg.addColorStop(0.55, col[1]); bg.addColorStop(1, col[2]);
    c.fillStyle = bg; c.beginPath(); c.arc(x, y, r - 5, 0, TAU); c.fill();
    if (big) {
      const gd = c.createLinearGradient(x - r, y - r, x + r, y + r);
      gd.addColorStop(0, '#fff1b0'); gd.addColorStop(0.5, '#d8a030'); gd.addColorStop(1, '#fff0a0');
      c.strokeStyle = gd; c.lineWidth = 6; c.beginPath(); c.arc(x, y, r - 2, 0, TAU); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(x - r * 0.22, y - r * 0.42, r * 0.45, r * 0.18, -0.3, 0, TAU); c.fill();
    const label = COL[color].name;
    c.font = `${big ? 30 : 24}px ${FONT_BRUSH}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = 'rgba(30,10,20,.6)'; c.strokeText(label, x, y + 2);
    c.fillStyle = '#fff'; c.fillText(label, x, y + 2);
    c.globalAlpha = 1;
  }

  drawJudge(c) {
    const j = this.judgeTxt;
    if (!j || j.t > 0.6) return;
    const k = j.t / 0.6;
    const s = j.t < 0.12 ? easeOutBack(j.t / 0.12) * 1.15 : 1.15 - Math.min(1, (j.t - 0.12) / 0.15) * 0.15;
    const at = { L: [JL, CY - 112], R: [JR, CY - 112], B: [VW / 2, CY - DR - 20], U: [VW / 2 + 150, TY] }[j.lane] || [VW / 2, CY - 112];
    const y = at[1] - (j.miss ? -k * 10 : k * 14);
    c.save(); c.translate(at[0], y); c.scale(s, s); c.globalAlpha = 1 - Math.max(0, (k - 0.6) / 0.4);
    const size = j.s.length > 1 ? 60 : 72;
    c.font = `${size}px ${FONT_BRUSH}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 14; c.strokeStyle = 'rgba(20,6,10,.85)'; c.strokeText(j.s, 0, 0);
    c.lineWidth = 4; c.strokeStyle = j.miss ? '#8a8498' : '#fff6d8'; c.strokeText(j.s, 0, 0);
    let fill = j.c;
    if (j.s === '良') { fill = c.createLinearGradient(0, -size / 2, 0, size / 2); fill.addColorStop(0, '#fff6b0'); fill.addColorStop(0.5, '#ffc838'); fill.addColorStop(1, '#d88a10'); }
    else if (j.s === '可') { fill = c.createLinearGradient(0, -size / 2, 0, size / 2); fill.addColorStop(0, '#ffffff'); fill.addColorStop(1, '#8fd8ff'); }
    c.fillStyle = fill; c.fillText(j.s, 0, 0);
    c.restore(); c.globalAlpha = 1;
  }

  drawBanner(c, hot) {
    const y = 694, w = 380, x0 = VW / 2 - w / 2, x1 = VW / 2 + w / 2;
    const g = this.g;
    // 金の線（ゲージ）
    c.fillStyle = 'rgba(40,20,8,.8)'; c.fillRect(x0, y - 3, w, 6);
    const fillW = (w / 2) * this.gauge;
    const gl = c.createLinearGradient(x0, 0, x1, 0);
    if (hot) { const h = (g.t * 200) % 360; gl.addColorStop(0, `hsl(${h},90%,65%)`); gl.addColorStop(0.5, '#fff3b0'); gl.addColorStop(1, `hsl(${(h + 120) % 360},90%,65%)`); }
    else { gl.addColorStop(0, '#b07a1e'); gl.addColorStop(0.5, '#fff0a8'); gl.addColorStop(1, '#b07a1e'); }
    c.fillStyle = gl;
    c.fillRect(VW / 2 - fillW, y - 3, fillW * 2, 6);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5;
    c.fillRect(VW / 2 - fillW, y - 7, fillW * 2, 14);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    for (const ex of [x0, x1]) { c.save(); c.translate(ex, y); c.rotate(Math.PI / 4); c.fillStyle = '#e8b64a'; c.fillRect(-6, -6, 12, 12); c.restore(); }
    // 中央の札
    const label = hot ? 'お祭りモード！' : this.gauge > 0.8 ? 'もうすぐお祭りモード' : '祭りのリズム';
    const pw = hot ? 310 : 280, ph = 50;
    rr(c, VW / 2 - pw / 2, y - ph / 2, pw, ph, 10);
    const pb = c.createLinearGradient(0, y - ph / 2, 0, y + ph / 2);
    pb.addColorStop(0, '#3a1a10'); pb.addColorStop(1, '#1a0a08');
    c.fillStyle = pb; c.fill();
    c.strokeStyle = '#d8a848'; c.lineWidth = 2; c.stroke();
    flower(c, VW / 2 - pw / 2 + 24, y, 14, { fill: '#ffd0a0', center: '#d87020', rot: g.t * 0.5 });
    flower(c, VW / 2 + pw / 2 - 24, y, 14, { fill: '#ffd0a0', center: '#d87020', rot: -g.t * 0.5 });
    const sc = hot ? 1 + Math.sin(g.t * 10) * 0.05 : 1;
    c.save(); c.translate(VW / 2, y + 1); c.scale(sc, sc);
    text(c, label, 0, 0, { size: label.length > 7 ? 22 : 26, color: hot ? '#ffe680' : '#fff1d0', font: FONT_BRUSH, stroke: '#2a0e06', sw: 0.1 });
    c.restore();
  }

  drawButton(c, b) {
    const k = this.btnHit[b.side + b.c];
    const r = (b.r || BR) * (1 - k * 0.08);
    const red = b.c === 'red';
    c.save(); c.translate(b.x, b.y);
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.45);
    halo.addColorStop(0, red ? `rgba(255,100,60,${0.25 + k * 0.55})` : `rgba(70,150,255,${0.25 + k * 0.55})`); halo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(0, 0, r * 1.45, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    const bg = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    if (red) { bg.addColorStop(0, `rgba(255,140,110,${0.85})`); bg.addColorStop(0.6, 'rgba(214,64,44,.82)'); bg.addColorStop(1, 'rgba(120,24,16,.88)'); }
    else { bg.addColorStop(0, 'rgba(160,210,255,.88)'); bg.addColorStop(0.6, 'rgba(40,110,220,.84)'); bg.addColorStop(1, 'rgba(12,40,120,.9)'); }
    c.fillStyle = bg; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    // 花の模様
    c.save(); c.beginPath(); c.arc(0, 0, r - 3, 0, TAU); c.clip();
    for (const f of this.btnFlower) flower(c, Math.cos(f.a) * f.d * r, Math.sin(f.a) * f.d * r + r * 0.2, f.r, { fill: 'rgba(255,255,255,.16)', center: 'rgba(255,255,255,.2)', rot: f.rot });
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r - 2, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, r - 10, Math.PI * 1.1, Math.PI * 1.55); c.stroke();
    text(c, COL[b.c].name, 0, 2, { size: 50, font: FONT_BRUSH, color: '#fff8f0', stroke: red ? '#6a140a' : '#08205a', sw: 0.1 });
    text(c, { L: '左', R: '右', U: '上' }[b.side], 0, -r * 0.6, { size: 18, color: 'rgba(255,255,255,.8)', stroke: null });
    if (!this.g.touch) text(c, b.key === 'Space' ? 'スペース' : b.key, 0, r * 0.6, { size: 20, color: 'rgba(255,255,255,.8)', stroke: null });
    c.restore();
  }
}
