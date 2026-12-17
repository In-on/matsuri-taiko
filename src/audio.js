// 音：足音・屋台を調べた音・夜の環境音（人のざわめき＋虫の声）と、篠笛と大太鼓の祭囃子 BGM。
// 固い音（金属・カチッとした打音・電子音っぽい音）は使わない。
// 音声ファイルは使わず、Web Audio でその場で合成する（読み込みが軽く、オフラインでも鳴る）。
// ブラウザの決まりで、最初のタップ／クリックの中で start() を呼ぶまで音は出ない。

const D5 = 587.33;                       // 篠笛の基準音（レ）
export const hz = (semi) => D5 * Math.pow(2, semi / 12);

// 陽音階（レ ミ ソ ラ シ）でつくったオリジナルの旋律。[半音（D5 から）, 長さ（8分音符いくつ）]、null は休み。
export const PHRASES = {
  A: [[12, 2], [14, 1], [12, 1], [9, 2], [7, 2], [9, 1], [12, 1], [9, 1], [7, 1], [5, 4],
      [7, 2], [9, 1], [7, 1], [5, 2], [2, 2], [0, 6], [null, 2]],
  B: [[5, 2], [7, 2], [9, 2], [12, 2], [14, 3], [12, 1], [9, 2], [12, 2],
      [9, 1], [7, 1], [5, 2], [7, 2], [9, 2], [7, 6], [null, 2]],
  C: [[12, 1], [14, 1], [17, 2], [14, 2], [12, 2], [9, 2], [12, 1], [9, 1], [7, 4],
      [5, 1], [7, 1], [9, 2], [7, 1], [5, 1], [2, 2], [0, 6], [null, 2]],
};
export const ORDER = ['A', 'B', 'A', 'C'];
export const EIGHTH = 60 / 116 / 2;             // 116 BPM
// 1小節（8分音符×8）ごとのリズム。1 = 強く、0.5 = 弱く、0 = なし
const TAIKO = [[1, 0, 0, 0.6, 0, 0, 1, 0], [1, 0, 0, 0.6, 0, 0, 1, 0], [1, 0, 0, 0.6, 0, 0, 1, 0], [1, 0, 0.7, 0.8, 0.9, 0, 1, 0.6]];

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('matsuri-muted') === '1';
    this.plazaNear = 0;   // 0（入口）〜1（広場の門の前）
  }

  get ready() { return !!this.ctx; }

  /** ユーザー操作の中で呼ぶ */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.7; this.sfx.connect(this.master);
    this.amb = ctx.createGain(); this.amb.gain.value = 0.22; this.amb.connect(this.master);

    // BGM は広場の方から聞こえる：遠いと小さくこもり、近づくとはっきりする
    this.bgm = ctx.createGain(); this.bgm.gain.value = 0.2;
    this.bgmLP = ctx.createBiquadFilter(); this.bgmLP.type = 'lowpass'; this.bgmLP.frequency.value = 2500;
    this.bgm.connect(this.bgmLP).connect(this.master);
    // 夜の空気感を出す短い残響
    this.verb = ctx.createConvolver();
    this.verb.buffer = this._impulse(1.6);
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    this.bgm.connect(this.verb); this.verb.connect(wet).connect(this.bgmLP);

    this.noise = this._noiseBuffer(2);
    this._ambience();
    this._startMusic();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('matsuri-muted', m ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  /** 毎フレーム：広場への近さで BGM の音量とこもり具合を変える。ミニゲーム中は控えめにする */
  update(near) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const duck = this.musicOff ? 0 : this.inGame ? 0.35 : 1;
    this.bgm.gain.setTargetAtTime((0.16 + near * 0.26) * duck, t, 0.3);
    this.amb.gain.setTargetAtTime(this.inGame ? 0.1 : 0.22, t, 0.4);
    this.bgmLP.frequency.setTargetAtTime(1600 + near * 6000, t, 0.3);
  }

  // ---------------------------------------------------------------- 効果音
  /** 石畳の足音：草履・スニーカーで踏む、低く鈍い「トッ」。高い音は入れない */
  step(running = false) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const v = (running ? 0.75 : 0.55) * (0.85 + Math.random() * 0.3);
    // かかと：低くこもったノイズ（ローパスで高い成分を落とす）
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = 380 + Math.random() * 120; lp.Q.value = 0.8;
    const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(lp).connect(lp2).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 1.5, 0.2);
    // 体重がのる「ドッ」
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(v * 0.6, t + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g2).connect(this.sfx);
    o.start(t); o.stop(t + 0.15);
    // つま先が離れるときの小さなこすれ（ごく弱く、こもらせる）
    const s2 = ctx.createBufferSource(); s2.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.9;
    const g3 = ctx.createGain();
    const t2 = t + 0.07 + Math.random() * 0.03;
    g3.gain.setValueAtTime(0, t2); g3.gain.linearRampToValueAtTime(v * 0.12, t2 + 0.03);
    g3.gain.exponentialRampToValueAtTime(0.001, t2 + 0.12);
    s2.connect(bp).connect(g3).connect(this.sfx);
    s2.start(t2, Math.random() * 1.5, 0.16);
  }

  /** 屋台を調べたときの、やわらかい「ポ」 */
  pop() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.25);
  }

  /** ミニゲーム用：太鼓（dest に出す） */
  drum(t, v, dest) { this._taiko(t, v, dest); }
  /** ミニゲーム用：篠笛の1音 */
  flute(f, t, dur, dest) { const b = this.bgm; if (dest) this.bgm = dest; try { this._flute(f, t, dur); } finally { this.bgm = b; } }

  /** 通行止めに来たとき：固い音は鳴らさない */
  chain() {}

  // ---------------------------------------------------------------- 環境音
  _ambience() {
    const ctx = this.ctx;
    // 人のざわめき：低めの帯域のノイズを、ゆっくり揺らす
    const crowd = ctx.createBufferSource(); crowd.buffer = this.noise; crowd.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.18;
    lfo.connect(lfoG).connect(g.gain);
    crowd.connect(bp).connect(lp).connect(g).connect(this.amb);
    crowd.start(); lfo.start();
    // 遠くの虫の声：電子音にならないよう、ノイズを細い帯域で鳴らしてごく小さく
    const cricket = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime;
      const n = 2 + Math.floor(Math.random() * 3), f = 3200 + Math.random() * 400;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(this.amb); }
      for (let i = 0; i < n; i++) {
        const tt = t + i * 0.14;
        const src = ctx.createBufferSource(); src.buffer = this.noise;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 18;
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0, tt);
        g2.gain.linearRampToValueAtTime(0.08, tt + 0.045);
        g2.gain.linearRampToValueAtTime(0, tt + 0.11);
        src.connect(bp).connect(g2).connect(pan || this.amb);
        src.start(tt, Math.random() * 1.5, 0.12);
      }
      setTimeout(cricket, 1800 + Math.random() * 4000);
    };
    setTimeout(cricket, 1200);
  }

  // ---------------------------------------------------------------- 祭囃子
  _startMusic() {
    // 先読みスケジューラー：0.25 秒先までの音を予約し続ける
    const notes = [];
    for (const k of ORDER) {
      let pos = 0;
      for (const [semi, len] of PHRASES[k]) { notes.push({ semi, len }); pos += len; }
    }
    this.seq = { notes, ni: 0, noteT: this.ctx.currentTime + 0.4, beat: 0, beatT: this.ctx.currentTime + 0.4 };
    this.timer = setInterval(() => this._schedule(), 50);
  }

  _schedule() {
    const ctx = this.ctx, s = this.seq;
    if (!ctx || ctx.state !== 'running') return;
    const ahead = ctx.currentTime + 0.3;
    if (s.noteT < ctx.currentTime - 1) { s.noteT = s.beatT = ctx.currentTime + 0.1; }  // タブが裏に回っていたとき
    const play = !this.musicOff;   // 太鼓のミニゲーム中は、通りの祭囃子を止める
    while (s.noteT < ahead) {
      const n = s.notes[s.ni];
      if (play && n.semi !== null) this._flute(hz(n.semi), s.noteT, n.len * EIGHTH);
      s.noteT += n.len * EIGHTH;
      s.ni = (s.ni + 1) % s.notes.length;
    }
    while (s.beatT < ahead) {
      const bar = Math.floor(s.beat / 8) % 4, i = s.beat % 8;
      const tk = TAIKO[bar][i];
      if (play && tk) this._taiko(s.beatT, tk);   // 固い音（鉦・締太鼓）は使わず、笛とやわらかい大太鼓だけ
      s.beatT += EIGHTH;
      s.beat++;
    }
  }

  /** 篠笛：澄んだ音＋息の音、出だしは少し下から上がり、長い音にはビブラート */
  _flute(f, t, dur) {
    const ctx = this.ctx;
    const end = t + dur * 0.95;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.94, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2 * 0.94, t);
    o2.frequency.exponentialRampToValueAtTime(f * 2, t + 0.045);
    if (dur > 0.5) {
      const vib = ctx.createOscillator(); vib.frequency.value = 5.6;
      const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6);
      vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
      vib.start(t); vib.stop(end + 0.05);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.03);
    g.gain.setTargetAtTime(0.24, t + 0.05, 0.1);
    g.gain.setTargetAtTime(0, end - 0.04, 0.025);
    const g2 = ctx.createGain(); g2.gain.value = 0.06;
    o.connect(g).connect(this.bgm);
    o2.connect(g2).connect(g);
    // 息の音
    const br = ctx.createBufferSource(); br.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 4;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.12, t); bg.gain.setTargetAtTime(0.035, t + 0.03, 0.05); bg.gain.setTargetAtTime(0, end - 0.04, 0.025);
    br.connect(bp).connect(bg).connect(this.bgm);
    o.start(t); o2.start(t); br.start(t, Math.random(), dur + 0.1);
    o.stop(end + 0.15); o2.stop(end + 0.15);
  }

  /** 大太鼓「ドン」 */
  _taiko(t, v, dest = this.bgm) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7 * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 0.55);
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.25 * v, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    n.connect(lp).connect(ng).connect(dest); n.start(t, Math.random(), 0.1);
  }

  // ---------------------------------------------------------------- utils
  _noiseBuffer(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  _impulse(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * 0.5;
    }
    return b;
  }
}
