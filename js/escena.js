// =====================================================================
//  escena.js — El mundo 3D (Three.js)
//   · plano infinito con rejilla adaptable y ejes X (rojo) Y (verde) Z (azul)
//   · figuras manipulables (clic → gizmo para mover / rotar / escalar)
//   · VizArray: dibuja int[], int[][], int[][][]… y anima cada cambio
//   · geometría enlazada a arrays Java (malla, puntos, línea, superficie):
//     si el programa cambia el array, la figura cambia en el siguiente frame
// =====================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { idDe } from './interprete.js';

const PALETA = ['#e4572e', '#17a398', '#4c6fff', '#f2a541', '#d64a9b', '#3aa655', '#2fa7d8', '#8a5cf6'];
const COLORES = {
  rojo: '#e4572e', verde: '#3aa655', azul: '#4c6fff', amarillo: '#f2c14e', naranja: '#f28c28', morado: '#8a5cf6',
  violeta: '#8a5cf6', rosa: '#e86fae', cian: '#2fc1d8', turquesa: '#17a398', blanco: '#f4f4f0', negro: '#1b1d20',
  gris: '#8b9096', marron: '#8d5b3b', 'marrón': '#8d5b3b', dorado: '#d4a017',
};
const EJE = { x: '#e03c4f', y: '#3aa655', z: '#3d7bf0' };
const RAMPA = ['#3b6fd6', '#17a398', '#9cc95a', '#f2c14e', '#e4572e'].map(c => new THREE.Color(c));
const TMP_M = new THREE.Matrix4(), TMP_C = new THREE.Color(), TMP_V = new THREE.Vector3();
const GEO_BARRA = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const GEO_CUBO = new THREE.BoxGeometry(1, 1, 1);
const BORDE_BARRA = new THREE.EdgesGeometry(GEO_BARRA);
const BORDE_CUBO = new THREE.EdgesGeometry(GEO_CUBO);

function rampa(t, out) {
  t = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0.5));
  const x = t * (RAMPA.length - 1);
  const i = Math.min(RAMPA.length - 2, Math.floor(x));
  return out.copy(RAMPA[i]).lerp(RAMPA[i + 1], x - i);
}
function pasoBonito(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / e;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e;
}
const fmtEje = v => String(+v.toFixed(6));
const dimsDe = a => ((a.jt || '').match(/\[\]/g) || []).length || (Array.isArray(a[0]) ? (Array.isArray(a[0][0]) ? 3 : 2) : 1);
const baseDe = a => (a.jt || 'double[]').replace(/\[\]/g, '');

function textoCelda(v, base) {
  if (v === null || v === undefined) return 'null';
  switch (base) {
    case 'double': case 'float': return Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(2));
    case 'char': return v === 0 ? '·' : String.fromCharCode(v);
    case 'String': return v.length > 5 ? v.slice(0, 4) + '…' : v;
    case 'boolean': return v ? 'true' : 'false';
    default: return String(v);
  }
}
export function textoJava(v, base) {
  if (v === null || v === undefined) return 'null';
  if (base === 'char') return `'${String.fromCharCode(v)}'`;
  if (base === 'String') return `"${v}"`;
  if (base === 'double' || base === 'float') return Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(6));
  return String(v);
}
function tamTexto(a) {
  const base = baseDe(a), d = dimsDe(a);
  const dims = [];
  let x = a;
  for (let k = 0; k < d; k++) {
    if (!Array.isArray(x)) { dims.push(''); continue; }
    dims.push(x.length);
    x = x.find(r => r != null);
    if (k < d - 1 && x === undefined) { for (let q = k + 1; q < d; q++) dims.push(''); break; }
  }
  // Si las filas tienen tamaños distintos se indica con []
  if (d >= 2 && Array.isArray(a) && a.some(r => r == null || r.length !== (a.find(q => q != null) || []).length)) dims[1] = '';
  return base + dims.map(n => `[${n}]`).join('');
}

// ===================================================================
export class Mundo {
  constructor(el, overlay) {
    this.el = el;
    this.over = overlay;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.prepend(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 40000);
    this.camera.position.set(9, 7.5, 12);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.09;
    this.orbit.target.set(0, 0.5, 0);
    this.orbit.maxDistance = 4000;
    this.orbit.minDistance = 0.4;

    this.col = {};
    this.colC = { cero: new THREE.Color(), vivo: new THREE.Color(), ficha: new THREE.Color(), flash: new THREE.Color('#ffffff') };
    this.texCache = new Map();
    this.figs = new Map();
    this.vizs = [];
    this.nid = 1;
    this.autoX = 0;
    this.sel = null;
    this.onSeleccion = null;
    this.onAviso = null;
    this.camAnim = null;
    this.camaraUsada = false;
    this.permitirCamara = true;
    this.lineMats = [];

    this.luces();
    this.crearRejilla();
    this.crearEjes();
    this.etq = new THREE.Group();
    this.scene.add(this.etq);
    this.etqClave = '';

    this.user = new THREE.Group();
    this.scene.add(this.user);

    this.tc = new TransformControls(this.camera, this.renderer.domElement);
    // con el dedo, flechas del gizmo más grandes para poder atinarles
    this.tc.setSize(matchMedia('(pointer: coarse)').matches ? 1.3 : 0.85);
    this.tc.addEventListener('dragging-changed', ev => { this.orbit.enabled = !ev.value; });
    this.tc.addEventListener('mouseDown', () => {
      const o = this.tc.object;
      if (o && !o.matrixAutoUpdate) { o.matrix.decompose(o.position, o.quaternion, o.scale); o.matrixAutoUpdate = true; }
      const f = this.figs.get(this.sel);
      if (f) f.manual = true;
    });
    this.scene.add(this.tc);

    // Medidas de la figura seleccionada (líneas discontinuas hasta los ejes)
    this.medGeo = new THREE.BufferGeometry();
    this.medGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
    this.medMat = new THREE.LineDashedMaterial({ color: 0x888888, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.9 });
    this.med = new THREE.LineSegments(this.medGeo, this.medMat);
    this.med.visible = false;
    this.med.frustumCulled = false;
    this.scene.add(this.med);
    this.medEtq = ['x', 'y', 'z'].map(k => {
      const d = document.createElement('div');
      d.className = 'medida m' + k;
      d.hidden = true;
      overlay.appendChild(d);
      return d;
    });
    this.tip = document.createElement('div');
    this.tip.className = 'tip';
    this.tip.hidden = true;
    overlay.appendChild(this.tip);

    this.ray = new THREE.Raycaster();
    this.eventos();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.refrescarTextos());
  }

  // ------------------------------------------------------------ base
  luces() {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8170, 1.15);
    this.scene.add(this.hemi);
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    const c = sol.shadow.camera;
    c.left = c.bottom = -22; c.right = c.top = 22; c.near = 0.5; c.far = 120;
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.02;
    this.sol = sol;
    this.scene.add(sol, sol.target);
    this.sombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16, depthWrite: false }));
    this.sombra.receiveShadow = true;
    this.sombra.scale.set(200, 1, 200);
    this.sombra.position.y = -0.002;
    this.scene.add(this.sombra);
  }
  crearRejilla() {
    const u = {
      uMenor: { value: new THREE.Color() }, uMayor: { value: new THREE.Color() },
      uPaso: { value: 1 }, uMezcla: { value: 0 }, uCam: { value: new THREE.Vector3() }, uDist: { value: 80 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vP;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uMenor; uniform vec3 uMayor; uniform float uPaso; uniform float uMezcla; uniform vec3 uCam; uniform float uDist;
        varying vec3 vP;
        float linea(vec2 p, float s){ vec2 c = p / s; vec2 d = fwidth(c); vec2 g = abs(fract(c - 0.5) - 0.5) / max(d, vec2(1e-5)); return 1.0 - min(min(g.x, g.y), 1.0); }
        void main(){
          float g0 = linea(vP.xz, uPaso) * (1.0 - uMezcla) * 0.42;
          float g1 = linea(vP.xz, uPaso * 10.0) * (0.85 - 0.43 * uMezcla);
          float g2 = linea(vP.xz, uPaso * 100.0) * 0.85;
          float g = max(g0, max(g1, g2));
          float f = 1.0 - smoothstep(uDist * 0.25, uDist, length(vP.xz - uCam.xz));
          vec3 col = mix(uMenor, uMayor, step(g0 + 0.001, max(g1, g2)));
          gl_FragColor = vec4(col, g * f);
          if (gl_FragColor.a < 0.004) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.rejilla = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    this.rejilla.renderOrder = -1;
    this.rejilla.frustumCulled = false;
    this.scene.add(this.rejilla);
  }
  crearEjes() {
    this.ejes = new THREE.Group();
    const L = 20000;
    for (const [k, dir] of [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]) {
      for (const signo of [1, -1]) {
        const g = new LineGeometry();
        g.setPositions([0, 0, 0, dir[0] * L * signo, dir[1] * L * signo, dir[2] * L * signo]);
        const m = new LineMaterial({
          color: new THREE.Color(EJE[k]).getHex(), linewidth: signo > 0 ? 2.4 : 1.4,
          dashed: signo < 0, dashSize: 0.3, gapSize: 0.22, transparent: true, opacity: signo > 0 ? 0.95 : 0.55,
        });
        this.lineMats.push(m);
        const l = new Line2(g, m);
        if (signo < 0) l.computeLineDistances();
        l.frustumCulled = false;
        this.ejes.add(l);
      }
    }
    this.scene.add(this.ejes);
  }
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const m of this.lineMats) m.resolution.set(w, h);
    this.W = w; this.H = h;
  }

  /** Colores del tema (leídos del CSS por app.js). */
  tema(c) {
    this.col = c;
    this.renderer.setClearColor(c.vp);
    const u = this.rejilla.material.uniforms;
    u.uMenor.value.set(c.grid1);
    u.uMayor.value.set(c.grid2);
    this.colC.cero.set(c.cero);
    this.colC.vivo.set(c.acc);
    this.colC.ficha.set(c.ficha);
    this.medMat.color.set(c.mute);
    this.hemi.groundColor.set(c.oscuro ? 0x2a2622 : 0x8a8170);
    this.hemi.intensity = c.oscuro ? 0.9 : 1.15;
    this.sombra.material.opacity = c.oscuro ? 0.3 : 0.16;
    for (const f of this.figs.values()) if (f.borde) f.borde.material.color.set(c.ink);
    this.refrescarTextos();
  }
  refrescarTextos() {
    for (const t of this.texCache.values()) t.dispose();
    this.texCache.clear();
    this.etqClave = '';
    for (const v of this.vizs) v.sig = null;
    for (const f of this.figs.values()) if (f.tipo === 'texto') this.cambiarTexto(f.id, f.texto);
  }

  // ---------------------------------------------------------- textos
  tex(texto, color, fondo, peso = 600) {
    const key = texto + '|' + color + '|' + (fondo || '') + '|' + peso;
    let t = this.texCache.get(key);
    if (t) return t;
    if (this.texCache.size > 2500) { for (const x of this.texCache.values()) x.dispose(); this.texCache.clear(); }
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const fs = 56;
    const font = `${peso} ${fs}px Archivo, "Segoe UI", system-ui, sans-serif`;
    ctx.font = font;
    const pad = fondo ? 30 : 8;
    const w = Math.max(16, Math.ceil(ctx.measureText(texto || ' ').width) + pad);
    c.width = w;
    c.height = fs + (fondo ? 26 : 14);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (fondo) {
      ctx.fillStyle = fondo;
      const r = c.height / 2;
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, c.height, r); ctx.arcTo(w, c.height, 0, c.height, r);
      ctx.arcTo(0, c.height, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.fillText(texto, w / 2, c.height / 2 + 2);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData.asp = w / c.height;
    this.texCache.set(key, t);
    return t;
  }
  sprite(texto, { color, tam = 0.34, fondo = null, peso = 600, encima = false } = {}) {
    const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: !encima });
    const s = new THREE.Sprite(mat);
    s.userData.tam = tam;
    if (encima) s.renderOrder = 20;
    this.ponerTexto(s, texto, { color, fondo, peso });
    return s;
  }
  ponerTexto(s, texto, { color, fondo = null, peso = 600 } = {}) {
    const t = this.tex(texto, color || this.col.ink, fondo, peso);
    s.material.map = t;
    s.material.needsUpdate = true;
    s.scale.set(s.userData.tam * t.userData.asp, s.userData.tam, 1);
  }
  etiquetasEjes(d) {
    const paso = pasoBonito(d / 7);
    const t = this.orbit.target;
    const al = [Math.abs(t.x) + d * 1.5, Math.abs(t.y) + d * 1.2, Math.abs(t.z) + d * 1.5].map(a => Math.min(a, paso * 40));
    const clave = paso + '|' + al.map(a => Math.ceil(a / paso)).join(',');
    if (clave === this.etqClave) return;
    this.etqClave = clave;
    for (const s of this.etq.children) s.material.dispose();
    this.etq.clear();
    const h = paso * 0.3;
    const mute = this.col.mute;
    const add = (txt, x, y, z, opt) => { const s = this.sprite(txt, { tam: h, color: mute, ...opt }); s.position.set(x, y, z); this.etq.add(s); };
    for (let v = paso; v <= al[0]; v += paso) { add(fmtEje(v), v, 0, h * 1.2); add(fmtEje(-v), -v, 0, h * 1.2); }
    for (let v = paso; v <= al[2]; v += paso) { add(fmtEje(v), h * 1.4, 0, v); add(fmtEje(-v), h * 1.4, 0, -v); }
    for (let v = paso; v <= al[1]; v += paso) { add(fmtEje(v), -h * 1.4, v, 0); add(fmtEje(-v), -h * 1.4, -v, 0); }
    add('0', -h * 0.9, 0, h * 0.9);
    const nombre = (k, x, y, z) => add(k.toUpperCase(), x, y, z, { color: EJE[k], tam: h * 1.6, peso: 800, encima: true });
    nombre('x', Math.ceil(al[0] / paso) * paso + paso * 0.7, 0, 0);
    nombre('y', 0, Math.ceil(al[1] / paso) * paso + paso * 0.7, 0);
    nombre('z', 0, 0, Math.ceil(al[2] / paso) * paso + paso * 0.7);
  }

  // --------------------------------------------------------- eventos
  eventos() {
    const dom = this.renderer.domElement;
    // Un toque/clic sin apenas movimiento selecciona. Si se pone un segundo dedo
    // (pellizco para hacer zoom) ya no es un toque.
    const activos = new Set();
    dom.addEventListener('pointerdown', e => {
      activos.add(e.pointerId);
      this.pd = activos.size === 1 ? { x: e.clientX, y: e.clientY } : null;
    });
    dom.addEventListener('pointerup', e => {
      activos.delete(e.pointerId);
      if (!this.pd) return;
      const mov = Math.hypot(e.clientX - this.pd.x, e.clientY - this.pd.y);
      this.pd = null;
      const tol = e.pointerType === 'touch' ? 12 : 5;   // el dedo tiembla más que el ratón
      if (mov < tol && !this.tc.dragging && this.tc.axis === null && e.button === 0) this.clic(e);
    });
    dom.addEventListener('pointercancel', e => { activos.delete(e.pointerId); this.pd = null; });
    dom.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;   // sin ratón no hay «pasar por encima»
      this.raton = e; this.hoverPend = true;
    });
    dom.addEventListener('pointerleave', () => { this.raton = null; this.tip.hidden = true; });
  }
  ndc(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  clic(e) {
    this.ray.setFromCamera(this.ndc(e), this.camera);
    const picks = [];
    for (const f of this.figs.values()) if (f.obj.visible) for (const p of f.picks) picks.push(p);
    const hit = this.ray.intersectObjects(picks, false)[0];
    this.seleccionar(hit ? hit.object.userData.fid : null);
  }
  seleccionar(id) {
    const f = id != null ? this.figs.get(id) : null;
    this.sel = f ? id : null;
    if (f && f.tipo !== 'puntos' && f.tipo !== 'linea') this.tc.attach(f.obj); else this.tc.detach();
    if (f && f.tipo === 'texto') this.tc.setMode('translate');
    if (this.onSeleccion) this.onSeleccion(this.sel);
  }
  modoGizmo(m) { if (this.tc.object) this.tc.setMode(m); }
  hover() {
    this.hoverPend = false;
    const e = this.raton;
    if (!e || this.tc.dragging || !this.vizs.length) { this.tip.hidden = true; return; }
    this.ray.setFromCamera(this.ndc(e), this.camera);
    const objs = this.vizs.map(v => v.inst).filter(Boolean);
    const hit = this.ray.intersectObjects(objs, false)[0];
    if (!hit || hit.instanceId === undefined) { this.tip.hidden = true; this.renderer.domElement.style.cursor = ''; return; }
    const v = hit.object.userData.viz;
    const c = v.celdas[hit.instanceId];
    if (!c) { this.tip.hidden = true; return; }
    this.tip.textContent = `${v.nombre}${c.ruta.map(i => `[${i}]`).join('')} = ${textoJava(c.fila[c.k], v.base)}`;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.tip.style.left = (e.clientX - r.left + 14) + 'px';
    this.tip.style.top = (e.clientY - r.top + 14) + 'px';
    this.tip.hidden = false;
  }

  // --------------------------------------------------------- cámara
  vista(tipo) {
    const t = this.orbit.target.clone();
    let d = this.camera.position.distanceTo(t);
    const dir = new THREE.Vector3();
    if (tipo === 'centrar') {
      const box = this.cajaContenido();
      if (box.isEmpty()) { t.set(0, 0.5, 0); d = 16; }
      else { box.getCenter(t); d = Math.min(400, Math.max(5, box.getSize(TMP_V).length() * 1.25 / Math.min(1, this.camera.aspect))); }
      dir.copy(this.camera.position).sub(this.orbit.target).normalize();
      if (dir.y < 0.25) dir.set(0.55, 0.5, 0.7).normalize();
    } else {
      const dirs = { '3d': [0.55, 0.5, 0.7], arriba: [0, 1, 0.0005], frente: [0, 0.0005, 1], lado: [1, 0.0005, 0] };
      dir.set(...(dirs[tipo] || dirs['3d'])).normalize();
      if (tipo === 'inicio') { t.set(0, 0.5, 0); d = 16.5; }
    }
    this.animarCamara(t.clone().add(dir.multiplyScalar(d)), t);
  }
  /** Caja que ocupa lo dibujado. Las figuras que aún no tienen tamaño (una malla
   *  enlazada a un array que el programa todavía está rellenando) no cuentan. */
  cajaContenido() {
    const box = new THREE.Box3(), b = new THREE.Box3();
    // expandByObject no sirve para las barras: un InstancedMesh solo aporta su geometría unidad
    for (const v of this.vizs) v.limites(box);
    for (const f of this.figs.values()) {
      if (!f.obj.visible || f.tipo === 'texto') continue;
      if (f.link) this.sincronizar(f);   // que la geometría refleje el array tal y como está ahora
      b.makeEmpty().expandByObject(f.obj);
      if (!b.isEmpty() && b.getSize(TMP_V).length() > 0.05) box.union(b);
    }
    return box;
  }
  hayContenido() { return !this.cajaContenido().isEmpty(); }
  animarCamara(p1, t1, dur = 520) {
    this.camAnim = { p0: this.camera.position.clone(), t0: this.orbit.target.clone(), p1, t1, ini: performance.now(), dur };
  }
  camara(x, y, z, tx, ty, tz) {
    if (!this.permitirCamara) return;
    this.camaraUsada = true;
    this.animarCamara(new THREE.Vector3(x, y, z), new THREE.Vector3(tx, ty, tz), 700);
  }

  // ---------------------------------------------------------- figuras
  material(color) { return new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.06 }); }
  siguienteColor() { return PALETA[(this.nid - 1) % PALETA.length]; }
  registrar(obj, tipo, picks, extra = {}) {
    const id = this.nid++;
    obj.userData.fid = id;
    for (const p of picks) p.userData.fid = id;
    this.user.add(obj);
    const f = { id, tipo, obj, picks, rastroR: null, link: null, ...extra };
    this.figs.set(id, f);
    return id;
  }
  crear(tipo, x, y, z, p) {
    let geo;
    switch (tipo) {
      case 'cubo': geo = new THREE.BoxGeometry(p.l, p.l, p.l); break;
      case 'esfera': geo = new THREE.SphereGeometry(p.r, 40, 22); break;
      case 'cono': geo = new THREE.ConeGeometry(p.r, p.h, 48); break;
      case 'cilindro': geo = new THREE.CylinderGeometry(p.r, p.r, p.h, 48); break;
      case 'toro': geo = new THREE.TorusGeometry(p.R, p.r, 22, 72); break;
      case 'piramide': geo = new THREE.ConeGeometry(p.l * Math.SQRT1_2, p.l, 4); geo.rotateY(Math.PI / 4); break;
    }
    const color = this.siguienteColor();
    const mat = this.material(color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const borde = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), new THREE.LineBasicMaterial({ color: this.col.ink, transparent: true, opacity: 0.3 }));
    mesh.add(borde);
    mesh.position.set(x, y, z);
    return this.registrar(mesh, tipo, [mesh], { mat, borde });
  }
  crearFlecha(x1, y1, z1, x2, y2, z2) {
    const g = new THREE.Group();
    const mat = this.material(this.siguienteColor());
    const asta = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16).translate(0, 0.5, 0), mat);
    const punta = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24).translate(0, 0.5, 0), mat);
    asta.castShadow = punta.castShadow = true;
    g.add(asta, punta);
    g.position.set(x1, y1, z1);
    const id = this.registrar(g, 'flecha', [asta, punta], { mat, asta, punta });
    this.extremo(id, x2, y2, z2);
    return id;
  }
  extremo(id, x, y, z) {
    const f = this.figs.get(id);
    if (f.tipo !== 'flecha') return;
    const o = f.obj.position;
    const dir = new THREE.Vector3(x - o.x, y - o.y, z - o.z);
    const L = dir.length();
    const hl = Math.min(0.32, L * 0.35), hr = Math.max(0.05, hl * 0.42), r = hr * 0.38;
    f.asta.scale.set(r, Math.max(L - hl, 0.0001), r);
    f.punta.scale.set(hr, hl, hr);
    f.punta.position.y = Math.max(L - hl, 0);
    if (L > 1e-9) f.obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    f.obj.visible = L > 1e-9 || f.obj.visible;
  }
  crearTexto(texto, x, y, z) {
    const s = this.sprite(texto, { tam: 0.42, color: this.col.ink, fondo: this.col.panel, encima: true });
    s.position.set(x, y, z);
    return this.registrar(s, 'texto', [s], { texto });
  }
  cambiarTexto(id, texto) {
    const f = this.figs.get(id);
    if (!f || f.tipo !== 'texto') return;
    f.texto = texto;
    this.ponerTexto(f.obj, texto, { color: this.col.ink, fondo: this.col.panel });
  }
  crearMalla(v, caras) {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.MeshStandardMaterial({ color: this.siguienteColor(), roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide, flatShading: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const alambre = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: this.col.ink, wireframe: true, transparent: true, opacity: 0.25 }));
    mesh.add(alambre);
    mesh.frustumCulled = false;
    alambre.frustumCulled = false;
    const id = this.registrar(mesh, 'malla', [mesh], { mat, link: { tipo: 'malla', v, caras, firma: '' } });
    this.sincronizar(this.figs.get(id));
    return id;
  }
  crearPuntos(p) {
    const geo = new THREE.BufferGeometry();
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(32, 32, 28, 0, Math.PI * 2); ctx.fill();
    const mat = new THREE.PointsMaterial({ color: this.siguienteColor(), size: 0.2, map: new THREE.CanvasTexture(c), alphaTest: 0.5, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    const id = this.registrar(pts, 'puntos', [], { mat, link: { tipo: 'puntos', v: p } });
    this.sincronizar(this.figs.get(id));
    return id;
  }
  crearLinea(p) {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.LineBasicMaterial({ color: this.siguienteColor() });
    const l = new THREE.Line(geo, mat);
    l.frustumCulled = false;
    const id = this.registrar(l, 'linea', [], { mat, link: { tipo: 'linea', v: p } });
    this.sincronizar(this.figs.get(id));
    return id;
  }
  crearSuperficie(h, paso) {
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const alambre = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: this.col.ink, wireframe: true, transparent: true, opacity: 0.12 }));
    mesh.add(alambre);
    mesh.frustumCulled = alambre.frustumCulled = false;
    const id = this.registrar(mesh, 'superficie', [mesh], { mat, link: { tipo: 'superficie', v: h, paso, firma: '' } });
    this.sincronizar(this.figs.get(id));
    return id;
  }
  /** Copia los valores del array Java a la geometría (cada frame). */
  sincronizar(f) {
    const L = f.link, geo = f.obj.geometry;
    if (L.tipo === 'superficie') {
      const h = L.v, filas = h.length, cols = h[0] ? h[0].length : 0, n = filas * cols;
      const firma = filas + 'x' + cols;
      if (firma !== L.firma) {
        L.firma = firma;
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        const idx = [];
        for (let i = 0; i + 1 < filas; i++) for (let j = 0; j + 1 < cols; j++) {
          const a = i * cols + j;
          idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
        }
        geo.setIndex(idx);
      }
      const pos = geo.attributes.position.array, col = geo.attributes.color.array;
      let mn = Infinity, mx = -Infinity;
      for (const r of h) if (r) for (const y of r) { if (y < mn) mn = y; if (y > mx) mx = y; }
      const ox = (cols - 1) / 2 * L.paso, oz = (filas - 1) / 2 * L.paso;
      for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) {
        const k = (i * cols + j) * 3;
        const y = h[i] ? +h[i][j] || 0 : 0;
        pos[k] = j * L.paso - ox; pos[k + 1] = y; pos[k + 2] = i * L.paso - oz;
        rampa(mx > mn ? (y - mn) / (mx - mn) : 0.5, TMP_C);
        col[k] = TMP_C.r; col[k + 1] = TMP_C.g; col[k + 2] = TMP_C.b;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geo.boundingBox = null;   // se recalcula solo si hace falta (al encuadrar)
      return;
    }
    const v = L.v, n = v.length;
    let pos = geo.getAttribute('position');
    if (!pos || pos.count !== n) { pos = new THREE.BufferAttribute(new Float32Array(Math.max(n, 1) * 3), 3); geo.setAttribute('position', pos); L.firma = ''; }
    const a = pos.array;
    for (let i = 0; i < n; i++) { const r = v[i]; a[i * 3] = r ? +r[0] || 0 : 0; a[i * 3 + 1] = r ? +r[1] || 0 : 0; a[i * 3 + 2] = r ? +r[2] || 0 : 0; }
    pos.needsUpdate = true;
    geo.setDrawRange(0, n);
    if (L.tipo === 'malla') {
      const caras = L.caras;
      let h = caras.length * 31 + n;
      for (const c of caras) if (c) for (const x of c) h = (Math.imul(h, 33) + x) | 0;
      if (h !== L.firma) {
        L.firma = h;
        const idx = [];
        let malas = 0;
        for (const c of caras) {
          if (!c) continue;
          if (c.some(x => x < 0 || x >= n || !Number.isInteger(x))) { malas++; continue; }
          for (let k = 1; k + 1 < c.length; k++) idx.push(c[0], c[k], c[k + 1]);
        }
        if (malas && this.onAviso) this.onAviso(`Aviso: ${malas} cara(s) usan índices fuera de 0..${n - 1} y no se dibujan.`);
        geo.setIndex(idx);
      }
      geo.computeVertexNormals();
    }
    geo.computeBoundingSphere();
    geo.boundingBox = null;   // se recalcula solo si hace falta (al encuadrar)
  }

  fig(id) { return this.figs.get(id); }
  mover(id, x, y, z) {
    const o = this.figs.get(id).obj;
    if (!o.matrixAutoUpdate) { o.matrix.elements[12] = x; o.matrix.elements[13] = y; o.matrix.elements[14] = z; o.matrixWorldNeedsUpdate = true; }
    o.position.set(x, y, z);
  }
  automatica(o) { if (!o.matrixAutoUpdate) { o.matrix.decompose(o.position, o.quaternion, o.scale); o.matrixAutoUpdate = true; } }
  rotar(id, rx, ry, rz) { const o = this.figs.get(id).obj; this.automatica(o); o.rotation.set(rx, ry, rz); }
  escalar(id, sx, sy, sz) { const o = this.figs.get(id).obj; this.automatica(o); o.scale.set(sx || 1e-4, sy || 1e-4, sz || 1e-4); }
  /** Pone una matriz 2x2, 3x3 (lineal, conserva la posición) o 4x4 (completa). */
  ponerMatriz(id, M) {
    const o = this.figs.get(id).obj;
    const p = this.posicion(id);
    const m = new THREE.Matrix4();
    const n = M.length;
    if (n === 4) m.set(...M.flat());
    else if (n === 3) m.set(M[0][0], M[0][1], M[0][2], p.x, M[1][0], M[1][1], M[1][2], p.y, M[2][0], M[2][1], M[2][2], p.z, 0, 0, 0, 1);
    else m.set(M[0][0], M[0][1], 0, p.x, M[1][0], M[1][1], 0, p.y, 0, 0, 1, p.z, 0, 0, 0, 1);
    o.matrixAutoUpdate = false;
    o.matrix.copy(m);
    o.matrixWorldNeedsUpdate = true;
  }
  poner16(id, M16) {
    const f = this.figs.get(id);
    if (!f) return;
    f.obj.matrixAutoUpdate = false;
    f.obj.matrix.set(...M16);
    f.obj.matrixWorldNeedsUpdate = true;
  }
  posicion(id) {
    const o = this.figs.get(id).obj;
    if (!o.matrixAutoUpdate) { const e = o.matrix.elements; return { x: e[12], y: e[13], z: e[14] }; }
    return { x: o.position.x, y: o.position.y, z: o.position.z };
  }
  color(id, s) {
    const f = this.figs.get(id);
    const css = COLORES[s.toLowerCase().trim()] || s;
    const c = new THREE.Color();
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(css) && !/^(rgb|hsl)a?\(/i.test(css)) return false;
    c.setStyle(css);
    if (f.mat && f.mat.color) f.mat.color.copy(c);
    return true;
  }
  opacidad(id, a) {
    const f = this.figs.get(id);
    if (!f.mat) return;
    const v = Math.min(1, Math.max(0, a));
    f.mat.transparent = v < 1;
    f.mat.opacity = v;
    f.mat.depthWrite = v >= 0.98;
    f.mat.needsUpdate = true;
  }
  rastro(id, on) {
    const f = this.figs.get(id);
    if (!on) { if (f.rastroR) { this.user.remove(f.rastroR.linea); f.rastroR.linea.geometry.dispose(); f.rastroR = null; } return; }
    if (f.rastroR) return;
    const N = 700;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setDrawRange(0, 0);
    const linea = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: f.mat ? f.mat.color : 0x888888, transparent: true, opacity: 0.7 }));
    linea.frustumCulled = false;
    this.user.add(linea);
    f.rastroR = { linea, n: 0, N };
  }
  pasoRastro(f) {
    const R = f.rastroR;
    const p = this.posicion(f.id);
    const a = R.linea.geometry.attributes.position.array;
    if (R.n > 0) {
      const k = (R.n - 1) * 3;
      if (Math.hypot(a[k] - p.x, a[k + 1] - p.y, a[k + 2] - p.z) < 0.03) return;
    }
    if (R.n === R.N) { a.copyWithin(0, 3); R.n--; }
    a[R.n * 3] = p.x; a[R.n * 3 + 1] = p.y; a[R.n * 3 + 2] = p.z;
    R.n++;
    R.linea.geometry.setDrawRange(0, R.n);
    R.linea.geometry.attributes.position.needsUpdate = true;
  }
  borrar(id) {
    const f = this.figs.get(id);
    if (!f) return;
    if (this.sel === id) this.seleccionar(null);
    this.rastro(id, false);
    this.user.remove(f.obj);
    f.obj.traverse(o => { if (o.geometry && !o.geometry.parameters?.compartida) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    this.figs.delete(id);
  }
  limpiar() {
    this.seleccionar(null);
    for (const id of [...this.figs.keys()]) this.borrar(id);
    for (const v of this.vizs) v.destruir();
    this.vizs = [];
    this.nid = 1;
    this.autoX = 0;
    this.camaraUsada = false;
    this.tip.hidden = true;
  }
  infoSel() {
    const f = this.figs.get(this.sel);
    if (!f) return null;
    const o = f.obj;
    if (o.matrixAutoUpdate) o.updateMatrix();
    const m = o.matrix.elements;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    o.matrix.decompose(p, q, s);
    const r = new THREE.Euler().setFromQuaternion(q);
    return {
      id: f.id, tipo: f.tipo, pos: p, rot: r, esc: s, manual: !o.matrixAutoUpdate,
      M: [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]],
    };
  }

  // ----------------------------------------------------------- arrays
  verArray(arr, nombre, pos) {
    let v = this.vizs.find(z => z.arr === arr);
    if (v) {
      if (pos && (v.g.position.x !== pos[0] || v.g.position.z !== pos[1])) v.g.position.set(pos[0], 0, pos[1]);
      if (v.nombre !== nombre) { v.nombre = nombre; v.sig = null; }
      return;
    }
    let x, z;
    if (pos) [x, z] = pos;
    else { x = this.autoX; z = 0; }
    v = new VizArray(this, arr, nombre, x, z);
    this.vizs.push(v);
    if (!pos) this.autoX += v.anchoEstimado() + 2.5;
  }
  vizDe(arr) { return this.vizs.find(z => z.arr === arr); }
  resaltar(arr, ruta, sumar) {
    const v = this.vizDe(arr);
    if (!v) return;
    const k = ruta.join(',');
    if (sumar) { if (!v.marcas.includes(k)) v.marcas.push(k); } else v.res = k;
  }
  desmarcar(arr) { const v = this.vizDe(arr); if (v) { v.marcas = []; v.res = null; } }

  // ------------------------------------------------------------ frame
  frame(now, dt, info) {
    if (this.camAnim) {
      const a = this.camAnim;
      let t = Math.min(1, (now - a.ini) / a.dur);
      t = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(a.p0, a.p1, t);
      this.orbit.target.lerpVectors(a.t0, a.t1, t);
      if (t >= 1) this.camAnim = null;
    }
    this.orbit.update();
    const cam = this.camera.position, tgt = this.orbit.target;
    const d = cam.distanceTo(tgt);
    const altura = Math.max(Math.abs(cam.y), d * 0.35);
    const L = Math.log10(Math.max(altura, 0.02) / 10);
    const u = this.rejilla.material.uniforms;
    u.uPaso.value = Math.pow(10, Math.floor(L));
    u.uMezcla.value = L - Math.floor(L);
    u.uCam.value.copy(cam);
    u.uDist.value = Math.max(d * 8, 60);
    this.rejilla.position.set(cam.x, 0, cam.z);
    this.rejilla.scale.set(u.uDist.value * 2.2, 1, u.uDist.value * 2.2);
    this.sombra.position.set(tgt.x, -0.002, tgt.z);
    this.sol.position.set(tgt.x + 8, tgt.y + 16, tgt.z + 10);
    this.sol.target.position.copy(tgt);
    this.etiquetasEjes(d);

    for (const v of this.vizs) v.actualizar(info);
    for (const f of this.figs.values()) {
      if (f.link) this.sincronizar(f);
      if (f.rastroR) this.pasoRastro(f);
    }
    this.medidas();
    if (this.hoverPend) this.hover();
    this.renderer.render(this.scene, this.camera);
  }
  medidas() {
    const f = this.figs.get(this.sel);
    if (!f || f.tipo === 'puntos' || f.tipo === 'linea') { this.med.visible = false; for (const e of this.medEtq) e.hidden = true; return; }
    f.obj.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(f.obj.matrixWorld);
    const a = this.medGeo.attributes.position.array;
    const pts = [p.x, p.y, p.z, p.x, 0, p.z, p.x, 0, p.z, p.x, 0, 0, p.x, 0, p.z, 0, 0, p.z];
    for (let i = 0; i < 18; i++) a[i] = pts[i];
    this.medGeo.attributes.position.needsUpdate = true;
    this.medGeo.computeBoundingSphere();
    this.med.computeLineDistances();
    this.med.visible = true;
    const etq = [[`x = ${p.x.toFixed(2)}`, new THREE.Vector3(p.x, 0, 0)], [`y = ${p.y.toFixed(2)}`, new THREE.Vector3(p.x, p.y / 2, p.z)], [`z = ${p.z.toFixed(2)}`, new THREE.Vector3(0, 0, p.z)]];
    etq.forEach(([txt, v], i) => {
      const el = this.medEtq[i];
      const s = v.project(this.camera);
      if (s.z > 1 || Math.abs(s.x) > 1.2 || Math.abs(s.y) > 1.2) { el.hidden = true; return; }
      el.hidden = false;
      if (el.textContent !== txt) el.textContent = txt;
      el.style.transform = `translate(${((s.x + 1) / 2 * this.W).toFixed(1)}px, ${((1 - s.y) / 2 * this.H).toFixed(1)}px)`;
    });
  }
}

// ===================================================================
//  VizArray: un array Java dibujado como barras (1D/2D) o cubos (3D)
//    m[i][j]    → fila i en el eje Z, columna j en el eje X, valor = altura Y
//    c[k][i][j] → capa k en el eje Y, fila i en Z, columna j en X
// ===================================================================
class VizArray {
  constructor(mundo, arr, nombre, x, z) {
    this.m = mundo;
    this.arr = arr;
    this.nombre = nombre;
    this.g = new THREE.Group();
    this.g.position.set(x, 0, z);
    mundo.user.add(this.g);
    this.sig = null;
    this.res = null;
    this.marcas = [];
    this.celdas = [];
    this.inst = null;
  }
  anchoEstimado() {
    const a = this.arr, d = dimsDe(a);
    if (d === 1) return a.length;
    let w = 0;
    for (const r of a) if (Array.isArray(r)) w = Math.max(w, d >= 3 ? Math.max(0, ...r.map(q => (q ? q.length : 0))) : r.length);
    return w;
  }
  firma() {
    const a = this.arr;
    const d = this.d = dimsDe(a);
    if (d === 1) return 'a' + a.length;
    let s = d + ':';
    for (let i = 0; i < a.length; i++) {
      const r = a[i];
      if (r == null) { s += 'n,'; continue; }
      s += idDe(r) + ':' + r.length;
      if (d >= 3) for (let j = 0; j < r.length; j++) { const q = r[j]; s += q == null ? '.n' : '.' + idDe(q) + ':' + q.length; }
      s += ',';
    }
    return s;
  }
  limpiarHijos() {
    for (const c of [...this.g.children]) {
      this.g.remove(c);
      if (c.material) c.material.dispose();
    }
    this.inst = null;
  }
  destruir() { this.limpiarHijos(); this.m.user.remove(this.g); }
  /** Amplía box con la caja que ocupan de verdad las celdas (y sus rótulos) en el mundo.
   *  Puede llamarse justo después de Escena.ver(), antes del primer fotograma. */
  limites(box) {
    const f = this.firma();
    if (f !== this.sig) { this.sig = f; this.construir(); }
    if (!this.celdas.length) return;
    const b = new THREE.Box3();
    let y0 = 0, y1 = 1, maxAbs = 0;
    if (this.num && this.d < 3) for (const c of this.celdas) maxAbs = Math.max(maxAbs, Math.abs(+c.fila[c.k] || 0));
    const unidad = maxAbs <= 12 ? 1 : 8 / maxAbs;   // la misma escala que usa actualizar()
    for (const c of this.celdas) {
      b.expandByPoint(TMP_V.set(c.x, 0, c.z));
      if (this.d >= 3) y1 = Math.max(y1, c.y + 1.2);
      else {
        const h = this.num ? (+c.fila[c.k] || 0) * unidad : 1;
        y0 = Math.min(y0, h); y1 = Math.max(y1, h + 0.6);
      }
    }
    b.min.x -= 1.4; b.min.z -= 1.9; b.max.x += 0.8; b.max.z += 0.8;
    b.min.y = y0; b.max.y = y1;
    this.g.updateWorldMatrix(true, false);
    box.union(b.applyMatrix4(this.g.matrixWorld));
  }
  construir() {
    this.limpiarHijos();
    const a = this.arr, d = this.d, base = baseDe(a);
    this.base = base;
    this.num = !['boolean', 'char', 'String'].includes(base);
    const celdas = [], nulos = [];
    const add = (fila, k, x, y, z, ruta) => celdas.push({ fila, k, x, y, z, ruta });
    if (d >= 4) {
      this.aviso('Solo se dibujan arrays de hasta 3 dimensiones: prueba Escena.ver(' + this.nombre + '[0])');
    } else if (d === 1) {
      for (let i = 0; i < a.length; i++) add(a, i, i, 0, 0, [i]);
    } else if (d === 2) {
      for (let i = 0; i < a.length; i++) {
        const f = a[i];
        if (f == null) { nulos.push([0, 0, i]); continue; }
        for (let j = 0; j < f.length; j++) add(f, j, j, 0, i, [i, j]);
      }
    } else {
      for (let i = 0; i < a.length; i++) {
        const c = a[i];
        if (c == null) { nulos.push([0, i, 0]); continue; }
        for (let j = 0; j < c.length; j++) {
          const f = c[j];
          if (f == null) { nulos.push([0, i, j]); continue; }
          for (let k = 0; k < f.length; k++) add(f, k, k, i, j, [i, j, k]);
        }
      }
    }
    if (celdas.length > 15000) { this.aviso(`${this.nombre} tiene ${celdas.length} celdas: demasiadas para dibujarlas`); celdas.length = 0; }
    this.celdas = celdas;
    const n = celdas.length;
    this.filaBase = new Map();
    celdas.forEach((c, i) => { if (!this.filaBase.has(c.fila)) this.filaBase.set(c.fila, i); });
    this.porRuta = new Map(celdas.map((c, i) => [c.ruta.join(','), i]));
    this.h = new Float32Array(n);
    this.prev = new Array(n);
    this.fl = new Float32Array(n);
    this.vals = new Array(n);

    if (n) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.02 });
      const inst = new THREE.InstancedMesh(d >= 3 ? GEO_CUBO : GEO_BARRA, mat, n);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      inst.userData.viz = this;
      for (let i = 0; i < n; i++) inst.setColorAt(i, TMP_C.set(0xffffff));
      this.g.add(inst);
      this.inst = inst;
    }
    this.etiquetas(nulos);
    // textos sobre las celdas (solo si no hay demasiadas)
    this.textos = [];
    this.txt = [];
    const conTexto = this.base === 'boolean' ? false : this.num ? n <= (d >= 3 ? 64 : 160) : n <= 600;
    if (conTexto) for (let i = 0; i < n; i++) {
      const s = this.m.sprite(' ', { tam: this.num ? 0.3 : 0.42, color: this.m.col.ink });
      s.visible = false;
      this.g.add(s);
      this.textos.push(s);
      this.txt.push(null);
    }
    // cursores de lectura / escritura y marcas
    const mkCursor = (color, geo) => {
      const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, depthTest: false }));
      l.renderOrder = 15;
      l.visible = false;
      this.g.add(l);
      return l;
    };
    const geoB = d >= 3 ? BORDE_CUBO : BORDE_BARRA;
    this.curL = Array.from({ length: 6 }, () => mkCursor(this.m.col.azul, geoB));
    this.curE = Array.from({ length: 3 }, () => mkCursor(this.m.col.acc, geoB));
    this.curM = Array.from({ length: 12 }, () => mkCursor(this.m.col.oro, geoB));
    this.flechaRes = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 20).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: this.m.col.oro, emissive: this.m.col.oro, emissiveIntensity: 0.25 }));
    this.flechaRes.visible = false;
    this.g.add(this.flechaRes);
  }
  aviso(t) { const s = this.m.sprite(t, { tam: 0.36, color: this.m.col.mute }); s.position.set(3, 0.6, 0); this.g.add(s); }
  etiquetas(nulos) {
    const mute = this.m.col.mute, d = this.d;
    const add = (txt, x, y, z, opt = {}) => { const s = this.m.sprite(txt, { tam: 0.3, color: mute, ...opt }); s.position.set(x, y, z); this.g.add(s); return s; };
    let cols = 0, filas = 0, capas = 0;
    for (const c of this.celdas) { cols = Math.max(cols, c.x + 1); filas = Math.max(filas, c.z + 1); capas = Math.max(capas, c.y + 1); }
    for (const [, y, z] of nulos) filas = Math.max(filas, z + 1);
    if (d === 2) filas = Math.max(filas, this.arr.length);
    const salto = q => (q > 30 ? Math.ceil(q / 20) : 1);
    for (let j = 0; j < cols; j += salto(cols)) add(`[${j}]`, j, 0.02, -0.95);
    if (d >= 2) for (let i = 0; i < filas; i += salto(filas)) add(`[${i}]`, -1.05, 0.02, i);
    if (d >= 3) for (let k = 0; k < capas; k += salto(capas)) add(`[${k}]`, -1.05, k + 0.5, -0.95, { color: this.m.col.ink });
    // pistas de qué índice recorre cada eje
    if (d === 1) add('i →', cols + 0.1, 0.02, -0.95, { tam: 0.28 });
    if (d === 2) { add('j →', cols + 0.1, 0.02, -0.95, { tam: 0.28 }); add('i ↓', -1.05, 0.02, filas + 0.05, { tam: 0.28 }); }
    if (d >= 3) { add('[ ][ ][k] →', cols + 0.6, 0.02, -0.95, { tam: 0.26 }); add('[ ][j][ ] ↓', -1.05, 0.02, filas + 0.15, { tam: 0.26 }); add('[i][ ][ ] ↑', -1.05, capas + 0.6, -0.95, { tam: 0.26 }); }
    const nom = this.m.sprite(`${this.nombre} · ${tamTexto(this.arr)}`, { tam: 0.42, color: this.m.col.ink, fondo: this.m.col.panel, peso: 700 });
    nom.center.set(0, 0.5);
    nom.position.set(-1.3, d >= 3 ? capas + 1.4 : 0.02, -1.75);
    this.g.add(nom);
    for (const [, y, z] of nulos) add('null', 0.4, d >= 3 ? y + 0.5 : 0.25, z, { color: this.m.col.acc, peso: 700 });
  }
  actualizar(info) {
    const f = this.firma();
    if (f !== this.sig) { this.sig = f; this.construir(); }
    const C = this.celdas, n = C.length;
    if (!n) return;
    const d = this.d, vals = this.vals;
    let maxAbs = 0, mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) {
      const v = C[i].fila[C[i].k];
      vals[i] = v;
      if (this.num) { const x = +v || 0; if (x > mx) mx = x; if (x < mn) mn = x; const ab = Math.abs(x); if (ab > maxAbs) maxAbs = ab; }
    }
    const unidad = maxAbs <= 12 ? 1 : 8 / maxAbs;
    const inst = this.inst;
    for (let i = 0; i < n; i++) {
      const v = vals[i], c = C[i];
      if (v !== this.prev[i]) { if (info.flash && this.prev[i] !== undefined) this.fl[i] = 1; this.prev[i] = v; }
      let obj;
      if (this.num) obj = d >= 3 ? (maxAbs ? Math.abs(+v || 0) / maxAbs : 0) : (+v || 0) * unidad;
      else if (this.base === 'boolean') obj = v ? 1 : 0;
      else obj = 0.14;
      let h = this.h[i] + (obj - this.h[i]) * 0.24;
      if (Math.abs(obj - h) < 1e-3) h = obj;
      this.h[i] = h;
      if (d >= 3) { const s = 0.16 + 0.64 * h; TMP_M.makeScale(s, s, s).setPosition(c.x, c.y + 0.5, c.z); }
      else if (this.base === 'boolean') { const hh = 0.06 + 0.8 * h; TMP_M.makeScale(0.86, hh, 0.86).setPosition(c.x, 0, c.z); }
      else { const hh = Math.max(Math.abs(h), 0.04); TMP_M.makeScale(0.82, hh, 0.82).setPosition(c.x, h < 0 ? -hh : 0, c.z); }
      inst.setMatrixAt(i, TMP_M);
      if (this.num) {
        rampa(mx > mn ? ((+v || 0) - mn) / (mx - mn) : 0.5, TMP_C);
        if (d >= 3 && !v) TMP_C.copy(this.m.colC.cero);
      } else if (this.base === 'boolean') TMP_C.copy(v ? this.m.colC.vivo : this.m.colC.cero);
      else TMP_C.copy(v == null || v === 0 ? this.m.colC.cero : this.m.colC.ficha);
      if (this.fl[i] > 0.02) { TMP_C.lerp(this.m.colC.flash, this.fl[i] * 0.85); this.fl[i] *= 0.9; } else this.fl[i] = 0;
      inst.setColorAt(i, TMP_C);
      if (this.textos.length) {
        const s = this.textos[i];
        const t = textoCelda(v, this.base);
        if (t !== this.txt[i]) { this.m.ponerTexto(s, t, { color: this.m.col.ink }); this.txt[i] = t; }
        s.visible = true;
        if (d >= 3) s.position.set(c.x, c.y + 0.5 + (0.16 + 0.64 * h) / 2 + 0.2, c.z);
        else if (this.num) s.position.set(c.x, Math.max(h, 0) + 0.26, c.z);
        else s.position.set(c.x, 0.4, c.z);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;
    inst.boundingSphere = null;
    this.cursores(info);
  }
  /** Coloca un contorno alrededor de la celda k. */
  contorno(l, k, pad = 1.08) {
    const c = this.celdas[k], h = this.h[k], d = this.d;
    if (d >= 3) { const s = (0.16 + 0.64 * h) * pad + 0.06; l.scale.set(s, s, s); l.position.set(c.x, c.y + 0.5, c.z); }
    else {
      const hh = this.base === 'boolean' ? 0.06 + 0.8 * h : Math.max(Math.abs(h), 0.04);
      l.scale.set(0.82 * pad + 0.06, hh + 0.08, 0.82 * pad + 0.06);
      l.position.set(c.x, (h < 0 ? -hh : 0) - 0.04, c.z);
    }
    l.visible = true;
  }
  cursores(info) {
    let nl = 0, ne = 0;
    if (info.accs && info.accs.length) {
      for (const ac of info.accs) {
        const b = this.filaBase.get(ac.a);
        if (b === undefined) continue;
        const k = b + ac.i;
        if (!this.celdas[k] || this.celdas[k].fila !== ac.a) continue;
        if (ac.k === 'w' && ne < this.curE.length) this.contorno(this.curE[ne++], k, 1.16);
        else if (ac.k === 'r' && nl < this.curL.length) this.contorno(this.curL[nl++], k, 1.0);
      }
    }
    for (let i = nl; i < this.curL.length; i++) this.curL[i].visible = false;
    for (let i = ne; i < this.curE.length; i++) this.curE[i].visible = false;
    let nm = 0;
    for (const r of this.marcas) { const k = this.porRuta.get(r); if (k !== undefined && nm < this.curM.length) this.contorno(this.curM[nm++], k, 1.24); }
    const kr = this.res != null ? this.porRuta.get(this.res) : undefined;
    if (kr !== undefined && nm < this.curM.length) this.contorno(this.curM[nm++], kr, 1.24);
    for (let i = nm; i < this.curM.length; i++) this.curM[i].visible = false;
    if (kr !== undefined) {
      const c = this.celdas[kr];
      const top = this.d >= 3 ? c.y + 1.1 : Math.max(this.h[kr], 0) + (this.textos.length ? 0.75 : 0.45);
      this.flechaRes.position.set(c.x, top + 0.12 * Math.sin(performance.now() / 220), c.z);
      this.flechaRes.visible = true;
    } else this.flechaRes.visible = false;
  }
}
