var e = (e) => typeof e == `object` && !!e && !Array.isArray(e),
  t = (e, t = 1 / 0) =>
    typeof e == `number` && Number.isFinite(e) && Math.abs(e) <= t,
  n = (e, t, n) => Number.isInteger(e) && e >= t && e <= n,
  r = [7, 9, 12, 17, 20, 25, 34, 50, 67, 100, 150, 250, 500, 1e3, 2e3];
function i(e, t) {
  let n = 0;
  for (; n < e.length && t > e[n];) n++;
  return n;
}
var a = 3e4,
  o = 6e5;
o / 2;
var s = 12e3,
  c = 1025,
  l = new Map([
    [10091, { base: 19, region: `alola`, sc: `0001` }],
    [10092, { base: 20, region: `alola`, sc: `0001` }],
    [10100, { base: 26, region: `alola`, sc: `0001`, wild: !1 }],
    [10101, { base: 27, region: `alola`, sc: `0001` }],
    [10102, { base: 28, region: `alola`, sc: `0001` }],
    [10103, { base: 37, region: `alola`, sc: `0001` }],
    [10104, { base: 38, region: `alola`, sc: `0001` }],
    [10105, { base: 50, region: `alola`, sc: `0001` }],
    [10106, { base: 51, region: `alola`, sc: `0001` }],
    [10107, { base: 52, region: `alola`, sc: `0001` }],
    [10108, { base: 53, region: `alola`, sc: `0001` }],
    [10109, { base: 74, region: `alola`, sc: `0001` }],
    [10110, { base: 75, region: `alola`, sc: `0001` }],
    [10111, { base: 76, region: `alola`, sc: `0001` }],
    [10112, { base: 88, region: `alola`, sc: `0001` }],
    [10113, { base: 89, region: `alola`, sc: `0001` }],
    [10114, { base: 103, region: `alola`, sc: `0001`, wild: !1 }],
    [10115, { base: 105, region: `alola`, sc: `0001`, wild: !1 }],
    [10161, { base: 52, region: `galar`, sc: `0002` }],
    [10162, { base: 77, region: `galar`, sc: `0001` }],
    [10163, { base: 78, region: `galar`, sc: `0001` }],
    [10164, { base: 79, region: `galar`, sc: `0001` }],
    [10165, { base: 80, region: `galar`, sc: `0001` }],
    [10166, { base: 83, region: `galar`, sc: `0001` }],
    [10167, { base: 110, region: `galar`, sc: `0001`, wild: !1 }],
    [10168, { base: 122, region: `galar`, sc: `0001`, wild: !1 }],
    [10172, { base: 199, region: `galar`, sc: `0001` }],
    [10173, { base: 222, region: `galar`, sc: `0001` }],
    [10174, { base: 263, region: `galar`, sc: `0001` }],
    [10175, { base: 264, region: `galar`, sc: `0001` }],
    [10176, { base: 554, region: `galar`, sc: `0001` }],
    [10177, { base: 555, region: `galar`, sc: `0002` }],
    [10179, { base: 562, region: `galar`, sc: `0001` }],
    [10229, { base: 58, region: `hisui`, sc: `0001` }],
    [10230, { base: 59, region: `hisui`, sc: `0001` }],
    [10231, { base: 100, region: `hisui`, sc: `0001` }],
    [10232, { base: 101, region: `hisui`, sc: `0001` }],
    [10233, { base: 157, region: `hisui`, sc: `0001`, wild: !1 }],
    [10234, { base: 211, region: `hisui`, sc: `0001` }],
    [10235, { base: 215, region: `hisui`, sc: `0001` }],
    [10236, { base: 503, region: `hisui`, sc: `0001`, wild: !1 }],
    [10237, { base: 549, region: `hisui`, sc: `0001`, wild: !1 }],
    [10238, { base: 570, region: `hisui`, sc: `0001` }],
    [10239, { base: 571, region: `hisui`, sc: `0001` }],
    [10240, { base: 628, region: `hisui`, sc: `0001`, wild: !1 }],
    [10241, { base: 705, region: `hisui`, sc: `0001`, wild: !1 }],
    [10242, { base: 706, region: `hisui`, sc: `0001` }],
    [10243, { base: 713, region: `hisui`, sc: `0001`, wild: !1 }],
    [10244, { base: 724, region: `hisui`, sc: `0001`, wild: !1 }],
    [10250, { base: 128, region: `paldea`, sc: `0001`, breed: `combat` }],
    [10251, { base: 128, region: `paldea`, sc: `0002`, breed: `blaze` }],
    [10252, { base: 128, region: `paldea`, sc: `0003`, breed: `aqua` }],
    [10253, { base: 194, region: `paldea`, sc: `0002` }],
  ]),
  u = (e) =>
    typeof e == `number` &&
    Number.isInteger(e) &&
    ((e >= 1 && e <= 1025) || l.has(e)),
  d = (e) => l.get(e)?.base ?? e,
  f = [
    `fuck`,
    `shit`,
    `cunt`,
    `bitch`,
    `whore`,
    `slut`,
    `nigg`,
    `fag`,
    `nazi`,
    `hitler`,
    `penis`,
    `vagina`,
    `porn`,
    `kike`,
    `retard`,
  ],
  ee = [
    `admin`,
    `administrator`,
    `moderator`,
    `mod`,
    `system`,
    `server`,
    `staff`,
    `official`,
    `pmp`,
    `pocketmonplus`,
    `pokemonl`,
    `pokem`,
    `nintendo`,
    `gamefreak`,
  ],
  te = {
    0: `o`,
    1: `i`,
    3: `e`,
    4: `a`,
    5: `s`,
    7: `t`,
    "@": `a`,
    $: `s`,
    "!": `i`,
    "|": `i`,
  };
function p(e) {
  return e.normalize(`NFKC`).trim().replace(/\s+/g, ` `);
}
function m(e) {
  return p(e)
    .toLowerCase()
    .replace(/[ ._-]/g, ``);
}
function ne(e) {
  let t = [...e.toLowerCase()]
    .map((e) => te[e] ?? e)
    .join(``)
    .replace(/[^a-z]/g, ``);
  return f.some((e) => t.includes(e));
}
function re(e) {
  if (typeof e != `string`) return { ok: !1, reason: `Pick a name.` };
  let t = p(e);
  if (t.length < 3) return { ok: !1, reason: `At least 3 characters.` };
  if (t.length > 16) return { ok: !1, reason: `At most 16 characters.` };
  if (!/^[A-Za-z0-9 ._-]+$/.test(t))
    return {
      ok: !1,
      reason: `Letters, digits, spaces, dots, dashes and underscores only.`,
    };
  if (!/^[A-Za-z]/.test(t)) return { ok: !1, reason: `Start with a letter.` };
  if (!/[A-Za-z0-9]$/.test(t))
    return { ok: !1, reason: `End with a letter or digit.` };
  if (/[ ._-]{2}/.test(t))
    return { ok: !1, reason: `No two spaces or symbols in a row.` };
  let n = m(t);
  return ee.includes(n)
    ? { ok: !1, reason: `That name is reserved.` }
    : ne(t)
      ? { ok: !1, reason: `Please pick a different name.` }
      : { ok: !0, name: t, key: n };
}
function ie(e) {
  if (typeof e != `string`) return { ok: !1, reason: `Give it a name.` };
  let t = p(e);
  return t
    ? [...t].length > 12
      ? { ok: !1, reason: `At most 12 characters.` }
      : /^[\p{L}\p{N} .'\-♂♀]+$/u.test(t)
        ? ee.includes(m(t)) || ne(t)
          ? { ok: !1, reason: `Please pick a different name.` }
          : { ok: !0, nick: t }
        : { ok: !1, reason: `Letters, digits, spaces and . ' - only.` }
    : { ok: !1, reason: `Give it a name.` };
}
var ae = (e) => {
    let t = ie(e);
    return t.ok && t.nick === e;
  },
  oe = 6e4,
  se = 1e4,
  ce = (e) =>
    Array.isArray(e) &&
    e.length <= 4 &&
    e.every(
      (e) =>
        Array.isArray(e) &&
        e.length === 5 &&
        n(e[0], 1, 4) &&
        n(e[1], 0, 6) &&
        n(e[2], 0, 6) &&
        n(e[3], -100, 9999) &&
        n(e[4], -100, 100),
    ),
  le = 12,
  ue = 4e5,
  de = 2e3,
  fe = Math.ceil(de / 30) * 30,
  pe = (e) =>
    typeof e == `number` &&
    Number.isInteger(e) &&
    e >= 0 &&
    (e < fe || (e < 2370 && e % 30 < 6)),
  me = 9999,
  he = (e) => typeof e == `string` && /^[A-Z0-9]{4}$/.test(e),
  ge = `MAIN`,
  _e = [`BPRE`, `BPGE`, `BPEE`],
  ve = [
    `caught`,
    `starter`,
    `gift`,
    `egg`,
    `trade`,
    `bought`,
    `snagged`,
    `account`,
  ],
  h = (e) => typeof e == `string` && ve.includes(e),
  ye = (e) => typeof e == `string` && e.length <= 64 && /^[\w:#-]*$/.test(e),
  g = (e, t) => e === void 0 || t(e),
  be = (e, t, n) =>
    Array.isArray(e) &&
    e.length === 6 &&
    e.every(t) &&
    e.reduce((e, t) => e + t, 0) <= n + 0.01,
  _ = (r) =>
    e(r) &&
    u(r.national) &&
    n(r.level, 1, 100) &&
    (r.exp === void 0 || (t(r.exp, 1e7) && r.exp >= 0)) &&
    g(r.grades, (e) => be(e, (e) => n(e, 0, 6), 36)) &&
    g(r.train, (e) => be(e, (e) => t(e, 10) && e >= 0, 20)) &&
    g(r.focus, (e) => n(e, -1, 5)) &&
    g(r.size, (e) => t(e, 2) && e >= 0.5) &&
    g(r.nature, (e) => n(e, 0, 31)) &&
    g(r.shiny, (e) => typeof e == `boolean`) &&
    g(r.crystal, (e) => e === !0) &&
    g(r.tier, (e) => n(e, 0, 2)) &&
    g(r.gender, (e) => n(e, 1, 2)) &&
    g(r.abil, (e) => n(e, 0, 2)) &&
    g(r.abilSet, (e) => e === 1) &&
    g(r.nick, ae) &&
    g(
      r.moves,
      (e) => Array.isArray(e) && e.length <= 4 && e.every((e) => n(e, 0, 1023)),
    ) &&
    g(r.rare, (e) => n(e, 0, 15)) &&
    g(r.friendship, (e) => n(e, 0, 255)) &&
    g(r.uid, (e) => typeof e == `string` && /^[0-9a-f]{8,16}$/.test(e)) &&
    g(r.how, h) &&
    g(r.pc, pe) &&
    g(r.hp, (e) => t(e, 1) && e >= 0) &&
    g(r.status, (e) => n(e, 0, 7)) &&
    g(r.statusT, (e) => n(e, 0, 1e6)) &&
    g(r.ot, v) &&
    g(
      r.otName,
      (e) => typeof e == `string` && e.length >= 1 && e.length <= 16,
    ) &&
    g(
      r.ribbons,
      (e) =>
        Array.isArray(e) &&
        e.length <= 16 &&
        e.every((e) => typeof e == `string` && /^[a-z]{1,16}$/.test(e)),
    ) &&
    g(
      r.metAt,
      (e) => typeof e == `string` && e.length >= 1 && e.length <= 48,
    ) &&
    g(r.metLv, (e) => n(e, 1, 100)) &&
    g(r.metOn, (e) => t(e, 0x5af3107a4000) && e > 0) &&
    g(r.ball, (e) => typeof e == `string` && /^[a-zA-Z0-9]{1,24}$/.test(e)) &&
    g(r.dura, (e) => n(e, 0, 100)) &&
    g(r.forms, (e) => Array.isArray(e) && e.length <= 16 && e.every(we)) &&
    g(
      r.tether,
      (n) =>
        e(n) &&
        Object.keys(n).length === 1 &&
        t(n.until, 0x5af3107a4000) &&
        n.until > 0,
    ),
  xe = (t) => {
    if (!e(t)) return `not a record`;
    if (!_({ national: t.national, level: t.level }))
      return `national ${String(t.national)} level ${String(t.level)}`;
    let n = Object.keys(t).find(
      (e) => !_({ national: t.national, level: t.level, [e]: t[e] }),
    );
    return n ? `${n} ${JSON.stringify(t[n]).slice(0, 40)}` : `record`;
  },
  Se = (e) => e.dura === 0,
  Ce = (e, t = Date.now()) => {
    let n = e.tether;
    return !!n && typeof n.until == `number` && n.until > t;
  },
  we = (t) =>
    t === null ||
    (e(t) &&
      u(t.national) &&
      Array.isArray(t.moves) &&
      t.moves.length <= 4 &&
      t.moves.every((e) => n(e, 0, 1023)) &&
      g(
        t.grades,
        (e) => Array.isArray(e) && e.length === 6 && e.every((e) => n(e, 0, 6)),
      ) &&
      g(t.nature, (e) => n(e, 0, 31))),
  v = (e) =>
    typeof e == `string` && /^[0-9a-z_-]{1,32}\.[0-9a-z]{1,12}$/.test(e);
function y(t, n = 0, r = { n: 0 }) {
  return ++r.n > ue || n > le
    ? !1
    : Array.isArray(t)
      ? t.every((e) => y(e, n + 1, r))
      : e(t)
        ? Object.values(t).every((e) => y(e, n + 1, r))
        : t === null ||
          typeof t == `string` ||
          typeof t == `boolean` ||
          (typeof t == `number` && Number.isFinite(t));
}
function Te(r) {
  if (!e(r)) return `not an object`;
  if (!y(r)) return `too deep or too large`;
  if (!t(r.x, 1e6) || !t(r.z, 1e6)) return `bad position`;
  if (r.region !== void 0 && !ye(r.region)) return `bad region`;
  let i = r.party;
  if (!Array.isArray(i) || i.length > 6) return `bad party`;
  {
    let e = i.findIndex((e) => !_(e));
    if (e >= 0) return `bad party: #${e + 1} ${xe(i[e])}`;
  }
  if (r.box !== void 0 && (!Array.isArray(r.box) || r.box.length > de))
    return `bad box`;
  if (Array.isArray(r.box)) {
    let e = r.box,
      t = e.findIndex((e) => !_(e));
    if (t >= 0) return `bad box: #${t + 1} ${xe(e[t])}`;
  }
  let a = r.pcBoxes;
  if (
    a !== void 0 &&
    (!e(a) ||
      (a.names !== void 0 &&
        (!Array.isArray(a.names) ||
          a.names.length > 79 ||
          !a.names.every((e) => typeof e == `string` && e.length <= 16))) ||
      (a.at !== void 0 && !n(a.at, 0, 78)))
  )
    return `bad pc boxes`;
  let o = r.bag;
  if (
    o !== void 0 &&
    (!e(o) ||
      Object.keys(o).length > 500 ||
      !Object.entries(o).every(([e, t]) => e.length <= 40 && n(t, 0, 9999)))
  )
    return `bad bag`;
  let s = r.pcItems;
  if (
    s !== void 0 &&
    (!e(s) ||
      Object.keys(s).length > 300 ||
      !Object.entries(s).every(([e, t]) => e.length <= 40 && n(t, 0, 9999)))
  )
    return `bad pc items`;
  if (!n(r.lead, 0, 5)) return `bad lead`;
  let c = r.rest;
  if (!e(c) || !t(c.x, 1e6) || !t(c.z, 1e6) || (c.key !== void 0 && !ye(c.key)))
    return `bad rest point`;
  if (r.look !== void 0 && !Sr(r.look)) return `bad look`;
  let l = r.name;
  if (
    l !== void 0 &&
    (typeof l != `string` ||
      l.length < 1 ||
      l.length > 16 ||
      !/^[A-Za-z0-9 ._-]+$/.test(l))
  )
    return `bad name`;
  let d = r.backstory;
  if (d !== void 0) {
    if (!e(d)) return `bad backstory`;
    let r = d.starter;
    if (r !== void 0 && (!e(r) || !u(r.national) || !n(r.level, 1, 100)))
      return `bad starter`;
    let i = d.perks;
    if (
      i !== void 0 &&
      (!e(i) ||
        !Object.values(i).every((e) => typeof e == `boolean` || t(e, 5)))
    )
      return `bad perks`;
  }
  return null;
}
function Ee(e, t) {
  let n = new Set(),
    r = (e) => {
      let t = e?.uid;
      return typeof t != `string` || (!n.has(t) && (n.add(t), !0));
    },
    i = e.filter(r),
    a = t.filter(r);
  return {
    party: i,
    box: a,
    dropped: e.length - i.length + t.length - a.length,
  };
}
var De = 999999,
  Oe = [`trophy.`, `gear.`, `dye.`],
  ke = (e) => typeof e == `string` && Oe.some((t) => e.startsWith(t)),
  Ae = /^[0-9a-f]{8,16}$/,
  je = (e) => typeof e == `string` && Ae.test(e),
  Me = `market.stamps.`,
  Ne = `flag.pc-transfer`;
function Pe(e, t) {
  if (t.uid) return e.findIndex((e) => e.uid === t.uid);
  let n = e[t.i];
  return n && !n.uid && n.national === t.national && n.level === t.level
    ? t.i
    : -1;
}
function Fe(e = Math.random) {
  let t = ``;
  for (let n = 0; n < 16; n++) t += Math.floor(e() * 16).toString(16);
  return t;
}
function Ie(e, t) {
  let { uid: n, pc: r, ...i } = t;
  return {
    ...i,
    ...(e.uid === void 0 ? {} : { uid: e.uid }),
    ...(e.pc === void 0 ? {} : { pc: e.pc }),
  };
}
function Le(t) {
  let n = t.ledger;
  return Array.isArray(n)
    ? n.filter((t) => e(t) && typeof t.id == `string` && e(t.delta))
    : [];
}
var Re = De,
  ze = `vendorPermit`,
  Be = 1e5,
  Ve = { team: 3, field: 1, items: !1, wager: 0 },
  b = (e, t) => Array.isArray(e) && e.length === t && e.every(Ue);
function He(t) {
  if (
    !e(t) ||
    !Object.keys(t).every((e) =>
      [`mk`, `on`, `ms`, `mv`, `ht`, `ko`, `ready`, `cl`].includes(e),
    )
  )
    return !1;
  let r = (e) => n(e, 0, 5);
  return !(
    (t.mk !== void 0 && !(b(t.mk, 5) || b(t.mk, 6))) ||
    (t.on !== void 0 && t.on !== 1) ||
    (t.ms !== void 0 &&
      !(
        Array.isArray(t.ms) &&
        t.ms.length <= 6 &&
        t.ms.every(
          (e) =>
            (b(e, 10) || (b(e, 11) && e[10] === 1)) &&
            r(e[0]) &&
            u(e[1]) &&
            n(e[2], 1, 100) &&
            n(e[3], 0, 1e5) &&
            n(e[4], 1, 1e5),
        )
      )) ||
    (t.cl !== void 0 && !ce(t.cl)) ||
    (t.mv !== void 0 &&
      !(
        Array.isArray(t.mv) &&
        t.mv.length <= 4 &&
        t.mv.every(
          (e) =>
            (b(e, 5) || (b(e, 6) && n(e[5], 0, 31))) &&
            r(e[0]) &&
            n(e[1], 1, 1e3),
        )
      )) ||
    (t.ht !== void 0 &&
      !(
        Array.isArray(t.ht) &&
        t.ht.length <= 8 &&
        t.ht.every(
          (e) =>
            b(e, 4) && r(e[0]) && r(e[1]) && n(e[2], 1, 1e3) && n(e[3], 0, 1e5),
        )
      )) ||
    (t.ko !== void 0 &&
      !(Array.isArray(t.ko) && t.ko.length <= 6 && t.ko.every(r)))
  );
}
var Ue = (e) => typeof e == `number` && Number.isFinite(e) && Math.abs(e) < 1e6,
  We = (t) =>
    e(t) &&
    n(t.team, 1, 6) &&
    n(t.field, 1, 3) &&
    typeof t.items == `boolean` &&
    n(t.wager, 0, 1e5) &&
    t.field <= t.team &&
    (t.level === void 0 || n(t.level, 1, 100)) &&
    (t.format === void 0 ||
      (typeof t.format == `string` && t.format.length <= 24)) &&
    (t.match === void 0 ||
      (typeof t.match == `string` && /^[0-9a-z]{8,40}$/.test(t.match))),
  Ge = (e, t) =>
    e
      .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ` `)
      .replace(/\s+/g, ` `)
      .trim()
      .slice(0, t),
  Ke = (e) => Ge(e, 24),
  x = 1440,
  qe = Date.UTC(2026, 0, 1),
  Je = (e) => ((e - qe) * 48) / 6e4,
  Ye = (e) => qe + (e * 6e4) / 48;
function Xe(e, t) {
  let n = Math.floor(t / x),
    r = null;
  for (let i = n - 1; i <= n + 1 && !r; i++)
    for (let n = 0; n < e.starts.length; n++) {
      let a = i * x + e.starts[n],
        o = { round: i * 8 + n, open: a - e.signup, start: a, end: a + e.live };
      if (t < o.end) {
        r = o;
        break;
      }
    }
  let i = r;
  return {
    ...i,
    phase: t >= i.start ? `live` : t >= i.open ? `signup` : `off`,
  };
}
var Ze = x / 4,
  Qe = (e, t, n) => {
    let r = !1;
    for (let i = 0, a = e.length - 1; i < e.length; a = i++) {
      let [o, s] = e[i],
        [c, l] = e[a];
      s > n != l > n && t < ((c - o) * (n - s)) / (l - s) + o && (r = !r);
    }
    return r;
  };
function $e(e, t) {
  let n = t.startsWith(`world:`) ? t.slice(6) : t,
    r = e.contests.filter((e) => e.region === n && e.grounds?.length);
  if (!r.length) return;
  let i = r.map((e) =>
    [0, 1, 2, 3].filter((t) =>
      e.starts.some((n) => n < (t + 1) * Ze && n + e.live > t * Ze),
    ),
  );
  return (e, t, n) => {
    let a = Math.min(3, Math.floor(n.dayPhase * 4));
    for (let n = 0; n < r.length; n++)
      if (i[n].includes(a) && Qe(r[n].grounds, e, t)) return r[n].pool;
    return null;
  };
}
function et(e, t) {
  let n = Math.floor(t / 8),
    r = t - n * 8,
    i = n * x + (e.starts[r] ?? e.starts[0]);
  return { round: t, open: i - e.signup, start: i, end: i + e.live };
}
function tt(e) {
  let t = Math.imul(e ^ 2654435769, 2654435761) >>> 0 || 1;
  return () => (
    (t ^= t << 13),
    (t ^= t >>> 17),
    (t ^= t << 5),
    (t >>> 0) / 4294967296
  );
}
var nt = (e) => {
  let t = 2166136261;
  for (let n = 0; n < e.length; n++)
    t = Math.imul(t ^ e.charCodeAt(n), 16777619);
  return t >>> 0;
};
function rt(e, t) {
  let n = t() * e.reduce((e, t) => e + t.weight, 0);
  for (let t of e) if (((n -= t.weight), n < 0)) return t;
  return e[e.length - 1];
}
function it(e, t) {
  return e.targets?.length
    ? e.targets[Math.floor(tt(nt(e.id) ^ t)() * e.targets.length)]
    : null;
}
function at(e, r) {
  let i = e.pool.find((e) => e.national === r.n);
  if (!i) return !1;
  let a = Math.ceil(i.max * (r.tier >= 1 ? 1.45 : 1)) + 3;
  return (
    n(r.lv, Math.max(1, i.min - 3), a) &&
    Array.isArray(r.g) &&
    r.g.length === 6 &&
    r.g.every((e) => n(e, 0, 6)) &&
    r.g.reduce((e, t) => e + t, 0) <= 18 &&
    t(r.sz) &&
    r.sz >= 0.6 &&
    r.sz <= 1.7 &&
    n(r.hp, 0, 100) &&
    typeof r.sh == `boolean` &&
    n(r.tier, 0, 1)
  );
}
function ot(e, t, n) {
  if (!at(e, n)) return 0;
  if (e.score === `trophy`)
    return n.n === it(e, t) ? Math.round(n.sz * 1e3) / 10 + n.lv / 100 : 0;
  let r = e.pool.find((e) => e.national === n.n),
    i = Math.max(...e.pool.map((e) => e.max)),
    a = Math.max(...e.pool.map((e) => e.weight)),
    o = Math.min(100, (n.lv / i) * 100),
    s = (n.g.reduce((e, t) => e + t, 0) / 18) * 100,
    c = (1 - r.weight / a) * 100;
  return Math.round(o + s + n.hp + c + (n.sh ? 50 : 0));
}
function st(e, t) {
  let n = tt(nt(e.id) * 31 + t),
    r = [...e.rivals],
    i = [],
    a = it(e, t);
  for (let o = 0; o < 3 && r.length; o++) {
    let o = r.splice(Math.floor(n() * r.length), 1)[0],
      s =
        a === null
          ? rt(e.pool, n)
          : (e.pool.find((e) => e.national === a) ?? rt(e.pool, n)),
      c = Math.round(s.min + (s.max - s.min) * n()),
      l = Array.from({ length: 6 }, () => Math.floor(1 + n() * 4)),
      u = {
        n: s.national,
        lv: c,
        g: l,
        sz: Math.round((0.95 + 0.25 * n() * n()) * 1e3) / 1e3,
        hp: Math.round(40 + 60 * n()),
        sh: !1,
        tier: 0,
      };
    i.push({
      name: o,
      score: ot(e, t, u),
      n: u.n,
      ...(e.score === `trophy` ? { sz: u.sz } : {}),
      rival: !0,
    });
  }
  return i;
}
var ct = (e) =>
    [...e].sort((e, t) => t.score - e.score || e.name.localeCompare(t.name)),
  lt = (e, t) => e.prizes[t - 1] ?? e.consolation,
  ut = (e, t) => e.coins?.[Math.min(t, e.coins.length) - 1] ?? 0,
  dt = 9e5;
function ft(e, t, n = Math.random) {
  let r = {};
  for (let [e, i] of t) {
    let t = Math.max(0, Math.floor(i)),
      a = Math.floor(t / 3) + (t % 3 && n() < 1 / 3 ? 1 : 0);
    a > 0 && (r[e] = a);
  }
  let i = Object.entries(r)
    .sort((e, t) => t[1] - e[1])
    .slice(0, 24);
  return { money: Math.max(0, Math.floor(e)), items: Object.fromEntries(i) };
}
function pt(e, t = Math.random, n = 1) {
  let r = new Map(e.filter(([, e]) => e > 0)),
    i = {};
  for (let e = t() < 0.5 ? n : n + 1; e > 0 && r.size; e--) {
    let e = [...r.keys()],
      n = e[Math.min(e.length - 1, Math.floor(t() * e.length))];
    i[n] = (i[n] ?? 0) + 1;
    let a = r.get(n) - 1;
    a > 0 ? r.set(n, a) : r.delete(n);
  }
  return i;
}
var mt = (e) => Object.values(e).reduce((e, t) => e + t, 0),
  ht = 15e3,
  S = 9e3,
  gt = [12, 0, 5, 10, 3, 4, 9, 2, 7, 8, 1, 6, 11],
  C = (Math.PI * 2) / 13,
  _t = (e) => (gt.indexOf(e) + 0.5) * C,
  vt = 2,
  yt = 0.93,
  bt = 0.8,
  w = 0.63,
  xt = (e) => () => {
    e = (e + 1831565813) | 0;
    let t = Math.imul(e ^ (e >>> 15), 1 | e);
    return (
      (t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t),
      ((t ^ (t >>> 14)) >>> 0) / 4294967296
    );
  };
function St(e) {
  let t = xt(e),
    n = 5200 + Math.floor(t() * 700),
    r = 2 + Math.floor(t() * 3),
    i = [];
  for (let e = 0; e < r; e++)
    i.push(t() < 0.22 && e > 0 ? -1 : 1 + Math.floor(t() * 2));
  let a = [],
    o = n,
    s = i.reduce((e, t) => e + t, 0);
  for (let e = 0; e < r; e++) {
    let n = [520, 400, 310, 240][e] * (0.85 + t() * 0.3),
      r = s;
    ((s -= i[e]),
      a.push([o, n, r, [0.22, 0.14, 0.08, 0.045][e] * (0.8 + t() * 0.4)]),
      (o += n));
  }
  return { drop: n, hops: a };
}
function Ct(e, t, n) {
  let r = Math.max(0, Math.min(S, n)),
    i = r / S,
    a = Math.PI * 2 * vt * (1 - (1 - i) ** 2),
    { drop: o, hops: s } = St(e),
    c = _t(t),
    l = s[s.length - 1],
    u = c + s[0][2] * C;
  if (r < o) {
    let t = 1 - r / o,
      n = u + (Math.PI * 2 * (8 + (e % 3)) * (t + 1.5 * t * t)) / 2.5,
      i = Math.max(0, (r - (o - 1e3)) / 1e3);
    return {
      wheel: a,
      ball: a + n,
      r: yt + -0.13 * i * i,
      lift: 0,
      settled: !1,
    };
  }
  for (let e = 0; e < s.length; e++) {
    let [t, n, i, o] = s[e],
      l = e + 1 < s.length ? s[e + 1][2] : 0;
    if (r >= t + n) continue;
    let u = (r - t) / n,
      d = u * u * (3 - 2 * u),
      f = e === 0 ? bt : w;
    return {
      wheel: a,
      ball: a + c + (i + (l - i) * d) * C,
      r: f + (w - f) * Math.min(1, u * 1.6),
      lift: o * 4 * u * (1 - u),
      settled: !1,
    };
  }
  let d = r - l[0] - l[1],
    f = d < 400 ? Math.sin(d / 40) * 0.06 * (1 - d / 400) : 0;
  return { wheel: a, ball: a + c + f * C, r: w, lift: 0, settled: !0 };
}
function wt(e, t) {
  return e < 13
    ? e === t
      ? 12
      : 0
    : t === 12
      ? 0
      : e < 17
        ? t % 4 == e - 13
          ? 4
          : 0
        : Math.floor(t / 4) === e - 17
          ? 3
          : 0;
}
function Tt(e, t) {
  let n = 0,
    r = 0;
  for (let [i, a] of e) ((n += a), (r += a * wt(i, t)));
  return { staked: n, won: r };
}
var Et = { 147: 4e3, 148: 7e3, 149: 14e3 },
  Dt = { shiny: 2500, titan: 1500 },
  Ot = [
    `plain`,
    `timid`,
    `shy`,
    `calm`,
    `gentle`,
    `curious`,
    `bold`,
    `brash`,
    `fierce`,
    `bashful`,
    `lazy`,
    `playful`,
    `proud`,
    `stubborn`,
    `sly`,
    `hasty`,
    `loyal`,
    `vain`,
    `moody`,
  ],
  kt = {
    bruiser: [`fierce`, `brash`, `bold`, `stubborn`, `proud`],
    sweeper: [`brash`, `bold`, `curious`, `hasty`],
    skirmisher: [`curious`, `bold`, `timid`, `playful`, `hasty`],
    tank: [`calm`, `gentle`, `plain`, `stubborn`, `lazy`],
    support: [`gentle`, `calm`, `shy`, `loyal`],
    control: [`calm`, `shy`, `curious`, `sly`, `vain`],
  },
  T = { low: 0.5, high: 2.5, suits: 1.3, shiny: 2, tier: [1, 1.25, 1.6] },
  At = { "ryoma-fancier": { place: `world:blackthorn`, name: `Ryoma` } };
function jt(e) {
  if (!e || e.length !== 6) return 0;
  let t = e.reduce((e, t) => e + t, 0),
    n = [...e].sort((e, t) => t - e),
    r = n[0] + n[1],
    i = (e) => Math.max(0, Math.min(1, e));
  return Math.round((0.5 * i((t - 12) / 6) + 0.5 * i((r - 6) / 6)) * 100) / 100;
}
function Mt(e, t) {
  let n = e.shiny === !0,
    r = e.tier === 2,
    i = Et[e.national] ?? (n ? Dt.shiny : r ? Dt.titan : 0);
  if (!i || e.egg) return null;
  let a = jt(Array.isArray(e.grades) ? e.grades : void 0),
    o = Ot[typeof e.nature == `number` ? e.nature : 0],
    s = !!o && !!t && (kt[t] ?? []).includes(o),
    c = T.tier[typeof e.tier == `number` ? e.tier : 0] ?? 1,
    l =
      i *
      (T.low + (T.high - T.low) * a) *
      (s ? T.suits : 1) *
      (n ? T.shiny : 1) *
      c;
  return { price: Math.round(l / 50) * 50, potential: a, suits: s };
}
var Nt = 3e4,
  Pt = (e) => e.startsWith(`~`),
  Ft = { Walk: 1, Lines: 2, Vs: 3, Marks: 4, Count: 5 },
  E = [
    { name: `Red`, shades: [`#f57d4a`, `#e83b3b`, `#ae2334`, `#6e2727`] },
    { name: `Crimson`, shades: [`#f04f78`, `#c32454`, `#831c5d`, `#45293f`] },
    { name: `Orange`, shades: [`#f79617`, `#fb6b1d`, `#b33831`, `#6e2727`] },
    { name: `Rust`, shades: [`#e6904e`, `#cd683d`, `#9e4539`, `#7a3045`] },
    { name: `Yellow`, shades: [`#fbff86`, `#f9c22b`, `#e6904e`, `#9e4539`] },
    { name: `Tan`, shades: [`#fdcbb0`, `#fbb954`, `#cd683d`, `#9e4539`] },
    { name: `Lime`, shades: [`#fbff86`, `#d5e04b`, `#a2a947`, `#676633`] },
    { name: `Olive`, shades: [`#d5e04b`, `#a2a947`, `#676633`, `#4c3e24`] },
    { name: `Green`, shades: [`#91db69`, `#1ebc73`, `#239063`, `#165a4c`] },
    { name: `Forest`, shades: [`#1ebc73`, `#239063`, `#165a4c`, `#313638`] },
    { name: `Sage`, shades: [`#b2ba90`, `#92a984`, `#547e64`, `#374e4a`] },
    { name: `Teal`, shades: [`#30e1b9`, `#0eaf9b`, `#0b8a8f`, `#0b5e65`] },
    { name: `Aqua`, shades: [`#8ff8e2`, `#30e1b9`, `#0eaf9b`, `#0b8a8f`] },
    { name: `Sky`, shades: [`#8fd3ff`, `#4d9be6`, `#4d65b4`, `#484a77`] },
    { name: `Blue`, shades: [`#4d9be6`, `#4d65b4`, `#484a77`, `#323353`] },
    { name: `Navy`, shades: [`#4d65b4`, `#484a77`, `#323353`, `#2e222f`] },
    { name: `Lavender`, shades: [`#eaaded`, `#a884f3`, `#905ea9`, `#6b3e75`] },
    { name: `Purple`, shades: [`#a884f3`, `#905ea9`, `#6b3e75`, `#45293f`] },
    { name: `Pink`, shades: [`#fca790`, `#ed8099`, `#cf657f`, `#a24b6f`] },
    { name: `Rose`, shades: [`#f68181`, `#f04f78`, `#c32454`, `#831c5d`] },
    { name: `Mauve`, shades: [`#cf657f`, `#a24b6f`, `#753c54`, `#45293f`] },
    { name: `Brown`, shades: [`#cd683d`, `#9e4539`, `#7a3045`, `#45293f`] },
    { name: `Taupe`, shades: [`#ab947a`, `#966c6c`, `#625565`, `#3e3546`] },
    { name: `White`, shades: [`#ffffff`, `#ffffff`, `#c7dcd0`, `#9babb2`] },
    { name: `Silver`, shades: [`#ffffff`, `#c7dcd0`, `#9babb2`, `#7f708a`] },
    { name: `Grey`, shades: [`#c7dcd0`, `#9babb2`, `#7f708a`, `#625565`] },
    { name: `Charcoal`, shades: [`#7f708a`, `#625565`, `#3e3546`, `#2e222f`] },
    { name: `Black`, shades: [`#625565`, `#3e3546`, `#2e222f`, `#2e222f`] },
  ],
  D = (e) => e.shades[1],
  It = (e) => {
    let t = parseInt(e.slice(1, 7), 16);
    return [(t >> 16) & 255, (t >> 8) & 255, t & 255];
  };
function Lt(e, t) {
  let n = (e[0] + t[0]) / 2,
    r = e[0] - t[0],
    i = e[1] - t[1],
    a = e[2] - t[2];
  return (2 + n / 256) * r * r + 4 * i * i + (2 + (255 - n) / 256) * a * a;
}
var Rt = new Map(E.map((e) => [D(e), e]));
function zt(e, t = E) {
  let n = e.toLowerCase(),
    r = Rt.get(n);
  if (r && t.includes(r)) return r;
  let i = It(n),
    a = t[0] ?? E[0],
    o = 1 / 0;
  for (let e of t) {
    let t = Lt(i, It(D(e)));
    t < o && ((o = t), (a = e));
  }
  return a;
}
var Bt = {
    catch: { steps: [1, 3, 6, 10, 20] },
    defeat: { steps: [1, 3, 6, 10, 20] },
    moves: { steps: [1, 2, 4, 6] },
    strong: { steps: [1] },
    night: { steps: [1] },
    weather: { steps: [1] },
    size: { steps: [1] },
    line: { steps: [1], weight: 2 },
    kin: { steps: [1] },
    rare: { steps: [1] },
  },
  O = {
    Strong: 1,
    Titan: 2,
    Shiny: 4,
    Night: 8,
    Weather: 16,
    Line: 32,
    Kin: 64,
    OddSize: 128,
  };
function Vt(e, t) {
  switch (t) {
    case `catch`:
      return e.c;
    case `defeat`:
      return e.d;
    case `moves`:
      return e.m.length;
    case `strong`:
      return e.f & O.Strong ? 1 : 0;
    case `night`:
      return e.f & O.Night ? 1 : 0;
    case `weather`:
      return e.f & O.Weather ? 1 : 0;
    case `size`:
      return e.f & O.OddSize ? 1 : 0;
    case `line`:
      return e.f & O.Line ? 1 : 0;
    case `kin`:
      return e.f & O.Kin ? 1 : 0;
    case `rare`:
      return e.f & (O.Titan | O.Shiny) ? 1 : 0;
  }
}
var Ht = (e) => re(e);
function Ut(e, t = ``) {
  if (typeof e != `string` || !e) return `Pick a password.`;
  let n = [...e.normalize(`NFKC`)].length;
  return n < 8
    ? `At least 8 characters.`
    : n > 128
      ? `At most 128 characters.`
      : t && m(e) === m(t)
        ? `Not your username.`
        : null;
}
var Wt = [`admin`, `mod`, `cm`, `editor`, `explorer`],
  Gt = [`cm`];
function Kt(e) {
  let t = (e ?? ``).toLowerCase().split(/[\s,]+/);
  return Wt.filter((e) => t.includes(e));
}
var qt = (e) => e.includes(`admin`),
  Jt = (e) => e.includes(`admin`) || e.includes(`mod`),
  Yt = (e) => e.includes(`admin`) || e.includes(`editor`),
  Xt = (e) => Jt(e) || Yt(e) || e.includes(`cm`) || e.includes(`explorer`),
  Zt = [`admin`, `gm`, `cm`],
  Qt = (e) =>
    e.includes(`admin`)
      ? `admin`
      : e.includes(`mod`)
        ? `gm`
        : e.includes(`cm`)
          ? `cm`
          : void 0,
  $t = (e) => Zt.includes(e),
  en = 3e5,
  k = /^[A-Za-z0-9_]{1,40}$/,
  tn = 1e6,
  nn = new Set([
    `national`,
    `level`,
    `moves`,
    `shiny`,
    `nature`,
    `abil`,
    `gender`,
    `grades`,
    `nick`,
    `friendship`,
    `item`,
  ]),
  rn = /^[A-Za-z0-9_]{1,40}$/,
  an = (e, t) => ({
    national: e.national,
    level: e.level,
    ...(e.moves?.length ? { moves: [...e.moves] } : {}),
    ...(e.shiny ? { shiny: !0 } : {}),
    ...(e.nature === void 0 ? {} : { nature: e.nature }),
    ...(e.abil === void 0 ? {} : { abil: e.abil }),
    ...(e.gender === void 0 ? {} : { gender: e.gender }),
    ...(e.grades ? { grades: [...e.grades] } : {}),
    ...(e.nick === void 0 ? {} : { nick: e.nick }),
    ...(e.friendship === void 0 ? {} : { friendship: e.friendship }),
    ...(e.item === void 0 ? {} : { item: e.item }),
    how: `gift`,
    uid: t,
  });
function on(t, r = 32) {
  if (!e(t)) return `not a Pokémon`;
  let i = Object.keys(t).find((e) => !nn.has(e));
  if (i) return `${i}: not something a gift sets`;
  if (!n(t.national, 1, 1025)) return `species: a national number 1–${c}`;
  if (!n(t.level, 1, 100)) return `level: 1–100`;
  let a = t.moves;
  if (
    a !== void 0 &&
    !(
      Array.isArray(a) &&
      a.length <= 4 &&
      a.every((e) => n(e, 1, 1023)) &&
      new Set(a).size === a.length
    )
  )
    return `moves: up to 4 known moves, none twice`;
  if (t.shiny !== void 0 && typeof t.shiny != `boolean`)
    return `shiny: true or false`;
  if (t.nature !== void 0 && !n(t.nature, 0, Math.min(31, r - 1)))
    return `personality: not one the game has`;
  if (t.abil !== void 0 && !n(t.abil, 0, 2))
    return `ability: 0 (first), 1 (second) or 2 (hidden)`;
  if (t.gender !== void 0 && !n(t.gender, 1, 2))
    return `gender: 1 (male) or 2 (female)`;
  let o = t.grades;
  return o !== void 0 &&
    !(
      Array.isArray(o) &&
      o.length === 6 &&
      o.every((e) => n(e, 0, 6)) &&
      o.reduce((e, t) => e + t, 0) <= 18
    )
    ? `grades: six potential grades F–S, at most 18 in all (C everywhere)`
    : t.nick !== void 0 && !ae(t.nick)
      ? `nickname: 1–12 letters, digits, spaces and . ' - ♂ ♀, nothing rude`
      : t.friendship !== void 0 && !n(t.friendship, 0, 255)
        ? `friendship: 0–255`
        : t.item !== void 0 &&
            (typeof t.item != `string` || !rn.test(t.item) || ke(t.item))
          ? `held item: a bag item, not a bound one`
          : _(an(t, `0000000000000000`))
            ? null
            : `that record does not pass the save check`;
}
var sn = /^staff gift from ([A-Za-z0-9 ._-]{1,40}): (.+)$/s;
function cn(e) {
  let t = sn.exec(e);
  return t ? { by: t[1], note: t[2] } : null;
}
var ln = (e) => typeof e == `string` && /^world-[a-z0-9-]{1,40}$/.test(e),
  un = /^[a-z0-9]{1,16}$/,
  dn = 16785409,
  fn = 63,
  pn = (e) => n(e, 0, 4) || (n(e, 16, 524303) && (e - 16) % 8 < 7),
  mn = (e) => n(e, 1, 15) && (e & 7) >= 1 && (e & 7) <= 5,
  hn =
    /^(buildings|props|signs|trees|fences|paths|caves|items|obstacles|ledges|bridges|piers|folk|places|waters|rivers|courts)\.(\d{1,5}|n[a-z0-9]{1,16})$/,
  A = /^[a-z][a-z0-9_-]{0,39}$/,
  gn = /^(kit:)?[a-z0-9_-]{1,40}$/,
  j = /^[a-z0-9-]{1,40}$/,
  M = (e, t, n = !1) =>
    typeof e == `string` &&
    e.length >= 1 &&
    e.length <= t &&
    !(n ? /[\u0000-\u0009\u000b-\u001f<>]/ : /[\u0000-\u001f<>]/).test(e),
  N = (e, n = 8192) =>
    Array.isArray(e) && e.length === 2 && t(e[0], n) && t(e[1], n),
  P = (t, n, r) =>
    e(t) &&
    n.every((e) => e in t) &&
    Object.entries(t).every(([e, t]) => r[e]?.(t) === !0),
  F = { x: (e) => t(e, 8192), z: (e) => t(e, 8192) },
  I = /^[a-z0-9][a-z0-9_-]{0,39}$/,
  _n = (e) =>
    Array.isArray(e) &&
    e.length <= 32 &&
    e.every((e) => typeof e == `string` && I.test(e)),
  L = (e, t, n) =>
    Array.isArray(e) && e.length >= t && e.length <= n && e.every((e) => N(e)),
  vn = (e, n) =>
    Array.isArray(e) &&
    e.length === 4 &&
    e.every((e) => t(e, n)) &&
    e[0] < e[2] &&
    e[1] < e[3],
  yn = (e) =>
    Array.isArray(e) &&
    e.length <= 16 &&
    e.every((e) =>
      P(e, [`national`, `min`, `max`], {
        national: (e) => n(e, 1, 1025),
        min: (e) => n(e, 1, 100),
        max: (e) => n(e, 1, 100),
        rare: (e) => n(e, 0, 9),
      }),
    ),
  bn = (e) => n(e, -3, 3),
  R = (e) => t(e) && e >= 0.05 && e <= 16,
  z = {
    places: [
      [`name`, `poly`],
      {
        name: (e) => M(e, 60),
        poly: (e) => L(e, 3, 256),
        blurb: (e) => M(e, 600),
        music: (e) =>
          n(e, 0, 9999) ||
          (typeof e == `string` && /^[a-z0-9-]{1,40}$/.test(e)),
        town: (e) => typeof e == `boolean`,
        climate: (e) => typeof e == `string` && A.test(e),
        canopy: (e) => e === `viridian` || e === `ilex`,
        springs: (e) => typeof e == `boolean`,
        noFly: (e) => e === !0,
        centre: (e) => N(e),
      },
    ],
    buildings: [
      [`x`, `z`, `w`, `d`],
      {
        ...F,
        w: (e) => t(e) && e > 0 && e <= 512,
        d: (e) => t(e) && e > 0 && e <= 512,
        kind: (e) => typeof e == `string` && A.test(e),
        name: (e) => M(e, 60),
        model: (e) => typeof e == `string` && gn.test(e),
        vending: (e) => typeof e == `string` && A.test(e),
        rot: bn,
        scale: R,
        door: (e) => N(e, 128),
        entrance: (e) =>
          P(e, [], {
            at: (e) => N(e, 128),
            face: (e) => n(e, 0, 3),
            w: (e) => t(e) && e >= 0.5 && e <= 16,
            deep: (e) => t(e) && e >= 0.5 && e <= 12,
          }),
        solid: (e) => vn(e, 256),
        land: (e) => N(e, 128),
        interior: (e) => typeof e == `string` && A.test(e),
        below: (e) =>
          P(e, [`to`, `toAt`], {
            to: (e) => typeof e == `string` && j.test(e),
            toAt: (e) => N(e),
          }),
        opensInto: (e) =>
          P(e, [`world`, `building`], {
            world: (e) => typeof e == `string` && j.test(e),
            building: (e) => M(e, 60),
          }),
        home: (e) =>
          typeof e == `string` && /^[a-z0-9][a-z0-9-]{0,47}$/.test(e),
        units: (e) => n(e, 1, 999),
        party: (e) => e === !0,
        luxury: (e) => e === !0,
        noLane: (e) => e === !0,
        ways: (e) =>
          Array.isArray(e) &&
          e.length <= 8 &&
          e.every((e) =>
            P(e, [`at`, `face`], {
              at: (e) => N(e),
              face: (e) => e === `n` || e === `s` || e === `e` || e === `w`,
              floor: (e) => n(e, 1, 64),
            }),
          ),
      },
    ],
    props: [
      [`kind`, `x`, `z`],
      { ...F, kind: (e) => typeof e == `string` && A.test(e), scale: R },
    ],
    signs: [
      [`x`, `z`, `text`],
      {
        ...F,
        text: (e) =>
          Array.isArray(e) &&
          e.length >= 1 &&
          e.length <= 12 &&
          e.every((e) => M(e, 600, !0)),
        kind: (e) =>
          e === `route` || e === `tips` || e === `town` || e === `notice`,
        rot: bn,
      },
    ],
    trees: [
      [`id`, `x`, `z`, `crop`],
      {
        ...F,
        id: (e) => typeof e == `string` && A.test(e),
        crop: (e) => typeof e == `string` && A.test(e),
      },
    ],
    caves: [
      [`id`, `at`, `to`, `toAt`],
      {
        id: (e) => typeof e == `string` && I.test(e),
        at: (e) => N(e),
        to: (e) => typeof e == `string` && j.test(e),
        toAt: (e) => N(e),
        name: (e) => M(e, 60),
        door: (e) => e === !0,
        face: (e) => t(e, 360),
        ladder: (e) => e === `up` || e === `down`,
        of: (e) =>
          typeof e == `string` &&
          /^buildings\.(\d{1,5}|n[a-z0-9]{1,16})$/.test(e),
        reach: (e) => vn(e, 32),
        room: (e) =>
          P(e, [`name`, `at`], { name: (e) => M(e, 60), at: (e) => N(e) }),
      },
    ],
    items: [
      [`id`, `x`, `z`, `item`],
      {
        ...F,
        id: (e) => typeof e == `string` && I.test(e),
        item: (e) => typeof e == `string` && k.test(e),
        n: (e) => n(e, 1, 99),
        hidden: (e) => typeof e == `boolean`,
        y: (e) => t(e, 512),
        tide: (e) => typeof e == `boolean`,
        sacred: (e) => typeof e == `boolean`,
      },
    ],
    obstacles: [
      [`id`, `kind`],
      {
        id: (e) => typeof e == `string` && I.test(e),
        kind: (e) => typeof e == `string` && A.test(e),
        at: (e) => N(e),
        points: (e) => L(e, 1, 64),
        r: (e) => t(e) && e >= 0 && e <= 64,
        wall: (e) =>
          P(e, [`points`], {
            points: (e) => L(e, 1, 64),
            r: (e) => t(e) && e >= 0 && e <= 16,
            kind: (e) => typeof e == `string` && A.test(e),
          }),
        hp: (e) => n(e, 1, 9999),
        regrow: (e) => t(e) && e >= 0 && e <= 1e6,
        hint: (e) => M(e, 300),
        circuit: (e) => typeof e == `string` && I.test(e),
        key: (e) => typeof e == `string` && k.test(e),
        way: (e) => typeof e == `string` && A.test(e),
        links: (e) => _n(e),
        shuts: (e) => _n(e),
        gives: (e) =>
          P(e, [], {
            item: (e) => typeof e == `string` && k.test(e),
            n: (e) => n(e, 1, 99),
            once: (e) => typeof e == `boolean`,
            flag: (e) =>
              typeof e == `string` && /^[A-Za-z0-9_.:-]{1,80}$/.test(e),
            spawn: (e) =>
              P(e, [`national`, `min`, `max`], {
                national: (e) => n(e, 1, 2e3),
                min: (e) => n(e, 1, 100),
                max: (e) => n(e, 1, 100),
                rare: (e) => n(e, 0, 9),
              }),
          }),
      },
    ],
    waters: [
      [`poly`, `depth`],
      {
        poly: (e) => L(e, 3, 256),
        depth: (e) => t(e) && e >= 0 && e <= 32,
        beach: (e) => t(e) && e >= 0 && e <= 16,
        surface: (e) => t(e, 512),
        species: yn,
      },
    ],
    rivers: [
      [`points`, `width`, `depth`],
      {
        points: (e) => L(e, 2, 128),
        width: (e) => t(e) && e >= 1 && e <= 48,
        depth: (e) => t(e) && e >= 0 && e <= 32,
        head: (e) => t(e, 512),
        surface: (e) =>
          Array.isArray(e) &&
          e.length >= 2 &&
          e.length <= 128 &&
          e.every((e) => t(e, 512)),
        species: yn,
      },
    ],
    courts: [
      [`court`],
      {
        court: (e) =>
          Array.isArray(e) &&
          e.length === 4 &&
          e.every((e) => t(e, 8192)) &&
          e[2] - e[0] >= 4 &&
          e[3] - e[1] >= 4,
        reach: (e) => t(e) && e >= 0 && e <= 64,
        look: (e) =>
          e === `hard` || e === `clay` || e === `grass` || e === `lines`,
      },
    ],
    ledges: [
      [`points`, `side`],
      {
        points: (e) => L(e, 2, 256),
        drop: (e) => t(e) && e > 0 && e <= 64,
        side: (e) => e === `l` || e === `r`,
      },
    ],
    paths: [
      [`points`, `width`],
      {
        points: (e) =>
          Array.isArray(e) &&
          e.length >= 2 &&
          e.length <= 400 &&
          e.every((e) => N(e)),
        width: (e) => t(e) && e >= 0.5 && e <= 64,
        mat: (e) => typeof e == `string` && A.test(e),
        border: (e) => typeof e == `string` && A.test(e),
        bridge: (e) => e === !1 || (typeof e == `string` && A.test(e)),
        rail: (e) => e === !0,
        y: (e) =>
          Array.isArray(e) && e.length <= 400 && e.every((e) => t(e, 512)),
        tunnel: (e) =>
          e === !1 ||
          (Array.isArray(e) && e.length <= 32 && e.every((e) => N(e))),
      },
    ],
    bridges: [
      [`points`, `width`, `heights`],
      {
        points: (e) => L(e, 2, 64),
        width: (e) => t(e) && e >= 1 && e <= 32,
        heights: (e) =>
          Array.isArray(e) &&
          e.length >= 2 &&
          e.length <= 64 &&
          e.every((e) => t(e, 512)),
        kind: (e) => typeof e == `string` && A.test(e),
        mat: (e) => typeof e == `string` && A.test(e),
      },
    ],
    piers: [
      [`style`, `at`, `grid`],
      {
        style: (e) =>
          e === `boardwalk` || e === `harbour` || e === `quay` || e === `dock`,
        at: (e) => N(e),
        grid: (e) =>
          Array.isArray(e) &&
          e.length >= 1 &&
          e.length <= 64 &&
          e.every(
            (e) =>
              typeof e == `string` && e.length <= 64 && /^[#^>v<.]*$/.test(e),
          ) &&
          e.some((e) => /[#^>v<]/.test(e)),
        module: (e) => n(e, 2, 16),
        y: (e) => t(e, 512),
        rails: (e) => typeof e == `boolean`,
        railsOn: xn,
        railsOff: xn,
      },
    ],
    folk: [
      [`id`, `x`, `z`, `face`, `role`, `name`, `look`, `lines`],
      {
        ...F,
        id: (e) => typeof e == `string` && I.test(e),
        face: (e) => e === `n` || e === `s` || e === `w` || e === `e`,
        role: (e) => e === `townsfolk` || e === `trainer`,
        name: (e) => M(e, 40),
        look: (e) => typeof e == `string` && (e === `` || A.test(e)),
        lines: (e) =>
          Array.isArray(e) && e.length <= 12 && e.every((e) => M(e, 600, !0)),
        class: (e) => M(e, 40),
        range: (e) => n(e, 1, 9),
        intro: (e) => M(e, 600, !0),
        lose: (e) => M(e, 600, !0),
        party: (e) =>
          Array.isArray(e) &&
          e.length >= 1 &&
          e.length <= 6 &&
          e.every((e) =>
            P(e, [`national`, `level`], {
              national: (e) => n(e, 1, 1025),
              level: (e) => n(e, 1, 100),
              moves: (e) =>
                Array.isArray(e) &&
                e.length <= 4 &&
                e.every(
                  (e) =>
                    n(e, 1, 2e3) ||
                    (typeof e == `string` &&
                      /^[A-Za-z0-9][A-Za-z0-9 '.\u2019-]{0,29}$/.test(e)),
                ),
            }),
          ),
        of: (e) =>
          typeof e == `string` && /^[A-Za-z0-9][A-Za-z0-9_.@-]{0,79}$/.test(e),
      },
    ],
    fences: [
      [`points`, `style`],
      {
        points: (e) =>
          Array.isArray(e) &&
          e.length >= 2 &&
          e.length <= 64 &&
          e.every((e) => N(e)),
        style: (e) => typeof e == `string` && A.test(e),
        gates: (e) =>
          Array.isArray(e) && e.length <= 32 && e.every((e) => t(e, 8192)),
      },
    ],
  };
function xn(e) {
  return (
    Array.isArray(e) &&
    e.length <= 1024 &&
    e.every((e) => typeof e == `string` && /^\d{1,2},\d{1,2},[nesw]$/.test(e))
  );
}
var Sn =
    /^room\.((props|people|warps|spots|decals|rings)\.(\d{1,5}|n[a-z0-9]{1,16})|tiles\.\d{1,3}|legend\.\d{2,3}|meta|arena)$/,
  B = (e) => typeof e == `string` && /^(proc:)?[A-Za-z0-9_.-]{1,48}$/.test(e),
  V = { x: (e) => t(e, 256), z: (e) => t(e, 256) },
  H = (e) => N(e, 256),
  Cn = {
    props: [
      [`model`, `x`, `z`],
      {
        ...V,
        model: (e) =>
          typeof e == `string` && /^(@|kit:)?[a-z0-9_-]{1,40}$/.test(e),
        tex: B,
        tex2: B,
        w: (e) => t(e) && e > 0 && e <= 64,
        y: (e) => t(e, 64),
        rot: (e) => t(e, 360),
        scale: R,
      },
    ],
    people: [
      [`x`, `z`, `facing`, `role`, `bank`, `lines`],
      {
        ...V,
        facing: (e) => e === `n` || e === `s` || e === `w` || e === `e`,
        role: (e) => M(e, 40),
        bank: (e) => n(e, 0, 9999),
        lines: (e) =>
          Array.isArray(e) && e.length <= 12 && e.every((e) => M(e, 600, !0)),
        heal: (e) => typeof e == `boolean`,
      },
    ],
    warps: [
      [`x`, `z`, `to`],
      {
        ...V,
        to: (e) => n(e, 0, 64) || e === `out` || e === `next` || e === `prev`,
        up: (e) => typeof e == `boolean`,
        lift: (e) => typeof e == `boolean`,
        way: (e) => n(e, 0, 8),
      },
    ],
    spots: [
      [`x`, `z`],
      {
        ...V,
        kind: (e) => typeof e == `string` && A.test(e),
        text: (e) => M(e, 600, !0),
        act: (e) => e === `pc` || e === `bed`,
        shelf: (e) => n(e, 0, 99),
        vending: (e) => n(e, 0, 99),
        board: (e) => e === `directory` || e === `floor`,
      },
    ],
    decals: [
      [`tex`, `x`, `z`, `w`, `d`],
      {
        ...V,
        tex: B,
        w: (e) => t(e) && e > 0 && e <= 128,
        d: (e) => t(e) && e > 0 && e <= 128,
      },
    ],
    rings: [
      [`x`, `z`, `r1`],
      {
        ...V,
        r0: (e) => t(e) && e >= 0 && e <= 256,
        r1: (e) => t(e) && e > 0 && e <= 256,
        a0: (e) => t(e, 720),
        a1: (e) => t(e, 720),
        height: (e) => t(e, 64),
        base: (e) => t(e, 64),
        walk: (e) => typeof e == `boolean`,
        top: B,
        side: B,
      },
    ],
    tiles: [
      [`t`],
      {
        t: (e) =>
          typeof e == `string` && e.length <= 128 && /^[\x20-\x7e]*$/.test(e),
      },
    ],
    legend: [
      [],
      {
        walk: (e) => typeof e == `boolean`,
        height: (e) => t(e, 64),
        top: B,
        side: B,
        field: (e) => typeof e == `boolean`,
        shell: (e) => typeof e == `boolean`,
      },
    ],
    meta: [
      [`label`, `area`],
      {
        label: (e) => M(e, 60),
        area: (e) => n(e, 0, 999),
        song: (e) => typeof e == `string` && /^[a-z0-9_-]{1,40}$/.test(e),
        mirror: (e) => t(e) && e >= 0 && e <= 1,
      },
    ],
    arena: [
      [`a`, `b`, `stages`, `look`],
      {
        a: H,
        b: H,
        hw: (e) => t(e) && e > 0 && e <= 64,
        stages: (e) =>
          Array.isArray(e) &&
          e.length >= 1 &&
          e.length <= 9 &&
          e.every((e) => typeof e == `string` && A.test(e)),
        look: (e) => typeof e == `string` && A.test(e),
        wing: H,
      },
    ],
  },
  wn = {
    marks: (e) => L(e, 2, 2),
    door: (e) => N(e),
    guide: (e) => N(e),
    queue: (e) => N(e),
    open: (e) => typeof e == `boolean`,
    reveal: (e) => typeof e == `boolean`,
    deck: (e) => t(e, 512),
    lid: B,
    cover: (e) =>
      Array.isArray(e) && e.length === 4 && e.every((e) => t(e, 8192)),
  },
  Tn = new Set([64, 128, 192, 256]),
  En = {
    name: (e) => M(e, 60),
    size: (e) => typeof e == `number` && Tn.has(e),
    base: (e) => t(e) && e >= 0 && e <= 64,
    seaLevel: (e) => t(e) && e >= -64 && e <= 64,
    ground: (e) => typeof e == `string` && A.test(e),
    underground: (e) => e === !0,
    wall: (e) => M(e, 40),
    scatter: (e) => t(e) && e >= 0 && e <= 1,
    start: (e) => N(e, 256),
    plateaus: (e) =>
      Array.isArray(e) &&
      e.length <= 16 &&
      e.every((e) =>
        P(e, [`poly`, `height`], {
          poly: (e) =>
            L(e, 3, 64) &&
            e.every(([e, t]) => Math.abs(e) <= 512 && Math.abs(t) <= 512),
          height: (e) => t(e, 256),
          edge: (e) => e === `cliff` || e === `sheer` || e === `slope`,
          slope: (e) => t(e) && e > 0 && e <= 64,
        }),
      ),
    places: (e) =>
      Array.isArray(e) &&
      e.length <= 8 &&
      e.every((e) => P(e, z.places[0], z.places[1])),
    wild: (e) => P(e, [], { budget: (e) => n(e, 0, 2e3) }),
  },
  Dn = (e) =>
    P(e, [`name`, `size`, `base`, `seaLevel`, `start`, `underground`], En) &&
    e.start.every((t) => t >= 0 && t < e.size) &&
    JSON.stringify(e).length <= 4096;
function On(t, n) {
  if (n === null) return !0;
  if (e(n) && n.gone === !0) return Object.keys(n).length === 1;
  if (t === `region`) return Dn(n);
  if (t === `arena`)
    return P(n, [`marks`, `door`], wn) && JSON.stringify(n).length <= 4096;
  if (t.startsWith(`room.`)) {
    let e = t.split(`.`)[1],
      r = Cn[e];
    return e === `tiles` && Number(t.slice(11)) >= 128
      ? !1
      : !!r && P(n, r[0], r[1]) && JSON.stringify(n).length <= 4096;
  }
  let r = z[t.slice(0, t.indexOf(`.`))];
  return (
    !!r &&
    P(n, r[0], { ...r[1], rev: (e) => Number.isSafeInteger(e) && e >= 0 }) &&
    JSON.stringify(n).length <= 4096 &&
    (!t.startsWith(`bridges.`) || n.heights.length === n.points.length)
  );
}
var kn =
    /^(region|grass\.\d{1,4}|niches\.\d{1,4}|spawner\.[a-z0-9]{1,16}|place\.(\d{1,4}|x)\.(grassland|forest|water|mountain|cave|beach|marsh|urban))$/,
  An = (e) => n(e, 1, 100),
  jn = {
    n: (e) => n(e, 1, c),
    min: An,
    max: An,
    w: (e) => t(e) && e >= 0 && e <= 100,
    t: (e) => e === `day` || e === `night` || e === `dusk`,
  },
  Mn = (e) => t(e) && e >= 0 && e <= 1e3,
  Nn = (t) =>
    e(t) &&
    Object.keys(t).length <= 64 &&
    Object.entries(t).every(
      ([e, t]) =>
        /^[a-zA-Z]{1,20}$/.test(e) &&
        (Mn(t) || (Array.isArray(t) && t.length <= 4 && t.every(Mn))),
    ),
  Pn = (e) =>
    e === null ||
    (P(e, [], {
      species: (e) =>
        Array.isArray(e) &&
        e.length <= 40 &&
        e.every((e) => P(e, [`n`, `min`, `max`], jn) && e.min <= e.max),
      density: (e) => t(e) && e >= 0 && e <= 1,
      respawn: (e) => n(e, 10, 3600),
      rates: Nn,
      danger: Nn,
      at: (e) => N(e),
      r: (e) => t(e) && e >= 1 && e <= 64,
      groups: (e) => n(e, 1, 40),
      off: (e) => e === !0,
    }) &&
      JSON.stringify(e).length <= 4096);
function Fn(r, i = !1) {
  return (
    Array.isArray(r) &&
    r.length >= 1 &&
    r.length <= 2048 &&
    r.every((r) => {
      if (
        !Array.isArray(r) ||
        r.length !== (i ? 4 : 3) ||
        (i && !n(r[3], 0, 2 ** 53))
      )
        return !1;
      let [a, o, s] = r;
      return a === `p`
        ? typeof o == `string` &&
            un.test(o) &&
            (s === null ||
              (e(s) &&
                P(s, [`gfx`, `x`, `z`], {
                  ...F,
                  gfx: (e) => n(e, 0, 65535),
                  scale: (e) => t(e) && e >= 0.25 && e <= 4,
                })))
        : a === `s`
          ? typeof o == `string` &&
            (hn.test(o) || Sn.test(o) || o === `arena` || o === `region`) &&
            On(o, s)
          : a === `n`
            ? typeof o == `string` && kn.test(o) && Pn(s)
            : n(o, 0, dn)
              ? s === null
                ? a === `h` ||
                  a === `g` ||
                  a === `c` ||
                  a === `e` ||
                  a === `w` ||
                  a === `f` ||
                  a === `k` ||
                  a === `r`
                : a === `h`
                  ? t(s, 512)
                  : a === `g`
                    ? n(s, 0, 31)
                    : a === `c`
                      ? s === 0 || s === 1 || s === 2 || s === 6 || s === 11
                      : a === `e`
                        ? n(s, 0, 4294967295)
                        : a === `w`
                          ? n(s, 0, fn)
                          : a === `f`
                            ? pn(s)
                            : a === `k`
                              ? n(s, 0, 2)
                              : a === `r` && mn(s)
              : !1;
    })
  );
}
var In = [`rocket`, `aqua`, `magma`, `galactic`],
  Ln = [...In, `rangers`],
  Rn = [...Ln, `police`],
  zn = (e) => `turf-${e}`,
  Bn = /^raid:[a-z0-9-]{1,24}\.\d\.\d\.[a-z0-9]{6,8}(?:\.[a-z][1-9])?$/,
  Vn = 1 << 26,
  Hn = [`open`, `friends`, `locked`],
  Un = `pmp.v1`,
  Wn = 3e4,
  Gn = [
    `alert`,
    `question`,
    `heart`,
    `anger`,
    `sleep`,
    `music`,
    `sweat`,
    `idea`,
    `dizzy`,
    `happy`,
  ],
  Kn = {
    Idle: 0,
    Run: 1,
    Jump: 2,
    Throw: 3,
    Point: 4,
    Tumble: 5,
    Sleep: 6,
    Out: 7,
    Spin: 8,
    Recall: 9,
    Call: 10,
    Wait: 11,
    Reel: 12,
    Haul: 13,
    Cheer: 14,
    Droop: 15,
  },
  qn = { Idle: 0, Walk: 1, Attack: 2, Hurt: 3, Sleep: 4 },
  Jn = {
    TReel: 0,
    TStun: 1,
    TFlags: 2,
    MAir: 3,
    MReel: 4,
    MStun: 5,
    MFlash: 6,
    MSquash: 7,
    MHit: 8,
    MStatus: 9,
    MKind: 10,
    MConf: 11,
    MFlags: 12,
    MMove: 13,
    TSync: 14,
    THurt: 15,
    MStages: 16,
    MArmed: 17,
    MSpecial: 18,
    MEvo: 19,
    MEvoT: 20,
    TMood: 21,
    MShield: 22,
    MGender: 23,
    MSurf: 24,
    MAura: 25,
    MMarks: 26,
    MClash: 27,
    MClashD: 28,
    MClashFoe: 29,
    MDodge: 30,
  },
  Yn = { None: 0, Typing: 1, Away: 2 },
  Xn = {
    Dodge: 1,
    Counter: 2,
    Armor: 4,
    Burrowed: 8,
    Aloft: 16,
    Shiny: 32,
    Charging: 64,
    Riding: 128,
    Teleporting: 256,
    Vanished: 512,
    Arrived: 1024,
    Grapple: 2048,
    Held: 4096,
    Perched: 8192,
    Silk: 16384,
    Crystal: 32768,
  },
  Zn = [13, 35, 33, 4, 23, 2, 12, 22],
  Qn = { Crit: 1, Player: 2 },
  $n = [
    1, 2, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 17, 19, 20, 21, 22, 23, 27, 30,
    31, 32, 33, 34, 35, 36, 37, 39, 40, 41, 46, 60, 64, 68, 70, 71, 81, 82, 83,
    84, 85, 89, 90, 91, 92,
  ],
  U = {
    Throw: 120,
    Recall: 121,
    Order: 122,
    Cast: 123,
    Line: 124,
    Reel: 125,
    Yank: 126,
    Call: 127,
    Scene: 128,
    Hatch: 129,
  },
  er = { Move: 1, Send: 2, Recall: 3, Switch: 4 },
  tr = [U.Cast, U.Line, U.Reel, U.Yank],
  nr = [U.Throw, U.Recall, U.Order, U.Call, U.Scene, U.Hatch, ...tr],
  rr = (e) => {
    let t = e[2] / 10;
    switch (e[1]) {
      case U.Throw:
        return e[2] % 10 == 0 && (t === 1 || t === 2 || t === 3);
      case U.Recall:
        return e[2] % 10 == 0 && (t === 1 || t === 2);
      case U.Order:
        return e[2] % 10 == 0 && t >= 1 && t <= 9 && e[3] >= 0 && e[3] < 64;
      case U.Cast:
        return e[2] % 10 == 0 && t >= 1 && t <= 3;
      case U.Line:
        return e[2] % 10 == 0 && t >= 1 && t <= 4;
      case U.Reel:
        return e[2] === 10 && e[3] >= 0 && e[3] <= 100;
      case U.Call:
        return (
          e[2] % 10 == 0 &&
          t >= 1 &&
          t <= 4 &&
          u(e[3]) &&
          (t === er.Switch ? u(e[6]) : e[6] >= 0 && e[6] <= 1e3) &&
          e[4] >= 0 &&
          e[4] <= 8
        );
      case U.Scene:
        return (
          e[2] === 10 &&
          e[3] >= 0 &&
          e[3] <= 32767 &&
          e[5] >= 0 &&
          e[5] <= 32767 &&
          e[4] >= 0 &&
          e[4] <= 255 &&
          e[6] >= 0 &&
          e[6] <= 63
        );
      case U.Hatch:
        return (
          (e[2] === 10 || e[2] === 20) && u(e[3]) && (e[6] === 0 || e[6] === 1)
        );
      case U.Yank:
        return (
          e[2] % 10 == 0 &&
          t >= 1 &&
          t <= 3 &&
          e[3] >= 0 &&
          e[3] <= 200 &&
          (e[6] === 0 || u(e[6]))
        );
      default:
        return !1;
    }
  },
  ir = {
    Full: 4003,
    Replaced: 4001,
    Protocol: 4002,
    Region: 4004,
    SignedOut: 4005,
    NoJoin: 4006,
    Struck: 4007,
    Idle: 4008,
    Shut: 4009,
    Kicked: 4010,
    Rejoin: 4011,
  },
  ar = (e, t = 300, n) => {
    let r = [...e].filter((e) => e.count < t).sort((e, t) => e.n - t.n);
    return (
      (n === void 0 ? void 0 : r.find((e) => !!e.fights === n))?.n ??
      r[0]?.n ??
      e.length + 1
    );
  },
  or = (e, t) => {
    let n = 2166136261;
    for (let t = 0; t < e.length; t++)
      n = Math.imul(n ^ e.charCodeAt(t), 16777619);
    return (n >>> 0) % 100 < t;
  },
  sr =
    /^(?:world:[a-z0-9_-]{1,32}|hub:[a-z0-9_-]{1,32}|room:[a-z0-9_-]{1,32}:\d{1,4}:\d{1,3}(?:~\d{1,10})?|ride:[a-z0-9_-]{1,32}:\d{1,9}|\d{1,3}-\d{1,3})$/,
  cr = (e) => {
    let t = /~(\d{1,10})$/.exec(e);
    return t ? Number(t[1]) : null;
  },
  lr = (e) => e.replace(/~\d{1,10}$/, ``),
  ur = (e) => {
    let t = /^(room:[a-z0-9_-]{1,32}:\d{1,4}:)\d{1,3}(?:~\d{1,10})?$/.exec(e);
    return t ? t[1] : null;
  },
  dr =
    /^(?:world:[a-z0-9_-]{1,32}|hub:[a-z0-9_-]{1,32}|ride:[a-z0-9_-]{1,32}|gen3:[A-Z0-9]{4})$/,
  fr = (e) => typeof e == `string` && (sr.test(e) || Bn.test(e)),
  pr = (e) => typeof e == `string` && (dr.test(e) || Bn.test(e));
function mr(e, t = ``) {
  if (e.startsWith(`world:`) || e.startsWith(`hub:`) || e.startsWith(`raid:`))
    return pr(e) ? e : null;
  let n = /^room:([a-z0-9_-]{1,32}):/.exec(e);
  if (n) return `world:${n[1]}`;
  let r = /^ride:([a-z0-9_-]{1,32}):\d{1,9}$/.exec(e);
  return r
    ? `ride:${r[1]}`
    : /^\d{1,3}-\d{1,3}$/.test(e) && /^[A-Z0-9]{4}$/.test(t)
      ? `gen3:${t}`
      : null;
}
var hr = { kanto: `Pallet and Viridian` };
function gr(e) {
  if (e.startsWith(`gen3:`))
    return /^BP[RG]/.test(e.slice(5)) ? `Kanto` : `Hoenn`;
  if (e === `ride:ss-anne`) return `S.S. Anne`;
  if (e.startsWith(`hub:`))
    return e
      .slice(4)
      .replace(/[-_]+/g, ` `)
      .replace(/\b\w/g, (e) => e.toUpperCase());
  if (e.startsWith(`ride:`))
    return `${e
      .slice(5)
      .replace(/[-_]+/g, ` `)
      .replace(/\b\w/g, (e) => e.toUpperCase())} Line`;
  let t = e.replace(/^world:/, ``);
  return (
    hr[t] ?? t.replace(/[-_]+/g, ` `).replace(/\b\w/g, (e) => e.toUpperCase())
  );
}
var _r = (e, t, n) =>
    `${gr(e)} · ${t ? `Ch ${t}` : `Event`}${n === void 0 ? `` : ` (${n})`}`,
  W = /^#[0-9a-fA-F]{6}$/,
  vr = [
    [`hairStyle`, -1, 9999],
    [`gear`, 1, 9999],
    [`gearTurn`, 0, 3],
    [`face`, 1, 9999],
    [`bodyArt`, 9e3, 9999],
    [`features`, 1, 9999],
    [`eyes`, 1, 9999],
    [`brows`, 1, 9999],
    [`beard`, 1, 9999],
    [`specs`, 1, 9999],
  ],
  yr = [`gearColor`, `under`, `specsColor`],
  br = (e) =>
    e === void 0 ||
    (Array.isArray(e) &&
      e.length <= 4 &&
      e.every((e) => e === `` || (typeof e == `string` && W.test(e)))),
  xr = (t) => e(t) && n(t.id, 9e3, 9999) && br(t.c);
function Sr(t) {
  return (
    e(t) &&
    (t.body === `ben` || t.body === `summer`) &&
    [`skin`, `hair`, `outfit`, `trim`, `scarf`].every(
      (e) => typeof t[e] == `string` && W.test(t[e]),
    ) &&
    n(t.height, -2, 3) &&
    vr.every(([e, r, i]) => t[e] === void 0 || n(t[e], r, i)) &&
    yr.every(
      (e) => t[e] === void 0 || (typeof t[e] == `string` && W.test(t[e])),
    ) &&
    (t.clothes === void 0 ||
      (Array.isArray(t.clothes) &&
        t.clothes.length <= 8 &&
        t.clothes.every(xr))) &&
    (t.top === void 0 || n(t.top, 9e3, 9999)) &&
    (t.topColor === void 0 ||
      (typeof t.topColor == `string` && W.test(t.topColor))) &&
    br(t.topColors)
  );
}
var G = (e) => D(zt(e));
function Cr(e) {
  let t =
    e.clothes ??
    (e.top === void 0
      ? []
      : [{ id: e.top, c: [e.topColor ?? ``, ...(e.topColors ?? [])] }]);
  return t
    .filter((e, n) => t.findIndex((t) => t.id === e.id) === n)
    .map((e) => {
      let t = (e.c ?? []).map((e) => (e ? G(e) : ``));
      for (; t.length && !t[t.length - 1];) t.pop();
      return t.length ? { id: e.id, c: t } : { id: e.id };
    });
}
var wr = (e) => {
    let t = Cr(e);
    return {
      ...Object.fromEntries(
        [...vr.map(([e]) => e), ...yr]
          .filter((t) => e[t] !== void 0)
          .map((t) => [t, typeof e[t] == `string` ? G(e[t]) : e[t]]),
      ),
      ...(t.length ? { clothes: t } : {}),
    };
  },
  Tr = [
    `#fde3d3`,
    `#f6d5c5`,
    `#efc2a2`,
    `#dfa883`,
    `#c58b62`,
    `#a06a45`,
    `#7d4f33`,
    `#5a3622`,
  ],
  Er = [
    `#946241`,
    `#523931`,
    `#2c2a30`,
    `#7a4a2a`,
    `#c99a50`,
    `#efd88c`,
    `#e8e4ec`,
    `#c43c30`,
    `#e278a8`,
    `#5a6ad8`,
    `#3f9a58`,
    `#8a52c8`,
  ];
function Dr(e, t) {
  let n = e.toLowerCase();
  if (t.includes(n)) return n;
  if (!W.test(n)) return t[0];
  let r = (e) => [1, 3, 5].map((t) => parseInt(e.slice(t, t + 2), 16)),
    [i, a, o] = r(n),
    s = t[0],
    c = 1 / 0;
  for (let e of t) {
    let [t, n, l] = r(e),
      u = (t - i) ** 2 + (n - a) ** 2 + (l - o) ** 2;
    u < c && ((c = u), (s = e));
  }
  return s;
}
var Or = (e) =>
    Array.isArray(e) &&
    e.length <= 160 &&
    e.every(
      (e) =>
        typeof e == `string` && e.length <= 48 && /^[a-z0-9_.-]+$/i.test(e),
    ),
  kr = (t) =>
    e(t) &&
    n(t.money, 0, 1e9) &&
    n(t.seen, -1, 5e3) &&
    n(t.caught, 0, 5e3) &&
    Or(t.badges) &&
    Or(t.flags) &&
    n(t.quests, 0, 1e5) &&
    n(t.places, 0, 1e5) &&
    n(t.tower, 0, 1e6) &&
    n(t.bp, 0, 1e9),
  Ar = (e) =>
    Array.isArray(e) &&
    e.length === 12 &&
    e.every((e) => n(e, -32768, 32767)) &&
    (e[0] === 0 || e[0] === 1) &&
    e[7] >= -1 &&
    e[7] <= 7 &&
    ($n.includes(e[1]) || (nr.includes(e[1]) && e[0] === 0 && rr(e))),
  jr = (e) => Array.isArray(e) && e.length <= 24 && e.every(Ar),
  Mr = (e) => Math.round(e * 100) / 100,
  Nr = [`all`, `friends`, `party`, `none`],
  K = [
    `local`,
    `global`,
    `guild`,
    `partyChat`,
    `whisper`,
    `letters`,
    `friendReq`,
    `duel`,
    `trade`,
    `partyInvite`,
    `guildInvite`,
    `seat`,
    `gifts`,
  ],
  q = (e) => Object.fromEntries(K.map((t) => [t, e])),
  Pr = { talk: !0, names: !1, ...q(`all`) },
  Fr = {
    open: Pr,
    friendly: {
      ...Pr,
      names: !0,
      global: `friends`,
      whisper: `friends`,
      letters: `friends`,
      duel: `friends`,
      trade: `friends`,
      partyInvite: `friends`,
      guildInvite: `friends`,
      seat: `friends`,
    },
    careful: {
      talk: !0,
      names: !0,
      ...q(`friends`),
      global: `none`,
      guildInvite: `none`,
      friendReq: `all`,
      partyChat: `all`,
    },
    strict: { talk: !1, names: !0, ...q(`none`) },
  },
  Ir = (e) =>
    Object.keys(Fr).find((t) => {
      let n = Fr[t];
      return (
        n.talk === e.talk &&
        n.names === e.names &&
        K.every((t) => n[t] === e[t])
      );
    }) ?? null;
function Lr(e) {
  let t = typeof e == `object` && e ? e : {},
    n = { ...Pr };
  for (let e of K) Nr.includes(t[e]) && (n[e] = t[e]);
  return (
    t.talk === !1 && (n.talk = !1),
    (n.names =
      typeof t.names == `boolean`
        ? t.names
        : !n.talk || K.some((e) => n[e] !== `all`)),
    n
  );
}
var Rr = (e) => typeof e == `string` && /^\d{4,8}$/.test(e),
  zr = `Account Box: put in`,
  Br = `Account Box: taken out`,
  Vr = (e, t) => `${e}.${Math.max(0, Math.floor(t)).toString(36)}`,
  Hr = new Set([`trade`, `bought`, `snagged`, `account`]);
function Ur(e, t) {
  let { ot: n, how: r } = e;
  return v(n) ? n !== t : Hr.has(r);
}
var Wr = [
  {
    id: `open`,
    name: `Open Level 50`,
    blurb: `Three Pokémon a side, each set to level 50. Any species. Held items work; no bag items in the fight.`,
    team: 3,
    field: 1,
    level: 50,
    items: !1,
    species: `any`,
  },
  {
    id: `little-cup`,
    name: `Little Cup`,
    blurb: `Three Pokémon a side, each set to level 5. Only the unevolved ones that can still evolve.`,
    team: 3,
    field: 1,
    level: 5,
    items: !1,
    species: `unevolved`,
  },
  {
    id: `singles-flat`,
    name: `Singles Flat`,
    blurb: `Six Pokémon a side, each set to level 50, one out at a time. Held items and bag items allowed.`,
    team: 6,
    field: 1,
    level: 50,
    items: !0,
    species: `any`,
  },
  {
    id: `doubles`,
    name: `Doubles`,
    blurb: `Four Pokémon a side, each set to level 50, two out at once.`,
    team: 4,
    field: 2,
    level: 50,
    items: !1,
    species: `any`,
  },
  {
    id: `monotype`,
    name: `Monotype`,
    blurb: `Three Pokémon a side, each set to level 50, all sharing a type.`,
    team: 3,
    field: 1,
    level: 50,
    items: !1,
    species: `monotype`,
  },
  {
    id: `ubers-free`,
    name: `Ubers-free`,
    blurb: `Three Pokémon a side, each set to level 50. No legendary Pokémon.`,
    team: 3,
    field: 1,
    level: 50,
    items: !1,
    species: `no-legendary`,
  },
];
Wr.map((e) => e.id);
var Gr = 5e8,
  Kr = (e) => {
    let t = 0;
    for (let n = 0; n < e.length; n++) t = (t * 31 + e.charCodeAt(n)) >>> 0;
    return Gr + (t % 499e6);
  },
  qr = (e) => Wr.find((t) => t.id === e) ?? null,
  Jr = (e) => ({
    team: e.team,
    field: e.field,
    items: e.items,
    wager: 0,
    level: e.level,
    format: e.id,
  });
function Yr(e, t, n) {
  let r = n(t.national);
  return r
    ? e.species === `unevolved` && (r.final || r.stage > 1)
      ? `it is evolved, or cannot evolve any more`
      : e.species === `no-legendary` && r.legend
        ? `it is a legendary`
        : null
    : `its species is not known`;
}
function Xr(e, t, n) {
  let r = t
      .map((e, t) => ({ i: t, m: e }))
      .filter((t) => Yr(e, t.m, n) === null),
    i = [];
  if (e.species === `monotype`) {
    let e = [];
    for (let t of r)
      for (let r of n(t.m.national).types) e.includes(r) || e.push(r);
    for (let t of e) i.push(r.filter((e) => n(e.m.national).types.includes(t)));
  } else i.push(r);
  for (let t of i) {
    let n = new Set(),
      r = [];
    for (let i of t)
      if (
        !n.has(i.m.national) &&
        (n.add(i.m.national), r.push(i.i), r.length === e.team)
      )
        return r;
  }
  return null;
}
var Zr = (e, t) =>
    e.team === t.team &&
    e.field === t.field &&
    e.items === t.items &&
    e.wager === t.wager &&
    e.level === t.level &&
    e.format === t.format &&
    e.match === t.match,
  Qr = 6e4,
  $r = {
    ledger: [`ledger`],
    tid: [`tid`],
    "progress.market": [`progress.market`],
    factions: [`progress.factions`],
    backstory: [`backstory.start`, `backstory.starter`, `backstory.home`],
    name: [`name`],
    perks: [`backstory.label`, `backstory.origin`, `backstory.perks`],
    snacks: [`bag.pokeSnack`, `bag.gourmetSnack`],
    pc: [`pcItems`, `progress.bank`],
    purse: [`progress.money`, `bag`],
  };
(new Set($r.snacks),
  new Set($r.backstory),
  [...Object.keys($r)],
  O.Night | O.Weather | O.OddSize,
  O.Strong | O.Titan | O.Shiny,
  O.Line | O.Kin);
var ei = { pokeBall: 10, potion: 5, fullHeal: 1 },
  ti = 864e5,
  ni = {
    classic: {
      name: `Classic Ribbon`,
      text: `A ribbon for a Pokémon that is loved for a long time.`,
    },
    premier: {
      name: `Premier Ribbon`,
      text: `A ribbon given out for a special holiday.`,
    },
    event: { name: `Event Ribbon`, text: `A ribbon from a Pokémon event.` },
    birthday: {
      name: `Birthday Ribbon`,
      text: `A ribbon for a trainer's birthday.`,
    },
    special: {
      name: `Special Ribbon`,
      text: `A ribbon for a special occasion.`,
    },
    souvenir: {
      name: `Souvenir Ribbon`,
      text: `A ribbon to remember a place by.`,
    },
    wishing: { name: `Wishing Ribbon`, text: `A ribbon for a wish come true.` },
    country: {
      name: `Country Ribbon`,
      text: `A ribbon from a gathering of the country.`,
    },
    national: {
      name: `National Ribbon`,
      text: `A ribbon for a Pokémon that overcame hardships.`,
    },
    earth: {
      name: `Earth Ribbon`,
      text: `A ribbon for winning a hundred battles in a row.`,
    },
    world: {
      name: `World Ribbon`,
      text: `A ribbon for a Pokémon of the world.`,
    },
    plaza: {
      name: `Plaza Ribbon`,
      text: `A ribbon for completing a Plaza puzzle with many passersby.`,
    },
    friendship: {
      name: `Footprint Ribbon`,
      text: `A ribbon for a Pokémon that travelled with friends.`,
    },
  },
  ri = (e) =>
    Array.isArray(e) &&
    e.length <= 16 &&
    e.every((e) => typeof e == `string` && e in ni),
  J = {
    outbreak: 20,
    shiny: 50,
    exp: 3,
    money: 3,
    alpha: 10,
    rp: 3,
    bonfire: 3,
    stars: 30,
    shop: 1,
  };
function ii(e, t) {
  let n = e.ends - e.starts,
    r = e.starts;
  return (
    e.every &&
      t >= e.ends &&
      (r += Math.ceil((t - e.ends + 1) / (e.every * ti)) * e.every * ti),
    t >= r + n || (e.until !== void 0 && r >= e.until)
      ? null
      : { starts: r, ends: r + n }
  );
}
var ai = (e, t) =>
  e.filter((e) => {
    let n = ii(e, t);
    return !!n && n.starts <= t;
  });
function oi(e, t, n = 14) {
  let r = [],
    i = t + n * ti;
  for (let n of e)
    for (let e = t, a = 0; a < 60; a++) {
      let t = ii(n, e);
      if (!t || t.starts > i || (r.push({ e: n, ...t }), !n.every)) break;
      e = t.ends;
    }
  return r.sort((e, t) => e.starts - t.starts);
}
function si(e) {
  let t = {
    exp: 1,
    money: 1,
    outbreak: {},
    shiny: {},
    alpha: 1,
    rp: 1,
    bonfire: 1,
    stars: 0,
  };
  for (let n of e)
    if (n.kind === `exp`) t.exp *= n.mult;
    else if (n.kind === `money`) t.money *= n.mult;
    else if (n.kind === `alpha`) t.alpha *= n.mult;
    else if (n.kind === `rp`) t.rp *= n.mult;
    else if (n.kind === `bonfire`) t.bonfire = Math.max(t.bonfire, n.mult);
    else if (n.kind === `stars`) t.stars += n.mult;
    else if (n.kind === `shop`) continue;
    else
      n.species &&
        (t[n.kind][n.species] = (t[n.kind][n.species] ?? 1) * n.mult);
  return (
    (t.exp = Math.min(t.exp, J.exp)),
    (t.money = Math.min(t.money, J.money)),
    (t.alpha = Math.min(t.alpha, J.alpha)),
    (t.rp = Math.min(t.rp, J.rp)),
    (t.stars = Math.min(t.stars, J.stars)),
    t
  );
}
var ci = (e) => ({ outbreak: e.outbreak, shiny: e.shiny, alpha: e.alpha }),
  li = (e) => e.replace(/\s+/g, ` `).trim().slice(0, 60),
  ui = [
    {
      id: `pikachu`,
      name: `Pikachu Panel`,
      species: 25,
      cols: 3,
      rows: 2,
      reward: { items: { lightBall: 1, oranBerry: 5 } },
    },
    {
      id: `eevee`,
      name: `Eevee Panel`,
      species: 133,
      cols: 3,
      rows: 3,
      reward: { items: { fireStone: 1, waterStone: 1, thunderStone: 1 } },
    },
    {
      id: `lapras`,
      name: `Lapras Panel`,
      species: 131,
      cols: 4,
      rows: 3,
      reward: { items: { mysticWater: 1, ultraBall: 5 } },
    },
    {
      id: `dragonite`,
      name: `Dragonite Panel`,
      species: 149,
      cols: 4,
      rows: 4,
      reward: { items: { dragonScale: 1 }, money: 1e4 },
    },
    {
      id: `mew`,
      name: `Mew Panel`,
      species: 151,
      cols: 5,
      rows: 4,
      reward: {
        give: [{ national: 151, level: 5, how: `gift`, ribbons: [`plaza`] }],
      },
    },
  ],
  di = (e) => e.cols * e.rows,
  fi = 0.05,
  pi = (e) => 1 + fi * Math.min(3, Math.max(0, e)),
  mi = [
    { items: { oranBerry: 3 } },
    { items: { pokeBall: 3 } },
    { items: { potion: 2 } },
    { items: { sitrusBerry: 1 } },
    { items: { greatBall: 2 } },
    { items: { pechaBerry: 3 } },
    { items: { superPotion: 1 } },
    { money: 500 },
  ],
  hi = (e) => mi[e % mi.length],
  gi = [
    {
      id: `streak-3`,
      name: `Three days running`,
      kind: `streak`,
      at: 3,
      reward: { items: { sitrusBerry: 2 } },
    },
    {
      id: `streak-7`,
      name: `A week together`,
      kind: `streak`,
      at: 7,
      reward: { items: { luxuryBall: 3 } },
    },
    {
      id: `streak-30`,
      name: `A month together`,
      kind: `streak`,
      at: 30,
      reward: { items: { sootheBell: 1 }, money: 5e3 },
    },
    {
      id: `days-5`,
      name: `Five days played together`,
      kind: `days`,
      at: 5,
      reward: { items: { friendBall: 5 } },
    },
    {
      id: `days-25`,
      name: `Twenty-five days together`,
      kind: `days`,
      at: 25,
      reward: { items: { amuletCoin: 1 } },
    },
    {
      id: `days-100`,
      name: `A hundred days together`,
      kind: `days`,
      at: 100,
      reward: { items: { luckyEgg: 1 }, money: 2e4 },
    },
  ],
  _i = 9999,
  vi = 5184e6;
function yi(e, t = 0) {
  let n = 3735928559 ^ t,
    r = 1103547991 ^ t;
  for (let t = 0; t < e.length; t++) {
    let i = e.charCodeAt(t);
    ((n = Math.imul(n ^ i, 2654435761)), (r = Math.imul(r ^ i, 1597334677)));
  }
  return (
    (n =
      Math.imul(n ^ (n >>> 16), 2246822507) ^
      Math.imul(r ^ (r >>> 13), 3266489909)),
    (r =
      Math.imul(r ^ (r >>> 16), 2246822507) ^
      Math.imul(n ^ (n >>> 13), 3266489909)),
    (4294967296 * (2097151 & r) + (n >>> 0)).toString(16)
  );
}
var bi = (e, t, n, r) => yi(`${e}|${t}|${n}|${JSON.stringify(r)}`),
  xi = (e, t) => (e ? e.id : `rev${t}`);
function Si(e, t, n) {
  return (
    parseInt(
      yi(`${e}#${t}#${n.map((e) => Math.round(e * 16)).join(`,`)}`)
        .slice(-8)
        .padStart(8, `0`),
      16,
    ) / 4294967296
  );
}
var Ci = (e) => [e.tick, e.hp, e.x, e.z, e.national, e.level],
  wi = class {
    j;
    last;
    n = 0;
    constructor(e, t, n) {
      this.j = n ?? { ticket: e, base: t, start: xi(e, t), entries: [] };
      let r = this.j.entries[this.j.entries.length - 1];
      ((this.last = r ? r.h : this.j.start), (this.n = n?.n ?? 0));
      for (let e of this.j.entries)
        e.e.k === `throw` && (this.n = Math.max(this.n, e.e.n + 1));
    }
    accepted(e, t) {
      let n = this.j.entries,
        r = n.findIndex((e) => e.s > t),
        i = r < 0 ? n : n.slice(0, r),
        a = i.length ? i[i.length - 1].h : this.j.start,
        o = r < 0 ? [] : n.slice(r);
      ((this.j = {
        ticket: this.j.ticket,
        base: e,
        start: this.j.ticket ? a : xi(null, e),
        entries: [],
      }),
        (this.last = this.j.start));
      for (let e of o) this.add(e.e, e.at);
    }
    toJSON() {
      return { ...this.j, n: this.n };
    }
    roll(e, t) {
      let n = this.n++;
      return { n, roll: this.j.ticket ? Si(this.j.ticket.seed, n, e) : t };
    }
    add(e, t = Date.now()) {
      if (this.j.full) return;
      let n = this.j.entries;
      if (n.length >= 2e4) {
        this.j.full = !0;
        return;
      }
      let r = n[n.length - 1];
      e.k === `level` &&
        r?.e.k === `level` &&
        r.e.uid === e.uid &&
        (n.pop(), (this.last = n.length ? n[n.length - 1].h : this.j.start));
      let i = n.length ? n[n.length - 1].s + 1 : 0,
        a = bi(this.last, i, t, e);
      (n.push({ s: i, at: t, e, h: a }), (this.last = a));
    }
  },
  Ti = /^[A-Za-z0-9_.:-]{1,64}$/,
  Ei = /^[0-9a-f]{8,16}$/,
  Y = (e) => typeof e == `string` && Ei.test(e),
  X = (e) => typeof e == `string` && Ti.test(e);
function Di(t) {
  return (
    e(t) &&
    X(t.id) &&
    X(t.char) &&
    typeof t.seed == `string` &&
    /^[0-9a-f]{32}$/.test(t.seed) &&
    n(t.issued, 0, 2 ** 53)
  );
}
function Oi(r) {
  if (!e(r)) return !1;
  switch (r.k) {
    case `throw`:
      return (
        n(r.n, 0, 1e9) &&
        u(r.national) &&
        n(r.level, 1, 100) &&
        X(r.ball) &&
        X(r.place) &&
        t(r.x, 1e5) &&
        t(r.z, 1e5) &&
        t(r.hp, 1e6) &&
        n(r.tick, 0, 2 ** 53) &&
        t(r.chance, 1) &&
        r.chance >= 0 &&
        t(r.roll, 1) &&
        r.roll >= 0 &&
        (r.uid === void 0 || Y(r.uid)) &&
        (r.shiny === void 0 || r.shiny === !0)
      );
    case `join`:
      return Y(r.uid) && u(r.national) && n(r.level, 1, 100) && h(r.how);
    case `level`:
      return Y(r.uid) && n(r.to, 1, 100);
    case `evolve`:
      return Y(r.uid) && u(r.to);
    case `release`:
      return Y(r.uid);
    case `money`:
      return n(r.d, -2e6, 2e6) && X(r.why) && (r.ref === void 0 || X(r.ref));
    case `item`:
      return (
        X(r.id) &&
        n(r.d, -1e5, 1e5) &&
        X(r.why) &&
        (r.ref === void 0 || X(r.ref))
      );
    case `flag`:
      return X(r.f);
    default:
      return !1;
  }
}
function ki(t) {
  if (!e(t)) return `not an object`;
  if (t.ticket !== null && !Di(t.ticket)) return `bad ticket`;
  if (!n(t.base, 0, 2 ** 53)) return `bad base`;
  if (!X(t.start)) return `bad start`;
  let r = t.entries;
  if (!Array.isArray(r) || r.length > 2e4) return `bad entries`;
  for (let t = 0; t < r.length; t++) {
    let i = r[t];
    if (
      !e(i) ||
      !n(i.s, 0, 2e4) ||
      !n(i.at, 0, 2 ** 53) ||
      typeof i.h != `string` ||
      !Oi(i.e)
    )
      return `bad entry ${t}`;
  }
  return null;
}
var Ai = {
    pokeBall: 500,
    premierBall: 800,
    greatBall: 1200,
    netBall: 2e3,
    diveBall: 2e3,
    nestBall: 2e3,
    repeatBall: 2e3,
    timerBall: 2e3,
    ultraBall: 2500,
    luxuryBall: 3e3,
  },
  ji = `Silph Co.: a new ball`,
  Z = `7df3fd29224c28cb1d54c056ef7c9fd295017d5d`,
  Q = `https://cdn.jsdelivr.net/gh/PMDCollab/SpriteCollab@${Z}/`,
  Mi = `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/${Z}/`;
async function Ni(e, t) {
  let n = await fetch(e, t).catch(() => null);
  return n?.ok || !e.startsWith(Q)
    ? n
    : ((await fetch(Mi + e.slice(Q.length), t).catch(() => null)) ?? n);
}
var Pi = `0000/0001/`,
  Fi = (e, t, n = !1) => `${Q}sprite/${Li(e, n)}${t}`,
  Ii = (e, t = !1) => `${Q}portrait/${Li(e, t)}Normal.png`;
function Li(e, t) {
  let n = l.get(e);
  return n
    ? `${String(n.base).padStart(4, `0`)}/${n.sc}/${t ? `0001/` : ``}`
    : `${String(e).padStart(4, `0`)}/${t ? Pi : ``}`;
}
function Ri(e) {
  try {
    if (e.length < 4) return null;
    let t = new DataView(e.buffer, e.byteOffset, e.byteLength).getUint32(0, !0),
      n = JSON.parse(new TextDecoder().decode(e.subarray(4, 4 + t)));
    if (!Array.isArray(n)) return null;
    let r = 4 + t,
      i = [];
    for (let t of n) {
      if (
        !Array.isArray(t) ||
        typeof t[0] != `string` ||
        !/^[A-Za-z0-9_.-]{1,64}$/.test(t[0]) ||
        !Number.isInteger(t[1]) ||
        t[1] < 0 ||
        r + t[1] > e.length
      )
        return null;
      (i.push([t[0], e.slice(r, r + t[1])]), (r += t[1]));
    }
    return r === e.length ? i : null;
  } catch {
    return null;
  }
}
var zi = 15e5,
  Bi = 6e4,
  Vi = 1e3,
  Hi = /^[a-z0-9_.]{2,32}$/,
  Ui = /^(?:hat|fit|face|body):9\d{3}$/,
  Wi =
    `fuck.fuxk.fuk.shit.cunt.bitch.biatch.btch.whore.slut.sloot.twat.wank.bastard.piss.bigdick.mydick.dickhead.dicksuck.smalldick.bigcock.mycock.cocksuck.penis.vagina.pussy.boob.titty.tittie.nipple.dildo.porn.hentai.horny.sexy.seggs.boner.sperm.cumshot.cumslut.creampie.blowjob.handjob.rimjob.butthole.buttplug.asshole.dumbass.jackass.asswipe.arsehole.testicle.scrotum.ballsack.nutsack.deeznut.ligma.sugma.suckmy.lickmy.sitonmy.urmum.urmom.yourmum.yourmom.yomama.urmam.stepbro.stepsis.onlyfans.nsfw.orgasm.molest.pedophile.paedo.incest.rapist.peepee.weewee.nword.nigg.nigga.nibba.faggot.fag.wetback.beaner.tranny.retard.hitler.killyourself.motherf`.split(
      `.`,
    ),
  Gi =
    `ass.arse.dih.dick.dck.cock.fck.cum.jizz.sex.anal.anus.tit.tits.pp.prick.hoe.hoes.thot.milf.dilf.nude.nudes.naked.semen.orgy.rape.raped.raping.pedo.balls.nut.nuts.deez.suck.sucks.ligs.fk.fok.sht.tard.homo.dyke.spic.coon.gook.pron.nazi.nazis.chink.chinks.chinky.cunny.kike.wtf.stfu.gtfo.lmfao.niga.negro.heil.kkk.bofa.vag.peen.puss.boobs.bewbs`.split(
      `.`,
    ),
  Ki = [`dih`],
  qi = [`shit`, `cunt`, `bitch`, `nigger`, `whore`],
  Ji =
    `essex.sussex.middlesex.thorny.scunthorpe.shitake.shiitake.therapist.nazir.nazim.nazia.fagan.fagin.swank.pissarro.mishit.fukuoka.fukushima.fukuda.fukui.fuchs.fuchsia.carbonero.pizza.pizzeria.pizzicato.pisces.piscine.penicillin.penicillium.cofagrigus.skuntank`.split(
      `.`,
    ),
  Yi = [`69`, `420`, `1488`],
  Xi = {
    0: `o`,
    1: `i`,
    "!": `i`,
    "|": `i`,
    3: `e`,
    4: `a`,
    "@": `a`,
    5: `s`,
    $: `s`,
    7: `t`,
    "+": `t`,
    8: `b`,
  };
function Zi(e) {
  return [...e.normalize(`NFKD`).replace(/\p{M}/gu, ``).toLowerCase()]
    .map((e) => Xi[e] ?? e)
    .join(``)
    .replace(/[^a-z]/g, ``)
    .replace(/ph(?!ag)/g, `f`)
    .replace(/ck/g, `k`)
    .replace(/c(?=[eiy])/g, `s`)
    .replace(/[cq]/g, `k`)
    .replace(/x/g, `ks`)
    .replace(/z/g, `s`)
    .replace(/y/g, `i`)
    .replace(/v/g, `u`);
}
var $ = (e, t = !1) =>
    (Zi(e).match(/(.)\1*/g) ?? [])
      .map((e) =>
        t && /[aeiou]/.test(e[0])
          ? e
          : `${e[0]}${e.length > 1 ? `{${e.length},}` : `+`}`,
      )
      .join(``),
  Qi = new RegExp(Wi.map((e) => $(e)).join(`|`)),
  $i = new RegExp(qi.map((e) => $(e)).join(`|`)),
  ea = RegExp(`^(?:${Gi.map((e) => $(e, !0)).join(`|`)})$`),
  ta = RegExp(`(?:${Ki.map((e) => $(e, !0)).join(`|`)})$`),
  na = new RegExp(Ji.map((e) => $(e)).join(`|`), `g`),
  ra = RegExp(`(?:^|\\D)(?:${Yi.join(`|`)})(?:\\D|$)`),
  ia = (e) =>
    e
      .normalize(`NFKD`)
      .replace(/\p{M}/gu, ``)
      .split(
        /[^\p{L}\p{N}@$!|+]+|(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u,
      )
      .map(Zi)
      .filter(Boolean);
function aa(e) {
  if (ra.test(e)) return !0;
  let t = Zi(e).replace(na, `#`);
  return Qi.test(t) || $i.test([...t].reverse().join(``))
    ? !0
    : ia(e).some((e) => ea.test(e) || ta.test(e));
}
var oa = [
    `Sunny`,
    `Brave`,
    `Lucky`,
    `Swift`,
    `Mossy`,
    `Breezy`,
    `Starry`,
    `Cosy`,
    `Jolly`,
    `Plucky`,
    `Sparky`,
    `Misty`,
    `Rocky`,
    `Zippy`,
    `Comet`,
    `Maple`,
    `Pebble`,
    `Clover`,
    `Ember`,
    `River`,
  ],
  sa = [
    `Trainer`,
    `Ranger`,
    `Camper`,
    `Hiker`,
    `Catcher`,
    `Rookie`,
    `Breeder`,
    `Battler`,
    `Scout`,
    `Champ`,
    `Ace`,
    `Fan`,
    `Explorer`,
  ];
function ca(e) {
  let t = 2166136261;
  for (let n of e.toLowerCase())
    t = Math.imul(t ^ n.codePointAt(0), 16777619) >>> 0;
  return `${oa[t % oa.length]}${sa[(t >>> 8) % sa.length]}${((t >>> 16) % 59) + 10}`;
}
export {
  Lr as $,
  _e as $n,
  Qt as $t,
  hi as A,
  lt as An,
  mr as At,
  Kr as B,
  Re as Bn,
  In as Bt,
  gi as C,
  ft as Cn,
  s as Cr,
  G as Ct,
  oi as D,
  Je as Dn,
  e as Dr,
  ar as Dt,
  ai as E,
  ut as En,
  n as Er,
  wr as Et,
  ci as F,
  ot as Fn,
  Hn as Ft,
  Zr as G,
  Ne as Gn,
  Yt as Gt,
  Jr as H,
  He as Hn,
  Gt as Ht,
  ei as I,
  it as In,
  Vn as It,
  Ur as J,
  Pe as Jn,
  qt as Jt,
  zr as K,
  Me as Kn,
  Jt as Kt,
  Gr as L,
  Ve as Ln,
  zn as Lt,
  di as M,
  st as Mn,
  fr as Mt,
  ii as N,
  Xe as Nn,
  kr as Nt,
  li as O,
  Ye as On,
  Mr as Ot,
  ri as P,
  et as Pn,
  Cr as Pt,
  K as Q,
  je as Qn,
  on as Qt,
  Wr as R,
  Be as Rn,
  Ln as Rt,
  _i as S,
  dt as Sn,
  o as Sr,
  _r as St,
  ni as T,
  pt as Tn,
  i as Tr,
  cr as Tt,
  Xr as U,
  We as Un,
  Wt as Ut,
  qr as V,
  Ke as Vn,
  en as Vt,
  Yr as W,
  De as Wn,
  tn as Wt,
  Nr as X,
  Le as Xn,
  Kt as Xt,
  Vr as Y,
  ke as Yn,
  $t as Yt,
  Fr as Z,
  Fe as Zn,
  cn as Zt,
  vi as _,
  S as _n,
  c as _r,
  Un as _t,
  Vi as a,
  O as an,
  Te as ar,
  er as at,
  Ci as b,
  Tt as bn,
  u as br,
  lr as bt,
  Z as c,
  D as cn,
  h as cr,
  Jn as ct,
  Ni as d,
  Ft as dn,
  v as dr,
  Er as dt,
  ln as en,
  ve as er,
  Ir as et,
  Fi as f,
  Pt as fn,
  oe as fr,
  Qn as ft,
  ji as g,
  ht as gn,
  m as gr,
  Tr as gt,
  Ai as h,
  w as hn,
  ie as hr,
  Yn as ht,
  Bi as i,
  Bt as in,
  Se as ir,
  nr as it,
  pi as j,
  ct as jn,
  jr as jt,
  si as k,
  $e as kn,
  gr as kt,
  Q as l,
  zt as ln,
  _ as lr,
  Xn as lt,
  Ri as m,
  Mt as mn,
  re as mr,
  qn as mt,
  aa as n,
  Ut as nn,
  fe as nr,
  Zn as nt,
  Ui as o,
  Vt as on,
  Ee as or,
  ir as ot,
  Ii as p,
  At as pn,
  se as pr,
  Wn as pt,
  Br as q,
  Ie as qn,
  Xt as qt,
  Hi as r,
  Ht as rn,
  ge as rr,
  $n as rt,
  zi as s,
  E as sn,
  Ce as sr,
  Gn as st,
  ca as t,
  Fn as tn,
  me as tr,
  Rr as tt,
  Pi as u,
  Nt as un,
  he as ur,
  U as ut,
  wi as v,
  gt as vn,
  l as vr,
  Kn as vt,
  ui as w,
  mt as wn,
  a as wr,
  or as wt,
  Di as x,
  Ct as xn,
  r as xr,
  ur as xt,
  ki as y,
  _t as yn,
  d as yr,
  Dr as yt,
  Qr as z,
  ze as zn,
  Rn as zt,
};
