// 祭り太鼓：タイトル画面（難しさを選ぶ）→ ゲーム → 結果 → タイトル。景品は景品袋に保存される。
import { view, goFullscreenLandscape } from './viewport.js';
import { GameHost, VW, VH } from './engine.js';
import { Scene } from './scene.js';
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
const NOTE = ['ゆっくり・印が少なめ', 'トルコ行進曲をまるごと', '速い！連打だらけ'];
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
    ? '赤い印は赤、青い印は青のボタン。左右から来たら左右、上から来たら上のボタン！'
    : '左：D＝青・F＝赤　右：J＝赤・K＝青　上：スペース ・ 1 2 3 キーで難しさを選ぶ';
}
renderLevels();
addEventListener('keydown', (e) => {
  if (games.active || bag.isOpen) return;
  const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
  if (i >= 0) document.querySelectorAll('.lv')[i].click();
  if (e.code === 'KeyB') bag.open();
  if (e.code === 'KeyM') soundBtn.click();
});

// ---------------------------------------------------------------- タイトルの背景（ゲームと同じ神社の舞台）
const cv = document.getElementById('bg'), c = cv.getContext('2d');
const scene = new Scene();
let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = view.w; H = view.h;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  k = Math.max(W / VW, H / VH);          // タイトルは画面いっぱいに（はみ出しは切る）
  ox = (W - VW * k) / 2; oy = (H - VH * k) / 2;
}
view.onChange(resize); resize();
const sparks = [];
let nextFw = 0.8;
function firework(x, y) {
  const hue = Math.random() * 360, n = 50;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = 170 + Math.random() * 70;
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.5 + Math.random() * 0.5, t: 0, hue });
  }
}
let last = performance.now(), T = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (games.active) return;   // ゲーム中は描かない
  T += dt;
  scene.update(dt);
  const L = -ox / k, R = VW + ox / k, Tp = -oy / k, B = VH + oy / k;
  c.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  scene.drawBackground(c, L, Tp, R, B, Math.min(2.5, k * dpr));
  // 花火
  nextFw -= dt;
  if (nextFw <= 0) { firework(VW * (0.12 + Math.random() * 0.76), 60 + Math.random() * 120); nextFw = 1.2 + Math.random() * 1.4; }
  c.globalCompositeOperation = 'lighter';
  for (const p of sparks) {
    p.t += dt; p.vy += 80 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
    const a = Math.max(0, 1 - p.t / p.life);
    c.fillStyle = `hsla(${p.hue},100%,${60 + a * 20}%,${a})`; c.beginPath(); c.arc(p.x, p.y, 2.4 + a * 2, 0, 7); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t > sparks[i].life) sparks.splice(i, 1);
  scene.drawLights(c, L, R, T, 0, 0);
  // 文字が読みやすいよう、真ん中を少し暗く
  const vg = c.createRadialGradient(VW / 2, VH / 2, 80, VW / 2, VH / 2, 560);
  vg.addColorStop(0, 'rgba(10,4,16,.55)'); vg.addColorStop(1, 'rgba(10,4,16,0)');
  c.fillStyle = vg; c.fillRect(L, Tp, R - L, B - Tp);
  scene.drawPetals(c);
}
requestAnimationFrame(frame);

window.taiko = { games, bag, audio, LEVELS };
