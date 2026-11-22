var e = class {
  u8;
  dv;
  constructor(e) {
    ((this.u8 = e instanceof Uint8Array ? e : new Uint8Array(e)),
      (this.dv = new DataView(
        this.u8.buffer,
        this.u8.byteOffset,
        this.u8.byteLength,
      )));
  }
  get length() {
    return this.u8.length;
  }
  u8At(e) {
    return this.u8[e] ?? 0;
  }
  u16(e, t = !0) {
    return this.dv.getUint16(e, t);
  }
  u32(e, t = !0) {
    return this.dv.getUint32(e, t);
  }
  i8(e) {
    return this.dv.getInt8(e);
  }
  i16(e, t = !0) {
    return this.dv.getInt16(e, t);
  }
  i32(e, t = !0) {
    return this.dv.getInt32(e, t);
  }
  slice(e, t) {
    return this.u8.subarray(e, e + t);
  }
  ascii(e, t) {
    let n = ``;
    for (let r = 0; r < t; r++) {
      let t = this.u8[e + r] ?? 0;
      if (t === 0) break;
      n += String.fromCharCode(t);
    }
    return n;
  }
  gbaPtr(e) {
    let t = this.u32(e);
    return t >= 134217728 && t < 167772160 ? t - 134217728 : -1;
  }
};
function t(e, t, n = 1 << 20) {
  if (e[t] !== 16) return null;
  let r = e[t + 1] | (e[t + 2] << 8) | (e[t + 3] << 16);
  if (r === 0 || r > n) return null;
  let i = new Uint8Array(r),
    a = t + 4,
    o = 0;
  for (; o < r;) {
    let t = e[a++];
    if (t === void 0) return null;
    for (let n = 7; n >= 0 && o < r; n--)
      if (t & (1 << n)) {
        let t = e[a++],
          n = e[a++],
          s = (t >> 4) + 3,
          c = (((t & 15) << 8) | n) + 1;
        if (c > o) return null;
        for (let e = 0; e < s && o < r; e++) ((i[o] = i[o - c]), o++);
      } else i[o++] = e[a++];
  }
  return i;
}
function n(e, t, n = 16, r = !0) {
  let i = new Uint32Array(n);
  for (let a = 0; a < n; a++) {
    let n = e[t + a * 2] | (e[t + a * 2 + 1] << 8),
      o = (((n & 31) * 255) / 31) | 0,
      s = ((((n >> 5) & 31) * 255) / 31) | 0,
      c = ((((n >> 10) & 31) * 255) / 31) | 0;
    i[a] = (((r && a === 0 ? 0 : 255) << 24) | (c << 16) | (s << 8) | o) >>> 0;
  }
  return i;
}
function r(e, t, n, r = e.length >> 5) {
  let i = t * 8,
    a = Math.ceil(r / t) * 8,
    o = new Uint32Array(i * a);
  for (let a = 0; a < r; a++) {
    let r = (a % t) * 8,
      s = ((a / t) | 0) * 8,
      c = a * 32;
    for (let t = 0; t < 8; t++)
      for (let a = 0; a < 4; a++) {
        let l = e[c + t * 4 + a],
          u = (s + t) * i + r + a * 2;
        ((o[u] = n[l & 15]), (o[u + 1] = n[l >> 4]));
      }
  }
  return { width: i, height: a, data: new Uint8ClampedArray(o.buffer) };
}
function i(e, t, n, r = e.length >> 6) {
  let i = t * 8,
    a = Math.ceil(r / t) * 8,
    o = new Uint32Array(i * a);
  for (let a = 0; a < r; a++) {
    let r = (a % t) * 8,
      s = ((a / t) | 0) * 8,
      c = a * 64;
    for (let t = 0; t < 8; t++)
      for (let a = 0; a < 8; a++) o[(s + t) * i + r + a] = n[e[c + t * 8 + a]];
  }
  return { width: i, height: a, data: new Uint8ClampedArray(o.buffer) };
}
function a(e, t, n) {
  let r = new Map();
  for (let e = Math.min(t.length, n.length) - 1; e >= 1; e--) r.set(t[e], n[e]);
  for (let t = 0; t < e.length; t++) {
    let n = r.get(e[t]);
    n !== void 0 && (e[t] = n);
  }
}
var o = {},
  s = (e, t) => {
    for (let n = 0; n < t.length; n++) o[e + n] = t[n];
  };
((o[0] = ` `),
  s(1, `ÀÁÂÇÈÉÊËÌ`),
  (o[11] = `Î`),
  (o[12] = `Ï`),
  (o[13] = `Ò`),
  (o[14] = `Ó`),
  (o[15] = `Ô`),
  s(16, `Œ`),
  (o[17] = `Ù`),
  (o[18] = `Ú`),
  (o[19] = `Û`),
  (o[20] = `Ñ`),
  (o[21] = `ß`),
  (o[22] = `à`),
  (o[23] = `á`),
  (o[25] = `ç`),
  (o[26] = `è`),
  (o[27] = `é`),
  (o[28] = `ê`),
  (o[29] = `ë`),
  (o[30] = `ì`),
  (o[32] = `î`),
  (o[33] = `ï`),
  (o[34] = `ò`),
  (o[35] = `ó`),
  (o[36] = `ô`),
  (o[37] = `œ`),
  (o[38] = `ù`),
  (o[39] = `ú`),
  (o[40] = `û`),
  (o[41] = `ñ`),
  (o[42] = `º`),
  (o[43] = `ª`),
  (o[44] = `♂`),
  (o[45] = `&`),
  (o[46] = `+`),
  (o[52] = `[Lv]`),
  (o[53] = `=`),
  (o[54] = `;`),
  (o[81] = `¿`),
  (o[82] = `¡`),
  (o[83] = `[PK]`),
  (o[84] = `[MN]`),
  (o[85] = `[PO]`),
  (o[86] = `[Ké]`),
  (o[87] = `[BL]`),
  (o[88] = `[OC]`),
  (o[89] = `[K]`),
  (o[90] = `Í`),
  (o[91] = `%`),
  (o[92] = `(`),
  (o[93] = `)`),
  (o[104] = `â`),
  (o[111] = `í`),
  (o[121] = `⬆`),
  (o[122] = `⬇`),
  (o[123] = `⬅`),
  (o[124] = `➡`),
  (o[125] = `*`),
  (o[126] = `*`),
  (o[127] = `*`),
  (o[128] = `*`),
  (o[129] = `*`),
  (o[130] = `*`),
  (o[131] = `*`),
  (o[132] = `ᵉ`),
  (o[133] = `<`),
  (o[134] = `>`),
  s(161, `0123456789!?.-・…“”‘’♂♀$,×/`),
  s(187, `ABCDEFGHIJKLMNOPQRSTUVWXYZ`),
  s(213, `abcdefghijklmnopqrstuvwxyz`),
  (o[239] = `▶`),
  (o[240] = `:`),
  (o[241] = `Ä`),
  (o[242] = `Ö`),
  (o[243] = `Ü`),
  (o[244] = `ä`),
  (o[245] = `ö`),
  (o[246] = `ü`));
var c = new Map(
    Object.entries(o)
      .map(([e, t]) => [t, Number(e)])
      .reverse(),
  ),
  l = (e) => c.get(e);
function u(e, t, n = 65536) {
  let r = ``;
  for (let i = 0; i < n; i++) {
    let n = e[t + i];
    if (n === void 0 || n === 255) break;
    if (n === 254)
      r += `
`;
    else if (n === 251)
      r += `

`;
    else if (n === 250)
      r += `
`;
    else if (n === 252) {
      let n = e[t + i + 1] ?? 0;
      i +=
        1 +
        (n === 4
          ? 3
          : +(
              (n >= 1 && n <= 3) ||
              n === 5 ||
              n === 6 ||
              n === 8 ||
              n === 12 ||
              n === 13 ||
              n === 16 ||
              n === 17 ||
              n === 18 ||
              n === 19 ||
              n === 20 ||
              n === 21
            ));
    } else
      n === 253
        ? ((r += `{${[``, `PLAYER`, `STR_VAR_1`, `STR_VAR_2`, `STR_VAR_3`, `KUN`, `RIVAL`, `VERSION`, `AQUA`, `MAGMA`, `ARCHIE`, `MAXIE`, `KYOGRE`, `GROUDON`][e[t + i + 1] ?? 0] ?? `VAR`}}`),
          (i += 1))
        : (r += o[n] ?? `\\x${n.toString(16).padStart(2, `0`)}`);
  }
  return r;
}
function d(e, t, n, r) {
  let i = Array(n);
  for (let a = 0; a < n; a++) i[a] = u(e, t + a * r, r);
  return i;
}
function f(e) {
  let t = new DataView(e.buffer, e.byteOffset, e.byteLength),
    n = (e) => t.getUint32(e, !0);
  return Math.max(512, n(64) + n(68), n(72) + n(76));
}
var ee = class {
  b;
  code;
  title;
  files = new Map();
  byId = [];
  arm9;
  overlayTable;
  constructor(t) {
    let n = (this.b = new e(t));
    ((this.title = n.ascii(0, 12)),
      (this.code = n.ascii(12, 4)),
      (this.arm9 = { offset: n.u32(32), ramAddr: n.u32(40), size: n.u32(44) }),
      (this.overlayTable = { offset: n.u32(80), size: n.u32(84) }));
    let r = n.u32(64),
      i = n.u32(72),
      a = n.u32(76) >> 3;
    for (let e = 0; e < a; e++)
      this.byId[e] = {
        id: e,
        start: n.u32(i + e * 8),
        end: n.u32(i + e * 8 + 4),
        path: ``,
      };
    this.walkDir(r, 61440, ``);
  }
  walkDir(e, t, n) {
    let r = this.b,
      i = e + (t & 4095) * 8,
      a = e + r.u32(i),
      o = r.u16(i + 4);
    for (;;) {
      let t = r.u8At(a++);
      if (t === 0) break;
      let i = !!(t & 128),
        s = t & 127,
        c = r.ascii(a, s);
      if (((a += s), i)) {
        let t = r.u16(a);
        ((a += 2), this.walkDir(e, t, n + c + `/`));
      } else {
        let e = this.byId[o++];
        e && ((e.path = n + c), this.files.set(e.path, e));
      }
    }
  }
  has(e) {
    return this.files.has(e);
  }
  file(e) {
    let t = this.files.get(e);
    if (!t) throw Error(`NDS: no file ${e} in ${this.code}`);
    return this.b.slice(t.start, t.end - t.start);
  }
  arm9Bytes() {
    return this.b.slice(this.arm9.offset, this.arm9.size);
  }
  overlays() {
    let e = [];
    for (
      let t = this.overlayTable.offset;
      t < this.overlayTable.offset + this.overlayTable.size;
      t += 32
    )
      e.push({
        id: this.b.u32(t),
        ramAddr: this.b.u32(t + 4),
        fileId: this.b.u32(t + 24),
      });
    return e;
  }
  find(e) {
    return [...this.files.keys()].filter((t) => t.endsWith(e));
  }
};
function p(t) {
  let n = new e(t),
    r = n.u16(0),
    i = n.u16(2),
    a = [];
  for (let e = 0; e < r; e++) {
    let t = ((i * 765) & 65535) * (e + 1),
      r = ((t & 65535) | (t << 16)) >>> 0,
      o = (n.u32(4 + e * 8) ^ r) >>> 0,
      s = (n.u32(8 + e * 8) ^ r) >>> 0,
      c = (596947 * (e + 1)) & 65535,
      l = new Uint16Array(s);
    for (let e = 0; e < s; e++)
      ((l[e] = n.u16(o + e * 2) ^ c), (c = (c + 18749) & 65535));
    a.push(l[0] === 61696 ? te(l.subarray(1), 15) : l);
  }
  return a;
}
function te(e, t) {
  let n = [],
    r = 0,
    i = 0;
  for (let a of e)
    for (r |= (a & ((1 << t) - 1)) << i, i += t; i >= 9;) {
      let e = r & 511;
      if (((r >>>= 9), (i -= 9), e === 511))
        return Uint16Array.from([...n, 65535]);
      n.push(e);
    }
  return Uint16Array.from([...n, 65535]);
}
function m(e, t) {
  let n = ``;
  for (let r = 0; r < e.length; r++) {
    let i = e[r];
    if (i === 65535) break;
    if (i === 65534) {
      let t = e[r + 2] ?? 0;
      ((n += `{VAR}`), (r += 2 + t));
    } else
      n +=
        i === 57344 || i === 9660 || i === 9661
          ? `
`
          : (h[i] ?? t?.get(i) ?? `\\u${i.toString(16).padStart(4, `0`)}`);
  }
  return n;
}
var ne = (e, t) => p(e).map((e) => m(e, t)),
  h = {};
{
  let e = (e, t) => {
      [...t].forEach((t, n) => {
        h[e + n] = t;
      });
    },
    t = (e, t, n) => {
      for (let r = t; r <= n; r++) h[e + r - t] = String.fromCharCode(r);
    };
  ((h[1] = `　`),
    t(2, 12353, 12429),
    e(79, `わをん`),
    t(82, 12449, 12525),
    e(159, `ワヲン`),
    t(162, 65296, 65305),
    t(172, 65313, 65338),
    t(198, 65345, 65370),
    e(225, `！？、。…・／「」『』（）♂♀＋ー×÷＝～：；．，♠♣♥♦★◎○□△◇＠♪％☀☁☂☃`),
    e(289, `0123456789`),
    e(299, `ABCDEFGHIJKLMNOPQRSTUVWXYZ`),
    e(325, `abcdefghijklmnopqrstuvwxyz`),
    t(351, 192, 255),
    e(415, `ŒœŞşªº`),
    (h[421] = `er`),
    (h[422] = `re`),
    (h[423] = `r`),
    e(424, `₽¡¿`),
    e(427, `!?,.…·/‘’“”„«»()♂♀+-*#=&~:;♠♣♥♦★◎○□△◇@♪%☀☁☂☃`),
    (h[478] = ` `),
    (h[480] = `PK`),
    (h[481] = `MN`),
    (h[482] = ` `),
    (h[488] = `°`));
}
var g = `a/0/2/7`,
  _ = {
    BPEE: {
      gSpeciesInfo: 3277772,
      gSpeciesNames: 3245512,
      gLevelUpLearnsets: 3314556,
      gEvolutionTable: 3298076,
      gBattleMoves: 3262616,
      gMoveNames: 3250044,
      gItems: 5781920,
      gTrainers: 3211312,
      gTrainerClassNames: 3210452,
      gWildMonHeaders: 5582152,
      gMapGroups: 4744568,
      gRegionMapEntries: 5903484,
      gPokedexEntries: 5682608,
      gMonFrontPicTable: 3187084,
      gMonBackPicTable: 3156152,
      gMonPaletteTable: 3159672,
      gMonShinyPaletteTable: 3163192,
      gMonIconTable: 5749928,
      gMonIconPaletteIndices: 5751688,
      gMonIconPaletteTable: 5752128,
      gMonFrontPicCoords: 3149112,
      gMonBackPicCoords: 3154392,
      gObjectEventGraphicsInfoPointers: 5264928,
      gAbilityNames: 3258075,
      gAbilityDescriptionPointers: 3259092,
      gTypeNames: 3255864,
      gNatureNamePointers: 6409040,
      gExperienceTables: 3274540,
      gTMHMLearnsets: 3270808,
      gTutorMoves: 6377484,
      gBerries: 5809776,
      gEggMoves: 3321304,
      gContestMoves: 5817012,
      gContestEffects: 5819852,
      gComboStarterLookupTable: 5820044,
      gBallSpriteSheets: 3326976,
      gBallSpritePalettes: 3327072,
      gCryTable: 6937844,
      gSpeciesIdToCryId: 3274268,
      gBattleAnims_Moves: 2919788,
      SoundTask_PlaySE1WithPanning: 1413648,
      SoundTask_PlaySE2WithPanning: 1413700,
      SoundTask_LoopSEAdjustPanning: 1412184,
      SoundTask_FireBlast: 1411888,
      SoundTask_PlayCryHighPitch: 1412492,
      SoundTask_PlayDoubleCry: 1412764,
      SoundTask_PlayCryWithEcho: 1413304,
      gBattleAnimPicTable: 5393220,
      gBattleAnimPaletteTable: 5395532,
      AnimTranslateLinearAndFlicker: 690924,
      gRainDropSpriteTemplate: 5853216,
      gHailParticleSpriteTemplate: 5856556,
      gSubstituteDollFrontGfx: 12766944,
      gSubstituteDollPal: 12766908,
      AnimTask_CycleMagicalLeafPal: 1050564,
      gMagicalLeafBlendColors: 5843064,
      gFieldEffectObjectTemplatePointers: 5265912,
      gSpritePalette_GeneralFieldEffect0: 5294528,
      gSpritePalette_GeneralFieldEffect1: 5294536,
      gSpritePalette_Ash: 5297536,
      gSpritePalette_SmallSparkle: 5297824,
      gTilesetAnims_Lavaridge_Steam: 5322900,
      gTileset_General: 4060932,
      gTileset_Lavaridge: 4061076,
      gBattleAnimBgImage_Surf: 14240440,
      gBattleAnimBgPalette_Surf: 14245336,
      gBattleAnimBgTilemap_SurfPlayer: 14246096,
      gBattleEnvironmentTiles_Building: 14140480,
      gBattleEnvironmentTilemap_Building: 14141992,
      gBattleEnvironmentPalette_Building: 14147252,
      gBattleEnvironmentTiles_TallGrass: 14122344,
      gBattleEnvironmentTilemap_TallGrass: 14123856,
      gBattleEnvironmentPalette_TallGrass: 14123800,
      gBattleTextboxTiles: 12582912,
      gBattleTextboxTilemap: 12584228,
      gBattleTextboxPalette: 12584160,
      gBattleWindowTextPalette: 14177792,
      gHealthboxSinglesPlayerGfx: 12710344,
      gHealthboxSinglesOpponentGfx: 12711020,
      gBattleInterface_BallStatusBarPal: 12655516,
      gHealthboxElementsGfxTable: 12655580,
      gBattleInterface_BallDisplayPal: 12655548,
      gEnemyMonElevation: 3169740,
      gFontNormalLatinGlyphs: 6603492,
      gFontNormalLatinGlyphWidths: 6636260,
      gFontSmallLatinGlyphs: 6503652,
      gFontSmallLatinGlyphWidths: 6536420,
      gFontNarrowLatinGlyphs: 6536932,
      gFontNarrowLatinGlyphWidths: 6569700,
      "gTutorMoves.size": 60,
      sTMHMMoves: 6381632,
      sTutorLearnsets: 6377544,
      "gContestMoves.size": 2840,
      "gContestEffects.size": 192,
      "gComboStarterLookupTable.size": 63,
      "gBattleAnimPicTable.size": 2312,
      AnimBasicFistOrFoot: 1101537,
      AnimClawSlash: 1131709,
      AnimFallingRock: 1116657,
      AnimFistOrFootRandomPos: 1101617,
      AnimFrenzyPlantRoot: 1046509,
      AnimFurySwipes: 1076353,
      AnimGuillotinePincer: 1066005,
      AnimPerishSongMusicNote: 1077089,
      AnimRaiseSprite: 1118001,
      AnimRockFragment: 1116853,
      AnimRockScatter: 1119301,
      AnimRockTomb: 1119113,
      AnimSlideHandOrFootToTarget: 1101417,
      AnimSpinningKickOrPunch: 1102457,
      AnimSweetScentPetal: 1427121,
      AnimWillOWispOrb: 1088253,
      "gMagicalLeafBlendColors.size": 14,
      sHoennTrainerCardBadges_Gfx: 5699020,
      sHoennTrainerCardBadges_Pal: 5698796,
      sWindowFrames: 5308956,
    },
    BPRE: {
      gSpeciesInfo: 2443140,
      gSpeciesNames: 2383584,
      gLevelUpLearnsets: 2480052,
      gEvolutionTable: 2463572,
      gBattleMoves: 2427908,
      gMoveNames: 2388116,
      gItems: 4042792,
      gTrainers: 2353864,
      gTrainerClassNames: 2352472,
      gWildMonHeaders: 3972280,
      gMapGroups: 3483304,
      gPokedexEntries: 4515920,
      gMonFrontPicTable: 2314412,
      gMonBackPicTable: 2319692,
      gMonPaletteTable: 2323212,
      gMonShinyPaletteTable: 2326732,
      gMonIconTable: 4011936,
      gMonIconPaletteIndices: 4013696,
      gMonIconPaletteTable: 4014136,
      gMonFrontPicCoords: 2312652,
      gMonBackPicCoords: 2317932,
      gObjectEventGraphicsInfoPointers: 3800496,
      gAbilityNames: 2423872,
      gAbilityDescriptionPointers: 2423560,
      gTypeNames: 2421152,
      gNatureNamePointers: 4603488,
      gExperienceTables: 2439908,
      gBerries: 4061160,
      gEggMoves: 2486028,
      gBallSpriteSheets: 2491756,
      gBallSpritePalettes: 2491852,
      gCryTable: 4770068,
      gBattleAnims_Moves: 1861876,
      SoundTask_PlaySE1WithPanning: 906204,
      SoundTask_PlaySE2WithPanning: 906256,
      SoundTask_LoopSEAdjustPanning: 905016,
      SoundTask_FireBlast: 904720,
      SoundTask_PlayCryHighPitch: 905324,
      SoundTask_PlayDoubleCry: 905544,
      SoundTask_PlayCryWithEcho: 906036,
      gBattleAnimPicTable: 3853320,
      gBattleAnimPaletteTable: 3855632,
      AnimTranslateLinearAndFlicker: 487256,
      gRainDropSpriteTemplate: 4085912,
      gSubstituteDollFrontGfx: 13815988,
      gSubstituteDollPal: 13815952,
      AnimTask_CycleMagicalLeafPal: 672196,
      gFieldEffectObjectTemplatePointers: 3801104,
      gSpritePalette_GeneralFieldEffect0: 3822400,
      gSpritePalette_GeneralFieldEffect1: 3822408,
      gSpritePalette_Ash: 3825368,
      gSpritePalette_SmallSparkle: 3825656,
      gTileset_General: 2968212,
      gTileset_MtEmber: 2969580,
      gBattleAnimBgImage_Surf: 15206860,
      gBattleAnimBgPalette_Surf: 15211756,
      gBattleAnimBgTilemap_SurfPlayer: 15212516,
      gHealthboxSinglesPlayerGfx: 13759296,
      gHealthboxSinglesOpponentGfx: 13760004,
      gEnemyMonElevation: 2334724,
      sTMHMLearnsets: 2436040,
      sTMHMMoves: 4565004,
      sTutorMoves: 4561760,
      "sTutorMoves.size": 30,
      sTutorLearnsets: 4561790,
      "gBattleAnimPicTable.size": 2312,
      AnimBasicFistOrFoot: 723285,
      AnimClawSlash: 755377,
      AnimFallingRock: 738869,
      AnimFistOrFootRandomPos: 723365,
      AnimFrenzyPlantRoot: 668141,
      AnimFurySwipes: 698041,
      AnimGuillotinePincer: 687637,
      AnimPerishSongMusicNote: 698777,
      AnimRaiseSprite: 740237,
      AnimRockFragment: 739065,
      AnimRockScatter: 741537,
      AnimRockTomb: 741349,
      AnimSlideHandOrFootToTarget: 723165,
      AnimSpinningKickOrPunch: 724205,
      AnimSweetScentPetal: 919441,
      AnimWillOWispOrb: 709953,
      sHailParticleSpriteTemplate: 4089252,
      sMagicalLeafBlendColors: 4075760,
      "sMagicalLeafBlendColors.size": 14,
      sTilesetAnims_MtEmber_Steam: 3851768,
      sHoennTrainerCardBadges_Gfx: 3986336,
      sHoennTrainerCardBadges_Pal: 3986112,
    },
  },
  v = { species: 412, moves: 355, items: 377 },
  y = class {
    b;
    code;
    o;
    constructor(t) {
      ((this.b = new e(t)), (this.code = this.b.ascii(172, 4)));
      let n = _[this.code];
      if (!n) throw Error(`Gen3: no offsets for ${this.code}`);
      this.o = n;
    }
    at(e) {
      let t = this.o[e];
      if (t === void 0) throw Error(`Gen3: ${this.code} lacks ${e}`);
      return t;
    }
    speciesNames() {
      return d(this.b.u8, this.at(`gSpeciesNames`), v.species, 11);
    }
    moveNames() {
      return d(this.b.u8, this.at(`gMoveNames`), v.moves, 13);
    }
    abilityNames() {
      return d(this.b.u8, this.at(`gAbilityNames`), 78, 13);
    }
    typeNames() {
      return d(this.b.u8, this.at(`gTypeNames`), 18, 7);
    }
    species(e, t = ``) {
      let n = this.at(`gSpeciesInfo`) + e * 28,
        r = this.b,
        i = r.u16(n + 10);
      return {
        id: e,
        name: t,
        baseStats: [
          r.u8At(n),
          r.u8At(n + 1),
          r.u8At(n + 2),
          r.u8At(n + 3),
          r.u8At(n + 4),
          r.u8At(n + 5),
        ],
        types: [r.u8At(n + 6), r.u8At(n + 7)],
        catchRate: r.u8At(n + 8),
        expYield: r.u8At(n + 9),
        evYield: [
          i & 3,
          (i >> 2) & 3,
          (i >> 4) & 3,
          (i >> 6) & 3,
          (i >> 8) & 3,
          (i >> 10) & 3,
        ],
        items: [r.u16(n + 12), r.u16(n + 14)],
        genderRatio: r.u8At(n + 16),
        eggCycles: r.u8At(n + 17),
        friendship: r.u8At(n + 18),
        growthRate: r.u8At(n + 19),
        eggGroups: [r.u8At(n + 20), r.u8At(n + 21)],
        abilities: [r.u8At(n + 22), r.u8At(n + 23)],
        safariFleeRate: r.u8At(n + 24),
        bodyColor: r.u8At(n + 25) & 127,
        noFlip: !!(r.u8At(n + 25) & 128),
      };
    }
    allSpecies() {
      return this.speciesNames().map((e, t) => this.species(t, e));
    }
    learnset(e) {
      let t = this.b.gbaPtr(this.at(`gLevelUpLearnsets`) + e * 4),
        n = [];
      if (t < 0) return n;
      for (let e = 0; e < 128; e++, t += 2) {
        let e = this.b.u16(t);
        if (e === 65535) break;
        n.push({ move: e & 511, level: e >> 9 });
      }
      return n;
    }
    evolutions(e) {
      let t = this.at(`gEvolutionTable`) + e * 40,
        n = [];
      for (let e = 0; e < 5; e++) {
        let r = t + e * 8,
          i = this.b.u16(r);
        i &&
          n.push({
            method: i,
            param: this.b.u16(r + 2),
            target: this.b.u16(r + 4),
          });
      }
      return n;
    }
    eggMoves(e) {
      if (!this.eggIndex) {
        this.eggIndex = new Map();
        let e = this.at(`gEggMoves`),
          t = null;
        for (let n = 0; n < 8192; n++, e += 2) {
          let n = this.b.u16(e);
          if (n === 65535) break;
          n > 2e4 ? ((t = []), this.eggIndex.set(n - 2e4, t)) : t && t.push(n);
        }
      }
      return [...(this.eggIndex.get(e) ?? [])];
    }
    eggIndex = null;
    tmhmMoves(e) {
      let t = this.o.gTMHMLearnsets ?? this.o.sTMHMLearnsets,
        n = this.o.sTMHMMoves;
      if (t === void 0 || n === void 0) return [];
      let r = [],
        i = this.b.u32(t + e * 8),
        a = this.b.u32(t + e * 8 + 4);
      for (let e = 0; e < 58; e++)
        (e < 32 ? i >>> e : a >>> (e - 32)) & 1 &&
          r.push(this.b.u16(n + e * 2));
      return r;
    }
    tutorMoves(e) {
      let t = this.o.gTutorMoves ?? this.o.sTutorMoves,
        n = this.o[`gTutorMoves.size`] ?? this.o[`sTutorMoves.size`],
        r = this.o.sTutorLearnsets;
      if (t === void 0 || n === void 0 || r === void 0) return [];
      let i = Math.min(32, n >> 1),
        a = i > 16 ? this.b.u32(r + e * 4) : this.b.u16(r + e * 2),
        o = [];
      for (let e = 0; e < i; e++)
        (a >>> e) & 1 && o.push(this.b.u16(t + e * 2));
      return o;
    }
    move(e, t = ``) {
      let n = this.at(`gBattleMoves`) + e * 12,
        r = this.b;
      return {
        id: e,
        name: t,
        effect: r.u8At(n),
        power: r.u8At(n + 1),
        type: r.u8At(n + 2),
        accuracy: r.u8At(n + 3),
        pp: r.u8At(n + 4),
        secondaryEffectChance: r.u8At(n + 5),
        target: r.u8At(n + 6),
        priority: r.i8(n + 7),
        flags: r.u8At(n + 8),
      };
    }
    allMoves() {
      return this.moveNames().map((e, t) => this.move(t, e));
    }
    item(e) {
      let t = this.at(`gItems`) + e * 44,
        n = this.b,
        r = n.gbaPtr(t + 20);
      return {
        id: e,
        name: u(n.u8, t, 14),
        price: n.u16(t + 16),
        holdEffect: n.u8At(t + 18),
        holdEffectParam: n.u8At(t + 19),
        description: r >= 0 ? u(n.u8, r) : ``,
        pocket: n.u8At(t + 26),
        type: n.u8At(t + 27),
        battleUsage: n.u8At(t + 32),
        secondaryId: n.u8At(t + 40),
      };
    }
    allItems() {
      return Array.from({ length: v.items }, (e, t) => this.item(t));
    }
    ballSprites() {
      let e = this.at(`gBallSpriteSheets`),
        i = this.at(`gBallSpritePalettes`),
        a = [];
      for (let o = 0; o < 12; o++) {
        let s = this.b.gbaPtr(e + o * 8),
          c = this.b.gbaPtr(i + o * 8),
          l = s >= 0 ? t(this.b.u8, s) : null,
          u = c >= 0 ? t(this.b.u8, c) : null;
        if (!l || !u) break;
        let d = r(l, 2, n(u, 0, 16)),
          f = [];
        for (let e = 0; (e + 1) * 16 <= d.height; e++)
          f.push({
            width: 16,
            height: 16,
            data: d.data.subarray(e * 1024, (e + 1) * 1024),
          });
        a.push(f);
      }
      return a;
    }
    monSprite(e, i = {}) {
      let a = this.at(i.back ? `gMonBackPicTable` : `gMonFrontPicTable`),
        o = this.at(i.shiny ? `gMonShinyPaletteTable` : `gMonPaletteTable`),
        s = this.b.gbaPtr(a + e * 8),
        c = this.b.gbaPtr(o + e * 8);
      if (s < 0 || c < 0) return null;
      let l = t(this.b.u8, s),
        u = t(this.b.u8, c);
      return !l || !u ? null : r(l, 8, n(u, 0, 16));
    }
    monPalettes(e) {
      let [r, i] = [`gMonPaletteTable`, `gMonShinyPaletteTable`].map((r) => {
        let i = this.b.gbaPtr(this.at(r) + e * 8),
          a = i >= 0 ? t(this.b.u8, i) : null;
        return a ? n(a, 0, 16) : null;
      });
      return r && i ? { normal: r, shiny: i } : null;
    }
    hasContests() {
      return [
        `gContestMoves`,
        `gContestEffects`,
        `gComboStarterLookupTable`,
      ].every((e) => this.o[e] !== void 0);
    }
    contestMoves() {
      let e = this.at(`gContestMoves`),
        t = (this.o[`gContestMoves.size`] ?? 0) >> 3,
        n = this.b,
        r = [];
      for (let i = 0; i < t; i++) {
        let t = e + i * 8;
        r.push({
          effect: n.u8At(t),
          category: n.u8At(t + 1) & 7,
          comboStarter: n.u8At(t + 2),
          comboMoves: [
            n.u8At(t + 3),
            n.u8At(t + 4),
            n.u8At(t + 5),
            n.u8At(t + 6),
          ],
        });
      }
      return r;
    }
    contestEffects() {
      let e = this.at(`gContestEffects`),
        t = (this.o[`gContestEffects.size`] ?? 0) >> 2,
        n = this.b,
        r = [];
      for (let i = 0; i < t; i++) {
        let t = e + i * 4;
        r.push({ type: n.u8At(t), appeal: n.u8At(t + 1), jam: n.u8At(t + 2) });
      }
      return r;
    }
    comboStarters() {
      let e = this.at(`gComboStarterLookupTable`),
        t = this.o[`gComboStarterLookupTable.size`] ?? 0;
      return Array.from({ length: t }, (t, n) => this.b.u8At(e + n) !== 0);
    }
    trainer(e) {
      let t = this.at(`gTrainers`) + e * 40,
        n = this.b,
        r = n.u8At(t),
        i = n.u8At(t + 1),
        a = u(n.u8, t + 4, this.code.startsWith(`BPE`) ? 11 : 12),
        o = n.u8At(t + 32),
        s = n.gbaPtr(t + 36),
        c = [],
        l = r & 1 ? 16 : 8;
      for (let e = 0; e < o && s >= 0; e++) {
        let t = s + e * l,
          i = { iv: n.u16(t), level: n.u8At(t + 2), species: n.u16(t + 4) };
        if ((r & 2 && (i.item = n.u16(t + 6)), r & 1)) {
          let e = r & 2 ? t + 8 : t + 6;
          i.moves = [n.u16(e), n.u16(e + 2), n.u16(e + 4), n.u16(e + 6)];
        }
        c.push(i);
      }
      return {
        id: e,
        name: a,
        trainerClass: i,
        pic: n.u8At(t + 3),
        gender: (n.u8At(t + 2) >> 7) & 1,
        encounterMusic: n.u8At(t + 2) & 127,
        items: [n.u16(t + 16), n.u16(t + 18), n.u16(t + 20), n.u16(t + 22)],
        doubleBattle: n.u8At(t + 24) !== 0,
        aiFlags: n.u32(t + 28),
        party: c,
      };
    }
    speciesToNationalDex() {
      let e = new Uint16Array(v.species);
      if (this.natTable < 0) {
        let e = this.b.u8;
        for (let t = 0; t < e.length - 1024; t += 2) {
          if (
            e[t] !== 1 ||
            e[t + 1] !== 0 ||
            e[t + 2] !== 2 ||
            e[t + 3] !== 0 ||
            e[t + 4] !== 3 ||
            e[t + 5] !== 0 ||
            e[t + 6] !== 4 ||
            e[t + 7] !== 0
          )
            continue;
          let n = !0;
          for (let e = 4; e < 8 && n; e++) n = this.b.u16(t + e * 2) === e + 1;
          if (n && this.b.u16(t + 502) === 387) {
            this.natTable = t;
            break;
          }
        }
        if (this.natTable < 0) throw Error(`Gen3: species→dex table not found`);
      }
      for (let t = 1; t < v.species; t++)
        e[t] = this.b.u16(this.natTable + (t - 1) * 2);
      return e;
    }
    natTable = -1;
    dexEntry(e) {
      let t =
          this.code.startsWith(`BPE`) ||
          this.code.startsWith(`AXV`) ||
          this.code.startsWith(`AXP`)
            ? 32
            : 36,
        n = this.at(`gPokedexEntries`) + e * t,
        r = this.b,
        i = r.gbaPtr(n + 16);
      return {
        national: e,
        category: u(r.u8, n, 12),
        height: r.u16(n + 12),
        weight: r.u16(n + 14),
        description: i >= 0 ? u(r.u8, i) : ``,
      };
    }
  };
function b(e) {
  return e in _;
}
function re(e) {
  let t = _[e],
    n = t?.sHoennTrainerCardBadges_Gfx,
    r = t?.sHoennTrainerCardBadges_Pal;
  return n === void 0 || r === void 0 ? null : { gfx: n, pal: r };
}
var x = class extends Error {
    step;
    cause;
    constructor(e, t) {
      (super(t instanceof Error ? t.message : String(t)),
        (this.step = e),
        (this.cause = t),
        (this.name = t instanceof Error ? t.name : `Error`));
    }
  },
  S = async (e, t) => {
    try {
      return await t();
    } catch (t) {
      throw t instanceof x ? t : new x(e, t);
    }
  },
  C = globalThis.WorkerGlobalScope !== void 0,
  w = (e) =>
    e instanceof Error &&
    [
      `UnknownError`,
      `NotReadableError`,
      `AbortError`,
      `TimeoutError`,
      `InvalidStateError`,
    ].includes(e.name),
  T = (e) => new Promise((t) => setTimeout(t, e)),
  E = null,
  D = null;
function O() {
  return (E ??= (async () => {
    if (C) return j ? `memory` : `opfs`;
    if (
      typeof location < `u` &&
      new URLSearchParams(location.search).has(`memstore`)
    )
      return `memory`;
    try {
      return (await navigator.storage.getDirectory(), `opfs`);
    } catch {
      return `memory`;
    }
  })().then((e) => (D = e)));
}
var k = new Map(),
  ie = (e) => e.split(`/`).filter(Boolean).join(`/`);
function A(e) {
  let t = ie(e.path);
  if (e.op === `put`) return (k.set(t, e.blob), null);
  if (e.op === `get`) return k.get(t) ?? null;
  let n = t ? `${t}/` : ``;
  if (e.op === `list`) {
    let e = new Set();
    for (let t of k.keys())
      t.startsWith(n) && e.add(t.slice(n.length).split(`/`)[0]);
    return [...e].sort();
  }
  for (let e of [...k.keys()]) (e === t || e.startsWith(n)) && k.delete(e);
  return null;
}
var j = null,
  ae = 0,
  M = new Map();
function N(e) {
  if (!j) return Promise.resolve(A(e));
  let t = ++ae,
    n = j;
  return new Promise((r) => {
    (M.set(t, r), n.postMessage({ id: t, ...e }));
  });
}
C &&
  self.addEventListener(`message`, (e) => {
    let t = e.data?.pmpStore;
    t &&
      (e.stopImmediatePropagation(),
      (j = t),
      (E = Promise.resolve(`memory`)),
      (t.onmessage = (e) => {
        (M.get(e.data.id)?.(e.data.value), M.delete(e.data.id));
      }));
  });
function oe(e) {
  if (D !== `memory`) return;
  let { port1: t, port2: n } = new MessageChannel();
  ((t.onmessage = (e) => t.postMessage({ id: e.data.id, value: A(e.data) })),
    e.postMessage({ pmpStore: n }, [n]));
}
async function P(e, t) {
  let n = await navigator.storage.getDirectory();
  for (let r of e.split(`/`).filter(Boolean))
    n = await n.getDirectoryHandle(r, { create: t });
  return n;
}
var se = (e) => e.createSyncAccessHandle;
async function ce(e, t) {
  if ((await O()) === `memory`) {
    await N({
      op: `put`,
      path: e,
      blob: t instanceof Blob ? t : new Blob([t]),
    });
    return;
  }
  let n = e.lastIndexOf(`/`),
    r = await (
      await P(e.slice(0, n), !0)
    ).getFileHandle(e.slice(n + 1), { create: !0 });
  if (!(`createWritable` in r)) {
    let n =
      typeof t == `string`
        ? new TextEncoder().encode(t)
        : t instanceof Blob
          ? new Uint8Array(await t.arrayBuffer())
          : t;
    await le(e, (e) => e(n));
    return;
  }
  let i = await r.createWritable();
  (await i.write(
    t instanceof Uint8Array &&
      (t.byteOffset || t.byteLength !== t.buffer.byteLength)
      ? t.slice()
      : t,
  ),
    await i.close());
}
async function F(e, t, n) {
  for (let r = 1; ; r++)
    try {
      return new Uint8Array(await e.slice(t, n).arrayBuffer());
    } catch (e) {
      if (r >= 4 || !w(e)) throw new x(`reading the file`, e);
      await T(250 * r);
    }
}
function I(e, t = 0, n = e.size, r = 4 << 20) {
  let i = t;
  return new ReadableStream(
    {
      async pull(t) {
        if (i >= n) {
          t.close();
          return;
        }
        let a = Math.min(r, n - i);
        (t.enqueue(await F(e, i, i + a)), (i += a));
      },
    },
    { highWaterMark: 0 },
  );
}
async function le(e, t) {
  let n = e.lastIndexOf(`/`),
    r = e.slice(n + 1),
    i = await S(`opening storage`, () => P(e.slice(0, n), !0)),
    a = await S(`opening storage`, () => i.getFileHandle(r, { create: !0 }));
  try {
    let e = se(a);
    if (e && C) {
      let n = await S(`opening storage`, () => e.call(a)),
        r = 0,
        i = 0;
      try {
        (n.truncate(0),
          await t(async (t) => {
            for (let i = 1; ; i++)
              try {
                let e = n.write(t, { at: r });
                if (e !== t.length)
                  throw new DOMException(
                    `wrote ${e} of ${t.length} bytes`,
                    `UnknownError`,
                  );
                break;
              } catch (t) {
                if (i >= 3 || !w(t)) throw new x(`writing to storage`, t);
                try {
                  n.close();
                } catch {}
                (await T(250 * i),
                  (n = await S(`opening storage`, () => e.call(a))));
              }
            ((r += t.length), r - i >= 64 << 20 && (n.flush(), (i = r)));
          }),
          n.flush());
      } finally {
        try {
          n.close();
        } catch {}
      }
    } else {
      let e = await S(`opening storage`, () => a.createWritable());
      (await t((t) =>
        S(`writing to storage`, () =>
          e.write(
            t.byteOffset || t.byteLength !== t.buffer.byteLength
              ? t.slice()
              : t,
          ),
        ),
      ),
        await S(`writing to storage`, () => e.close()));
    }
  } catch (e) {
    throw (
      await i.removeEntry(r).catch(() => {}),
      e instanceof x ? e : new x(`writing to storage`, e)
    );
  }
}
async function L(e) {
  if ((await O()) === `memory`) {
    let t = await N({ op: `get`, path: e });
    return t
      ? t instanceof File
        ? t
        : new File([t], e.slice(e.lastIndexOf(`/`) + 1))
      : null;
  }
  try {
    let t = e.lastIndexOf(`/`);
    return await (
      await (await P(e.slice(0, t), !1)).getFileHandle(e.slice(t + 1))
    ).getFile();
  } catch {
    return null;
  }
}
async function ue(e) {
  try {
    let t = await L(e);
    return t ? new Uint8Array(await t.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
async function R(e) {
  if ((await O()) === `memory`) return await N({ op: `list`, path: e });
  try {
    let t = await P(e, !1),
      n = [];
    for await (let e of t.keys()) n.push(e);
    return n.sort();
  } catch {
    return [];
  }
}
async function z(e) {
  if ((await O()) === `memory`) await N({ op: `delete`, path: e });
  else
    try {
      let t = e.lastIndexOf(`/`);
      await (
        await P(e.slice(0, t), !1)
      ).removeEntry(e.slice(t + 1), { recursive: !0 });
    } catch {}
}
var B = 1e4,
  V = new Set(
    [
      21, 22, 26, 56, 83, 84, 105, 106, 130, 131, 135, 136, 148, 198, 204, 277,
      285, 287, 7, 32, 42,
    ].map((e) => B + e),
  ),
  H =
    `POUND KARATE_CHOP DOUBLE_SLAP COMET_PUNCH MEGA_PUNCH PAY_DAY FIRE_PUNCH ICE_PUNCH THUNDER_PUNCH SCRATCH VICE_GRIP GUILLOTINE RAZOR_WIND SWORDS_DANCE CUT GUST WING_ATTACK WHIRLWIND FLY BIND SLAM VINE_WHIP STOMP DOUBLE_KICK MEGA_KICK JUMP_KICK ROLLING_KICK SAND_ATTACK HEADBUTT HORN_ATTACK FURY_ATTACK HORN_DRILL TACKLE BODY_SLAM WRAP TAKE_DOWN THRASH DOUBLE_EDGE TAIL_WHIP POISON_STING TWINEEDLE PIN_MISSILE LEER BITE GROWL ROAR SING SUPERSONIC SONIC_BOOM DISABLE ACID EMBER FLAMETHROWER MIST WATER_GUN HYDRO_PUMP SURF ICE_BEAM BLIZZARD PSYBEAM BUBBLE_BEAM AURORA_BEAM HYPER_BEAM PECK DRILL_PECK SUBMISSION LOW_KICK COUNTER SEISMIC_TOSS STRENGTH ABSORB MEGA_DRAIN LEECH_SEED GROWTH RAZOR_LEAF SOLAR_BEAM POISON_POWDER STUN_SPORE SLEEP_POWDER PETAL_DANCE STRING_SHOT DRAGON_RAGE FIRE_SPIN THUNDER_SHOCK THUNDERBOLT THUNDER_WAVE THUNDER ROCK_THROW EARTHQUAKE FISSURE DIG TOXIC CONFUSION PSYCHIC HYPNOSIS MEDITATE AGILITY QUICK_ATTACK RAGE TELEPORT NIGHT_SHADE MIMIC SCREECH DOUBLE_TEAM RECOVER HARDEN MINIMIZE SMOKESCREEN CONFUSE_RAY WITHDRAW DEFENSE_CURL BARRIER LIGHT_SCREEN HAZE REFLECT FOCUS_ENERGY BIDE METRONOME MIRROR_MOVE SELF_DESTRUCT EGG_BOMB LICK SMOG SLUDGE BONE_CLUB FIRE_BLAST WATERFALL CLAMP SWIFT SKULL_BASH SPIKE_CANNON CONSTRICT AMNESIA KINESIS SOFT_BOILED HI_JUMP_KICK GLARE DREAM_EATER POISON_GAS BARRAGE LEECH_LIFE LOVELY_KISS SKY_ATTACK TRANSFORM BUBBLE DIZZY_PUNCH SPORE FLASH PSYWAVE SPLASH ACID_ARMOR CRABHAMMER EXPLOSION FURY_SWIPES BONEMERANG REST ROCK_SLIDE HYPER_FANG SHARPEN CONVERSION TRI_ATTACK SUPER_FANG SLASH SUBSTITUTE STRUGGLE SKETCH TRIPLE_KICK THIEF SPIDER_WEB MIND_READER NIGHTMARE FLAME_WHEEL SNORE CURSE FLAIL CONVERSION_2 AEROBLAST COTTON_SPORE REVERSAL SPITE POWDER_SNOW PROTECT MACH_PUNCH SCARY_FACE FAINT_ATTACK SWEET_KISS BELLY_DRUM SLUDGE_BOMB MUD_SLAP OCTAZOOKA SPIKES ZAP_CANNON FORESIGHT DESTINY_BOND PERISH_SONG ICY_WIND DETECT BONE_RUSH LOCK_ON OUTRAGE SANDSTORM GIGA_DRAIN ENDURE CHARM ROLLOUT FALSE_SWIPE SWAGGER MILK_DRINK SPARK FURY_CUTTER STEEL_WING MEAN_LOOK ATTRACT SLEEP_TALK HEAL_BELL RETURN PRESENT FRUSTRATION SAFEGUARD PAIN_SPLIT SACRED_FIRE MAGNITUDE DYNAMIC_PUNCH MEGAHORN DRAGON_BREATH BATON_PASS ENCORE PURSUIT RAPID_SPIN SWEET_SCENT IRON_TAIL METAL_CLAW VITAL_THROW MORNING_SUN SYNTHESIS MOONLIGHT HIDDEN_POWER CROSS_CHOP TWISTER RAIN_DANCE SUNNY_DAY CRUNCH MIRROR_COAT PSYCH_UP EXTREME_SPEED ANCIENT_POWER SHADOW_BALL FUTURE_SIGHT ROCK_SMASH WHIRLPOOL BEAT_UP FAKE_OUT UPROAR STOCKPILE SPIT_UP SWALLOW HEAT_WAVE HAIL TORMENT FLATTER WILL_O_WISP MEMENTO FACADE FOCUS_PUNCH SMELLING_SALT FOLLOW_ME NATURE_POWER CHARGE TAUNT HELPING_HAND TRICK ROLE_PLAY WISH ASSIST INGRAIN SUPERPOWER MAGIC_COAT RECYCLE REVENGE BRICK_BREAK YAWN KNOCK_OFF ENDEAVOR ERUPTION SKILL_SWAP IMPRISON REFRESH GRUDGE SNATCH SECRET_POWER DIVE ARM_THRUST CAMOUFLAGE TAIL_GLOW LUSTER_PURGE MIST_BALL FEATHER_DANCE TEETER_DANCE BLAZE_KICK MUD_SPORT ICE_BALL NEEDLE_ARM SLACK_OFF HYPER_VOICE POISON_FANG CRUSH_CLAW BLAST_BURN HYDRO_CANNON METEOR_MASH ASTONISH WEATHER_BALL AROMATHERAPY FAKE_TEARS AIR_CUTTER OVERHEAT ODOR_SLEUTH ROCK_TOMB SILVER_WIND METAL_SOUND GRASS_WHISTLE TICKLE COSMIC_POWER WATER_SPOUT SIGNAL_BEAM SHADOW_PUNCH EXTRASENSORY SKY_UPPERCUT SAND_TOMB SHEER_COLD MUDDY_WATER BULLET_SEED AERIAL_ACE ICICLE_SPEAR IRON_DEFENSE BLOCK HOWL DRAGON_CLAW FRENZY_PLANT BULK_UP BOUNCE MUD_SHOT POISON_TAIL COVET VOLT_TACKLE MAGICAL_LEAF WATER_SPORT CALM_MIND LEAF_BLADE DRAGON_DANCE ROCK_BLAST SHOCK_WAVE WATER_PULSE DOOM_DESIRE PSYCHO_BOOST`.split(
      ` `,
    ),
  U = 50660,
  W = 64172,
  de = [`none`, `wan`, `wan`, `wan`, `wat`, `screen`, `wba`],
  fe = [`head`, `lhand`, `rhand`, `centre`];
function pe(e) {
  let t = new DataView(e.buffer, e.byteOffset, e.byteLength);
  if (e.length < 83772)
    throw Error(`overlay 10: too short for the animation tables`);
  let n = [];
  for (let r = 0; r < 700; r++) {
    let i = W + r * 28,
      a = t.getUint32(i, !0),
      o = t.getUint32(i + 4, !0);
    if (a > 6 || o > 65535)
      throw Error(
        `overlay 10: effect ${r} has type ${a} file ${o}; not the NA layout`,
      );
    n.push({
      id: r,
      kind: de[a],
      member: a === 1 ? 0 : a === 2 ? 1 : o,
      palette: t.getUint32(i + 8, !0),
      animation: t.getInt32(i + 12, !0),
      sound: t.getInt32(i + 16, !0),
      screen: e[i + 24] !== 0,
      point: fe[e[i + 25]] ?? null,
      loop: e[i + 27] !== 0,
    });
  }
  let r = [];
  for (let n = 0; n < 563; n++) {
    let i = U + n * 24,
      a = [0, 2, 4, 6].map((e) => t.getUint16(i + e, !0));
    if (a.some((e) => e >= 700))
      throw Error(
        `overlay 10: move ${n} names effect ${Math.max(...a)}; not the NA layout`,
      );
    r.push({
      id: n,
      effects: a,
      flags: t.getUint32(i + 8, !0),
      speed: t.getUint32(i + 12, !0),
      userAnimation: e[i + 16],
      sound: t.getUint16(i + 18, !0),
    });
  }
  return { moves: r, effects: n };
}
function me(e, t) {
  let [n, r, i, a] = e.effects,
    o = (e) => (e > 0 && t[e]?.kind === `wan` ? e : null),
    s = e.speed > 0 ? o(a) : null,
    c = o(i) ?? (s ? null : o(a)),
    l = [i, s ? 0 : a].map(o).find((e) => e !== null && t[e].loop) ?? null,
    u = e.effects.find((e) => e > 0 && t[e]?.kind === `screen`) ?? null;
  return { cast: o(r) ?? o(n), travel: s, hit: c, linger: l, screen: u };
}
var G = (e) => e.toLowerCase().replace(/[^a-z0-9]/g, ``);
function K(e) {
  let t = new Map();
  return (
    e.forEach((e, n) => {
      let r = G(e);
      r && !t.has(r) && t.set(r, n);
    }),
    t
  );
}
function he(e) {
  let t = K(e),
    n = new Int16Array(H.length + 1).fill(-1);
  return (
    H.forEach((e, r) => {
      n[r + 1] = t.get(G(e)) ?? -1;
    }),
    n
  );
}
var q = (e, t) => e.getUint16(t, !0),
  J = (e, t) => e.getUint32(t, !0),
  Y = (e, t) => J(e, t) + J(e, t + 4) * 2 ** 32,
  X = async (e, t, n) => new DataView(await e.slice(t, n).arrayBuffer());
async function ge(e) {
  if (e.size < 22) return !1;
  let t = await X(e, 0, 4);
  return J(t, 0) === 67324752 || J(t, 0) === 101010256;
}
async function _e(e) {
  let t = await X(e, Math.max(0, e.size - 65557), e.size),
    n = -1;
  for (let e = t.byteLength - 22; e >= 0; e--)
    if (J(t, e) === 101010256) {
      n = e;
      break;
    }
  if (n < 0) throw Error(`not a zip archive (no end of central directory)`);
  let r = q(t, n + 10),
    i = J(t, n + 12),
    a = J(t, n + 16);
  if (r === 65535 || i === 4294967295 || a === 4294967295) {
    let o = n - 20;
    if (o < 0 || J(t, o) !== 117853008) throw Error(`zip64 locator missing`);
    let s = Y(t, o + 8),
      c = await X(e, s, s + 56);
    if (J(c, 0) !== 101075792) throw Error(`zip64 end record missing`);
    ((r = Y(c, 32)), (i = Y(c, 40)), (a = Y(c, 48)));
  }
  let o = await X(e, a, a + i),
    s = [];
  for (
    let e = 0, t = 0;
    t < r && e + 46 <= o.byteLength && J(o, e) === 33639248;
    t++
  ) {
    let t = q(o, e + 8),
      n = q(o, e + 10),
      r = q(o, e + 28),
      i = q(o, e + 30),
      a = q(o, e + 32),
      c = J(o, e + 20),
      l = J(o, e + 24),
      u = J(o, e + 42),
      d = new TextDecoder().decode(
        new Uint8Array(o.buffer, o.byteOffset + e + 46, r),
      );
    for (let t = e + 46 + r, n = t + i; t + 4 <= n;) {
      let e = q(o, t),
        n = q(o, t + 2);
      if (e === 1) {
        let e = t + 4;
        (l === 4294967295 && ((l = Y(o, e)), (e += 8)),
          c === 4294967295 && ((c = Y(o, e)), (e += 8)),
          u === 4294967295 && (u = Y(o, e)));
      }
      t += 4 + n;
    }
    (d.endsWith(`/`) ||
      s.push({
        name: d,
        method: n,
        compressed: c,
        size: l,
        offset: u,
        encrypted: !!(t & 1),
      }),
      (e += 46 + r + i + a));
  }
  return s;
}
var Z = (e) => !e.encrypted && (e.method === 0 || e.method === 8);
async function Q(e, t) {
  let n = await X(e, t.offset, t.offset + 30);
  if (J(n, 0) !== 67324752) throw Error(`${t.name}: bad local header`);
  return t.offset + 30 + q(n, 26) + q(n, 28);
}
async function $(e, t, n) {
  if (!Z(t))
    throw Error(
      `${t.name}: unsupported zip entry (method ${t.method}${t.encrypted ? `, encrypted` : ``})`,
    );
  let r = await Q(e, t),
    i = I(e, r, r + t.compressed, n);
  return t.method === 0
    ? i
    : i.pipeThrough(new DecompressionStream(`deflate-raw`));
}
async function ve(e, t) {
  if (t.method !== 0 || t.encrypted) return null;
  let n = await Q(e, t);
  return e.slice(n, n + t.size);
}
async function ye(e, t, n = 4096) {
  let r = (await $(e, t, 65536)).getReader(),
    i = new Uint8Array(n),
    a = 0;
  try {
    for (; a < n;) {
      let { done: e, value: t } = await r.read();
      if (e) break;
      let o = Math.min(t.length, n - a);
      (i.set(t.subarray(0, o), a), (a += o));
    }
  } finally {
    r.cancel().catch(() => {});
  }
  return i.subarray(0, a);
}
export {
  b as A,
  n as B,
  ce as C,
  v as D,
  O as E,
  ee as F,
  e as G,
  r as H,
  f as I,
  d as L,
  p as M,
  ne as N,
  y as O,
  m as P,
  u as R,
  ue as S,
  I as T,
  i as U,
  a as V,
  t as W,
  x as _,
  _e as a,
  L as b,
  U as c,
  G as d,
  pe as f,
  V as g,
  B as h,
  ge as i,
  g as j,
  re as k,
  he as l,
  H as m,
  ve as n,
  Z as o,
  K as p,
  $ as r,
  W as s,
  ye as t,
  me as u,
  oe as v,
  F as w,
  R as x,
  z as y,
  l as z,
};
