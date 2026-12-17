// ミニゲームの効果音。すべてやわらかい音（金属音・カチッとした固い音・電子音っぽい音は使わない）。
// audio（systems/audio.js）の AudioContext と効果音バスを借りて、その場で合成する。

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];   // 明るい五音音階

export class Sfx {
  constructor(audio) { this.audio = audio; }
  get ctx() { return this.audio.ctx; }
  get out() { return this.audio.sfx; }

  _env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
  }

  /** やわらかい正弦波の音（木琴をフェルトで叩いたような丸い音） */
  tone(freq, { vol = 0.18, a = 0.012, d = 0.35, type = 'sine', when = 0, slide = 1, lp = 2400 } = {}) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + a + d);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
    const g = ctx.createGain(); this._env(g, t, vol, a, d);
    o.connect(f).connect(g).connect(this.out);
    o.start(t); o.stop(t + a + d + 0.05);
  }

  /** ノイズの音（水・風・紙など）。bp: 中心の周波数、q: 帯域の細さ */
  noise({ vol = 0.2, a = 0.01, d = 0.2, bp = 800, q = 0.8, lp = 3000, when = 0, sweep = 1 } = {}) {
    const ctx = this.ctx; if (!ctx || !this.audio.noise) return;
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = this.audio.noise;
    const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(bp, t); b.Q.value = q;
    if (sweep !== 1) b.frequency.exponentialRampToValueAtTime(bp * sweep, t + a + d);
    const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
    const g = ctx.createGain(); this._env(g, t, vol, a, d);
    s.connect(b).connect(l).connect(g).connect(this.out);
    s.start(t, Math.random() * 1.2, a + d + 0.05);
  }

  /** 五音音階の n 番目（連続で当てると音が上がっていく） */
  note(n, opts) { this.tone(440 * Math.pow(2, (PENTA[Math.min(n, PENTA.length - 1)] - 9) / 12), opts); }

  tap() { this.tone(520, { vol: 0.1, d: 0.12, slide: 0.8 }); }
  select() { this.tone(660, { vol: 0.12, d: 0.16 }); this.tone(880, { vol: 0.08, d: 0.2, when: 0.06 }); }
  /** 投げる・撃つ：低く短い風の音 */
  whoosh(v = 1) { this.noise({ vol: 0.18 * v, a: 0.03, d: 0.18, bp: 700, q: 0.9, lp: 1600, sweep: 0.5 }); }
  /** コルク銃の「ポン」：空気が抜けるやわらかい音 */
  cork() { this.tone(240, { vol: 0.25, a: 0.004, d: 0.12, slide: 0.55 }); this.noise({ vol: 0.12, a: 0.003, d: 0.08, bp: 500, lp: 1400 }); }
  /** 物に当たった「トン」 */
  thud(v = 1) { this.tone(140, { vol: 0.32 * v, a: 0.005, d: 0.18, slide: 0.6, lp: 900 }); this.noise({ vol: 0.12 * v, a: 0.003, d: 0.07, bp: 380, lp: 900 }); }
  /** 布や幕に当たった「ポスッ」 */
  puff() { this.noise({ vol: 0.16, a: 0.005, d: 0.12, bp: 420, q: 0.7, lp: 1000 }); }
  /** 水の音 */
  splash(v = 1) { this.noise({ vol: 0.22 * v, a: 0.01, d: 0.35, bp: 900, q: 0.6, lp: 2200, sweep: 0.6 }); this.tone(300, { vol: 0.05 * v, d: 0.15, slide: 1.6 }); }
  drip() { this.tone(700 + Math.random() * 300, { vol: 0.07, a: 0.004, d: 0.1, slide: 1.5 }); }
  /** 紙が破れる */
  tear() { this.noise({ vol: 0.2, a: 0.01, d: 0.3, bp: 1300, q: 1.4, lp: 2600, sweep: 0.7 }); }
  /** 風船が割れる：こもった「ポン」 */
  balloon() { this.noise({ vol: 0.42, a: 0.002, d: 0.16, bp: 600, q: 0.5, lp: 1800 }); this.tone(180, { vol: 0.25, a: 0.003, d: 0.14, slide: 0.5 }); }
  /** 缶が倒れる：金属音にならないよう低くこもらせた「コロン」 */
  can(v = 1) { this.tone(330 + Math.random() * 60, { vol: 0.14 * v, a: 0.004, d: 0.2, slide: 0.85, lp: 900 }); this.thud(0.5 * v); }
  /** ポイントが入った（連続で上がる） */
  good(combo = 0) { this.note(3 + combo, { vol: 0.17, d: 0.4 }); this.note(5 + combo, { vol: 0.09, d: 0.45, when: 0.07 }); }
  /** 外れ */
  miss() { this.tone(300, { vol: 0.12, d: 0.3, slide: 0.7 }); }
  /** カウントダウン */
  tick(last = false) { this.tone(last ? 880 : 587, { vol: 0.15, d: last ? 0.5 : 0.18 }); }
  /** 割れる・失敗 */
  crack() { this.noise({ vol: 0.25, a: 0.003, d: 0.2, bp: 900, q: 1.2, lp: 2000 }); this.tone(200, { vol: 0.15, d: 0.3, slide: 0.6 }); }
  /** 太鼓：ドン（面）とトン（縁を軽く） */
  don(v = 1) {
    const ctx = this.ctx; if (!ctx) return;
    this.audio.drum?.(ctx.currentTime, v, this.out);
  }
  ka() { this.tone(420, { vol: 0.16, a: 0.003, d: 0.09, slide: 0.8, lp: 1100 }); }
  /** 景品ゲットの短いファンファーレ（篠笛風） */
  fanfare(big = false) {
    const seq = big ? [7, 9, 12, 14, 16, 19, 21, 24] : [9, 12, 14, 16];
    seq.forEach((s, i) => this.tone(587.33 * Math.pow(2, (s - 12) / 12), { vol: 0.13, a: 0.02, d: big && i === seq.length - 1 ? 0.9 : 0.25, when: i * 0.09, type: 'triangle', lp: 2600 }));
  }
  /** 回転・きらきら（くじ・景品の登場） */
  sparkle() { for (let i = 0; i < 5; i++) this.note(5 + i, { vol: 0.07, d: 0.3, when: i * 0.05 }); }
  /** 引っぱる・ばねを縮める */
  stretch(v) { this.tone(160 + v * 260, { vol: 0.05, a: 0.02, d: 0.08, lp: 900 }); }
}
