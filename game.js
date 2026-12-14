/* Duelo de Núcleos — juego de pelea 3D, de 2 a 4 jugadores.
   Modos: en este dispositivo (contra la CPU o 2 en un teclado) y en línea (cada jugador en su celular).
   El anfitrión de la sala simula la pelea y envía el estado a los demás por WebRTC (PeerJS). */
{
'use strict';
const CFG = Object.assign({
  peerPrefix: 'duelo-nucleos-v1-',
  peerServer: null,
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }]
}, window.DUELO_CONFIG || {});

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const r2 = v => Math.round(v * 100) / 100;
const ARENA_R = 12;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = n => '#' + n.toString(16).padStart(6, '0');
const QS = new URLSearchParams(location.search);
const IN_ARTIFACT = /claudeusercontent|claude\.ai|claude\.site/.test(location.hostname);

/* ------------------------------------------------------------------ personajes */
const CH = window.PERSONAJES;

function abDesc(a) {
  switch (a.k) {
    case 'shot': return (a.n > 1 ? `Lanza ${a.n} proyectiles de ${a.dmg} de daño` : `Lanza un proyectil de ${a.dmg} de daño`) +
      (a.slow ? ' que ralentiza' : '') + (a.stun ? ' que aturde' : '') + (a.pull ? ' que atrae al rival hacia ti' : '');
    case 'dash': return `Carga hacia adelante y golpea por ${a.dmg}`;
    case 'slam': return `Golpe al suelo: ${a.dmg} de daño a todos alrededor`;
    case 'leap': return `Salta sobre el rival más cercano: ${a.dmg} de daño en área`;
    case 'heal': return `Recupera ${a.amt} de vida`;
    case 'blink': return 'Aparece detrás del rival más cercano' + (a.dmg ? ` y golpea por ${a.dmg}` : '');
    case 'armor': return `Recibe ${Math.round(a.red * 100)}% menos daño por ${a.dur} s`;
    case 'haste': return `${Math.round((a.mul - 1) * 100)}% más velocidad por ${a.dur} s`;
    case 'rage': return `${Math.round((a.mul - 1) * 100)}% más daño por ${a.dur} s`;
    case 'mine': return `Deja una trampa: ${a.dmg} de daño al pisarla` + (a.stun ? ' y aturde' : '');
    case 'spin': return `Gira ${a.dur} s dañando a todos cerca` + (a.pull ? ' y atrayéndolos' : '');
    case 'meteor': return `Cae sobre el rival más cercano: ${a.dmg} de daño en área`;
    case 'chain': return `Rayo que salta entre ${a.j} rivales: ${a.dmg} de daño`;
    case 'beam': return `Rayo en línea recta de ${a.dmg} de daño`;
    case 'cloud': return `Nube sobre el rival que quita ${a.dps} por segundo` + (a.slow ? ' y ralentiza' : '');
    case 'wave': return a.kn < 0 ? `Atrae a los rivales de enfrente y quita ${a.dmg}` : `Onda frontal que empuja lejos y quita ${a.dmg}`;
    case 'drain': return `Mordida de ${a.dmg} de daño que te cura`;
  }
  return '';
}
const WIND = { shot: .15, beam: .3, wave: .2, drain: .15, blink: .1, chain: .15 };

/* ------------------------------------------------------------------ escena */
const canvas = $('c');
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x3a1640, 34, 110);
const camera = new THREE.PerspectiveCamera(50, 1, .1, 400);
camera.position.set(0, 14, 22);

const hemi = new THREE.HemisphereLight(0xa89cff, 0x40202e, .75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc89a, 1.15);
sun.position.set(10, 20, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
scene.add(sun);
const rim = new THREE.DirectionalLight(0x6a7aff, .55);
rim.position.set(-8, 6, -14);
scene.add(rim);

/* ------------------------------------------------------------------ escenarios */
// Cada escenario arma su cielo, su suelo y su decorado. Para agregar uno, suma una entrada a STAGES.
const shimmer = [];
let stageRoot = null, stageUpd = null, curStage = -1;
const UB = new THREE.BoxGeometry(1, 1, 1), US = new THREE.SphereGeometry(1, 10, 7), UC = new THREE.CylinderGeometry(1, 1, 1, 10), UK = new THREE.ConeGeometry(1, 1, 8);
const KEEP = new Set([UB, US, UC, UK]);
const smat = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .85, flatShading: true }, o || {}));
const glow = c => new THREE.MeshBasicMaterial({ color: c });
function put(G, g, mat, x, y, z, sx, sy, sz, ry) {
  const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
  if (ry) o.rotation.y = ry; G.add(o); return o;
}
function canvasTex(size, draw, rep) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t;
}
const speckle = (x, n, a, s = 512) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * a})`; x.fillRect(Math.random() * s, Math.random() * s, 3, 3); } };
function skyDome(G, top, mid, hor, low, stars) {
  const v = c => new THREE.Color(c);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cT: { value: v(top) }, cM: { value: v(mid) }, cH: { value: v(hor) }, cL: { value: v(low) } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 cT,cM,cH,cL;varying vec3 vP;void main(){float h=vP.y;vec3 c=h>0.?mix(mix(cH,cM,smoothstep(0.,.2,h)),cT,smoothstep(.2,.75,h)):mix(cH*.6,cL,smoothstep(0.,-.35,h));gl_FragColor=vec4(c,1.);}' });
  G.add(new THREE.Mesh(new THREE.SphereGeometry(160, 32, 16), m));
  if (stars) {
    const p = new Float32Array(stars * 3);
    for (let i = 0; i < stars; i++) { const a = Math.random() * TAU, y = .3 + Math.random() * .7, r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 140, y * 140, Math.sin(a) * r * 140], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    G.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
  }
}
function lights(o) {
  hemi.color.setHex(o.hs); hemi.groundColor.setHex(o.hg); hemi.intensity = o.hi;
  sun.color.setHex(o.sc); sun.intensity = o.si; rim.color.setHex(o.rc || 0x6a7aff);
  scene.fog.color.setHex(o.fc); scene.fog.near = o.fn || 34; scene.fog.far = o.ff || 120;
}
// suelo de la arena; float = isla flotante (con base de roca) o a ras del piso
function arena(G, tex, o) {
  const top = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R + .6, 48), new THREE.MeshStandardMaterial(Object.assign({ map: tex, roughness: .9 }, o.mat || {})));
  top.rotation.x = -Math.PI / 2; top.receiveShadow = true; G.add(top);
  const ring = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + .05, ARENA_R + .4, 64), new THREE.MeshBasicMaterial({ color: o.ring, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .02; G.add(ring);
  if (o.float) {
    const side = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_R + .6, ARENA_R - 1.5, 3.2, 12, 1, true), smat(o.side, { roughness: 1 }));
    side.position.y = -1.6; G.add(side);
    const bottom = new THREE.Mesh(new THREE.ConeGeometry(ARENA_R - 1.5, 9, 12), smat(o.bottom || o.side));
    bottom.rotation.x = Math.PI; bottom.position.y = -7.7; G.add(bottom);
  }
  if (o.ground !== undefined) {
    const gt = o.groundTex ? { map: o.groundTex } : {};
    const g = new THREE.Mesh(new THREE.CircleGeometry(150, 40), new THREE.MeshStandardMaterial(Object.assign({ color: o.ground, roughness: 1 }, gt)));
    g.rotation.x = -Math.PI / 2; g.position.y = -.04; g.receiveShadow = true; G.add(g);
  }
}
function falling(G, n, col, size, box, vy, drift) { // nieve o chispas
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * box, Math.random() * 30 - 2, (Math.random() - .5) * box], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, transparent: true, opacity: .9, depthWrite: false })); G.add(pts);
  let t = 0;
  return dt => {
    t += dt;
    for (let i = 0; i < n; i++) {
      let y = p[i * 3 + 1] + vy * dt; p[i * 3] += Math.sin(t + i) * drift * dt;
      if (y < -2) y += 30; if (y > 28) y -= 30; p[i * 3 + 1] = y;
    }
    g.attributes.position.needsUpdate = true;
  };
}
function pine(G, x, z, s, mats, lightsOn) {
  put(G, UC, mats.trunk, x, .6 * s, z, .2 * s, 1.2 * s, .2 * s);
  for (let k = 0; k < 3; k++) {
    put(G, UK, mats.leaf, x, (1.6 + k * 1.1) * s, z, (1.5 - k * .38) * s, 1.8 * s, (1.5 - k * .38) * s);
    put(G, UK, mats.snow, x, (2.05 + k * 1.1) * s, z, (.9 - k * .25) * s, .7 * s, (.9 - k * .25) * s);
  }
  if (lightsOn) for (let k = 0; k < 6; k++) {
    const a = k * 2.1 + x, h = (1.2 + k * .5) * s, r = (1.3 - k * .17) * s;
    put(G, US, mats.bulbs[k % mats.bulbs.length], x + Math.cos(a) * r, h, z + Math.sin(a) * r, .13 * s);
  }
}
function cloud(G, mat, x, y, z, s) {
  const c = new THREE.Group(); c.position.set(x, y, z); G.add(c);
  for (let k = 0; k < 5; k++) put(c, US, mat, (k - 2) * 1.3 * s, Math.sin(k * 1.7) * .4 * s, Math.cos(k * 2.3) * .8 * s, (1.4 + (k % 2) * .6) * s, (1 + (k % 3) * .3) * s, (1.3 + (k % 2) * .5) * s);
  return c;
}
function windowsTex(lit, base) {
  return canvasTex(256, (x, s) => {
    x.fillStyle = base; x.fillRect(0, 0, s, s);
    for (let r = 0; r < 16; r++) for (let c = 0; c < 8; c++) {
      x.fillStyle = Math.random() < lit ? `hsl(${40 + Math.random() * 20},90%,${60 + Math.random() * 25}%)` : 'rgba(0,0,0,.55)';
      x.fillRect(c * 32 + 7, r * 16 + 4, 18, 9);
    }
  });
}

const STAGES = [
 { n: 'Estadio Carmesí', build(G) {
    skyDome(G, 0x03060f, 0x101a3a, 0x3b2a55, 0x06080e, 260);
    lights({ hs: 0xb8c4ff, hg: 0x1d3a1a, hi: .8, sc: 0xffffff, si: 1.25, rc: 0xff4050, fc: 0x0c1020, fn: 45, ff: 150 });
    const pitch = canvasTex(512, (x, s) => {
      for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? '#2f8a3a' : '#38a046'; x.fillRect(i * s / 10, 0, s / 10, s); }
      speckle(x, 1500, .05);
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 5;
      x.beginPath(); x.arc(s / 2, s / 2, 80, 0, TAU); x.stroke(); x.beginPath(); x.moveTo(s / 2, 0); x.lineTo(s / 2, s); x.stroke();
      x.beginPath(); x.arc(s / 2, s / 2, 8, 0, TAU); x.fillStyle = '#fff'; x.fill();
    });
    arena(G, pitch, { ring: 0xffffff, ground: 0x2e7a35 });
    const red = smat(0xb3121f), dark = smat(0x7c0b14), steel = smat(0x3a3f4a);
    put(G, new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), smat(0xa50f1c, { side: THREE.DoubleSide }), 0, .45, 0, ARENA_R + 4, .9, ARENA_R + 4);
    const N = 24;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU, ry = -a + Math.PI / 2;
      for (let t = 0; t < 4; t++) {
        const r = 22 + t * 4, w = TAU * r / N * 1.04;
        put(G, UB, (i + t) % 2 ? red : dark, Math.cos(a) * r, 1.2 + t * 2.4, Math.sin(a) * r, w, 2.4 + t * 2.4, 4, ry).position.y = (2.4 + t * 2.4) / 2;
      }
      put(G, UB, steel, Math.cos(a) * 38.5, 13, Math.sin(a) * 38.5, TAU * 38.5 / N * 1.05, 1, 9, ry);
    }
    // público: puntos de colores sobre las gradas
    const n = 1800, p = new Float32Array(n * 3), c = new Float32Array(n * 3), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const t = i % 4, a = Math.random() * TAU, r = 20.5 + t * 4 + Math.random() * 2.6;
      p.set([Math.cos(a) * r, 2.4 + t * 2.4 + .3, Math.sin(a) * r], i * 3);
      col.setHex([0xff2a3a, 0xffffff, 0xd81020, 0xffd0d0, 0x222222][Math.random() * 5 | 0]); c.set([col.r, col.g, col.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    G.add(new THREE.Points(g, new THREE.PointsMaterial({ size: .55, vertexColors: true })));
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * TAU + Math.PI / 4, x = Math.cos(a) * 41, z = Math.sin(a) * 41;
      put(G, UC, steel, x, 13, z, .5, 26, .5);
      const panel = put(G, UB, glow(0xf4f8ff), x * .97, 26.5, z * .97, 6, 3, .5, -a + Math.PI / 2); panel.rotation.x = .5;
    }
  } },
 { n: 'Navidad nevada', build(G) {
    skyDome(G, 0x070d26, 0x1d2b5c, 0x8a8fc0, 0xdde6ff, 220);
    lights({ hs: 0xcfe0ff, hg: 0x8a94b8, hi: .85, sc: 0xdfe9ff, si: .95, rc: 0xffb070, fc: 0x26305a, fn: 32, ff: 115 });
    const snowT = canvasTex(512, (x, s) => {
      x.fillStyle = '#eef3ff'; x.fillRect(0, 0, s, s); speckle(x, 3000, .06);
      x.strokeStyle = 'rgba(140,170,220,.45)'; x.lineWidth = 6; x.beginPath(); x.arc(s / 2, s / 2, 120, 0, TAU); x.stroke();
    });
    arena(G, snowT, { ring: 0xffd27a, ground: 0xe6edfb });
    const mats = { trunk: smat(0x5a3a22), leaf: smat(0x1f6b3a), snow: smat(0xf4f8ff), bulbs: [glow(0xff3b3b), glow(0xffd23a), glow(0x4fb8ff), glow(0x7dff6a)] };
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + .15, r = 19 + (i % 3) * 5;
      pine(G, Math.cos(a) * r, Math.sin(a) * r, 1.1 + (i % 4) * .25, mats, true);
    }
    pine(G, 0, -34, 4, mats, true);
    const star = put(G, new THREE.OctahedronGeometry(1), glow(0xffe066), 0, 16.8, -34, 1.1); shimmer.push(star);
    const walls = [smat(0x8a4a2a), smat(0xc0392b), smat(0xe8d8b8), smat(0x4a6a8a)], roof = smat(0xf4f8ff), win = glow(0xffc35a);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU + .5, r = 34 + (i % 2) * 6, x = Math.cos(a) * r, z = Math.sin(a) * r, ry = -a - Math.PI / 2;
      put(G, UB, walls[i % 4], x, 2, z, 6, 4, 5, ry);
      const rf = put(G, UK, roof, x, 5.3, z, 4.6, 2.6, 4.6, ry + Math.PI / 4); rf.geometry = new THREE.ConeGeometry(1, 1, 4);
      put(G, UB, win, x - Math.cos(a) * 2.55, 2.2, z - Math.sin(a) * 2.55, 1.2, 1.1, .1, ry);
    }
    const sn = falling(G, 700, 0xffffff, .28, 90, -2.2, 1.2);
    return { upd: sn };
  } },
 { n: 'Infierno', build(G) {
    skyDome(G, 0x0c0000, 0x4a0800, 0xff5a1a, 0x200200, 0);
    lights({ hs: 0xff9a70, hg: 0x2a0000, hi: .75, sc: 0xff8a50, si: 1.2, rc: 0xff2a00, fc: 0x3a0804, fn: 30, ff: 120 });
    const rock = canvasTex(512, (x, s) => {
      x.fillStyle = '#2a1512'; x.fillRect(0, 0, s, s); speckle(x, 3000, .08);
      x.strokeStyle = '#ff6a1a'; x.shadowColor = '#ff3a00'; x.shadowBlur = 12; x.lineWidth = 3;
      for (let k = 0; k < 18; k++) { let px = Math.random() * s, py = Math.random() * s; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 6; j++) { px += (Math.random() - .5) * 90; py += (Math.random() - .5) * 90; x.lineTo(px, py); } x.stroke(); }
    });
    arena(G, rock, { ring: 0xff6a1a, float: true, side: 0x2a1410, bottom: 0x1a0a08, mat: { emissive: 0x501000, emissiveIntensity: .5 } });
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0xff4a10 }));
    lava.rotation.x = -Math.PI / 2; lava.position.y = -12; G.add(lava);
    const sm = smat(0x1e0b08);
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * TAU + Math.random() * .2, r = 55 + Math.random() * 40, h = 16 + Math.random() * 34;
      put(G, UK, sm, Math.cos(a) * r, h / 2 - 12, Math.sin(a) * r, 4 + Math.random() * 6, h, 4 + Math.random() * 6);
    }
    const flames = [], fm = new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: .85 }), bm = smat(0x3a1a14);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + .3, x = Math.cos(a) * (ARENA_R + 2.4), z = Math.sin(a) * (ARENA_R + 2.4);
      put(G, UC, bm, x, .6, z, .9, 2.2, .9);
      flames.push(put(G, UK, fm, x, 2.6, z, .7, 2, .7));
    }
    for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, r = 18 + Math.random() * 14; const o = put(G, new THREE.DodecahedronGeometry(1), sm, Math.cos(a) * r, -3 - Math.random() * 6, Math.sin(a) * r, .6 + Math.random() * 1.4); o.userData.f = Math.random() * TAU; shimmer.push(o); }
    const em = falling(G, 350, 0xffa040, .35, 70, 3, 1.5);
    let t = 0;
    return { upd: dt => { em(dt); t += dt; flames.forEach((f, i) => { f.scale.y = 2 + Math.sin(t * 9 + i) * .45; f.scale.x = f.scale.z = .7 + Math.sin(t * 7 + i * 2) * .1; }); lava.material.color.setHSL(.04, 1, .5 + Math.sin(t * 1.5) * .05); } };
  } },
 { n: 'El cielo', build(G) {
    skyDome(G, 0x2f7dff, 0x8cc8ff, 0xfff0c8, 0xffffff, 0);
    lights({ hs: 0xffffff, hg: 0xcfe0ff, hi: 1, sc: 0xfff0d0, si: 1.15, rc: 0xffd27a, fc: 0xdcecff, fn: 45, ff: 150 });
    const marble = canvasTex(512, (x, s) => {
      x.fillStyle = '#f6f1e4'; x.fillRect(0, 0, s, s); speckle(x, 2000, .04);
      x.strokeStyle = 'rgba(200,160,60,.75)'; x.lineWidth = 5;
      for (let r = 70; r < 256; r += 60) { x.beginPath(); x.arc(s / 2, s / 2, r, 0, TAU); x.stroke(); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.beginPath(); x.moveTo(s / 2 + Math.cos(a) * 70, s / 2 + Math.sin(a) * 70); x.lineTo(s / 2 + Math.cos(a) * 250, s / 2 + Math.sin(a) * 250); x.stroke(); }
    });
    arena(G, marble, { ring: 0xffc23a, float: true, side: 0xf0ead8, bottom: 0xe8e0cc });
    const white = smat(0xffffff, { roughness: 1 }), gold = smat(0xe0b040, { metalness: .5, roughness: .4 }), col = smat(0xf4f0e6);
    const clouds = new THREE.Group(); G.add(clouds);
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = 22 + Math.random() * 60; cloud(clouds, white, Math.cos(a) * r, -6 - Math.random() * 10, Math.sin(a) * r, 1.5 + Math.random() * 2); }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + .2, x = Math.cos(a) * (ARENA_R + 2.4), z = Math.sin(a) * (ARENA_R + 2.4);
      put(G, UC, col, x, 2.5, z, .55, 5, .55); put(G, UB, gold, x, 5.15, z, 1.4, .3, 1.4); put(G, UB, gold, x, .1, z, 1.4, .3, 1.4);
    }
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + .6, p = put(G, UC, gold, Math.cos(a) * 26, 3 + i % 3 * 3, Math.sin(a) * 26, 3, .4, 3); p.userData.f = i; shimmer.push(p);
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(9, .35, 8, 48), glow(0xffd56a)); halo.position.y = 22; halo.rotation.x = Math.PI / 2; G.add(halo);
    return { upd: dt => { clouds.rotation.y += dt * .01; halo.rotation.z += dt * .2; } };
  } },
 { n: 'Calle de Lima', build(G) {
    skyDome(G, 0x7d8690, 0xa4abb3, 0xd4d6d8, 0x8a8478, 0);
    lights({ hs: 0xe6eaef, hg: 0x6a6258, hi: 1, sc: 0xfff4e2, si: .85, rc: 0xffe0b0, fc: 0xb4b8be, fn: 38, ff: 125 });
    const cobble = (size) => canvasTex(512, (x, s) => {
      x.fillStyle = '#5a554e'; x.fillRect(0, 0, s, s);
      for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const v = 110 + Math.random() * 50 | 0; x.fillStyle = `rgb(${v},${v - 8},${v - 18})`; x.beginPath(); x.roundRect ? x.roundRect(c * 32 + (r % 2) * 16 + 2, r * 32 + 2, 28, 28, 7) : x.rect(c * 32 + 2, r * 32 + 2, 28, 28); x.fill(); }
      if (!size) { x.strokeStyle = 'rgba(230,220,200,.7)'; x.lineWidth = 10; x.beginPath(); x.arc(s / 2, s / 2, 150, 0, TAU); x.stroke(); }
    }, size);
    arena(G, cobble(0), { ring: 0xffd27a, ground: 0x8a837a, groundTex: cobble(14) });
    const cols = [0xe8c25a, 0x4d7fb8, 0xd38b4a, 0xeee8dc, 0x7fb8a4, 0xc8604a, 0xf0d890].map(c => smat(c));
    const wood = smat(0x5a3520), dark = smat(0x2a2420), white = smat(0xf4f0e8), lamp = glow(0xffd890), iron = smat(0x222222);
    const D = 27;
    for (let side = 0; side < 4; side++) {
      const ry = side * Math.PI / 2;
      for (let k = 0; k < 8; k++) {
        const u = (k - 3.5) * 6.6, h = 8 + (k * 7 + side * 3) % 4;
        const at = (du, dv, y) => [Math.sin(ry) * (D - dv) + Math.cos(ry) * (u + du), y, Math.cos(ry) * (D - dv) - Math.sin(ry) * (u + du)];
        const P = (g, m, du, dv, y, sx, sy, sz) => { const [x, yy, z] = at(du, dv, y); return put(G, g, m, x, yy, z, sx, sy, sz, ry); };
        P(UB, cols[(k + side * 3) % cols.length], 0, -2, h / 2, 6.5, h, 4);
        P(UB, white, 0, -.15, h + .2, 6.8, .4, .5);
        P(UB, dark, 0, .05, 1.4, 1.6, 2.8, .2);
        P(UB, wood, 0, .9, h * .62, 3.4, 2.4, 1.6);
        P(UB, wood, 0, .9, h * .62 + 1.35, 3.8, .3, 1.9);
        for (const s of [-2.2, 2.2]) P(UB, dark, s, .05, h * .62, .9, 1.6, .2);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + .4, x = Math.cos(a) * (ARENA_R + 3.5), z = Math.sin(a) * (ARENA_R + 3.5);
      put(G, UC, iron, x, 2, z, .12, 4, .12); put(G, UB, lamp, x, 4.2, z, .5, .7, .5);
    }
  } },
 { n: 'Nueva York', build(G) {
    skyDome(G, 0x04061a, 0x18204e, 0xff9a5a, 0x0a0a14, 120);
    lights({ hs: 0x9aa8ff, hg: 0x202030, hi: .8, sc: 0xc8d4ff, si: .95, rc: 0xff9a5a, fc: 0x141a34, fn: 45, ff: 170 });
    const asph = canvasTex(512, (x, s) => {
      x.fillStyle = '#2c2d31'; x.fillRect(0, 0, s, s); speckle(x, 3500, .07);
      x.fillStyle = '#f2c230'; x.fillRect(0, s / 2 - 14, s, 8); x.fillRect(0, s / 2 + 6, s, 8);
      x.fillStyle = 'rgba(240,240,240,.85)'; for (let i = 0; i < 8; i++) x.fillRect(60 + i * 26, 40, 14, 90);
      for (let i = 0; i < 8; i++) x.fillRect(250 + i * 26, 382, 14, 90);
    });
    arena(G, asph, { ring: 0xf2c230, ground: 0x2a2b2f });
    const wt = [windowsTex(.45, '#1a1d2a'), windowsTex(.3, '#22202a'), windowsTex(.55, '#14202a')];
    const bm = wt.map(t => new THREE.MeshStandardMaterial({ color: 0x8890a8, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .9, roughness: .8 }));
    const side = smat(0x5a5f6e), blink = [];
    for (let i = 0; i < 44; i++) {
      const a = i / 44 * TAU + Math.random() * .08, r = 34 + (i % 3) * 14 + Math.random() * 8, h = 18 + Math.random() * 50, w = 6 + Math.random() * 7;
      const b = put(G, UB, bm[i % 3], Math.cos(a) * r, h / 2, Math.sin(a) * r, w, h, w, -a);
      if (h > 52) { put(G, UC, side, b.position.x, h + 4, b.position.z, .2, 8, .2); const l = put(G, US, glow(0xff2a2a), b.position.x, h + 8.2, b.position.z, .35); blink.push(l); }
    }
    { const sw = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + .6, ARENA_R + 6, 48), smat(0x55575e)); sw.rotation.x = -Math.PI / 2; sw.position.y = .01; sw.receiveShadow = true; G.add(sw); }
    const taxi = smat(0xf5c518, { roughness: .5 }), glass = smat(0x1a1f2a), tire = smat(0x111111), sign = glow(0xfff8e0);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + .25, r = ARENA_R + 4.2, x = Math.cos(a) * r, z = Math.sin(a) * r, ry = -a;
      const car = new THREE.Group(); car.position.set(x, 0, z); car.rotation.y = ry; G.add(car);
      put(car, UB, taxi, 0, .65, 0, 1.9, .6, 4.2); put(car, UB, glass, 0, 1.2, -.2, 1.7, .55, 2.2); put(car, UB, sign, 0, 1.55, -.2, .7, .2, .3);
      for (const sx of [-.95, .95]) for (const sz of [-1.3, 1.3]) put(car, UC, tire, sx, .35, sz, .35, .25, .35).rotation.z = Math.PI / 2;
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, x = Math.cos(a) * (ARENA_R + 7), z = Math.sin(a) * (ARENA_R + 7);
      put(G, UC, side, x, 3, z, .14, 6, .14); put(G, UB, glow(0xfff0c0), x, 6.1, z, .8, .2, .5);
    }
    let t = 0;
    return { upd: dt => { t += dt; const on = (t % 1.6) < .8; for (const l of blink) l.visible = on; } };
  } },
 { n: 'Arena del Núcleo', build(G) {
    skyDome(G, 0x0d0824, 0x4d1a5c, 0xff803d, 0x1f0a1f, 500);
    lights({ hs: 0xa89cff, hg: 0x40202e, hi: .75, sc: 0xffc89a, si: 1.15, rc: 0x6a7aff, fc: 0x3a1640, fn: 34, ff: 110 });
    const tex = canvasTex(512, (x, s) => {
      x.fillStyle = '#4e3f66'; x.fillRect(0, 0, s, s); speckle(x, 2500, .05);
      x.strokeStyle = 'rgba(20,10,35,.55)'; x.lineWidth = 3;
      for (let r = 60; r < 256; r += 48) { x.beginPath(); x.arc(256, 256, r, 0, TAU); x.stroke(); }
      for (let ring = 0; ring < 5; ring++) {
        const r0 = 60 + ring * 48, r1 = r0 + 48, n = 8 + ring * 6;
        for (let i = 0; i < n; i++) { const a = i / n * TAU + ring * .3; x.beginPath(); x.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); x.lineTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1); x.stroke(); }
      }
    });
    arena(G, tex, { ring: 0xffb347, float: true, side: 0x3a2c52, bottom: 0x2a1f3e });
    const pm = smat(0x4a3b62), oct = new THREE.OctahedronGeometry(1);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + .2, px = Math.cos(a) * (ARENA_R + 2.4), pz = Math.sin(a) * (ARENA_R + 2.4), h = 3 + (i % 3);
      put(G, UC, pm, px, h / 2 - .3, pz, .7, h, .7);
      shimmer.push(put(G, oct, glow(i % 2 ? 0x7ff3ff : 0xffa95a), px, h + .5, pz, .55));
    }
    const rm = smat(0x35284a), dod = new THREE.DodecahedronGeometry(1);
    for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, r = 18 + Math.random() * 14; const o = put(G, dod, rm, Math.cos(a) * r, -3 - Math.random() * 6, Math.sin(a) * r, .6 + Math.random() * 1.6); o.userData.f = Math.random() * TAU; shimmer.push(o); }
    const sm = smat(0x24142f);
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + Math.random() * .2, r = 70 + Math.random() * 30, h = 14 + Math.random() * 30; put(G, UK, sm, Math.cos(a) * r, h / 2 - 18, Math.sin(a) * r, 4 + Math.random() * 6, h, 4 + Math.random() * 6); }
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x8a3550 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -18; G.add(sea);
  } }
];
function disposeTree(o) {
  o.traverse(m => {
    if (m.geometry && !KEEP.has(m.geometry)) m.geometry.dispose();
    for (const mt of [].concat(m.material || [])) { for (const k of ['map', 'emissiveMap']) if (mt[k]) mt[k].dispose(); mt.dispose(); }
  });
}
function setStage(i) {
  i = clamp(i | 0, 0, STAGES.length - 1);
  if (i === curStage) return;
  curStage = i;
  if (stageRoot) { scene.remove(stageRoot); disposeTree(stageRoot); }
  shimmer.length = 0;
  stageRoot = new THREE.Group(); scene.add(stageRoot);
  const r = STAGES[i].build(stageRoot) || {};
  stageUpd = r.upd || null;
  stageRoot.traverse(m => { if (m.isMesh && !(m.material && m.material.isMeshBasicMaterial)) m.castShadow = m.position.distanceTo(ORIGIN) < 30 && m.position.y > -1; });
}
const ORIGIN = new THREE.Vector3();
let stageSel = 0;
try { stageSel = clamp(+localStorage.getItem('dn-stg') || 0, 0, STAGES.length - 1); } catch (e) {}
setStage(stageSel);

/* ------------------------------------------------------------------ modelos */
const GC = {};
const geo = (k, f) => GC[k] || (GC[k] = f());
const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const sph = (r, s = 10) => geo(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, s * .7 | 0)));
const cone = (r, h, s = 6) => geo(`c${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
const cyl = (a, b, h, s = 8) => geo(`y${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const octa = r => geo(`o${r}`, () => new THREE.OctahedronGeometry(r));

// Sombreado tipo anime: 3 tonos de luz y contorno negro (técnica de "casco invertido").
const tor = (r, t, rs, ts, arc) => geo(`t${r},${t},${rs},${ts},${arc || 0}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc || TAU));
const ico = (r, dt = 1) => geo(`i${r},${dt}`, () => new THREE.IcosahedronGeometry(r, dt));
const TOONG = (() => {
  const v = [85, 165, 235, 255], d = new Uint8Array(16);
  v.forEach((x, i) => d.set([x, x, x, 255], i * 4));
  const t = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();
const toon = (col, o) => new THREE.MeshToonMaterial(Object.assign({ color: col, gradientMap: TOONG }, o || {}));
const OLMIN = isTouch ? .3 : .17; // tamaño mínimo de pieza con contorno
const OLM = new THREE.MeshBasicMaterial({ color: 0x0a0612, side: THREE.BackSide });
const GM = {}; // brillos compartidos (no reciben luz)
const glowMat = (col, op = 1, add) => {
  const k = col + '|' + op + '|' + (add ? 1 : 0);
  return GM[k] || (GM[k] = new THREE.MeshBasicMaterial(Object.assign({ color: col }, op < 1 || add ? { transparent: true, opacity: op, depthWrite: false } : {}, add ? { blending: THREE.AdditiveBlending } : {})));
};
const _v3 = new THREE.Vector3(), _w3 = new THREE.Vector3();
function addOutline(o, th) {
  const gm = o.geometry; if (!gm.boundingBox) gm.computeBoundingBox();
  const s = gm.boundingBox.getSize(_v3);
  const e = new THREE.Mesh(gm, OLM);
  e.scale.set(1 + 2 * th / Math.max(s.x, .04), 1 + 2 * th / Math.max(s.y, .04), 1 + 2 * th / Math.max(s.z, .04));
  e.raycast = () => {}; o.add(e); return e;
}
function fxRings(c, root, body) {
  const shield = new THREE.Mesh(geo('ico', () => new THREE.IcosahedronGeometry(1.25, 1)),
    new THREE.MeshBasicMaterial({ color: c.acc, transparent: true, opacity: .22, wireframe: true }));
  shield.position.y = 1.1; shield.visible = false; body.add(shield);
  const aura = new THREE.Mesh(geo('aura', () => new THREE.RingGeometry(.75, .95, 24)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, side: THREE.DoubleSide }));
  aura.rotation.x = -Math.PI / 2; aura.position.y = .04; aura.visible = false; root.add(aura);
  return { shield, aura };
}

/* Modelos GLB opcionales: si existe models/<id>.glb se usa en lugar del modelo hecho con piezas.
   Animaciones reconocidas por nombre: idle, walk (o run), attack, cast, hit, death (o die), win. */
const GLB = {};
function loadGlbModels() {
  if (!THREE.GLTFLoader) return;
  const ld = new THREE.GLTFLoader();
  for (const c of CH) if (c.id) ld.load(`models/${c.id}.glb`, gl => {
    const bb = new THREE.Box3().setFromObject(gl.scene), sz = bb.getSize(new THREE.Vector3()), ce = bb.getCenter(new THREE.Vector3());
    if (!(sz.y > 0)) return;
    gl.h = sz.y; gl.cx = ce.x; gl.cz = ce.z; gl.minY = bb.min.y; GLB[c.id] = gl;
  }, undefined, () => {});
}
const CLIPS = { idle: ['idle', 'stand'], walk: ['walk', 'run'], attack: ['attack', 'punch', 'slash'], cast: ['cast', 'spell', 'skill'], hit: ['hit', 'hurt', 'damage'], death: ['death', 'die', 'dead'], win: ['win', 'victory', 'dance'] };
function buildGlb(c, gl) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const inner = THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(gl.scene) : gl.scene.clone(true);
  const s = 2.3 * c.sz / gl.h;
  inner.scale.setScalar(s); inner.position.set(-gl.cx * s, -gl.minY * s, -gl.cz * s);
  body.add(inner);
  const mats = [];
  inner.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = Array.isArray(o.material) ? o.material.map(x => x.clone()) : o.material.clone();
    for (const mm of [].concat(o.material)) if (mm.emissive) mats.push(mm);
  });
  const mixer = new THREE.AnimationMixer(inner), acts = {};
  const anims = gl.animations || [];
  for (const k in CLIPS) {
    let clip = anims.find(a => a.name.toLowerCase() === k);
    if (!clip) clip = anims.find(a => CLIPS[k].some(w => a.name.toLowerCase().includes(w)));
    if (clip) {
      const a = mixer.clipAction(clip);
      if (k === 'attack' || k === 'cast' || k === 'hit' || k === 'death') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
      acts[k] = a;
    }
  }
  const r = fxRings(c, root, body);
  return { root, body, glb: { mixer, acts, cur: null, inner }, mats, shield: r.shield, aura: r.aura, upd: [], capes: [], fxp: [] };
}

function buildModel(c) {
  if (c.id && GLB[c.id]) { try { return buildGlb(c, GLB[c.id]); } catch (e) { console.warn('GLB', c.id, e); } }
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); body.scale.setScalar(c.sz);
  const m = toon(c.col), d = toon(c.sec || 0x272238);
  const g = toon(c.acc, { emissive: c.acc, emissiveIntensity: 1.1 });
  const metal = toon(0xc3c9d6), dark = toon(0x16141c), gold = toon(0xffc93a, { emissive: 0x6a4300 });
  const upd = [], capes = [], fxp = [];
  const mk = (gm, mat, px, py, pz, parent, ol) => {
    const o = new THREE.Mesh(gm, mat); o.position.set(px, py, pz); parent.add(o);
    const glow = mat === g || mat.isMeshBasicMaterial;
    if (!gm.boundingBox) gm.computeBoundingBox();
    const big = gm.boundingBox.getSize(_v3), mx = Math.max(big.x, big.y, big.z);
    o.castShadow = !glow && mx > .3; // piezas chicas sin sombra ni contorno: más fluido en celular
    if (ol !== undefined ? ol : !glow && mx > OLMIN) addOutline(o, .028);
    return o;
  };
  const xs = [].concat(c.x || []), has = k => xs.includes(k);
  const hips = new THREE.Group(); hips.position.y = 1; body.add(hips);
  const chest = new THREE.Group(); chest.position.y = .1; hips.add(chest);
  let tw = .85, top = .95;
  switch (c.body) {
    case 'heavy': mk(box(1.2, 1, .78), m, 0, .5, 0, chest); mk(box(.9, .3, .6), d, 0, .9, .1, chest); tw = 1.18; top = 1.05; break;
    case 'round': mk(sph(.58, 14), m, 0, .45, .04, chest).scale.set(1.25, 1.05, 1.15); mk(box(.4, .1, .1), gold, 0, .05, .7, chest); tw = 1.2; break;
    case 'slim': mk(cyl(.34, .24, .95, 10), m, 0, .47, 0, chest); tw = .62; break;
    case 'spiky': { mk(octa(.62), m, 0, .5, 0, chest); tw = .95; break; }
    case 'cone': { const o = mk(cone(.62, 1.05, 7), m, 0, .5, 0, chest); o.rotation.x = Math.PI; tw = 1.05; break; }
    default: mk(box(.9, .85, .56), m, 0, .45, 0, chest); mk(box(.94, .14, .6), d, 0, .1, 0, chest);
  }
  mk(sph(.13, 8), g, 0, .55, tw * .35 + .1, chest);
  mk(box(.5, .14, .5), d, 0, -.05, 0, chest);
  const head = new THREE.Group(); head.position.y = top + .05; chest.add(head);
  mk(cyl(.13, .15, .16, 8), d, 0, .02, 0, head);
  switch (c.head) {
    case 'sphere': mk(sph(.33, 14), m, 0, .3, 0, head); mk(sph(.07, 6), g, -.12, .34, .28, head); mk(sph(.07, 6), g, .12, .34, .28, head); break;
    case 'cone': mk(cone(.34, .7, 6), m, 0, .38, 0, head); mk(box(.36, .09, .1), g, 0, .26, .22, head); break;
    case 'skull': mk(octa(.38), m, 0, .33, 0, head); mk(box(.14, .08, .1), g, -.12, .36, .26, head); mk(box(.14, .08, .1), g, .12, .36, .26, head); break;
    case 'box': mk(box(.52, .48, .48), m, 0, .28, 0, head); mk(box(.12, .12, .05), g, -.12, .32, .25, head); mk(box(.12, .12, .05), g, .12, .32, .25, head); break;
    default: mk(box(.5, .46, .46), m, 0, .28, 0, head); mk(box(.42, .12, .06), g, 0, .32, .24, head); mk(box(.08, .2, .1), d, 0, .55, -.04, head);
  }
  for (const x of xs) switch (x) {
    case 'antenna': mk(cyl(.03, .03, .45, 4), d, .15, .75, 0, head); mk(sph(.08, 6), g, .15, .98, 0, head); break;
    case 'horns': for (const s of [-1, 1]) { const o = mk(cone(.09, .45, 5), d, s * .25, .62, 0, head); o.rotation.z = -s * .5; } break;
    case 'crown': for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; mk(cone(.07, .25, 4), g, Math.cos(a) * .22, .72, Math.sin(a) * .22, head); } break;
    case 'ears': for (const s of [-1, 1]) { const o = mk(cone(.12, .38, 4), m, s * .2, .66, 0, head); o.rotation.z = -s * .25; } break;
    case 'pads': for (const s of [-1, 1]) mk(box(.45, .22, .55), d, s * (tw / 2 + .12), top - .05, 0, chest); break;
    case 'spikes': for (let i = 0; i < 4; i++) { const o = mk(cone(.1, .4, 4), g, (i - 1.5) * .22, top - .1, -.3, chest); o.rotation.x = -.9; } break;
    case 'wings': for (const s of [-1, 1]) { const o = mk(box(.06, .7, .9), g, s * .38, .75, -.45, chest); o.rotation.set(.3, s * .6, s * .5); } break;
    case 'tail': { const o = mk(cone(.18, 1, 6), m, 0, -.15, -.55, hips); o.rotation.x = -1.9; break; }
    case 'bear': for (const s of [-1, 1]) { mk(sph(.13, 8), m, s * .22, .58, -.02, head); mk(sph(.065, 6), d, s * .22, .6, .07, head, false); } break;
    case 'bearhelm': { // casco de oso: capucha, orejas, hocico, colmillos y ojos que brillan
      mk(box(.6, .5, .5), d, 0, .34, -.06, head);
      for (const s of [-1, 1]) { mk(sph(.14, 8), d, s * .25, .64, -.08, head); mk(sph(.07, 6), m, s * .25, .66, .02, head, false); }
      mk(box(.3, .16, .22), d, 0, .58, .2, head); mk(sph(.05, 6), dark, 0, .63, .32, head, false);
      for (const s of [-1, 1]) mk(sph(.045, 6), g, s * .15, .66, .14, head);
      for (let i = 0; i < 4; i++) { const o = mk(cone(.035, .12, 4), metal, (i - 1.5) * .1, .5, .3, head, false); o.rotation.x = Math.PI; }
      break;
    }
    case 'phones': for (const s of [-1, 1]) { const o = mk(cyl(.13, .13, .1, 10), d, s * .29, .3, 0, head); o.rotation.z = Math.PI / 2; mk(sph(.05, 6), g, s * .35, .3, 0, head); } mk(box(.08, .32, .1), d, .3, .6, 0, head); mk(box(.6, .06, .1), d, 0, .58, 0, head); break;
    case 'cobra': { const o = mk(cone(.13, .36, 4), d, 0, .62, .12, head); o.rotation.x = .35; mk(sph(.05, 6), g, 0, .55, .3, head); break; }
    case 'kabuto': { // casco samurái: ala, cubierta, media luna dorada y máscara
      mk(box(.58, .16, .54), d, 0, .58, -.02, head);
      mk(box(.76, .07, .6), d, 0, .48, -.05, head);
      for (const s of [-1, 1]) { const o = mk(box(.1, .22, .3), d, s * .36, .36, .04, head); o.rotation.y = s * .4; }
      const cr = mk(tor(.3, .04, 4, 14, Math.PI), gold, 0, .86, .26, head); cr.rotation.z = Math.PI;
      mk(octa(.07), g, 0, .56, .28, head);
      mk(box(.4, .15, .06), dark, 0, .15, .25, head);
      break;
    }
    case 'hair': {
      mk(sph(.31, 10), d, 0, .42, -.06, head); mk(box(.36, .06, .04), g, 0, .32, .25, head);
      for (let i = 0; i < 5; i++) { const o = mk(cone(.08, .26, 4), d, (i - 2) * .11, .66, -.02 + Math.abs(i - 2) * -.03, head); o.rotation.set(-.3, 0, (i - 2) * -.25); }
      break;
    }
    case 'glasses': {
      for (const s of [-1, 1]) { mk(box(.15, .1, .03), dark, s * .12, .35, .31, head, false); mk(box(.05, .02, .01), glowMat(0xffffff), s * .1, .37, .33, head); }
      mk(box(.08, .025, .02), dark, 0, .37, .32, head, false);
      break;
    }
    case 'coat': for (const s of [-1, 1]) { // abrigo largo: dos faldones que se mueven
      const p = new THREE.Group(); p.position.set(s * .22, .05, -.18); hips.add(p);
      mk(box(.38, .85, .05), d, 0, -.42, 0, p); capes.push(p);
    } break;
    case 'kusazuri': for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { // faldón samurái
      const p = new THREE.Group(); p.position.set(sx * .3, .02, sz * .32); hips.add(p);
      mk(box(.36, .4, .06), m, 0, -.2, 0, p); mk(box(.36, .05, .07), gold, 0, -.38, 0, p, false);
      p.rotation.set(sz * -.2, 0, sx * -.12); capes.push(p);
    } break;
    case 'snake': { // serpiente de energía que da vueltas alrededor
      const sn = new THREE.Group(); body.add(sn); fxp.push(sn);
      const sm = glowMat(c.acc, .9), segs = [];
      for (let i = 0; i < 11; i++) segs.push(mk(sph(.17 - i * .01, 8), sm, 0, 0, 0, sn));
      const hd = new THREE.Group(); sn.add(hd);
      mk(cone(.18, .42, 6), sm, 0, 0, .16, hd).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) mk(sph(.04, 6), glowMat(0xfff27a), s * .09, .06, .1, hd);
      upd.push((f, dt, an) => {
        for (let i = 0; i < segs.length; i++) {
          const a = an * 1.7 - i * .42, r = 1.05 + Math.sin(an * .9 + i * .3) * .1;
          segs[i].position.set(Math.cos(a) * r, 1.35 + Math.sin(an * 2.2 - i * .55) * .32 - i * .05, Math.sin(a) * r);
        }
        hd.position.copy(segs[0].position); hd.rotation.set(0, -an * 1.7, 0);
      });
      break;
    }
    case 'goldball': { // balón dorado que flota a su lado
      const b = mk(ico(.26, 1), gold, .78, 1.05, .5, body);
      for (let i = 0; i < 3; i++) { const o = mk(tor(.265, .012, 3, 16), dark, 0, 0, 0, b, false); o.rotation.set(i * 1.05, i * .6, 0); }
      fxp.push(b);
      upd.push((f, dt, an) => { b.position.y = 1.05 + Math.sin(an * 3) * .12; b.rotation.x += dt * 3; b.rotation.y += dt * 2; });
      break;
    }
    case 'chainorbit': { // cadena morada que gira alrededor de la cintura
      const ring = new THREE.Group(); ring.position.y = 1.25; ring.rotation.x = .25; body.add(ring); fxp.push(ring);
      const lm = glowMat(c.acc);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, o = mk(tor(.08, .025, 4, 8), lm, Math.cos(a) * .95, 0, Math.sin(a) * .95, ring); o.rotation.set(i % 2 ? Math.PI / 2 : 0, -a, 0); }
      upd.push((f, dt, an) => { ring.rotation.y += dt * 1.6; ring.position.y = 1.25 + Math.sin(an * 1.3) * .12; });
      break;
    }
  }
  if (c.stripe) { const o = mk(box(.22, 1.02, .05), toon(c.stripe), .1, .48, { heavy: .4, slim: .36, round: .58, spiky: .5, cone: .5 }[c.body] || .3, chest); o.rotation.z = .45; }
  if (c.cape) { // capa con bisagra en los hombros (se mueve al caminar)
    const cm = toon(c.cape, { side: THREE.DoubleSide });
    const p = new THREE.Group(); p.position.set(0, top - .02, -.33); chest.add(p); capes.push(p);
    mk(box(tw * .9, .12, .12), d, 0, 0, .02, p);
    if (c.capeT === 'torn') {
      const hs = [1.35, 1.15, 1.42, 1.2];
      for (let i = 0; i < 4; i++) {
        const w = tw * .92 / 4, x = (i - 1.5) * w;
        mk(box(w * .96, hs[i], .05), cm, x, -hs[i] / 2, 0, p);
        const tip = mk(cone(w * .5, .22, 3), cm, x, -hs[i] - .1, 0, p); tip.rotation.z = Math.PI; tip.scale.z = .15;
      }
    } else {
      mk(box(tw * .95, 1.3, .05), cm, 0, -.65, 0, p);
      mk(box(tw * .95, .07, .06), c.stripe ? toon(c.stripe) : gold, 0, -1.28, 0, p, false);
    }
  }
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * (tw / 2 + .14), top - .12, 0); chest.add(sh);
    mk(box(.2, .48, .2), d, 0, -.22, 0, sh);
    if (has('spaulders')) { // hombreras con púas
      const p = mk(box(.44, .2, .44), d, s * .05, .06, 0, sh); p.rotation.z = s * -.3;
      for (const k of [-1, 1]) { const o = mk(cone(.06, .3, 4), metal, s * .1, .28, k * .1, sh); o.rotation.z = s * -.5; }
    }
    if (has('sode')) for (let i = 0; i < 3; i++) { // hombreras samurái en capas
      const o = mk(box(.36, .11, .42), i % 2 ? d : m, s * (.08 + i * .04), .06 - i * .12, 0, sh); o.rotation.z = s * -.4;
    }
    const el = new THREE.Group(); el.position.y = -.46; sh.add(el);
    mk(box(.22, .42, .22), m, 0, -.2, 0, el);
    mk(box(.28, .26, .28), d, 0, -.46, 0, el);
    if (has('chainwrap')) for (let i = 0; i < 3; i++) { const o = mk(tor(.17, .035, 4, 10), glowMat(c.acc), 0, -.08 - i * .13, 0, el); o.rotation.x = Math.PI / 2; o.rotation.y = i * .4; }
    if (c.w && (s === 1 || c.w === 'katana2')) weapon(c, s, el, m, d, g, mk, upd, fxp);
    if (has('bolt') && s === -1) lightning(c, el, mk, upd, fxp);
    arms.push({ sh, el });
    const hp = new THREE.Group(); hp.position.set(s * .24, 0, 0); hips.add(hp);
    mk(box(.24, .48, .24), d, 0, -.24, 0, hp);
    const kn = new THREE.Group(); kn.position.y = -.48; hp.add(kn);
    mk(box(.26, .44, .26), m, 0, -.2, 0, kn);
    mk(box(.3, .12, .44), d, 0, -.45, .06, kn);
    legs.push({ hp, kn });
  }
  const r = fxRings(c, root, body);
  return { root, body, hips, chest, head, arms, legs, m, g, d, shield: r.shield, aura: r.aura, upd, capes, fxp };
}

// llama: un núcleo que late y chispas que suben
function flame(hand, mk, upd, fxp, r, col, y, z) {
  const core = mk(sph(r * .55, 8), glowMat(0xfff1b0), 0, y, z, hand);
  const sh = mk(ico(r, 1), glowMat(col, .55, true), 0, y, z, hand);
  fxp.push(core, sh);
  let acc = 0;
  upd.push((f, dt, an) => {
    const k = 1 + Math.sin(an * 14) * .08 + Math.sin(an * 23) * .05;
    sh.scale.set(k, k * 1.12, k); sh.rotation.y += dt * 4;
    acc += dt;
    if (acc > .09 && !f.dead) { acc = 0; sh.getWorldPosition(_w3); ember(_w3.x, _w3.y, _w3.z, Math.random() < .5 ? col : 0xffd27a); }
  });
}
// rayo que parpadea en la mano izquierda
function lightning(c, el, mk, upd, fxp) {
  const hand = new THREE.Group(); hand.position.y = -.55; el.add(hand); fxp.push(hand);
  mk(sph(.12, 8), glowMat(0xfff7c8), 0, 0, .05, hand);
  mk(sph(.22, 8), glowMat(0xffe95a, .35, true), 0, 0, .05, hand);
  const lines = [], N = 6;
  for (let k = 0; k < 2; k++) {
    const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const l = new THREE.Line(gm, new THREE.LineBasicMaterial({ color: k ? 0xffffff : 0xfff07a })); hand.add(l); lines.push(l);
  }
  let t = 0;
  upd.push((f, dt) => {
    t -= dt; if (t > 0) return; t = .06;
    for (const l of lines) {
      const p = l.geometry.attributes.position.array;
      for (let i = 0; i < N; i++) { const u = i / (N - 1); p[i * 3] = (Math.random() - .5) * .3; p[i * 3 + 1] = -u * .15 + (Math.random() - .5) * .2; p[i * 3 + 2] = .05 + u * .75; }
      l.geometry.attributes.position.needsUpdate = true; l.visible = Math.random() < .85;
    }
  });
}
// arma en la mano: 'axe' | 'katana2' | 'chain' | 'ball' | 'orb'
function weapon(c, s, el, m, d, g, mk, upd, fxp) {
  const hand = new THREE.Group(); hand.position.y = -.5; el.add(hand);
  const wc = s === -1 && c.wc2 ? c.wc2 : (c.wc || c.acc);
  switch (c.w) {
    case 'axe': { // hacha grande de hielo
      mk(cyl(.055, .055, 1.75, 6), d, 0, 0, .3, hand).rotation.x = Math.PI / 2;
      mk(box(.16, .22, .24), d, 0, 0, 1.0, hand);
      const b = mk(box(.06, .9, .46), glowMat(wc), 0, .05, 1.08, hand); b.rotation.x = .15;
      mk(box(.1, 1.0, .56), glowMat(wc, .3, true), 0, .05, 1.08, hand).rotation.x = .15;
      mk(cone(.07, .3, 4), d, 0, 0, 1.3, hand).rotation.x = Math.PI / 2;
      break;
    }
    case 'katana2': { // katana con hoja de energía (roja en la derecha, azul en la izquierda)
      mk(box(.06, .06, .32), d, 0, 0, -.06, hand);
      mk(box(.2, .2, .04), toon(0xffc93a), 0, 0, .12, hand);
      mk(box(.04, .08, 1.4), glowMat(0xffffff), 0, 0, .84, hand);
      mk(box(.12, .18, 1.46), glowMat(wc, .45, true), 0, 0, .84, hand);
      break;
    }
    case 'chain': for (let i = 0; i < 7; i++) { const o = mk(tor(.09, .03, 4, 8), glowMat(wc), 0, -.1 - i * .14, .05 + i * .05, hand); o.rotation.y = i % 2 ? Math.PI / 2 : 0; } break;
    case 'ball': if (c.wf) flame(hand, mk, upd, fxp, .26, wc, -.15, .4); else mk(ico(.24, 1), g, 0, -.15, .4, hand); break;
    case 'orb': if (c.wf) flame(hand, mk, upd, fxp, .24, wc, -.05, .3); else mk(sph(.2, 10), g, 0, -.05, .3, hand); break;
  }
}

/* ------------------------------------------------------------------ efectos */
const fxGroup = new THREE.Group(); scene.add(fxGroup);
const MC = {};
const bmat = (c, extra) => { const k = c + (extra || ''); return MC[k] || (MC[k] = new THREE.MeshBasicMaterial(Object.assign({ color: c }, extra === 't' ? { transparent: true, depthWrite: false } : {}))); };
const parts = [];
for (let i = 0; i < 160; i++) { const p = new THREE.Mesh(box(.14, .14, .14), bmat(0xffffff)); p.visible = false; fxGroup.add(p); parts.push({ m: p, life: 0 }); }
let pi = 0;
function burst(x, y, z, col, n = 10, sp = 6, size = 1) {
  for (let i = 0; i < n; i++) {
    const p = parts[pi = (pi + 1) % parts.length];
    p.m.material = bmat(col); p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(size * (.6 + Math.random() * .8));
    const a = Math.random() * TAU, e = Math.random() * 1.2;
    p.vx = Math.cos(a) * sp * Math.random(); p.vz = Math.sin(a) * sp * Math.random(); p.vy = e * sp; p.life = .4 + Math.random() * .4; p.gr = 14;
  }
}
const temps = []; // anillos, rayos, cadenas
function tempMesh(mesh, life, upd) { fxGroup.add(mesh); temps.push({ mesh, life, max: life, upd }); }
function ringFx(x, z, r, col, life = .45) {
  const mesh = new THREE.Mesh(geo('ringfx', () => new THREE.RingGeometry(.85, 1, 40)), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, .08, z);
  tempMesh(mesh, life, (t) => { mesh.scale.setScalar(.2 + r * (1 - t)); mesh.material.opacity = t; });
}
function beamFx(x1, z1, x2, z2, col) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const mesh = new THREE.Mesh(box(.5, .5, 1), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false }));
  mesh.position.set((x1 + x2) / 2, 1.2, (z1 + z2) / 2); mesh.scale.z = len; mesh.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  tempMesh(mesh, .3, t => { mesh.material.opacity = t; mesh.scale.x = mesh.scale.y = .3 + t; });
}
function chainFx(pts, col) {
  const v = [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [x1, z1, x2, z2] = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]];
    for (let k = 0; k <= 6; k++) { const t = k / 6; v.push(new THREE.Vector3(lerp(x1, x2, t) + (k % 6 ? (Math.random() - .5) * .6 : 0), 1.2 + (k % 6 ? (Math.random() - .5) * .6 : 0), lerp(z1, z2, t) + (k % 6 ? (Math.random() - .5) * .6 : 0))); }
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color: col, transparent: true }));
  tempMesh(line, .35, t => { line.material.opacity = t; });
}
let shake = 0;

/* ------------------------------------------------------------------ sonido */
let AC = null;
function audioOn() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } }
function tone(f1, f2, dur, type = 'square', vol = .08) {
  if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, vol = .12, lp = 1200) {
  if (!AC) return; const t = AC.currentTime, n = AC.sampleRate * dur | 0, b = AC.createBuffer(1, n, AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = vol;
  s.connect(f).connect(g).connect(AC.destination); s.start(t);
}
const SFX = {
  hit: () => { noise(.12, .14, 1800); tone(180, 60, .12, 'square', .05); },
  big: () => { noise(.35, .22, 600); tone(110, 30, .35, 'sawtooth', .07); },
  blk: () => tone(900, 700, .08, 'triangle', .06),
  shot: () => tone(500, 1200, .12, 'sine', .05),
  buff: () => tone(400, 900, .25, 'triangle', .05),
  ko: () => { noise(.6, .2, 400); tone(300, 40, .7, 'sawtooth', .08); },
  go: () => { tone(500, 500, .1, 'square', .06); setTimeout(() => tone(800, 800, .25, 'square', .06), 110); },
  tick: () => tone(440, 440, .08, 'square', .04)
};

/* ------------------------------------------------------------------ estado */
const S = { mode: null, phase: 'menu', pt: 0, F: [], objs: [], oid: 1, ev: [], netEv: [], winner: -1, locals: [], me: -1, endShown: false, lastCount: -1 };
function E(o) { S.ev.push(o); if (S.mode === 'host') S.netEv.push(o); }

function makeFighter(slot, ch, name, ctrl, n) {
  const c = CH[ch];
  const a = slot / n * TAU + Math.PI / 2;
  const f = {
    slot, ch, c, name, ctrl, x: Math.cos(a) * 7, z: Math.sin(a) * 7, ry: 0, vx: 0, vz: 0, hp: c.hp, st: 'idle', stT: 0,
    cds: [0, 0, 0], acd: 0, sta: 3, blk: false, broke: false, stun: 0, slow: 0, armT: 0, armR: 0, hasT: 0, hasM: 1, ragT: 0, ragM: 1,
    spinT: 0, spinTick: 0, cur: null, abDone: false, combo: 0, dead: false, lastC: null,
    inp: { mx: 0, mz: 0, blk: false, c: [0, 0, 0, 0] }, aiC: [0, 0, 0, 0], ai: { t: 0, blk: 0, sx: 0, tgt: null },
    tx: 0, tz: 0, tr: 0, px: 0, pz: 0, walk: 0, spdVis: 0, anim: Math.random() * 9, flash: 0, place: 0
  };
  f.ry = Math.atan2(-f.x, -f.z); f.tx = f.x; f.tz = f.z; f.tr = f.ry; f.px = f.x; f.pz = f.z;
  f.vis = buildModel(c); scene.add(f.vis.root);
  return f;
}
function clearMatch() {
  for (const f of S.F) scene.remove(f.vis.root);
  for (const [, m] of objMeshes) fxGroup.remove(m);
  objMeshes.clear();
  for (const t of temps) fxGroup.remove(t.mesh); temps.length = 0;
  for (const p of parts) { p.life = 0; p.m.visible = false; }
  S.F = []; S.objs = []; S.ev = []; S.netEv = [];
  for (const t of tagEls) t.remove(); tagEls.length = 0;
}
// roster: [{ch,name,ctrl}] ctrl: 'solo'|'p1'|'p2'|'ai'|'net'|'remote'
function startMatch(roster, mode, me, stage) {
  clearMatch();
  if (stage !== undefined) setStage(stage);
  S.mode = mode; S.me = me; S.phase = 'intro'; S.pt = 0; S.winner = -1; S.endShown = false; S.oid = 1; S.lastCount = -1;
  S.F = roster.map((r, i) => makeFighter(i, r.ch, r.name, r.ctrl, roster.length));
  S.locals = S.F.filter(f => ['solo', 'p1', 'p2'].includes(f.ctrl));
  buildHud();
  showScreen(null);
  $('hud').hidden = false;
  $('touch').hidden = !(isTouch && S.locals.length === 1);
  $('keys').hidden = isTouch;
  audioOn();
}
const nearestEnemy = (f, maxD = 1e9, skip) => {
  let best = null, bd = maxD;
  for (const e of S.F) if (e !== f && !e.dead && !(skip && skip.has(e))) { const d = Math.hypot(e.x - f.x, e.z - f.z); if (d < bd) { bd = d; best = e; } }
  return best;
};

/* ------------------------------------------------------------------ simulación (local o anfitrión) */
// rasgos de personaje (fortalezas y debilidades), ver personajes.js
const tired = c => c.tire && S.phase === 'fight' && S.pt > c.tire;
function traitMul(src, t, o) {
  const c = t.c; let m = 1;
  if (c.def) m *= c.def;
  if (o.air && c.air) m *= c.air;
  if (c.cocky && t.hp > c.hp * .5) m *= c.cocky;
  if (c.rush && BUSY[t.st]) m *= c.rush;
  if (c.hot && t.hp < c.hp * .4) m *= c.hot;
  if (c.emo && t.hp < c.hp * .4) m *= c.emo;
  if (src) {
    const s = src.c;
    if (s.hot && src.hp < s.hp * .4) m *= s.hot;
    if (s.chaos && !o.basic) m *= 1 - s.chaos + Math.random() * 2 * s.chaos;
    if (tired(s)) m *= .85;
  }
  return m;
}
function deal(src, t, amt, kn, o = {}) {
  if (!t || t.dead || t === src) return;
  if (src && src.ragT > 0) amt *= src.ragM;
  if (t.armT > 0) amt *= 1 - t.armR;
  amt *= traitMul(src, t, o);
  let blocked = false;
  if (t.blk && !o.unblock) { blocked = true; amt *= .2; kn *= .3; t.sta -= .35 * (t.c.blkm || 1); E({ k: 'blk', x: r2(t.x), z: r2(t.z), c: t.c.acc }); }
  else {
    const sm = t.c.stunm || 1;
    if (!(t.armT > 0) && !o.noStun) { t.stun = Math.max(t.stun, .2 * sm); t.st = 'hit'; t.stT = 0; t.cur = null; }
    if (o.slow) t.slow = Math.max(t.slow, o.slow);
    if (o.stun) { t.stun = Math.max(t.stun, o.stun * sm); t.st = 'hit'; t.stT = 0; }
  }
  const ox = o.ox !== undefined ? o.ox : src ? src.x : t.x, oz = o.oz !== undefined ? o.oz : src ? src.z : t.z;
  let dx = t.x - ox, dz = t.z - oz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  if (o.pull && src && !blocked) {
    const fx = Math.sin(src.ry), fz = Math.cos(src.ry);
    t.x = src.x + fx * 1.7; t.z = src.z + fz * 1.7; t.vx = t.vz = 0;
  } else { t.vx += dx * kn / t.c.wt; t.vz += dz * kn / t.c.wt; }
  t.hp -= amt; t.flash = .15;
  if (o.ls && src && !src.dead) src.hp = Math.min(src.c.hp, src.hp + amt * o.ls);
  if (amt > 0.5 && !blocked) E({ k: 'hit', x: r2(t.x), z: r2(t.z), c: o.col || (src ? src.c.acc : 0xffffff), b: amt >= 15 ? 1 : 0 });
  if (t.hp <= 0) kill(t);
}
function kill(t) {
  t.hp = 0; t.dead = true; t.st = 'dead'; t.stT = 0; t.blk = false; t.spinT = 0;
  const alive = S.F.filter(f => !f.dead);
  t.place = alive.length + 1;
  E({ k: 'ko', x: r2(t.x), z: r2(t.z), c: t.c.acc });
  if (alive.length <= 1 && S.phase === 'fight') { S.phase = 'over'; S.pt = 0; S.winner = alive[0] ? alive[0].slot : -1; if (alive[0]) alive[0].place = 1; }
}
function aoe(src, x, z, r, dmg, kn, o = {}) {
  for (const e of S.F) if (e !== src && !e.dead && Math.hypot(e.x - x, e.z - z) < r + .45 * e.c.sz) deal(src, e, dmg, kn, Object.assign({ ox: x, oz: z }, o));
}
function spawn(o) { o.id = S.oid++; S.objs.push(o); return o; }

function startAtk(f) { f.st = 'atk'; f.stT = 0; f.acd = f.c.acd; f.abDone = false; f.combo++; }
function startAb(f, i) {
  const a = f.c.ab[i];
  f.cds[i] = a.cd * (f.c.cdm || 1) * (f.c.cdv ? 1 - f.c.cdv + Math.random() * 2 * f.c.cdv : 1); f.cur = a; f.abDone = false; f.stT = 0;
  if (a.k === 'dash') { f.st = 'dash'; f.hitSet = new Set(); f.dur = a.dist / (a.spd || 24); return; }
  if (a.k === 'slam') { f.st = 'slam'; return; }
  if (a.k === 'leap') {
    const t = nearestEnemy(f);
    let tx = f.x + Math.sin(f.ry) * 5, tz = f.z + Math.cos(f.ry) * 5;
    if (t) { const d = Math.hypot(t.x - f.x, t.z - f.z), k = Math.min(1, a.range / d); tx = f.x + (t.x - f.x) * k; tz = f.z + (t.z - f.z) * k; }
    const l = Math.hypot(tx, tz); if (l > ARENA_R - .6) { tx *= (ARENA_R - .6) / l; tz *= (ARENA_R - .6) / l; }
    f.lf = [f.x, f.z]; f.lt = [tx, tz]; f.st = 'leap'; return;
  }
  f.st = 'cast'; f.wind = WIND[a.k] || .05;
}
function fire(f, a) {
  const fx = Math.sin(f.ry), fz = Math.cos(f.ry), col = a.col || f.c.acc;
  switch (a.k) {
    case 'shot': {
      const n = a.n || 1, sp = a.spr || .25;
      for (let k = 0; k < n; k++) {
        const ang = f.ry + (k - (n - 1) / 2) * sp;
        spawn({ ty: 'p', o: f.slot, x: f.x + Math.sin(ang) * .8, z: f.z + Math.cos(ang) * .8, dx: Math.sin(ang), dz: Math.cos(ang), spd: a.spd, r: a.r, dmg: a.dmg, life: (a.range || 15) / a.spd, slow: a.slow, stun: a.stun, pull: a.pull, col });
      }
      E({ k: 'sfx', s: 'shot' }); break;
    }
    case 'beam': {
      const len = a.len;
      for (const e of S.F) if (e !== f && !e.dead) {
        const dx = e.x - f.x, dz = e.z - f.z, t = dx * fx + dz * fz, perp = Math.abs(dx * fz - dz * fx);
        if (t > 0 && t < len && perp < .9 * e.c.sz) deal(f, e, a.dmg, 4, { col });
      }
      E({ k: 'beam', x: r2(f.x + fx * .8), z: r2(f.z + fz * .8), x2: r2(f.x + fx * len), z2: r2(f.z + fz * len), c: col }); E({ k: 'sfx', s: 'shot' }); break;
    }
    case 'wave': {
      for (const e of S.F) if (e !== f && !e.dead) {
        const dx = e.x - f.x, dz = e.z - f.z, d = Math.hypot(dx, dz);
        if (d < a.r + .4 && (d < .8 || Math.acos(clamp((dx * fx + dz * fz) / d, -1, 1)) < a.ang)) {
          if (a.kn < 0) { const k = Math.min(1, 1.6 / d); deal(f, e, a.dmg, 0, { col }); e.x = f.x + dx * k + fx * 1.5 * (1 - k); e.z = f.z + dz * k + fz * 1.5 * (1 - k); }
          else deal(f, e, a.dmg, a.kn, { col });
        }
      }
      E({ k: 'ring', x: r2(f.x + fx * a.r * .45), z: r2(f.z + fz * a.r * .45), r: a.r * .7, c: col }); E({ k: 'sfx', s: 'big' }); break;
    }
    case 'drain': { const t = nearestEnemy(f, f.c.rng * f.c.sz + (a.rng || 1)); if (t) deal(f, t, a.dmg, 3, { ls: a.ls, col: 0xff4f7a }); E({ k: 'heal', x: r2(f.x), z: r2(f.z), c: 0xff4f7a }); break; }
    case 'blink': {
      const t = nearestEnemy(f, 16);
      if (t) {
        E({ k: 'tele', x: r2(f.x), z: r2(f.z), c: f.c.acc });
        let dx = t.x - f.x, dz = t.z - f.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
        f.x = t.x + dx * 1.4; f.z = t.z + dz * 1.4; f.ry = Math.atan2(-dx, -dz);
        E({ k: 'tele', x: r2(f.x), z: r2(f.z), c: f.c.acc });
        if (a.dmg) deal(f, t, a.dmg, 5);
      } else { f.x += fx * 5; f.z += fz * 5; E({ k: 'tele', x: r2(f.x), z: r2(f.z), c: f.c.acc }); }
      break;
    }
    case 'chain': {
      let from = f, hit = new Set(), pts = [r2(f.x), r2(f.z)], dmg = a.dmg;
      for (let j = 0; j < a.j; j++) {
        const t = nearestEnemy(from, j === 0 ? a.range : a.range * .8, hit);
        if (!t) break; hit.add(t); pts.push(r2(t.x), r2(t.z));
        deal(f, t, dmg, 3, { col: a.col }); dmg *= .75; from = t;
      }
      if (pts.length > 2) E({ k: 'chain', p: pts, c: a.col || col }); E({ k: 'sfx', s: 'shot' }); break;
    }
    case 'meteor': {
      const t = nearestEnemy(f, 16);
      const x = t ? t.x : f.x + fx * 6, z = t ? t.z : f.z + fz * 6;
      spawn({ ty: 't', o: f.slot, x, z, r: a.r, dmg: a.dmg, t: a.delay, col }); break;
    }
    case 'cloud': {
      const t = nearestEnemy(f, 10);
      const x = t ? t.x : f.x + fx * 3, z = t ? t.z : f.z + fz * 3;
      spawn({ ty: 'z', o: f.slot, x, z, r: a.r, dps: a.dps, slow: a.slow, life: a.dur, tick: 0, col }); break;
    }
    case 'mine': spawn({ ty: 'm', o: f.slot, x: f.x, z: f.z, r: a.r, dmg: a.dmg, stun: a.stun, arm: .7, life: 14, col }); break;
    case 'heal': f.hp = Math.min(f.c.hp, f.hp + a.amt); E({ k: 'heal', x: r2(f.x), z: r2(f.z), c: 0x7dff9a }); E({ k: 'sfx', s: 'buff' }); break;
    case 'armor': f.armT = a.dur; f.armR = a.red; E({ k: 'sfx', s: 'buff' }); break;
    case 'haste': f.hasT = a.dur; f.hasM = a.mul; E({ k: 'sfx', s: 'buff' }); break;
    case 'rage': f.ragT = a.dur; f.ragM = a.mul; E({ k: 'sfx', s: 'buff' }); break;
    case 'spin': f.spinT = a.dur; f.spin = a; f.spinTick = 0; E({ k: 'sfx', s: 'buff' }); break;
  }
}
const BUSY = { atk: 1, cast: 1, dash: 1, slam: 1, leap: 1, hit: 1 };
const MOVEF = { idle: 1, move: 1, atk: .25, cast: .3, hit: 0, dash: 0, slam: 0, leap: 0, dead: 0, win: 0 };

function updateState(f, dt) {
  const a = f.cur;
  switch (f.st) {
    case 'atk':
      if (!f.abDone && f.stT >= .12) {
        f.abDone = true;
        const fx = Math.sin(f.ry), fz = Math.cos(f.ry), R = f.c.rng * (.8 + .2 * f.c.sz);
        for (const e of S.F) if (e !== f && !e.dead) {
          const dx = e.x - f.x, dz = e.z - f.z, d = Math.hypot(dx, dz);
          if (d < R + .3 * e.c.sz && (dx * fx + dz * fz) / (d || 1) > .35) deal(f, e, f.c.dmg, 3, { basic: 1 });
        }
      }
      if (f.stT >= Math.max(.26, f.c.acd * .7)) f.st = 'idle';
      break;
    case 'cast':
      if (!f.abDone && f.stT >= f.wind) { f.abDone = true; if (a) fire(f, a); }
      if (f.stT >= f.wind + .15) f.st = 'idle';
      break;
    case 'dash': {
      const sp = (a.spd || 24) * (f.hasT > 0 ? f.hasM : 1), fx = Math.sin(f.ry), fz = Math.cos(f.ry);
      f.x += fx * sp * dt; f.z += fz * sp * dt;
      for (const e of S.F) if (e !== f && !e.dead && !f.hitSet.has(e) && Math.hypot(e.x - f.x, e.z - f.z) < 1.3 * e.c.sz) { f.hitSet.add(e); deal(f, e, a.dmg, 7); }
      if (f.stT >= f.dur) f.st = 'idle';
      break;
    }
    case 'slam': {
      const w = a.wind || .45;
      if (!f.abDone && f.stT >= w) { f.abDone = true; aoe(f, f.x, f.z, a.r, a.dmg, a.kn || 8, { col: a.col || f.c.acc }); E({ k: 'ring', x: r2(f.x), z: r2(f.z), r: a.r, c: a.col || f.c.acc }); E({ k: 'shake', a: .5 }); E({ k: 'sfx', s: 'big' }); }
      if (f.stT >= w + .25) f.st = 'idle';
      break;
    }
    case 'leap': {
      const p = Math.min(1, f.stT / .55);
      f.x = lerp(f.lf[0], f.lt[0], p); f.z = lerp(f.lf[1], f.lt[1], p);
      if (!f.abDone && p >= 1) { f.abDone = true; aoe(f, f.x, f.z, a.r, a.dmg, 8, { air: 1 }); E({ k: 'ring', x: r2(f.x), z: r2(f.z), r: a.r, c: f.c.acc }); E({ k: 'shake', a: .45 }); E({ k: 'sfx', s: 'big' }); }
      if (f.stT >= .7) f.st = 'idle';
      break;
    }
  }
}

function simStep(dt) {
  S.pt += dt;
  if (S.phase === 'intro') {
    const c = Math.ceil(2.4 - S.pt);
    if (S.pt >= 2.4) { S.phase = 'fight'; S.pt = 0; E({ k: 'sfx', s: 'go' }); }
  }
  const fighting = S.phase === 'fight';
  for (const f of S.F) {
    f.stT += dt;
    if (f.ctrl === 'ai' && fighting && !f.dead) ai(f, dt);
    const inp = f.inp;
    if (!f.lastC) f.lastC = inp.c.slice();
    const pr = [0, 1, 2, 3].map(i => inp.c[i] > f.lastC[i]);
    f.lastC = inp.c.slice();
    for (let i = 0; i < 3; i++) f.cds[i] = Math.max(0, f.cds[i] - dt);
    f.acd -= dt; f.slow -= dt; f.armT -= dt; f.hasT -= dt; f.ragT -= dt; f.flash -= dt;
    if (f.dead) continue;
    if (!fighting) { if (S.phase === 'over' && S.winner === f.slot) f.st = 'win'; f.blk = false; continue; }
    if (f.stun > 0) { f.stun -= dt; if (f.st !== 'hit') { f.st = 'hit'; f.stT = 0; } }
    else if (f.st === 'hit') { f.st = 'idle'; f.stT = 0; }
    const busy = !!BUSY[f.st];
    f.blk = inp.blk && !busy && !f.broke;
    if (f.blk) f.sta -= dt * (f.c.blkm || 1); else f.sta = Math.min(3, f.sta + dt * .7);
    if (f.sta <= 0) { f.sta = 0; f.broke = true; f.blk = false; }
    if (f.broke && f.sta > 1.2) f.broke = false;
    for (let k = 0; k < 4; k++) if (pr[k]) f.buf = { k, t: .3 };
    if (f.buf && (f.buf.t -= dt) <= 0) f.buf = null;
    if (!busy && !f.blk && f.buf) {
      const k = f.buf.k;
      if (k === 0) { if (f.acd <= 0) { startAtk(f); f.buf = null; } }
      else { if (f.cds[k - 1] <= 0) startAb(f, k - 1); f.buf = null; }
    }
    let mx = inp.mx, mz = inp.mz; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const mf = (MOVEF[f.st] ?? 1) * (f.blk ? .35 : 1) * (f.slow > 0 ? .5 : 1) * (f.hasT > 0 ? f.hasM : 1) * (tired(f.c) ? .85 : 1);
    f.x += mx * f.c.spd * mf * dt; f.z -= mz * f.c.spd * mf * dt;
    updateState(f, dt);
    if (f.st === 'idle' || f.st === 'move') f.st = l > .1 ? 'move' : 'idle';
    if (f.spinT > 0) {
      f.spinT -= dt; f.spinTick -= dt;
      if (f.spinTick <= 0) { f.spinTick = .25; aoe(f, f.x, f.z, f.spin.r, f.spin.dmg, f.spin.pull ? -3 : 2.5, { noStun: true }); }
    }
  }
  // física
  const alive = S.F.filter(f => !f.dead);
  for (const f of S.F) {
    const k = Math.exp(-6 * dt);
    f.x += f.vx * dt; f.z += f.vz * dt; f.vx *= k; f.vz *= k;
  }
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = .55 * (a.c.sz + b.c.sz);
    if (d < m && d > 0.001) { const p = (m - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; }
  }
  for (const f of S.F) {
    const l = Math.hypot(f.x, f.z), R = ARENA_R - .5;
    if (l > R) { f.x *= R / l; f.z *= R / l; }
    if (!f.dead && f.st !== 'dash' && f.st !== 'leap') {
      const t = nearestEnemy(f);
      if (t) { const tr = Math.atan2(t.x - f.x, t.z - f.z); f.ry = angLerp(f.ry, tr, 1 - Math.exp(-14 * dt)); }
    }
    f.tx = f.x; f.tz = f.z; f.tr = f.ry;
  }
  updObjs(dt);
}
function angLerp(a, b, t) { let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * t; }

function updObjs(dt) {
  for (let i = S.objs.length - 1; i >= 0; i--) {
    const o = S.objs[i], src = S.F[o.o];
    let rm = false;
    if (o.ty === 'p') {
      o.x += o.dx * o.spd * dt; o.z += o.dz * o.spd * dt; o.life -= dt;
      for (const e of S.F) if (e.slot !== o.o && !e.dead && Math.hypot(e.x - o.x, e.z - o.z) < o.r + .5 * e.c.sz) {
        deal(src, e, o.dmg, o.pull ? 0 : 4, { slow: o.slow, stun: o.stun, pull: o.pull, ox: o.x - o.dx, oz: o.z - o.dz, col: o.col }); rm = true; break;
      }
      if (o.life <= 0 || Math.hypot(o.x, o.z) > ARENA_R + 4) rm = true;
    } else if (o.ty === 'm') {
      o.arm -= dt; o.life -= dt;
      if (o.arm <= 0) for (const e of S.F) if (e.slot !== o.o && !e.dead && Math.hypot(e.x - o.x, e.z - o.z) < 1.3) {
        aoe(src, o.x, o.z, o.r, o.dmg, 9, { stun: o.stun, col: o.col }); E({ k: 'ring', x: r2(o.x), z: r2(o.z), r: o.r, c: o.col }); E({ k: 'shake', a: .4 }); E({ k: 'sfx', s: 'big' }); rm = true; break;
      }
      if (o.life <= 0) rm = true;
    } else if (o.ty === 't') {
      o.t -= dt;
      if (o.t <= 0) { aoe(src, o.x, o.z, o.r, o.dmg, 8, { col: o.col, air: 1 }); E({ k: 'ring', x: r2(o.x), z: r2(o.z), r: o.r, c: o.col }); E({ k: 'shake', a: .5 }); E({ k: 'sfx', s: 'big' }); rm = true; }
    } else if (o.ty === 'z') {
      o.life -= dt; o.tick -= dt;
      if (o.tick <= 0) { o.tick = .33; aoe(src, o.x, o.z, o.r, o.dps * .33, 0, { noStun: true, slow: o.slow, col: o.col }); }
      if (o.life <= 0) rm = true;
    }
    if (rm) S.objs.splice(i, 1);
  }
}

/* ------------------------------------------------------------------ CPU */
function ai(f, dt) {
  const A = f.ai, inp = f.inp;
  inp.c = f.aiC;
  A.t -= dt;
  const t = nearestEnemy(f);
  if (!t) { inp.mx = inp.mz = 0; inp.blk = false; return; }
  const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz);
  if (A.blk > 0) { A.blk -= dt; inp.blk = A.blk > 0; }
  if (A.t <= 0) {
    A.t = .16 + Math.random() * .12;
    if (Math.random() < .3) A.sx = (Math.random() - .5) * 1.4;
    // ¿defenderse?
    let threat = false;
    for (const e of S.F) if (e !== f && !e.dead && (e.st === 'atk' || e.st === 'dash') && Math.hypot(e.x - f.x, e.z - f.z) < 3) threat = true;
    for (const o of S.objs) if (o.ty === 'p' && o.o !== f.slot && Math.hypot(o.x - f.x, o.z - f.z) < 4) threat = true;
    if (threat && Math.random() < .35 && !f.broke) { A.blk = .35 + Math.random() * .3; inp.blk = true; }
    else if (!inp.blk) {
      let used = false;
      for (let i = 0; i < 3 && !used; i++) {
        if (f.cds[i] > 0 || Math.random() > .4) continue;
        const a = f.c.ab[i]; let ok = false;
        switch (a.k) {
          case 'shot': ok = d > 2.5 && d < (a.range || 15) * .8; break;
          case 'dash': ok = d > 2.5 && d < a.dist + 1; break;
          case 'slam': case 'spin': ok = d < a.r * .8; break;
          case 'wave': ok = d < a.r * .85; break;
          case 'leap': ok = d > 3 && d < a.range; break;
          case 'heal': ok = f.hp < f.c.hp * .55; break;
          case 'blink': ok = d > 3 && d < 15; break;
          case 'armor': ok = d < 4 || f.hp < f.c.hp * .4; break;
          case 'haste': ok = d > 6 || f.hp < f.c.hp * .3; break;
          case 'rage': ok = d < 4; break;
          case 'mine': ok = d < 5; break;
          case 'meteor': case 'cloud': ok = d > 2 && d < 13; break;
          case 'chain': ok = d < a.range; break;
          case 'beam': ok = d < a.len * .9; break;
          case 'drain': ok = d < f.c.rng * f.c.sz + 1; break;
        }
        if (ok) { f.aiC[i + 1]++; used = true; }
      }
      if (!used && d < f.c.rng * (.8 + .2 * f.c.sz) + .3 && Math.random() < .7) f.aiC[0]++;
    }
  }
  // movimiento
  const want = f.c.rng * .85;
  let wx = 0, wz = 0;
  if (d > want) { wx = dx / d; wz = dz / d; } else if (d < want * .6) { wx = -dx / d * .5; wz = -dz / d * .5; }
  wx += -dz / d * A.sx; wz += dx / d * A.sx;
  const l = Math.hypot(f.x, f.z); if (l > ARENA_R - 2) { wx -= f.x / l; wz -= f.z / l; }
  inp.mx = clamp(wx, -1, 1); inp.mz = clamp(-wz, -1, 1);
}

/* ------------------------------------------------------------------ entrada */
const keys = new Set();
const MAPS = {
  p1: { u: ['KeyW'], d: ['KeyS'], l: ['KeyA'], r: ['KeyD'], b: ['KeyG'], a: [['KeyF'], ['KeyR'], ['KeyT'], ['KeyY']] },
  p2: { u: ['ArrowUp'], d: ['ArrowDown'], l: ['ArrowLeft'], r: ['ArrowRight'], b: ['KeyL', 'Numpad2'], a: [['KeyK', 'Numpad1'], ['KeyI', 'Numpad4'], ['KeyO', 'Numpad5'], ['KeyP', 'Numpad6']] },
  ex: { u: [], d: [], l: [], r: [], b: ['ShiftLeft', 'ShiftRight'], a: [['Space', 'KeyJ'], ['Digit1'], ['Digit2'], ['Digit3']] }
};
const KC = { p1: [0, 0, 0, 0], p2: [0, 0, 0, 0], ex: [0, 0, 0, 0], tc: [0, 0, 0, 0] };
const touch = { mx: 0, mz: 0, blk: false };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (S.phase !== 'menu' && /^Arrow|^Space$/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  for (const m in MAPS) MAPS[m].a.forEach((ks, i) => { if (ks.includes(e.code)) KC[m][i]++; });
  audioOn();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const kd = arr => arr.some(k => keys.has(k));
function axes(m) { const M = MAPS[m]; return { mx: kd(M.r) - kd(M.l), mz: kd(M.u) - kd(M.d), blk: kd(M.b) }; }
function gatherLocal() {
  const p1 = axes('p1'), p2 = axes('p2'), ex = axes('ex');
  for (const f of S.locals) {
    const i = f.inp;
    if (f.ctrl === 'solo') {
      i.mx = clamp(p1.mx + p2.mx + touch.mx, -1, 1); i.mz = clamp(p1.mz + p2.mz + touch.mz, -1, 1);
      i.blk = p1.blk || p2.blk || ex.blk || touch.blk;
      i.c = [0, 1, 2, 3].map(k => KC.p1[k] + KC.p2[k] + KC.ex[k] + KC.tc[k]);
    } else if (f.ctrl === 'p1') {
      i.mx = clamp(p1.mx + touch.mx, -1, 1); i.mz = clamp(p1.mz + touch.mz, -1, 1); i.blk = p1.blk || touch.blk;
      i.c = [0, 1, 2, 3].map(k => KC.p1[k] + KC.tc[k]);
    } else { i.mx = p2.mx; i.mz = p2.mz; i.blk = p2.blk; i.c = KC.p2.slice(); }
  }
}

// controles táctiles
{
  const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
  let id = null, ox = 0, oy = 0;
  const R = 55;
  zone.addEventListener('pointerdown', e => {
    if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); audioOn();
    ox = e.clientX; oy = e.clientY;
    base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
    touch.mx = dx / R; touch.mz = -dy / R;
  });
  const end = e => { if (e.pointerId !== id) return; id = null; touch.mx = touch.mz = 0; base.classList.remove('on'); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('#btns button')) {
    const a = b.dataset.a;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); audioOn(); b.setPointerCapture(e.pointerId); b.classList.add('down');
      if (a === 'b') touch.blk = true; else KC.tc[+a]++;
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
    });
    const up = () => { b.classList.remove('down'); if (a === 'b') touch.blk = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }
  document.addEventListener('contextmenu', e => { if (S.phase !== 'menu') e.preventDefault(); });
}

/* ------------------------------------------------------------------ objetos y efectos visuales */
const objMeshes = new Map();
function objMesh(o) {
  let m;
  if (o.ty === 'p') {
    m = new THREE.Group();
    m.add(new THREE.Mesh(sph(1, 10), bmat(o.col)));
    const h = new THREE.Mesh(sph(1.7, 10), new THREE.MeshBasicMaterial({ color: o.col, transparent: true, opacity: .3, depthWrite: false })); m.add(h);
    m.scale.setScalar(o.r); m.position.y = 1.1;
  } else if (o.ty === 'm') {
    m = new THREE.Group();
    const b = new THREE.Mesh(cyl(.45, .55, .2, 8), new THREE.MeshStandardMaterial({ color: 0x2a2a34, flatShading: true })); b.position.y = .1; m.add(b);
    const l = new THREE.Mesh(sph(.14, 6), bmat(o.col)); l.position.y = .26; m.add(l); m.userData.l = l;
  } else if (o.ty === 't') {
    m = new THREE.Group();
    const ring = new THREE.Mesh(geo('ringfx', () => new THREE.RingGeometry(.85, 1, 40)), new THREE.MeshBasicMaterial({ color: o.col, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .06; ring.scale.setScalar(o.r); m.add(ring);
    const rock = new THREE.Mesh(octa(.7), bmat(o.col)); m.add(rock); m.userData.rock = rock;
  } else {
    m = new THREE.Mesh(geo('disc', () => new THREE.CircleGeometry(1, 28)), new THREE.MeshBasicMaterial({ color: o.col, transparent: true, opacity: .35, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = .05; m.scale.setScalar(o.r);
  }
  fxGroup.add(m); return m;
}
let clock = 0;
function drawObjs(list) {
  const seen = new Set();
  for (const o of list) {
    seen.add(o.id);
    let m = objMeshes.get(o.id);
    if (!m) { m = objMesh(o); objMeshes.set(o.id, m); }
    m.position.x = o.x; m.position.z = o.z;
    if (o.ty === 'm') m.userData.l.visible = Math.sin(clock * 10) > 0;
    if (o.ty === 't') { const r = m.userData.rock; r.position.y = Math.max(0, o.t) * 14 + .4; r.rotation.y += .1; }
    if (o.ty === 'z') m.material.opacity = .25 + Math.sin(clock * 6 + o.id) * .08;
    if (o.ty === 'p' && Math.random() < .5) burst(o.x, 1.1, o.z, o.col, 1, 1, .6);
  }
  for (const [id, m] of objMeshes) if (!seen.has(id)) { fxGroup.remove(m); objMeshes.delete(id); }
}
function fx(e) {
  switch (e.k) {
    case 'hit': burst(e.x, 1.2, e.z, e.c, e.b ? 18 : 10, e.b ? 8 : 6); burst(e.x, 1.2, e.z, 0xffffff, 4, 5); (e.b ? SFX.big : SFX.hit)(); shake = Math.max(shake, e.b ? .35 : .15); break;
    case 'blk': burst(e.x, 1.2, e.z, e.c, 6, 4, .7); SFX.blk(); break;
    case 'ring': ringFx(e.x, e.z, e.r, e.c); burst(e.x, .3, e.z, e.c, 14, 7); break;
    case 'beam': beamFx(e.x, e.z, e.x2, e.z2, e.c); break;
    case 'chain': chainFx(e.p, e.c); break;
    case 'heal': burst(e.x, 1.5, e.z, e.c, 12, 3); break;
    case 'tele': burst(e.x, 1, e.z, e.c, 14, 4); ringFx(e.x, e.z, 1.5, e.c, .3); break;
    case 'ko': burst(e.x, 1.2, e.z, e.c, 26, 9); burst(e.x, 1.2, e.z, 0xffd27a, 12, 6); SFX.ko(); shake = .6; break;
    case 'shake': shake = Math.max(shake, e.a); break;
    case 'sfx': if (SFX[e.s]) SFX[e.s](); break;
  }
}

/* ------------------------------------------------------------------ animación de los luchadores */
// estela del golpe: un arco brillante delante del luchador
function slashFx(f) {
  const c = f.c, two = c.w === 'katana2';
  const col = two && f.combo % 2 === 0 && c.wc2 ? c.wc2 : (c.wc || c.acc);
  const gp = new THREE.Group(); gp.position.set(f.x, 1.15 * c.sz, f.z); gp.rotation.y = f.ry;
  const tilt = new THREE.Group(); tilt.rotation.z = f.combo % 2 ? .35 : -.35; gp.add(tilt);
  const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const r = Math.max(1.2, c.rng * .8);
  const mesh = new THREE.Mesh(geo('slash', () => new THREE.RingGeometry(.7, 1, 22, 1, Math.PI * .08, Math.PI * .84)), mat);
  mesh.rotation.x = Math.PI / 2; mesh.scale.setScalar(r); tilt.add(mesh);
  tempMesh(gp, .2, t => { mat.opacity = t * .9; gp.scale.setScalar(1 + (1 - t) * .35); });
}
function ember(x, y, z, col) {
  const p = parts[pi = (pi + 1) % parts.length];
  p.m.material = bmat(col); p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(.35 + Math.random() * .35);
  p.vx = (Math.random() - .5) * .8; p.vz = (Math.random() - .5) * .8; p.vy = 1.2 + Math.random(); p.gr = -1; p.life = .35 + Math.random() * .3;
}
// cuando un luchador entra en un estado nuevo
function poseEnter(f, st) {
  const c = f.c;
  if (st === 'atk') slashFx(f);
  else if (st === 'cast') { ringFx(f.x, f.z, 1.7 * c.sz, c.acc, .35); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ember(f.x + Math.cos(a) * .8, .3, f.z + Math.sin(a) * .8, c.acc); } }
  else if (st === 'dead') { for (let i = 0; i < 12; i++) ember(f.x + (Math.random() - .5) * 1.2, .5 + Math.random(), f.z + (Math.random() - .5) * 1.2, i % 2 ? 0xffffff : c.acc); }
  else if (st === 'win') ringFx(f.x, f.z, 2.5, 0xffd27a, .6);
}
function glbPose(f, dt, sp) {
  const v = f.vis, G = v.glb, A = G.acts, t = f.stT;
  let want = sp > .15 ? 'walk' : 'idle';
  switch (f.st) {
    case 'atk': want = 'attack'; break;
    case 'cast': case 'slam': case 'leap': want = A.cast ? 'cast' : 'attack'; break;
    case 'dash': want = 'walk'; break;
    case 'hit': want = 'hit'; break;
    case 'dead': want = 'death'; break;
    case 'win': want = 'win'; break;
  }
  if (!A[want]) want = A.idle ? (want === 'walk' && A.walk ? 'walk' : 'idle') : null;
  if (want === 'walk' && !A.walk) want = A.idle ? 'idle' : null;
  const retrig = want === 'attack' && f._pc !== f.combo;
  if (want && (want !== G.cur || retrig)) {
    const n = A[want], o = G.cur && A[G.cur];
    n.reset(); n.play(); if (o && o !== n) n.crossFadeFrom(o, .12, false);
    G.cur = want;
  }
  G.mixer.update(dt * (want === 'walk' ? clamp(sp, .6, 1.5) : 1));
  let by = 0, brx = 0, lean = 0;
  if (f.st === 'leap') by = Math.sin(clamp(t / .55, 0, 1) * Math.PI) * 3.2;
  if (f.st === 'slam') { const w = (f.cur && f.cur.wind) || .45; by = t < w ? Math.sin(clamp(t / w, 0, 1) * Math.PI) * 1.6 : 0; }
  if (f.st === 'win' && !A.win) by = Math.abs(Math.sin(f.anim * 5)) * .35;
  if (f.st === 'dead' && !A.death) brx = -clamp(t / .6, 0, 1) * 1.45;
  if (!want) { lean = f.st === 'hit' ? -.3 : f.st === 'dash' ? .5 : sp * .12; by += Math.abs(Math.sin(f.walk)) * .1 * Math.min(1, sp); }
  if (f.st === 'hit' && t < .15) v.body.position.x = Math.sin(t * 90) * .06; else v.body.position.x = 0;
  v.body.position.y = by; v.body.rotation.x = brx || lean;
  v.body.rotation.y = f.spinT > 0 ? v.body.rotation.y + dt * 22 : 0;
  const fl = f.flash > 0;
  for (const mm of v.mats) { if (mm.userData.e0 === undefined) mm.userData.e0 = mm.emissive.getHex(); mm.emissive.setHex(fl ? 0xffffff : f.ragT > 0 ? 0x661100 : f.armT > 0 ? 0x223355 : mm.userData.e0); }
}
function pose(f, dt) {
  const v = f.vis, t = f.stT;
  v.root.position.set(f.x, 0, f.z);
  v.root.rotation.y = f.ry;
  const moved = Math.hypot(f.x - f.px, f.z - f.pz) / Math.max(dt, 1e-3);
  f.px = f.x; f.pz = f.z;
  f.spdVis = lerp(f.spdVis, clamp(moved / f.c.spd, 0, 1.4), 1 - Math.exp(-12 * dt));
  f.anim += dt;
  const sp = f.dead ? 0 : f.spdVis; f.walk += dt * (2 + sp * 10);
  const entered = f.st !== f._ps || (f.st === 'atk' && f._pc !== f.combo);
  if (entered && f._ps !== undefined) poseEnter(f, f.st);
  if (v.glb) glbPose(f, dt, sp);
  else {
    const sw = Math.sin(f.walk) * Math.min(1, sp), idle = 1 - Math.min(1, sp * 2);
    const [L0, L1] = v.legs, [A0, A1] = v.arms;
    let l0 = sw * .85, l1 = -sw * .85, k0 = Math.max(0, -sw) * 1.2 + idle * .15, k1 = Math.max(0, sw) * 1.2 + idle * .15, lz = idle * .1;
    let a0 = -.75 - sw * .45, a1 = -.75 + sw * .45, e0 = -1.35, e1 = -1.35, z0 = .12, z1 = -.12;
    let lean = .08 + sp * .12, twist = sw * .12, hy = 1 + Math.sin(f.anim * 2.4) * .03 * idle - idle * .05 + Math.abs(Math.cos(f.walk)) * .09 * Math.min(1, sp), by = 0, brx = 0, bx = 0, hry = Math.sin(f.anim * .7) * .18 * idle, hrx = 0, breathe = 1 + Math.sin(f.anim * 2.4) * .025 * idle;
    switch (f.st) {
      case 'atk': {
        const p = clamp(t / .26, 0, 1), ext = p < .4 ? p / .4 : 1 - (p - .4) / .6, wind = p < .2 ? p / .2 : 0;
        if (f.combo % 2) { a1 = lerp(-.8, -1.75, ext) + wind * .6; e1 = lerp(-1.3, 0, ext); z1 = -.12 - ext * .3; twist = -ext * .6 + wind * .3; l0 = .35; l1 = -.25; }
        else { a0 = lerp(-.8, -1.75, ext) + wind * .6; e0 = lerp(-1.3, 0, ext); z0 = .12 + ext * .3; twist = ext * .6 - wind * .3; l0 = -.25; l1 = .35; }
        lean = .18 + ext * .22; hy -= ext * .06; hry = -twist * .5; break;
      }
      case 'cast': { const ext = clamp(t / .15, 0, 1); a0 = a1 = -1.55 * ext - .3; e0 = e1 = -.25 * (1 - ext); z0 = .4; z1 = -.4; lean = .22; hrx = -.15 * ext; l0 = .3; l1 = -.3; k0 = k1 = .3; hy -= .08; break; }
      case 'dash': lean = .75; a0 = a1 = .9; e0 = e1 = -.2; l0 = -.6; l1 = .5; k0 = .9; k1 = .2; break;
      case 'slam': {
        const w = (f.cur && f.cur.wind) || .45, p = clamp(t / w, 0, 1);
        by = t < w ? Math.sin(p * Math.PI) * 1.6 : 0;
        a0 = a1 = t < w ? -3 : -1.1; e0 = e1 = -.2; z0 = .3; z1 = -.3; lean = t < w ? -.15 : .55; k0 = k1 = t < w ? .8 : .5; break;
      }
      case 'leap': { const p = clamp(t / .55, 0, 1); by = Math.sin(p * Math.PI) * 3.2; a0 = a1 = -2.8; e0 = e1 = -.3; lean = .3; l0 = l1 = -.7; k0 = k1 = 1.5; break; }
      case 'hit': { const p = clamp(t / .25, 0, 1); lean = -.45 * (1 - p * .5); a0 = -.2; a1 = -.5; e0 = e1 = -.6; z0 = .5; z1 = -.5; hrx = -.35 * (1 - p); bx = t < .15 ? Math.sin(t * 90) * .07 : 0; hry = .3; break; }
      case 'win': a0 = -2.9; a1 = -.4 + Math.sin(f.anim * 8) * .2; e0 = -.3 + Math.sin(f.anim * 8) * .3; e1 = -1.6; z0 = .4; z1 = -.5; by = Math.abs(Math.sin(f.anim * 5)) * .35; hrx = -.25; break;
      case 'dead': {
        const p = clamp(t / .55, 0, 1), b = t > .55 ? Math.max(0, Math.sin((t - .55) * 12) * .12 * Math.max(0, 1 - (t - .55) * 3)) : 0;
        brx = -p * 1.5 + b; hy = 1 - p * .55; a0 = a1 = -2.6; e0 = e1 = 0; z0 = .7; z1 = -.7; l0 = .3; l1 = -.1; k0 = k1 = 0;
        by = -clamp((t - 1.4) * .25, 0, .3); hry = .5; break;
      }
    }
    if (f.blk) { a0 = a1 = -1.25; e0 = e1 = -1.75; z0 = .55; z1 = -.55; lean = .05; k0 = k1 = .35; hy -= .06; }
    L0.hp.rotation.set(l0, 0, lz); L1.hp.rotation.set(l1, 0, -lz); L0.kn.rotation.x = k0; L1.kn.rotation.x = k1;
    A0.sh.rotation.set(a0, 0, z0); A1.sh.rotation.set(a1, 0, z1); A0.el.rotation.x = e0; A1.el.rotation.x = e1;
    v.hips.position.y = hy; v.hips.rotation.y = -twist * .3;
    v.chest.rotation.set(lean, twist, 0); v.chest.scale.set(1, breathe, 1);
    v.head.rotation.set(hrx - lean * .4, hry, 0);
    v.body.position.set(bx, by, 0); v.body.rotation.x = brx;
    v.body.rotation.y = f.spinT > 0 ? v.body.rotation.y + dt * 22 : 0;
    const fl = f.flash > 0;
    v.m.emissive.setHex(fl ? 0xffffff : f.ragT > 0 ? 0x661100 : f.armT > 0 ? 0x223355 : 0x000000);
    v.m.emissiveIntensity = fl ? .8 : 1;
    v.g.emissiveIntensity = f.dead ? 0 : 1.1 + Math.sin(f.anim * 4) * .25;
    // capas y faldones: se levantan al correr y ondean
    const air = f.st === 'dash' || f.st === 'leap' ? .6 : 0;
    for (let i = 0; i < v.capes.length; i++) {
      const p = v.capes[i], base = p.userData.rx === undefined ? (p.userData.rx = p.rotation.x) : p.userData.rx;
      const dir = base < 0 ? -1 : 1;
      p.rotation.x = base + dir * (.08 + sp * .7 + air + Math.sin(f.anim * 3.1 + i) * .06) * (f.dead ? .2 : 1);
    }
  }
  if (!f.dead || f.stT < .1) for (const u of v.upd) u(f, dt, f.anim);
  for (const o of v.fxp) o.visible = !f.dead;
  f._ps = f.st; f._pc = f.combo;
  v.shield.visible = !!f.blk; if (f.blk) v.shield.rotation.y += dt * 2;
  const aura = v.aura;
  aura.visible = !f.dead && (f.slot === S.me || f.armT > 0 || f.hasT > 0 || f.slow > 0 || f.stun > 0);
  if (aura.visible) {
    aura.material.color.setHex(f.stun > 0 ? 0xffff60 : f.slow > 0 ? 0x9fdcff : f.armT > 0 ? 0x9fb4ff : f.hasT > 0 ? 0x7dff9a : 0xffffff);
    aura.scale.setScalar(f.c.sz * (1 + Math.sin(f.anim * 6) * .05));
  }
  if (f.st === 'dash' && Math.random() < .8) burst(f.x, 1, f.z, f.c.acc, 1, 1, .8);
  if (f.ragT > 0 && Math.random() < .3) ember(f.x + (Math.random() - .5), .6 + Math.random(), f.z + (Math.random() - .5), 0xff5a2a);
  if (f.hasT > 0 && Math.random() < .25) burst(f.x, .3, f.z, 0x7dff9a, 1, 1, .5);
  if (f.armT > 0 && Math.random() < .2) ember(f.x + (Math.random() - .5) * 1.4, .4, f.z + (Math.random() - .5) * 1.4, 0x9fb4ff);
}

/* ------------------------------------------------------------------ interfaz durante la pelea */
const tagEls = [];
function buildHud() {
  const top = $('cards');
  top.innerHTML = S.F.map(f => `<div class="card" id="cd${f.slot}" style="--c:${hex(f.c.col)}"><div class="cn"><b>${esc(f.name)}</b><span>${esc(f.c.n)}</span></div><div class="hp"><i></i></div></div>`).join('');
  const lay = $('tags');
  for (const f of S.F) {
    const d = document.createElement('div'); d.className = 'tag' + (f.slot === S.me ? ' me' : '');
    d.innerHTML = `<span></span><div class="hp"><i></i></div>`; d.firstChild.textContent = f.slot === S.me ? 'Tú' : f.name;
    d.style.setProperty('--c', hex(f.c.col)); lay.appendChild(d); tagEls.push(d);
  }
  // teclas o botones de la habilidad
  const ks = $('keys');
  const lbl = { p1: ['F', 'G', 'R', 'T', 'Y'], p2: ['K', 'L', 'I', 'O', 'P'], solo: ['F', 'G', 'R', 'T', 'Y'] };
  ks.innerHTML = S.locals.map(f => {
    const L = lbl[f.ctrl];
    return `<div class="kb" style="--c:${hex(f.c.col)}"><b>${esc(f.name)}</b>` +
      `<span class="k"><kbd>${f.ctrl === 'p2' ? 'Flechas' : 'WASD'}</kbd>mover</span><span class="k"><kbd>${L[0]}</kbd>golpe</span><span class="k"><kbd>${L[1]}</kbd>escudo</span>` +
      f.c.ab.map((a, i) => `<span class="k ab" data-s="${f.slot}" data-i="${i}"><kbd>${L[i + 2]}</kbd>${esc(a.n)}<i></i></span>`).join('') + '</div>';
  }).join('');
  if (S.locals.length === 1) {
    const f = S.locals[0];
    f.c.ab.forEach((a, i) => { const b = $('tb' + (i + 1)); b.querySelector('span').textContent = a.n; b.style.setProperty('--c', hex(f.c.col)); });
  }
}
const pv = new THREE.Vector3();
function updHud() {
  for (const f of S.F) {
    const card = $('cd' + f.slot); if (!card) continue;
    card.querySelector('.hp i').style.width = (f.hp / f.c.hp * 100) + '%';
    card.classList.toggle('out', f.dead);
    const tag = tagEls[f.slot];
    pv.set(f.x, 2.75 * f.c.sz + f.vis.body.position.y, f.z).project(camera);
    if (pv.z > 1 || f.dead) tag.style.display = 'none';
    else {
      tag.style.display = '';
      tag.style.transform = `translate(${(pv.x * .5 + .5) * innerWidth}px,${(-pv.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`;
      tag.querySelector('i').style.width = (f.hp / f.c.hp * 100) + '%';
    }
  }
  for (const el of document.querySelectorAll('#keys .ab')) {
    const f = S.F[+el.dataset.s], i = +el.dataset.i;
    el.querySelector('i').style.width = (Math.min(1, f.cds[i] / f.c.ab[i].cd) * 100) + '%';
  }
  if (S.locals.length === 1) {
    const f = S.locals[0];
    for (let i = 0; i < 3; i++) {
      const b = $('tb' + (i + 1)), r = Math.min(1, f.cds[i] / f.c.ab[i].cd);
      b.style.setProperty('--p', (r * 100) + '%'); b.classList.toggle('cool', r > 0);
    }
    $('tbb').classList.toggle('cool', f.broke);
  }
  // anuncio
  const an = $('announce');
  let txt = '';
  if (S.phase === 'intro') { const c = Math.ceil(2.4 - S.pt); txt = c > 0 ? String(c) : ''; if (c !== S.lastCount) { S.lastCount = c; if (c > 0) SFX.tick(); } }
  else if (S.phase === 'fight' && S.pt < .8) txt = '¡A pelear!';
  else if (S.phase === 'over') {
    const w = S.F[S.winner];
    txt = w ? (w.slot === S.me ? '¡Ganaste!' : `¡Gana ${w.name}!`) : 'Empate';
  }
  if (an.textContent !== txt) { an.textContent = txt; an.classList.remove('pop'); void an.offsetWidth; if (txt) an.classList.add('pop'); }
  if (S.phase === 'over' && S.pt > 2 && !S.endShown) showEnd();
}

function updCamera(dt) {
  const al = S.F.filter(f => !f.dead);
  const L = al.length ? al : S.F;
  let cx = 0, cz = 0; for (const f of L) { cx += f.x; cz += f.z; } cx /= L.length || 1; cz /= L.length || 1;
  let spread = 0; for (const f of L) spread = Math.max(spread, Math.hypot(f.x - cx, f.z - cz));
  const asp = innerWidth / innerHeight;
  let dist = clamp(9 + spread * 1.5, 11, 26) * (asp < 1 ? 1.25 / Math.max(asp, .45) : 1);
  if (!S.F.length) { // menú: vuelta lenta
    const a = clock * .08;
    camera.position.set(Math.sin(a) * 24, 11, Math.cos(a) * 24); camera.lookAt(0, 0, 0); return;
  }
  const tx = cx * .8, tz = cz * .8 + dist * .78, ty = dist * .62;
  const k = 1 - Math.exp(-4 * dt);
  camera.position.x = lerp(camera.position.x, tx, k); camera.position.y = lerp(camera.position.y, ty, k); camera.position.z = lerp(camera.position.z, tz, k);
  camera.lookAt(cx * .8, 1, cz * .8);
  if (shake > 0) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; shake = Math.max(0, shake - dt * 2); }
}

/* ------------------------------------------------------------------ bucle principal */
let last = performance.now(), sendAcc = 0;
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function loop(now) {
  const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; clock += dt;
  if (S.mode === 'local' || S.mode === 'host') {
    if (S.phase !== 'menu') { gatherLocal(); simStep(dt); }
  } else if (S.mode === 'guest' && S.phase !== 'menu') guestTick(dt);
  sendAcc += dt;
  if (sendAcc >= 1 / 30) { sendAcc = 0; netTick(); }
  for (const e of S.ev) fx(e); S.ev.length = 0;
  for (const f of S.F) pose(f, dt);
  drawObjs(S.mode === 'guest' ? guestObjs : S.objs);
  for (const p of parts) if (p.life > 0) {
    p.life -= dt; p.vy -= (p.gr === undefined ? 14 : p.gr) * dt;
    p.m.position.x += p.vx * dt; p.m.position.y = Math.max(.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
    p.m.scale.multiplyScalar(.97); if (p.life <= 0) p.m.visible = false;
  }
  for (let i = temps.length - 1; i >= 0; i--) { const t = temps[i]; t.life -= dt; t.upd(Math.max(0, t.life / t.max)); if (t.life <= 0) { fxGroup.remove(t.mesh); temps.splice(i, 1); } }
  if (stageUpd) stageUpd(dt);
  for (const s of shimmer) { if (s.userData.f !== undefined) s.position.y += Math.sin(clock + s.userData.f) * .004; else { s.rotation.y += dt; s.position.y += Math.sin(clock * 2) * .003; } }
  updCamera(dt);
  if (S.F.length) updHud();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ------------------------------------------------------------------ red (PeerJS o canal de prueba) */
let guestObjs = [];
const NET = { peer: null, conns: [], host: null, isHost: false, code: '', max: 2, slots: [], mySlot: -1, roster: null, timer: null };
function FakePeer(id) { // transporte de prueba entre pestañas del mismo navegador (?prueba=1)
  const bc = new BroadcastChannel('duelo-prueba'), H = {}, conns = {};
  const self = { id: id || 'p' + Math.random().toString(36).slice(2, 8), on: (k, f) => (H[k] = f, self), destroy: () => { for (const c of Object.values(conns)) c.close(); bc.close(); } };
  const mkConn = (peer, cid) => {
    const CH2 = {}; const c = { peer, open: false, on: (k, f) => (CH2[k] = f, c), send: d => bc.postMessage({ to: peer, from: self.id, cid, ty: 'data', d }), close: () => { bc.postMessage({ to: peer, from: self.id, cid, ty: 'close' }); CH2.close && CH2.close(); }, _h: CH2 };
    conns[cid] = c; return c;
  };
  bc.onmessage = ({ data: m }) => {
    if (m.ty === 'hello' && m.id === self.id) { bc.postMessage({ ty: 'taken', id: self.id }); return; }
    if (m.ty === 'taken' && m.id === self.id && !self._ok) { H.error && H.error({ type: 'unavailable-id' }); return; }
    if (m.to !== self.id) return;
    if (m.ty === 'connect') { const c = mkConn(m.from, m.cid); H.connection && H.connection(c); bc.postMessage({ to: m.from, from: self.id, cid: m.cid, ty: 'accept' }); setTimeout(() => { c.open = true; c._h.open && c._h.open(); }, 10); }
    else if (m.ty === 'accept') { const c = conns[m.cid]; if (c) { c.open = true; c._h.open && c._h.open(); } }
    else if (m.ty === 'data') { const c = conns[m.cid]; c && c._h.data && c._h.data(m.d); }
    else if (m.ty === 'close') { const c = conns[m.cid]; if (c) { delete conns[m.cid]; c._h.close && c._h.close(); } }
  };
  self.connect = (peer) => { const cid = Math.random().toString(36).slice(2); const c = mkConn(peer, cid); bc.postMessage({ to: peer, from: self.id, cid, ty: 'connect' }); setTimeout(() => { if (!c.open) { H.error && H.error({ type: 'peer-unavailable' }); } }, 1500); return c; };
  bc.postMessage({ ty: 'hello', id: self.id });
  setTimeout(() => { self._ok = true; H.open && H.open(self.id); }, 120);
  return self;
}
// Servidores para atravesar el router: STUN (gratis, de Google) y TURN (retransmite cuando los
// celulares no pueden hablarse directo, algo común en el mismo wifi de casa y con datos móviles).
let iceCache = null;
async function iceServers() {
  if (QS.has('prueba')) return [];
  if (iceCache && Date.now() - iceCache.t < 30 * 60e3) return iceCache.v;
  const v = (CFG.iceServers || []).slice();
  if (CFG.turnApi) { // tu propia cuenta gratuita de Metered (ver README): la opción más confiable
    try {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 5000);
      const r = await fetch(CFG.turnApi, { signal: ac.signal }); clearTimeout(to);
      const j = await r.json(); if (Array.isArray(j)) v.push(...j);
    } catch (e) {}
  }
  const C = window.crypto;
  if (CFG.openRelay !== false && C && C.subtle) { // TURN público y gratuito de Open Relay, como respaldo
    try {
      const te = new TextEncoder(), user = (Math.floor(Date.now() / 1000) + 12 * 3600) + ':duelo';
      const key = await C.subtle.importKey('raw', te.encode('openrelayprojectsecret'), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const sig = new Uint8Array(await C.subtle.sign('HMAC', key, te.encode(user)));
      const h = 'staticauth.openrelay.metered.ca';
      v.push({ urls: [`turn:${h}:80`, `turn:${h}:443`, `turn:${h}:443?transport=tcp`, `turns:${h}:443?transport=tcp`], username: user, credential: btoa(String.fromCharCode(...sig)) });
    } catch (e) {}
  }
  if (CFG.openRelay !== false) { // acceso público clásico de Open Relay (usuario y clave conocidos), por si el anterior no responde
    const h = 'openrelay.metered.ca';
    v.push({ urls: [`turn:${h}:80`, `turn:${h}:443`, `turn:${h}:443?transport=tcp`], username: 'openrelayproject', credential: 'openrelayproject' });
  }
  iceCache = { t: Date.now(), v };
  return v;
}
function newPeer(id, ice, relay) {
  if (QS.has('prueba')) return FakePeer(id);
  if (typeof Peer === 'undefined') throw new Error('nopeer');
  const config = { iceServers: ice || CFG.iceServers };
  if (relay) config.iceTransportPolicy = 'relay'; // solo por el servidor TURN, sin intentar la ruta directa
  const opts = Object.assign({ config, debug: 0 }, CFG.peerServer || {});
  return id ? new Peer(id, opts) : new Peer(opts);
}
const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const genCode = () => Array.from({ length: 4 }, () => CODE_CH[Math.random() * CODE_CH.length | 0]).join('');
const roomId = code => CFG.peerPrefix + code.toLowerCase();
const P2P_FAIL = 'Los dos celulares no lograron conectarse entre sí. Toca Reintentar; si sigue igual, que uno de los dos use datos móviles en vez del wifi (ver README para un TURN propio).';
function netErr(err) {
  const t = err && err.type;
  if (t === 'peer-unavailable') return 'No encontré esa sala. Revisa el código.';
  if (t === 'unavailable-id') return 'Ese código ya está en uso.';
  if (t === 'browser-incompatible') return 'Este navegador no permite jugar en línea.';
  if (t === 'webrtc') return P2P_FAIL;
  if (IN_ARTIFACT) return onlineUnavailable();
  return 'No se pudo conectar al servidor de salas. Revisa tu internet e inténtalo otra vez.';
}
function netClose() {
  NET.tok = (NET.tok || 0) + 1;
  clearTimeout(NET.timer); clearTimeout(NET.rt);
  try { if (NET.peer) NET.peer.destroy(); } catch (e) {}
  NET.peer = null; NET.conns = []; NET.host = null; NET.isHost = false; NET.slots = []; NET.ready = false;
}
// ---- anfitrión
async function hostRoom(max) {
  netClose();
  const tok = NET.tok;
  NET.isHost = true; NET.max = max; NET.code = genCode(); NET.everOpen = false; NET.retry = 0;
  NET.slots = Array.from({ length: max }, (_, i) => i === 0 ? { kind: 'host', name: myName(), ch: myCh } : { kind: 'empty' });
  lobbyMsg('Creando la sala…');
  showScreen('lobby'); renderLobby();
  const ice = await iceServers();
  if (tok === NET.tok) hostPeer(tok, ice);
}
function hostPeer(tok, ice) {
  let p;
  try { p = newPeer(roomId(NET.code), ice); } catch (e) { lobbyMsg(onlineUnavailable()); return; }
  NET.peer = p;
  p.on('open', () => {
    if (tok !== NET.tok) return;
    NET.ready = true; NET.everOpen = true; NET.retry = 0;
    lobbyMsg('Comparte el código con tus rivales. Cuando entren, toca Empezar.'); renderLobby();
  });
  // si el celular apaga la pantalla o cambias de app (por ejemplo para mandar el código por WhatsApp),
  // se corta el aviso al servidor de salas: se vuelve a registrar con el mismo código
  p.on('disconnected', () => {
    if (tok !== NET.tok || p.destroyed) return;
    NET.ready = false; lobbyMsg('Reconectando la sala…'); hostReconnect(tok, p);
  });
  p.on('error', err => {
    if (tok !== NET.tok) return;
    const t = err && err.type;
    if (t === 'peer-unavailable' || t === 'webrtc') return; // es de un invitado que se fue a medias, no de tu sala
    if (t === 'unavailable-id') {
      if (!NET.everOpen) { try { p.destroy(); } catch (e) {} NET.code = genCode(); renderLobby(); hostPeer(tok, ice); return; }
      hostReconnect(tok, p); return; // el servidor aún guarda la conexión anterior: reintenta en un momento
    }
    if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(t)) { NET.ready = false; lobbyMsg('Se cortó la conexión con el servidor de salas. Reconectando…'); hostReconnect(tok, p); return; }
    lobbyMsg(netErr(err));
  });
  p.on('connection', conn => {
    conn.on('open', () => {});
    conn.on('data', d => hostData(conn, d));
    conn.on('close', () => hostDrop(conn));
    conn.on('error', () => {});
  });
}
function hostReconnect(tok, p) {
  clearTimeout(NET.rt);
  NET.retry = (NET.retry || 0) + 1;
  NET.rt = setTimeout(() => {
    if (tok !== NET.tok || p.destroyed) return;
    if (p.disconnected) { try { p.reconnect(); } catch (e) {} }
    NET.rt = setTimeout(() => { if (tok === NET.tok && !p.destroyed && p.disconnected) hostReconnect(tok, p); }, 6000);
  }, Math.min(8000, 800 * NET.retry));
}
document.addEventListener('visibilitychange', () => {
  const p = NET.peer;
  if (document.visibilityState === 'visible' && p && !p.destroyed && p.disconnected && NET.isHost) { NET.retry = 0; hostReconnect(NET.tok, p); }
});
function onlineUnavailable() { return 'El modo en línea funciona cuando el juego está subido a internet (por ejemplo en Vercel). Aquí puedes jugar contra la CPU.'; }
function hostData(conn, d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'join') {
    if (S.mode === 'host' && S.phase !== 'menu') { conn.send({ t: 'busy' }); setTimeout(() => conn.close(), 300); return; }
    const i = NET.slots.findIndex(s => s.kind === 'empty');
    if (i < 0) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
    NET.slots[i] = { kind: 'net', conn, name: String(d.name || 'Jugador').slice(0, 14), ch: clamp(d.ch | 0, 0, CH.length - 1) };
    NET.conns.push(conn);
    conn.send({ t: 'welcome', slot: i, code: NET.code });
    broadcastLobby(); return;
  }
  const slot = NET.slots.findIndex(s => s.conn === conn);
  if (slot < 0) return;
  if (d.t === 'pick') { NET.slots[slot].ch = clamp(d.ch | 0, 0, CH.length - 1); broadcastLobby(); }
  else if (d.t === 'in' && S.mode === 'host' && S.F[slot]) {
    const f = S.F[slot];
    if (f.ctrl !== 'net') return;
    if (!f.gotIn && Array.isArray(d.c)) { f.gotIn = 1; f.lastC = d.c.map(v => v | 0); }
    f.inp.mx = clamp(+d.mx || 0, -1, 1); f.inp.mz = clamp(+d.mz || 0, -1, 1); f.inp.blk = !!d.b;
    if (Array.isArray(d.c) && d.c.length === 4) f.inp.c = d.c.map(v => v | 0);
  } else if (d.t === 'rematch' && S.mode === 'host' && S.phase === 'over') { /* el anfitrión decide */ }
}
function hostDrop(conn) {
  const i = NET.slots.findIndex(s => s.conn === conn);
  NET.conns = NET.conns.filter(c => c !== conn);
  if (i < 0) return;
  const name = NET.slots[i].name;
  NET.slots[i] = { kind: 'empty' };
  if (S.mode === 'host' && S.phase !== 'menu' && S.F[i] && !S.F[i].dead) {
    S.F[i].ctrl = 'ai'; S.F[i].lastC = null; toast(`${name} se desconectó; ahora lo controla la CPU`);
  }
  broadcastLobby();
}
function lobbyState() {
  return { t: 'lobby', code: NET.code, max: NET.max, sg: stageSel, slots: NET.slots.map(s => ({ kind: s.kind, name: s.name || '', ch: s.ch ?? -1 })) };
}
function broadcastLobby() { const st = lobbyState(); for (const c of NET.conns) try { c.send(st); } catch (e) {} if (screenNow === 'lobby') renderLobby(st); }
function hostStart(fillCpu) {
  const roster = NET.slots.map((s, i) => {
    if (s.kind === 'host') return { ch: myCh, name: myName(), ctrl: 'solo' };
    if (s.kind === 'net') return { ch: s.ch, name: s.name, ctrl: 'net' };
    return { ch: Math.random() * CH.length | 0, name: 'CPU ' + (i + 1), ctrl: 'ai' };
  });
  if (!fillCpu && roster.some(r => r.ctrl === 'ai')) return;
  NET.roster = roster;
  const pub = roster.map(r => ({ ch: r.ch, name: r.name }));
  NET.slots.forEach((s, i) => { if (s.kind === 'net') try { s.conn.send({ t: 'start', roster: pub, you: i, sg: stageSel }); } catch (e) {} });
  startMatch(roster, 'host', 0, stageSel);
}
// ---- invitado
function joinMsg(t, retry) { $('joinMsg').textContent = t; $('bJoinRetry').hidden = !retry; }
const hasTurn = ice => ice.some(s => [].concat(s.urls || []).some(u => /^turns?:/.test(u)));
async function joinRoom(code, again, relay) {
  netClose();
  const tok = NET.tok;
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) { joinMsg('El código tiene 4 letras o números.'); return; }
  NET.code = code; NET.lastJoin = code;
  joinMsg(relay ? 'La conexión directa no funcionó (pasa mucho en el mismo wifi). Probando por otra ruta…' : again ? 'Buscando la sala otra vez…' : 'Conectando…');
  const ice = await iceServers();
  if (tok !== NET.tok) return;
  let p;
  try { p = newPeer(null, ice, relay); } catch (e) { joinMsg(onlineUnavailable()); return; }
  NET.peer = p;
  const fail = (t) => { if (tok !== NET.tok) return; netClose(); joinMsg(t, true); };
  // si la ruta directa no abre (mismo wifi con aislamiento de clientes, router sin "hairpin", nombres .local),
  // se repite una sola vez forzando el servidor TURN, que queda fuera de la casa y retransmite la partida
  const direct = (t) => { if (tok !== NET.tok) return; if (!relay && hasTurn(ice)) { netClose(); joinRoom(code, true, true); } else fail(t); };
  NET.timer = setTimeout(() => fail('La conexión tarda demasiado. Revisa que el anfitrión tenga la sala abierta en su pantalla y toca Reintentar. Si sigue igual, que uno de los dos use datos móviles.'), 25000);
  p.on('open', () => {
    if (tok !== NET.tok) return;
    if (!relay) joinMsg('Conectando con la sala…');
    const c = p.connect(roomId(code), { reliable: true });
    NET.host = c;
    NET.rt = setTimeout(() => { if (!c.open) direct(P2P_FAIL); }, relay ? 20000 : (CFG.relayAfterMs || 9000));
    c.on('open', () => { if (tok !== NET.tok) return; clearTimeout(NET.timer); clearTimeout(NET.rt); c.send({ t: 'join', name: myName(), ch: myCh }); });
    c.on('iceStateChanged', s => { if (s === 'failed' && tok === NET.tok && !c.open) direct(P2P_FAIL); });
    c.on('error', () => {});
    c.on('data', guestData);
    c.on('close', () => {
      if (NET.host !== c) return;
      NET.host = null;
      if (S.mode === 'guest' || screenNow === 'lobby') { leaveToMenu(); toast('La sala se cerró o se perdió la conexión'); }
    });
  });
  p.on('error', err => {
    if (tok !== NET.tok) return;
    const t = err && err.type;
    // la sala puede estar reconectándose (el anfitrión cambió de app): se busca una vez más
    if (t === 'peer-unavailable') { if (!again) { clearTimeout(NET.timer); NET.timer = setTimeout(() => { if (tok === NET.tok) joinRoom(code, true); }, 3000); joinMsg('Buscando la sala…'); return; }
      fail(`No encontré la sala ${code}. Revisa el código y que el anfitrión tenga la sala abierta en su pantalla.`); return; }
    if (NET.host && NET.host.open && t !== 'browser-incompatible') return; // ya estás dentro: el aviso al servidor de salas no hace falta
    if (t === 'webrtc') { direct(P2P_FAIL); return; }
    fail(netErr(err));
  });
}
function guestData(d) {
  if (!d || typeof d !== 'object') return;
  switch (d.t) {
    case 'welcome': NET.mySlot = d.slot; NET.code = d.code; showScreen('lobby'); lobbyMsg('Estás dentro. Elige tu personaje y espera a que el anfitrión empiece.'); break;
    case 'full': joinMsg('La sala está llena.'); break;
    case 'busy': joinMsg('Esa sala ya está en plena pelea. Espera a que termine y toca Reintentar.', true); break;
    case 'lobby':
      NET.lastLobby = d;
      if (d.sg !== undefined) { stageSel = clamp(d.sg | 0, 0, STAGES.length - 1); if (S.mode !== 'guest' || S.phase === 'menu') setStage(stageSel); }
      if (S.mode === 'guest' && S.phase !== 'menu') { leaveMatchView(); showScreen('lobby'); }
      if (screenNow === 'lobby') renderLobby(d);
      break;
    case 'start': {
      const roster = d.roster.map((r, i) => ({ ch: clamp(r.ch | 0, 0, CH.length - 1), name: String(r.name || '').slice(0, 14), ctrl: i === d.you ? 'solo' : 'remote' }));
      startMatch(roster, 'guest', d.you, d.sg | 0); guestObjs = []; break;
    }
    case 's': applySnap(d); break;
  }
}
function snap() {
  return {
    t: 's', ph: S.phase, pt: r2(S.pt), w: S.winner,
    f: S.F.map(f => [r2(f.x), r2(f.z), r2(f.ry), Math.ceil(f.hp), f.st, r2(f.stT),
      (f.blk ? 1 : 0) | (f.armT > 0 ? 2 : 0) | (f.hasT > 0 ? 4 : 0) | (f.ragT > 0 ? 8 : 0) | (f.slow > 0 ? 16 : 0) | (f.stun > 0 ? 32 : 0) | (f.dead ? 64 : 0) | (f.spinT > 0 ? 128 : 0) | (f.broke ? 256 : 0) | (f.flash > 0 ? 512 : 0),
      r2(f.cds[0]), r2(f.cds[1]), r2(f.cds[2]), f.combo, f.cur ? f.c.ab.indexOf(f.cur) : -1]),
    o: S.objs.map(o => [o.id, o.ty, r2(o.x), r2(o.z), o.r, o.col, r2(o.t || 0)]),
    e: S.netEv.splice(0)
  };
}
function applySnap(d) {
  if (S.mode !== 'guest') return;
  const prevPh = S.phase;
  S.phase = d.ph; S.pt = d.pt; S.winner = d.w;
  if (prevPh === 'over' && d.ph !== 'over') S.endShown = false;
  d.f.forEach((a, i) => {
    const f = S.F[i]; if (!f) return;
    f.tx = a[0]; f.tz = a[1]; f.tr = a[2]; f.hp = a[3];
    if (f.st !== a[4]) { f.st = a[4]; f.stT = a[5]; }
    else if (Math.abs(f.stT - a[5]) > .12) f.stT = a[5];
    const fl = a[6];
    f.blk = !!(fl & 1); f.armT = fl & 2 ? 1 : 0; f.hasT = fl & 4 ? 1 : 0; f.ragT = fl & 8 ? 1 : 0; f.slow = fl & 16 ? 1 : 0; f.stun = fl & 32 ? 1 : 0;
    f.dead = !!(fl & 64); f.spinT = fl & 128 ? 1 : 0; f.broke = !!(fl & 256); if (fl & 512) f.flash = .12;
    f.cds = [a[7], a[8], a[9]]; f.combo = a[10]; f.cur = a[11] >= 0 ? f.c.ab[a[11]] : null;
  });
  guestObjs = d.o.map(a => ({ id: a[0], ty: a[1], x: a[2], z: a[3], r: a[4], col: a[5], t: a[6] }));
  for (const e of d.e || []) S.ev.push(e);
}
function guestTick(dt) {
  gatherLocal();
  const k = 1 - Math.exp(-18 * dt);
  for (const f of S.F) {
    f.stT += dt; f.flash -= dt;
    if (Math.hypot(f.tx - f.x, f.tz - f.z) > 4) { f.x = f.tx; f.z = f.tz; }
    f.x = lerp(f.x, f.tx, k); f.z = lerp(f.z, f.tz, k); f.ry = angLerp(f.ry, f.tr, k);
  }
  for (const o of guestObjs) if (o.ty === 't') o.t -= dt;
}
function netTick() {
  if (S.mode === 'host' && S.phase !== 'menu' && NET.conns.length) {
    const s = snap();
    for (const c of NET.conns) try { c.send(s); } catch (e) {}
  } else if (S.mode === 'guest' && NET.host && S.F[S.me]) {
    const i = S.F[S.me].inp;
    try { NET.host.send({ t: 'in', mx: r2(i.mx), mz: r2(i.mz), b: i.blk ? 1 : 0, c: i.c }); } catch (e) {}
  }
}

/* ------------------------------------------------------------------ pantallas */
let screenNow = 'menu';
function showScreen(id) {
  screenNow = id;
  for (const s of document.querySelectorAll('.screen')) if (s.id !== 'fsGate' && s.id !== 'ask') s.hidden = s.id !== id;
  document.body.classList.toggle('fight', !id);
  if (id) { $('hud').hidden = true; $('touch').hidden = true; $('keys').hidden = true; }
}
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 3500); }
let myCh = 0;
try { myCh = clamp(+localStorage.getItem('dn-ch') || 0, 0, CH.length - 1); $('name').value = localStorage.getItem('dn-name') || ''; } catch (e) {}
function myName() { const v = $('name').value.trim().slice(0, 14); return v || 'Jugador'; }
$('name').addEventListener('change', () => { try { localStorage.setItem('dn-name', $('name').value.trim()); } catch (e) {} });

function leaveMatchView() { clearMatch(); S.phase = 'menu'; $('hud').hidden = true; $('touch').hidden = true; $('keys').hidden = true; $('announce').textContent = ''; }
function leaveToMenu() { leaveMatchView(); S.mode = null; netClose(); showScreen('menu'); }

// ---- selección de personaje
let thumbs = null;
function makeThumbs() {
  if (thumbs) return thumbs;
  thumbs = [];
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(160, 160);
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xc8c0ff, 0x402030, 1)); const dl = new THREE.DirectionalLight(0xffe0c0, 1); dl.position.set(3, 5, 6); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(32, 1, .1, 50);
    for (const c of CH) {
      const v = buildModel(c); v.root.rotation.y = .5; v.arms[0].sh.rotation.x = v.arms[1].sh.rotation.x = -.7; v.arms[0].el.rotation.x = v.arms[1].el.rotation.x = -1.2;
      sc.add(v.root); const h = 2.7 * c.sz; cam.position.set(0, h * .62, 6.4 * Math.max(1, c.sz * .95)); cam.lookAt(0, h * .5, 0);
      r.render(sc, cam); thumbs.push(r.domElement.toDataURL()); sc.remove(v.root);
    }
    r.dispose(); try { r.forceContextLoss(); } catch (e) {}
  } catch (e) { thumbs = CH.map(() => ''); }
  return thumbs;
}
let selCb = null, selCur = 0;
function openSelect(title, cur, cb) {
  selCb = cb; selCur = cur;
  $('selTitle').textContent = title;
  const th = makeThumbs().map((t, i) => CH[i].img || t);
  $('grid').innerHTML = CH.map((c, i) => `<button class="ch" data-i="${i}" style="--c:${hex(c.col)}"><img alt="" src="${th[i]}"><b>${esc(c.n)}</b><span>${esc(c.role)}</span></button>`).join('');
  showScreen('select'); selShow(cur);
}
const stat = (l, v) => `<div class="st"><span>${l}</span><div><i style="width:${Math.round(clamp(v, .05, 1) * 100)}%"></i></div></div>`;
function selShow(i) {
  selCur = i; const c = CH[i];
  for (const b of document.querySelectorAll('#grid .ch')) b.classList.toggle('sel', +b.dataset.i === i);
  $('det').style.setProperty('--c', hex(c.col));
  const dmgScore = (c.dmg / c.acd) / (14 / .5);
  $('det').innerHTML = `<div class="dh"><img alt="" src="${c.img || thumbs[i]}"><div><h3>${esc(c.n)}</h3><p>${esc(c.role)}</p></div></div>` +
    stat('Vida', c.hp / 165) + stat('Daño', dmgScore) + stat('Velocidad', c.spd / 7.6) + stat('Alcance', c.rng / 3.3) +
    [['Fortalezas', c.pro], ['Debilidades', c.con]].map(([l, v]) => `<p class="pc"><b>${l}:</b> ${[].concat(v).map(esc).join('<br>')}</p>`).join('') +
    `<ul>${c.ab.map(a => `<li><b>${esc(a.n)}</b> <small>${a.cd} s</small><br>${esc(abDesc(a))}</li>`).join('')}</ul>`;
  $('pick').textContent = 'Elegir a ' + c.n;
}
$('grid').addEventListener('click', e => { const b = e.target.closest('.ch'); if (b) selShow(+b.dataset.i); });
$('pick').addEventListener('click', () => { const cb = selCb; selCb = null; cb && cb(selCur); });
$('rand').addEventListener('click', () => selShow(Math.random() * CH.length | 0));
$('selBack').addEventListener('click', () => { const cb = selCb; selCb = null; cb && cb(null); });

// ---- menú principal
const seg = (id, cb) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; for (const x of $(id).children) x.classList.toggle('on', x === b); cb && cb(+b.dataset.v); });
let localHumans = 1, localTotal = 2, onlineMax = 2;
seg('lhum', v => { localHumans = v; if (localTotal < v) { localTotal = v; for (const x of $('ltot').children) x.classList.toggle('on', +x.dataset.v === v); } });
seg('ltot', v => { localTotal = Math.max(v, localHumans); });
seg('omax', v => { onlineMax = v; });
// ---- escenario
function markStage() { for (const id of ['lstg', 'ostg']) for (const b of $(id).children) b.classList.toggle('on', +b.dataset.v === stageSel); }
function pickStage(v) { stageSel = clamp(v | 0, 0, STAGES.length - 1); try { localStorage.setItem('dn-stg', stageSel); } catch (e) {} setStage(stageSel); markStage(); }
for (const id of ['lstg', 'ostg']) $(id).innerHTML = STAGES.map((s, i) => `<button data-v="${i}">${esc(s.n)}</button>`).join('');
markStage();
seg('lstg', pickStage);
seg('ostg', v => { pickStage(v); if (NET.isHost) broadcastLobby(); });
$('bLocal').addEventListener('click', () => { audioOn(); showScreen('local'); });
$('bCreate').addEventListener('click', () => { audioOn(); showScreen('create'); });
$('bJoin').addEventListener('click', () => { audioOn(); showScreen('join'); joinMsg(''); $('code').focus(); });
for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', () => { netClose(); showScreen('menu'); });
$('bLocalGo').addEventListener('click', () => {
  const picks = [];
  const next = () => {
    if (picks.length < localHumans) {
      const who = localHumans > 1 ? `Jugador ${picks.length + 1}, elige tu personaje` : 'Elige tu personaje';
      openSelect(who, picks.length === 0 ? myCh : (myCh + 1) % CH.length, ch => {
        if (ch === null) { showScreen('local'); return; }
        if (picks.length === 0) { myCh = ch; try { localStorage.setItem('dn-ch', ch); } catch (e) {} }
        picks.push(ch); next();
      });
      return;
    }
    const roster = [];
    for (let i = 0; i < localTotal; i++) {
      if (i < localHumans) roster.push({ ch: picks[i], name: localHumans > 1 ? 'Jugador ' + (i + 1) : myName(), ctrl: localHumans > 1 ? (i === 0 ? 'p1' : 'p2') : 'solo' });
      else { let ch; do ch = Math.random() * CH.length | 0; while (roster.some(r => r.ch === ch)); roster.push({ ch, name: 'CPU ' + (i + 1 - localHumans), ctrl: 'ai' }); }
    }
    S.lastLocal = roster;
    startMatch(roster, 'local', localHumans === 1 ? 0 : -1, stageSel);
  };
  next();
});
$('bCreateGo').addEventListener('click', () => hostRoom(onlineMax));
$('bJoinGo').addEventListener('click', () => joinRoom($('code').value));
$('bJoinRetry').addEventListener('click', () => joinRoom(NET.lastJoin || $('code').value));
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('code').value); });
$('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase(); });

// ---- sala
function lobbyMsg(t) { $('lobbyMsg').textContent = t; }
function renderLobby(st) {
  st = st || (NET.isHost ? lobbyState() : NET.lastLobby);
  if (!st) return;
  $('lcode').textContent = NET.isHost && !NET.everOpen ? '····' : (st.code || NET.code);
  const mine = NET.isHost ? 0 : NET.mySlot;
  $('slots').innerHTML = st.slots.map((s, i) => {
    if (s.kind === 'empty') return `<li class="empty"><span class="n">${i + 1}</span><em>Esperando jugador…</em></li>`;
    const c = CH[s.ch] || CH[0];
    return `<li style="--c:${hex(c.col)}"><span class="n">${i + 1}</span><b></b><span class="cc">${esc(c.n)} · ${esc(c.role)}</span>${i === mine ? '<span class="you">Tú</span>' : ''}${s.kind === 'host' ? '<span class="you">Anfitrión</span>' : ''}</li>`;
  }).join('');
  [...$('slots').querySelectorAll('li b')].forEach((b, k) => { const s = st.slots.filter(x => x.kind !== 'empty')[k]; b.textContent = s.name; });
  const filled = st.slots.filter(s => s.kind !== 'empty').length;
  $('ostg').hidden = !NET.isHost; $('stgName').hidden = NET.isHost;
  $('stgName').textContent = 'Escenario: ' + (STAGES[st.sg | 0] || STAGES[0]).n;
  if (NET.isHost) markStage();
  $('bStart').hidden = !NET.isHost; $('bStartCpu').hidden = !NET.isHost || filled === st.max;
  $('bStart').disabled = filled < st.max;
  $('bStart').textContent = filled < st.max ? `Faltan ${st.max - filled} jugador${st.max - filled > 1 ? 'es' : ''}` : 'Empezar la pelea';
}
$('bPick').addEventListener('click', () => {
  openSelect('Elige tu personaje', myCh, ch => {
    showScreen('lobby');
    if (ch !== null) {
      myCh = ch; try { localStorage.setItem('dn-ch', ch); } catch (e) {}
      if (NET.isHost) { NET.slots[0].ch = ch; NET.slots[0].name = myName(); broadcastLobby(); }
      else if (NET.host) NET.host.send({ t: 'pick', ch });
    }
    renderLobby();
  });
});
$('bStart').addEventListener('click', () => hostStart(false));
$('bStartCpu').addEventListener('click', () => hostStart(true));
$('bLeave').addEventListener('click', leaveToMenu);
$('bCopy').addEventListener('click', async () => { if (!NET.everOpen) { toast('Espera un momento: la sala aún se está creando'); return; } try { await navigator.clipboard.writeText(NET.code); toast('Código copiado'); } catch (e) { toast('Código: ' + NET.code); } });

// ---- fin de la pelea
function showEnd() {
  S.endShown = true;
  const w = S.F[S.winner];
  $('endT').textContent = w ? (w.slot === S.me ? '¡Ganaste!' : `¡Gana ${w.name}!`) : 'Empate';
  $('endS').textContent = w ? `${w.c.n} quedó en pie.` : 'Nadie quedó en pie.';
  const order = S.F.slice().sort((a, b) => (a.dead ? a.place : 1) - (b.dead ? b.place : 1));
  $('rank').innerHTML = order.map((f, k) => `<li style="--c:${hex(f.c.col)}"><span class="n">${k + 1}</span><b></b><span class="cc">${esc(f.c.n)}</span></li>`).join('');
  [...$('rank').querySelectorAll('b')].forEach((b, k) => b.textContent = order[k].name);
  const guest = S.mode === 'guest';
  $('bAgain').hidden = guest; $('bToLobby').hidden = S.mode !== 'host';
  $('endWait').hidden = !guest;
  $('end').hidden = false; screenNow = 'end';
}
$('bAgain').addEventListener('click', () => {
  $('end').hidden = true;
  if (S.mode === 'host') {
    const roster = NET.roster.map((r, i) => (NET.slots[i] && NET.slots[i].kind === 'net') ? r : (r.ctrl === 'net' ? Object.assign({}, r, { ctrl: 'ai' }) : r));
    NET.roster = roster;
    const pub = roster.map(r => ({ ch: r.ch, name: r.name }));
    NET.slots.forEach((s, i) => { if (s.kind === 'net') try { s.conn.send({ t: 'start', roster: pub, you: i, sg: stageSel }); } catch (e) {} });
    startMatch(roster, 'host', 0, stageSel);
  } else startMatch(S.lastLocal, 'local', S.me, stageSel);
});
$('bToLobby').addEventListener('click', () => { $('end').hidden = true; leaveMatchView(); S.mode = null; showScreen('lobby'); broadcastLobby(); lobbyMsg('Pueden cambiar de personaje antes de la próxima pelea.'); });
$('bEndMenu').addEventListener('click', () => { $('end').hidden = true; leaveToMenu(); });
$('bQuit').addEventListener('click', () => { if (S.mode === 'local' || confirmQuit()) leaveToMenu(); });
function confirmQuit() { return true; }

// ---- instalación (PWA)
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('bInstall').hidden = false; });
$('bInstall').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) {} deferred = null; $('bInstall').hidden = true; });
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) $('iosHint').hidden = false;
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !QS.has('prueba')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
loadGlbModels();
window.__duelo = { GLB, buildModel, S, CH, NET, STAGES, setStage, pickStage, stage: () => curStage, startMatch, simStep, hostRoom, joinRoom, hostStart, KC, touch, loop: t => loop(t) };
showScreen('menu');

/* ------------------------------------------------------------------ pantalla completa y salida segura */
const DE = document.documentElement || {};
const fsCan = !!(DE.requestFullscreen || DE.webkitRequestFullscreen);
const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const isIPhone = /iPhone|iPod/.test(navigator.userAgent);
function fsEnter() {
  try {
    const r = (DE.requestFullscreen || DE.webkitRequestFullscreen).call(DE, { navigationUI: 'hide' });
    const lock = () => { try { if (isTouch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} };
    if (r && r.then) r.then(lock, () => toast('Este navegador no dejó usar pantalla completa.')); else lock();
  } catch (e) { toast('Este navegador no dejó usar pantalla completa.'); }
}
function fsExit() {
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
  try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {}
}
function fsSync() {
  const on = fsOn();
  $('bFs').hidden = !fsCan || standalone;
  $('bFs').setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa');
  $('bFs').title = $('bFs').getAttribute('aria-label');
  $('fsIco').setAttribute('d', on ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5');
}
$('bFs').addEventListener('click', () => { fsOn() ? fsExit() : fsEnter(); });
document.addEventListener('fullscreenchange', fsSync);
document.addEventListener('webkitfullscreenchange', fsSync);
// al abrir en el navegador: pantalla de entrada con el botón grande
function fsGateDone() { $('fsGate').hidden = true; }
$('bFsGo').addEventListener('click', () => { audioOn(); fsEnter(); fsGateDone(); });
$('bFsSkip').addEventListener('click', () => { audioOn(); fsGateDone(); });
if (!standalone && !QS.has('nofs') && (fsCan || isIPhone)) {
  if (!fsCan) { $('bFsGo').hidden = true; $('fsIos').hidden = false; $('fsTxt').hidden = true; $('bFsSkip').textContent = 'Jugar así'; $('bFsSkip').className = 'big pri'; }
  $('fsGate').hidden = false;
}
fsSync();

// pregunta antes de salir
let askCb = null;
function ask(t, s, yes, cb) { $('askT').textContent = t; $('askS').textContent = s; $('askYes').textContent = yes; askCb = cb; $('ask').hidden = false; }
$('askNo').addEventListener('click', () => { $('ask').hidden = true; askCb = null; });
$('askYes').addEventListener('click', () => { $('ask').hidden = true; const cb = askCb; askCb = null; cb && cb(); });
const inGame = () => S.phase !== 'menu' || screenNow === 'lobby' || S.mode === 'host' || S.mode === 'guest';
// el botón atrás del celular no saca del juego: vuelve a la pantalla anterior o pregunta
// (la marca en el historial se pone tras un toque, porque Chrome ignora las que se ponen sin tocar)
let trapOn = false, leaving = false;
function trap() { if (trapOn || leaving) return; try { history.pushState({ dn: 1 }, ''); trapOn = true; } catch (e) {} }
addEventListener('pointerdown', trap, true);
addEventListener('keydown', trap, true);
addEventListener('popstate', () => {
  if (!trapOn || leaving) return;
  trapOn = false;
  if (!$('ask').hidden) { $('ask').hidden = true; askCb = null; return; }
  if (!$('fsGate').hidden) { fsGateDone(); return; }
  if (S.phase !== 'menu' || !$('end').hidden) { ask('¿Salir de la pelea?', 'Volverás al menú principal.', 'Salir', () => { $('end').hidden = true; leaveToMenu(); }); return; }
  if (screenNow === 'lobby') { ask('¿Salir de la sala?', 'Saldrás de la sala y volverás al menú.', 'Salir', leaveToMenu); return; }
  if (screenNow === 'select') { $('selBack').click(); return; }
  if (screenNow && screenNow !== 'menu') { netClose(); showScreen('menu'); return; }
  ask('¿Salir del juego?', 'Se cerrará Duelo de Núcleos.', 'Salir', () => { leaving = true; history.go(trapOn ? -2 : -1); });
});
// aviso del navegador si intentan recargar o cerrar en plena sala o pelea
addEventListener('beforeunload', e => { if (inGame()) { e.preventDefault(); e.returnValue = ''; } });
}
