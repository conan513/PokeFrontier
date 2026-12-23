import{Cc as e}from"./server-regions.js";import{A as t,Ct as n,Dt as r,Et as i,G as a,H as o,J as s,M as c,N as l,Ot as u,P as d,Q as f,St as p,T as m,Tt as h,U as g,V as _,Y as v,_ as y,at as b,b as x,c as S,d as ee,dt as C,f as te,g as w,h as ne,i as re,j as ie,k as ae,lt as T,mt as oe,nt as se,ot as ce,q as E,rt as le,s as D,t as O,tt as ue,ut as de,v as fe,vt as pe,wt as me,x as k,z as he}from"./three.js";var ge=e=>Math.ceil(e/8)*8;function _e(e,t,n){let r=new Uint32Array(e.buffer,e.byteOffset,t*n),i=new Uint8Array(t*n),a=new Map([[0,0]]),o=[0],s=0;for(let e=0;e<r.length;e++){let t=r[e]>>>24?r[e]:0,n=a.get(t);n===void 0&&(o.length<256?(n=o.length,o.push(t)):(n=ve(o,t),s++),a.set(t,n)),i[e]=n}return{index:i,colors:Uint32Array.from(o),w:t,h:n,merged:s}}function ve(e,t){let n=1,r=1/0;for(let i=1;i<e.length;i++){let a=e[i],o=0;for(let e=0;e<32;e+=8){let n=(a>>>e&255)-(t>>>e&255);o+=n*n}o<r&&(r=o,n=i)}return n}var A=null;function ye(e){let t=e.width,n=e.height;(!A||A.width<t||A.height<n)&&(A=new OffscreenCanvas(Math.max(t,A?.width??0),Math.max(n,A?.height??0)));let r=A.getContext(`2d`,{willReadFrequently:!0});return r.clearRect(0,0,t,n),r.drawImage(e,0,0),r.getImageData(0,0,t,n).data}var be=class{renderer;tex;rows;free=[];next=0;row=new w(new Uint8Array(1024),256,1,se,n);at=new h;constructor(e,t=256){this.renderer=e,this.rows=t,this.tex=this.make(t),this.row.colorSpace=T,this.row.flipY=!1,this.row.generateMipmaps=!1}make(e){let t=new w(null,256,e,se,n);return t.colorSpace=T,t.magFilter=t.minFilter=E,t.generateMipmaps=!1,t.flipY=!1,t.image={data:null,width:256,height:e},t.source.dataReady=!1,t.needsUpdate=!0,this.renderer.initTexture(t),t}add(e){let t=this.free.pop();if(t===void 0){if(this.next>=this.rows){let e=this.tex;this.rows*=2,this.tex=this.make(this.rows),this.renderer.copyTextureToTexture(e,this.tex,null,this.at.set(0,0)),e.dispose()}t=this.next++}let n=this.row.image.data;return n.fill(0),n.set(new Uint8Array(e.buffer,e.byteOffset,e.length*4)),this.row.needsUpdate=!0,this.renderer.copyTextureToTexture(this.row,this.tex,null,this.at.set(0,t)),t}drop(e){e>=0&&this.free.push(e)}clear(){this.free.length=0,this.next=0}bytes(){return this.rows*256*4}dispose(){this.tex.dispose(),this.row.dispose()}};function xe(e,t,n){let r=Se(e,t,n,b),i=Se(e,t/8,n/8,le);return r.userData.ids=i,{tex:r,ids:i}}function Se(e,t,r,i){let a=new pe;return a.format=i,a.type=n,a.internalFormat=i===1028?`R8`:`RG8`,a.colorSpace=``,a.image={width:t,height:r},a.source.dataReady=!1,a.unpackAlignment=1,a.magFilter=a.minFilter=E,a.generateMipmaps=!1,a.flipY=!1,a.needsUpdate=!0,e.initTexture(a),a}var Ce=new h;function we(e,t,r,i,a,o){let s=new w(r.index,r.w,r.h,b,n);s.unpackAlignment=1,s.flipY=!1,s.colorSpace=``,s.needsUpdate=!0,e.copyTextureToTexture(s,t,null,Ce.set(i,a)),s.dispose();let c=t.userData.ids,l=Math.ceil(r.w/8),u=Math.ceil(r.h/8),d=new Uint8Array(l*u*2);for(let e=0;e<l*u;e++)d[e*2]=o&255,d[e*2+1]=o>>8;let f=new w(d,l,u,le,n);f.unpackAlignment=1,f.flipY=!1,f.colorSpace=``,f.needsUpdate=!0,e.copyTextureToTexture(f,c,null,Ce.set(i/8,a/8)),f.dispose()}var Te=`
  float uprightDepth(vec3 world, vec3 foot, float bias) {
    vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 f = vec3(-back.x, 0.0, -back.z);
    vec3 ray = world - cameraPosition;
    float fl = length(f), den = dot(ray, f) / max(fl, 1e-6);
    vec4 own = projectionMatrix * viewMatrix * vec4(world + normalize(cameraPosition - world) * bias, 1.0);
    if (fl < 1e-3 || den < 1e-3) return own.z / own.w; /* looking straight down: no heading to stand square to */
    f /= fl;
    float t = dot(foot - f * bias - cameraPosition, f) / den;
    vec4 b = projectionMatrix * viewMatrix * vec4(cameraPosition + ray * max(t, 0.0), 1.0);
    return clamp(b.z / b.w, -1.0, 1.0);
  }
`;function Ee(e,t){return 2+(Math.floor(t)&63)*2+Math.min(.999,Math.max(0,e))}var De=1.6,Oe=.7,ke=.95,Ae=.85,je={value:Array.from({length:16},()=>new h(1e6,1e6))},Me={value:new r(0,0,0,0)},Ne={value:Array.from({length:8},()=>new r(0,0,0,0))},Pe={value:new r(0,0,0,0)},j={map:{value:new w(new Uint8Array(1),1,1,b)},box:{value:new r(0,0,0,0)},fall:{value:new h(0,0)}},Fe=.3,Ie={value:new te(1,1,1)},Le={value:new r(0,0,0,0)},M={map:{value:N(new Uint8Array(2),1)},box:{value:new r(0,0,1,1)},info:{value:new r(0,0,0,0)},sun:{value:new r(0,0,0,4)},regions:{value:Array.from({length:5},()=>new r)},rects:{value:Array.from({length:5},()=>new r)},origins:{value:Array.from({length:5},()=>new h)}},Re={map:{value:new w(new Uint8Array(4),1,1)},box:{value:new r(0,0,1,0)}},ze=`pmp.liteShade`;function Be(e,t,n){return/adreno/i.test(e)||t&&n<=256&&!/mali|immortalis|powervr|xclipse/i.test(e)}var Ve=(()=>{try{if(typeof document>`u`)return!1;if(e.get(`pmp.liteShade`)===`1`)return!0;if(/Safari/.test(navigator.userAgent)&&!/Chrome|Chromium|Android/.test(navigator.userAgent))return!1;let t=document.createElement(`canvas`).getContext(`webgl2`),n=t?.getExtension(`WEBGL_debug_renderer_info`),r=t?String(t.getParameter(n?n.UNMASKED_RENDERER_WEBGL:t.RENDERER)):``,i=t?Number(t.getParameter(t.MAX_FRAGMENT_UNIFORM_VECTORS)):1/0;return t?.getExtension(`WEBGL_lose_context`)?.loseContext(),Be(r,/Android/.test(navigator.userAgent),i)}catch{return!1}})(),He=!Ve,Ue=`float roadShade(vec3 p) { return 0.0; }`,We=`float roadShade(vec3 p) {
    if (roadShadeBox.w <= 0.0) return 0.0;
    vec4 r = roadShadeAt(p.xz);
    if (r.b <= 0.0) return 0.0; /* no raised road in reach */
    float under = r.a > 0.0 && roadTop(r) - p.y > 1.2 ? 0.55 : 0.0, sun = 0.0; /* right under the deck: shade at any hour */
    for (int i = 1; i <= 16; i++) { /* the way up to the sun, a unit of height at a time: through a deck? */
      float t = float(i);
      vec4 d = roadShadeAt(p.xz + canopySun.xy * t);
      if (d.a > 0.0) { float top = roadTop(d); if (p.y + t >= top - 1.6 && p.y + t <= top + 0.1) { sun = 1.0; break; } }
    }
    return max(under, sun * canopySun.z);
  }`,Ge=`vec3 canopyLit(vec3 p) { return vec3(1.0); }`,Ke=`vec2 canopyUV(vec2 local, int slot) {
    if (slot < 0) return (local - canopyBox.xy) * canopyBox.zw;
    vec4 r = canopyRects[slot];
    /* Preserve CLAMP_TO_EDGE inside each packed map, including linear filtering at its outer texels. */
    return (r.xy + clamp((local - canopyOrigins[slot]) * canopyBox.z, vec2(0.5), r.zw - 0.5)) * canopyBox.xy;
  }
  vec3 canopyLit(vec3 p) {
    if (canopyInfo.w <= 0.0) return vec3(1.0);
    vec2 local = p.xz;
    int slot = -1;
    if (canopyInfo.x > 0.0) {
      for (int i = 0; i < 5; i++) {
        if (float(i) >= canopyInfo.x) break;
        vec4 region = canopyRegions[i];
        vec2 at = p.xz - region.xy;
        if (at.x >= 0.0 && at.y >= 0.0 && at.x < region.z && at.y < region.z) {
          slot = i; local = at; break;
        }
      }
      if (slot < 0) return vec3(1.0); /* a region with no forest map is not shaded by the adjacent region */
    }
    vec2 q = (floor(local * 12.0) + 0.5) / 12.0 + canopySun.xy * canopySun.w, t = canopyInfo.yy * vec2(0.8, 0.6) + q.yx * 0.35; /* in the trees' texels, where the sun came down past the leaves */
    q += (0.06 + 0.1 * canopyInfo.z) * vec2(sin(t.x), cos(t.y)); /* the leaves stir */
    vec2 s = vec2(texture2D(canopyMap, canopyUV(q + (vec2(canopyNoise(q * 0.4), canopyNoise(q * 0.4 + 19.3)) - 0.5) * 2.5 + (canopyHash(floor(local * 16.0)) - 0.5) * 0.6, slot)).r, texture2D(canopyMap, canopyUV(q, slot)).g); /* the cover's edge read at a point a noise pushes about, dithered by the texel, so the wood's shade frays out into the open; the clumps' shadows where they are */
    if (s.r + s.g <= 0.0) return vec3(1.0);
    float k = canopySun.z, e = mix(0.24, 0.06, k); /* the shadow's edge: crisp in full sun, softer as it sinks */
    float shadow = max(0.7 * smoothstep(0.28 - e, 0.28 + e, s.g), smoothstep(0.78 - e, 0.78 + e, s.g)); /* lighter under the higher crowns alone, deep under the lowest */
    vec2 d = canopyInfo.y * vec2(0.031, 0.019); /* drifting, slowly */
    shadow *= 1.0 - 0.8 * smoothstep(0.68, 0.76, canopyNoise(q * 1.9 + d * 2.3 + 11.7)); /* a spot of sun through the leaves */
    vec3 under = mix(vec3(1.0), mix(vec3(0.62, 0.73, 0.64), vec3(0.8, 0.88, 0.8), k), smoothstep(0.04, 0.85, s.r)); /* and the cover's own even shade, all there is without the sun (dusk, night, cloud) */
    return under * mix(vec3(1.0), vec3(0.4, 0.5, 0.44), shadow * k); /* a wood's own deep green shade, not a cool grey */
  }`;function qe(e){return e.split(We).join(Ue).split(Ke).join(Ge)}var Je=`
  uniform vec4 darkPool; uniform vec4 darkLights[8]; uniform vec3 worldGrade; uniform vec4 floorBox; uniform vec4 seaLight; uniform sampler2D chasmMap; uniform vec4 chasmBox; uniform vec2 chasmFall;
  /* caustics under the water's top (seaPool): two drifting webs of light, snapped to the ground's texels and in two flat steps */
  float causticWeb(vec2 q, float t) { vec2 a = q + vec2(sin(q.y * 0.9 + t * 0.7), sin(q.x * 0.8 - t * 0.6)) * 0.9; return abs(sin(a.x * 1.3 + t * 0.4) * sin(a.y * 1.3 - t * 0.3)); }
  float causticAt(vec3 p) {
    float under = seaLight.y - p.y;
    if (seaLight.x <= 0.0 || under < -0.2) return 0.0;
    vec2 q = floor(p.xz * 8.0) / 8.0;
    float web = (1.0 - smoothstep(0.0, 0.16, causticWeb(q * 1.7, seaLight.z))) + (1.0 - smoothstep(0.0, 0.12, causticWeb(q * 2.5 + 7.0, seaLight.z * 1.3)));
    float step2 = web > 1.2 ? 1.0 : web > 0.55 ? 0.5 : 0.0;
    return step2 * seaLight.x * exp(-max(0.0, under) * 0.08);
  }
  uniform sampler2D canopyMap; uniform vec4 canopyBox; uniform vec4 canopyInfo; uniform vec4 canopySun;
  uniform vec4 canopyRegions[5]; uniform vec4 canopyRects[5]; uniform vec2 canopyOrigins[5];
  uniform sampler2D roadShadeMap; uniform vec4 roadShadeBox;
  float canopyHash(vec2 i) { return fract(sin(dot(i, vec2(41.31, 289.73))) * 43758.5453); }
  float canopyNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(canopyHash(i), canopyHash(i + vec2(1.0, 0.0)), f.x), mix(canopyHash(i + vec2(0.0, 1.0)), canopyHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  /* the light in and beside a canopy (canopyPool): by day the leaves' shadow where the sun came down past them, at night an even shade under them */
  ${Ke}
  /* a raised road's shadow (roadShadePool): 0 in the open, up to 1 under a deck or where one stands between the point and the sun */
  vec4 roadShadeAt(vec2 q) { vec2 uv = (q - roadShadeBox.xy) * roadShadeBox.z; return uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ? vec4(0.0) : texture2D(roadShadeMap, uv); }
  float roadTop(vec4 r) { return (r.r * 255.0 * 256.0 + r.g * 255.0) / 256.0 - 64.0; }
  ${We}
  /* the colour a point is lit with; k is how much of the hour's grade it takes (1 the world, less for the bodies that stand in it, who still take most of the leaves' shadow; none for a glow) */
  vec3 darkAt(vec3 p, float k, vec2 canopyOffset) {
    if (floorBox.z > floorBox.x && (p.x < floorBox.x || p.z < floorBox.y || p.x > floorBox.z || p.z > floorBox.w)) return vec3(0.0); /* another floor of the building (floorBox) */
    vec3 grade = mix(vec3(1.0), worldGrade, k);
    if (k > 0.0) grade *= mix(vec3(1.0), canopyLit(p + vec3(canopyOffset.x, 0.0, canopyOffset.y)), min(1.0, k * 2.5));
    if (k > 0.0) grade *= mix(vec3(1.0), vec3(0.48, 0.53, 0.6), roadShade(p) * min(1.0, k * 2.5));
    if (seaLight.x > 0.0) grade *= 1.0 + vec3(4.4, 6.4, 6.0) * causticAt(p) * k * k; /* strong, as the deep bed's textures are dark; a body standing in it takes little (k under 1) */
    if (chasmBox.z > chasmBox.x && p.x > chasmBox.x && p.z > chasmBox.y && p.x < chasmBox.z && p.z < chasmBox.w) grade *= mix(vec3(1.0), vec3(0.16, 0.13, 0.11), texture2D(chasmMap, (p.xz - chasmBox.xy) / (chasmBox.zw - chasmBox.xy)).r * (1.0 - smoothstep(chasmFall.y, chasmFall.x, p.y))); /* down a canyon hole: dimmer the deeper */
    if (darkPool.w <= 0.0) return grade;
    float f = 1.0 - smoothstep(darkPool.z, darkPool.w, distance(p.xz, darkPool.xy));
    for (int i = 0; i < 8; i++) {
      vec4 l = darkLights[i];
      if (l.w > 0.0) f = max(f, l.w * (1.0 - smoothstep(l.z * 0.45, l.z, distance(p.xz, l.xy))));
    }
    return max(0.03, floor(f * 4.0 + 0.5) / 4.0) * grade;
  }
  vec3 darkAt(vec3 p, float k) { return darkAt(p, k, vec2(0.0)); }
  vec3 darkAt(vec3 p) { return darkAt(p, 1.0); }
`,Ye=Ve?qe(Je):Je,Xe={map:{value:N(new Uint8Array(1),1)},info:{value:new r(0,0,0,0)}};function N(e,t){let r=new w(e,t,t,b,n);return r.wrapS=r.wrapT=ce,r.magFilter=r.minFilter=he,r.generateMipmaps=!1,r.flipY=!1,r.unpackAlignment=1,r.needsUpdate=!0,r}var Ze=`
  uniform sampler2D wetMap; uniform vec4 wetInfo;
  float wetAt(vec2 xz) { return wetInfo.w > 0.0 ? texture2D(wetMap, xz * wetInfo.x).r : 0.0; }
  /* wet colour: two hard steps, darker and cooler, so pixel art keeps flat colours */
  vec3 wetTint(vec3 c, float w) { return c * (w > 0.6 ? vec3(0.74, 0.8, 0.92) : w > 0.3 ? vec3(0.86, 0.9, 0.97) : vec3(1.0)); }
`,Qe={map:{value:N(new Uint8Array(1),1)},info:{value:new r(0,0,0,0)}};function $e(e,t){let n=N(e,t);return n.wrapS=n.wrapT=ee,n}var et=`
  uniform sampler2D wildMap; uniform vec4 wildInfo;
  float wildHash(vec2 i) { return fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453); }
  float wildNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(wildHash(i), wildHash(i + vec2(1.0, 0.0)), f.x), mix(wildHash(i + vec2(0.0, 1.0)), wildHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  /* how deep in the wilds a point reads: the map read at a point two noises push about, so the bands' borders meander instead of
     following the map's smooth contours, plus a fine noise and a per-texel dither (the sprites' 16 a unit), so neighbouring bands
     work into each other over a few cells (designer, 2026-10-29: transitions "more gradual and natural feeling") */
  float wildAt(vec2 xz) {
    if (wildInfo.w <= 0.0) return 0.0;
    vec2 w = (vec2(wildNoise(xz * 0.11), wildNoise(xz * 0.11 + 37.1)) - 0.5) * 10.0 + (vec2(wildNoise(xz * 0.47 + 5.3), wildNoise(xz * 0.47 + 71.9)) - 0.5) * 3.0;
    float d = texture2D(wildMap, (xz + w) * wildInfo.x).r;
    return d + (wildNoise(xz * 0.8 + 3.1) - 0.5) * 0.14 + (wildHash(floor(xz * 16.0)) - 0.5) * 0.12;
  }
  /* four flat steps, each a little darker, greyer and cooler, so pixel art keeps flat colours and no one step jumps */
  vec3 wildTint(vec3 c, float d) {
    vec3 g = vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(0.84, 0.95, 0.92);
    return d > 0.72 ? mix(c, g, 0.45) * 0.8 : d > 0.54 ? mix(c, g, 0.33) * 0.85 : d > 0.36 ? mix(c, g, 0.22) * 0.9 : d > 0.18 ? mix(c, g, 0.1) * 0.95 : c;
  }
`,tt={level:{value:-1e4},cells:{value:null}},P={mix:{value:new r(0,0,0,0)},snow:{value:new r(0,0,0,0)},melt:{value:N(new Uint8Array(1),1)},ice:{value:$e(new Uint8Array(1),1)},warm:{value:$e(new Uint8Array(1),1)},warmBox:{value:new r(0,0,0,0)}},nt=`
  uniform vec4 seasonMix; uniform vec4 seasonSnow; uniform sampler2D seasonMelt; uniform sampler2D seasonIce; uniform sampler2D seasonWarm; uniform vec4 seasonWarmBox;
  /* how frozen the water is at (x, z), 0 to 1, soft between cells (seasonPool.ice) */
  float seasonIceAt(vec2 p) { vec2 n = vec2(textureSize(seasonIce, 0)); return n.x > 1.0 ? texture2D(seasonIce, p / n).r : 0.0; }
  /* how warm the ground is at (x, z) by a hot spring, 0 to 1, soft between cells (seasonPool.warm over its box; none outside it) */
  float seasonWarmAt(vec2 p) {
    vec2 q = (p - seasonWarmBox.xy) / max(seasonWarmBox.zw, vec2(1.0));
    float k = textureLod(seasonWarm, q, 0.0).r;
    return seasonWarmBox.z > 0.0 && q.x >= 0.0 && q.y >= 0.0 && q.x <= 1.0 && q.y <= 1.0 ? k : 0.0;
  }
  float seasonHash(vec2 q) { vec3 p = fract(vec3(q.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); } /* arithmetic, not sin of a large number: the same on every GPU and in the game's own copy (apps/web season.ts snowLies), so footprints fall where snow is drawn */
  float seasonNoise(vec2 q) { vec2 i = floor(q), f = q - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(seasonHash(i), seasonHash(i + vec2(1.0, 0.0)), f.x), mix(seasonHash(i + vec2(0.0, 1.0)), seasonHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  /* how much of a colour is leaf or grass: green standing over red and blue */
  float seasonLeafy(vec3 c) { return smoothstep(0.012, 0.08, c.g - max(c.r * 0.94, c.b)); }
  /*
   * A leaf or blade in the season's colours, by its own brightness so the art's shading stays: spring fresh and
   * light yellow-green, summer deep and lush, autumn gold, orange and red by the tree (\`id\`, one value per tree or patch;
   * a lawn goes straw and olive, \`tree\` 0), winter pale, grey and muted. Off the leaves the colour is kept, but winter
   * mutes it a little (flowers, fences and paths under a white sky).
   */
  vec3 seasonLeaf(vec3 c, float id, float tree) {
    float on = dot(seasonMix, vec4(1.0));
    if (on <= 0.0) return c;
    float k = seasonLeafy(c), L = dot(c, vec3(0.3, 0.59, 0.11)), h = fract(id * 7.31);
    vec3 spring = mix(c, vec3(L) * vec3(1.02, 1.3, 0.62) + vec3(0.02, 0.03, 0.0), 0.6);
    vec3 summer = c * vec3(0.84, 1.03, 0.78);
    vec3 fall = h < 0.38 ? vec3(1.62, 0.82, 0.26) : h < 0.72 ? vec3(1.48, 1.12, 0.3) : h < 0.9 ? vec3(1.5, 0.52, 0.3) : vec3(0.92, 1.18, 0.5);
    vec3 autumn = mix(mix(c, vec3(L) * vec3(1.28, 1.08, 0.56), 0.7), fall * (L * 1.2 + 0.05), tree); /* a lawn keeps a little of its green; the trees glow */
    vec3 winter = mix(vec3(L) * vec3(0.96, 1.0, 0.9) * 0.9, mix(c, vec3(L) * vec3(0.84, 0.96, 0.94), 0.5) * 1.04, tree); /* a lawn goes pale straw; the evergreens dull and cool */
    vec3 leaf = c * (1.0 - on) + spring * seasonMix.x + summer * seasonMix.y + autumn * seasonMix.z + winter * seasonMix.w;
    vec3 muted = mix(c, vec3(L) * vec3(0.94, 0.97, 1.04), 0.32 * seasonMix.w);
    return mix(muted, leaf, k);
  }
  /* the snow's colours, three flat steps and a rare glint, laid by texel (\`q\`), as the DS snow is drawn: \`lip\` the blue shade at a drift's edge */
  /* packed snow's tint, by how trodden it is (seasonSnowAt's \`packed\`, 0 to 1): footprints and a well-walked trail read as snow pressed down, not as bare earth. Passed, not kept in a global
     a function writes: some Android GPUs fail to link any shader that writes a global (the world drew nothing but sprites, 2026-11-20). */
  vec3 seasonPack(vec3 c, float trod) { return c * mix(vec3(1.0), vec3(0.76, 0.82, 0.92), trod); }
  vec3 seasonSnowTone(vec2 q, float lip, float trod) {
    float n = seasonNoise(q * 0.21) * 0.7 + seasonHash(floor(q)) * 0.3;
    vec3 c = lip > 0.5 ? vec3(0.72, 0.8, 0.93) : n < 0.36 ? vec3(0.84, 0.9, 0.98) : n < 0.8 ? vec3(0.93, 0.96, 1.0) : vec3(0.99, 1.0, 1.0);
    return seasonPack(seasonHash(floor(q) + 3.7) > 0.995 && trod < 0.2 ? vec3(1.0) : c, trod);
  }
  /*
   * How deep snow lies on a surface at world point \`p\` (x, z) that faces up by \`up\` (its normal's y), with \`bias\`
   * more or less (a road keeps less, the top of a leaf more): above 0 it is covered, and just above 0 is its lip. In
   * blobs by a slow noise, so it gathers and thins as real snow does; a steep face holds none; where fire melted it or
   * feet trod it (seasonMelt) it is gone, or packed down to a shaded trail (\`packed\`, 0 to 1: feet pack it down, never through to the ground).
   */
  /* the most feet melt (sim wetness.ts TREAD_CAP 150 of 255): below it snow is packed, above it a fire has melted it */
  const float TREAD_TOP = 0.6;
  float seasonSnowAt(vec2 p, float up, float bias, out float trod) {
    trod = 0.0;
    if (seasonSnow.x <= 0.0) return -1.0;
    float n = seasonNoise(p * 0.45) * 0.62 + seasonNoise(p * 1.7 + 3.1) * 0.38;
    float melt = seasonSnow.w > 0.0 ? texture2D(seasonMelt, (p + (vec2(seasonNoise(p * 1.3), seasonNoise(p * 1.3 + 7.7)) - 0.5) * 1.4) * seasonSnow.z).r : 0.0; /* its cells' edges wobbled into a thaw's ragged line */
    trod = smoothstep(0.03, 0.45, min(melt, TREAD_TOP)); /* trodden (up to the tread's cap): packed */
    return seasonSnow.x * 1.25 + bias - (1.0 - smoothstep(0.45, 0.9, up)) * 1.6 - n - max(0.0, melt - TREAD_TOP) * 4.2; /* melted past what feet can do (fire): gone */
  }
`,F=Ye+Ze+et+nt,rt=.34,it={value:Array.from({length:8},()=>new r(0,0,0,0))},I=`
  uniform vec4 craters[8];
  /* the ground at q of a crater's radius, in its depth: a bowl, a raised rim round it, level past that */
  float craterShape(float q) { float b = max(0.0, 1.0 - q * q), r = (q - 1.1) / 0.2; return 0.3 * exp(-r * r) - b * b; }
  /* every slot is read and weighed: a free slot (w 0) or one past 1.6 radii adds 0, so the loop has no continue or early exit */
  float craterAt(vec2 p) {
    float y = 0.0;
    for (int k = 0; k < 8; k++) {
      vec4 c = craters[k];
      float q = length(p - c.xy) / max(c.z, 0.001), on = (1.0 - step(c.w, 0.0)) * (1.0 - step(1.6, q));
      y += on * craterShape(q) * c.w * min(${rt.toFixed(2)}, 0.16 * c.z);
    }
    return y;
  }
`,at=`
  float snowCap(sampler2D map, vec2 uv, vec4 rect) {
    vec2 size = vec2(textureSize(map, 0)), up = dFdy(uv) * size; up = up / max(length(up), 1e-6) / size; /* one texel toward the top of the screen */
    if (seasonSnow.x <= 0.0) return 0.0;
    float own = dot(textureLod(map, uv, 0.0).rgb, vec3(0.3, 0.59, 0.11)), lo = own;
    for (int k = 1; k <= 5; k++) {
      vec2 q = uv + up * float(k);
      if (q.x < rect.x || q.y < rect.y || q.x > rect.z || q.y > rect.w) return float(k);
      vec4 t = textureLod(map, q, 0.0);
      if (t.a < 0.5) return float(k);
      float l = dot(t.rgb, vec3(0.3, 0.59, 0.11));
      if (l < own * 0.62 && l < lo - 0.06) return float(k) + 0.5; /* a clump's outline above: the snow lies under it (half a step: the clump's own top, a little less deep than a crown's) */
      lo = min(lo, l);
    }
    return 0.0;
  }
  /* a sprite's texel under the season: its leaves re-coloured (\`id\` the plant's), and in winter its top edge white, deeper the more snow lies */
  vec3 seasonSprite(vec3 c, float cap, float id, vec2 q) {
    vec3 s = seasonLeaf(c, id, 1.0);
    float L = dot(c, vec3(0.3, 0.59, 0.11));
    float deep = 1.0 + seasonSnow.x * 4.0 * (0.5 + 0.5 * seasonHash(vec2(floor(q.x * 0.5), id)));
    if (cap > 0.0 && L > 0.1 && cap <= deep) return seasonSnowTone(q, cap > deep - 1.0 && cap > 1.5 ? 1.0 : 0.0, 0.0) * (0.9 + 0.15 * L);
    return s;
  }
`,ot={value:0},st={value:null};function ct(e){e.uniforms.spriteHd=ot,e.uniforms.spriteHq=st}var L=`
  uniform float spriteHd;
  uniform sampler2D spriteHq;
  /* a sheet's texel and its colour at a uv: a paletted page (SPRITE_PALETTE, engine palette.ts) holds each texel's colour number, its id map the palette row of every PAL_CELL block */
  #ifdef SPRITE_PALETTE
    uniform sampler2D palIds; uniform sampler2D palette;
    vec4 spriteRead(sampler2D tex, ivec2 q) {
      q = clamp(q, ivec2(0), textureSize(tex, 0) - 1);
      vec2 id = texelFetch(palIds, q / 8, 0).rg;
      return texelFetch(palette, ivec2(int(texelFetch(tex, q, 0).r * 255.0 + 0.5), int(id.r * 255.0 + 0.5) + 256 * int(id.g * 255.0 + 0.5)), 0);
    }
    vec4 spriteAt(sampler2D tex, vec2 uv) { return spriteRead(tex, ivec2(floor(uv * vec2(textureSize(tex, 0))))); }
  #else
    vec4 spriteRead(sampler2D tex, ivec2 q) { return texelFetch(tex, q, 0); }
    vec4 spriteAt(sampler2D tex, vec2 uv) { return texture2D(tex, uv); }
  #endif
  /* a texel of the frame (clamped to it), premultiplied */
  vec4 spriteTexel(sampler2D tex, ivec2 q, ivec2 lo, ivec2 hi) {
    vec4 c = spriteRead(tex, clamp(q, lo, hi));
    #ifdef SPRITE_SOFT_ALPHA
      return c.a < 0.02 ? vec4(0.0) : vec4(c.rgb * c.a, c.a); /* art blended at its own alpha (a soft shadow, a glow) keeps it */
    #else
      return c.a < 0.5 ? vec4(0.0) : vec4(c.rgb, 1.0);
    #endif
  }
  /* xBR's luma (clear texels far below black, so an outline against nothing is an edge) and its distances */
  float hdLuma(vec4 c) { return dot(c.rgb, vec3(14.352, 28.176, 5.472)) - 96.0 * (1.0 - c.a); }
  vec4 hdWd(vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, vec4 f, vec4 g, vec4 h) { return abs(a - b) + abs(a - c) + abs(d - e) + abs(d - f) + 4.0 * abs(g - h); }
  vec4 hdEq(vec4 a, vec4 b) { return step(abs(a - b), vec4(15.0)); }
  vec4 hdNe(vec4 a, vec4 b) { return step(vec4(0.001), abs(a - b)); }
  float hdCdf(vec4 a, vec4 b) { vec4 d = abs(a - b); return d.r + d.g + d.b + d.a; }
  vec4 spriteXbr(sampler2D tex, ivec2 t, vec2 fp, vec2 w, ivec2 lo, ivec2 hi) {
    #define HDT(x, y) spriteTexel(tex, t + ivec2(x, y), lo, hi)
    vec4 A1 = HDT(-1, -2), B1 = HDT(0, -2), C1 = HDT(1, -2);
    vec4 A0 = HDT(-2, -1), A = HDT(-1, -1), B = HDT(0, -1), C = HDT(1, -1), C4 = HDT(2, -1);
    vec4 D0 = HDT(-2, 0), D = HDT(-1, 0), E = HDT(0, 0), F = HDT(1, 0), F4 = HDT(2, 0);
    vec4 G0 = HDT(-2, 1), G = HDT(-1, 1), H = HDT(0, 1), I = HDT(1, 1), I4 = HDT(2, 1);
    vec4 G5 = HDT(-1, 2), H5 = HDT(0, 2), I5 = HDT(1, 2);
    #undef HDT
    /* the four corners at once (x: bottom-right, then turning: top-right, top-left, bottom-left) */
    vec4 b = vec4(hdLuma(B), hdLuma(D), hdLuma(H), hdLuma(F)), c = vec4(hdLuma(C), hdLuma(A), hdLuma(G), hdLuma(I));
    vec4 d = b.yzwx, e = vec4(hdLuma(E)), f = b.wxyz, g = c.zwxy, h = b.zwxy, i = c.wxyz;
    vec4 i4 = vec4(hdLuma(I4), hdLuma(C1), hdLuma(A0), hdLuma(G5)), i5 = vec4(hdLuma(I5), hdLuma(C4), hdLuma(A1), hdLuma(G0));
    vec4 h5 = vec4(hdLuma(H5), hdLuma(F4), hdLuma(B1), hdLuma(D0)), f4 = h5.yzwx;
    const vec4 Ao = vec4(1.0, -1.0, -1.0, 1.0), Bo = vec4(1.0, 1.0, -1.0, -1.0), Co = vec4(1.5, 0.5, -0.5, 0.5);
    const vec4 Bx = vec4(0.5, 2.0, -0.5, -2.0), Cx = vec4(1.0, 1.0, -0.5, 0.0);
    const vec4 By = vec4(2.0, 0.5, -2.0, -0.5), Cy = vec4(2.0, 0.0, -1.0, 0.5);
    vec4 fx = Ao * fp.y + Bo * fp.x, fxl = Ao * fp.y + Bx * fp.x, fxu = Ao * fp.y + By * fp.x;
    /* each cut line fades over one screen pixel: half its change across a screen pixel either side */
    vec4 d45 = max(0.5 * (abs(Ao) * w.y + abs(Bo) * w.x), 1e-4), dl = max(0.5 * (abs(Ao) * w.y + abs(Bx) * w.x), 1e-4), du = max(0.5 * (abs(Ao) * w.y + abs(By) * w.x), 1e-4);
    vec4 fx45i = clamp((fx + d45 - Co - 0.25) / (2.0 * d45), 0.0, 1.0);
    vec4 fx45 = clamp((fx + d45 - Co) / (2.0 * d45), 0.0, 1.0);
    vec4 fx30 = clamp((fxl + dl - Cx) / (2.0 * dl), 0.0, 1.0);
    vec4 fx60 = clamp((fxu + du - Cy) / (2.0 * du), 0.0, 1.0);
    vec4 lv0 = hdNe(e, f) * hdNe(e, h);
    vec4 lv1 = lv0 * clamp((1.0 - hdEq(f, b)) * (1.0 - hdEq(h, d)) + hdEq(e, i) * (1.0 - hdEq(f, i4)) * (1.0 - hdEq(h, i5)) + hdEq(e, g) + hdEq(e, c), 0.0, 1.0);
    vec4 lv2l = hdNe(e, g) * hdNe(d, g), lv2u = hdNe(e, c) * hdNe(b, c);
    vec4 wd1 = hdWd(e, c, g, i, h5, f4, h, f), wd2 = hdWd(h, d, i5, f, i4, b, e, i);
    vec4 edri = step(wd1, wd2) * lv0, edr = (1.0 - step(wd2, wd1)) * lv1;
    vec4 dfg = abs(f - g), dhc = abs(h - c);
    vec4 edrl = step(2.0 * dfg, dhc) * lv2l * edr, edru = step(2.0 * dhc, dfg) * lv2u * edr;
    vec4 px = step(abs(e - f), abs(e - h));
    vec4 m = max(max(fx30 * edrl, fx60 * edru), max(fx45 * edr, fx45i * edri));
    vec4 r1 = mix(E, mix(H, F, px.x), m.x); r1 = mix(r1, mix(B, D, px.z), m.z);
    vec4 r2 = mix(E, mix(F, B, px.y), m.y); r2 = mix(r2, mix(D, H, px.w), m.w);
    return mix(r1, r2, step(hdCdf(E, r1), hdCdf(E, r2)));
  }
  /* hq4x: the case of texel t (its 8 neighbours against it, the 4 side pairs against each other, in YUV) */
  vec3 hdYuv(vec4 c) { return c.a < 0.5 ? vec3(-1000.0) : mat3(0.299, -0.169, 0.5, 0.587, -0.331, -0.419, 0.114, 0.5, -0.081) * (c.rgb / c.a) * 255.0; }
  float hdDiff(vec3 a, vec3 b) { vec3 d = abs(a - b); return d.x > 48.0 || d.y > 7.0 || d.z > 6.0 ? 1.0 : 0.0; }
  /* the 3×3's blend weights for cell (cx, cy) of the 4×4: A B C D | F G H I (E takes the rest) */
  void hdHqCell(int k, ivec2 cell, out vec4 w0, out vec4 w1) {
    ivec2 at = ivec2((k & 15) * 32 + (cell.y * 4 + cell.x) * 2, k >> 4);
    w0 = texelFetch(spriteHq, at, 0); w1 = texelFetch(spriteHq, at + ivec2(1, 0), 0);
  }
  vec4 spriteHqx(sampler2D tex, ivec2 t, vec2 fp, vec2 w, ivec2 lo, ivec2 hi) {
    vec4 n[9];
    vec3 y[9];
    for (int j = 0; j < 9; j++) { n[j] = spriteTexel(tex, t + ivec2(j % 3 - 1, j / 3 - 1), lo, hi); y[j] = hdYuv(n[j]); }
    float k = hdDiff(y[0], y[4]) + 2.0 * hdDiff(y[1], y[4]) + 4.0 * hdDiff(y[2], y[4]) + 8.0 * hdDiff(y[3], y[4])
      + 16.0 * hdDiff(y[5], y[4]) + 32.0 * hdDiff(y[6], y[4]) + 64.0 * hdDiff(y[7], y[4]) + 128.0 * hdDiff(y[8], y[4])
      + 256.0 * hdDiff(y[1], y[5]) + 512.0 * hdDiff(y[5], y[7]) + 1024.0 * hdDiff(y[7], y[3]) + 2048.0 * hdDiff(y[3], y[1]);
    int ki = int(k + 0.5);
    /* the fragment's cell, and how far into the next cell its screen pixel reaches (cells inside this texel only) */
    vec2 q = fp * 4.0, gq = fract(q);
    ivec2 cell = clamp(ivec2(floor(q)), ivec2(0), ivec2(3));
    vec2 dd = min(gq, 1.0 - gq) / max(w * 4.0, vec2(1e-5));
    ivec2 nx = ivec2(gq.x < 0.5 ? -1 : 1, gq.y < 0.5 ? -1 : 1), other = cell + nx;
    vec2 a = vec2(other.x >= 0 && other.x <= 3 ? max(0.5 - dd.x, 0.0) : 0.0, other.y >= 0 && other.y <= 3 ? max(0.5 - dd.y, 0.0) : 0.0);
    other = clamp(other, ivec2(0), ivec2(3));
    vec4 p0, p1, x0, x1, y0, y1, z0, z1;
    hdHqCell(ki, cell, p0, p1);
    hdHqCell(ki, ivec2(other.x, cell.y), x0, x1);
    hdHqCell(ki, ivec2(cell.x, other.y), y0, y1);
    hdHqCell(ki, other, z0, z1);
    vec4 w0 = mix(mix(p0, x0, a.x), mix(y0, z0, a.x), a.y), w1 = mix(mix(p1, x1, a.x), mix(y1, z1, a.x), a.y);
    float we = max(1.0 - dot(w0, vec4(1.0)) - dot(w1, vec4(1.0)), 0.0);
    return w0.x * n[0] + w0.y * n[1] + w0.z * n[2] + w0.w * n[3] + we * n[4] + w1.x * n[5] + w1.y * n[6] + w1.z * n[7] + w1.w * n[8];
  }
  /* the sheet's colour at a fragment, in the HD look (spriteHd 1 xBR, 2 hq4x), straight alpha */
  vec4 spriteSample(sampler2D tex, vec2 uv, vec4 rect) {
    vec2 size = vec2(textureSize(tex, 0));
    ivec2 lo = ivec2(floor(rect.xy * size + 0.5)), hi = ivec2(floor(rect.zw * size + 0.5)) - ivec2(1);
    vec2 p = uv * size, w = max(fwidth(p), vec2(1e-5));
    ivec2 t = ivec2(floor(p));
    vec2 fp = p - vec2(t);
    vec4 c = spriteHd > 1.5 ? spriteHqx(tex, t, fp, w, lo, hi) : spriteXbr(tex, t, fp, w, lo, hi);
    return c.a > 1e-4 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
  }
`,lt=`
  float lookA(vec2 p) { return p.x >= vRect.x && p.x < vRect.z && p.y >= vRect.y && p.y < vRect.w ? spriteAt(map, p).a : 0.0; }
  /*
   * A titan (BillboardBatch ghost -2), as the later games' alpha Pokemon: its own colours nudged warm (TITAN_WARM, the
   * share of the shift kept; luminance held, so shiny and species colours still read) and a soft red glow along the inside
   * of its silhouette (TITAN_RIM, 1 and 2 texels deep) breathing slowly. Four alpha taps per radius, no extra pass.
   * Returns the light it gives off.
   */
  vec3 titanLook(inout vec3 col, vec2 uv, float up) {
    const float TITAN_WARM = 0.3, TITAN_RIM = 0.5;
    float t = wind.z, Y = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 warm = clamp(col * vec3(1.1, 0.93, 0.88), 0.0, 1.0);
    col = mix(col, warm * (Y / max(dot(warm, vec3(0.299, 0.587, 0.114)), 0.02)), TITAN_WARM);
    vec2 st = atlasTexel * (spriteHd > 0.5 ? 2.0 : 1.0), dx = vec2(st.x, 0.0), dy = vec2(0.0, st.y);
    float in1 = lookA(uv - dx) * lookA(uv + dx) * lookA(uv - dy) * lookA(uv + dy);
    float in2 = in1 * lookA(uv - 2.0 * dx) * lookA(uv + 2.0 * dx) * lookA(uv - 2.0 * dy) * lookA(uv + 2.0 * dy);
    float rim = (1.0 - in1) * 0.65 + (in1 - in2) * 0.35;
    return vec3(1.0, 0.16, 0.08) * rim * TITAN_RIM * (0.8 + 0.2 * sin(t * 1.8));
  }
  float lookHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  /*
   * A shiny one (BillboardBatch ghost bit 4): its own colours a touch richer, a warm gold sheen sweeping over it now and
   * then, and a few glints twinkling on its bright pixels. Subtle: its shiny colours stay its look. Returns light to add.
   */
  vec3 shinyLook(vec3 col, vec3 art, vec2 tx, float t) {
    const float RICH = 0.18, SWEEP_S = 3.5;
    float Y = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 rich = (col - Y) * RICH;
    float s = fract((tx.x * 0.7 + tx.y) * 0.02 - t / SWEEP_S), band = smoothstep(0.0, 0.025, s) * (1.0 - smoothstep(0.025, 0.08, s));
    float lit = smoothstep(0.35, 0.7, dot(art, vec3(0.333)));
    float h = lookHash(tx), tw = pow(max(0.0, sin(t * 2.2 + h * 70.0)), 30.0) * step(0.93, h) * lit;
    return rich + vec3(1.0, 0.86, 0.45) * (band * (0.3 + 0.2 * lit)) + vec3(1.0, 0.97, 0.8) * tw * 0.9;
  }
  /* smooth value noise, and a 4×4 ordered dither threshold (0–15/16) for soft fades on a sprite that is either drawn or not */
  float lookNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lookHash(i), lookHash(i + vec2(1.0, 0.0)), f.x), mix(lookHash(i + vec2(0.0, 1.0)), lookHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float lookBayer2(vec2 p) { p = mod(p, 2.0); return p.x < 0.5 ? (p.y < 0.5 ? 0.0 : 3.0) : (p.y < 0.5 ? 2.0 : 1.0); }
  float lookBayer(vec2 p) { p = floor(p); return (4.0 * lookBayer2(p) + lookBayer2(floor(p / 2.0))) / 16.0; }
  /* a glint on art pixel p: now and then, briefly, on a few pixels */
  float lookGlint(vec2 p, float t, float rare) { float h = lookHash(p); return step(rare, h) * pow(max(0.0, sin(t * 3.3 + h * 80.0)), 14.0); }
  /* a star: the glint's pixel and a cross of its four neighbours, fainter */
  float lookStar(vec2 p, float t, float rare) { return lookGlint(p, t, rare) + 0.45 * max(max(lookGlint(p + vec2(1.0, 0.0), t, rare), lookGlint(p - vec2(1.0, 0.0), t, rare)), max(lookGlint(p + vec2(0.0, 1.0), t, rare), lookGlint(p - vec2(0.0, 1.0), t, rare))); }
  /*
   * A mirage (BillboardBatch ghost bit 8: the Universe Spire's legendaries, sim mirage.ts), an illusion made of light.
   * Its rows waver whole texels like heat haze (mirageHaze, before the sprite is read); its body is see-through (an
   * ordered dither that breathes) inside an outline kept solid; its colours go pale and cool, split a texel red to one side
   * and blue to the other; a soft rainbow runs round its edge and a pale sweep climbs it. Six taps, one branch, no pass.
   */
  vec2 mirageHaze(vec2 uv) {
    vec2 st = atlasTexel * (spriteHd > 0.5 ? 2.0 : 1.0);
    float y = (uv.y - vRect.y) / max(vRect.w - vRect.y, 1e-6), t = wind.z;
    float w = floor(sin(y * 23.0 - t * 4.2) * 1.1 + sin(y * 7.0 + t * 1.3) * 0.7 + 0.5); /* two slow waves: rows drift a texel or two, never smear */
    vec2 at = uv + vec2(w * st.x, 0.0);
    return at.x >= vRect.x && at.x < vRect.z ? at : uv; /* never into the next frame of the atlas */
  }
  vec3 mirageLook(inout vec3 col, vec2 uv, float up) {
    float t = wind.z;
    vec2 st = atlasTexel * (spriteHd > 0.5 ? 2.0 : 1.0), dx = vec2(st.x, 0.0), dy = vec2(0.0, st.y);
    float rim = 1.0 - lookA(uv - dx) * lookA(uv + dx) * lookA(uv - dy) * lookA(uv + dy);
    vec2 lp = (uv - vRect.xy) / max(vRect.zw - vRect.xy, vec2(1e-6));
    if (up < 0.0) lp.y = 1.0 - lp.y;
    if (rim < 0.5 && 0.6 + 0.14 * sin(t * 1.7 + lp.y * 5.0) < lookBayer(gl_FragCoord.xy)) discard; /* see-through, its outline whole */
    vec4 cl = spriteAt(map, uv - dx), cr = spriteAt(map, uv + dx);
    col.r = mix(col.r, cl.r * vTintGhost.r, step(0.5, cl.a) * 0.6); col.b = mix(col.b, cr.b * vTintGhost.b, step(0.5, cr.a) * 0.6); /* a chromatic split */
    float Y = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(Y) * vec3(0.86, 0.92, 1.12) + 0.1, 0.35); /* pale and cool */
    vec3 hue = 0.5 + 0.5 * cos(6.2832 * (lp.y * 0.9 + lp.x * 0.3 - t * 0.22 + vec3(0.0, 0.33, 0.67)));
    float b = fract(lp.y * 0.8 - lp.x * 0.25 - t * 0.35), sweep = smoothstep(0.0, 0.04, b) * (1.0 - smoothstep(0.04, 0.14, b));
    return hue * rim * 0.75 + mix(vec3(0.82, 0.9, 1.0), hue, 0.5) * sweep * 0.35;
  }
  /* Dragon Dance (look 20): the body's rows waver whole texels as it dances (the game's AnimTask_DragonDanceWaver: 3 px, a wave every 32 rows), stilled at its faint strength. Before the sprite is read. */
  vec2 danceWaver(vec2 uv, float s) {
    vec2 st = atlasTexel * (spriteHd > 0.5 ? 2.0 : 1.0);
    float rows = (uv.y - vRect.y) / st.y, amp = 3.0 * smoothstep(0.42, 0.7, s) * (1.0 - smoothstep(0.85, 1.0, s));
    vec2 at = uv + vec2(floor(sin(rows * 0.196 - wind.z * 13.0) * amp + 0.5) * st.x, 0.0);
    return at.x >= vRect.x && at.x < vRect.z ? at : uv;
  }
  /* A condition's colour laid over the body's own: the body's colours are multiplied by the tone, never swapped for a grey-scale one, so a shiny's hue (its whole look) shows through every condition, the same as a plain one's does. */
  vec3 washKeep(vec3 col, vec3 tone, float k) { return col * mix(vec3(1.0), tone, clamp(k, 0.0, 1.0)); }
  vec3 bodyLook(inout vec3 col, vec2 uv, float v, float up) {
    float kind = floor(v), s = v - kind, t = wind.z;
    vec2 st = atlasTexel * (spriteHd > 0.5 ? 2.0 : 1.0), rx = vec2(st.x * vFeet.w, 0.0), uy = vec2(0.0, st.y * up);
    float rimL = 1.0 - lookA(uv - rx) * lookA(uv + uy), rimD = 1.0 - lookA(uv + rx) * lookA(uv - uy), rim = max(rimL, rimD); /* on its upper-left edge (the light's side), on its lower-right */
    vec2 lp = (uv - vRect.xy) / max(vRect.zw - vRect.xy, vec2(1e-6));
    if (vFeet.w < 0.0) lp.x = 1.0 - lp.x;
    if (up < 0.0) lp.y = 1.0 - lp.y; /* across the picture from its left, up it from its bottom, as seen */
    float l = dot(col, vec3(0.3, 0.55, 0.15));
    vec2 tx = floor(uv / st);
    if (kind > 19.5) { /* Dragon Dance: a blue-violet aura two pixels deep, bands of it climbing the body, white as it surges */
      float rim2 = 1.0 - lookA(uv - 2.0 * rx) * lookA(uv + 2.0 * uy) * lookA(uv + 2.0 * rx) * lookA(uv - 2.0 * uy);
      float band = smoothstep(0.7, 1.0, 0.5 + 0.5 * sin(lp.y * 15.0 - t * 9.0 + lp.x * 4.0)), surge = smoothstep(0.72, 1.0, s);
      vec3 hue = mix(vec3(0.3, 0.45, 1.0), vec3(0.62, 0.3, 1.0), 0.5 + 0.5 * sin(lp.y * 6.0 - t * 3.0));
      col = mix(mix(col, col * vec3(0.8, 0.84, 1.22), s * 0.6), vec3(0.9, 0.93, 1.0), surge * 0.55);
      return hue * s * (0.1 + 0.65 * rim + 0.35 * rim2 + 0.3 * band) + vec3(0.7, 0.75, 1.0) * surge * 0.3;
    }
    if (kind > 18.5 && kind < 19.5) { /* recalled: see-through light, melting into the beam that pulls it in */
      float a = clamp(s / 0.25, 0.0, 1.0), dz = clamp((s - 0.25) / 0.75, 0.0, 1.0);
      float r = length((lp - vec2(0.5, 0.45)) * vec2(1.0, 1.1)); /* from its middle, where the beam holds it */
      float front = r * 0.9 + lookNoise(lp * 4.0 + vec2(0.0, -t * 2.5)) * 0.2, cut = 0.98 - dz * 1.05;
      float keep = dz > 0.0 ? smoothstep(cut + 0.02, cut - 0.24, front) : 1.0; /* melting in from its edges, softly */
      float edge = 4.0 * keep * (1.0 - keep);
      if (mix(1.0, 0.62, a) * keep < lookBayer(gl_FragCoord.xy) + 0.03) discard; /* translucent, its fading edge as soft as dithering can make it */
      vec3 ball = vFlashCol.rgb; bool own = min(ball.r, min(ball.g, ball.b)) > 0.999; /* its ball's light (the flash colour, apps/web beam-look.ts); white: a Poké Ball's */
      vec3 tone = own ? mix(vec3(1.0, 0.42, 0.36), vec3(1.0, 0.5, 0.62), dz) : mix(ball * 0.85, mix(ball, vec3(1.0), 0.3), dz), hot = own ? vec3(1.0, 0.89, 0.91) : mix(ball, vec3(1.0), 0.85); /* the struck salmon turning to the beam's own pink, or its ball's colours */
      vec3 beam = mix(tone, hot, clamp((1.0 - r * 1.6) * 0.6 + edge * 0.6 + dz * 0.3 * (1.0 - r), 0.0, 1.0));
      beam = mix(beam, own ? vec3(0.78, 0.14, 0.16) : ball * 0.55, rim * 0.55 * (1.0 - dz)); /* a darker outline, gone as it becomes the beam */
      col = mix(col, beam * mix(0.72 + 0.28 * l, 1.0, dz), a); /* its own lines faintly kept, then gone */
      return beam * a * (0.25 + 0.5 * edge + 0.3 * dz);
    }
    if (kind > 18.5 - 1.0 && kind < 18.5) { /* a Poké Doll: soft felt, a fine weave, and a line of pale stitches round its edge */
      col = (mix(vec3(l), col, 0.74) * 0.86 + 0.13) * (0.94 + 0.06 * mod(tx.x + tx.y, 2.0));
      return vec3(1.0, 0.97, 0.9) * rim * step(1.0, mod(tx.x + tx.y, 3.0)) * 0.3;
    }
    if (kind < 1.5) { /* gloss */
      vec3 deep = clamp(mix(vec3(l), col, 1.5) * (0.78 + 0.2 * l), 0.0, 1.0);
      col = mix(col, deep, min(1.0, s * 1.6));
      float b = fract(lp.x * 0.6 + lp.y * 0.8 - t * 0.85), streak = smoothstep(0.0, 0.05, b) * (1.0 - smoothstep(0.05, 0.13, b));
      float spec = smoothstep(0.45, 0.8, l);
      return vec3(1.0, 0.98, 0.92) * s * (spec * 0.32 + streak * 0.42 + rimL * 0.5) + vec3(1.0) * lookStar(tx, t, 0.975) * smoothstep(0.05, 0.4, s) * (0.4 + spec);
    }
    if (kind < 2.5) { /* metal: chrome */
      float e = clamp(l * 0.6 + lp.y * 0.5 + 0.12, 0.0, 1.0); /* lit from above: brighter up the body, a dark picture too */
      vec3 steel = mix(vec3(0.2, 0.22, 0.27), vec3(0.86, 0.9, 0.95), smoothstep(0.25, 0.95, e));
      steel *= 1.0 - 0.38 * (1.0 - smoothstep(0.0, 0.05, abs(e - 0.5))); /* the dark horizon line a polished surface mirrors */
      steel *= mix(vec3(1.0), col / max(l, 0.08), 0.3); /* a hint of its own hue */
      col = mix(col, clamp(steel, 0.0, 1.0), min(1.0, s * 1.15) * 0.8);
      float b = fract(lp.x * 0.9 + lp.y * 0.5 - t * 1.1), sheen = smoothstep(0.0, 0.025, b) * (1.0 - smoothstep(0.025, 0.07, b));
      float spec = smoothstep(0.82, 0.9, e);
      return vec3(0.92, 0.96, 1.0) * s * (sheen * 0.75 + spec * 0.45 + rimL * 0.55) + vec3(1.0) * lookStar(tx, t * 1.3, 0.98) * smoothstep(0.05, 0.4, s) * 0.9;
    }
    if (kind < 3.5) { /* liquid */
      float w = floor(sin(lp.y * 26.0 - t * 7.0) * (0.6 + 1.6 * s) + 0.5); /* rows shifted whole pixels by the ripple */
      vec2 at = uv + vec2(w * st.x, 0.0);
      if (lookA(at) > 0.5) col = mix(col, spriteAt(map, at).rgb * vTintGhost.rgb, 0.85);
      l = dot(col, vec3(0.3, 0.55, 0.15));
      col = mix(col, vec3(0.5, 0.36, 0.9) * (0.45 + 0.9 * l) + col * 0.15, min(1.0, s * 1.2) * 0.72);
      if (s > 0.45 && mod(gl_FragCoord.x + gl_FragCoord.y, 2.0) < 1.0 && rim < 0.5) discard; /* see-through while it is strong, its outline kept */
      float wave = smoothstep(0.85, 1.0, sin(lp.y * 26.0 - t * 7.0 + lp.x * 3.0));
      return vec3(0.85, 0.85, 1.0) * s * (wave * 0.35 + rimL * 0.45 + smoothstep(0.55, 0.85, l) * 0.25);
    }
    if (kind < 4.5) { /* warm glow, pulsing */
      float p = 0.55 + 0.45 * sin(t * 13.0);
      col = mix(col, min(vec3(1.0), col * 1.12 + 0.06), s * 0.6);
      return vec3(1.0, 0.86, 0.55) * s * p * (0.22 + 0.55 * rim);
    }
    if (kind < 5.5) { /* cool shimmer */
      float sh = 0.5 + 0.5 * sin(lp.y * 24.0 - t * 6.5 + lp.x * 5.0);
      col = mix(col, vec3(l) * vec3(0.72, 0.88, 1.12) + col * 0.3, s * 0.55);
      return vec3(0.55, 0.78, 1.0) * s * (0.12 + 0.2 * sh * sh + 0.45 * rim);
    }
    if (kind < 6.5) { /* a red aura on its edges, two pixels deep */
      float rim2 = 1.0 - lookA(uv - 2.0 * rx) * lookA(uv + 2.0 * uy) * lookA(uv + 2.0 * rx) * lookA(uv - 2.0 * uy);
      float f = 0.8 + 0.2 * sin(t * 21.0 + lp.y * 9.0);
      col = mix(col, col * vec3(1.15, 0.82, 0.76), s * 0.55);
      return vec3(1.0, 0.3, 0.16) * s * f * (0.1 + 0.6 * rim + 0.3 * rim2);
    }
    if (kind < 7.5) return vec3(1.0) * s * (0.55 + 0.4 * rim); /* shrink: a white flash */
    if (kind < 8.5) { /* burning */
      float tongue = smoothstep(0.5, 1.0, 0.5 + 0.5 * sin(lp.x * 17.0 + t * 8.0 + sin(lp.y * 6.0 - t * 7.0) * 2.2)) * clamp(1.15 - lp.y, 0.0, 1.0);
      float ember = step(0.982, lookHash(vec2(tx.x, floor(tx.y * 0.5 + t * 16.0))));
      col = mix(col, col * vec3(1.1, 0.6, 0.4), min(1.0, s * 1.2));
      return mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.8, 0.25), tongue) * s * (tongue * 0.95 + rim * 0.8) + vec3(1.0, 0.72, 0.2) * ember * min(1.0, s * 1.6);
    }
    if (kind < 9.5) { /* poisoned */
      vec2 cell = floor(tx / 4.0); float h = lookHash(cell), bub = pow(max(0.0, sin(t * (1.6 + h * 2.0) + h * 40.0)), 10.0) * step(0.62, h);
      col = washKeep(col, vec3(0.78, 0.55, 1.1), min(1.0, s * 1.2)) + vec3(0.06, 0.0, 0.09) * min(1.0, s * 1.2);
      return vec3(0.42, 1.0, 0.3) * s * rim * (0.5 + 0.25 * sin(t * 5.0)) + vec3(0.78, 0.35, 1.0) * bub * min(1.0, s * 1.6);
    }
    if (kind < 10.5) { /* paralysed */
      float step14 = floor(t * 14.0), on = step(0.55, lookHash(vec2(step14, 3.0)));
      float a = abs(lp.y - (0.5 + 0.34 * sin(lp.x * 9.0 + step14 * 1.7) + 0.12 * sin(lp.x * 31.0 - step14 * 2.3))), b = abs(lp.x - (0.5 + 0.3 * sin(lp.y * 11.0 - step14 * 2.9)));
      col = washKeep(col, vec3(1.15, 1.05, 0.55), s * 0.8 * (0.4 + 0.6 * on));
      return vec3(1.0, 0.95, 0.4) * s * on * ((1.0 - smoothstep(0.0, 0.03, a)) * 1.5 + (1.0 - smoothstep(0.0, 0.03, b)) + rim * 0.55);
    }
    if (kind < 11.5) { /* frozen */
      vec2 cell = floor(lp * vec2(7.0, 9.0) + vec2(floor(lp.y * 9.0) * 0.5, 0.0)); float h = lookHash(cell);
      vec3 ice = mix(vec3(0.3, 0.55, 0.85), vec3(0.88, 0.98, 1.0), clamp(l * 0.8 + h * 0.35 + lp.y * 0.15, 0.0, 1.0));
      col = mix(washKeep(col, vec3(0.8, 0.95, 1.12), min(1.0, s * 1.35)), ice, min(1.0, s * 1.35) * 0.4);
      return vec3(0.85, 0.97, 1.0) * s * rim * 0.75 + vec3(1.0) * lookStar(tx, t * 0.8, 0.985) * min(1.0, s * 1.6);
    }
    if (kind < 12.5) { /* asleep */
      float br = 0.5 + 0.5 * sin(t * 1.6);
      col = mix(col, col * vec3(0.62, 0.66, 0.95), s * (0.6 + 0.25 * br));
      return vec3(0.5, 0.55, 1.0) * s * rim * (0.12 + 0.3 * br);
    }
    if (kind < 13.5) { /* confused */
      float w = floor(sin(lp.y * 11.0 + t * 4.5) * 1.6 + 0.5);
      vec2 at = uv + vec2(w * st.x, 0.0);
      if (lookA(at) > 0.5) col = spriteAt(map, at).rgb * vTintGhost.rgb;
      vec3 hue = 0.5 + 0.5 * cos(6.2832 * (lp.y + t * 0.35 + vec3(0.0, 0.33, 0.67)));
      col = mix(col, col * (0.55 + hue), s * 0.55);
      return hue * s * rim * 0.4;
    }
    if (kind < 14.5) { /* cosmic */
      vec3 night = mix(vec3(0.05, 0.05, 0.24), vec3(0.3, 0.14, 0.52), 0.5 + 0.5 * sin(lp.x * 7.0 + lp.y * 5.0 + t * 0.6));
      col = mix(col, night * (0.55 + 1.1 * l), min(1.0, s * 1.3) * 0.88);
      vec2 dr = tx + vec2(floor(t * 3.0), 0.0);
      return vec3(1.0, 0.95, 0.72) * (lookStar(dr, t * 1.2, 0.965) * min(1.0, s * 2.2) * 1.25 + s * rim * (0.65 + 0.3 * sin(t * 3.0)));
    }
    if (kind < 15.5) { /* weakened */
      float b = smoothstep(0.75, 1.0, 0.5 + 0.5 * sin(lp.y * 19.0 + t * 4.0));
      col = washKeep(col, vec3(0.78, 0.74, 0.9) * (1.0 - 0.3 * b), min(1.0, s * 1.5));
      return vec3(0.28, 0.1, 0.42) * s * rim;
    }
    if (kind < 16.5) { /* quickened */
      float row = floor(lp.y * 18.0), h = lookHash(vec2(row, 7.0)), b = fract(lp.x * 0.8 - t * (1.6 + h * 2.2) + h), sk = smoothstep(0.0, 0.06, b) * (1.0 - smoothstep(0.06, 0.3, b)) * step(0.45, h);
      return vec3(0.75, 0.95, 1.0) * s * (sk * 1.1 + rim * 0.5);
    }
    float d = length(lp - vec2(0.5, 0.55)), ring = smoothstep(0.7, 1.0, 0.5 + 0.5 * sin(d * 26.0 - t * 6.0)); /* mind-charged */
    col = mix(col, vec3(l) * vec3(0.92, 0.62, 1.15) + col * 0.25, s * 0.6);
    return vec3(0.82, 0.45, 1.0) * s * (ring * 0.65 + rim * 0.55);
  }
`,ut=`vec4(min(iUv.xy, iUv.xy + iUv.zw), max(iUv.xy, iUv.xy + iUv.zw))`;function R(e){let t=e.uniforms;return t.craters=it,t.darkPool=Me,t.darkLights=Ne,t.floorBox=Pe,t.chasmMap=j.map,t.chasmBox=j.box,t.chasmFall=j.fall,t.worldGrade=Ie,t.seaLight=Le,t.canopyMap=M.map,t.canopyBox=M.box,t.canopyInfo=M.info,t.canopySun=M.sun,t.canopyRegions=M.regions,t.canopyRects=M.rects,t.canopyOrigins=M.origins,t.roadShadeMap=Re.map,t.roadShadeBox=Re.box,t.wetMap=Xe.map,t.wetInfo=Xe.info,t.wildMap=Qe.map,t.wildInfo=Qe.info,t.seasonMix=P.mix,t.seasonSnow=P.snow,t.seasonMelt=P.melt,t.seasonIce=P.ice,t.seasonWarm=P.warm,t.seasonWarmBox=P.warmBox,e}function dt(e,t,n=!1,r=!1){e.uniforms.darkPool=Me,e.uniforms.darkLights=Ne,e.uniforms.floorBox=Pe,e.uniforms.chasmMap=j.map,e.uniforms.chasmBox=j.box,e.uniforms.chasmFall=j.fall,e.uniforms.worldGrade=Ie,e.uniforms.seaLight=Le,e.uniforms.canopyMap=M.map,e.uniforms.canopyBox=M.box,e.uniforms.canopyInfo=M.info,e.uniforms.canopySun=M.sun,e.uniforms.canopyRegions=M.regions,e.uniforms.canopyRects=M.rects,e.uniforms.canopyOrigins=M.origins,e.uniforms.roadShadeMap=Re.map,e.uniforms.roadShadeBox=Re.box,e.uniforms.seasonMix=P.mix,e.uniforms.seasonSnow=P.snow,e.uniforms.seasonMelt=P.melt,e.uniforms.seasonIce=P.ice,e.uniforms.seasonWarm=P.warm,e.uniforms.seasonWarmBox=P.warmBox,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vLitWorld; varying vec3 vLitRoot; varying vec2 vLitSnow;`).replace(`#include <project_vertex>`,`#include <project_vertex>
      vec4 litWorld = vec4(transformed, 1.0), litRoot = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_BATCHING
        litWorld = batchingMatrix * litWorld; litRoot = batchingMatrix * litRoot;
      #endif
      #ifdef USE_INSTANCING
        litWorld = instanceMatrix * litWorld; litRoot = instanceMatrix * litRoot;
      #endif
      vLitWorld = (modelMatrix * litWorld).xyz; vLitRoot = (modelMatrix * litRoot).xyz;
      vLitSnow = vLitRoot.xz + (litWorld.xyz - litRoot.xyz).xz * vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz)); /* where on the model, at world scale: snow rides a bus or a balloon as it moves and turns */`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\nvarying vec3 vLitWorld; varying vec3 vLitRoot; varying vec2 vLitSnow;\n${Ye}${nt}`).replace(`#include <opaque_fragment>`,`#include <opaque_fragment>
      {
        vec3 litFacet = normalize(cross(dFdx(vLitWorld), dFdy(vLitWorld))); /* toward the camera */ float litId = seasonHash(floor(vLitRoot.xz * 0.5));
        ${t?`gl_FragColor.rgb = seasonLeaf(gl_FragColor.rgb, litId, 1.0);`:``}
        float litPacked; float litSnow = ${r?`-1.0; litPacked = 0.0`:`seasonSnowAt(vLitSnow, mix(0.45, 1.0, smoothstep(0.3, 0.62, litFacet.y)) - step(litFacet.y, 0.3), ${t?`0.25`:n?`-0.45`:`0.15`}, litPacked) - seasonWarmAt(vLitRoot.xz) * 1.7`}; /* a pitched roof holds snow as a lawn does; a wall none; a deck walked on as little as a road (ground.ts), its planks showing between the drifts; none in a cave's shelter or by a hot spring, as the ground (seasonWarmAt); a bare prop none at all */
        if (litSnow > 0.0 && gl_FragColor.a > 0.99) gl_FragColor.rgb = seasonSnowTone(vLitSnow * 16.0, litSnow < 0.06 ? 1.0 : 0.0, litPacked) * (0.74 + 0.42 * dot(gl_FragColor.rgb, vec3(0.333))); /* the tiles' own light and dark still read through */
      }
      gl_FragColor.rgb *= darkAt(vLitWorld);`)}function ft(e){dt(e,!1)}function pt(e){dt(e,!0)}function mt(e){dt(e,!1,!0)}function ht(e){dt(e,!1,!1,!0)}function gt(e,t=!1){return e.onBeforeCompile=t?pt:ft,e}function _t(e,t=!1){let n=t===`walked`?mt:t===`bare`?ht:t?pt:ft;return e.traverse(e=>{if(!e.isMesh)return;let t=e.material;for(let e of Array.isArray(t)?t:[t])!e.isShaderMaterial&&e.onBeforeCompile!==n&&(e.onBeforeCompile=n,e.needsUpdate=!0)}),e}function vt(e){let t=new l;return t.setAttribute(`position`,new m([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3)),t.setAttribute(`uv`,new m([0,0,1,0,1,1,0,1],2)),t.setIndex([0,1,2,0,2,3]),t.instanceCount=0,[t,e.map(([e,n,r])=>{let i=new c(n,r).setUsage(k);return t.setAttribute(e,i),i})]}var yt=[[`#fdfdfb`,`#c3cbd3`,`#87919f`,`#4d5365`],[`#fdf5a3`,`#f3bb3b`,`#c77f1d`,`#77451b`]],bt=e=>`vec3(${[1,3,5].map(t=>`${parseInt(e.slice(t,t+2),16)}.0`).join(`, `)})`,xt=`
  vec3 metalShine(vec3 c, vec2 tx, float t) {
    vec3 e = 255.0 * mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); /* back to the sheet's own sRGB bytes */
    float metal = 0.0, shade = 0.0; /* within 1.6 of a byte: the sheet's canvas rounds a channel by one at times */
    ${yt.flatMap((e,t)=>e.map((e,n)=>`if (all(lessThan(abs(e - ${bt(e)}), vec3(1.6))) || all(lessThan(abs(c * 255.0 - ${bt(e)}), vec3(1.6)))) { metal = ${t+1}.0; shade = ${n}.0; }`)).join(`
    `)}
    if (metal < 0.5) return vec3(0.0);
    vec3 tone = metal > 1.5 ? vec3(1.0, 0.9, 0.62) : vec3(0.82, 0.92, 1.0);
    float lit = 1.0 - shade / 3.0;                                                       /* the light shades catch the most */
    float s = fract((tx.x - tx.y) * 0.03 - t * 0.3);                                       /* a band sweeping across, every few seconds */
    float band = smoothstep(0.0, 0.025, s) * (1.0 - smoothstep(0.025, 0.06, s));
    float h = fract(sin(dot(tx, vec2(12.9898, 78.233))) * 43758.5453);
    float glint = pow(max(0.0, sin(t * 3.1 + h * 50.0)), 30.0) * step(0.8, h) * step(shade, 1.0);
    return tone * (band * (0.4 + 0.6 * lit) + glint * 1.2 + 0.1 * lit);
  }
`,St={value:new r(0,.3,0,0)},Ct={self:.25,glow:.42,nearer:.03},wt=-1e9,Tt=class{mesh;capacity;count=0;pos;size;uvRect;flags;tint;fx;swayA;rootA;wallA;wallMesh=null;anyWall=!1;haloMesh=null;anyHalo=!1;win;attrs;constructor(e,t,n=!1){this.capacity=t,this.pos=new Float32Array(t*3),this.size=new Float32Array(t*4),this.uvRect=new Float32Array(t*4),this.flags=new Float32Array(t*4),this.tint=new Float32Array(t*4).fill(1);for(let e=0;e<t;e++)this.tint[e*4+3]=0;this.fx=new Float32Array(t*4),this.swayA=new Float32Array(t*4),this.rootA=new Float32Array(t*3).fill(wt),this.win=new Float32Array(t*4);for(let e=0;e<t;e++)this.win[e*4+2]=1,this.win[e*4+3]=1;this.wallA=new Float32Array(t);let[r,a]=vt([[`iPos`,this.pos,3],[`iSize`,this.size,4],[`iUv`,this.uvRect,4],[`iFlags`,this.flags,4],[`iTint`,this.tint,4],[`iFx`,this.fx,4],[`iSway`,this.swayA,4],[`iRoot`,this.rootA,3],[`iWin`,this.win,4],[`iWall`,this.wallA,1]]);this.attrs=a;let o=new C({uniforms:p.merge([O.fog,{map:{value:null},camRight:{value:new i(1,0,0)},camUp:{value:new i(0,1,0)},translucent:{value:+!!n},wetLook:{value:0},gradeK:{value:1},atlasTexel:{value:new h(1/2048,1/2048)}}]),fog:!0,vertexShader:`
        attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iUv; attribute vec4 iFlags; attribute vec4 iTint; attribute vec4 iFx; attribute vec4 iSway; attribute vec3 iRoot; attribute vec4 iWin; attribute float iWall;
        uniform vec3 camRight; uniform vec3 camUp; varying vec4 vRect;
        #ifdef REFLECT
          uniform float reflectLevel; varying vec3 vMirror;
        #endif
        #ifdef THROUGH
          uniform vec2 seeThrough[16];
          #define GAP ${Oe.toFixed(2)}
        #else
          #define GAP 0.0
        #endif
        ${Te}
        ${I}
        #include <fog_pars_vertex>
        /* packed to stay within eight varying vectors: the tint and the ghost flag, the flash colour and its amount, the feet and the flip's sign (screen-right in u), the sway of a cloth quad and its root and hem rows with the instance's own u range (for the discard) */
        varying vec4 vUvLook; varying vec4 vTintGhost; varying vec4 vFlashCol; varying vec4 vFeet; varying vec4 vSway; varying vec4 vRoot;
        void main() {
          vFeet = vec4(iPos, iFlags.x > 0.5 ? -1.0 : 1.0);
          float u = iFlags.x > 0.5 ? 1.0 - uv.x : uv.x;
          vUvLook = vec4(iUv.xy + vec2(u, uv.y) * iUv.zw, iTint.w, iUv.w < 0.0 ? -1.0 : 1.0); /* the atlas uv, the body look (look()) and which way v runs up the picture */
          vTintGhost = vec4(iTint.rgb, iFlags.z);
          vSway = iSway; vRoot = vec4(iRoot, 0.0); vRect = ${ut};
          float p = iFx.w, pr = floor(p / 65536.0), pg = floor((p - pr * 65536.0) / 256.0); // rgb24 → the colour the flash goes to
          vFlashCol = vec4(p == 0.0 ? vec3(1.0) : vec3(pr, pg, p - pr * 65536.0 - pg * 256.0) / 255.0, iFlags.w);
          /* where this corner lies in the instance's whole quad (iWin): a cloth quad is a window onto its body's quad, so every transform below, the body's, places it as it places the body */
          vec2 win = mix(iWin.xy, iWin.zw, vec2(u, uv.y));
          float qx = (iFlags.x > 0.5 ? 1.0 - win.x : win.x) - 0.5, qy = win.y;
          // squash about the feet (width × squash, height × (2 − squash)), shear (lean) proportional to height, lift for bob/hops, pivot shift along camRight
          float lying = step(iSize.y, 0.0), hh = abs(iSize.y);
          /* iSize.z sinks the quad along its own up axis so the pivot row (the feet), not the frame's bottom edge, sits on the ground point */
          float yy = qy * hh * (2.0 - iFlags.y) - iSize.z * (1.0 - lying);
          float xx = qx * iSize.x * iFlags.y + yy * iFx.x + iFx.z;
          if (iSize.w != 0.0 && lying < 0.5) { /* a roll in the picture plane about the sprite's middle (a tumble) */
            float c = cos(iSize.w), s = sin(iSize.w), my = hh * (2.0 - iFlags.y) * 0.5 - iSize.z * (1.0 - lying), qx = xx - iFx.z, qy = yy - my;
            xx = iFx.z + qx * c - qy * s; yy = my + qx * s + qy * c;
          }
          if (iTint.w >= 7.0 && iTint.w < 8.0) { float k = 1.0 - 0.5 * (iTint.w - 7.0); xx = iFx.z + (xx - iFx.z) * k; yy *= k; } /* the shrink look (Minimize): the body drawn smaller about its feet */
          // camera-facing quad standing on its ground point (the Ragnarok Online way); a lying quad lies along the map's north
          // instead, turned by the roll about its bottom edge and reclined from the ground by iSize.z (radians; its sink is unused)
          float lr = iSize.w * lying, lt = iSize.z * lying;
          vec3 lieRight = vec3(cos(lr), 0.0, -sin(lr)), lieUp = vec3(-sin(lr), 0.0, -cos(lr)) * cos(lt) + vec3(0.0, sin(lt), 0.0);
          vec3 world = iPos + mix(camRight, lieRight, lying) * xx + mix(camUp, lieUp, lying) * yy + vec3(0.0, iFx.y + lying * (iSway.x > 0.0 ? 0.04 : 0.03), 0.0); /* a lying cloth quad a hair above its body, as a standing one is nearer */
          world.y += craterAt(iPos.xz); /* down into a crater with the ground it stands on */
          #ifdef REFLECT
            /* the body as an upright card (the camera-facing quad leans back with the camera's pitch, and mirrored so it
               shrank to a sliver), as tall as the quad looks (its height over the camera's up's rise), upside down under the water's plane */
            { vec3 cr = normalize(vec3(camRight.x, 0.0, camRight.z) + vec3(1e-5, 0.0, 0.0)); world = iPos + cr * xx + vec3(0.0, yy / max(camUp.y, 0.25) + iFx.y, 0.0); }
            world.y = 2.0 * reflectLevel - world.y; vMirror = world;
          #endif
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vRoot.w = world.y; /* against the waterline (vRoot.z): a swimmer's lower half is under the surface */
          #include <fog_vertex>
          // a standing sprite sorts as an upright card on its feet, pulled toward the camera so an uneven tile cannot rise
          // past its feet and cut off the bottom (UPRIGHT_DEPTH); lying quads keep their own depth; a cloth quad a touch
          // nearer still, so it lies over its body and never ties with it; a body nudged nearer (nearer()) by its own amount
          if (lying < 0.5) gl_Position.z = uprightDepth(world, iPos, (iSway.x <= 0.0 && iSway.y > 0.0 ? min(iSway.y, clamp(abs(iSize.x) * 0.5, 0.35, 1.5)) : clamp(abs(iSize.x) * 0.5, 0.35, 1.5)) + (iSway.x > 0.0 ? 0.02 : -iSway.x) + GAP) * gl_Position.w; /* a plain quad's iSway.y > 0 caps the pull (sortCap()) */
          #ifdef THROUGH
            /* only those named (in seeThrough, or by seenThrough()), standing; GAP lets what stands right at them (a tuft at their feet, the slope under them) hide them as it does */
            { bool named = iWall < -0.5; for (int k = 0; k < 16; k++) if (distance(iPos.xz, seeThrough[k]) < ${De.toFixed(2)}) named = true; if (!named || lying > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
          #endif
          #ifdef WALL
            if (iWall < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); /* the walls pass: only the big bodies */
          #elif !defined(THROUGH) && !defined(REFLECT)
            if (iWall > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); /* the main pass: the big bodies were drawn with the world */
          #endif
          #ifdef HALO
            if (!(iSway.x <= 0.0 && iSway.z > 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); /* the glow pass: floating headgear only (halo()) */
          #endif
          #ifdef REFLECT
            /* its depth is the water surface's behind it (the plane's depth runs straight across the screen, so per corner is exact): whatever stands before the water hides it, the bed under the water does not; a lying quad (a shadow) has none */
            { vec3 r = world - cameraPosition; vec4 q = projectionMatrix * viewMatrix * vec4(cameraPosition + r * ((reflectLevel - cameraPosition.y) / min(r.y, -1e-4)), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }
            if (lying > 0.5 || iPos.y > reflectLevel + 3.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          #endif
        }`,fragmentShader:`
        #include <fog_pars_fragment>
        ${F}
        uniform sampler2D map; uniform float translucent; uniform float wetLook; uniform float gradeK; uniform vec4 wind; uniform vec2 atlasTexel; varying vec4 vRect;
        ${L}
        varying vec4 vUvLook; varying vec4 vTintGhost; varying vec4 vFlashCol; varying vec4 vFeet; varying vec4 vSway; varying vec4 vRoot;
        #define vUv vUvLook.xy
        #ifdef REFLECT
          uniform float reflectLevel; uniform sampler2D reflectCells; varying vec3 vMirror;
        #endif
        ${lt}
        ${xt}
        void main() {
          vec2 uv = vUv;
          #ifdef HALO
            /*
             * floating headgear's glow (halos()): over the clear margin round the piece, blended, strongest beside its
             * pixels and gone two source px out, in its own colours lifted toward a warm white, breathing slowly. It is
             * lit as the piece is (darkAt, a little less dark): a look only, nothing else is brightened.
             */
            if (vRoot.w < vRoot.z) discard; /* under the water */
            vec2 hsz = vec2(textureSize(map, 0));
            ivec2 q = ivec2(floor(vUv * hsz)), lo = ivec2(floor(vRect.xy * hsz + 0.5)), hi = ivec2(floor(vRect.zw * hsz + 0.5)) - 1;
            int st = int(max(1.0, vSway.w + 0.5));
            if (spriteRead(map, q).a > 0.5) discard; /* the piece itself: the main pass drew it */
            float near = 0.0, n = 0.0; vec3 col = vec3(0.0);
            for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
              ivec2 o = q + ivec2(i, j) * st;
              if (o.x < lo.x || o.y < lo.y || o.x > hi.x || o.y > hi.y) continue;
              vec4 s = spriteRead(map, o);
              if (s.a < 0.5) continue;
              near = max(near, clamp(1.0 - (length(vec2(float(i), float(j))) - 1.0) * 0.5, 0.0, 1.0)); col += s.rgb; n += 1.0;
            }
            if (n < 0.5) discard;
            float breathe = 0.85 + 0.15 * sin(wind.z * 1.9 + vFeet.x * 1.7 + vFeet.z * 2.3);
            vec3 hlit = mix(darkAt(vFeet.xyz, gradeK), vec3(1.0), ${Ct.self.toFixed(2)});
            gl_FragColor = vec4(mix(col / n, vec3(1.0, 0.97, 0.86), 0.55) * hlit, ${Ct.glow.toFixed(2)} * near * near * breathe * (vTintGhost.w > 0.5 ? 0.4 : 1.0));
          #else
          #ifdef REFLECT
            /* the water under this pixel: where the eye's ray meets the plane; its kind decides how clear the mirror is */
            vec3 er = vMirror - cameraPosition; vec2 at = (cameraPosition + er * ((reflectLevel - cameraPosition.y) / min(er.y, -1e-4))).xz;
            ivec2 cs = textureSize(reflectCells, 0), cc = clamp(ivec2(floor(at)), ivec2(0), cs - 1);
            float wb = floor(texelFetch(reflectCells, cc, 0).g * 255.0 + 0.5), depth = mod(wb, 4.0), runs = step(4.0, wb);
            if (depth < 0.5 || seasonIceAt(at) > 0.5) discard;
            float clear = runs > 0.5 ? 0.24 : depth > 1.5 ? 0.14 : 0.36, sway = runs > 0.5 ? 2.0 : depth > 1.5 ? 3.0 : 0.8;
            uv.x += floor(sin(at.y * 5.0 + wind.z * 2.4) * sway + 0.5) * atlasTexel.x; /* rows shifted whole texels by the ripple: still water a little, the sea's swell more */
          #endif
          float wet = wetLook > 0.5 ? max(wetAt(vFeet.xz), wetInfo.y) : 0.0;
          vec4 c;
          if (vSway.x > 0.0) {
            /*
             * a cloth quad (SWAY_MAX, windNow): the hair as it hangs is on the body under this quad; two copies of it
             * slide sideways here, each source row (whole rows, so HD stays crisp) by whole source pixels growing from
             * the root to the hem, one at the full amplitude and one at half, out of step, so the hair's outline grows
             * on the wind's side and gains volume while the body's copy keeps the head covered (no scalp shows, ever).
             * Per pixel: a copy's inside, else the body's inside (nothing drawn: it is there), else a copy's edge (an
             * outline or shade, kept out of the inside of the hair it would streak), else nothing. Headgear in the cloth
             * sheet (its alpha class) is drawn where it hangs and over everything, so a brim stays over the hair that
             * slides under it.
             */
            float pxu = vSway.w * atlasTexel.x, pxv = vSway.w * atlasTexel.y;
            float down = vRoot.y >= vRoot.x ? 1.0 : -1.0; /* which way v runs down the sheet */
            float d = floor((vUv.y - vRoot.x) * down / pxv);                 /* rows below the root */
            float len = max(1.0, floor(abs(vRoot.y - vRoot.x) / pxv + 0.5) - 1.0); /* rows from the root to the last hair row */
            float t = clamp(d / len, 0.0, 1.0);                                /* still at the root, the whole amplitude at the hem */
            float amp = vSway.x * (wet > 0.3 && wind.w < 0.5 ? 0.5 : 1.0);     /* wet hair hangs heavier, but floats under water */
            float lean = 0.7 * wind.x, live = 0.35 + 0.65 * wind.y;
            float xa = t * (amp * (lean + live * sin(wind.z * 2.3 + vSway.y + d * 0.28)) + vSway.z);
            float xb = t * (0.5 * amp * (lean + live * sin(wind.z * 1.7 + vSway.y + 1.9 + d * 0.22)) + 0.5 * vSway.z);
            /* under water (windNow.w): no wind, a slow wave running down from the root, wider, as hair floats */
            xa = mix(xa, t * (1.6 * amp * sin(wind.z * 1.1 + vSway.y - d * 0.45) + vSway.z), wind.w);
            xb = mix(xb, t * (0.8 * amp * sin(wind.z * 0.8 + vSway.y + 1.9 - d * 0.35) + 0.5 * vSway.z), wind.w);
            float sa = clamp(floor(xa + 0.5), -3.0, 3.0) * pxu * vFeet.w, sb = clamp(floor(xb + 0.5), -3.0, 3.0) * pxu * vFeet.w;
            /* the cloth's class is a texel's alpha, read whole (CLOTH_A: inside, edge, headgear); its colour in HD goes through spriteSample like the body's, clipped to this quad's own rectangle */
            vec2 size = vec2(textureSize(map, 0));
            float k0 = spriteRead(map, ivec2(floor(vUv * size))).a;
            float ua = vUv.x - sa, ub = vUv.x - sb;
            bool inA = ua >= vRect.x && ua < vRect.z, inB = ub >= vRect.x && ub < vRect.z;                    /* past the rectangle: nothing (beside it in the atlas is another frame) */
            float ka = inA ? spriteRead(map, ivec2(floor(vec2(ua, vUv.y) * size))).a : 0.0, kb = inB ? spriteRead(map, ivec2(floor(vec2(ub, vUv.y) * size))).a : 0.0;
            vec2 at;
            if (k0 > 0.5 && k0 < 0.7) at = vUv;                                                                /* headgear: where it hangs, over everything */
            else if (ka > 0.9) at = vec2(ua, vUv.y); else if (kb > 0.9) at = vec2(ub, vUv.y);                  /* a copy's inside */
            else if (k0 > 0.9 || (ka < 0.7 && kb < 0.7)) discard;                                              /* the body's inside shows (or nothing is here) */
            else at = ka >= 0.7 ? vec2(ua, vUv.y) : vec2(ub, vUv.y);                                           /* a copy's edge, on the body's edge or past it */
            c = spriteHd > 0.5 ? spriteSample(map, at, vRect) : spriteAt(map, at);
            if (c.a < 0.5) discard;
            c.a = 1.0;
          } else {
            if (-vTintGhost.w > 7.5) uv = mirageHaze(uv); /* a mirage's rows waver (BODY_LOOK_GLSL mirageHaze) */
            if (vUvLook.z > 20.0) uv = danceWaver(uv, fract(vUvLook.z)); /* a Dragon Dance sways it (BODY_LOOK_GLSL danceWaver) */
            c = spriteHd > 0.5 ? spriteSample(map, uv, vRect) : spriteAt(map, uv);
            if (c.a < 0.5) discard;
          }
          vec3 tint = vTintGhost.rgb;
          if (vRoot.w < vRoot.z) { /* under the surface (waterline): a pale line where the water meets the body, then the body seen through the water, darker and blue, every other pixel the water itself */
            if (vRoot.z - vRoot.w < 0.05) { c.rgb = vec3(0.86, 0.95, 1.0); tint = vec3(1.0); }
            else if (mod(gl_FragCoord.x + gl_FragCoord.y, 2.0) < 1.0 || vRoot.z - vRoot.w > 1.6) discard;
            else tint *= vec3(0.42, 0.62, 0.8);
          }
          if (translucent > 0.5) { gl_FragColor = vec4(mix(c.rgb * tint, vec3(0.72, 0.88, 1.0), 0.45), vTintGhost.w); return; } /* an afterimage: a soft cool fade */
          if (vTintGhost.w > 1.5) { /* seen through a veil (veilGhost): the body in scattered two-pixel patches, as much of it as the cover, the pattern shifting with its phase */
            float g = vTintGhost.w - 2.0, ph = floor(g * 0.5), cover = g - ph * 2.0;
            if (fract(sin(dot(floor(gl_FragCoord.xy * 0.5) + vec2(ph * 7.0, ph * 13.0), vec2(12.9898, 78.233))) * 43758.5453) >= cover) discard;
          } else if (vTintGhost.w > 0.5 && mod(gl_FragCoord.x + gl_FragCoord.y, 2.0) < 1.0) discard; // the GBA's transparency: every other pixel
          vec3 body = wetLook > 0.5 ? wetTint(c.rgb * tint, wet) : c.rgb * tint, shine = vec3(0.0); /* a wet body (wetPool): standing on wet ground or out in the rain */
          float mark = -vTintGhost.w; /* bits: 1 a crystal one, 2 a titan, 4 a shiny one, 8 a mirage (set: ghost) */
          bool crystal = mod(mark, 2.0) > 0.5, titan = mod(floor(mark / 2.0), 2.0) > 0.5, shinyOne = mod(floor(mark / 4.0), 2.0) > 0.5, mirage = mark > 7.5;
          if (titan && !mirage) shine = titanLook(body, uv, vUvLook.w); /* a titan's warm tint and red rim (BODY_LOOK_GLSL titanLook) */
          if (mirage) shine += mirageLook(body, uv, vUvLook.w); /* an illusion: haze, see-through, a rainbow edge (BODY_LOOK_GLSL mirageLook) */
          if (vUvLook.z > 0.5) shine += bodyLook(body, uv, vUvLook.z, vUvLook.w); /* a move's look over the whole body (BODY_LOOK_GLSL): one branch, for the few that wear one */
          vec3 lit = darkAt(vFeet.xyz, gradeK);
          if (vSway.x <= 0.0 && vSway.z > 0.5) { /* floating headgear (halo()): a little less dark itself, lighting nothing, with a slow shimmer sweeping across it */
            lit = mix(lit, vec3(1.0), ${Ct.self.toFixed(2)});
            vec2 htx = floor(uv / atlasTexel / (spriteHd > 0.5 ? 2.0 : 1.0));
            float hs = fract((htx.x + htx.y) * 0.045 - wind.z * 0.16);
            shine += vec3(1.0, 0.95, 0.82) * smoothstep(0.0, 0.06, hs) * (1.0 - smoothstep(0.06, 0.16, hs)) * 0.35 * lit;
          }
          gl_FragColor = vec4(mix(body, vFlashCol.rgb, vFlashCol.a) * lit + shine * (1.0 - vFlashCol.a), 1.0);
          if (crystal) { /* a crystal one (its sheet already in the crystal look, apps/web crystal-look.ts): glints twinkling on its bright facets and a pale sheen sweeping over it */
            vec2 tx = floor(uv / atlasTexel / (spriteHd > 0.5 ? 2.0 : 1.0));
            float h = fract(sin(dot(tx, vec2(12.9898, 78.233))) * 43758.5453), lit = step(0.5, dot(c.rgb, vec3(0.333)));
            float tw = pow(max(0.0, sin(wind.z * 2.6 + h * 60.0)), 24.0) * step(0.9, h) * lit;
            float s = fract((tx.x + tx.y) * 0.018 - wind.z * 0.22), sheen = smoothstep(0.0, 0.03, s) * (1.0 - smoothstep(0.03, 0.07, s)) * 0.3;
            gl_FragColor.rgb += vec3(0.78, 0.92, 1.0) * (tw + sheen);
          }
          if (shinyOne) gl_FragColor.rgb += shinyLook(gl_FragColor.rgb, c.rgb, floor(uv / atlasTexel / (spriteHd > 0.5 ? 2.0 : 1.0)), wind.z) * darkAt(vFeet.xyz, gradeK) * (1.0 - vFlashCol.a); /* a shiny one (BODY_LOOK_GLSL shinyLook) */
          gl_FragColor.rgb += metalShine(c.rgb, floor(uv / atlasTexel / (spriteHd > 0.5 ? 2.0 : 1.0)), wind.z) * darkAt(vFeet.xyz, gradeK) * (1.0 - vFlashCol.a); /* a silvered or gilded piece (METAL_SHADES) shines */
          #ifdef REFLECT
            gl_FragColor = vec4(mix(gl_FragColor.rgb, vec3(0.2, 0.42, 0.62), 0.35), clear); /* seen in the water: darker, bluer, faint */
          #endif
          #ifdef THROUGH
            { vec2 st = mod(floor(gl_FragCoord.xy * 0.5), 2.0); if (st.x + st.y > 1.5) discard; gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.72, 0.88, 1.0), 0.2); } /* three pixels in four, a little cooler: plainly them, plainly behind something */
          #endif
          #endif
          #include <fog_fragment>
        }`});o.uniforms.map.value=e,R(o),o.uniforms.wind=St,ct(o),n&&(o.transparent=!0,o.depthWrite=!1),o.polygonOffset=!0,o.polygonOffsetFactor=-1,o.polygonOffsetUnits=-2,this.mesh=new g(r,o),this.mesh.frustumCulled=!1,this.mesh.userData.outline=!1}reflection(){let e=this.mesh.material,t=e.uniforms;t.reflectLevel=tt.level,t.reflectCells=tt.cells;let n=new g(this.mesh.geometry,new C({uniforms:t,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,defines:{...e.defines,REFLECT:``},fog:!0,transparent:!0,depthWrite:!1,side:2}));return n.frustumCulled=!1,n.renderOrder=1.2,n.userData.outline=!1,n}through(){let e=this.mesh.material,t=e.uniforms;t.seeThrough=je;let n=new g(this.mesh.geometry,new C({uniforms:t,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,defines:{...e.defines,THROUGH:``},fog:!0,depthWrite:!1,depthFunc:6}));return n.frustumCulled=!1,n.renderOrder=.8999999999999999,n.userData.outline=!1,this.mesh.renderOrder=ke,this.mesh.add(n),this}walls(){let e=this.mesh.material,t=new g(this.mesh.geometry,new C({uniforms:e.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,defines:{...e.defines,WALL:``},fog:!0,transparent:e.transparent,depthWrite:e.depthWrite,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));return t.frustumCulled=!1,t.renderOrder=Ae,t.userData.outline=!1,t.visible=!1,this.mesh.add(t),this.wallMesh=t,this}halos(){let e=this.mesh.material,t=new g(this.mesh.geometry,new C({uniforms:e.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,defines:{...e.defines,HALO:``},fog:!0,transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));return t.frustumCulled=!1,t.renderOrder=1.35,t.userData.outline=!1,t.visible=!1,this.mesh.add(t),this.haloMesh=t,this}halo(e,t){this.swayA[e*4]=Math.min(0,this.swayA[e*4])-Ct.nearer,this.swayA[e*4+2]=1,this.swayA[e*4+3]=t,this.anyHalo=!0}wall(e){this.wallA[e]=1,this.anyWall=!0}seenThrough(e){this.wallA[e]=-1}book=null;paletted(e){this.book=e;let t=this.mesh.material.uniforms;return t.palIds={value:null},t.palette={value:e.tex},this.mesh.traverse(e=>{let t=e.material;t?.isShaderMaterial&&(t.defines={...t.defines,SPRITE_PALETTE:``},t.needsUpdate=!0)}),this}wet(){let e=this.mesh.material.uniforms;return e.wetLook.value=1,e.gradeK.value=Fe,this}glow(){return this.mesh.material.uniforms.gradeK.value=0,this}set(e,t,n,r,i,a,o,s,c,l,u=!1,d=1,f=0,p=0,m=1,h=1,g=1,_=0,v=0,y=0,b=0,x=0,S=0){this.pos[e*3]=t,this.pos[e*3+1]=n,this.pos[e*3+2]=r,this.size[e*4]=i,this.size[e*4+1]=a,this.size[e*4+2]=x,this.size[e*4+3]=S,this.uvRect[e*4]=o,this.uvRect[e*4+1]=s,this.uvRect[e*4+2]=c,this.uvRect[e*4+3]=l,this.flags[e*4]=+!!u,this.flags[e*4+1]=d,this.flags[e*4+2]=f,this.flags[e*4+3]=p,this.tint[e*4]=m,this.tint[e*4+1]=h,this.tint[e*4+2]=g,this.tint[e*4+3]=0,this.fx[e*4]=_,this.fx[e*4+1]=v,this.fx[e*4+2]=y,this.fx[e*4+3]=b,this.swayA[e*4]=0,this.swayA[e*4+1]=0,this.swayA[e*4+2]=0,this.swayA[e*4+3]=0,this.rootA[e*3+2]=wt,this.win[e*4]=0,this.win[e*4+1]=0,this.win[e*4+2]=1,this.win[e*4+3]=1,this.wallA[e]=0}copy(e,t){let n=[this.pos,this.size,this.uvRect,this.flags,this.tint,this.fx,this.swayA,this.rootA,this.win,this.wallA],r=[3,4,4,4,4,4,4,3,4,1];for(let i=0;i<n.length;i++){let a=n[i],o=r[i];for(let n=0;n<o;n++)a[e*o+n]=a[t*o+n]}}window(e,t,n,r,i,a,o,s,c){this.win[e*4]=t,this.win[e*4+1]=n,this.win[e*4+2]=r,this.win[e*4+3]=i,this.uvRect[e*4]=a,this.uvRect[e*4+1]=o,this.uvRect[e*4+2]=s,this.uvRect[e*4+3]=c}sway(e,t,n,r,i,a,o){this.swayA[e*4]=t,this.swayA[e*4+1]=n,this.swayA[e*4+2]=r,this.swayA[e*4+3]=i,this.rootA[e*3]=a,this.rootA[e*3+1]=o}look(e,t,n){this.tint[e*4+3]=t>0&&n>.004?t+Math.min(.999,n):0}nearer(e,t){this.swayA[e*4]=-Math.max(0,t)}sortCap(e,t){this.swayA[e*4+1]=Math.max(.01,t)}waterline(e,t){this.rootA[e*3+2]=t}commit(e,t,n){if(this.count=e,this.mesh.geometry.instanceCount=e,this.wallMesh&&(this.wallMesh.visible=this.anyWall&&e>0,this.anyWall=!1),this.haloMesh&&(this.haloMesh.visible=this.anyHalo&&e>0,this.anyHalo=!1),e)for(let t of this.attrs)t.clearUpdateRanges(),t.addUpdateRange(0,e*t.itemSize),t.needsUpdate=!0;let r=this.mesh.material.uniforms;r.camRight.value.copy(t),r.camUp.value.copy(n);let i=r.map.value?.image;this.book&&(r.palette.value=this.book.tex,r.palIds.value=r.map.value?.userData.ids??null),i?.width&&i.height&&r.atlasTexel.value.set(1/i.width,1/i.height)}};function Et(e,t,n,r,i){let a=null;for(let o=0;o<e.length;o++){let s=e[o].x;if(s+t>i)break;let c=0;for(let n=o,a=Math.min(t+r,i-s);a>0;n++)c=Math.max(c,e[n].y),a-=e[n].w;c+n<=i&&(!a||c<a.y)&&(a={x:s,y:c})}return a}function Dt(e,t,n,r){let i=[];for(let r of e){let e=r.x+r.w;e<=t||r.x>=t+n?i.push(r):(r.x<t&&i.push({x:r.x,y:r.y,w:t-r.x}),e>t+n&&i.push({x:t+n,y:r.y,w:e-t-n}))}i.push({x:t,y:r,w:n}),i.sort((e,t)=>e.x-t.x);for(let e=i.length-1;e>0;e--)i[e].y===i[e-1].y&&(i[e-1].w+=i[e].w,i.splice(e,1));return i}function Ot(e){e.userData.ids?.dispose(),e.dispose()}var kt=class{renderer;size;pad;pages=[];pending=[];live=new Set;smooth=!1;reclaim=null;squeeze=null;budget=1/0;src=new pe;at=new h;box=new re;out=[0,0,0,0];book=null;rows=new Map;warned=!1;constructor(e,t=4096,n=2){this.renderer=e,this.size=t,this.pad=n}paletted(e){return this.book=e,this}get bpp(){return this.book?1:4}span(e){return this.book?ge(e):e}texture(e){if(this.book)return xe(this.renderer,this.size,e).tex;let t=new pe;return t.image={width:this.size,height:e},t.source.dataReady=!1,t.magFilter=t.minFilter=this.smooth?he:E,t.colorSpace=T,t.generateMipmaps=!1,t.flipY=!1,t.needsUpdate=!0,this.renderer.initTexture(t),t}get first(){return Math.max(1,this.size>>3)}grown(e,t){let n=Math.max(1,this.size>>4),r=e;for(;r<t;)r=Math.min(this.size,Math.ceil(r*1.5/n)*n);return r}grow(e,t){let n=e.tex;e.h=t,e.tex=this.texture(t),this.renderer.copyTextureToTexture(n,e.tex,null,this.at.set(0,0)),this.book&&this.renderer.copyTextureToTexture(n.userData.ids,e.tex.userData.ids,null,this.at.set(0,0)),Ot(n)}where(e,t){for(let n=0;n<this.pages.length;n++){let r=this.pages[n],i=Et(r.sky,e,t,this.pad,this.size);if(!i)continue;let a=i.y+t>r.h?this.grown(r.h,i.y+t):r.h;return{p:n,...i,grow:a,adds:(a-r.h)*this.size*this.bpp}}let n=this.grown(this.first,t);return{p:this.pages.length,x:0,y:0,grow:n,adds:n*this.size*this.bpp}}add(e,t=e.width,n=e.height,r=!1){if(t>this.size||n>this.size)throw Error(`atlas: sheet larger than a page`);let i=this.where(t,n);i.adds>0&&this.reclaim&&this.bytes()+i.adds>this.budget&&(this.reclaim(),i=this.where(t,n)),i.adds>0&&this.squeeze&&this.bytes()+i.adds>this.budget&&(this.squeeze(),i=this.where(t,n)),i.p===this.pages.length&&this.pages.push({tex:this.texture(i.grow),h:i.grow,sky:[{x:0,y:0,w:this.size}]});let a=this.pages[i.p];i.grow>a.h&&this.grow(a,i.grow),a.sky=Dt(a.sky,i.x,Math.min(this.span(t+this.pad),this.size-i.x),Math.min(this.size,this.span(i.y+n+this.pad)));let o={page:i.p,x:i.x,y:i.y,w:t,h:n};return this.pending.push({page:i.p,x:i.x,y:i.y,img:e,owned:r,rect:o}),this.live.add(o),o}free(e){this.live.delete(e)&&(e.page=-1);let t=this.rows.get(e);t!==void 0&&(this.rows.delete(e),this.book?.drop(t))}repack(){this.flush(1/0);let e=[...this.live].sort((e,t)=>t.h-e.h||t.w-e.w),t=[],n=new Map;for(let r of e){let e=0,i=null;for(;e<t.length&&!(i=Et(t[e].sky,r.w,r.h,this.pad,this.size));e++);i||=(t.push({sky:[{x:0,y:0,w:this.size}],top:0}),{x:0,y:0});let a=t[e];a.sky=Dt(a.sky,i.x,Math.min(this.span(r.w+this.pad),this.size-i.x),Math.min(this.size,this.span(i.y+r.h+this.pad))),a.top=Math.max(a.top,i.y+r.h),n.set(r,{page:e,...i})}let r=Math.max(1,this.size>>4),i=t.map(e=>{let t=Math.min(this.size,Math.max(this.first,Math.ceil(e.top/r)*r));return{tex:this.texture(t),h:t,sky:e.sky}});for(let[e,t]of n)this.box.min.set(e.x,e.y),this.box.max.set(e.x+e.w,e.y+e.h),this.renderer.copyTextureToTexture(this.pages[e.page].tex,i[t.page].tex,this.box,this.at.set(t.x,t.y)),this.book&&(this.box.min.set(e.x/8,e.y/8),this.box.max.set(Math.ceil((e.x+e.w)/8),Math.ceil((e.y+e.h)/8)),this.renderer.copyTextureToTexture(this.pages[e.page].tex.userData.ids,i[t.page].tex.userData.ids,this.box,this.at.set(t.x/8,t.y/8)));for(let e of this.pages)Ot(e.tex);for(let[e,t]of n)e.page=t.page,e.x=t.x,e.y=t.y;this.pages.length=0,this.pages.push(...i)}flush(e=4<<20){for(let t=0;this.pending.length&&t<e;){let e=this.pending.shift();if(this.book){if(e.rect.page>=0){let t=_e(ye(e.img),e.img.width,e.img.height),n=this.book.add(t.colors);t.merged&&!this.warned&&(this.warned=!0,console.warn(`atlas: a sheet has more than 256 colours (${t.merged} drawn as the nearest)`)),this.rows.set(e.rect,n),we(this.renderer,this.pages[e.page].tex,t,e.x,e.y,n)}}else this.src.image=e.img,this.renderer.copyTextureToTexture(this.src,this.pages[e.page].tex,null,this.at.set(e.x,e.y));t+=e.img.width*e.img.height,e.owned&&`close`in e.img&&e.img.close()}this.src.image=null}bytes(){return this.pages.reduce((e,t)=>e+this.size*t.h*this.bpp*(this.book?1+2/64:1),0)+(this.book?.bytes()??0)}liveBytes(){let e=0;for(let t of this.live)e+=t.w*t.h*this.bpp;return e}uv(e,t,n,r,i){let a=this.pages[e.page],o=this.out;if(!a)return o[0]=o[1]=o[2]=o[3]=0,o;let s=this.size,c=a.h;return o[0]=(e.x+t)/s,o[1]=(e.y+n+i)/c,o[2]=r/s,o[3]=-i/c,o}},At=class{mesh;pos;size;rot;aPos;aSize;aRot;constructor(e){let t=new l;t.setAttribute(`position`,new m([-1,0,-1,1,0,-1,1,0,1,-1,0,1],3)),t.setIndex([0,2,1,0,3,2]),this.pos=new Float32Array(e*3),this.size=new Float32Array(e*4),this.rot=new Float32Array(e),t.setAttribute(`iPos`,this.aPos=new c(this.pos,3).setUsage(k)),t.setAttribute(`iSize`,this.aSize=new c(this.size,4).setUsage(k)),t.setAttribute(`iRot`,this.aRot=new c(this.rot,1).setUsage(k)),t.instanceCount=0;let n=new C({uniforms:{craters:it},vertexShader:`
        attribute vec3 iPos; attribute vec4 iSize; attribute float iRot; varying vec2 vP; varying vec2 vR; varying float vA;
        ${I}
        void main() {
          vA = iSize.z;
          vR = max(iSize.xy / iSize.w, vec2(1.0));    // radii in shadow pixels
          vP = position.xz * (vR + 1.0);              // the quad overhangs by a pixel so the snapped edge never clips
          float c = cos(iRot), s = sin(iRot);
          vec3 w = iPos + vec3((vP.x * c - vP.y * s) * iSize.w, 0.02, (vP.x * s + vP.y * c) * iSize.w);
          w.y += craterAt(w.xz); /* down a crater's bowl with the ground */
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          vec4 b = projectionMatrix * viewMatrix * vec4(w + normalize(cameraPosition - w) * 0.3, 1.0);
          gl_Position.z = b.z / b.w * gl_Position.w;
        }`,fragmentShader:`
        varying vec2 vP; varying vec2 vR; varying float vA;
        void main() {
          vec2 q = floor(vP) + 0.5;                   // centre of this shadow pixel
          float d = length(q / vR);
          if (d > 1.0) discard;
          float rim = 1.0 - 1.0 / min(vR.x, vR.y);    // the outermost pixel ring is lighter
          gl_FragColor = vec4(0.0, 0.0, 0.0, vA * (d > rim ? 0.55 : 1.0));
        }`,transparent:!0,depthWrite:!1});this.mesh=new g(t,n),this.mesh.frustumCulled=!1,this.mesh.renderOrder=-1}set(e,t,n,r,i,a,o,s=1/16,c=0){this.pos[e*3]=t,this.pos[e*3+1]=n,this.pos[e*3+2]=r,this.size[e*4]=i,this.size[e*4+1]=a,this.size[e*4+2]=o,this.size[e*4+3]=s,this.rot[e]=c}commit(e){if(this.mesh.geometry.instanceCount=e,e)for(let t of[this.aPos,this.aSize,this.aRot])t.clearUpdateRanges(),t.addUpdateRange(0,e*t.itemSize),t.needsUpdate=!0}},z=64,B=(e,t)=>(e%t+t)%t,jt=e=>e*e*(3-2*e);function Mt(e){let t=e>>>0;return()=>{t=t+1831565813>>>0;let e=Math.imul(t^t>>>15,t|1);return e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}function V(e,t,n){let r=Math.imul(e,668265261)^Math.imul(t,374761393)^Math.imul(n,2654435761);return r=Math.imul(r^r>>>15,2246822507),r=Math.imul(r^r>>>13,3266489909),((r^r>>>16)>>>0)/4294967296}function Nt(e,t,n,r){let i=e*n/z,a=t*n/z,o=Math.floor(i),s=Math.floor(a),c=(e,t)=>V(B(e,n),B(t,n),r),l=c(o,s),u=c(o,s+1),d=l+(c(o+1,s)-l)*jt(i-o);return d+(u+(c(o+1,s+1)-u)*jt(i-o)-d)*jt(a-s)}var H=(e,t,n,r=4)=>(2*Nt(e,t,r,n)+Nt(e,t,r*2,n+101))/3,Pt=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5],U=(e,t)=>(Pt[(t&3)*4+(e&3)]+.5)/16-.5;function W(e){for(let t=0;t<z;t++)for(let n=0;n<z;n++)e(n,t)}function G(e,t,n){for(let r=0;r<t;r++)n(e()*z|0,e()*z|0)}var Ft=[[1,0],[-1,0],[0,1],[0,-1]];function It(e,t,n,r,i){[`L.L`,`DLD`,`DDD`].forEach((a,o)=>[...a].forEach((a,s)=>{a!==`.`&&e(t+s-1,n+o-2,a===`L`?i:r,a===`L`?232:214)}))}function Lt(e,t,n,r,i,[a,o,s],c){for(let l=Math.floor(n-i);l<=Math.ceil(n+i);l++)for(let u=Math.floor(t-r);u<=Math.ceil(t+r);u++){let d=(u-t)/r,f=(l-n)/i,p=d*d+f*f,m=-(d+f)/2;p<=1&&e(u,l,m>.35?s:m<-.3?a:o,Math.round(c-(1-p)*24))}}var Rt=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];function zt(e,t,n,r,i){let a=t()*z|0,o=t()*z|0,s=t()*8|0;for(let c=0;c<n;c++)e(a,o,r,i),t()<.3&&(s=(s+(t()<.5?1:7))%8),a+=Rt[s][0],o+=Rt[s][1]}function Bt(e,[t,n,r]){W((i,a)=>{let o=.5+.5*Math.cos(2*Math.PI*(a+1.2*Math.sin(4*Math.PI*i/z))/8)+U(i,a)*.25;e(i,a,o<.15?n:o>.88?r:t,o<.15?110:o>.88?142:124)})}var Vt=[16776170,16767050,16748469],Ht=[13202475,10111519,14263361,8272667],Ut=[7301471,10196106,13880510],Wt=[14342096,13683908,14868440],Gt=[[3418683,100],[4864850,120],[6246247,130],[8153990,138]],Kt=[12157778,11039039,12882266],qt=[10919827,12169892,10130052];function Jt(e,t){W((t,n)=>e(t,n,H(t,n,3)+U(t,n)*.12>.6?7522383:6273091,128)),G(t,40,(t,n)=>It(e,t,n,4165176,10215538)),G(t,12,(t,n)=>{e(t,n,12906638,222),e(t,n-1,10215538,222)})}function Yt(e,t){W((t,n)=>e(t,n,H(t,n,4)+U(t,n)*.12>.6?9360218:8045642,128)),G(t,14,(t,n)=>It(e,t,n,5217850,11920506)),G(t,16,(n,r)=>{let i=Vt[t()*3|0];e(n,r,16767050,226);for(let[t,a]of Ft)e(n+t,r+a,i,226)})}function Xt(e,t){W((t,n)=>{let r=H(t,n,3)+U(t,n)*.12;e(t,n,r>.62?3965779:r<.32?2051896:3108421,128)}),G(t,40,(t,n)=>It(e,t,n,2051896,6004844)),G(t,36,(n,r)=>{let i=Ht[t()*4|0],a=t()<.5?0:1;e(n,r,i,150),e(n+1,r+a,i,150)})}function Zt(e,t){W((t,n)=>{let r=H(t,n,2,8)+U(t,n)*.1,i=V(t,n,9);i<.04?e(t,n,10120768,118):i>.98?e(t,n,14860947,140):e(t,n,r>.66?14069372:r<.34?11830607:13081701,124)});for(let[t,n]of[[17,0],[43,1.3]])for(let r=0;r<z;r++){let i=t+Math.round(1.4*Math.sin(4*Math.PI*r/z+n));e(r,i,11041352,92),e(r,i+1,11041352,96)}G(t,16,(n,r)=>Lt(e,n,r,1.2+t()*.8,1+t()*.5,Ut,236))}function Qt(e,t){Bt(e,[15456680,13876101,16248527]),G(t,20,(t,n)=>e(t,n,16775394,150))}function $t(e,t){Bt(e,[11967082,9926991,13217412]),G(t,16,(t,n)=>{for(let r=0;r<3;r++)e(t+r,n,12375768,150)}),W((t,n)=>{V(t,n,13)<.04&&e(t,n,7757887,104)})}function en(e,t){W((t,n)=>{let r=V(t,n,53);e(t,n,r<.12?8090215:r>.88?5919305:7234907,112)}),G(t,70,(n,r)=>Lt(e,n,r,1.1+t()*.5,1+t()*.3,[4998978,9275004,12235687],214))}function tn(e,t){W((t,n)=>{let r=V(t,n,9);H(t,n,6)+U(t,n)*.06>.64?e(t,n,r<.06?8362646:3351837,r<.06?96:66):e(t,n,H(t,n,4)+U(t,n)*.1>.62?8018496:6177072,118)}),G(t,22,(t,n)=>Lt(e,t,n,1.4,1.1,[4862500,6177072,9071182],170))}function nn(e,t){let n=z/4,r=Array.from({length:16},(e,r)=>[(r%4+.2+.6*t())*n,(Math.floor(r/4)+.2+.6*t())*n]);W((t,n)=>{let i=1/0,a=1/0,o=0,s=0,c=0;if(r.forEach(([e,r],l)=>{let u=e-t-z*Math.round((e-t)/z),d=r-n-z*Math.round((r-n)/z),f=Math.hypot(u,d);f<i?[a,i,o,s,c]=[i,f,l,u,d]:f<a&&(a=f)}),a-i<1.2)e(t,n,s+c>0?14209218:4077876,s+c>0?236:40);else{let r=V(o,0,41);e(t,n,V(t,n,43)<.04?6972250:r<.3?7827044:r<.7?9077110:10261640,196+Math.round(r*20))}});for(let n=0;n<3;n++)zt(e,t,22,4077876,36)}function rn(e){W((t,n)=>{let r=n>>4,i=B(t+((r&1)<<3),z),a=i&15,o=n&15,s=i>>4,c=(a-8)/7.5,l=(o-8)/7.5,u=c**4+l**4;u>1?e(t,n,5065028,40):a===1||o===1?e(t,n,14275268,238):a===15||o===15?e(t,n,7301214,170):e(t,n,V(t,n,7)<.05?8222315:qt[V(s,r,5)*3|0],Math.round(206+26*(1-u)))})}function an(e){W((t,n)=>{let r=t&15,i=n&15;r===0||i===0?e(t,n,10723222,50):r===1||i===1?e(t,n,15855594,190):r===15||i===15?e(t,n,12762805,150):e(t,n,V(t,n,47)<.03?12433840:Wt[V(t>>4,n>>4,61)*3|0],150)})}function on(e){W((t,n)=>{let r=n>>3,i=n&7,a=B(t-Math.floor(V(r,0,11)*32),32),o=(i===3||i===6)&&V(t>>3,r,21)<.45;i===0?e(t,n,4860954,40):i===1?e(t,n,14262380,190):i===7?e(t,n,9198131,120):a===0?e(t,n,4860954,60):a===6&&i===3?e(t,n,10722710,236):a===6&&i===4?e(t,n,6047280,150):e(t,n,o?10117687:Kt[V(r,1,13)*3|0],150)})}function sn(e,t){W((t,n)=>{let r=H(t,n,6)+U(t,n)*.1;e(t,n,r<.32?13295600:r<.58?14937850:16186367,Math.round(120+110*r))}),G(t,10,(t,n)=>{e(t,n,16777215,255);for(let[r,i]of Ft)e(t+r,n+i,15398399,226)})}function cn(e,t){W((t,n)=>{let r=H(t,n,8)+U(t,n)*.1,[i,a]=Gt[r<.3?0:r<.6?1:r<.82?2:3];e(t,n,i,a)}),G(t,16,(n,r)=>Lt(e,n,r,1.4+t()*.6,1+t()*.3,[2432556,6246247,9734306],205)),G(t,6,(t,n)=>e(t,n,10269920,250))}function ln(e){W((t,n)=>{let r=H(t,n,7)+U(t,n)*.1,i=V(t,n,31);i<.05?e(t,n,5592154,150):i>.993?e(t,n,3092276,176):e(t,n,H(t,n,12,2)>.72?11775140:r<.35?9079182:r>.7?12105396:10197660,124)})}function un(e,t){W((t,n)=>{let r=H(t,n,5)+U(t,n)*.08;r>.58?e(t,n,5214010,172):r<.3?e(t,n,2314022,98):e(t,n,3107376,128)}),G(t,14,(t,n)=>e(t,n,7778378,216))}function dn(e){W((t,n)=>{let r=H(t,n,17)+U(t,n)*.1,i=V(t,n,71);i<.05?e(t,n,7827562,150):i>.96?e(t,n,7033908,140):e(t,n,r<.35?1907224:r>.68?4076587:2827810,110)})}function fn(e,t){W((t,n)=>{let r=H(t,n,23)+U(t,n)*.08,i=H(t,n,29,2);r>.66?e(t,n,r>.74?2759190:4858904,176):i>.62?e(t,n,16767050,96):e(t,n,r<.4?14701594:15890978,104)}),G(t,10,(t,n)=>e(t,n,16773792,92))}var pn=[Jt,Yt,Xt,Zt,Qt,nn,rn,on,sn,tn,cn,ln,$t,en,an,un,dn,fn,...[12890769,8875349,14658897,13540408,10007740,10728664,13026989,10525294,11976377,11637605,13162950,11450053,9673617,5923691].map(e=>t=>W((n,r)=>t(n,r,!(n&31)||!(r&31)?(e>>1&8355711)+(e>>2&4144959):e,150)))];function mn(e,t=64){let n=pn[e];if(!n||!(t>=1)||t%1!=0)throw RangeError(`no material ${e} at size ${t}`);let r=new Uint32Array(4096),i=new Uint8Array(4096);n((e,t,n,a)=>{let o=B(t,z)*z+B(e,z);r[o]=n,i[o]=a},Mt(24301+e));let a=new Uint8Array(t*t*4);for(let e=0;e<t;e++)for(let n=0;n<t;n++){let o=Math.floor(e*z/t)*z+Math.floor(n*z/t),s=r[o],c=(e*t+n)*4;a.set([s>>16,s>>8&255,s&255,i[o]],c)}return a}function hn(){let e=16384,t=new Uint8Array(e*32);for(let n=0;n<32;n++)t.set(mn(n),n*e);let r=new ne(t,64,64,32);return Object.assign(r,{format:se,type:n,colorSpace:T,minFilter:E,magFilter:E,wrapS:ce,wrapT:ce,generateMipmaps:!1,needsUpdate:!0})}function gn(e=1){let t=16384,r=new Uint8Array(t*e),i=mn(5);for(let n=0;n<e;n++)r.set(i,n*t);let a=new ne(r,64,64,e);return Object.assign(a,{format:se,type:n,colorSpace:T,minFilter:E,magFilter:E,wrapS:ce,wrapT:ce,generateMipmaps:!1,needsUpdate:!0})}function _n(e,t,n,r,i,a=96,o=192){if(64%r||64%i)throw RangeError(`a ${r}x${i} image does not tile a 64 layer`);let s=e.image.data,c=t*64*64*4,l=255,u=0,d=e=>.3*n[e]+.59*n[e+1]+.11*n[e+2];for(let e=0;e<r*i*4;e+=4){let t=d(e);t<l&&(l=t),t>u&&(u=t)}for(let e=0;e<64;e++)for(let t=0;t<64;t++){let f=(e%i*r+t%r)*4,p=c+(e*64+t)*4;s[p]=n[f],s[p+1]=n[f+1],s[p+2]=n[f+2],s[p+3]=Math.round(a+(d(f)-l)/Math.max(1,u-l)*(o-a))}e.needsUpdate=!0}var vn=class{size;data;wall;tex;edgeTex;wallTex;constructor(e,t=new Uint8Array(e*e*2),r,i=new Uint8Array(e*e)){this.size=e,this.data=t,this.wall=i,this.tex=new w(t,e,e,le,n),this.tex.magFilter=this.tex.minFilter=E,this.tex.generateMipmaps=!1,this.tex.flipY=!1,this.tex.needsUpdate=!0,this.tex.onUpdate=()=>{this.fresh=!1},this.edgeTex=r?new w(r,e,e,se,n):null,this.edgeTex&&(this.edgeTex.magFilter=this.edgeTex.minFilter=E,this.edgeTex.generateMipmaps=!1,this.edgeTex.flipY=!1,this.edgeTex.needsUpdate=!0),this.wallTex=new w(i,e,e,b,n),this.wallTex.magFilter=this.wallTex.minFilter=E,this.wallTex.generateMipmaps=!1,this.wallTex.flipY=!1,this.wallTex.unpackAlignment=1,this.wallTex.needsUpdate=!0}wallsChanged(){this.wallTex.needsUpdate=!0}material(e,t){return this.data[(t*this.size+e)*2]}set(e,t,n,r){e>=0&&t>=0&&e<this.size&&t<this.size&&(this.data[(t*this.size+e)*2]=n,r!==void 0&&(this.data[(t*this.size+e)*2+1]=r),this.dirty0=Math.min(this.dirty0,t),this.dirty1=Math.max(this.dirty1,t))}dirty0=1/0;dirty1=-1/0;waterClasses(){let e=this.size*this.size,t=this.data,n=new Uint8Array(e);for(let r=0;r<e;r++)n[r]=t[r*2+1]&3;return n}applyFlow(e){let t=this.size*this.size,n=this.data;if(e.length===t){for(let r=0;r<t;r++){let t=n[r*2+1]&3;t&&(n[r*2+1]=t|e[r]<<2)}this.tex.needsUpdate=!0}}fresh=!0;flush(){if(!(this.dirty1<this.dirty0)){if(this.fresh)this.tex.clearUpdateRanges(),this.tex.needsUpdate=!0,this.dirty0=1/0,this.dirty1=-1/0;else{this.tex.clearUpdateRanges();for(let e=this.dirty0;e<=this.dirty1;e++)this.tex.addUpdateRange(e*this.size*4,this.size*4);this.tex.needsUpdate=!0,this.dirty0=1/0,this.dirty1=-1/0}}}},yn={value:16},bn=[.9,1.3],xn=[.6,1],Sn=([e,t],n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)};function Cn(e,t,n,r){let i=t+1,a=(n,r)=>e[Math.min(t,Math.max(0,r))*i+Math.min(t,Math.max(0,n))];for(let e=0;e<4;e++){let t=n+(e&1),i=r+(e>>1),o=a(t,i),s=o,c=o,l=0;for(let e=-1;e<=1;e++)for(let n=-1;n<=1;n++){let r=a(t+n,i+e);s=Math.min(s,r),c=Math.max(c,r),(n||e)&&(l=Math.max(l,Math.abs(r-o)/(n&&e?Math.SQRT2:1)))}if(Sn(xn,c-s)*Sn(bn,l)>.5)return!0}return!1}var wn=`
  const vec2 FACE_STEEP = vec2(${bn.join(`, `)}), FACE_DROP = vec2(${xn.join(`, `)}); /* (FACE_STEEP above) */
  const float KERB = 0.6; /* a road's border: how far in from its edge it runs (units; authored.ts edgeFlag) */
  const float MIX_N = 0.32; /* how far ground materials' boundaries wander (the material score's noise) */
  const float WARP = 1.3; /* how far (units) the point the painted grounds are read at swings, so their borders cross the cells in curves */
  const float SPECK = 0.55; /* a fine noise on the material score: the width of the band where two grounds work into each other */
  uniform sampler2D cellMap; uniform float mapSize; uniform float texelSnap;
  ivec2 cellClamp(ivec2 c) { return clamp(c, ivec2(0), ivec2(int(mapSize) - 1)); }
  int matAt(ivec2 c) { return int(texelFetch(cellMap, cellClamp(c), 0).r * 255.0 + 0.5); }
  float waterAt(ivec2 c) { return mod(floor(texelFetch(cellMap, cellClamp(c), 0).g * 255.0 + 0.5), 4.0); }
  /* the way the water runs at cell c (riverFlow), a unit vector, or none */
  vec2 flowAt(ivec2 c) { float k = floor(floor(texelFetch(cellMap, cellClamp(c), 0).g * 255.0 + 0.5) / 4.0); return k < 0.5 ? vec2(0.0) : vec2(cos((k - 1.0) * 0.785398), sin((k - 1.0) * 0.785398)); }
  vec2 snapTexel(vec2 p) { return texelSnap > 0.0 ? (floor(p * texelSnap) + 0.5) / texelSnap : p; }
`,Tn={value:Array.from({length:6},()=>new r(0,0,0,1))},En={value:Array.from({length:6},()=>new r(0,0,0,0))},Dn=`
  uniform vec4 cutaway[6]; uniform vec4 cutAt[6];
  const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  bool cutAway(vec3 p) {
    for (int k = 0; k < 6; k++) {
      vec4 u = cutaway[k], a = cutAt[k];
      if (u.z <= 0.0 || p.y < a.w + 0.6) continue; /* off, or the floor round them (a wall keeps its foot) */
      float d = length(gl_FragCoord.xy - u.xy); if (d >= u.z) continue;
      if (dot(p - a.xyz, a.xyz - cameraPosition) > -0.4 * length(a.xyz - cameraPosition)) continue; /* only what stands before them */
      ivec2 c = ivec2(mod(floor(gl_FragCoord.xy / u.w), 4.0)); /* a 4×4 ordered stipple in art pixels for the rim, as the sprites' own dither */
      if ((BAYER[c.y * 4 + c.x] + 0.5) / 16.0 >= smoothstep(u.z * 0.6, u.z, d)) return true;
    }
    return false;
  }
`,On={value:new h(0,0)},kn=`
  uniform vec2 seeOver; uniform sampler2D hideMap;
  /* whether the ground at p (the region's own cells) is left out */
  bool rockHidden(vec3 p) { return seeOver.x > 0.5 && textureLod(hideMap, p.xz / mapSize, 0.0).r > 0.5; }
`,An=`
  uniform vec2 seeOver; uniform sampler2D hideMap;
  float pillarCut(vec2 p) {
    if (seeOver.x < 0.5) return 1e9;
    ivec2 n = textureSize(hideMap, 0), c = ivec2(floor(p + 0.5)); float cut = 1e9;
    for (int k = 0; k < 4; k++) {
      ivec2 q = clamp(c - ivec2(k & 1, k >> 1), ivec2(0), n - 1);
      float v = texelFetch(hideMap, q, 0).r * 255.0;
      if (v > 0.5 && v < 127.5) cut = min(cut, v * 0.25 - 12.0);
    }
    return cut;
  }
`;function jn(e,t,n,a){let o=new C({uniforms:p.merge([O.fog,{mats:{value:null},faces:{value:null},wallMap:{value:null},steepMap:{value:null},hideMap:{value:null},cellMap:{value:null},mapSize:{value:0},edgeMap:{value:null},hasEdge:{value:0},origin:{value:new h(0,0)},sinkA:{value:new r(0,0,1,0)},sinkB:{value:new r(0,0,0,0)},sunDir:{value:new i(.35,.85,.4).normalize()},sunCol:{value:new te(`#fff1d6`)},ambCol:{value:new te(`#9fb8d8`)}}]),vertexShader:`
      #include <fog_pars_vertex>
      attribute float top;
      /* each vertex's lowest height among its eight neighbours and itself, and its steepest rise or fall to one of them (per unit) */
      attribute vec2 cliff;
      /* a box of ground sunk (GroundChunks.sink): centre and axis (sinkA), half-length, half-width, depth and how far down now (sinkB) */
      uniform vec4 sinkA; uniform vec4 sinkB;
      /* where the region's corner stands in the world: 0 for the region played in, a region's size off for the land across a seam (GroundChunks.placeAt); its maps are read in its own cells */
      uniform vec2 origin;
      ${An}
      ${I}
      varying vec3 vWorld; varying vec3 vNormal; varying float vTop; varying vec2 vCliff;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); float drop = -craterAt(w.xz); /* a crater's bowl and rim (billboards.ts CRATER_GLSL) */
        if (sinkB.w > 0.0) { vec2 d = w.xz - sinkA.xy; if (abs(dot(d, sinkA.zw)) <= sinkB.x + 0.01 && abs(-d.x * sinkA.w + d.y * sinkA.z) <= sinkB.y + 0.01) drop += sinkB.z * sinkB.w; }
        w.y -= drop; float cut = pillarCut(w.xz - origin); w.y = min(w.y, cut); vWorld = w.xyz - vec3(origin.x, 0.0, origin.y); vNormal = normal; vTop = min(top - drop, cut); vCliff = vec2(min(cliff.x - drop, cut), cliff.y);
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,fragmentShader:`
      precision highp sampler2DArray;
      uniform sampler2DArray mats; uniform sampler2DArray faces; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 ambCol;
      uniform sampler2D edgeMap; uniform float hasEdge; uniform sampler2D wallMap; uniform sampler2D steepMap; uniform vec2 origin;
      ${I}
      varying vec3 vWorld; varying vec3 vNormal; varying float vTop; varying vec2 vCliff;
      ${wn}
      ${F}
      ${Dn}
      ${kn}
      #include <fog_pars_fragment>
      /* a layer spans 4 units; a city's ground (authored TOWN_GROUND on) 8, the DS games' own size for its 64 texels */
      vec4 mat(int m, vec2 uv) { return texture(mats, vec3(m >= 18 ? uv * 0.5 : uv, float(m))); }
      /* the ground's lava (authored GROUND 17, sim LAVA_GROUND) */
      const int LAVA_MAT = 17;
      /* the char a crater is covered in (authored GROUND 16) */
      const int CHAR_MAT = 16, DIRT_MAT = 3;
      float hash2(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 q) { vec2 i = floor(q), f = q - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y); }
      /* grounds hard enough to show an edge where they meet another: rock, cobbles, planks, paving */
      bool solid(int m) { return m == 5 || m == 6 || m == 7 || m == 14 || m >= 18; }
      /* clumps of two texels and single texels in Pixel mode; in HD, where nothing snaps, small soft blobs */
      float speck(vec2 p, int m) { vec2 o = vec2(float(m) * 3.7); return ((texelSnap > 0.0 ? hash2(floor(p * 8.0) + o) * 0.55 + hash2(floor(p * 16.0) + o) * 0.45 : vnoise(p * 6.0 + o)) - 0.5) * SPECK; }
      /* a road corner's weight w at the point, nothing past half a unit outside its road (edge layer: distance byte, material + 1; 0: no road) */
      float roadIn(vec4 e, float w) { return e.g < 0.002 ? 0.0 : w * clamp(0.5 - (e.r * 255.0 / 63.5 - 2.0), 0.0, 1.0); }
      /* how readily water pools on a material: hard and packed ground holds it, grass soaks some up, sand drinks it, planks shed it */
      float pools(int m) { return m == 3 || m == 6 || m == 9 || m == 13 || m == 14 || m >= 18 ? 0.25 : m == 5 ? 0.1 : m == 4 || m == 11 || m == 12 ? -0.45 : m == 7 ? -9.0 : -0.08; }
      /*
       * Wet ground (wetPool): damp ground darkens in two steps; as it soaks, puddles open in its low spots (below the
       * ground round it, vTop) and on flat packed ground, by a noise so they are blobs, not cells: a hard edge with a
       * lighter rim, the sky's tint in the water, and while it rains a ring now and then on each unit of puddle.
       */
      vec3 wetGround(vec3 col, vec2 p, float wv, int m, float flat_) {
        if (wv < 0.05) return col;
        float n = vnoise(p * 0.55) * 0.65 + vnoise(p * 1.9) * 0.35 - 0.5;
        float pud = wv * 0.75 + clamp((vTop - vWorld.y) * 2.5, 0.0, 0.6) + n * 1.1 + pools(m) - (flat_ < 0.97 ? 0.6 : 0.0);
        if (pud < 1.05) { float d = wv + n * 0.35; return col * (d > 0.5 ? vec3(0.66, 0.72, 0.86) : d > 0.2 ? vec3(0.82, 0.86, 0.94) : vec3(1.0)); } /* damp, then dark wet: ragged edges from the noise */
        vec3 sky = vec3(0.46, 0.6, 0.8);
        vec3 c = mix(col * 0.5, sky, 0.3);
        if (pud < 1.1) return mix(c, sky, 0.22); /* the rim */
        vec2 cell = floor(p), h = vec2(hash2(cell), hash2(cell + 7.3));
        float t = wetInfo.z * 1.1 + h.x, r = fract(t) * 0.42, d = length(p - cell - 0.25 - h * 0.5);
        if (wetInfo.y > 0.0 && hash2(cell + floor(t)) < wetInfo.y * 0.4 && abs(d - r) < 0.045) c = mix(c, vec3(0.9, 0.95, 1.0), 0.7 * (1.0 - fract(t)));
        else if (hash2(floor(p * 4.0) + floor(wetInfo.z * 2.0)) > 0.993) c = vec3(0.92, 0.96, 1.0); /* a glint */
        return c;
      }
      void main() {
        vec3 n = normalize(vNormal);
        vec3 facet = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (facet.y < 0.0) facet = -facet;
        vec2 p = snapTexel(vWorld.xz);
        float thaw = seasonWarmAt(p); /* a hot spring's warmth (seasonPool.warm): the snow melts off the ground round it, and leaves it wet */
        /*
         * Cliff or ground (designer, 2026-10-26: little triangles of rock on uneven ground, and then ground smeared down
         * a face's top and foot: "the cliffs need to look good no matter how the terrain is"). How near a real cliff a
         * point is (near) runs on smoothly across the triangles: the ground about it falls steeply (vCliff.y, a unit)
         * over a real drop (the span from the lowest ground about, vCliff.x, to the highest, vTop), so a bump stays
         * ground. Near one, a steep triangle is always rock, never ground stretched down it, and the flat ground at its
         * lip and foot takes rock in crumbs that thin out over the cell (grain), so face and ground work into each
         * other instead of meeting at a triangle's edge. How steep it is goes by the smooth slope, which runs on across
         * the triangles too, so on rough or rolling ground (a roughened flank) the face's edge curves instead of each
         * triangle flipping on its own into teeth (designer, 2026-10-26: "creates all these jagged triangles"); a sheer
         * triangle is steep whatever its corners say.
         */
        float span = vTop - vCliff.x, near = smoothstep(FACE_DROP.x, FACE_DROP.y, span) * smoothstep(FACE_STEEP.x, FACE_STEEP.y, vCliff.y);
        float steep = max(1.0 - smoothstep(0.55, 0.8, n.y), 1.0 - smoothstep(0.35, 0.45, facet.y)), grain = (vnoise(p * 1.8) - 0.5) * 0.6 + (hash2(floor(p * 8.0)) - 0.5) * 0.25;
        bool face = near * (0.35 + 0.65 * steep) + grain * 0.5 > 0.5;
        vec2 uv = p / 4.0, duvx = dFdx(uv), duvy = dFdy(uv);
        vec3 col; int gm = 5;
        if (face) {
          /* a cliff face, projected on the vertical plane it faces at its world height, in one rock texture top to
             bottom (designer, 2026-10-21: the separate top course mixed in "looks conflicting and weird"). Not measured
             down from vTop: that reaches one cell up, so on a face wider than a cell (a volcano's flank) it stayed the
             same all the way down and the rock smeared along the slope instead of repeating. The texture is the cell's
             wall style (the wall map: a layer of the face array; the steep triangle lies in its own cell). */
          vec2 q = facet.y > max(abs(facet.x), abs(facet.z)) ? vWorld.xz : abs(n.x) > abs(n.z) ? vec2(vWorld.z, -vWorld.y) : vec2(vWorld.x, -vWorld.y); /* the crumbs on flat ground seen from above, never smeared; a face's plane by the smooth normal, so it turns along a curve, not a triangle's edge */
          float ws = floor(texelFetch(wallMap, cellClamp(ivec2(floor(vWorld.xz))), 0).r * 255.0 + 0.5);
          col = texture(faces, vec3(snapTexel(q) / 4.0, ws)).rgb * 0.9;
        } else {
          vec2 g = p - 0.5; ivec2 c = ivec2(floor(g)); vec2 f = g - floor(g);
          /* the painted grounds are read at a point pushed about by a slow noise, so where two meet the border swings
             in loose curves across the cells instead of stepping along them (designer, 2026-10-26: grass and meadow,
             dirt and rock "doesnt blend"); the roads below keep the true point and their ruled edges */
          vec2 wq = p + (vec2(vnoise(p * 0.31), vnoise(p * 0.31 + 41.7)) - 0.5) * WARP + (vec2(vnoise(p * 1.1 + 9.1), vnoise(p * 1.1 + 23.9)) - 0.5) * 0.35 - 0.5;
          ivec2 mc = ivec2(floor(wq)); vec2 mf = wq - floor(wq);
          int m0 = matAt(mc), m1 = matAt(mc + ivec2(1, 0)), m2 = matAt(mc + ivec2(0, 1)), m3 = matAt(mc + ivec2(1, 1));
          /* a cliff's own rock (the ground a steep cell takes, authored.ts "6. cells") is its face's: on the flat half of
             a cliff's cell, at its lip or its foot, the ground beside it runs on up to the face instead, so the rock does
             not fringe the band in a cell's teeth (designer, 2026-10-26: cliff-rock roads were being painted round cliffs
             to hide them). Rock all round stays rock. */
          vec2 q0 = texelFetch(steepMap, cellClamp(mc), 0).rg, q1 = texelFetch(steepMap, cellClamp(mc + ivec2(1, 0)), 0).rg, q2 = texelFetch(steepMap, cellClamp(mc + ivec2(0, 1)), 0).rg, q3 = texelFetch(steepMap, cellClamp(mc + ivec2(1, 1)), 0).rg;
          bool r0 = m0 == 5 && q0.x > 0.5, r1 = m1 == 5 && q1.x > 0.5, r2 = m2 == 5 && q2.x > 0.5, r3 = m3 == 5 && q3.x > 0.5;
          /* the rock gives way to the ground beside it at this point's own level (the lip's above, the foot's below), never to a beach below the lip (designer, 2026-10-27: "the blending ... on these jagged parts") */
          float y = vWorld.y, b0 = r0 ? 1e9 : abs(q0.y - y), b1 = r1 ? 1e9 : abs(q1.y - y), b2 = r2 ? 1e9 : abs(q2.y - y), b3 = r3 ? 1e9 : abs(q3.y - y);
          int mk = m0; float bk = b0; if (b1 < bk) { mk = m1; bk = b1; } if (b2 < bk) { mk = m2; bk = b2; } if (b3 < bk) { mk = m3; bk = b3; }
          if (bk > 1e8) mk = 5; /* rock all round stays rock */
          if (r0) m0 = mk; if (r1) m1 = mk; if (r2) m2 = mk; if (r3) m3 = mk;
          /*
           * A city's ground tiles itself (designer, 2026-12-15: its painted edge stood in the cells' steps): its edge is
           * where it covers half of a soft window three cells wide, so a straight side stays straight on its cells, a corner
           * rounds and a flight of steps runs as one slope; no noise, and never worked into the lawn beside it. cityIn is how
           * far inside that edge the point is (0 on it).
           */
          ivec2 cc = ivec2(floor(p)); vec2 ct = p - vec2(cc) - 0.5; int own = matAt(cc), city = -1, land = -1; float cityIn = -1.0;
          vec3 wx = vec3(0.5 * (0.5 - ct.x) * (0.5 - ct.x), 0.75 - ct.x * ct.x, 0.5 * (0.5 + ct.x) * (0.5 + ct.x)), wz = vec3(0.5 * (0.5 - ct.y) * (0.5 - ct.y), 0.75 - ct.y * ct.y, 0.5 * (0.5 + ct.y) * (0.5 + ct.y));
          { int near9[9]; float sum = 0.0, cw = 0.0, lw = 0.0;
            for (int k = 0; k < 9; k++) { int a = k % 3, b = k / 3, g9 = matAt(cc + ivec2(a - 1, b - 1)); float w9 = wx[a] * wz[b]; near9[k] = g9; if (g9 >= 18) { sum += w9; if (w9 > cw) { cw = w9; city = g9; } } else if (w9 > lw) { lw = w9; land = g9; } }
            if (city >= 0) {
              cityIn = sum - 0.5;
              if (cityIn > 0.0) { /* the paving here: of two that meet, the one with more of the window */
                float best9 = -1.0; for (int k = 0; k < 9; k++) { if (near9[k] < 18) continue; float s9 = 0.0; for (int j = 0; j < 9; j++) if (near9[j] == near9[k]) s9 += wx[j % 3] * wz[j / 3]; if (s9 > best9) { best9 = s9; city = near9[k]; } }
                m0 = city; m1 = city; m2 = city; m3 = city;
              } else { if (own < 18) land = own; if (m0 >= 18) m0 = land; if (m1 >= 18) m1 = land; if (m2 >= 18) m2 = land; if (m3 >= 18) m3 = land; }
            } }
          float w0 = (1.0 - mf.x) * (1.0 - mf.y), w1 = mf.x * (1.0 - mf.y), w2 = (1.0 - mf.x) * mf.y, w3 = mf.x * mf.y;
          /* a corner on another level (across a drop) counts for little: ground meets ground along the cliff's own line, not in the cells' squares; a corner of the face itself is the ground it gave way to, at this level */
          w0 /= 1.0 + 4.0 * max(0.0, (r0 ? 0.0 : b0) - 0.5); w1 /= 1.0 + 4.0 * max(0.0, (r1 ? 0.0 : b1) - 0.5); w2 /= 1.0 + 4.0 * max(0.0, (r2 ? 0.0 : b2) - 0.5); w3 /= 1.0 + 4.0 * max(0.0, (r3 ? 0.0 : b3) - 0.5);
          { float ws = w0 + w1 + w2 + w3; w0 /= ws; w1 /= ws; w2 /= ws; w3 /= ws; }
          /* pool the weight of equal materials, so three grass corners against one path corner count as one grass */
          float W0 = w0 + (m1 == m0 ? w1 : 0.0) + (m2 == m0 ? w2 : 0.0) + (m3 == m0 ? w3 : 0.0);
          float W1 = w1 + (m0 == m1 ? w0 : 0.0) + (m2 == m1 ? w2 : 0.0) + (m3 == m1 ? w3 : 0.0);
          float W2 = w2 + (m0 == m2 ? w0 : 0.0) + (m1 == m2 ? w1 : 0.0) + (m3 == m2 ? w3 : 0.0);
          float W3 = w3 + (m0 == m3 ? w0 : 0.0) + (m1 == m3 ? w1 : 0.0) + (m2 == m3 ? w2 : 0.0);
          vec4 t0 = mat(m0, uv), t1 = mat(m1, uv), t2 = mat(m2, uv), t3 = mat(m3, uv);
          const float K = 0.55;
          /* and a slow noise of each material's own, so where two grounds meet (sand into dirt, a lawn into a beach) the line wanders in soft blobs rather than following the cells (designer, 2026-10-22: "sand and dirt mixing") */
          /* and a fine speckle (speck), so in the band where neither wins outright the two work into each other a few texels at a time, tufts of grass among the flowers, as a painted transition does */
          float s0 = W0 + t0.a * K + (vnoise(p * 0.45 + float(m0) * 7.13) - 0.5) * MIX_N + speck(p, m0), s1 = W1 + t1.a * K + (vnoise(p * 0.45 + float(m1) * 7.13) - 0.5) * MIX_N + speck(p, m1);
          float s2 = W2 + t2.a * K + (vnoise(p * 0.45 + float(m2) * 7.13) - 0.5) * MIX_N + speck(p, m2), s3 = W3 + t3.a * K + (vnoise(p * 0.45 + float(m3) * 7.13) - 0.5) * MIX_N + speck(p, m3);
          vec4 best = t0; float bs = s0; int bm = m0;
          if (s1 > bs) { best = t1; bs = s1; bm = m1; }
          if (s2 > bs) { best = t2; bs = s2; bm = m2; }
          if (s3 > bs) { best = t3; bs = s3; bm = m3; }
          /* the runner-up among other materials: a narrow margin is the edge */
          float ss = -1.0; int sm = bm; vec4 second = best;
          if (m0 != bm && s0 > ss) { ss = s0; sm = m0; second = t0; }
          if (m1 != bm && s1 > ss) { ss = s1; sm = m1; second = t1; }
          if (m2 != bm && s2 > ss) { ss = s2; sm = m2; second = t2; }
          if (m3 != bm && s3 > ss) { ss = s3; sm = m3; second = t3; }
          /* only where something solid (rock, cobbles, paving, planks) shows its edge: grounds that grow into each other (grass, meadow, a forest floor, moss, dirt) take no line, which drew the cells' steps as seams */
          col = best.rgb * (ss > 0.0 && bs - ss < 0.05 && (solid(bm) || solid(sm)) ? 0.82 : 1.0);
          if (texelSnap <= 0.0 && sm != bm) col = mix(second.rgb, col, 0.5 + 0.5 * smoothstep(0.0, 0.3, bs - ss)); /* HD: the smooth textures fade into each other across the band */
          gm = bm;
          /* its lip: a lawn stands over it in a dark outline and shades the stone under it, as over a road; bare ground meets it at a thin dark joint */
          if (city >= 0 && land >= 0) {
            bool lawn = land == 0 || land == 1 || land == 2 || land == 8 || land == 15;
            if (cityIn > 0.0) col *= lawn && cityIn < 0.17 ? 0.8 : cityIn < 0.05 ? 0.78 : 1.0; else if (lawn && cityIn > -0.08) col *= 0.62;
          }
          /*
           * Roads on their true line (GroundMap.edgeTex): the distance to the nearest road's edge, known at each cell's
           * centre, is interpolated here, and a distance to a straight edge interpolates exactly, so a road's side runs
           * straight on a diagonal instead of in the cells' steps. Inside it the road's own material; at its edge the
           * verge's grass overhangs in a dark outline and casts a strip of shade on the road, the depth HeartGold's road
           * edges draw. Laid roads (cobbles, paving, planks) keep a ruled edge; dirt, sand and gravel wander a little.
           */
          int here = matAt(ivec2(floor(p)));
          if (hasEdge > 0.5 && waterAt(ivec2(floor(p))) < 0.5 && here != 10) { /* not over water or a cave floor laid since; over rock the road itself is drawn (one laid over painted rock: designer, 2026-10-26, "grass and meadow roads dont even appear over rock paint"), its verge's shade is not (below) */
            vec4 e0 = texelFetch(edgeMap, cellClamp(c), 0), e1 = texelFetch(edgeMap, cellClamp(c + ivec2(1, 0)), 0), e2 = texelFetch(edgeMap, cellClamp(c + ivec2(0, 1)), 0), e3 = texelFetch(edgeMap, cellClamp(c + ivec2(1, 1)), 0);
            /* a road near a laid square: the road's edge alone, the square's corners counted as off the road (its ground shows as the verge) */
            if ((e0.r < 0.999 && e0.a < 0.5) || (e1.r < 0.999 && e1.a < 0.5) || (e2.r < 0.999 && e2.a < 0.5) || (e3.r < 0.999 && e3.a < 0.5)) { if (e0.a > 0.5) e0.r = 1.0; if (e1.a > 0.5) e1.r = 1.0; if (e2.a > 0.5) e2.r = 1.0; if (e3.a > 0.5) e3.r = 1.0; }
            if (min(min(e0.r, e1.r), min(e2.r, e3.r)) < 0.999) {
              float d = mix(mix(e0.r, e1.r, f.x), mix(e2.r, e3.r, f.x), f.y) * 255.0 / 63.5 - 2.0;
              /* the road here, chosen as the painted grounds are at their warped point: each corner's weight (a corner past its road's edge counts for nothing), pooled by material, with the material's own height, slow noise and speckle, so roads of different stuff work into each other in curves, stones poking through the dirt (designer, 2026-10-22: "cobble onto dirt, dirt over cobble"; 2026-11-02: square steps at crossings). Off every road at that point, the nearest one. */
              vec4 a0 = texelFetch(edgeMap, cellClamp(mc), 0), a1 = texelFetch(edgeMap, cellClamp(mc + ivec2(1, 0)), 0), a2 = texelFetch(edgeMap, cellClamp(mc + ivec2(0, 1)), 0), a3 = texelFetch(edgeMap, cellClamp(mc + ivec2(1, 1)), 0);
              vec4 en = e0; if (e1.r < en.r) en = e1; if (e2.r < en.r) en = e2; if (e3.r < en.r) en = e3;
              float ri0 = roadIn(a0, (1.0 - mf.x) * (1.0 - mf.y)), ri1 = roadIn(a1, mf.x * (1.0 - mf.y)), ri2 = roadIn(a2, (1.0 - mf.x) * mf.y), ri3 = roadIn(a3, mf.x * mf.y);
              float rs = -9.0, rr = -9.0; int rival = -1;
              for (int k = 0; k < 4; k++) {
                vec4 a = k == 0 ? a0 : k == 1 ? a1 : k == 2 ? a2 : a3; float rk = k == 0 ? ri0 : k == 1 ? ri1 : k == 2 ? ri2 : ri3;
                if (rk <= 0.0) continue;
                int rmk = int(a.g * 255.0 + 0.5) - 1;
                float sk = (a0.g == a.g ? ri0 : 0.0) + (a1.g == a.g ? ri1 : 0.0) + (a2.g == a.g ? ri2 : 0.0) + (a3.g == a.g ? ri3 : 0.0) + mat(rmk, uv).a * K + (vnoise(p * 0.45 + float(rmk) * 7.13) - 0.5) * MIX_N + speck(p, rmk);
                if (sk > rs) { if (rs > -9.0 && int(en.g * 255.0 + 0.5) - 1 != rmk) { rr = rs; rival = int(en.g * 255.0 + 0.5) - 1; } rs = sk; en = a; }
                else if (rmk != int(en.g * 255.0 + 0.5) - 1 && sk > rr) { rr = sk; rival = rmk; }
              }
              int rm = int(en.g * 255.0 + 0.5) - 1;
              bool laid = rm == 6 || rm == 7 || rm == 14 || rm >= 18;
              /* a soft road (dirt, sand, gravel, rock, a lawn) has its edge read at the painted grounds' warped point
                 (wq), with their speckle, so one brushed cell by cell works into the ground beside it in curves as
                 painted ground does, not in the cells' steps (designer, 2026-10-26: grass and meadow "blend poorly"
                 with dirt, "they all should blend well"); a laid one keeps its ruled edge */
              if (!laid) d = mix(mix(a0.r, a1.r, mf.x), mix(a2.r, a3.r, mf.x), mf.y) * 255.0 / 63.5 - 2.0 + (vnoise(p * 1.3) - 0.5) * 0.35 + speck(p, rm) * 0.6;
              /* the verge: the strongest of the corners that is not this road, else the ground the road was laid over (its own record, en.b) */
              int um = int(en.b * 255.0 + 0.5) - 1, vm = um >= 0 ? um : 0; vec4 o = mat(vm, uv); float os = -1.0;
              if (m0 != rm && s0 > os) { o = t0; os = s0; vm = m0; } if (m1 != rm && s1 > os) { o = t1; os = s1; vm = m1; } if (m2 != rm && s2 > os) { o = t2; os = s2; vm = m2; } if (m3 != rm && s3 > os) { o = t3; os = s3; vm = m3; }
              bool green = vm == 0 || vm == 1 || vm == 2 || vm == 8 || vm == 15; /* a lawn, meadow, wood floor, snow or moss verge stands over the road; a plaza or another road meets it flush */
              int fl = int(en.a * 255.0 + 0.5), bl = fl >= 128 ? fl - 128 : fl, km = bl > 0 && bl < 127 ? bl - 1 : -1; /* its border's ground, or none (authored.ts edgeFlag) */
              if (rm >= 0 && d < 0.0) {
                int im = km >= 0 && d > -KERB ? km : rm; col = mat(im, uv).rgb * (green && d > -0.22 ? 0.8 : 1.0); gm = im; /* a border runs along the edge, inside it */
                /* where two roads work into each other: the one-texel rim of something solid, and in HD the fade, as the painted grounds have */
                if (rival >= 0) { if (rs - rr < 0.05 && (solid(rm) || solid(rival))) col *= 0.82; if (texelSnap <= 0.0) col = mix(mat(rival, uv).rgb, col, 0.5 + 0.5 * smoothstep(0.0, 0.3, rs - rr)); }
              }
              else if (rm >= 0 && here != 5) { col = (bm == rm ? o.rgb : col) * (green && d < 0.1 ? 0.62 : 1.0); gm = bm == rm ? vm : bm; } /* no verge on a rock top: a cliff's top stays rock beside a road */
            }
          }
          /*
           * The season (billboards.ts SEASON_GLSL, docs/03-world-generation.md "Seasons"): lawns, meadows, the forest floor
           * and moss take its colours; in winter snow lies over the ground in drifts, the ground's own snow (layer 8, as
           * a snowfield is painted) with a blue lip at its edge, thinner on roads and paving, the tufts and pebbles of the
           * ground under it (its height, the texture's alpha) poking through where it lies thin. Never over snow already,
           * a cave floor, lava or water, and only on what lies flat enough to hold it; round a hot spring it thins away to
           * bare ground (thaw).
           */
          if (gm == 0 || gm == 1 || gm == 2 || gm == 15) col = seasonLeaf(col, seasonHash(floor(p * 0.125)), 0.0);
          if (seasonSnow.x > 0.0 && gm != 8 && gm != 10 && gm != LAVA_MAT && waterAt(ivec2(floor(p))) < 0.5) {
            bool road = gm == 3 || gm == 6 || gm == 7 || gm == 9 || gm == 13 || gm == 14;
            float trod; float sn = seasonSnowAt(p, facet.y, (road ? -0.45 : gm == 5 ? -0.2 : 0.0) - best.a * 0.25, trod) - thaw * 1.7;
            if (sn > 0.0) { col = seasonPack(textureGrad(mats, vec3(uv, 8.0), duvx, duvy).rgb * (sn < 0.05 ? 0.82 : 1.0), trod); gm = 8; }
          }
          /*
           * Craters (CRATER_GLSL): char laid over the bowl and churned dirt round its rim, as a soft road is laid, the edge
           * wandering by the roads' noise and speckle, with a dark line where it meets the ground; the bowl's walls shaded in flat bands by
           * how they face the sun. As it heals the cover draws in toward the middle. Never over water or lava.
           */
          if (gm != LAVA_MAT && waterAt(ivec2(floor(p))) < 0.5) {
            vec2 pw = p + origin; float cover = -9.0, cq = 1.0; vec2 slope = vec2(0.0);
            for (int k = 0; k < 8; k++) { /* every slot is weighed, none skipped: a free one or one past 1.6 radii weighs 0 (as craterAt) */
              vec4 cr = craters[k];
              vec2 dv = pw - cr.xy; float dl = length(dv), q = dl / max(cr.z, 0.001);
              float on = (1.0 - step(cr.w, 0.0)) * step(q, 1.6);
              float sc = cr.w * 1.25 - 0.1 - q, take = on * (1.0 - step(sc, cover));
              cover = mix(cover, sc, take); cq = mix(cq, q, take);
              vec2 dir = dv / max(dl, 0.001) * (1.0 - step(dl, 0.001));
              slope += on * dir * (craterShape(q + 0.06) - craterShape(q - 0.06)) * cr.w;
            }
            if (cover > -1.0) {
              float edge = cover + (vnoise(p * 1.3) - 0.5) * 0.35 + speck(p, CHAR_MAT) * 0.6;
              if (edge > 0.0) { /* churned dirt round the rim, char in the bowl */
                bool burnt = cq + (vnoise(p * 2.3) - 0.5) * 0.4 + speck(p, DIRT_MAT) < 0.55;
                vec3 dirt = textureGrad(mats, vec3(uv, float(DIRT_MAT)), duvx, duvy).rgb, soot = textureGrad(mats, vec3(uv, float(CHAR_MAT)), duvx, duvy).rgb;
                gm = burnt ? CHAR_MAT : DIRT_MAT; col = (burnt ? mix(soot * 1.5, dirt, 0.3) : dirt * 0.85) * (edge < 0.05 ? 0.72 : 1.0);
              }
              float lit = -dot(slope, normalize(sunDir.xz + vec2(1e-4))); /* the wall facing the sun, the wall turned from it */
              col *= lit > 0.025 ? 1.22 : lit < -0.025 ? 0.62 : 1.0;
            }
          }
          /* a ledge or slope's top edge reads darker before it turns to rock */
          col *= n.y < 0.8 ? 0.86 : 1.0;
        }
        /* light: a cliff face takes two bands (lit or shade), so the pixel art keeps flat colours; the ground shades by
           degrees as a slope turns from the sun, so a hillside never ends in a hard dark edge that reads as a shadow */
        /*
         * Lava flows (designer, 2026-10-25: "real lava we animate ... with a shader"): its own texture drawn through a slow
         * warp that drifts, the crust darker and its seams glowing in a pulse that runs through it, in stepped bands so the
         * pixel art keeps flat colours; it gives its own light (below), so it glows in shade and in a cave's dark, and no
         * rain pools on it. The time is the wet clock (wetPool, every frame). Sampled with this pixel's own derivatives, so
         * the lookup is safe off uniform control flow.
         */
        bool lava = gm == LAVA_MAT && !face;
        if (lava) {
          float t = wetInfo.z;
          vec2 q = p * 0.3 + vec2(t * 0.045, t * 0.03), warp = vec2(vnoise(q), vnoise(q + 5.2)) - 0.5;
          vec3 base = textureGrad(mats, vec3((p + warp * 1.8 + vec2(t * 0.11, t * 0.06)) / 4.0, float(LAVA_MAT)), duvx, duvy).rgb;
          float heat = vnoise(p * 0.55 + vec2(-t * 0.07, t * 0.1)) * 0.6 + vnoise(p * 1.6 + warp * 2.0 - t * 0.18) * 0.4;
          float glow = floor(clamp((heat - 0.45) * 2.6 + 0.35 * sin(t * 1.4 + heat * 7.0), 0.0, 1.0) * 4.0) / 4.0;
          col = base * (0.7 + 0.45 * heat) + vec3(1.0, 0.42, 0.06) * glow * 0.7 + vec3(1.0, 0.85, 0.35) * step(0.99, glow) * 0.25;
        } else col = face ? wetTint(col, wetAt(vWorld.xz) * 0.8) : wetGround(col, p, max(wetAt(p), thaw * min(1.0, seasonSnow.x * 3.0) * 0.62), gm, facet.y); /* rain and water moves (wetPool), and the snow melted off round a hot spring */
        float l = dot(n, normalize(sunDir));
        vec3 light = ambCol * 0.55 + sunCol * (face ? (l > 0.35 ? 0.62 : 0.38) : mix(0.42, 0.62, smoothstep(0.1, 0.6, l)));
        if (cutAway(vWorld) || rockHidden(vWorld)) discard; /* last, so every texture lookup and derivative above runs in uniform control flow */
        vec3 lit = wildTint(col, wildAt(vWorld.xz)) * light * darkAt(vWorld, 1.0, origin); /* the deep wilds darker and greyer (wildPool) */
        gl_FragColor = vec4(lava ? max(lit, col * 0.85) : lit, 1.0); /* lava lights itself */
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,fog:!0,polygonOffset:!0,polygonOffsetFactor:2,polygonOffsetUnits:2});return R(o),o.uniforms.texelSnap=yn,o.uniforms.cutaway=Tn,o.uniforms.cutAt=En,o.uniforms.seeOver=On,o.uniforms.mats.value=e,o.uniforms.faces.value=t,o.uniforms.wallMap.value=n.wallTex,o.uniforms.steepMap.value=a,o.uniforms.cellMap.value=n.tex,o.uniforms.mapSize.value=n.size,n.edgeTex&&(o.uniforms.edgeMap.value=n.edgeTex,o.uniforms.hasEdge.value=1),o}var Mn=new w(new Uint8Array(4),1,1,se);Mn.needsUpdate=!0;function Nn(e,t,n,i){e.uniforms.origin.value.set(t,n);let a=t!==0||n!==0,o=e.userData.pools;if(!a){o&&(Object.assign(e.uniforms,o),delete e.userData.pools,e.needsUpdate=!0);return}e.userData.pools??=Object.fromEntries([`seasonIce`,`seasonWarmBox`,`wildMap`,`wildInfo`].flatMap(t=>e.uniforms[t]?[[t,e.uniforms[t]]]:[])),e.uniforms.seasonIce={value:Mn},e.uniforms.seasonWarmBox={value:new r(0,0,0,0)};let s=i?.image?i.image.width:0;e.uniforms.wildMap={value:i??Mn},e.uniforms.wildInfo={value:new r(s?1/s:0,0,0,+!!s)},e.needsUpdate=!0}function Pn(e,t,n,r=null){e.position.set(t,0,n),e.updateMatrixWorld(!0),Nn(e.material,t,n,r)}function Fn(e){let t=e+1,n=new Float32Array(t*t*3);for(let e=0;e<t;e++)for(let r=0;r<t;r++)n[(e*t+r)*3]=r,n[(e*t+r)*3+2]=e;let r=new S;return r.setAttribute(`position`,new D(n,3)),r.setAttribute(`normal`,new D(new Float32Array(t*t*3),3)),r.setAttribute(`top`,new D(new Float32Array(t*t),1)),r.setAttribute(`cliff`,new D(new Float32Array(t*t*2),2)),r.setIndex(new D(t*t>65536?new Uint32Array(e*e*6):new Uint16Array(e*e*6),1)),r.boundingSphere=new oe,r}var In={steep:.9,r:2,sigma:1.2,max:.45,flat:.12,pad:3},Ln=(()=>{let{r:e,sigma:t}=In,n=2*e+1,r=new Float32Array(n*n),i=0,a=0,o=0,s=0;for(let c=-e;c<=e;c++)for(let l=-e;l<=e;l++){let u=Math.exp(-(l*l+c*c)/(2*t*t));r[(c+e)*n+l+e]=u,i+=u,a+=u*l*l,c<=0&&(o+=u,s+=u*c)}return{w:r,sum:i,xx:a,edge:(o/i-.5)/(-s/a)}})(),K=[0,0];function Rn(e,t,n){let{steep:r,r:i,max:a,flat:o}=In,s=e[t],c=2*i+1;K[0]=K[1]=0;let l=0,u=s;for(let r=-1;r<=1;r++)for(let i=-1;i<=1;i++){let a=e[t+r*n+i],o=Math.abs(a-s)/(i&&r?Math.SQRT2:1);o>l&&(l=o,u=a)}if(l<r)return K;let d=(s+u)/2,f=0,p=0,m=0;for(let r=-i;r<=i;r++)for(let a=-i;a<=i;a++)if(e[t+r*n+a]>d){let e=Ln.w[(r+i)*c+a+i];f+=e,p+=e*a,m+=e*r}p/=Ln.xx,m/=Ln.xx;let h=Math.hypot(p,m);if(h<o)return K;let g=(f/Ln.sum-.5)/h,_=Math.max(-a,Math.min(a,(s>d?Ln.edge:-Ln.edge)-g));return K[0]=_*p/h,K[1]=_*m/h,K}function zn(e,t,n,r,i,a,o,s,c){let l=r+1,u=o+1,d=In.pad,f=u+2*d;for(let e=0;e<f;e++){let o=a+e-d,s=Math.min(r,Math.max(0,o))*l;for(let a=0;a<f;a++){let l=i+a-d,u=l<0||o<0||l>r||o>r;t[e*f+a]=(u?c?.(l,o):void 0)??n[s+Math.min(r,Math.max(0,l))]}}let p=e.attributes.position.array,m=e.attributes.normal.array,h=e.attributes.top.array,g=e.attributes.cliff.array,_=1/0,v=-1/0;for(let e=0;e<u;e++)for(let n=0;n<u;n++){let o=e*u+n,s=(e+d)*f+n+d,c=t[s],l=i+n,y=a+e,[b,x]=l<=0||y<=0||l>=r||y>=r?[0,0]:Rn(t,s,f);p[o*3]=n+b,p[o*3+1]=c,p[o*3+2]=e+x,_=Math.min(_,c),v=Math.max(v,c);let S=t[s-1]-t[s+1],ee=t[s-f]-t[s+f],C=Math.sqrt(S*S+4+ee*ee);m[o*3]=S/C,m[o*3+1]=2/C,m[o*3+2]=ee/C,h[o]=Math.max(t[s-f-1],t[s-f],t[s-f+1],t[s-1],c,t[s+1],t[s+f-1],t[s+f],t[s+f+1]),g[o*2]=Math.min(t[s-f-1],t[s-f],t[s-f+1],t[s-1],c,t[s+1],t[s+f-1],t[s+f],t[s+f+1]),g[o*2+1]=Math.max(Math.abs(t[s-1]-c),Math.abs(t[s+1]-c),Math.abs(t[s-f]-c),Math.abs(t[s+f]-c),Math.max(Math.abs(t[s-f-1]-c),Math.abs(t[s-f+1]-c),Math.abs(t[s+f-1]-c),Math.abs(t[s+f+1]-c))/Math.SQRT2)}let y=e.index.array;for(let e=0,t=0;e<o;e++)for(let n=0;n<o;n++){let r=e*u+n,o=r+1,c=r+u,l=c+1;if(s?.(i+n,a+e))for(let e=0;e<6;e++)y[t++]=r;else Math.abs(p[r*3+1]-p[l*3+1])<Math.abs(p[o*3+1]-p[c*3+1])?(y[t++]=r,y[t++]=c,y[t++]=l,y[t++]=r,y[t++]=l,y[t++]=o):(y[t++]=r,y[t++]=c,y[t++]=o,y[t++]=o,y[t++]=c,y[t++]=l)}for(let t of[e.attributes.position,e.attributes.normal,e.attributes.top,e.attributes.cliff,e.index])t.needsUpdate=!0;e.boundingSphere.center.set(o/2,(_+v)/2,o/2),e.boundingSphere.radius=Math.hypot(o/2,o/2,(v-_)/2)}var Bn=null,Vn=()=>Bn??=gn(),Hn=class{size;heights;map;chunk;hidden;root=new s;material;live=new Map;pool=[];border;at={x:NaN,z:NaN,r:-1};done=!1;past=null;held=null;more(){this.done=!1}trim(){let e=2*(2*(this.at.r+1)+1);for(;this.pool.length>e;)this.pool.pop().geometry.dispose()}drop(e,t){let n=t*Math.ceil(this.size/this.chunk)+e,r=this.live.get(n);r&&(this.root.remove(r),this.live.delete(n),this.pool.push(r))}pastAt=(e,t)=>this.past?.(e+this.root.position.x,t+this.root.position.z);constructor(e,n,r,i,a=64,o=Vn(),s,c){this.size=e,this.heights=n,this.map=i,this.chunk=a,this.hidden=s,this.steep=new w(new Uint16Array(e*e*2),e,e,le,t),this.steep.magFilter=this.steep.minFilter=E,this.steep.generateMipmaps=!1,this.steep.flipY=!1,this.steep.unpackAlignment=1,this.markSteep(c?.[0]??0,c?.[1]??0,c?.[2]??e-1,c?.[3]??e-1),this.material=jn(r,o,i,this.steep),this.border=new Float32Array((a+1+2*In.pad)**2)}placeAt(e,t,n=null){this.root.position.set(e,0,t),this.root.updateMatrixWorld(!0),Nn(this.material,e,t,n)}steep;hide=null;hideIs(e){this.hide?.dispose(),this.hide=null,e&&(this.hide=new w(e,this.size,this.size,b,n),this.hide.magFilter=this.hide.minFilter=he,this.hide.generateMipmaps=!1,this.hide.flipY=!1,this.hide.unpackAlignment=1,this.hide.needsUpdate=!0),this.material.uniforms.hideMap.value=this.hide??Mn}markAll(){this.markSteep(0,0,this.size-1,this.size-1)}markSteep(e,t,n,r){let i=this.size,a=i+1,o=this.heights,s=this.steep.image.data,c=y.toHalfFloat(1);for(let l=Math.max(0,t);l<=Math.min(i-1,r);l++)for(let t=Math.max(0,e);t<=Math.min(i-1,n);t++){let e=l*a+t,n=o[e],r=o[e+1],u=o[e+a],d=o[e+a+1],f=(l*i+t)*2;s[f]=Math.max(n,r,u,d)-Math.min(n,r,u,d)>.9?c:0,s[f+1]=y.toHalfFloat((n+r+u+d)/4)}this.steep.needsUpdate=!0}update(e,t,n=3,r=1){let i=this.chunk,a=Math.floor(e/i),o=Math.floor(t/i),s=Math.ceil(this.size/i),c=n+1,l=this.at;if(a!==l.x||o!==l.z||n!==l.r){l.x=a,l.z=o,l.r=n,this.done=!1;for(let[e,t]of this.live){let r=Math.max(Math.abs(e%s-a),Math.abs(Math.floor(e/s)-o));r>c&&!this.kept(e%s,Math.floor(e/s))?(this.root.remove(t),this.live.delete(e),this.pool.push(t)):t.visible=r<=n||this.kept(e%s,Math.floor(e/s))}}for(;r-->0&&!this.done;){let e=-1,t=1/0,r=(n,r,i)=>{i<t&&!this.live.has(r*s+n)&&(!this.held||this.held(n,r))&&(t=i,e=r*s+n)};for(let e=Math.max(0,o-c);e<=Math.min(s-1,o+c);e++)for(let t=Math.max(0,a-c);t<=Math.min(s-1,a+c);t++)r(t,e,(t-a)**2+(e-o)**2);for(let[e,t]of this.extraChunks)r(e,t,1e6);if(e<0){this.done=!0,this.trim();break}let l=e%s,u=Math.floor(e/s),d=this.pool.pop()??new g(Fn(i),this.material);zn(d.geometry,this.border,this.heights,this.size,l*i,u*i,i,this.hidden,this.pastAt),d.position.set(l*i,0,u*i),d.visible=Math.max(Math.abs(l-a),Math.abs(u-o))<=n||this.kept(l,u),this.root.add(d),this.live.set(e,d)}}keepAround(e,t=24){let n=this.chunk,r=Math.ceil(this.size/n),i=[];for(let[a,o]of e)for(let e=Math.max(0,Math.floor((o-t)/n));e<=Math.min(r-1,Math.floor((o+t)/n));e++)for(let o=Math.max(0,Math.floor((a-t)/n));o<=Math.min(r-1,Math.floor((a+t)/n));o++)i.some(t=>t[0]===o&&t[1]===e)||i.push([o,e]);this.extraChunks=i,this.at.r=-1,this.done=!1}extraChunks=[];kept(e,t){return this.extraChunks.some(n=>n[0]===e&&n[1]===t)}sink(e,t,n,r,i,a,o,s){this.material.uniforms.sinkA.value.set(e,t,n,r),this.material.uniforms.sinkB.value.set(i,a,o,s)}refill(e,t,n,r){let i=this.chunk,a=Math.ceil(this.size/i),o=In.pad;this.markSteep(e-1,t-1,n+1,r+1);for(let[s,c]of this.live){let l=s%a*i,u=Math.floor(s/a)*i;l>n+o||l+i<e-o||u>r+o||u+i<t-o||zn(c.geometry,this.border,this.heights,this.size,l,u,i,this.hidden,this.pastAt)}}refresh(){for(let e of this.live.values())this.root.remove(e),this.pool.push(e);this.live.clear(),this.done=!1}dispose(){this.refresh();for(let e of this.pool)e.geometry.dispose();this.pool.length=0,this.material.dispose(),this.map.tex.dispose(),this.map.wallTex.dispose(),this.map.edgeTex?.dispose(),this.steep.dispose(),this.hide?.dispose()}},q={layers:{value:null},tide:{value:0},sun:{value:new r(0,1,0,0)},sunCol:{value:new i(1,1,1)},sky:{value:new i(.7,.8,.9)},fall:{map:{value:null},mat:{value:new _},du:{value:1}}},Un=.4,Wn=.9,Gn=12,J={Sea:0,Glint:1,Pond:2,River:3,Wave:4,Weed:5,Web:6};function Kn(e,t,n=!1){let r=new C({uniforms:p.merge([O.fog,{cellMap:{value:null},mapSize:{value:e.size},time:{value:0},origin:{value:new h(0,0)}}]),vertexShader:`
      #include <fog_pars_vertex>
      uniform float tide; uniform vec2 origin;
      varying vec3 vWorld; varying float vFall; varying vec2 vFlow; varying vec3 vEye;
      ${t?`attribute float aFall; attribute vec2 aFlow;`:``}
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); ${n?`w.y += tide;`:``} vWorld = w.xyz - vec3(origin.x, 0.0, origin.y); vEye = cameraPosition - w.xyz; vFall = ${t?`aFall`:`0.0`}; vFlow = ${t?`aFlow`:`vec2(0.0)`}; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,fragmentShader:`
      precision highp sampler2DArray;
      uniform float time; uniform sampler2DArray waterLayers; uniform float waterOn; uniform vec2 origin; varying vec3 vWorld; varying float vFall; varying vec2 vFlow; varying vec3 vEye;
      uniform vec4 sun; uniform vec3 sunCol; uniform vec3 sky;
      ${t?`uniform sampler2D fallMap; uniform mat3 fallMat; uniform float fallDu; uniform float fallOn;`:``}
      /* a layer of the games' water at uv (32 texels a layer, 2 units a repeat: their density, as the ground's) */
      vec4 dsWater(int k, vec2 uv) { return texture(waterLayers, vec3(uv, float(k))); }
      /* the same, blended between its four nearest texels, so a layer moving by less than a texel glides instead of hopping */
      vec4 dsWaterS(int k, vec2 uv) { vec2 t = uv * 32.0 - 0.5, i = floor(t), f = t - i, b = (i + 0.5) / 32.0; float e = 1.0 / 32.0;
        return mix(mix(dsWater(k, b), dsWater(k, b + vec2(e, 0.0)), f.x), mix(dsWater(k, b + vec2(0.0, e)), dsWater(k, b + vec2(e)), f.x), f.y); }
      ${wn}
      ${F}
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 p = snapTexel(vWorld.xz);
        vec2 g = p - 0.5; ivec2 c = ivec2(floor(g)); vec2 f = g - floor(g);
        float d = mix(mix(waterAt(c), waterAt(c + ivec2(1, 0)), f.x), mix(waterAt(c + ivec2(0, 1)), waterAt(c + ivec2(1, 1)), f.x), f.y);
        if (d < 0.05) discard; /* the water's own cells, a river's falls too: its edge is its cells', smoothed, wherever it runs */
        /* distance to the nearest land, probed at three rings around this texel */
        float shore = 9.0;
        for (int r = 1; r <= 3; r++) for (int k = 0; k < 8; k++) {
          float a = float(k) * 0.785398, rr = float(r) * 0.3;
          if (waterAt(ivec2(floor(p + vec2(cos(a), sin(a)) * rr))) < 0.5) shore = min(shore, rr);
        }
        vec3 col; float a = 0.82;
        float band = shore + 0.08 * sin(time * 2.0 + (p.x + p.y) * 3.0);
        if (waterOn > 0.5) {
          /* the games' water: the sea's caustics deepening off the shallows, a pond's surface in them, a river's streaks running its way */
          vec2 uv = p / 2.0, fl = vFlow;
          if (dot(fl, fl) < 0.0004) fl = 0.5 * mix(mix(flowAt(c), flowAt(c + ivec2(1, 0)), f.x), mix(flowAt(c + ivec2(0, 1)), flowAt(c + ivec2(1, 1)), f.x), f.y); /* a river at the sea's level runs toward the sea, gently (riverFlow) */
          float run = length(fl);
          /* how far out: the nearest land on wider rings, once none is within the shore probe */
          float outTo = shore;
          if (shore > 0.9) { outTo = ${Gn.toFixed(1)}; for (int r = 0; r < 4; r++) { float rr = float(r * r + 1) * ${(Gn/17).toFixed(3)} + 1.2; bool hit = false; for (int k = 0; k < 8; k++) { float a2 = float(k) * 0.785398 + float(r) * 0.39; if (waterAt(ivec2(floor(p + vec2(cos(a2), sin(a2)) * rr))) < 0.5) hit = true; } if (hit) { outTo = rr; break; } } }
          float open = smoothstep(1.2, ${Gn.toFixed(1)}, outTo) * clamp(d - 1.0, 0.0, 1.0);
          /* the caustics sway in long slow bands (under a texel) and a second copy crosses faintly, so the pattern turns over rather than slides */
          vec2 sway = vec2(sin(p.y * 0.22 + time * 0.35), cos(p.x * 0.19 - time * 0.3)) * 0.025;
          vec3 s1 = dsWaterS(${J.Sea}, uv + sway + vec2(time * 0.02, time * 0.011)).rgb;
          vec3 s2 = dsWaterS(${J.Sea}, vec2(uv.y, -uv.x) * 0.9 - sway + vec2(-time * 0.014, time * 0.018)).rgb;
          vec3 sea = mix(s1, s2, 0.3);
          vec3 pond = mix(dsWaterS(${J.Pond}, uv + sway * 0.5 + vec2(time * 0.02, -time * 0.012)).rgb, dsWaterS(${J.Pond}, uv.yx - vec2(time * 0.014, time * 0.019)).rgb, 0.35);
          col = mix(pond, sea * (d > 1.6 ? 0.82 : 1.0), clamp(d - 0.9, 0.0, 1.0));
          if (run > 0.02) { vec2 f = fl / run, q = vec2(dot(p, f), dot(p, vec2(-f.y, f.x))) / 2.0; col = dsWaterS(${J.River}, q + sway * 0.4 - vec2(time * clamp(run * 2.5, 0.3, 1.6), 0.0)).rgb; }
          /* depth: lit turquoise shallows by a bank, deepening away from it (the probe's distance out, and the cells' depth), and
             more see-through in the shallows so the bed shows, as water seen into */
          float depthK = clamp(min(shore, 1.2) / 1.2, 0.0, 1.0) * clamp(d, 0.0, 1.0);
          col = mix(col * vec3(0.8, 1.08, 1.04) + vec3(0.05, 0.1, 0.07), col * (d > 1.6 ? 0.8 : 0.93), depthK);
          a = mix(0.5, 0.88, depthK);
          /* weed beds in patches away from the bank: a lake's pads on its surface, the sea's weeds dim and swaying under it */
          float bed = run < 0.02 ? smoothstep(0.6, 0.7, seasonNoise(p * 0.09 + 31.0)) * (1.0 - open) * smoothstep(0.6, 1.0, shore) : 0.0;
          if (bed > 0.0) {
            ${n?`vec4 w = dsWaterS(${J.Weed}, uv * 0.8 + vec2(sin(time * 0.4 + p.y * 0.2) * 0.02, 0.0) + 0.3);
            col = mix(col, col * vec3(0.66, 0.86, 0.7), 0.5 * bed); col = mix(col, w.rgb * vec3(0.4, 0.62, 0.5), w.a * 0.6 * bed);`:`vec4 w = dsWaterS(${J.Weed}, uv + vec2(sin(time * 0.5 + p.y) * 0.015, 0.0));
            col = mix(col, w.rgb, w.a * bed); a = mix(a, 0.95, w.a * bed);`}
          }
          /* out to sea: the shelf falls away to dark open water, mottled where it runs deepest, and slow swells roll across it */
          col = mix(col, col * vec3(0.36, 0.46, 0.7) + vec3(0.0, 0.01, 0.04), open * (0.65 + 0.35 * seasonNoise(p * 0.05 + time * 0.004)));
          a = mix(a, 0.95, open);
          float swell = sin(dot(p, vec2(0.23, 0.31)) - time * 0.8) + 0.6 * sin(dot(p, vec2(-0.29, 0.17)) - time * 0.55);
          float reachK = clamp(d - 0.9, 0.0, 1.0) * smoothstep(0.4, 1.2, shore) * (0.45 + 0.55 * open);
          col *= 1.0 + reachK * 0.08 * clamp(swell / 1.6, -1.0, 1.0);
          /* foam where the water meets the land: a broken bright line on the cells' own edge (their depth fading to the bank), drifting with the current */
          float fo = d + (seasonNoise(p * 2.2 - fl * time * 2.0 + time * 0.25) - 0.5) * 0.4;
          if (fo < 0.66) { col = mix(col, vec3(0.93, 0.97, 1.0), fo < 0.52 ? 0.92 : 0.45); a = max(a, fo < 0.52 ? 0.95 : 0.8); }
          /* the glints drift two ways, brightest on a swell's crest, and each fades in and out on its own slow beat */
          float lit = 0.75 + 0.35 * clamp(swell - 0.4, 0.0, 1.0);
          vec4 g = dsWaterS(${J.Glint}, uv * 0.5 + vec2(-time * 0.05, time * 0.03)); col = mix(col, g.rgb, g.a * 0.8 * lit * (0.55 + 0.45 * sin(hash(floor(p * 0.5)) * 6.2832 + time * 0.9)));
          vec4 g2 = dsWaterS(${J.Glint}, uv * 0.5 + vec2(0.37 + time * 0.035, 0.61 + time * 0.042)); col = mix(col, g2.rgb, g2.a * 0.6 * lit * (0.55 + 0.45 * sin(hash(floor(p * 0.5) + 7.0) * 6.2832 + time * 0.75)));
          /* the sun (or moon) off the water: the eye's ray reflected off a surface rolling with slow crossing waves; a broad
             sheen where it meets the light and, within it, single texels glittering, so the bright path moves with the hour
             and the camera, and the water mirrors more of the sky the flatter it is looked across */
          vec3 eye = normalize(vEye);
          if (sun.w > 0.0) {
            vec2 gr = vec2(0.0); vec4 wk[5] = vec4[5](vec4(0.23, 0.31, 0.6, 0.8), vec4(-0.29, 0.17, 0.36, 0.55), vec4(1.1, -0.7, 0.05, 0.6), vec4(-0.6, -1.3, 0.04, 0.75), vec4(2.3, 1.7, 0.015, 0.9));
            for (int i = 0; i < 5; i++) gr += wk[i].xy * wk[i].z * cos(dot(p, wk[i].xy) - time * wk[i].w);
            vec3 n = normalize(vec3(-gr.x, 1.0, -gr.y) + vec3(0.0, 0.6 * (1.0 - clamp(d - 0.9, 0.0, 1.0)), 0.0)); /* the shallows calmer */
            float s = max(dot(reflect(-eye, n), sun.xyz), 0.0), sheen = pow(s, 20.0), spark = pow(s, 120.0);
            vec2 tx = floor(p * 16.0); float few = step(0.8, hash(tx)), tw = 0.5 + 0.5 * sin(time * 0.7 + hash(tx + 3.0) * 6.2832); /* one texel in five can catch the light, each fading in and out slowly */
            col += sunCol * sun.w * (pow(s, 3.0) * 0.07 + sheen * 0.1 + few * smoothstep(0.15, 0.95, spark * tw) * 0.55);
          }
          float fres = pow(1.0 - clamp(eye.y, 0.0, 1.0), 2.5);
          col = mix(col, sky, fres * 0.4 * clamp(d, 0.0, 1.0));
          /* the shore's wave line, washing in and out (its texture's rows across the band) */
          float wash = shore - 0.12 * sin(time * 0.9 + (p.x * 0.7 + p.y * 0.4));
          if (wash < 0.62) { vec4 wv = dsWater(${J.Wave}, vec2((p.x + p.y) / 2.0, clamp(wash / 0.62, 0.02, 0.98))); col = mix(col, wv.rgb, wv.a); a = mix(a, 0.95, wv.a); }
        } else {
          vec3 deep = vec3(0.10, 0.32, 0.62), shallow = vec3(0.22, 0.62, 0.78);
          col = mix(shallow, deep, clamp(d - 1.0, 0.0, 1.0));
          float wave = sin(p.x * 1.7 + p.y * 1.1 + time * 1.6) + sin(p.y * 2.3 - time * 1.2);
          col *= wave > 1.2 ? 1.12 : 1.0;
          if (band < 0.32) { col = vec3(0.92, 0.97, 1.0); a = 0.95; }
          else if (band < 0.62) col = mix(col, vec3(0.6, 0.85, 0.95), 0.45);
          vec2 cell = floor(p * 4.0);
          if (hash(cell + floor(time * 3.0)) > 0.996) col = vec3(1.0);
        }
        ${t?`/* where a river pours down, the games' waterfall on its own water (waterLook.fall), across the way it runs and down by height, as the model's sheet runs; more of it the steeper, so it rolls in over the lip */
        if (fallOn > 0.5 && vFall > ${Un}) { vec2 fd = dot(vFlow, vFlow) > 1e-8 ? normalize(vFlow) : vec2(0.0, 1.0); vec2 fu = (fallMat * vec3(dot(p, vec2(-fd.y, fd.x)) * fallDu, -vWorld.y * 0.5, 1.0)).xy; float k = smoothstep(${Un}, ${Wn}, vFall); col = mix(col, texture(fallMap, fu).rgb, k); a = mix(a, 0.97, k); }`:``}
        /* winter's ice (SEASON_GLSL): out from the shores as far as the cold reaches, cloudy pale blue with cracks and a
           bright rim where it meets the open water; a waterfall keeps running, and a hot spring never freezes (seasonWarmAt: sim springs.ts) */
        bool hot = seasonWarmAt(p) > 0.5;
        float reach = hot ? -1.0 : seasonSnow.y * (0.5 + 0.5 * seasonNoise(p * 0.7));
        /* still water frozen over (sim ice.ts): walked on. Between cells, a land corner counts as frozen beside frozen water, so the ice runs right up to the bank (blending with the land's 0 left a strip of open water along every shore) */
        float frozen = 0.0;
        if (!hot && vFall < 0.25 && textureSize(seasonIce, 0).x > 1) {
          ivec2 im = textureSize(seasonIce, 0) - 1;
          float i0 = texelFetch(seasonIce, clamp(c, ivec2(0), im), 0).r, i1 = texelFetch(seasonIce, clamp(c + ivec2(1, 0), ivec2(0), im), 0).r, i2 = texelFetch(seasonIce, clamp(c + ivec2(0, 1), ivec2(0), im), 0).r, i3 = texelFetch(seasonIce, clamp(c + ivec2(1, 1), ivec2(0), im), 0).r;
          float any = max(max(i0, i1), max(i2, i3));
          if (waterAt(c) < 0.5) i0 = any; if (waterAt(c + ivec2(1, 0)) < 0.5) i1 = any; if (waterAt(c + ivec2(0, 1)) < 0.5) i2 = any; if (waterAt(c + ivec2(1, 1)) < 0.5) i3 = any;
          frozen = mix(mix(i0, i1, f.x), mix(i2, i3, f.x), f.y) + (seasonNoise(p * 1.1 + 4.0) - 0.5) * 0.5;
        }
        if (frozen > 0.5) {
          float crack = abs(seasonNoise(p * 1.4 + 9.0) - 0.5);
          col = crack < 0.02 ? vec3(0.5, 0.66, 0.82) : seasonNoise(p * 2.6) > 0.55 ? vec3(0.82, 0.9, 0.97) : vec3(0.68, 0.8, 0.92);
          if (frozen < 0.56) col = vec3(0.95, 0.98, 1.0); /* the bright rim where it meets the open water */
          float trod; float snow = seasonSnowAt(p, 1.0, -1.0, trod); if (snow > 0.0) col = seasonSnowTone(p * 16.0, snow < 0.05 ? 1.0 : 0.0, trod); /* drifts of snow on it, the ice showing between (wind keeps it swept) */
          a = 1.0;
        } else if (seasonSnow.y > 0.0 && vFall < 0.25 && shore < reach) {
          float crack = abs(seasonNoise(p * 1.4 + 9.0) - 0.5);
          col = crack < 0.025 ? vec3(0.56, 0.72, 0.86) : seasonNoise(p * 2.6) > 0.55 ? vec3(0.86, 0.94, 0.99) : vec3(0.74, 0.86, 0.95);
          if (shore > reach - 0.12) col = vec3(0.95, 0.98, 1.0);
          a = 0.97;
        }
        gl_FragColor = vec4(col * darkAt(vWorld, 1.0, origin), a); /* dark in a cave away from the light, as the ground round it */
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,transparent:!0,depthWrite:!1,side:2,fog:!0});return R(r),r.uniforms.texelSnap=yn,r.uniforms.cellMap.value=e.tex,r.uniforms.waterLayers=q.layers,r.uniforms.tide=q.tide,r.uniforms.sun=q.sun,r.uniforms.sunCol=q.sunCol,r.uniforms.sky=q.sky,t&&(r.uniforms.fallMap=q.fall.map,r.uniforms.fallMat=q.fall.mat,r.uniforms.fallDu=q.fall.du,r.uniforms.fallOn={get value(){return+!!q.fall.map.value}}),r.uniforms.waterOn={get value(){return+!!q.layers.value}},r}var qn=[`still`,`deep`,`run`,`fall`,`foam`],Jn=new Map;function Yn(e){let t=Jn.get(e);if(t)return t;let n=e===`run`,r=e===`deep`,i=new C({uniforms:p.merge([O.fog,{}]),vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 vWorld; varying vec2 vUv2;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vUv2 = uv; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,fragmentShader:`
      uniform float time;
      varying vec3 vWorld; varying vec2 vUv2;
      #include <fog_pars_fragment>
      ${F}
      #define TURN 6.28318530718
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + 1.0), f.x), f.y); }
      vec2 grid(vec2 p) { return floor(p * 16.0) / 16.0; }
      /* the threads between drifting cells: 1 on one, 0 off it */
      float threads(vec2 p, float t, float w) {
        vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
        for (int v = -1; v <= 1; v++) for (int u = -1; u <= 1; u++) {
          vec2 o = vec2(float(u), float(v)), h = vec2(h21(i + o), h21(i + o + vec2(31.7, 11.3)));
          float d = length(o + 0.5 + 0.42 * vec2(sin(t * (0.5 + h.x * 0.6) + h.x * TURN), cos(t * (0.45 + h.y * 0.6) + h.y * TURN)) - f);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        return 1.0 - smoothstep(0.0, w, b - a);
      }
      vec2 bent(vec2 p, float t) { return p + (vec2(soft(p * 1.3 + vec2(t * 0.21, 0.0)), soft(p * vec2(1.2, 1.4) + vec2(7.3, -t * 0.17))) - 0.5) * 0.75; }
      /* light gathered through moving water: what a fall's streaks are drawn out of */
      float gathered(vec2 uv, float time) {
        vec2 p = mod(uv * TURN, TURN) - 250.0, i = p; float c = 1.0;
        for (int n = 0; n < 4; n++) { float t = time * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005))); }
        return pow(abs(1.17 - pow(c / 4.0, 1.4)), 8.0);
      }
      void main() {
        vec3 col; float a;
        ${e===`foam`?`
        vec2 p = floor(vec2(vUv2.x, vUv2.y * 1.6) * 10.0) / 10.0;
        float n = soft(vec2(p.x * 1.9, p.y * 2.4 - time * 1.3)) * 0.6 + soft(vec2(p.x * 4.3 + 9.0, p.y * 4.0 - time * 2.3)) * 0.4, cut = 0.16 + 0.72 * vUv2.y;
        if (n < cut) discard;
        col = n > cut + 0.14 ? vec3(0.97, 1.0, 1.0) : vec3(0.74, 0.93, 0.97); a = 0.95;`:`
        float c, swell;
        ${e===`fall`?`
        vec2 q = grid(vec2(vUv2.x, -vWorld.y)); /* across, and down, in cells */
        c = max(gathered(vec2(q.x / 5.0, q.y / 26.0 - time * 0.22), 3.0 + time * 0.2), 0.8 * gathered(vec2(q.x / 3.1 + 0.4, q.y / 19.0 - time * 0.34), 9.0 + time * 0.2));
        swell = soft(vec2(q.x * 0.9, q.y * 0.22 - time * 1.4));
        vec3 low = vec3(0.08, 0.42, 0.60), mid = vec3(0.18, 0.60, 0.76), high = vec3(0.46, 0.82, 0.91); a = 0.94;`:`
        vec2 q = grid(${n?`vUv2 * 2.0`:`vWorld.xz`});
        c = 0.62 * max(threads(bent(${n?`vec2(q.x / 1.5, q.y / 2.5 - time * 0.5)`:`vec2(q.x + time * 0.1, q.y) / 1.7`}, time * 0.8), time * 0.8, 0.13 * (0.5 + soft(q * 0.55 + time * 0.1))),
          0.44 * threads(${n?`vec2(q.x / 2.3 + 5.0, q.y / 4.0 - time * 0.75)`:`vec2(q.x / 2.7 + 5.0, q.y / 2.7 - time * 0.05)`}, time * 0.55, 0.2));
        swell = soft(${n?`vec2(q.x * 0.5, q.y * 0.3 - time * 0.6)`:`q * 0.4 + time * 0.2`});
        vec3 low = ${r?`vec3(0.03, 0.25, 0.44)`:`vec3(0.06, 0.40, 0.55)`}, mid = ${r?`vec3(0.06, 0.38, 0.56)`:`vec3(0.13, 0.56, 0.69)`}, high = ${r?`vec3(0.16, 0.56, 0.70)`:`vec3(0.30, 0.74, 0.83)`}; a = ${r?`0.92`:`0.8`};`}
        float body = swell * 0.62 + smoothstep(0.02, 0.3, c) * ${e===`fall`?`0.42`:`0.3`}, lit = smoothstep(0.22, 0.62, c); /* the shade, in steps, then the light's own line */
        col = body < 0.34 ? low : body < 0.40 ? mix(low, mid, 0.5) : body < 0.66 ? mid : body < 0.74 ? mix(mid, high, 0.5) : high;
        col = mix(col, vec3(0.95, 1.0, 1.0), lit * ${r?`0.7`:`0.95`}); a = max(a, lit);`}
        gl_FragColor = vec4(col * darkAt(vWorld, 1.0), a);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,side:2,fog:!0,transparent:!0,depthWrite:!1});return i.name=`water:${e}`,R(i),i.uniforms.time={get value(){return performance.now()/1e3%3600}},Jn.set(e,i),i}function Xn(e,t){let n=new f(e.size,e.size,1,1);n.rotateX(-Math.PI/2),n.translate(e.size/2,t,e.size/2);let r=Kn(e,!1,!0),i=new g(n,r);return i.renderOrder=1,i.tick=e=>{r.uniforms.time.value=e},i}function Zn(e,t,n,r=null){let i=n+1,a=new Float32Array(i*i),o=new Uint8Array(i*i),s=[];for(let e=0;e<n;e++)for(let r=0;r<t.nb;r++){let c=t.table[(e>>4)*t.nb+r];if(!(c<0))for(let l=0;l<16;l++){let u=t.pool[c*256+((e&15)<<4)+l];if(u!==u)continue;let d=r*16+l;s.push(e*n+d);for(let t of[e*i+d,e*i+d+1,(e+1)*i+d,(e+1)*i+d+1])a[t]=a[t]+u,o[t]=o[t]+1}}if(!s.length)return null;let c=new Float32Array(i*i).fill(NaN);for(let e=0;e<i*i;e++)if(o[e]){let t=r?r[e]:NaN;c[e]=t===t?t:a[e]/o[e]}let l=(e,t)=>e<0||t<0||e>n||t>n?NaN:c[t*i+e],u=(e,t,n)=>{let r=e%i,a=(e-r)/i,o=l(r-t,a-n),s=l(r+t,a+n),u=c[e];return o===o&&s===s?(s-o)/2:s===s?s-u:o===o?u-o:0},d=new Float32Array(s.length*18),f=new Float32Array(s.length*6),p=new Float32Array(s.length*12);s.forEach((e,t)=>{let r=e%n,a=(e-r)/n;[[r,a],[r,a+1],[r+1,a],[r+1,a],[r,a+1],[r+1,a+1]].forEach(([e,n],r)=>{let a=n*i+e,o=u(a,1,0),s=u(a,0,1);d.set([e,c[a],n],t*18+r*3),f[t*6+r]=Math.hypot(o,s),p[t*12+r*2]=-o,p[t*12+r*2+1]=-s})});let m=new S;return m.setAttribute(`position`,new D(d,3)),m.setAttribute(`aFall`,new D(f,1)),m.setAttribute(`aFlow`,new D(p,2)),Qn(m,Kn(e,!0))}function Qn(e,t){let n=new g(e,t);return n.renderOrder=1,n.tick=e=>{t.uniforms.time.value=e},n}var $n=()=>[1/0,1/0,1/0,-1/0,-1/0,-1/0];function er(e,t){e.center.set((t[0]+t[3])/2,(t[1]+t[4])/2,(t[2]+t[5])/2),e.radius=Math.hypot(t[3]-t[0],t[4]-t[1],t[5]-t[2])/2}var tr=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],nr=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],rr=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2];function ir(e,t,n){if(n&&!n.length)return;let r=e.itemSize;if(e.clearUpdateRanges(),!n)e.addUpdateRange(0,t*r);else for(let t=0;t<n.length;t+=2)e.addUpdateRange(n[t]*r,n[t+1]*r);e.needsUpdate=!0}var ar=32;function or(e){let t=[];for(let n=0;n<e.length;n+=2)e[n+1]&&t.push([e[n],e[n]+e[n+1]]);t.sort((e,t)=>e[0]-t[0]);let n=[];for(let e of t){let t=n[n.length-1];t&&e[0]<=t[1]?t[1]=Math.max(t[1],e[1]):n.push(e)}for(;n.length>ar;){let e=0;for(let t=1;t<n.length-1;t++)n[t+1][0]-n[t][1]<n[e+1][0]-n[e][1]&&(e=t);n[e][1]=n[e+1][1],n.splice(e+1,1)}return n.flatMap(([e,t])=>[e,t-e])}var sr=(e,t)=>(t+32768)*65536+(e+32768),cr=class{block;blocks=[];at={x:NaN,z:NaN,reach:-1,pad:0};slots=null;stale=new Set;constructor(e){this.block=e}reset(){this.blocks=[],this.at.x=NaN,this.stale.clear()}refill(e,t,n){let r=this.block,i=Math.floor(e/r),a=Math.floor(t/r);this.blocks.some(e=>e.x===i&&e.z===a)&&this.stale.add(sr(i,a))}place(e,t,n,r,i,a,o=0,s=1/0){let c=this.block,l=Math.ceil(i/c),u=this.at,d=Math.ceil(o/c),f=Math.floor(t/c),p=Math.floor(n/c),m=Math.ceil(r/c);e!==this.slots&&(this.reset(),this.slots=e);let h=Math.max(-d,f-m),g=Math.min(l-1+d,f+m),_=Math.max(-d,p-m),v=Math.min(l-1+d,p+m),y=(g-h+1)*(v-_+1);if(f===u.x&&p===u.z&&m===u.reach&&d===u.pad&&!this.stale.size&&this.blocks.length>=y)return!1;if(u.x=f,u.z=p,u.reach=m,u.pad=d,!this.blocks.length)for(let t of e)t.n=0;let b=[],x=[],S=new Map,ee=e.map(e=>e.n);for(let e of this.blocks)e.x<h||e.x>g||e.z<_||e.z>v?(x.push(e),this.stale.delete(sr(e.x,e.z))):S.set(sr(e.x,e.z),e);let C=[];for(let e=_;e<=v;e++)for(let t=h;t<=g;t++){let n=sr(t,e);(!S.has(n)||this.stale.has(n))&&C.push([t,e])}C.length>s&&C.sort((e,t)=>Math.max(Math.abs(e[0]-f),Math.abs(e[1]-p))-Math.max(Math.abs(t[0]-f),Math.abs(t[1]-p))),C.length>s&&(C.length=s);for(let[e,t]of C){let n=sr(e,t),r=S.get(n);r&&(x.push(r),S.delete(n),this.stale.delete(n))}for(let e of this.blocks)S.has(sr(e.x,e.z))&&b.push(e);for(let[t,n]of C){let r=e.map(e=>e.n),o={x:t,z:n,runs:[],box:[]};a(t*c,n*c,t<l?Math.min(i,(t+1)*c):(t+1)*c,n<l?Math.min(i,(n+1)*c):(n+1)*c),e.forEach((e,t)=>{let n=e.n-r[t],i=$n();n&&e.bound(r[t],n,i),o.runs.push(n?[r[t],n]:[]),o.box.push(i)}),b.push(o)}return this.blocks=b,e.forEach((e,t)=>{let n=lr(t,e,b,x),r=$n();n.push(ee[t],Math.max(0,e.n-ee[t]));for(let e of b)if(e.runs[t].length){let n=e.box[t];for(let e=0;e<3;e++)r[e]=Math.min(r[e],n[e]),r[e+3]=Math.max(r[e+3],n[e+3])}e.end(or(n),r)}),!0}};function lr(e,t,n,r){let i=[],a=0;for(let t of n){let n=t.runs[e];for(let e=1;e<n.length;e+=2)a+=n[e]}if(t.ordered){let r=0,a=0,o=0,s=0,c=()=>{s&&a!==o&&(t.move(a,o,s),i.push(o,s))};for(let t of n){let n=t.runs[e];n.length&&(n[0]===a+s?s+=n[1]:(c(),a=n[0],o=r,s=n[1]),n[0]=r,r+=n[1])}c()}else{let o=[],s=[];for(let t of r){let n=t.runs[e];for(let e=0;e<n.length;e+=2)n[e]<a&&o.push([n[e],Math.min(n[e]+n[e+1],a)])}for(let t of n){let n=t.runs[e];for(let e=0;e<n.length;e+=2){let t=n[e],r=t+n[e+1];r<=a||(s.push([Math.max(t,a),r,n]),t<a?n[e+1]=a-t:(n.splice(e,2),e-=2))}}o.sort((e,t)=>e[0]-t[0]),s.sort((e,t)=>e[0]-t[0]);let c=s.length-1;for(let[e,n]of o)for(let r=e;r<n;){let e=s[c],a=Math.min(n-r,e[1]-e[0]),o=e[2],l=o.length;e[1]-=a,t.move(e[1],r,a),i.push(r,a),l&&o[l-2]+o[l-1]===r?o[l-1]+=a:o.push(r,a),r+=a,e[1]===e[0]&&c--}}return t.n=a,i}var ur=[[`iPos`,3],[`iSize`,4],[`iUv`,4],[`iTint`,3],[`iAnchor`,3]],dr=[...ur,[`iLookPos`,2]],fr=`
float floraClipDepth(vec3 world, vec3 foot, float bias, float w) {
  vec2 forward = -vec2(viewMatrix[0][2], viewMatrix[2][2]);
  float fl = length(forward);
  if (fl < 1e-3 || w <= 0.0 || projectionMatrix[2][3] >= -0.5) return uprightDepth(world, foot, bias) * w;
  forward /= fl;
  vec2 right = vec2(-forward.y, forward.x);
  float along = dot(foot.xz, forward);
  float ranked = (floor(along * 16.0) + fract(dot(foot.xz, right) / 8.0)) / 16.0;
  float plane = dot(foot.xz - cameraPosition.xz, forward) - bias + (ranked - along);
  float den = dot(world.xz - cameraPosition.xz, forward);
  if (plane < 1e-3 || den < 1e-3) return uprightDepth(world, foot, bias) * w;
  return clamp(-projectionMatrix[2][2] * w + projectionMatrix[3][2] * den / plane, -w, w);
}
`,pr=(e=!1)=>`
  attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iUv;
  varying vec2 vUv; ${e?`flat out`:`varying`} vec3 vFoot; varying vec4 vRect;
  #include <fog_pars_vertex>
  vec3 camRight() { return vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); }
  vec3 camUp() { return vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); }
`,mr=class{root=new ae;stand;lie;slots;constructor(e,t=32768,n=.5,r=!1,i=!0,a=!1){this.stand=new hr(t,a?dr:ur,R(new C({uniforms:p.merge([O.fog,{map:{value:null},bias:{value:n}}]),vertexShader:`${pr(!0)}
        uniform float bias; attribute vec3 iTint; attribute vec3 iAnchor; varying vec3 vTint;
        ${Te}
        #ifdef FLORA_DEPTH_TIES
          ${fr}
          attribute vec2 iLookPos; varying vec2 vLookPos;
        #endif
        void main() {
          vUv = iUv.xy + uv * iUv.zw; vRect = ${ut}; vTint = iTint; vFoot = iPos;
          #ifdef FLORA_DEPTH_TIES
            vLookPos = iLookPos;
          #endif
          vec3 world = iPos + camRight() * position.x * iSize.x + camUp() * (position.y * iSize.y - iSize.z);
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          /* depth: the upright plane through the anchor, as the people and Pokémon standing among the trees sort */
          #ifdef FLORA_DEPTH_TIES
            gl_Position.z = floraClipDepth(world, iAnchor, bias, gl_Position.w);
          #else
            gl_Position.z = uprightDepth(world, iAnchor, bias) * gl_Position.w;
          #endif
          #include <fog_vertex>
        }`,fragmentShader:`
        uniform sampler2D map; varying vec2 vUv; varying vec3 vTint; flat in vec3 vFoot; varying vec4 vRect;
        #ifdef FLORA_DEPTH_TIES
          varying vec2 vLookPos;
        #endif
        ${L}
        ${F}
        ${at}
        #include <fog_pars_fragment>
        void main() {
          float cap = snowCap(map, vUv, vRect);
          vec4 c = spriteHd > 0.5 ? spriteSample(map, vUv, vRect) : texture2D(map, vUv);
          if (c.a < 0.5) discard;
          /* the season: each tree's leaves in its colours, snow on the top of each clump in winter (SEASON_GLSL), none in a cave's shelter or by a hot spring (seasonWarmAt, as the ground) */
          #ifdef NO_SEASON
            vec3 col = c.rgb * vTint;
          #else
            #ifdef FLORA_DEPTH_TIES
              vec2 lookPos = vLookPos;
            #else
              vec2 lookPos = vFoot.xz;
            #endif
            vec3 col = seasonSprite(c.rgb * vTint, cap * step(seasonWarmAt(vFoot.xz), 0.35 + 0.3 * seasonHash(floor(lookPos * 2.0))), seasonHash(floor(lookPos)), vUv * vec2(textureSize(map, 0)));
          #endif
          gl_FragColor = vec4(wetTint(col, wetInfo.y * 0.5) * darkAt(vFoot), 1.0); /* the crowns darken a step in the rain, and in a cave away from the trainer (WORLD_GLSL) */
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,defines:{...i?{}:{NO_SEASON:``},...a?{FLORA_DEPTH_TIES:``}:{}},fog:!0})),e,0),this.lie=new hr(t,ur,R(new C({uniforms:p.merge([O.fog,{map:{value:null}}]),vertexShader:`${pr()}
        void main() {
          vUv = iUv.xy + uv * iUv.zw; vRect = ${ut}; vFoot = iPos;
          vec3 r = camRight(); r = normalize(vec3(r.x, 0.0, r.z)); vec3 away = vec3(r.z, 0.0, -r.x);
          vec3 world = iPos + r * position.x * iSize.x + away * (position.y - 0.5) * iSize.y + vec3(0.0, iSize.z, 0.0);
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #ifdef SHADOWS_ONLY
            /* a flat shadow wider than a ground cell: depth pulled toward the camera, as ShadowBatch's, so a slope never swallows it */
            vec4 pulled = projectionMatrix * viewMatrix * vec4(world + normalize(cameraPosition - world) * 0.3, 1.0);
            gl_Position.z = pulled.z / pulled.w * gl_Position.w;
          #endif
          #include <fog_vertex>
        }`,fragmentShader:`
        uniform sampler2D map; varying vec2 vUv; varying vec3 vFoot; varying vec4 vRect;
        ${L}
        ${F}
        #include <fog_pars_fragment>
        void main() {
          vec4 c = spriteHd > 0.5 ? spriteSample(map, vUv, vRect) : texture2D(map, vUv);
          if (c.a < 0.02) discard;
          gl_FragColor = vec4(c.rgb * darkAt(vFoot), c.a); /* dark in a cave away from the trainer, as the ground under it */
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,defines:{SPRITE_SOFT_ALPHA:``,...r?{SHADOWS_ONLY:``}:{}},fog:!0,transparent:!0,depthWrite:!1})),e,0,!r),this.lie.mesh.material.polygonOffset=!0,this.lie.mesh.material.polygonOffsetFactor=-2,this.lie.mesh.material.polygonOffsetUnits=-4,this.lie.mesh.renderOrder=.5,this.root.add(this.lie.mesh,this.stand.mesh),this.slots=[this.stand,this.lie]}begin(){this.stand.n=0,this.lie.n=0}stand1(e,t,n,r,i,a,o=0,s=1,c=1,l=1,u=t,d=n,f=r,p=t,m=r){gr(this.stand,e,t,n,r,i,a,o,s,c,l,u,d,f,p,m)}lie1(e,t,n,r,i,a,o=.04){gr(this.lie,e,t,n,r,i,a,o)}end(){this.stand.end(),this.lie.end()}dispose(){for(let e of[this.stand,this.lie])e.mesh.geometry.dispose(),e.mesh.material.dispose();this.root.clear()}},hr=class{capacity;layout;pad;ordered;mesh;n=0;a=[];attrs=[];constructor(e,t,n,r,i,a=!1){this.capacity=e,this.layout=t,this.pad=i,this.ordered=a,n.uniforms.map.value=r,ct(n),this.mesh=new g(this.alloc(),n),this.mesh.visible=!1,this.mesh.userData.outline=!1}alloc(){let e=this.layout.map(([,e],t)=>{let n=new Float32Array(this.capacity*e);return n.set(this.a[t]??[]),n}),[t,n]=vt(this.layout.map(([t,n],r)=>[t,e[r],n]));return this.a=e,this.attrs=n,t.boundingSphere=new oe,t}next(){if(this.n===this.capacity){let e=this.mesh.geometry;this.capacity*=2,this.mesh.geometry=this.alloc(),e.dispose()}return this.n++}move(e,t,n){for(let r of this.attrs)r.array.copyWithin(t*r.itemSize,e*r.itemSize,(e+n)*r.itemSize)}bound(e,t,n){let r=this.a[0],i=this.a[1],a=this.layout[0][1],[o,s,c,l,u,d]=n;for(let n=e;n<e+t;n++){let e=n*a,t=Math.max(i[n*4],i[n*4+1])+this.pad,f=r[e],p=r[e+1],m=r[e+2];o=Math.min(o,f-t),s=Math.min(s,p-t),c=Math.min(c,m-t),l=Math.max(l,f+t),u=Math.max(u,p+t),d=Math.max(d,m+t)}n[0]=o,n[1]=s,n[2]=c,n[3]=l,n[4]=u,n[5]=d}end(e,t){let n=this.mesh.geometry,r=this.n;if(n.instanceCount=r,this.mesh.visible=r>0,r){for(let t of this.attrs)ir(t,r,e);if(!t){let e=$n();this.bound(0,r,e),t=e}er(n.boundingSphere,t)}}};function gr(e,t,n,r,i,a,o,s,c=1,l=1,u=1,d=n,f=r,p=i,m=n,h=i){let g=e.next(),_=e.a[0],v=e.a[1],y=e.a[2],b=e.a[3],x=e.a[4];_[g*3]=n,_[g*3+1]=r,_[g*3+2]=i,v[g*4]=a,v[g*4+1]=o,v[g*4+2]=s,y[g*4]=t.u,y[g*4+1]=t.v,y[g*4+2]=t.w,y[g*4+3]=t.h,b[g*3]=c,b[g*3+1]=l,b[g*3+2]=u,x[g*3]=d,x[g*3+1]=f,x[g*3+2]=p;let S=e.a[5];S&&(S[g*2]=m,S[g*2+1]=h)}var _r=new oe,vr=new o;function yr(e,t,n,r){let i=e.geometry,a=e.instanceMatrix.array;i.boundingSphere||i.computeBoundingSphere();for(let e=t;e<t+n;e++){let{center:t,radius:n}=_r.copy(i.boundingSphere).applyMatrix4(vr.fromArray(a,e*16));r[0]=Math.min(r[0],t.x-n),r[1]=Math.min(r[1],t.y-n),r[2]=Math.min(r[2],t.z-n),r[3]=Math.max(r[3],t.x+n),r[4]=Math.max(r[4],t.y+n),r[5]=Math.max(r[5],t.z+n)}}function br(e,t){let n=e=>{let n=new c(new Float32Array(t*e.itemSize),e.itemSize).setUsage(k);return n.array.set(e.array),n};e.dispose(),e.instanceMatrix=n(e.instanceMatrix),e.instanceColor&&=n(e.instanceColor)}var xr=new o,Sr=new o,Cr=new i,wr=new i,Tr=new ue,Er=new i(0,1,0),Dr=class{capacity;scale;root=new ae;parts=[];n=0;ordered;constructor(e,t=2048,n=1,r=!1){this.capacity=t,this.scale=n,e.updateMatrixWorld(!0);let i=new o().copy(e.matrixWorld).invert(),a=new o().makeScale(1,1,-1);e.traverse(e=>{if(!(e instanceof g))return;let n=new o().multiplyMatrices(i,e.matrixWorld),s=(n,r)=>{let i=new d(e.geometry,n,t);i.count=0,i.visible=!1,i.instanceMatrix.setUsage(k),this.parts.push({mesh:i,local:r}),this.root.add(i)};if(s(e.material,n),r){let t=(Array.isArray(e.material)?e.material:[e.material]).map(e=>{let t=e.clone();return t.side=e.side===1?0:1,t.onBeforeCompile=e.onBeforeCompile,t});s(Array.isArray(e.material)?t:t[0],new o().multiplyMatrices(a,n))}}),this.ordered=this.parts.some(({mesh:e})=>(Array.isArray(e.material)?e.material:[e.material]).some(e=>e.transparent))}begin(){this.n=0}add(e,t,n,r=1,i=0){if(this.n===this.capacity){this.capacity*=2;for(let{mesh:e}of this.parts)br(e,this.capacity)}xr.compose(Cr.set(e,t,n),Tr.setFromAxisAngle(Er,i),wr.setScalar(r*this.scale));for(let e of this.parts)e.mesh.setMatrixAt(this.n,Sr.multiplyMatrices(xr,e.local));this.n++}move(e,t,n){for(let{mesh:r}of this.parts)r.instanceMatrix.array.copyWithin(t*16,e*16,(e+n)*16)}bound(e,t,n){for(let{mesh:r}of this.parts)yr(r,e,t,n)}end(e,t){for(let{mesh:n}of this.parts)n.count=this.n,n.visible=this.n>0,this.n&&(ir(n.instanceMatrix,this.n,e),t?er(n.boundingSphere??=new oe,t):n.computeBoundingSphere())}},Or=.3,Y=e=>{let t=new te(e);return[t.r,t.g,t.b]},X={trunk:Y(8016432),stumpTop:Y(12159575),palmTrunk:Y(10253384),palmDark:Y(8740923),green:Y(5025616),greenDark:Y(4033344),leafTop:Y(7127626),frond:Y(6274890),frondUnder:Y(4628538),pine:Y(3046735),pineDark:Y(2451018),rock:Y(9273720),rockTop:Y(10721936)},kr=e=>[-e[0],-e[1],-e[2]],Ar=e=>{let t=1/(Math.hypot(...e)||1);return[e[0]*t,e[1]*t,e[2]*t]},jr=(e,t)=>[(e[0]+t[0])/2,(e[1]+t[1])/2,(e[2]+t[2])/2],Mr=(e,t,n)=>[(e[0]+t[0]+n[0])/3,(e[1]+t[1]+n[1])/3,(e[2]+t[2]+n[2])/3],Nr=class{pos=[];nrm=[];col=[];tri(e,t,n,r,i,a){let o=nr(tr(t,e),tr(n,e)),s=i!==void 0&&rr(o,tr(Mr(e,t,n),i))<0,c=Ar(s?kr(o):o),l=a!==void 0&&c[1]>Or?a:r;for(let r of s?[e,n,t]:[e,t,n])this.pos.push(r),this.nrm.push(c),this.col.push(l)}toGeometry(){let e=Math.min(...this.pos.map(e=>e[1])),t=new S;return t.setAttribute(`position`,new m(this.pos.flatMap(([t,n,r])=>[t,n-e,r]),3)),t.setAttribute(`normal`,new m(this.nrm.flat(),3)),t.setAttribute(`color`,new m(this.col.flat(),3)),t}};function Z(e,t,n){let r=t/n*Math.PI*2;return[e.c[0]+Math.cos(r)*e.r,e.c[1],e.c[2]+Math.sin(r)*e.r]}function Q(e,t,n,r,i,a=i){let o=jr(t.c,n.c);for(let s=0;s<r;s++){let c=(s+1)%r,l=s%2==1?a:i,u=Z(t,s,r),d=Z(t,c,r);if(n.r===0)e.tri(u,d,n.c,l,o);else{let t=Z(n,c,r),i=Z(n,s,r);e.tri(u,d,t,l,o),e.tri(u,t,i,l,o)}}}function $(e,t,n,r,i){for(let a=0;a<n;a++)e.tri(t.c,Z(t,a,n),Z(t,(a+1)%n,n),r,i)}function Pr(e){let t=Math.sin(e[0]*12.9898+e[1]*78.233+e[2]*37.719)*43758.5453;return(t-Math.floor(t))*2-1}function Fr(e,t,n,r,i,a,o){let s=e=>{let t=1+i*Pr(e);return[n[0]+e[0]*t*r[0],n[1]+e[1]*t*r[1],n[2]+e[2]*t*r[2]]};for(let[r,i,c]of t)e.tri(s(r),s(i),s(c),a,n,o)}function Ir(e,t,n,r){e.tri(t,n,r,X.frondUnder,void 0,X.frond),e.tri(t,r,n,X.frondUnder,void 0,X.frond)}function Lr(e){let t=e.getAttribute(`position`),n=e=>[t.getX(e),t.getY(e),t.getZ(e)],r=[];for(let e=0;e<t.count;e+=3)r.push([n(e),n(e+1),n(e+2)]);return r}var Rr=Lr(new ie(1,0)),zr=Lr(new x(1,0));function Br(){let e=new Nr,t={c:[0,0,0],r:.24};return Q(e,t,{c:[0,1.9,0],r:.17},6,X.trunk),$(e,t,6,X.trunk,[0,.95,0]),Fr(e,Rr,[0,2.4,0],[1,.9,1],.04,X.green,X.leafTop),Fr(e,Rr,[.34,2.45,.12],[.66,.6,.66],.04,X.greenDark,X.leafTop),Fr(e,Rr,[-.34,2.3,-.28],[.62,.56,.62],.04,X.green,X.leafTop),e.toGeometry()}function Vr(){let e=new Nr,t={c:[0,0,0],r:.14};Q(e,t,{c:[0,1,0],r:.14},6,X.trunk),$(e,t,6,X.trunk,[0,.5,0]);for(let[t,n,r]of[[.7,1,2],[1.45,.78,2.7],[2.2,.56,3.6]]){let i={c:[0,t,0],r:n};Q(e,i,{c:[0,r,0],r:0},6,X.pineDark,X.pine),$(e,i,6,X.pineDark,[0,(t+r)/2,0])}return e.toGeometry()}function Hr(){let e=new Nr,t={c:[0,0,0],r:.2},n={c:[.12,1.1,.03],r:.18},r={c:[.26,2.2,.06],r:.16},i={c:[.34,3.15,.08],r:.14};Q(e,t,n,6,X.palmTrunk),Q(e,n,r,6,X.palmDark),Q(e,r,i,6,X.palmTrunk),$(e,t,6,X.palmTrunk,jr(t.c,n.c)),$(e,i,6,X.palmTrunk,jr(r.c,i.c));for(let t=0;t<6;t++){let n=t*Math.PI/3+.3,r=Math.cos(n),a=Math.sin(n),o=(e,t,n)=>[i.c[0]+r*e-a*n,i.c[1]+t,i.c[2]+a*e+r*n],s=o(0,0,.06),c=o(0,0,-.06),l=o(.42,.22,.13),u=o(.42,.22,-.13),d=o(.72,-.28,0);Ir(e,s,l,u),Ir(e,s,u,c),Ir(e,l,d,u)}return e.toGeometry()}function Ur(){let e=new Nr;return Fr(e,Rr,[0,.45,0],[.66,.53,.66],.04,X.greenDark,X.leafTop),Fr(e,Rr,[.34,.3,-.12],[.36,.3,.36],.04,X.green,X.leafTop),e.toGeometry()}function Wr(){let e=new Nr;return Fr(e,zr,[0,.47,0],[.62,.47,.58],.12,X.rock,X.rockTop),e.toGeometry()}function Gr(){let e=new Nr,t={c:[0,0,0],r:.44},n={c:[0,.7,0],r:.4};return Q(e,t,n,6,X.trunk),$(e,t,6,X.trunk,jr(t.c,n.c)),$(e,n,6,X.stumpTop,jr(t.c,n.c)),e.toGeometry()}function Kr(e){switch(e){case 0:return Br();case 1:return Vr();case 2:return Hr();case 3:return Ur();case 4:return Wr();case 5:return Gr();default:throw RangeError(`unknown flora kind ${e}`)}}var qr=new i(0,1,0),Jr=new i,Yr=new i,Xr=new ue,Zr=new o,Qr=new te,$r=class{root=new ae;meshes=[];used=[,,,,,,].fill(0);material=gt(new a({vertexColors:!0,flatShading:!0}));slots;constructor(e=4096){for(let t=0;t<6;t++){let n=new d(Kr(t),this.material,e),r=new c(new Float32Array(e*3).fill(1),3);n.count=0,n.instanceMatrix.setUsage(k),n.instanceColor=r.setUsage(k),this.meshes.push(n),this.root.add(n)}let t=this.used;this.slots=this.meshes.map((e,n)=>({get n(){return t[n]},set n(e){t[n]=e},move:(t,n,r)=>{e.instanceMatrix.array.copyWithin(n*16,t*16,(t+r)*16),e.instanceColor.array.copyWithin(n*3,t*3,(t+r)*3)},bound:(t,n,r)=>yr(e,t,n,r),end:(e,t)=>this.endKind(n,e,t)}))}begin(){this.used.fill(0);for(let e of this.meshes)e.count=0}add(e,t,n,r,i=1,a=0,o=1){let s=this.meshes[e],c=this.used[e];s&&c!==void 0&&(c===s.instanceMatrix.count&&br(s,c*2),Zr.compose(Jr.set(t,n,r),Xr.setFromAxisAngle(qr,a),Yr.setScalar(i)),s.setMatrixAt(c,Zr),s.setColorAt(c,Qr.setScalar(o)),this.used[e]=c+1)}end(){for(let e=0;e<this.meshes.length;e++)this.endKind(e)}endKind(e,t,n){let r=this.meshes[e],i=this.used[e]??0;r.count=i,i!==0&&(ir(r.instanceMatrix,i,t),r.instanceColor&&ir(r.instanceColor,i,t),n?er(r.boundingSphere??=new oe,n):r.computeBoundingSphere())}dispose(){for(let e of this.meshes)e.geometry.dispose(),e.dispose();this.material.dispose(),this.root.clear()}},ei=.15,ti=class{rest;root=new ae;tufts;beds;parts=Array.from({length:16},()=>new r);uniforms;slots;constructor(e,t,n,r=32768,i=.45){this.rest=t,this.uniforms={time:{value:0},parts:{value:this.parts}};let a=R(new C({uniforms:p.merge([O.fog,{map:{value:null},bias:{value:i},bentOff:{value:[n.u-t.u,n.v-t.v]},time:{value:0},parts:{value:[]}}]),vertexShader:`
        attribute vec4 iPos; attribute vec4 iSize; attribute vec4 iUv;
        uniform float bias; uniform vec2 bentOff; uniform float time; uniform vec4 parts[16];
        varying vec2 vUv; varying float vShade; varying vec3 vFoot; varying vec4 vRect;
        ${I}
        #include <fog_pars_vertex>
        void main() {
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); r = normalize(vec3(r.x, 0.0, r.z) + vec3(1e-5, 0.0, 0.0));
          vec2 push = vec2(0.0); float bend = 0.0;
          for (int k = 0; k < 16; k++) {
            vec4 p = parts[k];
            if (p.z > 0.0) {
              vec2 d = iPos.xz - p.xy; float L = length(d);
              if (L < p.z) { float f = 1.0 - L / p.z; push += (L > 0.001 ? d / L : vec2(0.0, 1.0)) * f; bend = max(bend, f); }
            }
          }
          /* iPos.w: the sway phase, plus a tuft's growing time in eighths of a second (0 grown): it pops up, a little past full, and settles */
          float born = floor(iPos.w) / 8.0, g = born > 0.0 ? clamp((time - born) * 3.0, 0.0, 1.0) : 1.0, grow = g + 0.6 * sin(3.1416 * g) * g;
          float dip = craterAt(iPos.xz); grow *= 1.0 - smoothstep(0.02, 0.1, -dip); /* burnt off a crater's bowl, back as it heals */
          float top = position.y, sway = sin(time * 1.7 + iPos.w * 6.2832 + iPos.x * 0.31 + iPos.z * 0.17) * 0.05 * iSize.y;
          vec3 world = iPos.xyz + r * position.x * iSize.x * grow;
          world.y += dip;
          world.y += top * iSize.y * grow * (1.0 - 0.3 * min(bend * 1.5, 1.0)) - iSize.z;
          world.xz += (push * 0.5 * iSize.y + vec2(sway, sway * 0.4)) * top;
          vUv = iUv.xy + uv * iUv.zw + (bend > 0.25 ? bentOff : vec2(0.0));
          vRect = ${ut} + (bend > 0.25 ? vec4(bentOff, bentOff) : vec4(0.0)); /* a bent frame samples the frame beside it */
          vShade = iSize.w * mix(0.74, 1.0, top); vFoot = iPos.xyz;
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vec4 b = projectionMatrix * viewMatrix * vec4(world + normalize(cameraPosition - world) * bias, 1.0);
          gl_Position.z = b.z / b.w * gl_Position.w;
          #include <fog_vertex>
        }`,fragmentShader:`
        uniform sampler2D map; varying vec2 vUv; varying float vShade; varying vec3 vFoot; varying vec4 vRect;
        ${F}
        ${L}
        ${at}
        #include <fog_pars_fragment>
        void main() {
          float cap = snowCap(map, vUv, vRect) * step(seasonWarmAt(vFoot.xz), 0.35 + 0.3 * seasonHash(floor(vFoot.xz * 2.0))); /* none on the tufts a hot spring has thawed round (seasonWarmAt) */
          vec4 c = spriteHd > 0.5 ? spriteSample(map, vUv, vRect) : texture2D(map, vUv);
          if (c.a < 0.5) discard;
          vec3 col = seasonSprite(c.rgb * vShade, cap, seasonHash(floor(vFoot.xz * 0.25)), vUv * vec2(textureSize(map, 0))); /* the season's grass, snow on its tips (SEASON_GLSL) */
          gl_FragColor = vec4(wetTint(col, wetInfo.y * 0.5) * darkAt(vFoot), 1.0); /* a step darker in the rain, and dark in a cave away from the trainer (WORLD_GLSL) */
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,fog:!0}));a.uniforms.time=this.uniforms.time,a.uniforms.parts=this.uniforms.parts,this.tufts=new hr(r,ni,a,e,.5);let o=R(new C({uniforms:p.merge([O.fog,{map:{value:null}}]),vertexShader:`
        attribute vec4 iPos; attribute vec4 iSize; attribute vec4 iUv;
        varying vec2 vUv; varying float vShade; varying vec3 vFoot; varying vec4 vRect;
        ${I}
        #include <fog_pars_vertex>
        void main() {
          /* the quad's far edge toward -z, so it faces up (the quad is wound for +z) and the art reads the right way up */
          float a = iPos.w * 1.5708; vec3 ax = vec3(cos(a), 0.0, sin(a)), az = vec3(ax.z, 0.0, -ax.x);
          vec3 world = iPos.xyz + ax * position.x * iSize.x + az * (position.y - 0.5) * iSize.y + vec3(0.0, iSize.z, 0.0);
          { float dip = craterAt(iPos.xz); world = mix(world, iPos.xyz, smoothstep(0.02, 0.1, -dip)); world.y += dip; } /* burnt off a crater's bowl */
          vUv = iUv.xy + uv * iUv.zw; vRect = ${ut}; vShade = iSize.w; vFoot = iPos.xyz;
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          /* pulled toward the camera in depth, as the tufts are: the outline pass lays the ground's depth again from a texture, which a polygon offset does not clear */
          vec4 b = projectionMatrix * viewMatrix * vec4(world + normalize(cameraPosition - world) * ${ei.toFixed(2)}, 1.0);
          gl_Position.z = b.z / b.w * gl_Position.w;
          #include <fog_vertex>
        }`,fragmentShader:`
        uniform sampler2D map; varying vec2 vUv; varying float vShade; varying vec3 vFoot; varying vec4 vRect;
        ${F}
        ${L}
        #include <fog_pars_fragment>
        void main() {
          vec4 c = spriteHd > 0.5 ? spriteSample(map, vUv, vRect) : texture2D(map, vUv);
          if (c.a < 0.5) discard;
          vec3 col = seasonLeaf(c.rgb * vShade, seasonHash(floor(vFoot.xz * 0.25)), 0.0); float trod; float snow = seasonSnowAt(vFoot.xz, 1.0, 0.0, trod) - seasonWarmAt(vFoot.xz) * 1.7; /* a bed lies flat: the season's grass, and in winter the snow over it as over the ground, thawed round a hot spring (SEASON_GLSL) */
          if (snow > 0.0) col = seasonSnowTone(vFoot.xz * 16.0 + vUv * 64.0, snow < 0.06 ? 1.0 : 0.0, trod);
          gl_FragColor = vec4(wetTint(col, wetInfo.y * 0.5) * darkAt(vFoot), 1.0); /* a step darker in the rain, and dark in a cave away from the trainer (WORLD_GLSL) */
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,fog:!0,depthWrite:!1}));this.beds=new hr(r>>1,ni,o,e,.5,!0),this.beds.mesh.renderOrder=.5,this.root.add(this.beds.mesh,this.tufts.mesh),this.slots=[this.tufts,this.beds]}begin(){this.tufts.n=0,this.beds.n=0}tuft(e,t,n,r,i,a,o,s=1,c=0){ri(this.tufts,this.rest,e,t,n,o+(c>0?Math.max(1,Math.floor(c*8)):0),r,i,a,s)}bed(e,t,n,r,i,a,o,s=1){ri(this.beds,e,t,n,r,o,i,a,.04,s)}end(){this.tufts.end(),this.beds.end()}get count(){return this.tufts.n}part(e){for(let t=0;t<16;t++){let n=t*3;n+2<e.length?this.parts[t].set(e[n],e[n+1],e[n+2],0):this.parts[t].set(0,0,0,0)}}tick(e){this.uniforms.time.value=e}dispose(){for(let e of[this.tufts,this.beds])e.mesh.geometry.dispose(),e.mesh.material.dispose();this.root.clear()}},ni=[[`iPos`,4],[`iSize`,4],[`iUv`,4]];function ri(e,t,n,r,i,a,o,s,c,l){let u=e.next()*4,d=e.a[0],f=e.a[1],p=e.a[2];d[u]=n,d[u+1]=r,d[u+2]=i,d[u+3]=a,f[u]=o,f[u+1]=s,f[u+2]=c,f[u+3]=l,p[u]=t.u,p[u+1]=t.v,p[u+2]=t.w,p[u+3]=t.h}async function ii(e,t,n,r){let i=e.getContext();if(i.isContextLost())return;if(e.extensions.has(`KHR_parallel_shader_compile`)){let i=Promise.resolve();(r??(e=>e()))(()=>{i=e.compileAsync(t,n)});let a=e.domElement,o=()=>{},s=new Promise(e=>{o=e,a.addEventListener(`webglcontextlost`,o,{once:!0})});await Promise.race([i,s]),a.removeEventListener(`webglcontextlost`,o);return}let a=new Set(e.info.programs??[]);for(let o of ai(t)){if(i.isContextLost())return;if(!oi(o,t))continue;let s=o.material;if(!r&&(Array.isArray(s)?s:[s]).every(t=>e.properties.get(t).currentProgram))continue;r?r(()=>e.compile(o,n,t)):e.compile(o,n,t);let c=!1;for(let t of e.info.programs??[])a.has(t)||(a.add(t),t.getUniforms(),c=!0);c&&await new Promise(e=>setTimeout(e,0))}}function ai(e){let t=[],n=new Set;return e.traverse(e=>{let r=e;if(!(r.isMesh||r.isPoints||r.isLine||r.isSprite)||!r.material)return;let i=Array.isArray(r.material)?r.material:[r.material],a=r.geometry,o=a?[...Object.keys(a.attributes),...Object.keys(a.morphAttributes).map(e=>`m:${e}`)].sort().join(`,`):``,s=`${i.map(e=>e.uuid).join(`+`)}|${r.isInstancedMesh?r.instanceColor?`ic`:`i`:``}${r.isSkinnedMesh?`s`:``}${r.isBatchedMesh?`b`:``}${r.isPoints?`p`:r.isLine?`l`:r.isSprite?`sp`:``}|${o}`;n.has(s)||(n.add(s),t.push(r))}),t}var oi=(e,t)=>{let n=e;for(;n&&n!==t;)n=n.parent;return n===t},si=1<<30,ci=1<<31,li=-1073741824,ui=10,di=new WeakMap,fi=e=>{let t=e.children,n=t.length,r=n?t[n-1].uuid:``,i=n>0&&di.get(e)!==r;i&&di.set(e,r);for(let e=0;e<n;e++)i=fi(t[e])||i;return i},pi=e=>!e.transparent&&e.depthWrite&&e.visible&&e.userData.outline!==!1;function mi(e){let t=e;return!t.isMesh||e.userData.outline===!1?!1:Array.isArray(t.material)?t.material.length>0&&t.material.every(pi):pi(t.material)}function hi(e){e.traverse(e=>{let t=e.layers;if(!(t.mask&1)){t.mask&=1073741823;return}let n=e.isMesh||e.isPoints||e.isLine||e.isSprite?mi(e)?si:ci:li;t.mask=t.mask&1073741823|n})}var gi=`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,_i=`
  uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tMask;
  uniform vec2 size; uniform float near; uniform float far; uniform float gamePx; uniform float focus; uniform float pixTan;
  uniform float tone; uniform float creaseAlpha; uniform float minStep; uniform float foldCos; uniform vec2 creaseCos;
  float viewZ(float d) { return near * far / (far - d * (far - near)); }
  /* 1 / view depth, which is linear in the depth buffer's value (no division per tap) and across a plane on screen */
  float wAt(ivec2 p) { return (far - texelFetch(tDepth, clamp(p, ivec2(0), ivec2(size) - 1), 0).r * (far - near)) / (near * far); }
  /* the view-space point under pixel p at view depth 1 / w */
  vec3 at(ivec2 p, float w) { return vec3((vec2(p) + 0.5 - 0.5 * size) * pixTan, -1.0) / w; }
  vec3 inked(vec3 c) { return c * tone; }
  /* the line's coverage at pixel p */
  float edge(ivec2 p) {
    float d0 = texelFetch(tDepth, p, 0).r;
    if (d0 >= 1.0) return 0.0; /* the sky: never on a line */
    float z0 = viewZ(d0), w0 = 1.0 / z0;
    vec3 P0 = at(p, w0);
    float T = clamp(gamePx * focus / z0, 1.0, gamePx * 1.5);
    #ifdef SNAP
      T = floor(T + 0.5);
    #endif
    float a = 0.0;
    vec2 dirs[4] = vec2[4](vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(0.7071, 0.7071), vec2(0.7071, -0.7071));
    for (int i = 0; i < 4; i++) {
      for (int k = 0; k < 2; k++) {
        float r = k == 0 ? T : max(1.0, floor(T * 0.5 + 0.5));
        if (k == 1 && (i > 1 || r >= T)) continue; /* the half-width taps (thin gaps, creases) along the axes only */
        ivec2 o = ivec2(round(dirs[i] * r));
        float wa = wAt(p + o), wb = wAt(p - o);
        /* how far each tap lies behind the plane through p and the opposite tap, in pixel footprints at p's depth */
        float rel = max((2.0 * w0 - wb) - wa, (2.0 * w0 - wa) - wb) / w0, dev = rel / (r * pixTan);
        if (rel <= 0.0) continue; /* flat or concave: never a line */
        /* how sharply the surface folds there in the world: the angle between the steps p takes to either tap, so rolling
           ground seen at a slant (whose depth bends by many footprints over a gentle fold) is not a crease */
        float fold = dot(normalize(at(p + o, wa) - P0), normalize(P0 - at(p - o, wb)));
        if (fold > foldCos) continue;
        if (dev > 8.0 && rel * z0 > minStep) return 1.0; /* a silhouette: the depth falls away behind, by more than a floor's layers */
        if (k == 1 || T <= 1.0) a = max(a, creaseAlpha * (1.0 - smoothstep(creaseCos.y, creaseCos.x, fold))); /* a convex crease, as sharp as a wall's corner: a facet of rough ground folds less and fades out */
      }
    }
    return a;
  }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec3 c = texelFetch(tColor, p, 0).rgb;
    #ifdef MASK
      float a = edge(p);
      gl_FragColor = vec4(inked(c) * a, a); /* premultiplied: the tent spreads the colour with the coverage */
      return;
    #else
      #ifdef SOFT
        vec2 uv = gl_FragCoord.xy / size, h = 0.5 / size;
        vec4 m = 0.25 * (texture2D(tMask, uv + vec2(-h.x, -h.y)) + texture2D(tMask, uv + vec2(h.x, -h.y)) + texture2D(tMask, uv + vec2(-h.x, h.y)) + texture2D(tMask, uv + vec2(h.x, h.y)));
        c = c * (1.0 - m.a) + m.rgb;
      #else
        float a = edge(p);
        c = mix(c, inked(c), a);
      #endif
      gl_FragDepth = texelFetch(tDepth, p, 0).r;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    #endif
  }`,vi=`
  uniform sampler2D tColor; uniform vec2 size; uniform float sea; uniform float clock; uniform float gamePx;
  void main() {
    vec2 p = gl_FragCoord.xy, g = floor(p / gamePx);
    float dx = sin(g.y * 0.21 + clock * 1.7) + 0.5 * sin(g.y * 0.53 - clock * 1.1), dy = 0.5 * sin(g.x * 0.17 + clock * 1.3);
    vec2 at = p + floor(vec2(dx, dy) * sea * 1.2 + 0.5) * gamePx;
    vec3 c = texture2D(tColor, clamp(at, vec2(0.5), size - 0.5) / size).rgb;
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(c, vec3(l) * vec3(0.55, 1.0, 1.05), 0.3 * sea) * mix(vec3(1.0), vec3(0.66, 0.9, 0.92), sea);
    vec2 q = p / size - 0.5;
    c *= 1.0 - 0.4 * sea * smoothstep(0.25, 0.75, length(q * vec2(size.x / size.y, 1.0)));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`,yi=class{mode=`off`;tone=.08;creaseAlpha=.55;minStep=.5;foldDeg=40;creaseDeg=55;creaseFullDeg=80;sea=0;seaClock=0;seaTarget=null;seaMat=new C({uniforms:{tColor:{value:null},size:{value:new h(1,1)},sea:{value:0},clock:{value:0},gamePx:{value:2}},vertexShader:gi,fragmentShader:vi,depthTest:!1,depthWrite:!1});target=null;mask=null;quad;quadScene=new de;quadCam=new v(-1,1,1,-1,0,1);mats;size=new h;sortAge=1/0;constructor(){let e=new S;e.setAttribute(`position`,new m([-1,-1,0,3,-1,0,-1,3,0],3));let t={tColor:{value:null},tDepth:{value:null},tMask:{value:null},size:{value:new h(1,1)},near:{value:.1},far:{value:100},gamePx:{value:2},focus:{value:10},pixTan:{value:.001},tone:{value:this.tone},creaseAlpha:{value:this.creaseAlpha},minStep:{value:this.minStep},foldCos:{value:Math.cos(this.foldDeg*Math.PI/180)},creaseCos:{value:new h}},n=(e,n)=>new C({uniforms:t,defines:e,vertexShader:gi,fragmentShader:_i,depthTest:n,depthWrite:n,depthFunc:1});this.mats={pixel:n({SNAP:``},!0),soft:n({SOFT:``},!0),mask:n({MASK:``},!1)},this.quad=new g(e,this.mats.pixel),this.quad.frustumCulled=!1,this.quadScene.add(this.quad)}targets(e,r){return this.target&&this.target.width===e&&this.target.height===r||(this.target?.dispose(),this.target?.depthTexture?.dispose(),this.mask?.dispose(),this.target=new u(e,r,{type:n,colorSpace:T,minFilter:E,magFilter:E,generateMipmaps:!1,depthBuffer:!0,depthTexture:new fe(e,r,me)}),this.mask=new u(e,r,{type:t,minFilter:he,magFilter:he,generateMipmaps:!1,depthBuffer:!1})),this.target}sortScene(e,t=!1){let n=fi(e);!t&&!n&&++this.sortAge<ui||(this.sortAge=0,hi(e))}render(e,t,r,i){if(this.sea<=0){this.draw(e,t,r,i);return}e.getDrawingBufferSize(this.size);let a=Math.max(1,Math.floor(this.size.x)),o=Math.max(1,Math.floor(this.size.y)),s=e.getRenderTarget(),c=e.info,l=c.autoReset;(!this.seaTarget||this.seaTarget.width!==a||this.seaTarget.height!==o)&&(this.seaTarget?.dispose(),this.seaTarget=new u(a,o,{type:n,colorSpace:T,minFilter:E,magFilter:E,generateMipmaps:!1,depthBuffer:!0})),l&&c.reset(),c.autoReset=!1;try{e.setRenderTarget(this.seaTarget),this.draw(e,t,r,i);let n=this.seaMat.uniforms;n.tColor.value=this.seaTarget.texture,n.size.value.set(a,o),n.sea.value=Math.min(1,this.sea),n.clock.value=this.seaClock,n.gamePx.value=Math.max(1,Math.round(i.gamePx)),this.quad.material=this.seaMat,e.setRenderTarget(s),e.render(this.quadScene,this.quadCam)}finally{c.autoReset=l,e.setRenderTarget(s)}}draw(e,t,n,r){if(this.mode===`off`){this.sortAge=1/0,e.render(t,n);return}e.getDrawingBufferSize(this.size);let i=Math.max(1,Math.floor(this.size.x)),a=Math.max(1,Math.floor(this.size.y)),o=this.targets(i,a);this.sortScene(t);let s=this.mats.pixel.uniforms,c=n.layers.mask,l=e.autoClear,u=t.background,d=e.info,f=d.autoReset,p=e.getRenderTarget();s.tColor.value=o.texture,s.tDepth.value=o.depthTexture,s.tMask.value=this.mask.texture,s.size.value.set(i,a),s.near.value=n.near,s.far.value=n.far,s.gamePx.value=r.gamePx,s.focus.value=r.focus,s.tone.value=this.tone,s.creaseAlpha.value=this.creaseAlpha,s.minStep.value=this.minStep,s.foldCos.value=Math.cos(this.foldDeg*Math.PI/180),s.creaseCos.value.set(Math.cos(this.creaseDeg*Math.PI/180),Math.cos(this.creaseFullDeg*Math.PI/180)),s.pixTan.value=2*Math.tan(n.fov*Math.PI/360)/(n.zoom*a),f&&d.reset(),d.autoReset=!1;try{n.layers.mask=si,e.setRenderTarget(o),e.render(t,n),this.mode===`soft`&&(this.quad.material=this.mats.mask,e.setRenderTarget(this.mask),e.render(this.quadScene,this.quadCam)),this.quad.material=this.mode===`soft`?this.mats.soft:this.mats.pixel,e.setRenderTarget(p),e.render(this.quadScene,this.quadCam),n.layers.mask=ci,e.autoClear=!1,t.background=null,e.render(t,n)}finally{n.layers.mask=c,e.autoClear=l,t.background=u,d.autoReset=f}}async warm(e,t,n){if(this.mode===`off`)return;e.getDrawingBufferSize(this.size);let r=this.targets(Math.max(1,Math.floor(this.size.x)),Math.max(1,Math.floor(this.size.y)));this.sortScene(t,!0),await ii(e,t,n,t=>{let i=e.getRenderTarget(),a=n.layers.mask;n.layers.mask=si,e.setRenderTarget(r);try{t()}finally{e.setRenderTarget(i),n.layers.mask=a}})}dispose(){this.target?.depthTexture?.dispose(),this.target?.dispose(),this.mask?.dispose(),this.seaTarget?.dispose(),this.target=this.mask=this.seaTarget=null;for(let e of Object.values(this.mats))e.dispose();this.seaMat.dispose(),this.quad.geometry.dispose()}};function bi(e){let t=2166136261;for(let n=0;n<e.length;n++)t=Math.imul(t^e.charCodeAt(n),16777619);return(t>>>0)%8}export{st as $,kt as A,j as B,Pn as C,hn as D,gn as E,yt as F,Ie as G,Ne as H,L as I,Re as J,qe as K,Te as L,Tt as M,He as N,_n as O,ze as P,ot as Q,F as R,Yn as S,q as T,Me as U,it as V,Pe as W,P as X,Le as Y,je as Z,En as _,$r as a,$e as at,Xn as b,cr as c,_t as ct,tr as d,ge as dt,R as et,Hn as f,xe as ft,Cn as g,J as h,ti as i,Qe as it,ke as j,At as k,nr as l,be as lt,qn as m,ye as mt,yi as n,Xe as nt,Dr as o,St as ot,vn as p,we as pt,tt as q,ii as r,N as rt,mr as s,gt as st,bi as t,Ee as tt,rr as u,_e as ut,Tn as v,On as w,Zn as x,yn as y,M as z};