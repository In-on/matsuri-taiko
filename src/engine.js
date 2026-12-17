// ミニゲームの土台：全画面のキャンバス、入力、遊び方→カウントダウン→プレイ→結果（景品）の流れ、
// 演出（パーティクル・文字の飛び出し・画面の揺れ・フラッシュ・紙吹雪・花火）をまとめて受け持つ。
//
// 各ゲームは 1280×720 の仮想座標で描く（画面の縦横比が違っても、はみ出し分は g.L/g.R/g.T/g.B まで描ける）。
// ゲームの定義:
//   { id, title, how: [遊び方の文], controls: { touch, mouse }, duration?（秒）, ranks: [{ min, rank, name, icon }],
//     create(g) → { update(dt), draw(c), down(p), move(p), up(p), key(code, down), timeUp(), result() } }
// result() は { score, items?: [{ name, icon, rank }], line?: 'ひとこと' } を返す。ranks で点数に応じた景品も足される。
import { view } from './viewport.js';
import { RANK_COLOR } from './prizes.js';

export const VW = 1280, VH = 720;
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const easeOutBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const FONT_POP = '"Dela Gothic One", "M PLUS 1p", sans-serif';
export const FONT_UI = '"Zen Maru Gothic", "M PLUS 1p", sans-serif';
export const FONT_BRUSH = '"Yuji Syuku", serif';

export function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** 縁取り付きの文字 */
export function text(c, str, x, y, { size = 40, color = '#fff', stroke = 'rgba(30,10,20,.85)', sw = 0.18, font = FONT_POP, align = 'center', base = 'middle', alpha = 1 } = {}) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = `${size}px ${font}`; c.textAlign = align; c.textBaseline = base;
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = size * sw; c.strokeStyle = stroke; c.strokeText(str, x, y); }
  c.fillStyle = color; c.fillText(str, x, y);
  c.restore();
}

/** 絵文字を描く（景品・ヨーヨーの柄など） */
export function emoji(c, ch, x, y, size, rot = 0, alpha = 1) {
  c.save(); c.globalAlpha *= alpha; c.translate(x, y); if (rot) c.rotate(rot);
  c.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 0, size * 0.06);
  c.restore();
}

// ------------------------------------------------------------------ 光の粒（加算合成用のぼかし円）
const glowCache = new Map();
export function glowSprite(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowCache.set(color, cv);
  return cv;
}

// ------------------------------------------------------------------ 演出
export class FX {
  constructor() { this.parts = []; this.texts = []; this.rings = []; this.shakeAmt = 0; this.flashA = 0; this.flashC = '#fff'; this.t = 0; }

  /** 粒を飛ばす。shape: dot / glow / rect（紙吹雪）/ star / drop（しずく）/ shard（かけら） */
  burst(x, y, { n = 16, colors = ['#ffd34d'], speed = [120, 420], size = [4, 9], life = [0.5, 1.0], g = 700, drag = 1.5, shape = 'dot', spread = TAU, dir = 0, up = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      if (this.parts.length > 900) this.parts.shift();
      const a = dir + (Math.random() - 0.5) * spread, sp = rand(speed[0], speed[1]);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - up, g, drag, shape, c: pick(colors),
        s: rand(size[0], size[1]), life: 0, max: rand(life[0], life[1]), rot: Math.random() * TAU, vr: rand(-12, 12) });
    }
  }
  sparks(x, y, color = '#ffd34d', n = 18) { this.burst(x, y, { n, colors: [color, '#fff6c8'], speed: [160, 520], size: [10, 22], life: [0.3, 0.7], g: 300, drag: 3, shape: 'glow' }); }
  stars(x, y, n = 8, colors = ['#ffe680', '#fff']) { this.burst(x, y, { n, colors, speed: [120, 360], size: [10, 18], life: [0.6, 1.1], g: 260, drag: 2, shape: 'star' }); }
  confetti(n = 120, x = VW / 2, y = -20) {
    this.burst(x, y, { n, colors: ['#ff5a5a', '#ffd34d', '#6cb6ff', '#7ee08a', '#ff9bd2', '#fff'], speed: [200, 900], size: [8, 15], life: [2.2, 3.4],
      g: 380, drag: 1.6, shape: 'rect', dir: Math.PI / 2, spread: 2.6 });
  }
  /** 打ち上げ花火 */
  firework(x, y, colors) {
    const c = colors || pick([['#ff6b5a', '#ffd34d'], ['#6cb6ff', '#e0f0ff'], ['#7ee08a', '#ffe680'], ['#ff9bd2', '#fff']]);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU, sp = rand(260, 330);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 120, drag: 1.4, shape: 'glow', c: pick(c), s: rand(12, 18), life: 0, max: rand(1.0, 1.5), rot: 0, vr: 0 });
    }
    this.ring(x, y, c[0], 10, 260, 0.6);
  }
  ring(x, y, color = '#fff', r0 = 10, r1 = 120, life = 0.45, w = 8) { this.rings.push({ x, y, c: color, r0, r1, life: 0, max: life, w }); }
  /** 文字を飛び出させる（+30 など） */
  pop(x, y, str, { color = '#fff', size = 46, life = 1.0, rise = 70 } = {}) { this.texts.push({ x, y, str, color, size, life: 0, max: life, rise }); }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  flash(color = '#fff', a = 0.5) { this.flashC = color; this.flashA = Math.max(this.flashA, a); }

  update(dt) {
    this.t += dt;
    for (const p of this.parts) {
      p.life += dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    this.parts = this.parts.filter((p) => p.life < p.max);
    for (const t of this.texts) t.life += dt;
    this.texts = this.texts.filter((t) => t.life < t.max);
    for (const r of this.rings) r.life += dt;
    this.rings = this.rings.filter((r) => r.life < r.max);
    this.shakeAmt *= Math.exp(-9 * dt);
    this.flashA *= Math.exp(-7 * dt);
  }

  draw(c) {
    for (const r of this.rings) {
      const k = r.life / r.max;
      c.globalAlpha = 1 - k; c.strokeStyle = r.c; c.lineWidth = r.w * (1 - k) + 1;
      c.beginPath(); c.arc(r.x, r.y, lerp(r.r0, r.r1, easeOutCubic(k)), 0, TAU); c.stroke();
    }
    c.globalAlpha = 1;
    for (const p of this.parts) {
      const k = p.life / p.max, a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      if (p.shape === 'glow') {
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = a;
        const s = p.s * (1 - k * 0.5) * 2;
        c.drawImage(glowSprite(p.c), p.x - s, p.y - s, s * 2, s * 2);
        c.globalCompositeOperation = 'source-over';
        continue;
      }
      c.globalAlpha = a; c.fillStyle = p.c;
      if (p.shape === 'rect') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.life * 9 + p.rot));
        c.fillRect(-p.s / 2, -p.s * 0.3, p.s, p.s * 0.6); c.restore();
      } else if (p.shape === 'star') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        starPath(c, 0, 0, p.s * (1 - k * 0.4), p.s * 0.45 * (1 - k * 0.4)); c.fill(); c.restore();
      } else if (p.shape === 'drop') {
        const sp = Math.hypot(p.vx, p.vy) + 1, l = Math.min(3, 1 + sp / 300);
        c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx));
        c.beginPath(); c.ellipse(0, 0, p.s * l, p.s * 0.7, 0, 0, TAU); c.fill(); c.restore();
      } else if (p.shape === 'shard') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.beginPath(); c.moveTo(-p.s, -p.s * 0.6); c.lineTo(p.s, -p.s * 0.2); c.lineTo(-p.s * 0.2, p.s * 0.8); c.closePath(); c.fill(); c.restore();
      } else {
        c.beginPath(); c.arc(p.x, p.y, p.s * (1 - k * 0.5), 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    for (const t of this.texts) {
      const k = t.life / t.max;
      const sc = k < 0.25 ? easeOutBack(k / 0.25) : 1;
      const a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      c.save(); c.translate(t.x, t.y - easeOutCubic(k) * t.rise); c.scale(sc, sc);
      text(c, t.str, 0, 0, { size: t.size, color: t.color, alpha: a });
      c.restore();
    }
  }
}

export function starPath(c, x, y, R, r, n = 5) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? r : R;
    c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
}

// ------------------------------------------------------------------ ホスト
export class GameHost {
  constructor({ audio, sfx, bag, onOpen, onClose }) {
    this.audio = audio; this.sfx = sfx; this.bag = bag; this.onOpen = onOpen; this.onClose = onClose;
    this.active = false;
    const root = this.root = document.getElementById('game');
    this.cv = root.querySelector('canvas');
    this.c = this.cv.getContext('2d');
    this.elTitle = root.querySelector('.gtitle');
    this.elScore = root.querySelector('.gscore b');
    this.elInfo = root.querySelector('.ginfo');
    this.panel = root.querySelector('.gpanel');
    root.querySelector('.gx').addEventListener('click', () => this.close());
    this._bindInput();
    view.onChange(() => this.active && this._resize());
    this._loop = this._loop.bind(this);
  }

  _resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.W = view.w; this.H = view.h;
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this.cv.style.width = this.W + 'px'; this.cv.style.height = this.H + 'px';
    this.k = Math.min(this.W / VW, this.H / VH);
    this.ox = (this.W - VW * this.k) / 2; this.oy = (this.H - VH * this.k) / 2;
    const g = this.g;
    if (g) { g.L = -this.ox / this.k; g.R = VW + this.ox / this.k; g.T = -this.oy / this.k; g.B = VH + this.oy / this.k; }
  }

  _pt(e) {
    const p = view.toStage(e.clientX, e.clientY);
    return { x: (p.x - this.ox) / this.k, y: (p.y - this.oy) / this.k, id: e.pointerId, touch: e.pointerType !== 'mouse', button: e.button };
  }

  _bindInput() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => {
      if (this.state !== 'play') return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch { /* */ }
      this.game?.down?.(this._pt(e));
    });
    cv.addEventListener('pointermove', (e) => { if (this.state === 'play' || this.state === 'intro') this.game?.move?.(this._pt(e)); });
    const up = (e) => { if (this.state === 'play') this.game?.up?.(this._pt(e)); };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape') { e.preventDefault(); this.close(); return; }
      if (this.state === 'play') { if (!e.repeat) this.game?.key?.(e.code, true); e.preventDefault(); }
      else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); this.panel.querySelector('button.main')?.click(); }
    });
    addEventListener('keyup', (e) => { if (this.active && this.state === 'play') this.game?.key?.(e.code, false); });
  }

  /** 屋台からゲームを開く */
  open(def, stallLabel) {
    this.def = def;
    this.label = stallLabel || def.title;
    this.active = true;
    this.root.hidden = false;
    this.audio.inGame = true;
    this.onOpen?.();
    this._resize();
    this._newGame();
    this._intro();
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this._loop);
  }

  close() {
    if (!this.active) return;
    this.active = false;
    cancelAnimationFrame(this.raf);
    this.game?.dispose?.();
    this.game = null;
    this.root.hidden = true;
    this.audio.inGame = false;
    this.audio.musicOff = false;
    this.onClose?.();
  }

  _newGame() {
    const host = this;
    const fx = new FX();
    const g = this.g = {
      fx, sfx: this.sfx, audio: this.audio, host,
      W: VW, H: VH, L: 0, R: VW, T: 0, B: VH,
      t: 0, score: 0, combo: 0, time: this.def.duration || 0, playing: false, touch: matchMedia('(pointer: coarse)').matches,
      add(n, x, y, { color = '#ffe14d', label } = {}) {
        g.score += n; host._showScore(true);
        if (x != null) fx.pop(x, y, label || `+${n}`, { color });
      },
      info(str) { host.elInfo.textContent = str; },
      freeze(sec) { host.freezeT = Math.max(host.freezeT || 0, sec); },
      finish(delay = 0.9) { if (!g.playing) return; g.playing = false; host.state = 'ending'; setTimeout(() => host._result(), delay * 1000); },
      win: [],  // ゲーム中に取れた景品 { name, icon, rank }
    };
    this._resize();
    this.freezeT = 0;
    this.elTitle.textContent = this.label;
    this.elInfo.textContent = '';
    this._showScore();
    this.game = this.def.create(g);
  }

  _showScore(bump = false) {
    this.elScore.textContent = this.g.score;
    if (bump) { this.elScore.classList.remove('bump'); void this.elScore.offsetWidth; this.elScore.classList.add('bump'); }
  }

  _panel(html, buttons) {
    this.panel.innerHTML = `<div class="gcard">${html}<div class="grow"></div></div>`;
    const row = this.panel.querySelector('.grow');
    for (const b of buttons) {
      const el = document.createElement('button');
      el.textContent = b.label; if (b.main) el.className = 'main'; else el.className = 'sub';
      el.addEventListener('click', (e) => { e.stopPropagation(); b.onClick(); });
      row.append(el);
    }
    this.panel.hidden = false;
  }

  _intro() {
    this.state = 'intro';
    const d = this.def, touch = this.g.touch;
    const how = d.how.map((s) => `<li>${s}</li>`).join('');
    const ctl = (touch ? d.controls.touch : d.controls.mouse) || '';
    const best = +localStorage.getItem('matsuri-best-' + d.id) || 0;
    const top = d.top || d.ranks?.[0];
    this._panel(`<h2>${this.label}</h2><ul class="ghow">${how}</ul><p class="gctl">${ctl}</p>` +
      (top ? `<p class="gtop">特賞：<span>${top.icon}</span> ${top.name}${top.min ? `（${top.min}点〜）` : ''}</p>` : '') +
      (best ? `<p class="gbest">これまでの最高 ${best} 点</p>` : ''),
    [{ label: 'もどる', onClick: () => this.close() }, { label: 'あそぶ！', main: true, onClick: () => this._countdown() }]);
  }

  _countdown() {
    this.panel.hidden = true;
    this.state = 'count';
    this.countT = 2.4;
    this.sfx.tick();
  }

  _result() {
    if (!this.active) return;
    this.state = 'result';
    const d = this.def, g = this.g;
    const r = this.game.result?.() || {};
    const score = r.score ?? g.score;
    const items = [...g.win, ...(r.items || [])];
    let rankPrize = null;
    if (d.ranks) for (const rk of d.ranks) if (score >= rk.min) { rankPrize = rk; break; }
    if (rankPrize) items.push({ name: rankPrize.name, icon: rankPrize.icon, rank: rankPrize.rank, main: true });
    if (!items.length && d.consolation) items.push({ ...d.consolation });
    for (const it of items) this.bag.add({ name: it.name, icon: it.icon, rank: it.rank, from: d.title });
    const bestKey = 'matsuri-best-' + d.id;
    const best = +localStorage.getItem(bestKey) || 0;
    const isBest = score > best;
    if (isBest) localStorage.setItem(bestKey, score);
    const RO = ['特賞', '1等', '2等', '3等', '参加賞'];
    const top = items.map((it) => it.rank).sort((a, b) => RO.indexOf(a) - RO.indexOf(b))[0];
    const big = top === '特賞' || top === '1等';
    this.sfx.fanfare(big);
    // お祝いの演出
    g.fx.confetti(big ? 220 : 110);
    if (big) { this.fireworksT = 3.5; g.fx.flash('#fff3c0', 0.5); }
    const list = items.map((it, i) => `<div class="gprize" style="--rc:${RANK_COLOR[it.rank] || '#ccc'};animation-delay:${0.25 + i * 0.12}s"><span class="gpi">${it.icon}</span><span class="gpn">${it.name}</span><span class="gpr">${it.rank}</span></div>`).join('');
    this._panel(`<h2>${top ? `<span class="grank" style="color:${RANK_COLOR[top]}">${top}</span>` : 'けっか'}</h2>` +
      `<p class="gfinal">${score}<small>点</small>${isBest ? '<em>さいこう記録！</em>' : ''}</p>` +
      (r.line ? `<p class="gline">${r.line}</p>` : '') +
      `<p class="gget">${items.length ? 'ゲットした景品' : ''}</p><div class="gprizes">${list}</div>`,
    [{ label: 'もどる', onClick: () => this.close() }, { label: 'もう一回', main: true, onClick: () => { this._newGame(); this._countdown(); } }]);
  }

  _loop(now) {
    if (!this.active) return;
    this.raf = requestAnimationFrame(this._loop);
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    const g = this.g, game = this.game;
    g.t += dt;
    if (this.state === 'count') {
      const prev = Math.ceil(this.countT / 0.8);
      this.countT -= dt;
      const cur = Math.ceil(this.countT / 0.8);
      if (cur !== prev && cur > 0) this.sfx.tick();
      if (this.countT <= 0) { this.state = 'play'; g.playing = true; this.sfx.tick(true); game.start?.(); }
    }
    if (this.freezeT > 0) this.freezeT -= dt;
    else if (game) {
      game.update?.(dt, this.state === 'play');
      if (this.state === 'play' && this.def.duration) {
        const prev = Math.ceil(g.time);
        g.time = Math.max(0, g.time - dt);
        if (Math.ceil(g.time) !== prev && g.time <= 5 && g.time > 0) this.sfx.tick();
        if (g.time <= 0) { if (game.timeUp) game.timeUp(); else g.finish(); }
      }
    }
    g.fx.update(dt);
    if (this.fireworksT > 0) {
      this.fireworksT -= dt;
      if (Math.random() < dt * 3.2) { g.fx.firework(rand(200, VW - 200), rand(90, 300)); this.sfx.noise({ vol: 0.12, a: 0.02, d: 0.5, bp: 220, lp: 600 }); }
    }

    const c = this.c, k = this.k, d = this.dpr;
    const sh = g.fx.shakeAmt;
    const sx = sh ? (Math.random() - 0.5) * sh * 2 : 0, sy = sh ? (Math.random() - 0.5) * sh * 2 : 0;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = '#0b0818'; c.fillRect(0, 0, this.W, this.H);
    c.setTransform(d * k, 0, 0, d * k, d * (this.ox + sx * k), d * (this.oy + sy * k));
    game?.draw?.(c);
    g.fx.draw(c);
    if (this.state === 'count') {
      const n = Math.ceil(this.countT / 0.8);
      const f = 1 - ((this.countT / 0.8) % 1);
      c.fillStyle = 'rgba(10,6,20,0.35)'; c.fillRect(g.L, g.T, g.R - g.L, g.B - g.T);
      const str = n >= 3 ? 'よーい' : n === 2 ? 'せーの' : 'スタート！';
      c.save(); c.translate(VW / 2, VH / 2); const s = easeOutBack(Math.min(1, f * 3)); c.scale(s, s);
      text(c, str, 0, 0, { size: 110, color: n === 1 ? '#ffd34d' : '#fff' }); c.restore();
    }
    if (g.fx.flashA > 0.01) {
      c.globalAlpha = g.fx.flashA; c.fillStyle = g.fx.flashC; c.fillRect(g.L, g.T, g.R - g.L, g.B - g.T); c.globalAlpha = 1;
    }
    if (this.def.duration && g.playing) {
      const tl = Math.ceil(g.time);
      this.elInfo.dataset.time = tl;
      this.root.classList.toggle('hurry', g.time <= 5);
    } else this.root.classList.remove('hurry');
    if (this.def.duration) this.root.querySelector('.gtime').textContent = this.state === 'play' || this.state === 'ending' ? `⏱ ${Math.ceil(g.time)}` : `⏱ ${this.def.duration}`;
    else this.root.querySelector('.gtime').textContent = '';
  }
}
