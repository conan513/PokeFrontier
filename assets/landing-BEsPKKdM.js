const __vite__mapDeps = (
  i,
  m = __vite__mapDeps,
  d = m.f ||
    (m.f = [
      "assets/main-DMtqJSTg.js",
      "assets/aspect-DRAqWgaR.js",
      "assets/src-MHw_pOCf.js",
      "assets/authoredworld-Dfe1QTEb.js",
      "assets/src-C44daruO.js",
      "assets/three-ChwYLZ-A.js",
      "assets/i18n-CZk-z1vk.js",
      "assets/wallstyles-D68Odr_N.js",
      "assets/status-badge-BhmS4q11.js",
      "assets/server-url-D7S2TG3L.js",
      "assets/esc-mMJvz6AN.js",
      "assets/data-DfFjPJYl.js",
      "assets/src-CFQUBJwV.js",
      "assets/stale-2fqKJW-q.js",
      "assets/uitext-Bb_9_dbJ.js",
      "assets/authoredworld-CHmZTSnG.css",
      "assets/ranger-rig-Cl2fnsKl.js",
      "assets/dsflora-Bvjw3Ug9.js",
      "assets/staff-places-BZF6XKqD.js",
      "assets/main-CU-AJVol.css",
    ]),
) => i.map((i) => d[i]);
import { D as e, E as t, N as n } from "./src-MHw_pOCf.js";
import {
  a as r,
  c as i,
  d as a,
  i as o,
  l as s,
  n as c,
  o as l,
  r as u,
  s as d,
  t as f,
} from "./status-badge-BhmS4q11.js";
import {
  c as p,
  f as m,
  o as h,
  p as g,
  t as _,
  u as v,
} from "./i18n-CZk-z1vk.js";
/* empty css                */ import { r as y } from "./server-url-D7S2TG3L.js";
import { n as b } from "./stale-2fqKJW-q.js";
import { t as x } from "./esc-mMJvz6AN.js";
var S = [
    `s0`,
    `s1`,
    `s2`,
    `sun`,
    `cl`,
    `cls`,
    `m1`,
    `m2`,
    `haze`,
    `wood`,
    `h1`,
    `h2`,
    `h3`,
    `b1`,
    `b2`,
    `b3`,
    `k`,
    `p0`,
    `p1`,
    `p2`,
    `glow`,
  ],
  C = (e) => [
    parseInt(e.slice(1, 3), 16),
    parseInt(e.slice(3, 5), 16),
    parseInt(e.slice(5, 7), 16),
  ],
  w = (e) =>
    Object.fromEntries(
      e
        .trim()
        .split(/\s+/)
        .map((e, t) => [S[t], C(e)]),
    ),
  T = w(
    `#5f9fd6 #94c2e6 #d4e6ee #fff6c8 #f8faf8 #b4cce0 #6893bd #507fae #c4d9e6 #4f8c92 #b4dc66 #7cc04a #3c8a5c #2a6650 #4c9a4c #a6d058 #3f8a3c #e6c094 #c48c68 #f4dcbc #ffe27a`,
  ),
  E = w(
    `#4a4488 #b06e96 #f2b08a #ffb070 #fbd2b4 #a87898 #8a72a0 #6a5c90 #eab09a #4e5a76 #d0bc66 #8e9c50 #4a6a52 #2c4644 #587a48 #b6b25a #4a6a3a #dcac8c #a87262 #ecccb0 #ffd878`,
  ),
  D = w(
    `#0a1330 #192b5a #2c4476 #f4f0d0 #4a5a88 #2c3a66 #2e4470 #23375e #34507c #1a3448 #2f5c52 #224a44 #16343a #0e282c #1c463c #376650 #18382f #6a6c84 #4a4c64 #8a8ca4 #ffd870`,
  ),
  ee = w(
    `#5868a6 #c4a6c8 #f8dcc4 #ffe0b0 #fff2ec #c4a6c0 #8c96c6 #6c78aa #f0d4cc #5a7a8c #a8d072 #6eaa58 #3e7a5e #2a5a52 #4a8a52 #a4cc72 #3e7a48 #e4c0a4 #b88a78 #f2dccc #ffe08a`,
  ),
  O = [
    [0, D],
    [4.5, D],
    [6, ee],
    [7.5, T],
    [16.5, T],
    [18.5, E],
    [20, D],
    [24, D],
  ],
  k = (e, t, n) => [0, 1, 2].map((r) => Math.round(e[r] + (t[r] - e[r]) * n)),
  A = ([e, t, n], r = 1) =>
    r === 1 ? `rgb(${e},${t},${n})` : `rgba(${e},${t},${n},${r})`;
function te(e) {
  let t = 0;
  for (; t < O.length - 2 && O[t + 1][0] <= e;) t++;
  let [n, r] = O[t],
    [i, a] = O[t + 1],
    o = Math.min(1, Math.max(0, (e - n) / (i - n))),
    s = {};
  for (let e of S) s[e] = k(r[e], a[e], o);
  return {
    p: s,
    night:
      e < 4.5 || e >= 20
        ? 1
        : e < 6
          ? 1 - (e - 4.5) / 1.5
          : e >= 18.5
            ? (e - 18.5) / 1.5
            : 0,
  };
}
var j = (e, t = 0) => {
    let n = (e * 374761393 + t * 668265263) | 0;
    return (
      (n = Math.imul(n ^ (n >>> 13), 1274126177)),
      ((n ^ (n >>> 16)) >>> 0) / 4294967296
    );
  },
  M = 1200,
  N = Math.PI * 2,
  P = (e, t) =>
    t.reduce((t, [n, r, i]) => t + r * Math.sin((N * n * e) / M + i), 0),
  F = (e, t) =>
    t.reduce(
      (t, [n, r, i, a]) =>
        t + r * (0.5 + 0.5 * Math.sin((N * n * e) / M + i)) ** a,
      0,
    ),
  ne = class {
    canvas;
    hourOf;
    g;
    W = 0;
    H = 0;
    u = 1;
    sky0 = 0;
    p = T;
    night = 0;
    cam;
    t = 0;
    last = 0;
    raf = 0;
    running = !1;
    still = matchMedia(`(prefers-reduced-motion: reduce)`).matches;
    clouds = [];
    puffs = new Map();
    puffKey = ``;
    bushes = [];
    flock = null;
    nextFlock = 2;
    constructor(e, t) {
      ((this.canvas = e),
        (this.hourOf = t),
        (this.g = e.getContext(`2d`, { alpha: !1 })),
        (this.cam = j(Math.floor(Date.now() / 864e5)) * M));
      for (let e = 0; e < 7; e++)
        this.clouds.push({
          x: (e + j(e, 7) * 0.6) * (M / 7),
          y: 8 + j(e, 8) * 52,
          w: 70 + j(e, 9) * 90,
          v: 1 + j(e, 10) * 1.6,
          seed: e,
        });
      for (let e = 0; e < 14; e++)
        j(e, 20) > 0.2 &&
          this.bushes.push({
            x: (e + j(e, 21) * 0.7) * (M / 14),
            s: 0.75 + j(e, 22) * 0.6,
            seed: e,
            shake: 0,
          });
    }
    resize() {
      let e = this.canvas.getBoundingClientRect(),
        t = Math.min(2, devicePixelRatio || 1),
        n = Math.max(1, Math.round(e.width * t)),
        r = Math.max(1, Math.round(e.height * t));
      (n !== this.W || r !== this.H) &&
        ((this.W = n),
        (this.H = r),
        (this.canvas.width = n),
        (this.canvas.height = r),
        (this.u = Math.min(r / 240, n / 260)),
        (this.sky0 = r - 200 * this.u),
        (this.puffKey = ``),
        (!this.running || this.still) && this.frame(performance.now()));
    }
    start() {
      if (this.running) return;
      if (((this.running = !0), (this.last = performance.now()), this.still)) {
        this.frame(this.last);
        return;
      }
      let e = (t) => {
        this.running && (this.frame(t), (this.raf = requestAnimationFrame(e)));
      };
      this.raf = requestAnimationFrame(e);
    }
    stop() {
      ((this.running = !1), cancelAnimationFrame(this.raf));
    }
    free() {
      (this.stop(),
        (this.W = this.H = 0),
        (this.canvas.width = this.canvas.height = 1));
      for (let e of this.puffs.values()) e.width = 0;
      (this.puffs.clear(), (this.puffKey = ``));
    }
    each(e, t, n, r) {
      let i = this.W / this.u,
        a = (((e - t) % M) + M) % M;
      (a - n < i && r(a * this.u), a + n > M && r((a - M) * this.u));
    }
    land(e, t) {
      let { g: n, u: r, W: i } = this,
        a = Math.max(2, 2 * r);
      (n.beginPath(), n.moveTo(0, 201 * r));
      for (let o = 0; o <= i + a; o += a) n.lineTo(o, t(o / r + e) * r);
      (n.lineTo(i + a, 201 * r), n.closePath());
    }
    down(e) {
      let t = e[0][0],
        n = e[e.length - 1][0],
        r = this.g.createLinearGradient(0, t * this.u, 0, n * this.u);
      for (let [i, a] of e) r.addColorStop((i - t) / (n - t || 1), a);
      return r;
    }
    circle(e, t, n) {
      (this.g.moveTo(e + n, t), this.g.arc(e, t, n, 0, N));
    }
    frame(e) {
      let t = Math.min(0.1, (e - this.last) / 1e3);
      ((this.last = e),
        (this.t += t),
        this.still || (this.cam += t * 6),
        ({ p: this.p, night: this.night } = te(this.hourOf())));
      let { g: n, W: r, H: i, u: a, t: o, p: s } = this;
      n.setTransform(1, 0, 0, 1, 0, 0);
      let c = n.createLinearGradient(0, 0, 0, this.sky0 + 140 * a);
      if (
        (c.addColorStop(0, A(s.s0)),
        c.addColorStop(0.55, A(s.s1)),
        c.addColorStop(1, A(s.s2)),
        (n.fillStyle = c),
        n.fillRect(0, 0, r, i),
        this.night > 0)
      )
        for (let e = 0; e < 110; e++) {
          let t =
            this.night *
            (0.3 +
              0.7 * Math.max(0, Math.sin(o * (0.6 + j(e, 53)) + j(e, 54) * 9)));
          (n.beginPath(),
            this.circle(
              j(e, 51) * r,
              j(e, 52) * (this.sky0 + 100 * a),
              (0.3 + j(e, 55) * 0.6) * a * 0.6,
            ),
            (n.fillStyle = A([255, 255, 240], t)),
            n.fill());
        }
      (this.sun(),
        this.cloudsDraw(t),
        this.birds(t),
        n.setTransform(1, 0, 0, 1, 0, this.sky0));
      let l = A(s.haze);
      (this.land(
        this.cam * 0.04,
        (e) =>
          130 -
          F(e, [
            [2, 34, 0.4, 2.2],
            [5, 20, 2.1, 3],
            [9, 9, 0.9, 2.4],
            [17, 3.5, 0.2, 1.6],
          ]),
      ),
        (n.fillStyle = this.down([
          [64, A(s.m1)],
          [108, A(k(s.m1, s.haze, 0.3))],
          [132, l],
        ])),
        n.fill(),
        this.land(
          this.cam * 0.08,
          (e) =>
            136 -
            F(e, [
              [3, 18, 1.3, 2.4],
              [7, 10, 3, 2.6],
              [13, 4, 1.1, 2],
            ]),
        ),
        (n.fillStyle = this.down([
          [96, A(s.m2)],
          [120, A(k(s.m2, s.haze, 0.45))],
          [136, l],
        ])),
        n.fill(),
        (n.fillStyle = this.down([
          [112, A(s.haze, 0)],
          [138, A(s.haze, 0.85)],
          [144, A(s.haze, 0.6)],
        ])),
        n.fillRect(0, 108 * a, r, 40 * a));
      let u = this.cam * 0.14,
        d = (e) =>
          140 +
          P(e, [
            [4, 2.5, 1],
            [9, 1.5, 0.2],
          ]),
        f = [];
      for (let e = 0; e < 200; e++) {
        let t = (e + j(e, 30) * 0.8) * (M / 200);
        if (
          Math.sin((N * 3 * t) / M + 0.6) + 0.5 * Math.sin((N * 8 * t) / M) <
          -0.4
        )
          continue;
        let n = Math.sin((N * 6 * t) / M + 1.3) * 0.5 + 0.5;
        this.each(t, u, 8, (r) =>
          f.push([
            r,
            (d(t) - 2 - j(e, 31) * 3 - n * 5) * a,
            (2.6 + j(e, 33) * 2 + n * 1.2) * a,
          ]),
        );
      }
      n.beginPath();
      for (let [e, t, n] of f) this.circle(e, t, n);
      (n.rect(0, 139 * a, r, 20 * a),
        (n.fillStyle = this.down([
          [128, A(k(s.wood, s.haze, 0.15))],
          [146, A(k(s.wood, s.haze, 0.65))],
        ])),
        n.fill(),
        n.beginPath());
      for (let [e, t, n] of f) this.circle(e - n * 0.3, t - n * 0.35, n * 0.62);
      ((n.fillStyle = this.down([
        [128, A(k(k(s.wood, s.h1, 0.25), s.haze, 0.2))],
        [146, A(k(k(s.wood, s.h1, 0.25), s.haze, 0.65))],
      ])),
        n.fill());
      let p = this.cam * 0.22,
        m = (e) =>
          146 +
          P(e, [
            [3, 4, 0.2],
            [7, 2.5, 1.4],
            [13, 1, 2.2],
          ]);
      (this.land(p, m),
        (n.fillStyle = this.down([
          [138, A(k(s.h1, s.haze, 0.35))],
          [150, A(k(s.h2, s.haze, 0.25))],
          [162, A(k(s.h3, s.haze, 0.2))],
        ])),
        n.fill());
      for (let e = 0; e < 9; e++) {
        let t = (e + j(e, 40) * 0.6) * (M / 9);
        this.each(t, p, 30, (n) =>
          this.bush(
            n,
            (m(t) + 3) * a,
            (0.55 + j(e, 41) * 0.3) * a,
            100 + e,
            0.35,
            0,
          ),
        );
      }
      let h = this.cam * 0.4,
        g = (e) =>
          158 +
          P(e, [
            [2, 5, 2.4],
            [5, 3, 0.4],
            [11, 1.2, 1],
          ]);
      (this.land(h, g),
        (n.fillStyle = this.down([
          [150, A(s.h1)],
          [163, A(s.h2)],
          [180, A(s.h3)],
        ])),
        n.fill(),
        n.save(),
        n.clip());
      for (let e = 0; e < 7; e++)
        this.each((e + j(e, 45) * 0.5) * (M / 7), h, 60, (t) => {
          let r = (g((e + j(e, 45) * 0.5) * (M / 7)) + 4 + j(e, 46) * 6) * a,
            i = (40 + j(e, 47) * 30) * a;
          n.setTransform(1, 0, 0, 0.18, 0, this.sky0 + r * 0.82);
          let o = n.createRadialGradient(t, r, 0, t, r, i);
          (o.addColorStop(0, A(k(s.h1, [255, 250, 200], 0.25), 0.55)),
            o.addColorStop(1, A(s.h1, 0)),
            (n.fillStyle = o),
            n.fillRect(t - i, r - i, i * 2, i * 2),
            n.setTransform(1, 0, 0, 1, 0, this.sky0));
        });
      (n.restore(),
        (n.strokeStyle = A(s.k, 0.7)),
        (n.lineWidth = 0.55 * a),
        (n.lineCap = `round`));
      for (let e = 0; e < 70; e++) {
        let t = j(e, 42) * M;
        this.each(t, h, 4, (n) =>
          this.strokes(
            n,
            (g(t) + 4 + j(e, 43) * 16) * a,
            0.7 + j(e, 44) * 0.5,
            e,
          ),
        );
      }
      for (let e of this.bushes) {
        let n = this.shakeOf(e, t);
        this.each(e.x, h, 26, (t) =>
          this.bush(
            t,
            (g(e.x) + 6 + (e.seed % 3) * 3) * a,
            e.s * a,
            e.seed,
            0,
            n,
          ),
        );
      }
      if (this.night > 0)
        for (let e = 0; e < 24; e++) {
          let t = this.night * Math.max(0, Math.sin(o * 1.9 + j(e, 63) * 20));
          if (t < 0.05) continue;
          let i = j(e, 61) * r + Math.sin(o * 0.6 + e) * 8 * a,
            c = (150 + j(e, 62) * 34) * a + Math.sin(o * 0.9 + e * 2) * 3 * a,
            l = n.createRadialGradient(i, c, 0, i, c, 4 * a);
          (l.addColorStop(0, A(s.glow, t)),
            l.addColorStop(1, A(s.glow, 0)),
            (n.fillStyle = l),
            n.fillRect(i - 4 * a, c - 4 * a, 8 * a, 8 * a));
        }
      let _ = this.cam * 0.75,
        v = (e) =>
          180 +
          P(e, [
            [3, 1.6, 0.8],
            [8, 0.8, 2.2],
          ]);
      (this.land(_, (e) => v(e) - 1.2),
        (n.fillStyle = A(k(s.h2, s.h3, 0.5))),
        n.fill(),
        this.land(_, v),
        (n.fillStyle = this.down([
          [178, A(s.p0)],
          [200, A(k(s.p0, s.p1, 0.35))],
        ])),
        n.fill(),
        (n.fillStyle = A(s.p1, 0.3)));
      for (let e = 0; e < 14; e++)
        this.each((e + j(e, 50)) * (M / 14), _, 34, (t) => {
          n.beginPath();
          for (let r = 0; r < 4; r++)
            n.ellipse(
              t + (j(e * 4 + r, 57) - 0.5) * 22 * a,
              (187 + j(e, 51) * 8 + (j(e * 4 + r, 58) - 0.5) * 2.4) * a,
              (5 + j(e * 4 + r, 52) * 12) * a,
              (0.8 + j(e * 4 + r, 53) * 1.3) * a,
              0,
              0,
              N,
            );
          n.fill();
        });
      n.fillStyle = A(s.p2);
      for (let e = 0; e < 40; e++)
        this.each(j(e, 54) * M, _, 3, (t) => {
          (n.beginPath(),
            n.ellipse(
              t,
              (183 + j(e, 55) * 15) * a,
              (0.6 + j(e, 56)) * a,
              0.5 * a,
              0,
              0,
              N,
            ),
            n.fill());
        });
      let y = this.cam * 1.15,
        b = (e) =>
          197 +
          P(e, [
            [4, 2.4, 0.7],
            [9, 1.2, 2],
            [17, 0.6, 1],
          ]);
      (this.land(y, b),
        (n.fillStyle = this.down([
          [192, A(s.h2)],
          [200, A(s.h3)],
        ])),
        n.fill());
      for (let e = 0; e < 20; e++) {
        let t = (e + j(e, 70) * 0.6) * (M / 20);
        j(e, 71) < 0.4 &&
          this.each(t, y, 30, (n) =>
            this.bush(
              n,
              (b(t) + 9) * a,
              (1.5 + j(e, 72) * 0.6) * a,
              200 + e,
              0,
              0,
            ),
          );
      }
    }
    sun() {
      let { g: e, W: t, u: n } = this,
        r = this.hourOf(),
        i = r >= 5.5 && r < 19.5,
        a = i ? (r - 5.5) / 14 : ((r + 24 - 19.5) % 24) / 10,
        o = this.sky0 + 120 * n,
        s = t * (0.86 - a * 0.72),
        c = o * (0.95 - Math.sin(Math.min(1, a) * Math.PI) * 0.7),
        l = 8 * n,
        u = e.createRadialGradient(s, c, l * 0.6, s, c, l * (i ? 5 : 3));
      (u.addColorStop(0, A(this.p.sun, i ? 0.5 : 0.2)),
        u.addColorStop(1, A(this.p.sun, 0)),
        (e.fillStyle = u),
        e.fillRect(s - l * 5, c - l * 5, l * 10, l * 10),
        e.save(),
        e.beginPath(),
        this.circle(s, c, l),
        e.clip(),
        (e.fillStyle = A(this.p.sun)),
        e.fillRect(s - l, c - l, l * 2, l * 2),
        i ||
          (e.beginPath(),
          this.circle(s + l * 0.55, c - l * 0.3, l * 0.95),
          (e.fillStyle = A(this.p.s1)),
          e.fill()),
        e.restore());
    }
    cloudsDraw(e) {
      let { u: t, p: n } = this,
        r = `${this.W}x${this.H}:${n.cl.join()}:${n.cls.join()}`;
      if (r !== this.puffKey) {
        this.puffKey = r;
        for (let e of this.puffs.values()) e.width = 0;
        this.puffs.clear();
      }
      for (let n of this.clouds) {
        let r = this.puffs.get(n.seed);
        (r || ((r = this.paintCloud(n)), this.puffs.set(n.seed, r)),
          this.still || (n.x += e * n.v));
        let i = n.y * t + this.sky0 * (n.y / 70),
          a = r;
        this.each(n.x, this.cam * 0.03, n.w, (e) =>
          this.g.drawImage(a, e - a.width / 2, i - a.height / 2),
        );
      }
    }
    paintCloud(e) {
      let { u: t, p: n } = this,
        r = e.w * t,
        i = e.w * 0.26 * t,
        a = document.createElement(`canvas`);
      ((a.width = Math.ceil(r * 1.3)), (a.height = Math.ceil(i * 2.4)));
      let o = a.getContext(`2d`);
      (o.translate(a.width / 2, a.height / 2), o.scale(1, 0.42));
      let s = (e, t, n, r, i) => {
        let a = o.createRadialGradient(e, t, 0, e, t, n);
        (a.addColorStop(0, A(r, i)),
          a.addColorStop(0.55, A(r, i * 0.85)),
          a.addColorStop(1, A(r, 0)),
          (o.fillStyle = a),
          o.fillRect(e - n, t - n, n * 2, n * 2));
      };
      for (let t = 0; t < 9; t++) {
        let a = t / 8 - 0.5,
          o =
            r *
            (0.13 +
              0.12 * Math.cos(a * Math.PI) +
              j(e.seed * 13 + t, 14) * 0.05);
        s(a * r * 0.82, i * 0.55, o, n.cls, 0.75);
      }
      for (let t = 0; t < 9; t++) {
        let a = t / 8 - 0.5,
          o =
            r *
            (0.12 +
              0.13 * Math.cos(a * Math.PI) +
              j(e.seed * 13 + t, 15) * 0.06);
        s(
          a * r * 0.8 + j(t, e.seed) * r * 0.04,
          -i * (0.2 + 0.5 * Math.cos(a * Math.PI)) * j(e.seed * 7 + t, 16),
          o,
          n.cl,
          0.9,
        );
      }
      return a;
    }
    shakeOf(e, t) {
      return this.still
        ? 0
        : (e.shake > 0
            ? (e.shake = Math.max(0, e.shake - t / 1.2))
            : Math.random() < t * 0.012 && (e.shake = 1),
          e.shake > 0 ? Math.sin(this.t * 30) * e.shake * 1.4 * this.u : 0);
    }
    bush(e, t, n, r, i, a) {
      let { g: o, p: s } = this,
        c = 22 * n,
        l = 14 * n,
        u = (e) => A(i ? k(s[e], s.haze, i) : s[e]);
      ((o.fillStyle = A(s.h3, i ? 0.12 : 0.28)),
        o.beginPath(),
        o.ellipse(e, t, c * 0.62, l * 0.14, 0, 0, N),
        o.fill());
      let d = (n, i, o) => {
        let s = n / 6 - 0.5,
          u = Math.cos(s * Math.PI);
        return [
          e + s * c * 0.95 + a * (0.4 + u),
          t - l * (0.3 + 0.55 * u) - i * l,
          l * (0.32 + 0.16 * u + j(r * 11 + n, 3) * 0.1) * o,
        ];
      };
      o.beginPath();
      for (let e = 0; e < 7; e++) {
        let [t, n, r] = d(e, 0, 1);
        this.circle(t, n, r);
      }
      (o.rect(e - c * 0.47, t - l * 0.3, c * 0.94, l * 0.3),
        (o.fillStyle = u(`b1`)),
        o.fill(),
        o.beginPath());
      for (let e = 0; e < 7; e++) {
        if (j(r * 5 + e, 4) < 0.2) continue;
        let [t, n, i] = d(e, 0.12, 0.85);
        this.circle(t - i * 0.25, n - i * 0.1, i);
      }
      ((o.fillStyle = u(`b2`)), o.fill(), o.beginPath());
      for (let e = 1; e < 5; e++) {
        if (j(r * 7 + e, 5) < 0.4) continue;
        let [t, n, i] = d(e, 0.22, 0.62);
        o.ellipse(t - i * 0.55, n - i * 0.35, i, i * 0.72, -0.35, 0, N);
      }
      ((o.fillStyle = A(i ? k(s.b3, s.haze, i) : s.b3, 0.85)),
        o.fill(),
        o.beginPath());
      for (let e = 0; e < 7; e++) {
        if (j(r * 9 + e, 6) < 0.55) continue;
        let [t, n, i] = d(e, -0.05, 0.28);
        this.circle(t + i * 1.4, n + i * 1.2, i);
      }
      ((o.fillStyle = u(`b1`)), o.fill());
    }
    strokes(e, t, n, r) {
      let { g: i, u: a } = this,
        o = Math.sin(this.t * 1.4 + r) * 0.5 * a,
        s = 3.4 * a * n;
      i.beginPath();
      for (let r of [-1.3, 0, 1.2])
        (i.moveTo(e, t),
          i.quadraticCurveTo(
            e + r * a * n * 0.5,
            t - s * 0.5,
            e + r * a * n + o,
            t - s * (r ? 0.75 : 1),
          ));
      i.stroke();
    }
    birds(e) {
      if (this.still) return;
      let { g: t, u: n, W: r } = this;
      if (!this.flock) {
        ((this.nextFlock -= e),
          this.nextFlock <= 0 &&
            (this.flock = {
              x: r / n + 10,
              y: 24 + Math.random() * 40,
              v: 14 + Math.random() * 8,
              n: 3 + Math.floor(Math.random() * 3),
            }));
        return;
      }
      let i = this.flock;
      ((i.x -= e * i.v),
        (t.strokeStyle = A(
          this.night > 0.5 ? [220, 226, 240] : k(this.p.m2, this.p.b1, 0.6),
        )),
        (t.lineWidth = 0.8 * n),
        (t.lineCap = `round`),
        (t.lineJoin = `round`));
      let a = this.sky0 * 0.5;
      for (let e = 0; e < i.n; e++) {
        let r = (i.x + e * 8 + (e & 1) * 3) * n,
          o = a + (i.y + (e & 1 ? 4 : 0) + e * 1.5) * n,
          s = Math.sin(this.t * 9 + e * 1.3) * 2 * n,
          c = 2.8 * n;
        (t.beginPath(),
          t.moveTo(r - c, o - s),
          t.quadraticCurveTo(r - c * 0.4, o - s * 0.2 - n, r, o),
          t.quadraticCurveTo(r + c * 0.4, o - s * 0.2 - n, r + c, o - s),
          t.stroke());
      }
      i.x < -i.n * 10 - 10 &&
        ((this.flock = null), (this.nextFlock = 8 + Math.random() * 10));
    }
  },
  I = m(() => [
    {
      role: v(`requirements.johtoAndKanto`, `Johto and Kanto`),
      use: v(`requirements.gameAssets`, `Game assets`),
      label: v(`requirements.heartgoldOrSoulsilver`, `HeartGold or SoulSilver`),
      games: [`heartgold`, `soulsilver`],
      why: v(
        `requirements.theWorldItselfBuildings`,
        `the world itself: buildings, rooms, trees and props; the music and sound effects; Pokémon, move and item names, Pokédex text and battle data`,
      ),
    },
    {
      role: v(`requirements.sinnoh`, `Sinnoh`),
      use: v(`requirements.gameAssets`, `Game assets`),
      label: v(
        `requirements.platinumDiamondOrPearl`,
        `Platinum, Diamond or Pearl`,
      ),
      games: [`platinum`, `diamond`, `pearl`],
      why: v(
        `requirements.sinnohsMusicAndBuildings`,
        `Sinnoh's music, and buildings and props HeartGold does not have: contest halls and many of the world's other buildings and props`,
      ),
    },
    {
      role: v(`requirements.unova`, `Unova`),
      use: v(`requirements.gameAssets`, `Game assets`),
      label: v(
        `requirements.blackWhiteBlack2`,
        `Black, White, Black 2 or White 2`,
      ),
      games: [`black`, `white`, `black2`, `white2`],
      why: v(
        `requirements.everyPokemonsPictureTo`,
        `every Pokémon's picture (to #649); the Gen 5 Pokémon, moves and cries`,
      ),
    },
    {
      role: v(`requirements.moveEffects`, `Move effects`),
      use: v(`requirements.moveEffectAnimations`, `Move effect animations`),
      label: v(
        `requirements.mysteryDungeonExplorersOf`,
        `Mystery Dungeon: Explorers of Sky`,
      ),
      games: [`pmd-sky`],
      why: v(
        `requirements.movesEffectAnimationsBursts`,
        `moves' effect animations (bursts, beams, splashes, sparks). Without it: moves Emerald or FireRed has no animation for show plain particles instead`,
      ),
      optional: !0,
    },
    {
      role: v(`requirements.people`, `People`),
      use: v(`requirements.trainersAndTownsfolk`, `Trainers and townsfolk`),
      label: v(
        `requirements.pokemonRangerGuardianSigns`,
        `Pokémon Ranger: Guardian Signs`,
      ),
      games: [`ranger-signs`],
      why: v(
        `requirements.yourTrainerEveryoneYou`,
        `your trainer, everyone you meet, and riding poses (the first Ranger and Shadows of Almia are not read yet)`,
      ),
    },
    {
      role: v(`requirements.stadium2`, `Stadium 2`),
      use: v(`requirements.extraBattleMusic`, `Extra battle music`),
      label: v(`requirements.pokemonStadium2N64`, `Pokémon Stadium 2 (N64)`),
      games: [`stadium2`],
      why: v(
        `requirements.extraBattleMusicTaking`,
        `extra battle music, taking turns with HeartGold's. Without it: battles play HeartGold's and the GBA games' themes only`,
      ),
      optional: !0,
    },
    {
      role: v(`requirements.stadium`, `Stadium`),
      use: v(`requirements.stadiumMusic`, `Stadium music`),
      label: v(`requirements.pokemonStadiumN64`, `Pokémon Stadium (N64)`),
      games: [`stadium`],
      why: v(
        `requirements.stadiumWhy`,
        `more battle music, taking turns with the other games', and some of the world's places and moments. Without it: those play the other games' music`,
      ),
      optional: !0,
    },
    {
      role: v(`requirements.colosseum`, `Colosseum`),
      use: v(`requirements.colosseumMusic`, `Colosseum music`),
      label: v(
        `requirements.pokemonColosseumGc`,
        `Pokémon Colosseum (GameCube)`,
      ),
      games: [`colosseum`],
      why: v(
        `requirements.colosseumWhy`,
        `Colosseum's music: its battle themes, towns and Pokémon Center in some of the world's places and fights (a disc image: ISO or CISO). Without it: those places and fights play the other games' themes`,
      ),
      optional: !0,
    },
    {
      role: v(`requirements.battle`, `Battle`),
      use: v(
        `requirements.battleAnimationsCriesAnd`,
        `Battle animations, cries and sounds`,
      ),
      label: v(`requirements.emeraldGba`, `Emerald (GBA)`),
      games: [`emerald`],
      why: v(
        `requirements.emeraldUses`,
        `moves' battle animations and sounds, Pokémon cries (to #386), contests, move tutors, Hoenn's music and Pokémon Tech's battle simulator`,
      ),
    },
  ]),
  re = I.filter((e) => !e.optional),
  ie = (e) =>
    e.optional
      ? v(`requirements.optionalLabel`, `{label}, optional`, { label: e.label })
      : e.label,
  L = [...re, ...I.filter((e) => e.optional)],
  ae = (e) => {
    let t = e ? L.findIndex((t) => t.games.includes(e)) : -1;
    return t < 0 ? L.length : t;
  };
function R(e) {
  let t = Math.floor(e / 6e4),
    n = Math.floor(t / 60),
    r = Math.floor(n / 24);
  return r >= 2
    ? v(`events.endsDays`, `ends in {n} days`, { n: r })
    : r === 1
      ? v(`events.endsDay`, `ends in 1 day`)
      : n >= 2
        ? v(`events.endsHours`, `ends in {n} hours`, { n })
        : n === 1
          ? v(`events.endsHour`, `ends in 1 hour`)
          : t >= 1
            ? t === 1
              ? v(`events.endsMinute`, `ends in 1 minute`)
              : v(`events.endsMinutes`, `ends in {n} minutes`, { n: t })
            : v(`events.endsNow`, `ending now`);
}
var z = new WeakSet(),
  B = null,
  V = 0;
function H() {
  return y
    ? ((!B || Date.now() - V > 6e4) &&
        ((V = Date.now()),
        (B = fetch(`${y}/api/events`, { signal: AbortSignal.timeout(8e3) })
          .then((e) => (e.ok ? e.json() : null))
          .then((e) =>
            e && Array.isArray(e.events)
              ? {
                  events: e.events,
                  wares: Array.isArray(e.wares) ? e.wares : [],
                }
              : null,
          )
          .catch(() => ((B = null), null)))),
      B)
    : Promise.resolve(null);
}
var U = class {
    onShow;
    open = !1;
    data = null;
    slot = null;
    timer = 0;
    constructor(e = () => {}) {
      ((this.onShow = e),
        H().then((e) => {
          ((this.data = e), this.draw());
        }));
    }
    mount(e) {
      ((this.slot = e),
        e &&
          (z.has(e) ||
            (z.add(e),
            e.addEventListener(`click`, (e) => {
              e.target.closest(`.evp-pill`) &&
                ((this.open = !this.open), this.draw());
            })),
          this.draw(),
          clearInterval(this.timer),
          (this.timer = window.setInterval(() => {
            this.slot?.isConnected ? this.draw() : clearInterval(this.timer);
          }, 6e4))));
    }
    draw() {
      let e = this.slot;
      if (!e) return;
      let r = Date.now(),
        i = this.data ? t(this.data.events, r) : [];
      if (((e.hidden = !i.length), this.onShow(i.length > 0), !i.length)) {
        e.innerHTML = ``;
        return;
      }
      let a = i.length,
        o = i
          .map((e) => {
            let t = n(e, r)?.ends ?? e.ends,
              i = (this.data?.wares ?? []).filter((t) => t.event === e.id),
              a = i.length
                ? `<div class="evp-shop"><span>${v(`events.inShop`, `In the RP shop`)}</span><ul>${i.map((e) => `<li${e.crystal ? ` class="crystal"` : ``}><b>${x(e.name)}</b><em>${v(`events.rp`, `{n} RP`, { n: e.cost })}</em></li>`).join(``)}</ul></div>`
                : ``;
            return `<li class="evp-ev"><header><b>${x(e.title)}</b><time datetime="${new Date(t).toISOString()}">${x(R(t - r))}</time></header>${e.text ? `<p>${x(e.text)}</p>` : ``}${a}</li>`;
          })
          .join(``),
        s =
          a === 1
            ? v(`events.oneOn`, `1 event on now`)
            : v(`events.manyOn`, `{n} events on now`, { n: a });
      e.innerHTML = `<div class="evp${this.open ? ` open` : ``}"><button type="button" class="evp-pill" aria-expanded="${this.open}" aria-label="${x(s)}"><i class="evp-spark" aria-hidden="true"></i><span>${v(`events.events`, `Events`)}</span><b class="evp-badge">${a}</b><i class="evp-chev" aria-hidden="true"></i></button>${this.open ? `<ul class="evp-list">${o}</ul>` : ``}</div>`;
    }
  },
  W = 864e5,
  G = 3,
  K = {
    outbreak: `#4fae5c`,
    shiny: `#e7b416`,
    exp: `#4a8fe0`,
    money: `#d9822b`,
    alpha: `#c0392b`,
    rp: `#b05cd6`,
    bonfire: `#e8542a`,
    stars: `#7a7fe8`,
    shop: `#3fb6b0`,
  },
  oe = class {
    box;
    events = [];
    wares = [];
    month;
    open = ``;
    year;
    constructor(e) {
      this.box = e;
      let t = new Date();
      ((this.month = t.getMonth()),
        (this.year = t.getFullYear()),
        e.addEventListener(`click`, (e) => {
          let t = e.target.closest(`[data-ev]`);
          if (t) {
            let e = t.dataset.ev;
            ((this.open = this.open === e ? `` : e), this.draw());
            return;
          }
          let n = e.target.closest(`[data-cal]`);
          n && this.step(n.dataset.cal === `next` ? 1 : -1);
        }),
        H().then((t) => {
          t &&
            ((this.events = t.events),
            (this.wares = t.wares),
            (e.hidden = !1),
            this.draw());
        }));
    }
    step(e) {
      let t = new Date(this.year, this.month + e, 1);
      ((this.month = t.getMonth()), (this.year = t.getFullYear()), this.draw());
    }
    runs(t, n) {
      let r = [],
        i = [];
      for (let a of e(this.events, t, Math.ceil((n - t) / W) + 1)) {
        if (a.starts >= n || a.ends <= t) continue;
        let e = i.findIndex((e) => e <= a.starts);
        (e < 0 && ((e = i.length), i.push(0)),
          (i[e] = a.ends),
          r.push({ ...a, lane: e }));
      }
      return r;
    }
    draw() {
      let e = new Date(this.year, this.month, 1),
        t = new Date(this.year, this.month + 1, 1),
        n = this.runs(e.getTime(), t.getTime()),
        r = (e.getDay() + 6) % 7,
        i = Math.round((t.getTime() - e.getTime()) / W),
        a = Math.ceil((r + i) / 7) * 7,
        o = new Date(),
        s = o.getFullYear() * 400 + o.getMonth() * 32 + o.getDate(),
        c = (e) =>
          new Date(2024, 0, 1 + e).toLocaleDateString(_, { weekday: `short` }),
        l = ``;
      for (let e = 0; e < a; e++) {
        let t = e - r + 1;
        if (t < 1 || t > i) {
          l += `<div class="cal-day out"></div>`;
          continue;
        }
        let a = new Date(this.year, this.month, t).getTime(),
          o = new Date(this.year, this.month, t + 1).getTime(),
          c = n.filter((e) => e.starts < o && e.ends > a),
          u = e % 7 == 0,
          d = c
            .filter((e) => e.lane < G)
            .map((n) => {
              let r = n.starts >= a,
                s = n.ends <= o,
                c = r || u || t === 1,
                l = 1;
              for (
                ;
                (e % 7) + l < 7 &&
                t + l <= i &&
                n.ends > new Date(this.year, this.month, t + l).getTime();
              )
                l++;
              return `<i class="cal-bar${r ? ` head` : ``}${s ? ` tail` : ``}${this.open === n.e.id ? ` on` : ``}" data-ev="${x(n.e.id)}" style="--hue:${K[n.e.kind]};--lane:${n.lane}" title="${x(n.e.title)}">${c ? `<span style="--span:${l}">${x(n.e.title)}</span>` : ``}</i>`;
            })
            .join(``),
          f = c.filter((e) => e.lane >= G).length,
          p = this.year * 400 + this.month * 32 + t === s;
        l += `<div class="cal-day${p ? ` today` : ``}"><b>${t}</b>${d}${f ? `<small class="cal-more">+${f}</small>` : ``}</div>`;
      }
      let u = (e) =>
          new Date(e).toLocaleDateString(_, { month: `short`, day: `numeric` }),
        d = n.find((e) => e.e.id === this.open),
        f = d ? this.wares.filter((e) => e.event === d.e.id) : [],
        p = n.length
          ? `<ul class="cal-keys">${[...new Map(n.map((e) => [e.e.id, e])).values()].map((e) => `<li><button type="button" data-ev="${x(e.e.id)}"${e.e.id === this.open ? ` class="on" aria-expanded="true"` : ` aria-expanded="false"`}><i style="--hue:${K[e.e.kind]}"></i><b>${x(e.e.title)}</b><time>${u(e.starts)}${e.ends - e.starts > W ? ` – ${u(e.ends - 1)}` : ``}</time></button></li>`).join(``)}</ul>${d ? `<p class="cal-detail">${x(d.e.text)}${f.length ? ` <span>${v(`calendar.inShop`, `In the RP shop: {wares}`, { wares: f.map((e) => `${x(e.name)} (${e.cost} RP)`).join(`, `) })}</span>` : ``}</p>` : ``}`
          : `<p class="cal-none">${v(`calendar.none`, `No events this month yet.`)}</p>`,
        m = e.toLocaleDateString(_, { month: `long`, year: `numeric` });
      this.box.innerHTML = `<header><h2>${v(`calendar.title`, `Events calendar`)}</h2><p>${v(`calendar.lede`, `Outbreaks, double EXP, shiny days and more, the same for every trainer online.`)}</p></header>
<div class="cal">
  <nav class="cal-nav"><button type="button" data-cal="prev" aria-label="${v(`calendar.prev`, `Previous month`)}">‹</button><h3>${x(m)}</h3><button type="button" data-cal="next" aria-label="${v(`calendar.next`, `Next month`)}">›</button></nav>
  <div class="cal-grid">${Array.from({ length: 7 }, (e, t) => `<div class="cal-wd">${x(c(t))}</div>`).join(``)}${l}</div>
  ${p}
</div>`;
    }
  },
  q = `pmp.landed`,
  J = new URLSearchParams(location.search),
  Y = () => {
    if (J.has(`home`)) return !1;
    if (J.has(`play`)) return !0;
    try {
      return (
        !!sessionStorage.getItem(q) || !!sessionStorage.getItem(`pmp.resume`)
      );
    } catch {
      return !1;
    }
  },
  se = () => {
    let e = new Date();
    return e.getHours() + e.getMinutes() / 60;
  },
  ce = m(() => [
    [
      v(`landing.featWorld`, `Everyone, in one world`),
      v(
        `landing.featWorldText`,
        `Every trainer, wild Pokémon, townsperson and battle is the same for everyone there, as it happens. Wave at the trainer running past, or stop and watch their Gym battle.`,
      ),
    ],
    [
      v(`landing.featBattles`, `Battles in real time`),
      v(
        `landing.featBattlesText`,
        `Call your Pokémon’s moves, aim them and dodge, fighting across the field itself. Every move has its own reach, timing and shape.`,
      ),
    ],
    [
      v(`landing.featWild`, `The wild is alive`),
      v(
        `landing.featWildText`,
        `Wild Pokémon roam the routes, graze, flee and fight back. Wear one down, then throw your Poké Ball by hand.`,
      ),
    ],
    [
      v(`landing.featRide`, `Ride and fly`),
      v(
        `landing.featRideText`,
        `Climb onto your Pokémon to cross the routes at speed, or take to the sky on one that flies.`,
      ),
    ],
    [
      v(`landing.featBadges`, `Badges and the League`),
      v(
        `landing.featBadgesText`,
        `Take on the Gym Leaders of Kanto and Johto, each in a Gym of its own, then challenge the Pokémon League.`,
      ),
    ],
    [
      v(`landing.featTogether`, `Together, or head to head`),
      v(
        `landing.featTogetherText`,
        `Add friends, travel as a party, trade, duel other trainers, climb the Battle Tower or open a stall in the market.`,
      ),
    ],
    [
      v(`landing.featLongWay`, `A long way to go`),
      v(
        `landing.featLongWayText`,
        `Kanto, Johto and the Sevii Islands, end to end: Viridian Forest, the Safari Zone, Silph Co., the Pokémon Mansion, Cycling Road and more.`,
      ),
    ],
    [
      v(`landing.featYours`, `Make it yours`),
      v(
        `landing.featYoursText`,
        `Shape your trainer’s story from the first bus ride, keep a home, dig a secret base in the Underground and join a team.`,
      ),
    ],
    [
      v(`landing.featScreen`, `On any screen`),
      v(
        `landing.featScreenText`,
        `Play on a computer or a phone, straight from the browser. Add it to your Home Screen and it opens like an app.`,
      ),
    ],
  ]),
  X = `<i class="pokeball" aria-hidden="true"></i>`;
function le() {
  let e = I.filter((e) => !e.optional),
    t = I.filter((e) => e.optional),
    n = (e, t, n = t) => `<a href="${e}" data-panel="${t}">${n}</a>`;
  return `<div class="inner">
  <section class="hero">
    <canvas class="scene" aria-hidden="true"></canvas>
    <nav class="corner"><a class="live" href="${l}" data-panel="${v(`landing.onlineStatus`, `Online status`)}"><i></i><b>${v(`landing.connecting`, `Connecting…`)}</b></a><a href="#news">${v(`landing.whatsNew`, `What’s new`)}</a>${`<a href="${r}" target="_blank" rel="noopener">Discord</a>`}<a href="${u}" target="_blank" rel="noopener">${v(`title.supportCreator`, `Support the creator`)}</a></nav>
    <div class="lead">
      <div class="intro">
      <h1 class="mark" aria-label="pokem.onl"><span>p</span><i class="pokeball" aria-hidden="true"></i><span>kem</span><span class="tld">.onl</span></h1>
      <p class="tag">${v(`landing.tag`, `A Pokémon world that is always online.`)}</p>
      <p class="sub">${v(`landing.sub`, `Explore Kanto, Johto and the Sevii Islands alongside everyone else playing: catch wild Pokémon in the tall grass, battle in real time, ride and fly, and take on the Gyms and the League. Free, in your browser.`)}</p>
      <div class="cta"><button type="button" class="play" data-play>${X}<span>${v(`landing.playNow`, `Play now`)}</span></button><a class="ghost" href="#news">${v(`landing.seeWhatsNew`, `See what’s new`)}</a></div>
      </div>
      <div class="reel"><div class="frame paused"><button type="button" class="track" aria-label="${v(`landing.watchTrailer`, `Watch the trailer`)}"><img src="https://i.ytimg.com/vi/${$}/maxresdefault.jpg" alt="" loading="lazy" decoding="async"></button></div><p class="caption">${v(`landing.watchTrailer`, `Watch the trailer`)}</p></div>
      <section class="leaders" data-leaders hidden aria-label="${v(`landing.leaders`, `Leaderboards`)}"></section>
    </div>
    <a class="down" href="#numbers" aria-label="${v(`landing.readMore`, `Read more`)}"><span></span></a>
  </section>
  ${`<section class="numbers" id="numbers" data-reveal-stagger>
    <div data-reveal><b data-n="playing">–</b><span>${v(`landing.trainersOnlineNow`, `trainers online now`)}</span></div>
    <div data-reveal><b data-n="peak">–</b><span>${v(`landing.peakOnline`, `most online at once, last 24 hours`)}</span></div>
    <div data-reveal><b data-n="accounts">–</b><span>${v(`landing.accountsMade`, `accounts made`)}</span></div>
    <div data-reveal><b data-n="pokemon">–</b><span>${v(`landing.pokemonRaised`, `Pokémon raised by trainers`)}</span></div>
  </section>`}
  <section class="features" id="features">
    <div class="side"><h2 data-reveal="left">${v(`landing.journey`, `Your journey, <em>live.</em>`)}</h2><p data-reveal="left">${v(`landing.journeyText`, `An action RPG in the classic regions, played the way the anime plays it: your Pokémon fight beside you in the world, and everyone you meet is really there.`)}</p></div>
    <ol>${ce.map(([e, t], n) => `<li data-reveal="scale"><small>${String(n + 1).padStart(2, `0`)}</small><h3>${e}</h3><p>${t}</p></li>`).join(``)}</ol>
  </section>
  <section class="mobile">
    <div class="copy">
      <small data-reveal="left">${v(`landing.onPhone`, `On your phone, too`)}</small>
      <h2 data-reveal="left">${v(`landing.playAnywhere`, `Play it <em>anywhere.</em>`)}</h2>
      <p data-reveal="left">${v(`landing.phoneText`, `The whole game runs in your phone’s browser, with controls made for a thumb. Nothing to download.`)}</p>
      <ul data-reveal-stagger>
        <li data-reveal><b>${v(`landing.holdRun`, `Hold to run`)}</b><span>${v(`landing.holdRunText`, `Hold a finger on the ground and your trainer runs to it; farther away sprints.`)}</span></li>
        <li data-reveal><b>${v(`landing.tapSend`, `Tap to send`)}</b><span>${v(`landing.tapSendText`, `Tap a wild Pokémon and yours goes for it.`)}</span></li>
        <li data-reveal><b>${v(`landing.dragMove`, `Drag a move`)}</b><span>${v(`landing.dragMoveText`, `Drop it on a foe to aim it, or on open ground to fire it there.`)}</span></li>
        <li data-reveal><b>${v(`landing.addHome`, `Add to Home Screen`)}</b><span>${v(`landing.addHomeText`, `It opens full screen, like an app.`)}</span></li>
      </ul>
    </div>
    <div class="device" data-reveal="right" aria-hidden="true"><div class="phone"><div class="screen"><canvas class="scene"></canvas><span class="splash">p<i class="pokeball"></i>kem<b>.onl</b></span></div></div></div>
  </section>
  <section class="events" id="events" data-events hidden aria-label="${v(`landing.eventsOn`, `Events on now`)}"></section>
  <section class="calendar" id="calendar" data-calendar hidden></section>
  <section class="news" id="news">
    <header><h2 data-reveal="left">${v(`landing.whatsNew`, `What’s new`)}</h2><p data-reveal="left">${v(`landing.newReleases`, `New releases land most days. The latest:`)}</p></header>
    <div class="log" data-log><p class="wait">${v(`landing.reading`, `Reading the changelog…`)}</p></div>
    <p class="more">${n(f, v(`landing.changelog`, `Changelog`), v(`landing.everyRelease`, `Every release`))}</p>
  </section>
  <section class="files">
    <div class="side"><h2 data-reveal="left">${v(`landing.bringGames`, `Bring your own games`)}</h2><p data-reveal="left">${v(`landing.bringGamesText`, `pokem.onl draws its world, music and Pokémon from the games themselves, read from copies you own. You choose the files once in each browser; they are read on your device and never uploaded.`)}</p></div>
    <div class="need" data-reveal-stagger>
      <h3>${v(`landing.youWillNeed`, `You will need`)}</h3>
      <ul>${e.map((e) => `<li data-reveal><b>${x(e.label)}</b><span>${x(e.use)}</span></li>`).join(``)}</ul>
      <h3>${v(`landing.optionalExtras`, `Optional extras`)}</h3>
      <ul class="opt">${t.map((e) => `<li data-reveal><b>${x(e.label)}</b><span>${x(e.use)}</span></li>`).join(``)}</ul>
      <p class="own">${v(`landing.ownOnly`, `Use only copies of games you own. pokem.onl supplies no game files.`)}</p>
    </div>
  </section>
  <section class="final">
    <h2 data-reveal="grow">${v(`landing.ready`, `Ready, trainer?`)}</h2>
    <button type="button" class="play" data-play>${X}<span>${v(`landing.playNow`, `Play now`)}</span></button>
  </section>
  <footer>
    <nav>${n(l, v(`landing.onlineStatus`, `Online status`), v(`landing.status`, `Status`))}${n(f, v(`landing.changelog`, `Changelog`), d ? v(`landing.changelogVersion`, `Changelog {version}`, { version: x(d) }) : v(`landing.changelog`, `Changelog`))}<a href="${i}" target="_blank" rel="noopener">${v(`landing.wiki`, `Wiki`)}</a>${n(o, v(`landing.credits`, `Credits`))}${`<a href="${r}" target="_blank" rel="noopener">Discord</a>`}<a href="${u}" target="_blank" rel="noopener">${v(`title.supportCreator`, `Support the creator`)}</a></nav>
    <p>${v(`landing.disclaimer`, `pokem.onl is an unofficial, free fan game. It is not affiliated with or endorsed by Nintendo, The Pokémon Company, GAME FREAK or Creatures, and it supplies no game files: everything from the games is read from copies you provide.`)}</p>
    <p>${v(`landing.trademarks`, `Pokémon and Pokémon character names are trademarks of Nintendo. Pokémon © Nintendo / Creatures Inc. / GAME FREAK Inc.`)}</p>
  </footer>
</div>`;
}
var ue = (e) => {
    let t = Date.parse(`${e}T12:00:00Z`);
    return Number.isFinite(t)
      ? new Date(t).toLocaleDateString(_, { day: `numeric`, month: `long` })
      : e;
  },
  de = 3,
  fe = 14,
  Z = null,
  pe = () =>
    (Z ??= g(
      () => import(`./main-DMtqJSTg.js`),
      __vite__mapDeps([
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
      ]),
    ).catch((e) => {
      throw ((Z = null), e);
    }));
function me() {
  let e = document.createElement(`div`);
  ((e.id = `landing`), (e.innerHTML = le()));
  for (let t of [
    `keydown`,
    `keyup`,
    `mousedown`,
    `wheel`,
    `pointerdown`,
    `touchstart`,
  ])
    e.addEventListener(t, (e) => e.stopPropagation(), { passive: !0 });
  document.body.append(e);
  let t = (t) => e.querySelector(t);
  (t(`.corner`)?.append(h()), new U().mount(t(`[data-events]`)));
  {
    let e = t(`[data-calendar]`);
    e && new oe(e);
  }
  let n = [...e.querySelectorAll(`canvas.scene`)].map((e) => ({
      scene: new ne(e, se),
      box: e.closest(`section`),
      shown: !1,
    })),
    r = () => {
      for (let e of n)
        e.shown && !document.hidden ? e.scene.start() : e.scene.stop();
    },
    i = () => {
      for (let e of n) e.scene.resize();
    };
  (i(),
    addEventListener(`resize`, i),
    document.addEventListener(`visibilitychange`, r));
  let o = new IntersectionObserver((e) => {
    for (let t of e) {
      let e = n.find((e) => e.box === t.target);
      e && (e.shown = t.isIntersecting);
    }
    r();
  });
  for (let e of n) o.observe(e.box);
  let l = null,
    u = null,
    d = matchMedia(`(prefers-reduced-motion: reduce)`).matches,
    m = {},
    y = (e, n) => {
      let r = t(`[data-n="${e}"]`);
      if (!r || n == null) return;
      let i = m[e] ?? 0;
      ((m[e] = n),
        !l || d || i === n
          ? (r.textContent = n.toLocaleString())
          : l.animate(i, n, {
              duration: 1.4,
              ease: [0.16, 1, 0.3, 1],
              onUpdate: (e) => {
                r.textContent = Math.round(e).toLocaleString();
              },
            }));
    };
  d ||
    g(
      () =>
        import(`./motion-kit-CinZuG2K.js`).then((n) => {
          l = n;
          let r = { type: n.spring, stiffness: 200, damping: 30 },
            i = {
              up: { y: 48 },
              left: { x: -96 },
              right: { x: 120 },
              scale: { x: 120, scale: 0.9 },
              grow: { scale: 0.12 },
            },
            a = (e) => {
              let t = { opacity: [0, 1] };
              for (let [n, r] of Object.entries(
                i[e.dataset.reveal || `up`] ?? i.up,
              ))
                t[n] = [r, +(n === `scale`)];
              return t;
            };
          e.classList.add(`motion`);
          for (let t of e.querySelectorAll(`[data-reveal-stagger]`)) {
            let e = [...t.querySelectorAll(`[data-reveal]`)];
            for (let t of e) t.dataset.motion = ``;
            n.inView(
              t,
              () => {
                e.forEach((e, t) =>
                  n.animate(e, a(e), { ...r, delay: t * 0.08 }),
                );
              },
              { amount: 0.15 },
            );
          }
          for (let t of e.querySelectorAll(`[data-reveal]:not([data-motion])`))
            n.inView(
              t,
              () => {
                n.animate(t, a(t), r);
              },
              { amount: 0.2 },
            );
          matchMedia(`(pointer: coarse)`).matches ||
            (u = new n.Lenis({
              wrapper: e,
              content: t(`.inner`),
              autoRaf: !0,
              anchors: !0,
              lerp: 0.1,
            }));
          for (let [e, t] of Object.entries(m)) ((m[e] = 0), y(e, t));
        }),
      [],
    ).catch(() => e.classList.remove(`motion`));
  let S = () => {
    s().then((e) => {
      let n = t(`.live`);
      if (n) {
        let t = e ? (e.playing ?? e.online) : 0;
        (n.classList.toggle(`off`, !e),
          (n.querySelector(`b`).textContent = e
            ? t === void 0
              ? v(`landing.up`, `Online now`)
              : matchMedia(`(max-width: 600px)`).matches
                ? v(`status-badge.online`, `{count} online`, {
                    count: (t ?? 0).toLocaleString(),
                  })
                : t === 1
                  ? v(`landing.oneOnline`, `1 trainer online now`)
                  : v(`landing.online`, `{n} trainers online now`, {
                      n: (t ?? 0).toLocaleString(),
                    })
            : v(`landing.cantConnect`, `Can’t connect right now`)));
      }
      e &&
        (y(`playing`, e.playing ?? e.online),
        y(`peak`, e.peak ?? null),
        y(`accounts`, e.accounts),
        y(`pokemon`, e.pokemon));
    });
  };
  S();
  let C = setInterval(() => {
    document.hidden || S();
  }, c);
  (_e(t(`.reel`)),
    ge(t(`[data-leaders]`)),
    fetch(`/changelog.json`, { cache: `no-store` })
      .then((e) => (e.ok ? e.json() : Promise.reject(Error(String(e.status)))))
      .then(({ versions: e }) => {
        let n = [];
        for (let t of e) {
          if (!/^v\d/.test(t.version) || !t.changes.length || !t.date) continue;
          let e = n[n.length - 1],
            r = t.changes
              .map((e) => e.title)
              .filter((e) => _ === `en` || p(e) !== e);
          if (r.length) {
            if (e?.date === t.date) e.changes.push(...r);
            else {
              if (
                n.length >= de ||
                n.reduce((e, t) => e + t.changes.length, 0) >= fe
              )
                break;
              n.push({ date: t.date, changes: r });
            }
          }
        }
        t(`[data-log]`).innerHTML = n
          .map(
            (e, t) =>
              `<article${t ? `` : ` class="latest"`}><header><b>${x(ue(e.date))}</b>${t ? `` : `<em>${v(`landing.latest`, `Latest`)}</em>`}</header><ul>${e.changes.map((e) => `<li>${x(p(e))}</li>`).join(``)}</ul></article>`,
          )
          .join(``);
      })
      .catch(() => {
        t(`[data-log]`).innerHTML =
          `<p class="wait">${v(`landing.noChangelog`, `The changelog could not be read just now. {open}.`, { open: `<a href="${f}" data-panel="${v(`landing.changelog`, `Changelog`)}">${v(`landing.openIt`, `Open it`)}</a>` })}</p>`;
      }));
  let w = !1,
    T = v(`landing.loadingGame`, `Loading…`),
    E = v(`landing.loadFailed`, `Couldn’t load. Try again`);
  return new Promise((s) => {
    e.addEventListener(`click`, (c) => {
      let l = c.target,
        f = l.closest(`a[data-panel]`);
      if (f && c.button === 0 && !c.metaKey && !c.ctrlKey && !c.shiftKey) {
        (c.preventDefault(), a(f.href, f.dataset.panel ?? ``));
        return;
      }
      let p = l.closest(`a[href^="#"]`);
      if (p) {
        c.preventDefault();
        let e = t(p.getAttribute(`href`));
        e &&
          (u
            ? u.scrollTo(e)
            : e.scrollIntoView({ behavior: d ? `auto` : `smooth` }));
        return;
      }
      if (!l.closest(`[data-play]`) || w) return;
      w = !0;
      let m = [...e.querySelectorAll(`[data-play] span`)],
        h = (e, t) => {
          for (let n of m)
            ((n.textContent = e),
              n.parentElement.toggleAttribute(`aria-busy`, t));
        },
        g = setTimeout(() => h(T, !0), 120);
      pe().then(
        () => {
          clearTimeout(g);
          try {
            sessionStorage.setItem(q, `1`);
          } catch {}
          if (J.has(`home`)) {
            let e = new URL(location.href);
            (e.searchParams.delete(`home`),
              history.replaceState(history.state, ``, e));
          }
          (clearInterval(C),
            o.disconnect(),
            removeEventListener(`resize`, i),
            document.removeEventListener(`visibilitychange`, r),
            u?.destroy(),
            e.classList.add(`out`),
            setTimeout(
              () => {
                for (let e of n) e.scene.free();
                e.remove();
              },
              d ? 0 : 450,
            ),
            s());
        },
        (e) => {
          (clearTimeout(g),
            console.error(`the game could not be loaded`, e),
            b().then((e) => {
              e ? location.reload() : ((w = !1), h(E, !1));
            }));
        },
      );
    });
  });
}
var Q = (e) =>
  ({
    Pokédex: v(`landing.leaderDex`, `Pokédex`),
    Ranked: v(`landing.leaderRanked`, `Ranked`),
    Tower: v(`landing.leaderTower`, `Tower`),
    Factions: v(`landing.leaderFactions`, `Factions`),
    Trainers: v(`landing.leaderTrainers`, `Trainers`),
    Guilds: v(`landing.leaderGuilds`, `Guilds`),
    Points: v(`landing.leaderPoints`, `Points`),
    Doubles: v(`landing.leaderDoubles`, `Doubles`),
    pts: v(`landing.unitPts`, `pts`),
    species: v(`landing.unitSpecies`, `species`),
    rating: v(`landing.unitRating`, `rating`),
    streak: v(`landing.unitStreak`, `streak`),
    titles: v(`landing.unitTitles`, `titles`),
  })[e] ?? p(e);
function he(e) {
  let t = /^(\d+) (games?|members?)$/.exec(e);
  return t
    ? t[2].startsWith(`game`)
      ? v(`landing.noteGames`, `{n} games`, { n: t[1] })
      : v(`landing.noteMembers`, `{n} members`, { n: t[1] })
    : p(e);
}
function ge(e) {
  if (!y) return;
  let t = null,
    n = 0,
    r = 0,
    i = (e, t, n, r) =>
      `<button type="button" data-${e}="${t}" aria-pressed="${n}">${x(r)}</button>`,
    a = (e) => (e < 3 ? ` class="m${e + 1}"` : ``),
    o = () => {
      if (!t) return;
      let o = t.groups[n],
        s = o.boards[r] ?? o.boards[0],
        c = s.rows.length
          ? `<ol data-lenis-prevent>${s.rows.map((e, t) => `<li${a(t)}><span class="place">${t + 1}</span><span class="who"><b>${x(e.name)}</b></span>${e.note ? `<span class="note">${x(he(e.note))}</span>` : ``}<span class="score">${e.value.toLocaleString()}<small>${x(Q(s.unit))}</small></span></li>`).join(``)}</ol>`
          : `<p class="none">${v(`landing.leadersNone`, `No one is on this board yet. The first place is yours to take.`)}</p>`;
      e.innerHTML = `<header><h2>${v(`landing.leaders`, `Leaderboards`)}</h2><nav class="groups">${t.groups.map((e, t) => i(`group`, t, t === n, Q(e.name))).join(``)}</nav></header>
      ${o.boards.length > 2 ? `<label class="boards pick"><select data-pick aria-label="${v(`landing.leadersBoard`, `Board`)}">${o.boards.map((e, t) => `<option value="${t}"${e === s ? ` selected` : ``}>${x(Q(e.name))}</option>`).join(``)}</select></label>` : o.boards.length > 1 ? `<nav class="boards">${o.boards.map((e, t) => i(`board`, t, e === s, Q(e.name))).join(``)}</nav>` : `<p class="boards one">${x(Q(s.name))}</p>`}
      ${c}`;
    };
  (e.addEventListener(`click`, (e) => {
    let t = e.target.closest(`[data-group], [data-board]`);
    t &&
      (t.dataset.group === void 0
        ? (r = Number(t.dataset.board))
        : ((n = Number(t.dataset.group)), (r = 0)),
      o());
  }),
    e.addEventListener(`change`, (e) => {
      let t = e.target.closest(`[data-pick]`);
      t && ((r = Number(t.value)), o());
    }),
    fetch(`${y}/api/leaders`, { signal: AbortSignal.timeout(8e3) })
      .then((e) => (e.ok ? e.json() : null))
      .then((n) => {
        n?.groups?.length && ((t = n), (e.hidden = !1), o());
      })
      .catch(() => void 0));
}
var $ = `c-5AdS4UtBk`;
function _e(e) {
  let t = e.querySelector(`.frame`);
  e.querySelector(`.track`).onclick = () => {
    (t.classList.remove(`paused`),
      (t.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${$}?autoplay=1&playsinline=1&rel=0" title="${v(`landing.trailerTitle`, `pokem.onl trailer`)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`));
  };
}
var ve = () => me(),
  ye = Y() ? Promise.resolve() : me();
Y() && pe();
export {
  L as a,
  ae as c,
  R as i,
  ie as l,
  ve as n,
  re as o,
  U as r,
  I as s,
  ye as t,
  ne as u,
};
