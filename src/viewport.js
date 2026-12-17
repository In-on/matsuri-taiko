// 画面の向き：スマホを縦に持っていても、ゲーム全体（#stage）を 90° 回して横画面で表示する。
// 回しているあいだ、ゲームの中の座標（view.w × view.h）と、指の位置（clientX/Y）の対応は toStage() で変換する。
// 端末を実際に横にすれば回転は自動で外れる。Android は最初のタップで全画面＋横向き固定も試みる。

const stage = document.getElementById('stage');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export const view = {
  w: innerWidth, h: innerHeight, rotated: false,
  listeners: new Set(),
  onChange(fn) { this.listeners.add(fn); },
  /** 画面上の座標 → ゲーム（#stage）内の座標 */
  toStage(cx, cy) { return this.rotated ? { x: cy, y: innerWidth - cx } : { x: cx, y: cy }; },
  /** 画面上の移動量 → ゲーム内の移動量 */
  delta(dx, dy) { return this.rotated ? { x: dy, y: -dx } : { x: dx, y: dy }; },
};

function apply() {
  const portrait = innerHeight > innerWidth;
  const rot = isTouch && portrait;
  view.rotated = rot;
  view.w = rot ? innerHeight : innerWidth;
  view.h = rot ? innerWidth : innerHeight;
  document.body.classList.toggle('rot', rot);
  stage.style.width = view.w + 'px';
  stage.style.height = view.h + 'px';
  for (const fn of view.listeners) fn(view);
}
apply();
addEventListener('resize', apply);
addEventListener('orientationchange', () => setTimeout(apply, 120));
screen.orientation?.addEventListener?.('change', () => setTimeout(apply, 120));

/** 最初のタップの中で呼ぶ：全画面＋横向き固定（対応していない端末では、回転表示のまま遊べる） */
export async function goFullscreenLandscape() {
  if (!isTouch) return;
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
  } catch (e) { /* iPhone の Safari などは非対応 */ }
  try { await screen.orientation?.lock?.('landscape'); } catch (e) { /* 非対応 */ }
  setTimeout(apply, 200);
}
