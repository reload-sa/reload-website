/* Reload site: shared script for the AR and EN pages */
{
/* ================= form ================= */
/* Posts to the site's existing lead endpoint. Success is shown only when the
   server confirms the request email was accepted.
   Runs first, so a CDN or WebGL failure further down cannot disable the form.
   The button ships disabled in the HTML and is enabled only once this is ready,
   so a missing script never turns into a silent page reload. */
const f = document.getElementById('f');
const done = document.getElementById('done');
const fail = document.getElementById('fail');
const send = f.querySelector('button[type="submit"]');
const latinDigits = v => v.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) & 0xF));
let sending = false;
f.addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  done.hidden = true; fail.hidden = true;
  let ok = true;
  f.querySelectorAll('input[required],select[required]').forEach(i => {
    const v = i.value.trim();
    let bad = !v;
    if (!bad && i.type === 'email') bad = !/^\S+@\S+\.\S+$/.test(v);
    if (!bad && i.type === 'tel') {
      const n = latinDigits(v), count = n.replace(/\D/g, '').length;
      bad = !/^[+\d\s()-]+$/.test(n) || count < 7 || count > 15;
    }
    i.setAttribute('aria-invalid', bad);
    if (bad && ok) { i.focus(); ok = false; }
  });
  if (!ok) return;
  const body = Object.fromEntries(new FormData(f));
  body.phone = latinDigits(body.phone);
  body.lang = document.documentElement.lang.startsWith('en') ? 'en' : 'ar';
  sending = true; send.disabled = true; send.setAttribute('aria-busy', 'true');
  try {
    const res = await fetch('/api/demo-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) throw new Error(String(res.status));
    done.hidden = false; f.reset();
  } catch {
    fail.hidden = false;
  } finally {
    sending = false; send.disabled = false; send.removeAttribute('aria-busy');
  }
});
send.disabled = false;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const rtl = document.documentElement.dir === 'rtl';
const base = document.body.dataset.base || '';
gsap.registerPlugin(ScrollTrigger);

let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new Lenis({ lerp: 0.1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href'); if (id.length < 2) return;
    e.preventDefault(); lenis.scrollTo(id, { duration: 1.6 });
  }));
}

/* ================= particle journey ================= */
const cv = document.getElementById('cv');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true });
const PR = Math.min(devicePixelRatio, 2);
R.setPixelRatio(PR);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
cam.position.set(0, 0, 16);
const small = innerWidth < 820;
const N = 14000;
const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * .8;
const rnd = new Float32Array(N), blue = new Float32Array(N);
const SH = {};
const mk = f => { const a = new Float32Array(N * 3); for (let i = 0; i < N; i++) a.set(f(i), i * 3); return a; };

SH.chaos = mk(() => {
  const u = Math.random(), v = Math.random(), r = 4 + Math.cbrt(Math.random()) * 9, th = u * Math.PI * 2, ph = Math.acos(2 * v - 1);
  return [r * Math.sin(ph) * Math.cos(th) * 1.4, r * Math.sin(ph) * Math.sin(th) * .8, r * Math.cos(ph) * .7];
});
SH.bars = mk(i => {
  /* the rep's day as a checklist: done rows have a filled dot, the rest an empty ring */
  rnd[i] = Math.random(); blue[i] = 0;
  const L = [4.4, 3.4, 4, 2.8, 3.6], r = (Math.random() * L.length) | 0, y = 2.3 - r * 1.15, j = () => (Math.random() - .5) * .07, dir = rtl ? -1 : 1, x0 = rtl ? 2.7 : -2.7, done = r < 3;
  if (Math.random() < .3) { const an = Math.random() * Math.PI * 2, rr = done ? Math.sqrt(Math.random()) * .3 : .3 + (Math.random() - .5) * .06; return [x0 + Math.cos(an) * rr, y + Math.sin(an) * rr, j()]; }
  return [x0 + dir * (.75 + Math.random() * L[r]), y + (Math.random() - .5) * .2, j()];
});
SH.sphere = mk(i => {
  const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), p = i * 2.39996, R0 = 3.1 + g() * .06;
  return [Math.cos(p) * r * R0, y * R0, Math.sin(p) * r * R0];
});
const cols = Math.ceil(Math.sqrt(N * 2.4)), rows = Math.ceil(N / cols);
SH.wave = mk(i => [((i % cols) / cols - .5) * 22, 0, (Math.floor(i / cols) / rows - .5) * 8]);
SH.ring = mk(i => {
  const a = Math.random() * Math.PI * 2, inner = Math.random() < .3, R0 = inner ? 2.1 : 3.5;
  return [Math.cos(a) * (R0 + g() * .16), Math.sin(a) * (R0 + g() * .16), g() * .25];
});
SH.line = mk(() => {
  if (Math.random() < .35) return [(Math.random() - .5) * 15, g() * .06, g() * .06];
  const c = [-5, 0, 5][(Math.random() * 3) | 0];
  return [c + g() * .55, g() * .55, g() * .55];
});
SH.duo = mk(i => {
  const s = i % 2 ? 1 : -1, y = Math.random() * 2 - 1, r = Math.sqrt(1 - y * y), p = Math.random() * 6.283, R0 = 1.5;
  return [s * 2.1 + Math.cos(p) * r * R0, y * R0, Math.sin(p) * r * R0];
});
SH.leak = mk(i => {
  /* the sphere with deals slipping out of the bottom as you scroll */
  if (Math.random() < .64) { const y = 1 - 2 * Math.random(), r = Math.sqrt(1 - y * y), p = Math.random() * Math.PI * 2, R0 = 2.8 + g() * .05; return [Math.cos(p) * r * R0, y * R0, Math.sin(p) * r * R0]; }
  const d = Math.pow(Math.random(), 1.6), w = (1 - d * .7) * 1.1;
  return [(Math.random() - .5) * w * 2 + Math.sin(d * 9) * .25, -2.6 - d * 8.5, (Math.random() - .5) * w];
});
SH.dust = mk(() => [(Math.random() - .5) * 20, (Math.random() - .5) * 12, -Math.random() * 8 + 2]);
SH.kpi = new Float32Array(N * 3);

SH.icon = SH.sphere.slice();

const GA = new THREE.BufferAttribute(SH.chaos.slice(), 3), GB = new THREE.BufferAttribute(SH.bars.slice(), 3);
const G = new THREE.BufferGeometry();
G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
G.setAttribute('aA', GA); G.setAttribute('aB', GB);
G.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
G.setAttribute('aBlue', new THREE.BufferAttribute(blue, 1));

const U = {
  uMix: { value: 0 }, uTime: { value: 0 }, uSize: { value: small ? 26 : 34 }, uPR: { value: PR }, uG: { value: 1 },
  uPA: { value: new THREE.Vector4() }, uPB: { value: new THREE.Vector4() },
  uQA: { value: new THREE.Vector4() }, uQB: { value: new THREE.Vector4() },
  uOffA: { value: new THREE.Vector3() }, uOffB: { value: new THREE.Vector3() },
  uRA: { value: 0 }, uRB: { value: 0 }, uZA: { value: 0 }, uZB: { value: 0 }, uTilt: { value: new THREE.Vector2() },
  uMouse: { value: new THREE.Vector2(99, 99) }, uBlue: { value: new THREE.Color(0x5669E0) }
};
const mat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false,
  vertexShader: `
    attribute vec3 aA; attribute vec3 aB; attribute float aRnd; attribute float aBlue;
    uniform float uMix, uTime, uSize, uPR, uG, uRA, uRB, uZA, uZB;
    uniform vec4 uPA, uPB, uQA, uQB; uniform vec3 uOffA, uOffB; uniform vec2 uMouse, uTilt;
    varying float vA; varying float vB;
    vec3 rY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
    vec3 rX(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
    vec3 shape(vec3 a, vec4 P, vec4 Q, vec3 off, float rot, float zr, float t, out float dr){
      vec3 p = a * Q.w * uG;
      p += vec3(sin(t + aRnd*6.283 + a.y*.4), cos(t*.8 + aRnd*4. + a.x*.3), sin(t*.6 + aRnd*9.)) * P.x;
      p += vec3(sin(t*2. + aRnd*30.), cos(t*2. + aRnd*20.), 0.) * .02;
      p.y += sin(a.x*.55 + t*3.) * cos(a.z*.7 + t*2.) * .6 * P.w;
      dr = step(aRnd, .35) * aBlue * fract(uTime*.22 + aRnd*7.) * Q.z;
      p.y -= dr * 3.2; p.x += dr * .25 * sin(aRnd*40.);
      float zc = cos(zr), zs = sin(zr); p.xy = vec2(zc*p.x - zs*p.y, zs*p.x + zc*p.y);
      p = rY(p, rot);
      p = rX(rY(p, uTilt.y), uTilt.x);
      return p + off;
    }
    void main(){
      float t = uTime * .35;
      float k = smoothstep(0., 1., clamp(uMix*1.6 - aRnd*.6, 0., 1.));
      float dA, dB;
      vec3 p = mix(shape(aA, uPA, uQA, uOffA, uRA, uZA, t, dA), shape(aB, uPB, uQB, uOffB, uRB, uZB, t, dB), k);
      float dr = mix(dA, dB, k);
      vec2 d = p.xy - uMouse; float f = exp(-dot(d, d) * .9);
      p.xy += normalize(d + 1e-4) * f * .9; p.z += f * .6;
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uSize * uPR * mix(uQA.x, uQB.x, k) * (.75 + aRnd*.6) / -mv.z;
      float al = mix(uPA.y, uPB.y, k) * (.45 + .55*aRnd);
      vec2 ndc = gl_Position.xy / gl_Position.w;
      float cen = smoothstep(.08, .78, length(ndc * vec2(1., 1.35)));
      al *= mix(1., .06 + .94*cen, mix(uQA.y, uQB.y, k));
      vA = al * (1. - dr*.85);
      vB = aBlue * mix(uPA.z, uPB.z, k);
    }`,
  fragmentShader: `
    uniform vec3 uBlue; varying float vA; varying float vB;
    void main(){
      vec2 c = gl_PointCoord - .5; float r = dot(c, c);
      if (r > .25) discard;
      gl_FragColor = vec4(mix(vec3(.957, .957, .965), uBlue, vB), vA * smoothstep(.25, .12, r));
    }`
});
scene.add(new THREE.Points(G, mat));

/* sample an svg into points */
const sample = (url, width, store, arc) => {
  const img = new Image();
  img.onload = () => {
    const ar = (img.naturalHeight || 100) / (img.naturalWidth || 100), w = 900, h = Math.max(40, Math.round(w * ar));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
    let d; try { d = x.getImageData(0, 0, w, h).data; } catch (e) { return; }
    const hits = [];
    for (let yy = 0; yy < h; yy += 2) for (let xx = 0; xx < w; xx += 2) if (d[(yy * w + xx) * 4 + 3] > 140) hits.push(xx, yy);
    if (!hits.length) return;
    const n = hits.length / 2, a = SH[store];
    let A = null, B = null;
    if (arc) {
      const ang = k => (Math.atan2(-(hits[k + 1] - h / 2), hits[k] - w / 2) + Math.PI * 2.25) % (Math.PI * 2);
      const idx = [...Array(n).keys()].map(i => i * 2).sort((x, y) => ang(x) - ang(y));
      const fb = blue.reduce((q, v) => q + v, 0) / N, cut = Math.max(1, Math.round(n * fb));
      A = idx.slice(0, cut); B = idx.slice(cut);
    }
    for (let i = 0; i < N; i++) { const k = arc ? (blue[i] ? A : B)[(Math.random() * (blue[i] ? A : B).length) | 0] : ((Math.random() * n) | 0) * 2; a.set([(hits[k] / w - .5) * width, -(hits[k + 1] / h - .5) * width * ar, (Math.random() - .5) * .25], i * 3); }
    if (cur.a === store) { GA.array.set(a); GA.needsUpdate = true; }
    if (cur.b === store) { GB.array.set(a); GB.needsUpdate = true; }
  };
  img.src = url;
};

/* keyframes: one shape per section */
const KF = [
  { s: 'chaos', el: '#story', f: .06 }, { s: 'dust', el: '#story', f: .4 }, { s: 'dust', el: '#story', f: .92 },
  { s: 'sphere', el: '#pain', f: .15 }, { s: 'leak', el: '#pain', f: 1.15 }, { s: 'dust', el: '#what', f: .35 }, { s: 'wave', el: '#how', f: .3 }, { s: 'dust', el: '#who', f: .45 },
  { s: 'dust', el: '#team', f: .5 }, { s: 'icon', el: '#book', f: .5 }, { s: 'dust', el: '#faq', f: .02 }
];
let W = 0, H = 0, halfW = 6, KY = [];
const side = rtl ? -1 : 1;
const P = name => {
  const ox = small ? 0 : side * halfW * .5, mob = small ? .38 : 1;
  switch (name) {
    case 'chaos': return { n: .9, a: .7, bl: 0, w: 0, sz: 1.25, cd: 1, dr: 0, sc: 1, spin: 0, off: [0, 0, 0] };
    case 'bars': return { n: 0, a: 1, bl: 0, w: 0, sz: .8, cd: 0, dr: 0, sc: small ? .58 : .72, spin: 0, off: [0, small ? 2.6 : 1.85, 0] };
    case 'kpi': return { n: 0, a: 1, bl: 0, w: 0, sz: small ? 1.1 : .6, cd: 0, dr: 0, sc: small ? 1.28 : 1, spin: 0, off: [0, small ? 2.7 : 1.9, 0] };
    case 'sphere': return { n: .05, a: small ? .32 : .85, bl: 0, w: 0, sz: .75, cd: 0, dr: 0, sc: small ? .85 : 1, spin: .18, off: [ox, small ? -.9 : .2, 0] };
    case 'leak': return { n: .08, a: small ? .3 : .7, bl: 0, w: 0, sz: .75, cd: 0, dr: 0, sc: small ? .85 : 1, spin: .18, off: [ox, small ? -.3 : 1.2, 0] };
    case 'wave': return { n: 0, a: .3 * mob, bl: 0, w: 1, sz: .7, cd: 0, dr: 0, sc: 1, spin: 0, off: [0, -3.4, -1] };
    case 'ring': return { n: 0, a: .85 * mob, bl: 0, w: 0, sz: .7, cd: 0, dr: 0, sc: 1, spin: .3, off: [ox, 0, 0] };
    case 'line': return { n: 0, a: .7 * mob, bl: 0, w: 0, sz: .7, cd: 0, dr: 0, sc: 1, spin: 0, off: [0, -3.2, 0] };
    case 'duo': return { n: .03, a: .85 * mob, bl: 0, w: 0, sz: .7, cd: 0, dr: 0, sc: small ? .7 : .75, spin: .25, off: [ox, small ? 3 : 2.2, -1] };
    case 'dust': return { n: .5, a: .35, bl: 0, w: 0, sz: .9, cd: 0, dr: 0, sc: 1, spin: 0, off: [0, 0, 0] };
    case 'icon': return { n: 0, a: small ? .14 : .6, bl: 0, w: 0, sz: .75, cd: 0, dr: 0, sc: small ? .9 : .75, spin: 0, off: [small ? 0 : -ox, small ? 3 : -2.4, 0] };
  }
};
const measure = () => {
  KY = KF.map(k => {
    const e = document.querySelector(k.el); if (!e) return 0;
    const top = e.getBoundingClientRect().top + scrollY;
    return k.el === '#story' ? top + k.f * (e.offsetHeight - innerHeight) : top + k.f * e.offsetHeight - innerHeight * .5;
  });
  for (let i = 1; i < KY.length; i++) if (KY[i] <= KY[i - 1]) KY[i] = KY[i - 1] + 1;
};
const size = () => {
  W = innerWidth; H = innerHeight;
  R.setSize(W, H, true); cam.aspect = W / H; cam.updateProjectionMatrix();
  halfW = Math.tan(20 * Math.PI / 180) * 16 * cam.aspect;
  U.uG.value = Math.max(.42, Math.min(1, W / 1250 * 1.25));
  measure();
};
addEventListener('resize', size); size();
addEventListener('load', measure);
ScrollTrigger.addEventListener('refresh', measure);
sample(base + 'brand/icon-white.svg', 6, 'icon', true);

const cur = { a: '', b: '', i: -1 };
/* three KPI counters drawn in particles, rising with scroll */
const kc = document.createElement('canvas'); kc.width = 1200; kc.height = 300;
const kx = kc.getContext('2d', { willReadFrequently: true });
const KL = rtl ? ['متوقف في البايبلاين', 'عروض ما جاها رد', 'ديلز تقدر ترجعها'] : ['Stuck in pipeline', 'Quotes with no reply', 'Deals you can win back'];
const kFont = getComputedStyle(document.body).fontFamily;
let kLast = '', kv = ['', '', ''];
const drawKPI = t => {
  const v = [(t * 2.4).toFixed(1) + 'M', String(Math.round(t * 23)), String(Math.round(t * 9))];
  kv = v; const key = v.join('|'); if (key === kLast) return; kLast = key;
  kx.clearRect(0, 0, 1200, 300); kx.fillStyle = '#fff'; kx.textAlign = 'center';
  for (let j = 0; j < 3; j++) {
    const cx = rtl ? 1000 - j * 400 : 200 + j * 400;
    kx.direction = 'ltr'; kx.font = `700 ${small ? 150 : 132}px ${kFont}`; kx.fillText(v[j], cx, small ? 200 : 190);
  }
  const d = kx.getImageData(0, 0, 1200, 300).data, hits = [];
  for (let y = 0; y < 300; y += 2) for (let x = 0; x < 1200; x += 2) if (d[(y * 1200 + x) * 4 + 3] > 140) hits.push(x, y);
  const n = hits.length / 2; if (!n) return;
  for (let i = 0; i < N; i++) { const k = ((rnd[i] * n) | 0) * 2; SH.kpi.set([(hits[k] / 1200 - .5) * 10, -(hits[k + 1] / 300 - .5) * 2.5, (rnd[i] - .5) * .2], i * 3); }
  if (cur.a === 'kpi') { GA.array.set(SH.kpi); GA.needsUpdate = true; }
  if (cur.b === 'kpi') { GB.array.set(SH.kpi); GB.needsUpdate = true; }
};
drawKPI(0);
const stage = document.querySelector('.stage'), v3 = new THREE.Vector3();
const kl = KL.map(t => { const e = document.createElement('span'); e.textContent = t; e.setAttribute('aria-hidden', 'true');
  e.style.cssText = 'position:absolute;left:0;top:0;font-size:clamp(13px,1.2vw,17px);font-weight:600;color:#8C8E99;white-space:nowrap;pointer-events:none;opacity:0;will-change:transform,opacity';
  stage.appendChild(e); return e; });
const kn = false ? [0, 1, 2].map(() => { const e = document.createElement('span'); e.setAttribute('aria-hidden', 'true');
  e.style.cssText = 'position:absolute;left:0;top:0;font-weight:700;color:#F4F4F6;white-space:nowrap;pointer-events:none;opacity:0;direction:ltr;line-height:1;will-change:transform,opacity';
  stage.appendChild(e); return e; }) : [];
const placeKL = () => {
  const ko = cur.b === 'kpi' ? U.uMix.value : cur.a === 'kpi' ? 1 - U.uMix.value : 0;
  if (ko < .001) { if (kl[0].style.opacity !== '0') kl.concat(kn).forEach(e => e.style.opacity = 0); return; }
  const pk = P('kpi'), g = U.uG.value * pk.sc;
  kl.forEach((e, j) => {
    const cx = rtl ? 1000 - j * 400 : 200 + j * 400;
    v3.set((cx / 1200 - .5) * 10 * g + pk.off[0], -((small ? 262 : 250) / 300 - .5) * 2.5 * g + pk.off[1], 0).project(cam);
    e.style.transform = `translate(${(v3.x + 1) / 2 * W}px,${(1 - v3.y) / 2 * H}px) translate(-50%,-50%)`;
    e.style.opacity = Math.max(0, (ko - .5) * 2);
    if (kn[j]) {
      const n = kn[j]; n.textContent = kv[j];
      n.style.fontSize = (138 * 10 * g / 1200 * W / (2 * halfW)).toFixed(1) + 'px';
      v3.set((cx / 1200 - .5) * 10 * g + pk.off[0], -(140 / 300 - .5) * 2.5 * g + pk.off[1], 0).project(cam);
      n.style.transform = `translate(${(v3.x + 1) / 2 * W}px,${(1 - v3.y) / 2 * H}px) translate(-50%,-50%)`;
      n.style.opacity = Math.max(0, (ko - .75) * 4);
    }
  });
};
document.fonts && document.fonts.ready.then(() => { kLast = ''; drawKPI(0); });

const setPair = i => {
  cur.a = KF[i].s; cur.b = KF[i + 1].s; cur.i = i;
  GA.array.set(SH[cur.a]); GB.array.set(SH[cur.b]); GA.needsUpdate = GB.needsUpdate = true;
};
const put = (p, PV, QV, OV) => { PV.set(p.n, p.a, p.bl, p.w); QV.set(p.sz, p.cd, p.dr, p.sc); OV.set(p.off[0], p.off[1], p.off[2]); };

const M = { x: 99, y: 99, tx: 99, ty: 99, rx: 0, ry: 0 };
const ray = new THREE.Vector3();
addEventListener('pointermove', e => {
  ray.set(e.clientX / W * 2 - 1, -(e.clientY / H) * 2 + 1, .5).unproject(cam).sub(cam.position).normalize();
  const t = -cam.position.z / ray.z;
  M.tx = cam.position.x + ray.x * t; M.ty = cam.position.y + ray.y * t;
  M.rx = (e.clientY / H - .5); M.ry = (e.clientX / W - .5);
});
addEventListener('pointerleave', () => { M.tx = M.ty = 99; });

const clock = new THREE.Clock();
let time = 0;
const loop = () => {
  const dt = Math.min(clock.getDelta(), .05);
  if (!reduce) time += dt;
  U.uTime.value = time;
  const y = scrollY, L = KY.length - 1;
  let i = 0; while (i < L - 1 && y >= KY[i + 1]) i++;
  const local = Math.min(1, Math.max(0, (y - KY[i]) / (KY[i + 1] - KY[i])));
  const m = local * local * (3 - 2 * local);
  if (cur.a === 'kpi' || cur.b === 'kpi' || i < 2) drawKPI(Math.min(1, Math.max(0, (y - KY[1]) / Math.max(1, KY[2] - KY[1]))));
  if (i !== cur.i) setPair(i);
  const pa = P(cur.a), pb = P(cur.b);
  put(pa, U.uPA.value, U.uQA.value, U.uOffA.value); put(pb, U.uPB.value, U.uQB.value, U.uOffB.value);
  U.uMix.value = Math.min(1, Math.max(0, (m - .2) / .6));
  U.uRA.value = time * pa.spin; U.uRB.value = time * pb.spin;
  const turn = -(y - KY[2]) / Math.max(1, KY[2] - KY[1]) * Math.PI * 2;
  U.uZA.value = pa.turn ? turn : 0; U.uZB.value = pb.turn ? turn : 0;
  M.x += (M.tx - M.x) * .12; M.y += (M.ty - M.y) * .12;
  U.uMouse.value.set(M.x, M.y);
  const flat = 1 - (cur.b === 'kpi' ? U.uMix.value : cur.a === 'kpi' ? 1 - U.uMix.value : 0);
  U.uTilt.value.x += (M.rx * .2 * flat - U.uTilt.value.x) * .08; U.uTilt.value.y += (M.ry * .35 * flat - U.uTilt.value.y) * .08;
  U.uMouse.value.multiplyScalar(flat);
  placeKL();
  R.render(scene, cam);
  requestAnimationFrame(loop);
};
loop();

/* ================= hero text beats ================= */
const split = (el, mask) => { el.innerHTML = el.textContent.trim().split(/\s+/).map(w => w.replace(/_/g, '\u00A0')).map(w => mask ? `<span class="w m"><span>${w}</span></span>` : `<span class="w">${w}</span>`).join(' '); };
document.querySelectorAll('.split').forEach(el => split(el, false));
if (!reduce) {
  gsap.from('.b0 h1 .w', { opacity: 0, y: 26, stagger: .06, duration: .9, ease: 'power3.out', delay: .2 });
  gsap.from('.b0 .for, .b0 .lead, .b0 .row, .hint', { opacity: 0, y: 18, duration: .9, stagger: .1, delay: .7, ease: 'power3.out' });
}
const amt = document.querySelector('.amt .n'), amtV = { v: 0 }, amtT = +(amt && amt.dataset.v || 0);
const showAmt = () => { if (amt) amt.textContent = Math.round(amtV.v).toLocaleString('en-US'); };
gsap.timeline({ scrollTrigger: { trigger: '#story', start: 'top top', end: 'bottom bottom', scrub: reduce ? true : .5,
  onUpdate: s => document.querySelector('.b0').classList.toggle('on', s.progress < .6) } })
  .to('.b0', { opacity: 0, y: -50, duration: .7, ease: 'power2.inOut' }, .3)
  .to({}, { duration: .5 }, 1);
if (amt) ScrollTrigger.create({ trigger: '#result .ceo', start: 'top 80%', once: true,
  onEnter: () => reduce ? (amtV.v = amtT, showAmt()) : gsap.fromTo(amtV, { v: amtT * .62 }, { v: amtT, duration: 1.4, ease: 'power2.out', onUpdate: showAmt }) });
/* before/after phone slider */
document.querySelectorAll('.sl').forEach(sl => {
  const r = sl.querySelector('input'), host = sl.closest('.sl-wrap') || sl, set = v => host.style.setProperty('--p', v / 100);
  r.addEventListener('input', () => set(r.value)); set(r.value);
  if (reduce) return;
  ScrollTrigger.create({ trigger: sl, start: 'top 65%', once: true, onEnter: () => {
    const o = { v: 50 }, u = () => { r.value = o.v; set(o.v); };
    gsap.timeline({ delay: .3 }).to(o, { v: 18, duration: .8, ease: 'power2.inOut', onUpdate: u })
      .to(o, { v: 82, duration: 1.1, ease: 'power2.inOut', onUpdate: u }).to(o, { v: 50, duration: .7, ease: 'power2.out', onUpdate: u });
  } });
});
ScrollTrigger.create({ start: 80, end: 'max', onToggle: s => document.querySelector('nav').classList.toggle('solid', s.isActive) });

/* ================= pain sentence ================= */
const pp = document.getElementById('pp');
const keys = (pp.dataset.k || '').split('|');
pp.innerHTML = pp.textContent.trim().split(/\s+/).map(w => `<span class="w${keys.includes(w) ? ' k' : ''}">${w}</span>`).join(' ');
if (reduce) gsap.set('#pp .w', { opacity: 1 });
else gsap.to('#pp .w', { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: '#pain', start: 'top top', end: '+=70%', scrub: true, pin: true, anticipatePin: 1 } });

/* ================= marquee ================= */
document.querySelectorAll('.mq .mqr').forEach((row, n) => {
  row.innerHTML += row.innerHTML;
  let x = 0; const dir = (n % 2 ? -1 : 1) * (rtl ? 1 : -1);
  gsap.ticker.add(() => {
    if (reduce) return;
    const v = lenis ? Math.min(40, Math.abs(lenis.velocity)) : 0;
    x += dir * (.6 + v * .35);
    const half = row.scrollWidth / 2;
    if (Math.abs(x) > half) x = 0;
    row.style.transform = `translate3d(${x}px,0,0)`;
  });
});

/* ================= app showcase (4 steps) ================= */
const ap = document.querySelector('.ap');
if (ap) {
  const sts = [...ap.querySelectorAll('.st')], scr = [...ap.querySelectorAll('.scr .s')], tx = ap.querySelector('.tx'), DUR = [5200, 5200, 7200, 5600, 5600];
  let cur = 0, tm = null, ty = null, vis = false;
  const type = () => { clearInterval(ty); const full = tx.dataset.t; if (reduce) { tx.textContent = full; return; } let n = 0; tx.textContent = ''; ty = setInterval(() => { n += 2; tx.textContent = full.slice(0, n); if (n >= full.length) clearInterval(ty); }, 38); };
  const go = i => {
    cur = i; clearTimeout(tm);
    sts.forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-selected', k === i); b.style.setProperty('--dur', DUR[k] + 'ms'); });
    scr.forEach((s, k) => s.classList.toggle('on', k === i));
    sts[i].querySelector('.bar').style.animation = 'none'; void sts[i].offsetWidth; sts[i].querySelector('.bar').style.animation = '';
    if (scr[i].classList.contains('s1')) type();
    if (vis && !reduce) tm = setTimeout(() => go((cur + 1) % sts.length), DUR[i]);
  };
  sts.forEach((b, i) => b.addEventListener('click', () => go(i)));
  new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis) go(cur); else clearTimeout(tm); }, { threshold: .35 }).observe(ap);
  tx.textContent = reduce ? tx.dataset.t : '';
}

/* roles: two static cards now (tabs removed) */

/* ================= 14 days timeline ================= */
const vert = innerWidth <= 820, steps = [...document.querySelectorAll('.step')];
if (document.getElementById('tl')) gsap.to('#fill', { [vert ? 'scaleY' : 'scaleX']: 1, ease: 'none',
  scrollTrigger: { trigger: '#tl', start: 'top 75%', end: 'bottom 50%', scrub: true,
    onUpdate: s => steps.forEach((st, i) => st.classList.toggle('on', s.progress >= i / (steps.length - 1) - .02)) } });

/* ================= reveals ================= */
document.querySelectorAll('.mask').forEach(el => {
  split(el, true);
  if (!reduce) gsap.from(el.querySelectorAll('.m > span'), { yPercent: 115, stagger: .05, duration: 1, ease: 'power4.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
});
if (!reduce) {
  document.querySelectorAll('.head .lead, .hhead .lead, .hhead .note, .step, .faq details, .promise, .seg').forEach(el =>
    gsap.from(el, { opacity: 0, y: 28, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));
  document.querySelectorAll('.ppl figure').forEach((f, i) => {
    gsap.from(f, { opacity: 0, y: 40, duration: .9, delay: i * .12, ease: 'power3.out', scrollTrigger: { trigger: f, start: 'top 85%' } });
    gsap.fromTo(f.querySelector('img'), { clipPath: 'inset(100% 0% 0% 0%)', scale: 1.25 }, { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: 1.3, delay: .15 + i * .12, ease: 'power4.out', scrollTrigger: { trigger: f, start: 'top 85%' } });
  });
  gsap.from('.cta form', { opacity: 0, y: 50, scale: .97, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.cta form', start: 'top 88%' } });
  gsap.from('.ctxt .lead', { opacity: 0, y: 20, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.ctxt', start: 'top 80%' } });
}
document.querySelectorAll('.faq details').forEach(d => d.addEventListener('toggle', () => {
  if (d.open && !reduce) gsap.from(d.querySelector('p'), { opacity: 0, y: -8, duration: .45, ease: 'power2.out' });
}));

/* ================= tilt + magnetic ================= */
if (fine && !reduce) {
  document.querySelectorAll('.side, .ppl figure').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      gsap.to(el, { rotateY: x * 7, rotateX: -y * 7, transformPerspective: 900, duration: .4, ease: 'power2.out' });
    });
    el.addEventListener('pointerleave', () => gsap.to(el, { rotateY: 0, rotateX: 0, duration: .6, ease: 'power3.out' }));
  });
  document.querySelectorAll('.btn').forEach(b => {
    b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .25, y: (e.clientY - r.top - r.height / 2) * .35, duration: .3, ease: 'power2.out' });
    });
    b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: .5, ease: 'elastic.out(1,.4)' }));
  });
}

/* ================= live cards ================= */
{
  const q = (r, s) => r.querySelector(s), qa = (r, s) => [...r.querySelectorAll(s)];
  const fmt = v => Math.round(v).toLocaleString('en-US');
  const loop = (el, build) => {
    const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1.4 }); build(tl, el);
    if (reduce) { tl.progress(.999).pause(); return; }
    ScrollTrigger.create({ trigger: el, start: 'top 90%', end: 'bottom 10%', onToggle: s => s.isActive ? tl.play() : tl.pause() });
  };
  const V = {
    'v-pri': (tl, el) => { const rows = qa(el, '.zrw');
      tl.set(rows, { opacity: 0, x: 24 }).call(() => rows.forEach(r => r.classList.remove('hot')))
        .to(rows, { opacity: 1, x: 0, stagger: .18, duration: .5, ease: 'power3.out' })
        .call(() => rows[0].classList.add('hot'), null, '+=.4')
        .fromTo(rows[0], { scale: 1 }, { scale: 1.03, duration: .25, yoyo: true, repeat: 1, ease: 'power2.out' })
        .to(rows.slice(1), { opacity: .55, duration: .4 }, '<')
        .to({}, { duration: 2.4 }).to(rows, { opacity: 0, duration: .4 }); },
    'v-al': (tl, el) => { const dd = q(el, '.zdd'), bar = q(el, '.th i'), toast = q(el, '.toast'), o = { d: 1 };
      tl.set(toast, { yPercent: 160, opacity: 0 }).set(bar, { width: '100%', backgroundColor: '#5669E0' }).set(o, { d: 1 }).call(() => dd.textContent = 1)
        .to(o, { d: 6, duration: 2.2, ease: 'none', onUpdate: () => dd.textContent = Math.round(o.d) })
        .to(bar, { width: '22%', backgroundColor: '#55575F', duration: 2.2, ease: 'none' }, '<')
        .to(toast, { yPercent: 0, opacity: 1, duration: .6, ease: 'back.out(1.6)' })
        .to({}, { duration: 2.2 }).to(toast, { opacity: 0, duration: .4 }); },
    'v-fu': (tl, el) => { const ty = q(el, '.ty'), txt = ty.dataset.t, sb = q(el, '.zsb'), sent = q(el, '.zsent'), o = { n: 0 };
      tl.set(o, { n: 0 }).call(() => ty.textContent = '').set(sent, { opacity: 0, y: 6 }).set(sb, { opacity: .35, scale: 1 })
        .to(o, { n: txt.length, duration: txt.length * .035, ease: 'none', onUpdate: () => ty.textContent = txt.slice(0, Math.round(o.n)) })
        .to(sb, { opacity: 1, duration: .3 })
        .to(sb, { scale: .92, duration: .12, yoyo: true, repeat: 1 }, '+=.4')
        .to(sent, { opacity: 1, y: 0, duration: .4, ease: 'power2.out' })
        .to({}, { duration: 2.2 }); },
    'v-up': (tl, el) => { const chips = qa(el, '.zchips span'), cb = q(el, '.cb'), ok = q(el, '.zok'), mic = q(el, '.mic');
      tl.set(chips, { opacity: 0, y: 10, scale: .9 }).set(ok, { opacity: 0, x: 10 }).set(cb, { opacity: .35, scale: 1 }).set(mic, { opacity: 1 })
        .to({}, { duration: 1.6 })
        .to(mic, { opacity: .45, duration: .3 })
        .to(chips, { opacity: 1, y: 0, scale: 1, stagger: .22, duration: .45, ease: 'back.out(2)' })
        .to(cb, { opacity: 1, duration: .25 })
        .to(cb, { scale: .9, duration: .12, yoyo: true, repeat: 1 }, '+=.35')
        .to(ok, { opacity: 1, x: 0, duration: .4, ease: 'power2.out' })
        .to({}, { duration: 2.2 }); },
    'v-fm': (tl, el) => { const bars = qa(el, '.fl i'), pop = q(el, '.pop');
      tl.set(bars, { width: 0 }).set(pop, { yPercent: 160, opacity: 0 })
        .to(bars[0], { width: '70%', duration: .8, ease: 'none' })
        .to(bars[1], { width: '40%', duration: .6, ease: 'none' })
        .to(pop, { yPercent: 0, opacity: 1, duration: .5, ease: 'back.out(1.6)' })
        .to(bars, { width: 0, duration: .5, ease: 'power2.in' }, '+=.5')
        .to({}, { duration: 1.4 }).to(pop, { opacity: 0, duration: .3 }); },
    'v-die': (tl, el) => { const dc = q(el, '.dc'), dd = q(el, '.zdd'), o = { d: 1 };
      tl.set(dc, { opacity: 1, y: 0, filter: 'grayscale(0)', borderColor: '#2C3058' }).set(o, { d: 1 }).call(() => dd.textContent = 1)
        .to(o, { d: 14, duration: 3, ease: 'power1.in', onUpdate: () => dd.textContent = Math.round(o.d) })
        .to(dc, { opacity: .3, y: 14, filter: 'grayscale(1)', borderColor: '#22232A', duration: 3, ease: 'power1.in' }, '<')
        .to({}, { duration: 1.4 }); },
    'v-fc': (tl, el) => { const f = q(el, '.f'), r = q(el, '.zr'), gap = q(el, '.gap'), len = 320;
      tl.set([f, r], { strokeDashoffset: len, strokeDasharray: len }).set(gap, { opacity: 0 })
        .to(f, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' })
        .to(r, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' }, '<.2')
        .call(() => f.setAttribute('style', 'stroke-dasharray:4 5'))
        .to(gap, { opacity: 1, duration: .6 })
        .to({}, { duration: 2.4 }).to([f, r, gap], { opacity: 0, duration: .4 }).set([f, r], { opacity: 1, clearProps: 'strokeDasharray' }); },
    'v-pp': (tl, el) => { const bars = qa(el, '.zbar i'), n = q(el, '.zn'), to = +n.dataset.v, o = { v: 0 };
      tl.set(bars, { scaleX: 0 }).set(o, { v: 0 }).call(() => n.textContent = '0')
        .to(bars, { scaleX: 1, stagger: .25, duration: .7, ease: 'power3.out' })
        .to(o, { v: to, duration: 1.6, ease: 'power2.out', onUpdate: () => n.textContent = fmt(o.v) }, 0)
        .to({}, { duration: 3 }); },
    'v-ud': (tl, el) => { const rows = qa(el, '.zur');
      tl.call(() => rows.forEach(r => { r.classList.remove('zon'); const t = q(r, '.zt'); t.textContent = t.dataset.old; }));
      rows.forEach(r => tl.call(() => { r.classList.add('zon'); const t = q(r, '.zt'); t.textContent = t.dataset.now; }, null, '+=.9')
        .fromTo(r, { x: 0 }, { x: -4, duration: .12, yoyo: true, repeat: 1 }));
      tl.to({}, { duration: 2.6 }); },
  };
  document.querySelectorAll('.viz').forEach(el => { const k = [...el.classList].find(c => V[c]); if (k) loop(el, V[k]); });


  /* mobile: cards stack as you scroll; the covered card shrinks and dims */
  if (innerWidth <= 820) ['.stats', '.pts.p3', '.pts.wp', '.roles'].forEach(g => { const box = document.querySelector(g); if (!box) return;
    box.classList.add('stk'); const items = [...box.children];
    items.forEach((c, i) => { c.style.setProperty('--i', i); const nx = items[i + 1]; if (!nx || reduce) return;
      gsap.fromTo(c, { scale: 1, filter: 'brightness(1)' }, { scale: .9, filter: 'brightness(.5)', ease: 'none',
        scrollTrigger: { trigger: nx, start: 'top bottom', end: () => 'top ' + (76 + (i + 1) * 12) + 'px', scrub: true } }); }); });
  /* cards: spotlight, tilt, staggered entrance */
  const cards = [...document.querySelectorAll('.lc, .stats div, .ppl figure, .sp, .ceo')];
  cards.forEach(c => c.classList.add('lc'));
  if (fine && !reduce) cards.forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      if (c.matches('.pts article')) gsap.to(c, { rotateY: ((e.clientX - r.left) / r.width - .5) * 6, rotateX: -((e.clientY - r.top) / r.height - .5) * 6, transformPerspective: 1000, duration: .4, ease: 'power2.out' }); });
    c.addEventListener('pointerleave', () => { if (c.matches('.pts article')) gsap.to(c, { rotateX: 0, rotateY: 0, duration: .6, ease: 'power3.out' }); });
  });
  if (!reduce && innerWidth > 820) ['.pts.p3', '.pts.wp', '.stats', '.roles'].forEach(g => { const items = document.querySelectorAll(g + ' > *'); if (!items.length) return;
    gsap.from(items, { opacity: 0, y: 50, rotateX: -12, transformPerspective: 900, transformOrigin: '50% 0%', stagger: .12, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: g, start: 'top 85%' } }); });
}

setTimeout(() => { ScrollTrigger.refresh(); measure(); }, 600);
/* stats count-up */
document.querySelectorAll('.stats b[data-to]').forEach(el => {
  const to = +el.dataset.to, set = v => { el.textContent = Math.round(v) + '%'; };
  if (reduce) { set(to); return; }
  set(0); const ob = new IntersectionObserver(es => { if (!es[0].isIntersecting) return; ob.disconnect(); const o = { v: 0 }; gsap.to(o, { v: to, duration: 1.8, ease: 'power3.out', onUpdate: () => set(o.v) }); }, { threshold: .6 }); ob.observe(el);
});

}
