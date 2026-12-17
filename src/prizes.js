// 景品袋：ミニゲームでもらった景品を集めて、ブラウザに保存する（次に開いたときも残る）。
const KEY = 'matsuri-taiko-prizes-v1';

export const RANK_COLOR = { 特賞: '#ffd34d', '1等': '#ff6b5a', '2等': '#6cb6ff', '3等': '#7ee08a', 参加賞: '#c9bfd8' };
const RANK_ORDER = ['特賞', '1等', '2等', '3等', '参加賞'];

export class PrizeBag {
  constructor() {
    try { this.items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { this.items = []; }
    this.btn = document.getElementById('bagbtn');
    this.panel = document.getElementById('bag');
    this.onOpen = () => {}; this.onClose = () => {};
    this.btn.addEventListener('click', (e) => { e.stopPropagation(); this.open(); });
    this.panel.querySelector('.bagclose').addEventListener('click', () => this.close());
    this.panel.addEventListener('click', (e) => { if (e.target === this.panel) this.close(); });
    this._badge();
  }

  get count() { return this.items.reduce((n, it) => n + it.n, 0); }

  /** item = { name, icon, rank, from } */
  add(item) {
    const hit = this.items.find((it) => it.name === item.name && it.rank === item.rank);
    if (hit) { hit.n++; hit.t = Date.now(); } else this.items.push({ ...item, n: 1, t: Date.now() });
    try { localStorage.setItem(KEY, JSON.stringify(this.items)); } catch { /* 保存できない環境 */ }
    this._badge(true);
  }

  _badge(bump = false) {
    this.btn.querySelector('b').textContent = this.count;
    if (bump) { this.btn.classList.remove('bump'); void this.btn.offsetWidth; this.btn.classList.add('bump'); }
  }

  get isOpen() { return !this.panel.hidden; }

  open() {
    const grid = this.panel.querySelector('.baggrid');
    grid.replaceChildren();
    const list = [...this.items].sort((a, b) => RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank) || b.t - a.t);
    if (!list.length) {
      const p = document.createElement('p'); p.className = 'bagempty';
      p.textContent = 'まだ景品はありません。屋台のミニゲームで景品をゲットしよう！';
      grid.append(p);
    }
    for (const it of list) {
      const el = document.createElement('div'); el.className = 'bagitem';
      el.style.setProperty('--rc', RANK_COLOR[it.rank] || '#ccc');
      const ic = document.createElement('div'); ic.className = 'bagicon'; ic.textContent = it.icon;
      const nm = document.createElement('div'); nm.className = 'bagname'; nm.textContent = it.name;
      const rk = document.createElement('div'); rk.className = 'bagrank'; rk.textContent = `${it.rank}・${it.from}`;
      el.append(ic, nm, rk);
      if (it.n > 1) { const n = document.createElement('span'); n.className = 'bagn'; n.textContent = `×${it.n}`; el.append(n); }
      grid.append(el);
    }
    this.panel.querySelector('.bagsum').textContent = `ぜんぶで ${this.count} こ`;
    this.panel.hidden = false;
    this.onOpen();
  }

  close() { if (this.panel.hidden) return; this.panel.hidden = true; this.onClose(); }
}
