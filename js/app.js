// =====================================================================
//  app.js — Une el editor, el intérprete y la escena 3D.
//  Bucle principal (60 fps): avanzar el programa N pasos → dibujar.
// =====================================================================
import { compilar, Interprete, ErrorJava } from './interprete.js';
import { Mundo, textoJava } from './escena.js';
import { crearApis } from './apis.js';
import { ESCENARIOS } from './escenarios.js';

const $ = id => document.getElementById(id);
const VELS = [0, 1, 3, 8, 20, 60, 200, 1000, Infinity];
const etiquetaVel = v => (v === 0 ? 'Manual' : v === Infinity ? 'Instantáneo' : `${v} pasos/s`);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
};
const K = { borrador: 'matrices3d.borrador', mios: 'matrices3d.mios', vel: 'matrices3d.vel', directo: 'matrices3d.directo' };
const PISTAS = {
  ArrayIndexOutOfBoundsException: 'los índices válidos van de 0 a length - 1. Revisa la condición del for: ¿usas <= en lugar de <?',
  NullPointerException: 'algo vale null. En una matriz irregular (new int[n][]) cada fila es null hasta que haces m[i] = new int[…].',
  ArithmeticException: 'es una división entera entre 0. Con double daría Infinity en lugar de un error.',
  NegativeArraySizeException: 'el tamaño de un array no puede ser negativo.',
  StackOverflowError: 'un método se llama a sí mismo sin parar: ¿falta el caso base de la recursión?',
  NumberFormatException: 'el texto no es un número válido.',
  IllegalFormatConversionException: '%d es para enteros (int, long) y %f para decimales (double).',
  StringIndexOutOfBoundsException: 'las posiciones de un String van de 0 a length() - 1.',
};

// ------------------------------------------------------------ estado
let mundo, ed, it = null, gen = null;
let fase = 'parado';                 // parado | main | anim | fin | error
let pausado = false, pasoPend = 0, dormirHasta = 0, acum = 0, pasos = 0, tAnim = 0;
let pend = null, ejec = null, accFrame = [];
let velIdx = 5, escActual = null, centrarEn = 0, avisoSintaxis = '';
let autoCam = false;   // true desde que se carga un escenario hasta que el usuario toca la cámara
let silenciar = false, tDirecto = 0, hashPropio = null, figSel = null, ultimaUI = 0;

// ----------------------------------------------------------- consola
const consola = {
  el: null, cola: [],
  escribir(s, tipo) { this.cola.push([String(s), tipo || '']); },
  volcar() {
    if (!this.cola.length) return;
    const el = this.el;
    const abajo = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    let txt = '', tipoAct = '';
    const sacar = () => {
      if (!txt) return;
      if (!tipoAct && el.lastChild && el.lastChild.nodeType === 3) el.lastChild.appendData(txt);
      else if (!tipoAct) el.appendChild(document.createTextNode(txt));
      else { const s = document.createElement('span'); s.className = tipoAct === true ? 'err' : tipoAct; s.textContent = txt; el.appendChild(s); }
      txt = '';
    };
    for (const [s, t] of this.cola) { if (t !== tipoAct) { sacar(); tipoAct = t; } txt += s; }
    sacar();
    this.cola = [];
    while (el.childNodes.length > 400) el.removeChild(el.firstChild);
    if (el.firstChild && el.firstChild.nodeType === 3 && el.firstChild.length > 60000) el.firstChild.deleteData(0, el.firstChild.length - 40000);
    if (abajo) el.scrollTop = el.scrollHeight;
  },
  limpiar() { this.cola = []; this.el.textContent = ''; },
};

// ------------------------------------------------------------ editor
function crearEditor(el, alCambiar, alEjecutar) {
  if (window.CodeMirror) {
    const cm = window.CodeMirror(el, {
      value: '', mode: 'text/x-java', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false,
      matchBrackets: true, autoCloseBrackets: true, viewportMargin: 30,
      extraKeys: {
        'Ctrl-Enter': alEjecutar, 'Cmd-Enter': alEjecutar,
        Tab: c => (c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('    ', 'end')),
        'Shift-Tab': c => c.indentSelection('subtract'),
      },
    });
    cm.on('change', (c, ch) => { if (ch.origin !== 'setValue') alCambiar(); });
    let hE = null, hS = null, hErr = null, lE = 0, lS = 0;
    const quitar = (h, d, cls) => { if (h) cm.removeLineClass(h, d, cls); };
    // cm.scrollIntoView también desplaza la PÁGINA si el editor no está a la vista
    // (en el móvil arrastraba la pantalla hasta el código). Aquí solo se mueve el editor.
    const seguirLinea = l => {
      const y = cm.heightAtLine(l, 'local'), sc = cm.getScrollInfo(), m = 70;
      if (y < sc.top + m || y > sc.top + sc.clientHeight - m) cm.scrollTo(null, Math.max(0, y - sc.clientHeight / 3));
    };
    return {
      get: () => cm.getValue(),
      set(v, conHistoria) { cm.setValue(v); if (!conHistoria) cm.clearHistory(); },
      lineas(e, s, seguir) {
        if (e !== lE) {
          quitar(hE, 'background', 'l-ejec');
          hE = e && e <= cm.lineCount() ? cm.addLineClass(e - 1, 'background', 'l-ejec') : null;
          lE = e;
          if (e && seguir && !cm.hasFocus()) seguirLinea(e - 1);
        }
        if (s !== lS) {
          quitar(hS, 'wrap', 'l-sig');
          hS = s && s <= cm.lineCount() ? cm.addLineClass(s - 1, 'wrap', 'l-sig') : null;
          lS = s;
        }
      },
      error(l) { quitar(hErr, 'background', 'l-error'); hErr = l && l <= cm.lineCount() ? cm.addLineClass(l - 1, 'background', 'l-error') : null; },
      ir(l) { cm.focus(); cm.setCursor(l - 1, 0); cm.scrollIntoView({ line: l - 1, ch: 0 }, 80); },
      refrescar: () => cm.refresh(),
    };
  }
  // Sin CodeMirror (CDN bloqueado): un textarea sencillo
  const ta = document.createElement('textarea');
  ta.className = 'ta';
  ta.spellcheck = false;
  ta.setAttribute('aria-label', 'Código Java');
  el.appendChild(ta);
  ta.addEventListener('input', alCambiar);
  ta.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); alEjecutar(); }
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); alCambiar(); }
  });
  return {
    get: () => ta.value, set(v) { ta.value = v; }, lineas() {}, error() {},
    ir(l) { const p = ta.value.split('\n').slice(0, l - 1).join('\n').length; ta.focus(); ta.setSelectionRange(p, p); },
    refrescar() {},
  };
}

// ------------------------------------------------------- ejecución
function ejecutar({ camara = true, carga = false } = {}) {
  ed.error(null);
  avisoSintaxis = '';
  consola.limpiar();
  mundo.permitirCamara = camara;
  mundo.limpiar();
  figSel = null;
  it = null; gen = null; pend = ejec = null; accFrame = [];
  pasos = 0; tAnim = 0; acum = 0; dormirHasta = 0; pasoPend = 0;
  let prog;
  try { prog = compilar(ed.get()); } catch (e) { fallo(e); return false; }
  it = new Interprete(prog, { print: (s, err) => consola.escribir(s, err), builtins: crearApis(mundo) });
  gen = it.ejecutar();
  fase = 'main';
  centrarEn = carga ? performance.now() + 450 : 0;
  autoCam = carga;
  return true;
}
function fallo(e) {
  fase = 'error';
  gen = null;
  pend = null;
  accFrame = [];
  if (e instanceof ErrorJava) {
    const clase = it ? it.clase : 'Main';
    if (e.tipo === 'compilacion') consola.escribir(`Error de compilación (línea ${e.line}): ${e.message}\n`, true);
    else {
      const pkg = /Format|Missing/.test(e.nombre) ? 'java.util.' : 'java.lang.';
      const pila = e.traza || [{ m: 'main', line: e.line }];
      let traza = pila.slice(0, 10).map(f => `\tat ${clase}.${f.m}(${clase}.java:${f.line})`).join('\n');
      if (pila.length > 10) traza += `\n\t... ${pila.length - 10} more`;
      consola.escribir(`Exception in thread "main" ${pkg}${e.nombre}${e.message ? ': ' + e.message : ''}\n${traza}\n`, true);
      if (PISTAS[e.nombre]) consola.escribir(`Pista: ${PISTAS[e.nombre]}\n`, 'pista');
    }
    ed.error(e.line);
    ejec = { line: e.line };
  } else if (e instanceof RangeError) {
    consola.escribir('Exception in thread "main" java.lang.StackOverflowError\n', true);
    consola.escribir(`Pista: ${PISTAS.StackOverflowError}\n`, 'pista');
  } else {
    consola.escribir(`Error interno del laboratorio: ${e && e.message}\n`, true);
    console.error(e);
  }
  mostrarTab('consola');
}
function finMain() {
  pend = null;
  ejec = null;
  accFrame = [];
  if (it.tiene('animar')) { fase = 'anim'; tAnim = 0; } else fase = 'fin';
  // Al acabar main el dibujo ya tiene su tamaño final: se encuadra otra vez
  if (autoCam && !mundo.camaraUsada && mundo.hayContenido()) { centrarEn = 0; mundo.vista('centrar'); }
  autoCam = false;
}
function avanzar(now, dt) {
  if (fase === 'main') {
    if (now < dormirHasta) return;
    const v = VELS[velIdx];
    let n;
    if (pasoPend > 0) { n = pasoPend; pasoPend = 0; }
    else if (pausado || v === 0) return;
    else if (v === Infinity) n = Infinity;
    else { acum += dt * v; n = Math.floor(acum); acum -= n; if (!n) return; }
    const lim = performance.now() + 11;
    let hubo = false;
    for (let k = 0; k < n; k++) {
      it.accs.length = 0;
      let r;
      try { r = gen.next(); } catch (e) { fallo(e); return; }
      hubo = true;
      if (r.done) { finMain(); return; }
      const y = r.value;
      ejec = pend;
      if (y.dormir !== undefined) { dormirHasta = now + y.dormir; break; }
      pend = y;
      pasos++;
      if ((k & 63) === 63 && performance.now() > lim) break;
    }
    if (hubo) accFrame = v === Infinity && pasoPend === 0 && !pausado ? [] : it.accs.slice();
  } else if (fase === 'anim') {
    if (pausado && !pasoPend) return;
    const paso = pasoPend ? 1 / 60 : dt;
    pasoPend = 0;
    tAnim += paso;
    try { it.accs.length = 0; it.animar(tAnim, paso); } catch (e) { fallo(e); }
  }
}

// ---------------------------------------------------------- interfaz
function setVel(i) {
  velIdx = Math.max(0, Math.min(VELS.length - 1, i));
  $('rVel').value = velIdx;
  $('oVel').textContent = etiquetaVel(VELS[velIdx]);
  LS.set(K.vel, velIdx);
}
function mostrarTab(nombre) {
  for (const b of document.querySelectorAll('[role=tab]')) {
    const on = b.dataset.tab === nombre;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    $(b.getAttribute('aria-controls')).hidden = !on;
  }
  if (nombre === 'memoria') renderMemoria();
  if (nombre === 'figura') renderFigura(true);
}
function tabVisible(nombre) { const b = document.querySelector(`[data-tab="${nombre}"]`); return b && b.getAttribute('aria-selected') === 'true'; }

function textoEstado() {
  const p = pausado ? 'En pausa · ' : '';
  if (avisoSintaxis) return [avisoSintaxis, 'err'];
  switch (fase) {
    case 'main': {
      const l = (ejec || pend) ? `línea ${(ejec || pend).line} · ` : '';
      const dorm = performance.now() < dormirHasta ? 'esperando (sleep) · ' : '';
      return [`${p}Ejecutando ${it.metodoActual()}() · ${l}${dorm}${pasos} pasos`, 'run'];
    }
    case 'anim': return [`${p}Animando · t = ${tAnim.toFixed(1)} s`, 'run'];
    case 'fin': return [`Terminado · ${pasos} pasos`, 'ok'];
    case 'error': return ['Error: mira la consola', 'err'];
    default: return ['Detenido', ''];
  }
}
function refrescarUI() {
  const [txt, cls] = textoEstado();
  const est = $('estado');
  if (est.textContent !== txt) est.textContent = txt;
  est.className = 'estado ' + cls;
  const corriendo = fase === 'main' || fase === 'anim';
  $('bPausa').setAttribute('aria-pressed', pausado && corriendo);
  $('bPausa').querySelector('use').setAttribute('href', pausado && corriendo ? '#i-play' : '#i-pausa');
  $('bPausa').title = pausado ? 'Continuar' : 'Pausar';
  if (tabVisible('memoria')) renderMemoria();
  if (tabVisible('figura')) renderFigura(false);
}

// ------------------------------------------------------------ memoria
function fmtCelda(v, base) {
  if (v === null || v === undefined) return 'null';
  if (base === 'double' || base === 'float') return Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(2));
  if (base === 'char') return String.fromCharCode(v);
  if (base === 'String') return v.length > 8 ? v.slice(0, 7) + '…' : v;
  return String(v);
}
function tablaArray(a, tipo, acc, nombre) {
  const base = (a.jt || tipo).replace(/\[\]/g, '');
  const d = ((a.jt || tipo).match(/\[\]/g) || []).length;
  const celda = (fila, j) => {
    const k = acc.get(fila)?.get(j);
    const cls = k === 'w' ? ' class="esc"' : k === 'r' ? ' class="lee"' : '';
    return `<td${cls} title="${esc(textoJava(fila[j], base))}">${esc(fmtCelda(fila[j], base))}</td>`;
  };
  const MAXC = 16, MAXF = 14;
  const tabla2 = (m, pre) => {
    let cols = 0;
    for (const r of m) if (Array.isArray(r)) cols = Math.max(cols, r.length);
    const cc = Math.min(cols, MAXC);
    let h = `<table class="mt"><tr><th></th>${Array.from({ length: cc }, (_, j) => `<th>[${j}]</th>`).join('')}${cols > cc ? '<th>…</th>' : ''}</tr>`;
    m.slice(0, MAXF).forEach((r, i) => {
      h += `<tr><th>${pre}[${i}]</th>`;
      if (!Array.isArray(r)) h += `<td class="nul" colspan="${Math.max(cc, 1)}">null</td>`;
      else { for (let j = 0; j < Math.min(r.length, cc); j++) h += celda(r, j); if (r.length > cc) h += '<td>…</td>'; }
      h += '</tr>';
    });
    if (m.length > MAXF) h += `<tr><th>…</th><td colspan="${Math.max(cc, 1)}">${m.length - MAXF} filas más</td></tr>`;
    return h + '</table>';
  };
  if (d <= 1) {
    const n = Math.min(a.length, 24);
    let h = `<table class="mt"><tr>${Array.from({ length: n }, (_, j) => `<th>[${j}]</th>`).join('')}${a.length > n ? '<th>…</th>' : ''}</tr><tr>`;
    for (let j = 0; j < n; j++) h += celda(a, j);
    return h + (a.length > n ? '<td>…</td>' : '') + '</tr></table>' + (a.length === 0 ? '<span class="mute">(array vacío)</span>' : '');
  }
  if (d === 2) return tabla2(a, '');
  return a.slice(0, 4).map((capa, k) => (Array.isArray(capa) ? `<div class="capa">${nombre}[${k}]</div>` + tabla2(capa, '') : `<div class="capa">${nombre}[${k}] = null</div>`)).join('')
    + (a.length > 4 ? `<div class="mute">… ${a.length - 4} capas más</div>` : '');
}
function valorTxt(v, t) {
  if (v === undefined) return '(sin inicializar)';
  if (v && typeof v === 'object' && v.excepcion) return v.excepcion + ': ' + v.msg;
  return textoJava(v, t);
}
function renderMemoria() {
  const box = $('tMemoria');
  if (!it) { box.innerHTML = '<p class="vacio">Ejecuta un programa para ver aquí sus variables y el contenido de cada array.</p>'; return; }
  const vars = it.variables(fase === 'main');
  const acc = new Map();
  for (const a of accFrame) { let m = acc.get(a.a); if (!m) acc.set(a.a, (m = new Map())); m.set(a.i, a.k); }
  const nombres = new Map();
  for (const v of vars) if (Array.isArray(v.v) && !nombres.has(v.v)) nombres.set(v.v, v.n);
  for (const v of vars) if (Array.isArray(v.v)) v.v.forEach((r, i) => { if (Array.isArray(r) && !nombres.has(r)) nombres.set(r, `${v.n}[${i}]`); });
  const fila = v => {
    const cab = `<code><span class="ty">${esc(v.t)}</span> ${esc(v.n)}</code>`;
    if (Array.isArray(v.v)) {
      const otro = nombres.get(v.v);
      if (otro && otro !== v.n) return `<div class="var">${cab} <span class="refa">→ apunta al mismo array que ${esc(otro)}</span></div>`;
      return `<div class="var arr">${cab}${tablaArray(v.v, v.t, acc, esc(v.n))}</div>`;
    }
    return `<div class="var">${cab} = <b>${esc(valorTxt(v.v, v.t))}</b></div>`;
  };
  const locales = vars.filter(v => v.amb === 'local'), est = vars.filter(v => v.amb === 'static');
  let h = `<p class="mem-cab">${fase === 'main' ? `Dentro de <code>${esc(it.metodoActual())}()</code>` : 'Estado al terminar main'} · <span class="lee">lectura</span> <span class="esc">escritura</span></p>`;
  if (locales.length) h += `<h3>Variables locales</h3>${locales.map(fila).join('')}`;
  if (est.length) h += `<h3>static y globales</h3>${est.map(fila).join('')}`;
  if (!locales.length && !est.length) h += '<p class="vacio">Todavía no hay variables.</p>';
  box.innerHTML = h;
}

// ------------------------------------------------------------- figura
const n3 = x => String(+(+x).toFixed(3));
function renderFigura(forzar) {
  const box = $('tFigura');
  const inf = mundo.infoSel();
  if (!inf) {
    if (figSel !== -1 || forzar) {
      box.innerHTML = '<p class="vacio">Haz clic en una figura de la escena para seleccionarla. Podrás arrastrarla con el gizmo (teclas W, E, R: mover, rotar, escalar), ver sus coordenadas medidas sobre los ejes y editar su matriz de transformación 4×4.</p>';
      figSel = -1;
    }
    return;
  }
  if (forzar || figSel !== inf.id) {
    figSel = inf.id;
    const campo = (g, k, lab) => `<label><span>${lab}</span><input type="number" step="0.1" data-g="${g}" data-k="${k}" inputmode="decimal"></label>`;
    let tabla = '<table class="m4">';
    for (let r = 0; r < 4; r++) {
      tabla += '<tr>';
      for (let c = 0; c < 4; c++) tabla += `<td><input type="number" step="0.1" data-g="m" data-k="${r * 4 + c}" aria-label="M[${r}][${c}]" class="${c === 3 && r < 3 ? 'tr' : r === 3 ? 'h' : ''}"></td>`;
      tabla += '</tr>';
    }
    tabla += '</table>';
    box.innerHTML = `<div class="fig-cab"><strong>Figura ${inf.id} · ${esc(inf.tipo)}</strong><span class="mute">En tu código es el id ${inf.id}. Si animar() la mueve, pausa para editarla.</span></div>
      <div class="fig-grid">
        <fieldset><legend>Posición</legend>${campo('p', 'x', 'x')}${campo('p', 'y', 'y')}${campo('p', 'z', 'z')}</fieldset>
        <fieldset><legend>Rotación (grados)</legend>${campo('r', 'x', 'x')}${campo('r', 'y', 'y')}${campo('r', 'z', 'z')}</fieldset>
        <fieldset><legend>Escala</legend>${campo('s', 'x', 'x')}${campo('s', 'y', 'y')}${campo('s', 'z', 'z')}</fieldset>
      </div>
      <div class="mat"><p class="mat-cab">Matriz de modelo M (4×4): cada vértice se transforma con v' = M · v. La columna gris es la traslación.</p>${tabla}</div>
      <div class="fig-btns"><button type="button" data-acc="copiar">Copiar como código</button><button type="button" data-acc="identidad">Volver a la identidad</button><span class="ok" hidden>Copiado</span></div>`;
  }
  const foco = document.activeElement;
  const poner = (el, v) => { if (el !== foco) { const t = n3(v); if (el.value !== t) el.value = t; } };
  for (const el of box.querySelectorAll('input')) {
    const g = el.dataset.g, k = el.dataset.k;
    if (g === 'p') poner(el, inf.pos[k]);
    else if (g === 'r') poner(el, inf.rot[k] * 180 / Math.PI);
    else if (g === 's') poner(el, inf.esc[k]);
    else poner(el, inf.M[+k]);
  }
}
function aplicarFigura(el) {
  const id = mundo.sel;
  if (id == null) return;
  const box = $('tFigura');
  const val = (g, k) => +box.querySelector(`input[data-g="${g}"][data-k="${k}"]`).value || 0;
  const g = el.dataset.g;
  if (g === 'p') mundo.mover(id, val('p', 'x'), val('p', 'y'), val('p', 'z'));
  else if (g === 'r') mundo.rotar(id, ...['x', 'y', 'z'].map(k => val('r', k) * Math.PI / 180));
  else if (g === 's') mundo.escalar(id, val('s', 'x'), val('s', 'y'), val('s', 'z'));
  else mundo.poner16(id, Array.from({ length: 16 }, (_, k) => val('m', k)));
}
function codigoFigura() {
  const inf = mundo.infoSel();
  if (!inf) return '';
  if (inf.manual) {
    const f = r => `{${inf.M.slice(r * 4, r * 4 + 4).map(n3).join(', ')}}`;
    return `double[][] M = {\n    ${[0, 1, 2, 3].map(f).join(',\n    ')}\n};\nEscena.matriz(${inf.id}, M);`;
  }
  const g = v => n3(v * 180 / Math.PI);
  return `Escena.mover(${inf.id}, ${n3(inf.pos.x)}, ${n3(inf.pos.y)}, ${n3(inf.pos.z)});\n`
    + `Escena.rotar(${inf.id}, Math.toRadians(${g(inf.rot.x)}), Math.toRadians(${g(inf.rot.y)}), Math.toRadians(${g(inf.rot.z)}));\n`
    + `Escena.escalar(${inf.id}, ${n3(inf.esc.x)}, ${n3(inf.esc.y)}, ${n3(inf.esc.z)});`;
}
async function copiar(texto, aviso) {
  let ok = false;
  try { await navigator.clipboard.writeText(texto); ok = true; } catch {
    const ta = document.createElement('textarea');
    ta.value = texto;
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  if (aviso) { aviso.textContent = ok ? 'Copiado' : 'No se pudo copiar: selecciónalo a mano'; aviso.hidden = false; setTimeout(() => { aviso.hidden = true; }, 1800); }
}

// --------------------------------------------------------- escenarios
const misEscenarios = () => LS.get(K.mios, []);
function buscarEsc(id) { return ESCENARIOS.find(e => e.id === id) || misEscenarios().find(e => e.id === id); }
function construirSelect() {
  const sel = $('selEsc');
  sel.textContent = '';
  const grupos = new Map();
  for (const e of ESCENARIOS) { if (!grupos.has(e.grupo)) grupos.set(e.grupo, []); grupos.get(e.grupo).push(e); }
  const mios = misEscenarios();
  if (mios.length) grupos.set('Mis escenarios', mios);
  for (const [g, lista] of grupos) {
    const og = document.createElement('optgroup');
    og.label = g;
    for (const e of lista) og.appendChild(new Option(e.titulo, e.id));
    sel.appendChild(og);
  }
}
function cargarEscenario(id, { borrador = false } = {}) {
  const e = buscarEsc(id) || ESCENARIOS[0];
  escActual = e;
  $('selEsc').value = e.id;
  $('tTitulo').textContent = e.titulo;
  $('tTexto').textContent = e.teoria || 'Escenario guardado por ti.';
  const b = LS.get(K.borrador, null);
  const codigo = borrador && b && b.id === e.id && typeof b.code === 'string' ? b.code : e.codigo;
  silenciar = true;
  ed.set(codigo);
  silenciar = false;
  $('bRestaurar').disabled = codigo === e.codigo;
  if (e.vel !== undefined && VELS.includes(e.vel)) setVel(VELS.indexOf(e.vel));
  $('bBorrar').hidden = !e.id.startsWith('mio-');
  if (location.hash.slice(1) !== e.id) { hashPropio = e.id; location.hash = e.id; }
  pausado = false;
  mundo.vista('inicio');
  ejecutar({ camara: true, carga: true });
}
function alCambiar() {
  if (silenciar) return;
  const code = ed.get();
  LS.set(K.borrador, { id: escActual && escActual.id, code });
  $('bRestaurar').disabled = !escActual || code === escActual.codigo;
  clearTimeout(tDirecto);
  if ($('cDirecto').checked) tDirecto = setTimeout(enDirecto, 750);
}
function enDirecto() {
  try { compilar(ed.get()); } catch (e) {
    if (e instanceof ErrorJava) { ed.error(e.line); avisoSintaxis = `Línea ${e.line}: ${e.message} (sigue la versión anterior)`; }
    return;
  }
  ejecutar({ camara: false });
}

// --------------------------------------------------------------- tema
function leerTema() {
  const p = document.createElement('span');
  p.style.display = 'none';
  document.body.appendChild(p);
  const c = v => { p.style.color = `var(${v})`; return getComputedStyle(p).color; };
  const t = { vp: c('--vp'), ink: c('--ink'), mute: c('--mute'), panel: c('--panel'), grid1: c('--grid1'), grid2: c('--grid2'), acc: c('--acc'), azul: c('--azul'), oro: c('--oro'), cero: c('--cero'), ficha: c('--ficha') };
  p.remove();
  const m = t.vp.match(/\d+(\.\d+)?/g);
  t.oscuro = m ? (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) < 110 : false;
  return t;
}

// ------------------------------------------------------------- inicio
function iniciar() {
  // iOS amplía la página al tocar un campo con letra < 16 px (el editor usa 13-14 px).
  // maximum-scale=1 lo evita, y en iOS el usuario sigue pudiendo hacer zoom con dos dedos.
  // En Android se deja como está: allí bloquearía el zoom de la página.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    const vp = document.querySelector('meta[name=viewport]');
    if (vp && !/maximum-scale/.test(vp.content)) vp.content += ', maximum-scale=1';
  }
  consola.el = $('consola');
  try {
    mundo = new Mundo($('vp'), $('over'));
  } catch (e) {
    $('cargando').textContent = 'No se pudo iniciar el motor 3D (WebGL) en este navegador: ' + e.message;
    return;
  }
  // Acceso desde la consola del navegador (F12) para experimentar: lab.mundo, lab.interprete()
  window.lab = { mundo, interprete: () => it };
  mundo.tema(leerTema());
  new MutationObserver(() => mundo.tema(leerTema())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => mundo.tema(leerTema()));
  mundo.onAviso = t => consola.escribir(t + '\n', 'pista');
  mundo.onSeleccion = id => {
    $('gizmo').hidden = id == null;
    if (id != null) mostrarTab('figura'); else renderFigura(true);
  };
  $('cargando').hidden = true;

  ed = crearEditor($('editor'), alCambiar, () => { pausado = false; ejecutar(); });
  construirSelect();
  setVel(LS.get(K.vel, 5));
  $('cDirecto').checked = LS.get(K.directo, true);

  // controles
  $('selEsc').addEventListener('change', e => cargarEscenario(e.target.value));
  $('bEjecutar').addEventListener('click', () => { pausado = false; ejecutar(); });
  $('bPausa').addEventListener('click', () => { pausado = !pausado; acum = 0; });
  $('bPaso').addEventListener('click', () => {
    if (fase !== 'main' && fase !== 'anim') { if (!ejecutar()) return; }
    pausado = true;
    pasoPend++;
  });
  $('bParar').addEventListener('click', () => { if (fase === 'main' || fase === 'anim') { fase = 'parado'; gen = null; pend = ejec = null; accFrame = []; } });
  $('rVel').addEventListener('input', e => { setVel(+e.target.value); acum = 0; });
  $('cDirecto').addEventListener('change', e => LS.set(K.directo, e.target.checked));
  $('bCopiar').addEventListener('click', () => copiar(ed.get(), $('avisoEd')));
  $('bRestaurar').addEventListener('click', () => {
    if (!escActual) return;
    silenciar = true; ed.set(escActual.codigo, true); silenciar = false;
    LS.set(K.borrador, null);
    $('bRestaurar').disabled = true;
    $('avisoEd').textContent = 'Código original restaurado (Ctrl+Z para deshacer)';
    $('avisoEd').hidden = false;
    setTimeout(() => { $('avisoEd').hidden = true; }, 2500);
    ejecutar();
  });
  $('bGuardar').addEventListener('click', () => { $('fGuardar').hidden = false; $('iNombre').value = ''; $('iNombre').focus(); });
  $('bCancelar').addEventListener('click', () => { $('fGuardar').hidden = true; });
  $('fGuardar').addEventListener('submit', ev => {
    ev.preventDefault();
    const titulo = $('iNombre').value.trim() || 'Sin título';
    const nuevo = { id: 'mio-' + Date.now().toString(36), grupo: 'Mis escenarios', titulo, teoria: 'Escenario guardado por ti en este navegador.', codigo: ed.get(), vel: VELS[velIdx] === Infinity ? Infinity : VELS[velIdx] };
    const mios = misEscenarios();
    mios.push(nuevo);
    LS.set(K.mios, mios);
    $('fGuardar').hidden = true;
    construirSelect();
    cargarEscenario(nuevo.id);
  });
  $('bBorrar').addEventListener('click', () => {
    if (!escActual || !escActual.id.startsWith('mio-')) return;
    LS.set(K.mios, misEscenarios().filter(e => e.id !== escActual.id));
    construirSelect();
    cargarEscenario(ESCENARIOS[0].id);
  });
  for (const b of document.querySelectorAll('[data-vista]')) b.addEventListener('click', () => { centrarEn = 0; autoCam = false; mundo.vista(b.dataset.vista); });
  // «Solo 3D»: oculta el código para ver la escena en grande (útil en el móvil)
  $('bAmpliar').addEventListener('click', () => {
    const on = document.body.classList.toggle('solo3d');
    $('bAmpliar').setAttribute('aria-pressed', String(on));
    if (!on) requestAnimationFrame(() => ed.refrescar());   // CodeMirror se re-mide al volver a verse
  });
  // En el móvil girado la teoría ocupa una línea: al tocarla se despliega
  const horizontal = matchMedia('(orientation: landscape) and (max-height: 560px)');
  const teo = $('teoria');
  const plegar = () => { if (horizontal.matches) teo.setAttribute('aria-expanded', String(teo.classList.contains('abierta'))); else teo.removeAttribute('aria-expanded'); };
  teo.addEventListener('click', () => { if (horizontal.matches) { teo.classList.toggle('abierta'); plegar(); } });
  horizontal.addEventListener('change', () => { plegar(); requestAnimationFrame(() => ed.refrescar()); });
  plegar();
  for (const b of document.querySelectorAll('[data-modo]')) b.addEventListener('click', () => {
    mundo.modoGizmo(b.dataset.modo);
    for (const x of document.querySelectorAll('[data-modo]')) x.setAttribute('aria-pressed', x === b);
  });
  const tabs = [...document.querySelectorAll('[role=tab]')];
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => mostrarTab(b.dataset.tab));
    b.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); mostrarTab(n.dataset.tab);
    });
  });
  $('tFigura').addEventListener('change', e => { if (e.target.matches('input')) aplicarFigura(e.target); });
  $('tFigura').addEventListener('click', e => {
    const a = e.target.closest('[data-acc]');
    if (!a) return;
    if (a.dataset.acc === 'copiar') copiar(codigoFigura(), $('tFigura').querySelector('.ok'));
    if (a.dataset.acc === 'identidad' && mundo.sel != null) { const p = mundo.posicion(mundo.sel); mundo.poner16(mundo.sel, [1, 0, 0, p.x, 0, 1, 0, p.y, 0, 0, 1, p.z, 0, 0, 0, 1]); }
  });
  $('consola').addEventListener('click', () => { if (ejec && fase === 'error' && ejec.line) ed.ir(ejec.line); });
  // Si el usuario mueve la cámara a mano, no se la quitamos con el encuadre automático
  mundo.orbit.addEventListener('start', () => { centrarEn = 0; autoCam = false; });
  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select, .CodeMirror')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') mundo.seleccionar(null);
    else if (k === 'f') mundo.vista('centrar');
    else if (mundo.sel != null && (k === 'w' || k === 'e' || k === 'r')) {
      const modo = { w: 'translate', e: 'rotate', r: 'scale' }[k];
      document.querySelector(`[data-modo="${modo}"]`)?.click();
    }
  });
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (id && id !== hashPropio && (!escActual || id !== escActual.id) && buscarEsc(id)) cargarEscenario(id);
    hashPropio = null;
  });

  // escenario inicial: el del enlace (#id), el último editado o la bienvenida
  const b = LS.get(K.borrador, null);
  const inicial = buscarEsc(location.hash.slice(1)) ? location.hash.slice(1) : (b && buscarEsc(b.id) ? b.id : ESCENARIOS[0].id);
  cargarEscenario(inicial, { borrador: true });
  mostrarTab('consola');

  let tPrev = performance.now();
  const bucle = now => {
    const dt = Math.min(0.1, Math.max(0, (now - tPrev) / 1000));
    tPrev = now;
    avanzar(now, dt);
    if (centrarEn && now > centrarEn) {
      // Espera (hasta 4 s) a que el programa haya creado algo que encuadrar
      const hay = mundo.hayContenido();
      if (hay || now > centrarEn + 4000) { centrarEn = 0; if (hay && !mundo.camaraUsada) mundo.vista('centrar'); }
    }
    mundo.frame(now, dt, { accs: accFrame, flash: fase === 'main' });
    consola.volcar();
    const lento = VELS[velIdx] !== Infinity || pausado;
    ed.lineas(ejec && fase !== 'parado' ? ejec.line : 0, fase === 'main' && pend ? pend.line : 0, lento && fase === 'main');
    if (now - ultimaUI > 140) { ultimaUI = now; refrescarUI(); }
    requestAnimationFrame(bucle);
  };
  requestAnimationFrame(bucle);
}

iniciar();
