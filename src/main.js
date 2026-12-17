// 祭り太鼓：タイトル画面（難しさを選ぶ）→ ゲーム → 結果 → タイトル。景品は景品袋に保存される。
import { view, goFullscreenLandscape } from './viewport.js';
import { GameHost } from './engine.js';
import { Sfx } from './sfx.js';
import { PrizeBag } from './prizes.js';
import { Audio } from './audio.js';
import { LEVELS } from './taiko.js';

const audio = new Audio();
const sfx = new Sfx(audio);
const bag = new PrizeBag();
const title = document.getElementById('title');
const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------------------------------------------------------------- 音
const soundBtn = document.getElementById('sound');
const showSound = () => { soundBtn.textContent = audio.muted ? '×' : '♪'; soundBtn.style.opacity = audio.muted ? 0.6 : 1; };
soundBtn.addEventListener('click', (e) => { e.stopPropagation(); audio.start(); audio.setMuted(!audio.muted); showSound(); });
showSound();
// 最初のタップで音を鳴らし始める（ブラウザの決まり）。スマホは全画面＋横向きも試す
addEventListener('pointerdown', () => { audio.start(); }, { once: true, capture: true });
setInterval(() => audio.update(0.7), 250);

// ---------------------------------------------------------------- ゲーム
const games = new GameHost({
  audio, sfx, bag,
  onOpen: () => { title.hidden = true; soundBtn.hidden = true; },
  onClose: () => { title.hidden = false; soundBtn.hidden = false; renderLevels(); },
});
document.querySelector('#game .gx').setAttribute('aria-label', 'タイトルへもどる');
bag.onOpen = () => audio.start();

const STARS = ['★☆☆', '★★☆', '★★★'];
const NOTE = ['ゆっくり・印が少なめ', '祭囃子をまるごと1曲', '速い！連打だらけ'];
function renderLevels() {
  const box = document.getElementById('levels');
  box.innerHTML = '';
  LEVELS.forEach((def, i) => {
    const best = +localStorage.getItem('matsuri-best-' + def.id) || 0;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv ' + ['easy', 'normal', 'hard'][i];
    b.innerHTML = `<b>${def.level}</b><span class="stars">${STARS[i]}</span><small>${NOTE[i]}</small><small>印 ${def.notes} こ ・ 特賞 ${def.ranks[0].icon}</small><span class="best">${best ? `さいこう ${best.toLocaleString()} 点` : 'まだ遊んでいない'}</span>`;
    b.addEventListener('click', () => { audio.start(); goFullscreenLandscape(); sfx.select(); games.open(def, def.title); });
    box.appendChild(b);
  });
  document.getElementById('howto').textContent = touch
    ? '画面の左半分で左の太鼓、右半分で右の太鼓。金色の「両」は両方いっしょに！'
    : 'F キーで左、J キーで右。金色の「両」は両方いっしょに！ ・ 1 2 3 キーで難しさを選ぶ';
}
renderLevels();
addEventListener('keydown', (e) => {
  if (games.active || bag.isOpen) return;
  const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
  if (i >= 0) document.querySelectorAll('.lv')[i].click();
  if (e.code === 'KeyB') bag.open();
  if (e.code === 'KeyM') soundBtn.click();
});

// ---------------------------------------------------------------- タイトルの背景（夜空・提灯・花火・やぐら）
const cv = document.getElementById('bg'), c = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = view.w; H = view.h;
  cv.width = W * dpr; cv.height = H * dpr;
}
view.onChange(resize); resize();

const starsBg = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.6, r: Math.random() * 1.4 + 0.3, p: Math.random() * 6 }));
const sparks = [];
let nextFw = 1;
function firework(x, y) {
  const hue = Math.random() * 360, n = 46;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = 90 + Math.random() * 60;
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.6 + Math.random() * 0.5, t: 0, hue });
  }
}
function lantern(x, y, s, t, i) {
  const sw = Math.sin(t * 1.3 + i) * 0.06;
  c.save(); c.translate(x, y); c.rotate(sw);
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(0, s * 0.9, 2, 0, s * 0.9, s * 2.4);
  g.addColorStop(0, 'rgba(255,150,60,.45)'); g.addColorStop(1, 'rgba(255,120,40,0)');
  c.fillStyle = g; c.fillRect(-s * 2.4, -s * 1.5, s * 4.8, s * 4.8);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#222'; c.fillRect(-s * 0.35, 0, s * 0.7, s * 0.18); c.fillRect(-s * 0.35, s * 1.62, s * 0.7, s * 0.18);
  const lg = c.createRadialGradient(-s * 0.2, s * 0.7, 2, 0, s * 0.9, s * 0.8);
  lg.addColorStop(0, '#ffe2a0'); lg.addColorStop(0.5, '#ff6a2a'); lg.addColorStop(1, '#a8200c');
  c.fillStyle = lg; c.beginPath(); c.ellipse(0, s * 0.9, s * 0.62, s * 0.76, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(80,10,0,.35)'; c.lineWidth = 1;
  for (let k = -2; k <= 2; k++) { c.beginPath(); c.ellipse(0, s * 0.9 + k * s * 0.26, s * 0.62 * Math.cos(k * 0.38), s * 0.06, 0, 0, Math.PI * 2); c.stroke(); }
  c.restore();
}
let last = performance.now(), T = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (games.active) return;   // ゲーム中は描かない
  T += dt;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0a24'); sky.addColorStop(0.6, '#2a1438'); sky.addColorStop(1, '#4a1a20');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  for (const s of starsBg) { c.globalAlpha = 0.4 + 0.4 * Math.sin(T * 2 + s.p); c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x * W, s.y * H, s.r, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  // 花火
  nextFw -= dt;
  if (nextFw <= 0) { firework(W * (0.15 + Math.random() * 0.7), H * (0.12 + Math.random() * 0.22)); nextFw = 1.4 + Math.random() * 1.6; }
  c.globalCompositeOperation = 'lighter';
  for (const p of sparks) {
    p.t += dt; p.vy += 60 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
    const a = Math.max(0, 1 - p.t / p.life);
    c.fillStyle = `hsla(${p.hue},100%,${60 + a * 20}%,${a})`; c.beginPath(); c.arc(p.x, p.y, 1.6 + a * 1.4, 0, 7); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t > sparks[i].life) sparks.splice(i, 1);
  // 遠くのやぐらと人の影
  const gy = H * 0.86;
  c.fillStyle = '#12081a';
  c.fillRect(W / 2 - 70, gy - 150, 140, 18); c.fillRect(W / 2 - 60, gy - 132, 10, 132); c.fillRect(W / 2 + 50, gy - 132, 10, 132);
  c.beginPath(); c.moveTo(W / 2 - 90, gy - 150); c.lineTo(W / 2, gy - 196); c.lineTo(W / 2 + 90, gy - 150); c.fill();
  for (let i = 0; i < 26; i++) {
    const x = (i / 25) * (W + 60) - 30, h = 50 + ((i * 37) % 30), bob = Math.abs(Math.sin(T * 3.9 + i)) * 5;
    c.beginPath(); c.arc(x, gy - h - bob, 13, 0, 7); c.fill(); c.fillRect(x - 15, gy - h + 8 - bob, 30, h);
  }
  c.fillStyle = '#0a0410'; c.fillRect(0, gy, W, H - gy);
  // 提灯のひもと提灯
  const n = Math.max(6, Math.round(W / 110)), s = Math.min(26, H * 0.05);
  c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 2;
  c.beginPath(); for (let i = 0; i <= 40; i++) { const x = (i / 40) * W; c.lineTo(x, 40 + Math.sin((i / 40) * Math.PI * n) * -8 + 10); } c.stroke();
  for (let i = 0; i < n; i++) lantern(((i + 0.5) / n) * W, 44, s, T, i);
}
requestAnimationFrame(frame);

window.taiko = { games, bag, audio, LEVELS };
