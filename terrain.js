// Living contour maps. Each landform is a height function; marching squares does the rest.
const Terrain = (() => {
  const hash = (x, y, s) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x, y, s) => {
    const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y;
    const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    const a = hash(X, Y, s), b = hash(X + 1, Y, s), c = hash(X, Y + 1, s), d = hash(X + 1, Y + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, s) => noise(x, y, s) * .55 + noise(x * 2.1, y * 2.1, s + 1) * .3 + noise(x * 4.3, y * 4.3, s + 2) * .15;
  const bump = (x, y, cx, cy, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
  const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // x and y run about -1..1 on the short side. n and m are noise, 0..1. age is 0..1 through the session.
  const forms = {
    tarn(x, y, n, m, age) {
      const r = Math.hypot(x * .85, y + .05) + (n - .5) * .35;
      return .2 + .55 * step(.15, 1.15, r) + .22 * n + .1 * age * (1 - step(.1, .6, r));
    },
    erratic(x, y, n, m, age) {
      const groove = Math.sin((x * .5 + y) * 9 + n * 5) * .035;
      return .2 + n * .22 + groove * (1 - age * .5) + .75 * step(.36, .12, Math.hypot(x - .05, (y - .02) * 1.2) + (m - .5) * .14);
    },
    volcano(x, y, n, m, age) {
      const r = Math.hypot(x, y) + (n - .5) * .32;
      const a = Math.atan2(y, x);
      const flank = Math.max(0, 1 - r * .8);
      return .04 + flank * .98 + Math.sin(a * 7 + n * 6) * .04 * r - .5 * bump(x, y, .02, -.02, .15 + age * .07)
        + .16 * age * bump(x, y, .42, .3, .2);
    },
    stack(x, y, n, m, age) {
      const cliff = step(-.12, -.42, x + (n - .5) * .5) * (.72 + m * .2);
      const thin = .3 - age * .1;
      return Math.max(.08 + n * .2, cliff, .92 * step(thin, thin * .45, Math.hypot(x - .42, y - .02) + (m - .5) * .16));
    },
    // Six hills, one per patient, each as high as the attention you paid.
    you(x, y, n, m, age, paid) {
      let h = .1 + n * .34;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + .5, r = .62;
        h += (.12 + .16 * paid[i]) * age * bump(x, y, Math.cos(a) * r, Math.sin(a) * r, .3 + .05 * paid[i]);
      }
      return h + age * .3 * bump(x, y, 0, 0, .34) + (m - .5) * .1;
    },
    phantom(x, y, n, m, age) {
      const r = Math.hypot(x * .62, y * 1.5) + (n - .5) * .4;
      return .06 + n * .3 + age * .5 * step(.62, .1, r);
    },
  };

  class Sheet {
    constructor(canvas, patient, cells = 96) {
      Object.assign(this, { canvas, p: patient, cells, age: 0, shake: 0, names: [] });
      this.c = canvas.getContext('2d');
    }
    fit() {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (!w || !h) return false;
      if (w === this.w && h === this.h && d === this.d) return true;
      Object.assign(this, { w, h, d });
      this.canvas.width = w * d; this.canvas.height = h * d;
      const size = Math.max(w, h) / this.cells;
      this.gx = Math.ceil(w / size) + 1; this.gy = Math.ceil(h / size) + 1; this.size = size;
      const N = this.gx * this.gy, s = this.p.seed, k = 2 / Math.min(w, h);
      this.X = new Float32Array(N); this.Y = new Float32Array(N);
      this.A = new Float32Array(N); this.B = new Float32Array(N); this.H = new Float32Array(N);
      for (let j = 0, i = 0; j < this.gy; j++) for (let q = 0; q < this.gx; q++, i++) {
        const x = this.X[i] = (q * size - w / 2) * k, y = this.Y[i] = (j * size - h / 2) * k;
        this.A[i] = fbm(x * 1.7 + 20, y * 1.7 + 20, s); this.B[i] = fbm(x * 3.4 + 50, y * 3.4 + 50, s + 9);
      }
      return true;
    }
    heights(t) {
      const { X, Y, A, B, H, age, shake, p } = this, f = forms[p.form];
      if (p.form === 'fault') return this.faultHeights(t);
      for (let i = 0; i < H.length; i++)
        H[i] = f(X[i], Y[i], A[i], B[i], age, this.paid) + shake * .022 * Math.sin(t * 8 + B[i] * 34 + A[i] * 12);
    }
    faultHeights(t) {
      const { X, Y, H, age, shake, p } = this, slip = .25 + age * .75;
      for (let i = 0; i < H.length; i++) {
        const side = X[i] - Y[i] * .28 > 0 ? 1 : -1;
        const x = X[i] + side * slip * .1, y = Y[i] + side * slip * .36;
        H[i] = .12 + fbm(x * 1.5 + 20, y * 1.5 + 20, p.seed) * .95
          + shake * .022 * Math.sin(t * 8 + side * 2 + x * 14 + y * 9);
      }
    }
    // One path of everything above a level, and one path of its edge.
    trace(level, sign = 1) {
      const { H, gx, gy, size } = this, area = new Path2D(), edge = new Path2D();
      for (let j = 0; j < gy - 1; j++) {
        let run = -1;
        for (let q = 0; q < gx; q++) {
          let full = false;
          if (q < gx - 1) {
            const i = j * gx + q;
            const lo = Math.min(H[i], H[i + 1], H[i + gx + 1], H[i + gx]), hi = Math.max(H[i], H[i + 1], H[i + gx + 1], H[i + gx]);
            if (sign > 0 ? hi < level : lo > level) { if (run >= 0) { area.rect(run * size, j * size, (q - run) * size, size); run = -1; } continue; }
            if (sign > 0 ? lo >= level : hi <= level) { if (run < 0) run = q; continue; }
            const v = [H[i], H[i + 1], H[i + gx + 1], H[i + gx]].map(a => (a - level) * sign);
            const up = (v[0] >= 0) + (v[1] >= 0) + (v[2] >= 0) + (v[3] >= 0);
            full = up === 4;
            if (up && !full) {
              const P = [[q, j], [q + 1, j], [q + 1, j + 1], [q, j + 1]], cut = [];
              let first = true;
              const put = (x, y) => { first ? area.moveTo(x * size, y * size) : area.lineTo(x * size, y * size); first = false; };
              for (let k = 0; k < 4; k++) {
                const a = v[k], b = v[(k + 1) % 4], o = P[k], e = P[(k + 1) % 4];
                if (a >= 0) put(o[0], o[1]);
                if ((a >= 0) !== (b >= 0)) {
                  const s = a / (a - b), x = o[0] + (e[0] - o[0]) * s, y = o[1] + (e[1] - o[1]) * s;
                  put(x, y); cut.push([x * size, y * size]);
                }
              }
              area.closePath();
              for (let k = 0; k + 1 < cut.length; k += 2) { edge.moveTo(...cut[k]); edge.lineTo(...cut[k + 1]); }
            }
          }
          if (full && run < 0) run = q;
          if (!full && run >= 0) { area.rect(run * size, j * size, (q - run) * size, size); run = -1; }
        }
      }
      return { area, edge };
    }
    draw(t = 0) {
      if (!this.fit()) return;
      const { c, p, w, h, d } = this, bands = p.bands, L = bands.length;
      this.heights(t);
      c.setTransform(d, 0, 0, d, 0, 0);
      c.lineCap = c.lineJoin = 'round';
      c.fillStyle = bands[0]; c.fillRect(0, 0, w, h);
      for (let i = 1; i < L; i++) {
        const base = .12 + (i / L) * .86, { area, edge } = this.trace(base);
        c.fillStyle = c.strokeStyle = bands[i]; c.lineWidth = .8; c.fill(area); c.stroke(area);
        c.strokeStyle = p.line;
        c.lineWidth = i % 4 === 0 ? 1.7 : .8; c.stroke(edge);
        const mid = this.trace(base + .43 / L); c.lineWidth = .55; c.stroke(mid.edge);
      }
      if (p.form === 'tarn') this.water();
      if (p.form === 'fault') this.faultLine();
      if (p.form === 'phantom') this.phantomMarks();
      if (p.form === 'volcano' && this.plume) this.smoke(t);
      this.names.forEach(n => this.label(n));
    }
    water() {
      const { c } = this, level = .43 - this.age * .11;
      const { area, edge } = this.trace(level, -1);
      c.fillStyle = c.strokeStyle = '#2f7fb5'; c.lineWidth = .8; c.fill(area); c.stroke(area);
      const deep = this.trace(level - .06, -1); c.fillStyle = '#1d6197'; c.fill(deep.area);
      c.strokeStyle = '#0c3a61'; c.lineWidth = 1.6; c.stroke(edge);
    }
    faultLine() {
      const { c, w, h, p } = this, k = Math.min(w, h) / 2, x = y => w / 2 + (y - h / 2) * .28;
      c.strokeStyle = p.ink; c.lineWidth = 4; c.beginPath(); c.moveTo(x(0), 0); c.lineTo(x(h), h); c.stroke();
      // Slip arrows, as geologists draw them.
      for (const s of [-1, 1]) {
        const cx = x(h * .5) + s * k * .13, cy = h * .5, a = k * .16;
        c.save(); c.translate(cx, cy); c.rotate(-.27); c.lineWidth = 3; c.beginPath();
        c.moveTo(0, a * s); c.lineTo(0, -a * s); c.lineTo(s * a * .38, -a * s * .5); c.stroke(); c.restore();
      }
    }
    phantomMarks() {
      const { c, w, h, p, age } = this;
      c.fillStyle = p.ink; c.textAlign = 'center'; c.font = `400 ${Math.max(11, w / 62)}px Overpass, sans-serif`;
      const put = [[w / 2, h / 2]];
      for (let i = 0; i < 60; i++) {
        const x = hash(i, 1, 5) * w, y = hash(i, 2, 5) * h;
        const inside = Math.hypot((x - w / 2) / (w * .34), (y - h / 2) / (h * .26)) < 1;
        if (put.some(([a, b]) => Math.abs(a - x) < 58 && Math.abs(b - y) < 26)) continue;
        put.push([x, y]);
        if (!(inside && age > .5)) c.fillText(1300 + Math.floor(hash(i, 3, 5) * 900), x, y);
      }
      c.strokeStyle = p.ink; c.lineWidth = 1.8; c.setLineDash([3, 7]); c.beginPath();
      for (let i = 0; i <= 70; i++) {
        const a = i / 70 * Math.PI * 2, r = .85 + .3 * noise(Math.cos(a) * 1.6 + 9, Math.sin(a) * 1.6 + 9, 3);
        c[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * r * w * .33, h / 2 + Math.sin(a) * r * h * .25);
      }
      c.stroke(); c.setLineDash([]);
      if (!this.names.length) { c.font = `italic 500 ${Math.max(16, w / 30)}px Alegreya, serif`; c.fillText('E.D.', w / 2, h / 2); }
    }
    smoke(t) {
      const { c, w, h } = this, k = Math.min(w, h);
      for (let i = 0; i < 9; i++) {
        const a = (i + (t * .5) % 1) / 9;
        c.fillStyle = `rgba(255,246,240,${.75 * (1 - a)})`;
        c.beginPath(); c.arc(w / 2 + a * k * .42, h / 2 - a * k * .3, k * (.03 + a * .09), 0, 7); c.fill();
        c.strokeStyle = p.line; c.globalAlpha = .5 * (1 - a); c.lineWidth = 1; c.stroke(); c.globalAlpha = 1;
      }
    }
    label({ text, x, y }) {
      const { c, w, h, p } = this, size = Math.max(17, Math.min(30, w / 21));
      c.font = `italic 500 ${size}px Alegreya, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const half = c.measureText(text).width / 2 + 14, X = Math.min(w - half, Math.max(half, x * w)), Y = y * h;
      c.lineJoin = 'round'; c.strokeStyle = p.halo; c.lineWidth = size * .34; c.strokeText(text, X, Y);
      c.fillStyle = p.ink; c.fillText(text, X, Y); c.textBaseline = 'alphabetic';
    }
  }
  return { Sheet };
})();
