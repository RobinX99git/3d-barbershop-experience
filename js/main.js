/* Borotva & Fésű
   1. Settings   2. Page (reveals, hours, booking)   3. The razor film (Three.js) */
(function () {
'use strict';

/* ---------- 1. Settings ---------- */
const BOOKING_EMAIL = 'foglalas@borotvaesfesu.example';   // where booking requests are addressed
const HOURS = { 0: null, 1: null, 2: [10, 19], 3: [10, 19], 4: [10, 20], 5: [10, 20], 6: [9, 16] };   // 0 = Sunday

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (v, a, b) => clamp((v - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.add('js');

/* ---------- 2. Page ---------- */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.rise').forEach(el => io.observe(el));

(function hours() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false })
    .formatToParts(new Date()).reduce((o, p) => (o[p.type] = p.value, o), {});
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  const h = +parts.hour + parts.minute / 60, t = HOURS[day];
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let msg;
  if (t && h >= t[0] && h < t[1]) msg = `Open now, until ${t[1]}:00`;
  else if (t && h < t[0]) msg = `Closed, opens today at ${t[0]}:00`;
  else { let d = 1; while (!HOURS[(day + d) % 7]) d++; msg = `Closed, opens ${d === 1 ? 'tomorrow' : names[(day + d) % 7]} at ${HOURS[(day + d) % 7][0]}:00`; }
  $('[data-now]').textContent = msg;
  const row = $(`tr[data-d="${day}"]`); if (row) row.classList.add('today');
})();

(function booking() {
  const dlg = $('.book'), f = $('form', dlg), note = $('[data-note]'), el = f.elements;
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayOf = v => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  function times() {
    const t = el.day.value ? HOURS[dayOf(el.day.value)] : null, was = el.time.value;
    el.time.innerHTML = '';
    if (t) for (let h = t[0]; h < t[1] - 1; h++) for (const m of ['00', '30']) el.time.add(new Option(`${h}:${m}`));
    if ([...el.time.options].some(o => o.value === was)) el.time.value = was;
    el.time.disabled = !t;
    note.textContent = t || !el.day.value ? '' : 'We are closed on Sundays and Mondays. Pick another day.';
    return !!t;
  }
  el.day.addEventListener('change', times);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-book]'); if (!b) return;
    if (b.dataset.book) el.service.value = b.dataset.book;
    el.barber.value = b.dataset.barber || 'Whoever is free';
    const d = new Date(); d.setDate(d.getDate() + 1);
    el.day.min = iso(d);
    while (!HOURS[d.getDay()]) d.setDate(d.getDate() + 1);
    if (!el.day.value) el.day.value = iso(d);
    times(); dlg.showModal();
  });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  f.addEventListener('submit', e => {
    if (!e.submitter || e.submitter.value !== 'send') return;
    e.preventDefault();
    if (!times()) return;
    const service = el.service.selectedOptions[0].text;
    const body = `Hello,\n\nI would like to book:\n\nService: ${service}\nBarber: ${el.barber.value}\nDay: ${el.day.value}\nTime: ${el.time.value}\n\nName:\nPhone:\n`;
    location.href = `mailto:${BOOKING_EMAIL}?subject=${encodeURIComponent('Booking: ' + service)}&body=${encodeURIComponent(body)}`;
    note.textContent = 'Your email app should be open. Send the message to finish the request.';
  });
})();

/* ---------- 3. The razor film ---------- */
const film = $('.film'), stage = $('.stage'), canvas = $('#gl');
const bgShop = $('.bg-shop'), bgChair = $('.bg-chair'), shaft = $('.shaft'), labelBox = $('.labels');
const windows = $$('[data-from]').map(el => ({ el, a: +el.dataset.from, b: +el.dataset.to }));
let W = 1, H = 1, tall = false, s = 0, goal = 0;

const readScroll = () => { goal = clamp((scrollY - film.offsetTop) / H, 0, film.offsetHeight / H - 1); };

/* Captions: one at a time, each fades fully out before the next begins. */
function captions() {
  for (const w of windows) {
    const o = Math.min(w.a < 0 ? 1 : smooth(seg(s, w.a - .12, w.a + .1)), 1 - smooth(seg(s, w.b - .06, w.b + .14)));
    const y = (1 - smooth(seg(s, w.a - .12, w.a + .2))) * 40 * (w.a < 0 ? 0 : 1) - smooth(seg(s, w.b - .06, w.b + .16)) * 40;
    w.el.style.opacity = o.toFixed(3);
    w.el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
    w.el.style.visibility = o < .01 ? 'hidden' : 'visible';
  }
}

/* Camera film. p = scroll in screens. az/el/dist orbit the target; x/y shift the picture (share of the screen)
   so the razor always sits clear of the words; rx/ry/rz pose the razor; spin lets it turn freely. */
const row = (p, az, el, dist, tx, ty, x, y, rx, rz, fold, spin) => ({ p, az, el, dist, tx, ty, x, y, rx, rz, fold, spin });
/* tx/ty aim at a point on the razor itself (blade is right, scales are left); fold turns the blade on its pin. */
const WIDE = [
  /*   p     az   el  dist   tx    ty     x     y    rx   rz  fold spin */
  row(0,     0,   3, 4.1,   .02, -.06,    0, -.055,  0, -16, -10, 1),
  row(.6,    8,   5, 3.75,  .04, -.05,    0, -.05,   0, -16, -10, .5),
  row(1.15, 26,   8, 2.55,  .5,   .02,  .17, -.07,  -6, -18,  -8, 0),
  row(2.05, 50,   6, 2.2,   .56,  .04,  .17, -.07,  -2, -14,  -4, 0),
  row(2.45,148,  12, 2.35, -.24, -.40, -.13, -.13,   4,   2,   0, 0),
  row(3.35,172,   7, 2.15, -.3,  -.42, -.13, -.13,   8,   4,   4, 0),
  row(3.75,302,  16, 2.1,   .46,  -.04, .21, -.09,   0,   4,  -6, 0),
  row(4.65,336,  20, 1.8,   .48,  -.04, .21, -.08,   0,  11,  -8, 0),
  row(5.25,326,  12, 4.7,   .12, -.13,    0,  .0,    0,  -2, -30, 0),
  row(6.9, 340,   9, 4.5,   .12, -.13,    0,  .0,    0,  -2, -30, 0),
  row(7.6, 352,   5, 5.2,   .0,   0,      0,  0,     0, -12, -10, .3)
];
/* Phones: the razor stands up to use the tall screen, words sit underneath. */
const TALL = [
  row(0,     0,   3, 7.7,   .02, -.05,    0, -.07,   0,  22,  -6, 1),
  row(.6,    8,   5, 7.0,   .02, -.05,    0, -.07,   0,  22,  -6, .5),
  row(1.15, 22,   8, 4.7,   .48, -.02,    0, -.17,  -4,   6,  -8, 0),
  row(2.05, 42,   6, 4.2,   .54,  .0,     0, -.17,  -2,  12,  -4, 0),
  row(2.45,152,  10, 5.0,  -.42, -.36,    0, -.18,   4,  12,   0, 0),
  row(3.35,172,   7, 4.6,  -.5,  -.40,    0, -.18,   6,  14,   4, 0),
  row(3.75,310,  14, 3.6,   .5,  -.02,    0, -.17,   0,   4,  -6, 0),
  row(4.65,338,  18, 3.1,   .54,  .0,     0, -.17,   0,   8, -10, 0),
  row(5.25,352,   8, 9.6,   .0,   .0,     0,  .035,  0,  -2, -32, 0),
  row(6.9, 356,   6, 9.2,   .0,   .0,     0,  .035,  0,  -2, -32, 0),
  row(7.6, 364,   5, 8.6,   .0,   0,      0,  0,     0,  10, -10, .3)
];

function poseAt(p) {
  const K = tall ? TALL : WIDE, out = {};
  let i = 0; while (i < K.length - 2 && p > K[i + 1].p) i++;
  const a = K[i], b = K[i + 1], h = b.p - a.p, t = clamp((p - a.p) / h), t2 = t * t, t3 = t2 * t;
  const prev = K[i - 1] || a, next = K[i + 2] || b;
  for (const k in a) {                                   // cubic Hermite with flat-limited slopes: no overshoot, no stops
    const d = (b[k] - a[k]) / h, d0 = prev === a ? 0 : (a[k] - prev[k]) / (a.p - prev.p), d1 = next === b ? 0 : (next[k] - b[k]) / (next.p - b.p);
    const m0 = d0 * d <= 0 ? 0 : 2 * d0 * d / (d0 + d), m1 = d1 * d <= 0 ? 0 : 2 * d1 * d / (d1 + d);
    out[k] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * m1;
  }
  return out;
}

/* Exploded view: how far each named part of the GLB travels, and its label.
   Distances are in razor lengths / 2 (the razor is 2 units long). */
const PARTS = {
  scale_back:  { move: [-.12, .30, -.45], tall: [.1, 1.0, -.1],  label: 'Back scale',  note: 'thin, so the blade can close', at: [-.3, .02], side: 'up', h: 62 },
  blade:       { move: [.10, .14, 0],     tall: [-.3, .5, 0],     label: 'Blade',       note: 'hollow ground steel',          at: [.1, .24],  side: 'up', h: 62 },
  scale_front: { move: [0, -.06, .45],     tall: [.1, -.12, .1],    label: 'Front scale', note: 'black, worn by the thumb',     at: [.16, -.06], side: 'dn', h: 40 },
  pin_pivot:   { move: [-.05, .12, 1.4],   tall: [-.5, .04, 3.8],   label: 'Pivot pin',   note: 'the hinge',                    at: [0, -.075], side: 'dn', h: 40 },
  pin_end:     { move: [-.2, .25, 1.35],    tall: [.26, .04, 3.8], label: 'End pin',     note: 'holds the scales together',    at: [0, -.075], side: 'dn', h: 40 }
};
const explodeAt = p => smooth(seg(p, 4.75, 5.55)) * (1 - smooth(seg(p, 6.75, 7.45)));

function noGL() { document.documentElement.classList.add('nogl'); }

function start() {
  if (!window.THREE) return noGL();
  const T = window.THREE;
  let R;
  try { R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return noGL(); }
  document.documentElement.classList.add('gl');
  R.outputColorSpace = T.SRGBColorSpace;
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  R.setClearColor(0, 0);

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .05, 60);
  const FLOOR = () => tall ? -1.45 : -.8;

  /* What the steel reflects: a dark room, one big warm lamp, a window strip, a row of bulbs. */
  (function environment() {
    const e = new T.Scene(), box = (w, h, d, x, y, z, c, k) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
    const room = new T.Mesh(new T.SphereGeometry(12, 32, 16), new T.ShaderMaterial({ side: T.BackSide,
      vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 v;void main(){float h=v.y*.5+.5;vec3 c=mix(vec3(.018,.010,.005),vec3(.085,.048,.024),smoothstep(.1,.55,h));c=mix(c,vec3(.012,.008,.005),smoothstep(.6,1.,h));gl_FragColor=vec4(c,1.);}' }));
    e.add(room);
    box(3.6, 1.7, .1, -3.6, 5.6, 4.6, '#fff0dc', 11);
    box(.7, 7, .1, 7, 1.5, 3, '#fff0df', 12);
    box(.6, 7, .1, -7, 1, 1.5, '#ffc890', 9);
    box(8, .5, .1, 0, 7.5, -3, '#ffe0b8', 12);
    box(6, .4, .1, 0, 3, -8, '#ff9d4a', 4);
    box(9, .6, .1, 0, -4.5, 6, '#7a3f1c', 1.2);
    for (let i = 0; i < 7; i++) { const b = new T.Mesh(new T.SphereGeometry(.2, 12, 8), new T.MeshBasicMaterial({ color: new T.Color('#ffb566').multiplyScalar(40) })); b.position.set(-6 + i * 2, 4.2, 7 - (i % 2)); e.add(b); }
    const g = new T.PMREMGenerator(R); scene.environment = g.fromScene(e, .035).texture; g.dispose();
    scene.environmentIntensity = .85;
  })();

  /* One hard spotlight, two thin rims. */
  const key = new T.SpotLight('#ffd7a6', 150, 0, .42, .75, 2);
  key.position.set(-1.6, 5.2, 3.6); key.target.position.set(0, -.1, -.3);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -.0004; key.shadow.normalBias = .01;
  key.shadow.camera.near = 2; key.shadow.camera.far = 12;
  const rim = new T.DirectionalLight('#ffb070', 3.2); rim.position.set(3.4, 1.6, -4);
  const edge = new T.DirectionalLight('#ffe7cf', .7); edge.position.set(5, 1, 2);
  scene.add(key, key.target, rim, edge);

  /* BOROTVA, standing behind the razor and lit by the same lamp. */
  const word = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({ color: '#c99a5f', transparent: true, roughness: .95, metalness: 0, envMapIntensity: .25, depthWrite: false, emissive: '#c08a4c', emissiveIntensity: .05 }));
  word.position.z = -1.5; word.receiveShadow = true; word.renderOrder = -2; scene.add(word);
  let wordAspect = 5;
  function drawWord() {
    /* set small and scaled up, so the optical size keeps enough body in the hairlines of V and A */
    const c = document.createElement('canvas'), x = c.getContext('2d'), px = 26, z = 34, pad = 20;
    const set = () => { x.font = `700 ${px}px "Bodoni Moda"`; x.letterSpacing = '-.5px'; }; set();
    const m = x.measureText('BOROTVA');
    c.width = Math.ceil((m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * z) + pad * 2; c.height = Math.ceil((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * z) + pad * 2;
    x.setTransform(z, 0, 0, z, pad, pad); set(); x.fillStyle = '#fff'; x.fillText('BOROTVA', m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false;
    word.material.map = t; word.material.emissiveMap = t; word.material.needsUpdate = true; wordAspect = c.width / c.height;
  }

  let floor;
  /* The counter: near black, just enough grain to catch the pool of light, dissolving into the photograph. */
  (function counter() {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#2a1a0f'; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 2600; i++) { const y = Math.random() * 1024, l = 120 + Math.random() * 700; x.strokeStyle = `rgba(${Math.random() < .5 ? '10,5,2' : '92,56,30'},${Math.random() * .16})`; x.lineWidth = .6 + Math.random() * 1.8; x.beginPath(); const x0 = Math.random() * 1024 - 200; x.moveTo(x0, y); x.bezierCurveTo(x0 + l * .3, y + Math.random() * 8 - 4, x0 + l * .6, y + Math.random() * 8 - 4, x0 + l, y); x.stroke(); }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = T.RepeatWrapping; map.repeat.set(2, 2);
    const a = document.createElement('canvas'); a.width = a.height = 256; const y = a.getContext('2d'), g = y.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ccc'); g.addColorStop(1, '#000'); y.fillStyle = g; y.fillRect(0, 0, 256, 256);
    const f = floor = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshStandardMaterial({ map, alphaMap: new T.CanvasTexture(a), transparent: true, roughness: .7, metalness: 0, envMapIntensity: .05, color: '#4b3728', depthWrite: false }));
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true; f.renderOrder = -1; scene.add(f);
  })();

  /* Soft contact shadow: the razor's depth seen from the counter, blurred. */
  const contact = (function () {
    const S = 3.2, N = 512, a = new T.WebGLRenderTarget(N, N), b = new T.WebGLRenderTarget(N, N);
    const c = new T.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 0, 1.3); c.rotation.x = Math.PI / 2;
    const depth = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'varying float d;void main(){vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);d=p.z*.5+.5;gl_Position=p;}', fragmentShader: 'varying float d;void main(){gl_FragColor=vec4(0.,0.,0.,pow(1.-d,1.4)*1.15);}' });
    const qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new T.Scene();
    const blur = new T.ShaderMaterial({ depthTest: false, depthWrite: false, blending: T.NoBlending, uniforms: { t: { value: null }, d: { value: new T.Vector2() } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){float s=0.,w=0.;for(int i=-8;i<=8;i++){float k=exp(-float(i*i)/28.);s+=texture2D(t,u+d*float(i)).a*k;w+=k;}gl_FragColor=vec4(0.,0.,0.,s/w);}' });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur); quad.frustumCulled = false; qs.add(quad);
    const plane = new T.Mesh(new T.PlaneGeometry(S, S), new T.MeshBasicMaterial({ map: a.texture, color: 0, transparent: true, depthWrite: false, toneMapped: false }));
    plane.rotation.x = -Math.PI / 2; plane.scale.y = -1; plane.material.side = T.DoubleSide; plane.renderOrder = 0; scene.add(plane);
    return function () {
      c.position.y = floor.position.y = FLOOR(); plane.position.y = FLOOR() + .004; c.far = tall ? 1.9 : 1.3; c.updateProjectionMatrix();
      const hide = scene.children.filter(o => o.visible && o !== rig && !o.isLight); hide.forEach(o => o.visible = false);
      scene.overrideMaterial = depth; const sh = R.shadowMap.enabled; R.shadowMap.enabled = false;
      R.setRenderTarget(a); R.clear(); R.render(scene, c); scene.overrideMaterial = null; hide.forEach(o => o.visible = true);
      for (const r of [2.1, 1.1]) {
        blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set(r / N, 0); R.setRenderTarget(b); R.render(qs, qc);
        blur.uniforms.t.value = b.texture; blur.uniforms.d.value.set(0, r / N); R.setRenderTarget(a); R.render(qs, qc);
      }
      R.setRenderTarget(null); R.shadowMap.enabled = sh;
    };
  })();

  /* Dust in the lamp light. */
  const dust = (function () {
    const n = 90, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 4; p[i * 3 + 1] = Math.random() * 2.4 - .6; p[i * 3 + 2] = Math.random() * 2.6 - 1.2; }
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,214,160,1)'); g.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p, 3));
    const pts = new T.Points(geo, new T.PointsMaterial({ map: new T.CanvasTexture(c), size: .016, transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending })); scene.add(pts); return pts;
  })();

  /* rig (float + lean to the pointer) > spin > pose > model */
  const rig = new T.Group(), spin = new T.Group(), pose = new T.Group(); rig.add(spin); spin.add(pose); scene.add(rig);
  const parts = []; let ready = false, hinge = null, pins = [], born = 0;

  function addModel(gltf) {
    const m = gltf.scene, box = new T.Box3().setFromObject(m), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
    const k = 2 / Math.max(size.x, size.y, size.z), holder = new T.Group();
    m.position.sub(mid); holder.scale.setScalar(k); holder.add(m); pose.add(holder); holder.updateMatrixWorld(true);
    m.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; 
      /* one scan material for all parts; steel, black scales and pins each get their own response to the lamp */
      o.material = o.material.clone(); o.material.normalScale.set(1.2, 1.2);
      if (o.name === 'blade') { o.material.roughness = .66; o.material.envMapIntensity = 1.15; }
      else if (o.name.startsWith('pin')) { o.material.roughness = .5; o.material.envMapIntensity = 3.2; o.material.color.setRGB(4, 3.4, 2.6); }
      else { o.material.roughness = .58; o.material.envMapIntensity = 2.8; }
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (o.material[key]) o.material[key].anisotropy = R.capabilities.getMaxAnisotropy();
    });
    /* hang the blade on its real pin so it can open and close; give the pins their own centre so they can turn */
    const hang = (o, at) => { const g = new T.Group(); g.position.copy(at); o.parent.add(g); g.add(o); o.position.sub(at); return g; };
    const mid3 = o => o.parent.worldToLocal(new T.Box3().setFromObject(o).getCenter(new T.Vector3()));
    const blade = m.getObjectByName('blade'), p1 = m.getObjectByName('pin_pivot'), p2 = m.getObjectByName('pin_end');
    const c1 = mid3(p1), c2 = mid3(p2);
    hinge = hang(blade, c1.clone().setZ(0)); pins = [hang(p1, c1), hang(p2, c2)];
    const bodies = { blade: hinge, pin_pivot: pins[0], pin_end: pins[1] };
    m.updateMatrixWorld(true);
    for (const name in PARTS) {
      const o = m.getObjectByName(name); if (!o) continue;
      const d = PARTS[name], body = bodies[name] || o, el = document.createElement('div');
      el.className = 'lb ' + d.side; el.innerHTML = `<s></s><span>${d.label}<small>${d.note}</small></span>`; el.style.setProperty('--h', d.h + 'px'); labelBox.append(el);
      const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3());
      pose.worldToLocal(c);
      /* anchor = the part's own centre, nudged along the razor, kept in the part's local space so it follows the blade */
      c.x += d.at[0]; c.y += d.at[1]; pose.localToWorld(c); body.worldToLocal(c);
      parts.push({ body, k, d, home: body.position.clone(), move: new T.Vector3(), at: c, el, i: parts.length });
    }
    ready = true; born = 0; readScroll(); s = goal;
    stage.classList.add('ready');
  }
  const fail = e => { console.warn('The razor model could not be loaded.', e); document.documentElement.classList.remove('gl'); noGL(); R.setAnimationLoop(null); canvas.hidden = true; };
  function load() {
    const L = new T.GLTFLoader(); L.setMeshoptDecoder(T.MeshoptDecoder);
    const parse = b => L.parse(b, '', addModel, fail);
    if (location.protocol === 'file:') {                 // opened by double click: browsers block fetch, so use the inline copy
      const sc = document.createElement('script'); sc.src = 'models/razor.inline.js'; sc.onerror = fail;
      sc.onload = () => parse(Uint8Array.from(atob(window.RAZOR_GLB), c => c.charCodeAt(0)).buffer); document.head.append(sc);
    } else L.load('models/razor.glb', addModel, e => { if (e.total) $('.load').style.setProperty('--p', e.loaded / e.total); }, fail);
  }

  function size() {
    W = stage.clientWidth; H = stage.clientHeight; tall = W / H < .85;
    R.setPixelRatio(Math.min(devicePixelRatio || 1, tall ? 2 : 1.75)); R.setSize(W, H, false);
    cam.aspect = W / H; readScroll();
  }
  function fitWord() {                                   // always edge to edge on the hero, whatever the screen shape
    const d = poseAt(0).dist + 1.5, h = 2 * d * Math.tan(T.MathUtils.degToRad(cam.fov / 2)), w = h * W / H * (tall ? .93 : .92);
    word.scale.set(w, w / wordAspect * (tall ? 2.5 : W / H > 2 ? .9 : 1.12), 1);
    word.position.set(tall ? .04 : .02, tall ? .3 : 0, -1.5);
  }

  /* Pointer: the razor leans toward it. */
  let mx = 0, my = 0, lx = 0, ly = 0;
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  document.addEventListener('pointerleave', () => { mx = my = 0; });

  const rad = T.MathUtils.degToRad, tgt = new T.Vector3(), v = new T.Vector3(); let turn = 0, last = 0, on = true;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (!on || !ready) return;
    if (!born) { R.compile(scene, cam); born = now + 350; }
    const still = calm.matches, t = still ? 0 : now / 1000;
    s = still ? goal : s + (goal - s) * (1 - Math.exp(-dt * 7.5));
    const k = poseAt(s), ex = explodeAt(s);

    if (still) turn = 0; else {                          // slow at the flattering angles, quicker when seen end on
      const speed = .16 + .5 * Math.sin(turn) ** 2, near = Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
      turn += (k.spin * speed + (1 - k.spin) * (near - turn) * 3.2) * dt;
    }
    lx += ((still ? 0 : mx) - lx) * (1 - Math.exp(-dt * 4)); ly += ((still ? 0 : my) - ly) * (1 - Math.exp(-dt * 4));
    const loose = 1 - .82 * ex;                          // hold steady while the parts are out, so labels stay put
    rig.rotation.set(ly * .16 * loose, lx * .24 * loose, -lx * .05 * loose); rig.position.y = Math.sin(t * .7) * .018 * loose;
    spin.rotation.y = turn; pose.rotation.set(rad(k.rx) + Math.sin(t * .45) * .05 * loose, Math.sin(t * .33) * .05 * loose, rad(k.rz));

    for (const p of parts) p.body.position.copy(p.home).addScaledVector(p.move.fromArray(tall ? p.d.tall : p.d.move), ex / p.k);
    /* on arrival the razor swings open */
    const op = still ? 1 : 1 - Math.pow(1 - clamp((now - born) / 2300), 4);
    hinge.rotation.z = rad(k.fold + (1 - op) * 136);
    for (const g of pins) { g.rotation.set(0, ex * 1.05, ex * .22); g.scale.setScalar(1 + ex * (tall ? .7 : .35)); }

    const az = rad(k.az) + lx * .035, el = rad(k.el) - ly * .02;
    tgt.set(k.tx * Math.cos(rad(k.rz)) - k.ty * Math.sin(rad(k.rz)), k.tx * Math.sin(rad(k.rz)) + k.ty * Math.cos(rad(k.rz)), 0);
    cam.position.set(tgt.x + Math.sin(az) * Math.cos(el) * k.dist, tgt.y + Math.sin(el) * k.dist, tgt.z + Math.cos(az) * Math.cos(el) * k.dist);
    cam.lookAt(tgt); cam.setViewOffset(W, H, -k.x * W, -k.y * H, W, H); cam.updateProjectionMatrix();

    /* the lamp travels with the camera so the steel is never left dark */
    key.position.set(-1.6, 5.2, 3.6).applyAxisAngle(T.Object3D.DEFAULT_UP, az * .82);
    scene.environmentRotation.y = az * .92;
    rim.position.set(3.4, 1.6, -4).applyAxisAngle(T.Object3D.DEFAULT_UP, az);
    word.material.opacity = 1 - smooth(seg(s, .55, 1.0)); word.visible = word.material.opacity > .01;
    dust.rotation.y = t * .012; dust.position.y = Math.sin(t * .1) * .1;
    contact(); R.render(scene, cam);

    const cx = smooth(seg(s, 2.05, 2.5)) * (1 - smooth(seg(s, 4.8, 5.3)));
    bgShop.style.transform = `translate3d(${(-Math.sin(az) * 9 - lx * .8).toFixed(2)}%,${(k.el * .12).toFixed(2)}%,0) scale(${(1 + .035 * s).toFixed(3)})`;
    bgChair.style.opacity = cx.toFixed(3);
    bgChair.style.transform = `translate3d(${((3 - s) * 4 - lx * .8).toFixed(2)}%,0,0) scale(${(1.05 + .03 * s).toFixed(3)})`;
    shaft.style.transform = `translateX(calc(-50% + ${(k.x * 100).toFixed(1)}vw))`;
    captions();

    const lo = smooth(seg(s, 5.35, 5.7)) * (1 - smooth(seg(s, 6.6, 6.85)));
    if (lo > .001 || labelBox.dataset.on) {
      labelBox.dataset.on = lo > .001 ? 1 : '';
      for (const p of parts) {
        v.copy(p.at); p.body.localToWorld(v); v.project(cam);
        p.el.style.transform = `translate3d(${((v.x * .5 + .5) * W).toFixed(1)}px,${((-v.y * .5 + .5) * H).toFixed(1)}px,0)`;
        const q = smooth(clamp(lo * (1 + parts.length * .12) - p.i * .12)); p.el.style.opacity = q; p.el.firstChild.style.transform = `scaleY(${q})`;
      }
    }
  }

  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('resize', () => { size(); fitWord(); });
  new IntersectionObserver(e => { on = e[0].isIntersecting; }).observe(film);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('context lost'); });
  size();
  document.fonts.load('700 100px "Bodoni Moda"', 'BOROTVA').finally(() => { drawWord(); fitWord(); load(); R.setAnimationLoop(frame); });
  window.__film = { get s() { return s; }, get ready() { return ready; }, jump() { readScroll(); s = goal; born = -1e5; } };
}

/* Without WebGL the words still follow the scroll. */
function plain() { const run = () => { if (!document.documentElement.classList.contains('nogl')) return; H = stage.clientHeight; readScroll(); s = goal; captions(); }; addEventListener('scroll', run, { passive: true }); addEventListener('resize', run); run(); }

captions(); start(); plain();
})();
