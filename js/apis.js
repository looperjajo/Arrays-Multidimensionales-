// =====================================================================
//  apis.js — Las clases del laboratorio que puedes usar desde Java:
//    Escena  → crear y mover figuras, ver arrays en 3D
//    Mat     → operaciones de matrices (multiplicar, rotar, det…)
//    Geo     → vértices y caras de figuras básicas
//
//  Cada entrada es 'Clase.metodo': { t: tipoDeRetorno, f(valores, tipos, nodo) }
//  Dentro de f, `this` es el intérprete (this.jex lanza una excepción Java).
//  Para añadir un método nuevo basta con añadir una entrada aquí.
// =====================================================================

const DD = 'double[][]', II = 'int[][]';

function matriz(filas, cols, tipo = DD) {
  const a = [];
  a.jt = tipo;
  for (let i = 0; i < filas; i++) {
    const r = new Array(cols).fill(0);
    r.jt = tipo.slice(0, -2);
    a.push(r);
  }
  return a;
}
function desde(datos, tipo = DD) {
  const a = matriz(datos.length, datos[0]?.length || 0, tipo);
  datos.forEach((f, i) => f.forEach((v, j) => { a[i][j] = v; }));
  return a;
}

export function crearApis(mundo) {
  // Comprueba que el id corresponde a una figura existente
  const fig = (it, id, e) => {
    const f = mundo.figs.get(id);
    if (!f) it.jex('IllegalArgumentException', `No existe ninguna figura con id ${id}`, e.line);
    return f;
  };
  const esMatriz = (it, a, nombre, e, cols) => {
    if (!Array.isArray(a)) it.jex('IllegalArgumentException', `${nombre} tiene que ser una matriz (array de arrays)`, e.line);
    if (cols) for (const r of a) if (!Array.isArray(r) || r.length < cols) it.jex('IllegalArgumentException', `Cada fila de ${nombre} necesita al menos ${cols} columnas {x, y, z}`, e.line);
  };
  const crear = (tipo, defs) => ({
    t: 'int',
    f(v, t, e) {
      if (mundo.figs.size > 3000) this.jex('IllegalStateException', 'Demasiadas figuras (más de 3000): ¿estás creando figuras dentro de animar()? Créalas en main y en animar solo muévelas.', e.line);
      const p = {};
      Object.keys(defs).forEach((k, i) => { p[k] = v[3 + i] ?? defs[k]; });
      return mundo.crear(tipo, v[0] ?? 0, v[1] ?? 0.5, v[2] ?? 0, p);
    },
  });

  return {
    // --------------------------------------------------- figuras
    'Escena.cubo': crear('cubo', { l: 1 }),
    'Escena.esfera': crear('esfera', { r: 0.5 }),
    'Escena.cono': crear('cono', { r: 0.5, h: 1 }),
    'Escena.cilindro': crear('cilindro', { r: 0.5, h: 1 }),
    'Escena.toro': crear('toro', { R: 0.8, r: 0.25 }),
    'Escena.piramide': crear('piramide', { l: 1 }),
    'Escena.flecha': { t: 'int', f(v, t, e) {
      if (v.length < 6) this.cerr('Escena.flecha(x1, y1, z1, x2, y2, z2) necesita 6 números: origen y punta', e.line);
      return mundo.crearFlecha(v[0], v[1], v[2], v[3], v[4], v[5]);
    } },
    'Escena.extremo': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.extremo(v[0], v[1], v[2], v[3]); } },
    'Escena.texto': { t: 'int', f(v, t) { return mundo.crearTexto(this.str(v[0], t[0]), v[1] ?? 0, v[2] ?? 1, v[3] ?? 0); } },
    'Escena.cambiarTexto': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.cambiarTexto(v[0], this.str(v[1], t[1])); } },
    'Escena.malla': { t: 'int', f(v, t, e) {
      esMatriz(this, v[0], 'vertices', e, 3);
      esMatriz(this, v[1], 'caras', e);
      return mundo.crearMalla(v[0], v[1]);
    } },
    'Escena.puntos': { t: 'int', f(v, t, e) { esMatriz(this, v[0], 'puntos', e, 3); return mundo.crearPuntos(v[0]); } },
    'Escena.linea': { t: 'int', f(v, t, e) { esMatriz(this, v[0], 'puntos', e, 3); return mundo.crearLinea(v[0]); } },
    'Escena.superficie': { t: 'int', f(v, t, e) { esMatriz(this, v[0], 'alturas', e, 2); return mundo.crearSuperficie(v[0], v[1] ?? 1); } },

    // --------------------------------------------------- transformar
    'Escena.mover': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.mover(v[0], v[1], v[2], v[3]); } },
    'Escena.desplazar': { t: 'void', f(v, t, e) {
      fig(this, v[0], e);
      const p = mundo.posicion(v[0]);
      mundo.mover(v[0], p.x + v[1], p.y + v[2], p.z + v[3]);
    } },
    'Escena.rotar': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.rotar(v[0], v[1] ?? 0, v[2] ?? 0, v[3] ?? 0); } },
    'Escena.escalar': { t: 'void', f(v, t, e) {
      fig(this, v[0], e);
      if (v.length === 2) mundo.escalar(v[0], v[1], v[1], v[1]); else mundo.escalar(v[0], v[1], v[2], v[3]);
    } },
    'Escena.matriz': { t: 'void', f(v, t, e) {
      fig(this, v[0], e);
      const M = v[1];
      esMatriz(this, M, 'la matriz', e);
      const n = M.length;
      if (![2, 3, 4].includes(n) || M.some(r => !r || r.length !== n)) this.jex('IllegalArgumentException', 'Escena.matriz acepta matrices cuadradas de 2x2, 3x3 o 4x4', e.line);
      mundo.ponerMatriz(v[0], M);
    } },
    'Escena.color': { t: 'void', f(v, t, e) { fig(this, v[0], e); if (!mundo.color(v[0], String(v[1]))) this.jex('IllegalArgumentException', `Color no reconocido: "${v[1]}". Prueba con "rojo", "azul"… o "#ff8800"`, e.line); } },
    'Escena.opacidad': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.opacidad(v[0], v[1]); } },
    'Escena.visible': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.figs.get(v[0]).obj.visible = !!v[1]; } },
    'Escena.rastro': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.rastro(v[0], v.length < 2 || !!v[1]); } },
    'Escena.borrar': { t: 'void', f(v, t, e) { fig(this, v[0], e); mundo.borrar(v[0]); } },
    'Escena.limpiar': { t: 'void', f() { mundo.limpiar(); } },
    'Escena.posicion': { t: 'double[]', f(v, t, e) {
      fig(this, v[0], e);
      const p = mundo.posicion(v[0]);
      const a = [p.x, p.y, p.z];
      a.jt = 'double[]';
      return a;
    } },
    'Escena.x': { t: 'double', f(v, t, e) { fig(this, v[0], e); return mundo.posicion(v[0]).x; } },
    'Escena.y': { t: 'double', f(v, t, e) { fig(this, v[0], e); return mundo.posicion(v[0]).y; } },
    'Escena.z': { t: 'double', f(v, t, e) { fig(this, v[0], e); return mundo.posicion(v[0]).z; } },
    'Escena.camara': { t: 'void', f(v) { mundo.camara(v[0], v[1], v[2], v[3] ?? 0, v[4] ?? 0.5, v[5] ?? 0); } },

    // --------------------------------------------------- arrays
    'Escena.ver': { t: 'void', f(v, t, e) {
      if (!Array.isArray(v[0])) this.jex('IllegalArgumentException', 'Escena.ver necesita un array (por ejemplo Escena.ver(m))', e.line);
      mundo.verArray(v[0], e.src[0], v.length >= 3 ? [v[1], v[2]] : null);
    } },
    'Escena.resaltar': { t: 'void', f(v) { mundo.resaltar(v[0], v.slice(1), false); } },
    'Escena.marcar': { t: 'void', f(v) { mundo.resaltar(v[0], v.slice(1), true); } },
    'Escena.desmarcar': { t: 'void', f(v) { mundo.desmarcar(v[0]); } },

    // --------------------------------------------------- Mat
    'Mat.identidad': { t: DD, f(v) { const n = v[0]; const a = matriz(n, n); for (let i = 0; i < n; i++) a[i][i] = 1; return a; } },
    'Mat.multiplicar': { t: DD, f(v, t, e) {
      const [A, B] = v;
      esMatriz(this, A, 'A', e); esMatriz(this, B, 'B', e);
      const n = A.length, m = A[0].length, p = B[0].length;
      if (m !== B.length) this.jex('IllegalArgumentException', `No se pueden multiplicar ${n}x${m} por ${B.length}x${p}: las columnas de A tienen que coincidir con las filas de B`, e.line);
      const C = matriz(n, p);
      for (let i = 0; i < n; i++) for (let j = 0; j < p; j++) { let s = 0; for (let k = 0; k < m; k++) s += A[i][k] * B[k][j]; C[i][j] = s; }
      return C;
    } },
    'Mat.traspuesta': { t: ts => ts[0], f(v) {
      const A = v[0];
      const T = matriz(A[0].length, A.length, A.jt || DD);
      for (let i = 0; i < A.length; i++) for (let j = 0; j < A[0].length; j++) T[j][i] = A[i][j];
      return T;
    } },
    'Mat.det': { t: 'double', f(v, t, e) {
      const A = v[0].map(r => r.slice());
      const n = A.length;
      if (A.some(r => r.length !== n)) this.jex('IllegalArgumentException', 'El determinante solo existe para matrices cuadradas', e.line);
      let d = 1;
      for (let c = 0; c < n; c++) {
        let p = c;
        for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        if (Math.abs(A[p][c]) < 1e-12) return 0;
        if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; d = -d; }
        d *= A[c][c];
        for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; }
      }
      return d;
    } },
    'Mat.rotX': { t: DD, f(v) { const c = Math.cos(v[0]), s = Math.sin(v[0]); return desde([[1, 0, 0], [0, c, -s], [0, s, c]]); } },
    'Mat.rotY': { t: DD, f(v) { const c = Math.cos(v[0]), s = Math.sin(v[0]); return desde([[c, 0, s], [0, 1, 0], [-s, 0, c]]); } },
    'Mat.rotZ': { t: DD, f(v) { const c = Math.cos(v[0]), s = Math.sin(v[0]); return desde([[c, -s, 0], [s, c, 0], [0, 0, 1]]); } },
    'Mat.escala': { t: DD, f(v) { const [x, y = x, z = x] = v; return desde([[x, 0, 0], [0, y, 0], [0, 0, z]]); } },
    'Mat.aplicar': { t: DD, f(v, t, e) {
      const [M, P] = v;
      esMatriz(this, M, 'M', e); esMatriz(this, P, 'puntos', e, 3);
      const R = matriz(P.length, 3);
      for (let i = 0; i < P.length; i++) for (let f = 0; f < 3; f++) R[i][f] = M[f][0] * P[i][0] + M[f][1] * P[i][1] + M[f][2] * P[i][2];
      return R;
    } },
    'Mat.copia': { t: ts => ts[0], f(v) {
      const ir = a => { if (!Array.isArray(a)) return a; const c = a.map(ir); c.jt = a.jt; return c; };
      return ir(v[0]);
    } },
    'Mat.imprimir': { t: 'void', f(v) {
      const A = v[0];
      const dec = (A.jt || '').startsWith('double') || (A.jt || '').startsWith('float');
      const txt = A.map(r => '| ' + r.map(x => (dec ? x.toFixed(2).replace('.', ',') : String(x)).padStart(7)).join(' ') + ' |').join('\n');
      this.h.print(txt + '\n');
    } },

    // --------------------------------------------------- Geo
    'Geo.verticesCubo': { t: DD, f(v) {
      const h = (v[0] ?? 1) / 2;
      return desde([[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h], [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]]);
    } },
    'Geo.carasCubo': { t: II, f() { return desde([[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]], II); } },
    'Geo.verticesPiramide': { t: DD, f(v) {
      const l = v[0] ?? 1, h = l / 2;
      return desde([[-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h], [0, l, 0]]);
    } },
    'Geo.carasPiramide': { t: II, f() { return desde([[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [0, 2, 1], [0, 3, 2]], II); } },
    'Geo.carasRejilla': { t: II, f(v) {
      // Cuadriláteros de una rejilla de filas x cols vértices (sin cerrar)
      const [filas, cols] = v;
      const out = [];
      for (let i = 0; i + 1 < filas; i++) for (let j = 0; j + 1 < cols; j++) {
        const a = i * cols + j;
        out.push([a, a + 1, a + cols + 1, a + cols]);
      }
      return out.length ? desde(out, II) : matriz(0, 4, II);
    } },
  };
}
