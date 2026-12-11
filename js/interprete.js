// =====================================================================
//  interprete.js — Intérprete de un subconjunto de Java ("Java-lite")
//
//  Flujo:  código fuente → lex() → Parser → AST → Interprete
//  El evaluador está hecho con funciones generadoras (function*):
//  cada sentencia hace `yield`, así la interfaz puede ejecutar paso a
//  paso, resaltar la línea y redibujar la escena en tiempo real.
//
//  Para ampliarlo:
//   - Nuevos métodos estáticos (Math.x, Arrays.x…): añádelos a BASE.
//   - Nuevas sentencias: Parser.stmt() + Interprete.exec().
//   - Nuevas expresiones: Parser.unario()/primario() + Interprete.ev() + T().
// =====================================================================

export class ErrorJava extends Error {
  /** tipo: 'compilacion' | 'excepcion'.  nombre: clase de la excepción Java */
  constructor(msg, line, tipo = 'compilacion', nombre = null) {
    super(msg);
    this.line = line;
    this.tipo = tipo;
    this.nombre = nombre;
  }
}

const PRIM = new Set(['int', 'double', 'float', 'long', 'short', 'byte', 'boolean', 'char']);
const KW = new Set([...PRIM, 'void', 'String', 'var', 'new', 'if', 'else', 'for', 'while', 'do', 'return',
  'break', 'continue', 'true', 'false', 'null', 'static', 'public', 'private', 'protected', 'final',
  'class', 'import', 'package', 'switch', 'case', 'default', 'abstract']);
const OPS = ['>>>=', '<<=', '>>=', '>>>', '...', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '==', '!=', '<=', '>=', '&&', '||', '->', '<<', '>>', '::'];
const UNO = '+-*/%=<>!&|^~?:;,.()[]{}@';
const ASG = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=']);
const MODS = ['public', 'private', 'protected', 'static', 'final', 'abstract'];

// ---------------------------------------------------------------- lexer
function lex(src) {
  const toks = [];
  const n = src.length;
  let i = 0, line = 1;
  const at = k => (k < n ? src[k] : '');
  const err = m => { throw new ErrorJava(m, line); };
  const esc = () => {
    i++;
    const e = at(i++);
    switch (e) {
      case 'n': return '\n'; case 't': return '\t'; case 'r': return '\r'; case 'b': return '\b';
      case 'f': return '\f'; case 's': return ' '; case '0': return '\0';
      case '\\': return '\\'; case '"': return '"'; case "'": return "'";
      case 'u': { while (at(i) === 'u') i++; const h = src.slice(i, i + 4); i += 4; return String.fromCharCode(parseInt(h, 16)); }
      default: err(`Secuencia de escape no válida: \\${e}`);
    }
  };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f') { i++; continue; }
    if (c === '/' && at(i + 1) === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && at(i + 1) === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && at(i + 1) === '/')) { if (src[i] === '\n') line++; i++; }
      if (i >= n) err('Comentario /* sin cerrar');
      i += 2; continue;
    }
    const s = i, l = line;
    if (/[\p{L}_$]/u.test(c)) {
      while (i < n && /[\p{L}\p{N}_$]/u.test(src[i])) i++;
      const w = src.slice(s, i);
      toks.push({ t: KW.has(w) ? 'kw' : 'id', v: w, s, e: i, line: l });
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(at(i + 1)))) {
      let dbl = false, v;
      if (c === '0' && /[xX]/.test(at(i + 1))) {
        i += 2; while (/[0-9a-fA-F_]/.test(at(i))) i++;
        v = parseInt(src.slice(s + 2, i).replace(/_/g, ''), 16);
      } else if (c === '0' && /[bB]/.test(at(i + 1))) {
        i += 2; while (/[01_]/.test(at(i))) i++;
        v = parseInt(src.slice(s + 2, i).replace(/_/g, ''), 2);
      } else {
        while (/[0-9_]/.test(at(i))) i++;
        if (at(i) === '.' && /[0-9]/.test(at(i + 1))) { dbl = true; i++; while (/[0-9_]/.test(at(i))) i++; }
        else if (at(i) === '.' && !/[\p{L}_]/u.test(at(i + 1))) { dbl = true; i++; }
        if (/[eE]/.test(at(i)) && /[0-9+-]/.test(at(i + 1))) {
          dbl = true; i++; if (/[+-]/.test(at(i))) i++; while (/[0-9]/.test(at(i))) i++;
        }
        v = Number(src.slice(s, i).replace(/_/g, ''));
      }
      let t = dbl ? 'double' : 'int';
      const suf = at(i);
      if (suf === 'f' || suf === 'F') { t = 'float'; i++; }
      else if (suf === 'd' || suf === 'D') { t = 'double'; i++; }
      else if (suf === 'l' || suf === 'L') { t = 'long'; i++; }
      if (t === 'int' && v > 2147483648) err(`El número ${v} no cabe en un int (máximo 2147483647). Añade L para que sea long.`);
      toks.push({ t: 'num', v, nt: t, s, e: i, line: l });
      continue;
    }
    if (c === '"') {
      i++;
      let out = '';
      while (i < n && src[i] !== '"') {
        if (src[i] === '\n') err('Cadena sin cerrar: falta la comilla "');
        if (src[i] === '\\') out += esc(); else out += src[i++];
      }
      if (i >= n) err('Cadena sin cerrar: falta la comilla "');
      i++;
      toks.push({ t: 'str', v: out, s, e: i, line: l });
      continue;
    }
    if (c === "'") {
      i++;
      const ch = at(i) === '\\' ? esc() : src[i++];
      if (at(i) !== "'") err("Un char va entre comillas simples y tiene un solo carácter, por ejemplo 'a'. Para textos usa comillas dobles.");
      i++;
      toks.push({ t: 'chr', v: ch.charCodeAt(0), s, e: i, line: l });
      continue;
    }
    let op = OPS.find(o => src.startsWith(o, i));
    if (!op && UNO.includes(c)) op = c;
    if (!op) err(`Carácter no válido: «${c}»`);
    i += op.length;
    toks.push({ t: 'op', v: op, s, e: i, line: l });
  }
  toks.push({ t: 'eof', v: null, s: n, e: n, line });
  return toks;
}

// --------------------------------------------------------------- parser
class Parser {
  constructor(src) { this.src = src; this.toks = lex(src); this.p = 0; }
  peek(k = 0) { return this.toks[Math.min(this.p + k, this.toks.length - 1)]; }
  next() { const t = this.peek(); if (this.p < this.toks.length - 1) this.p++; return t; }
  prev() { return this.toks[Math.max(0, this.p - 1)]; }
  is(v) { const t = this.peek(); return t.v === v && (t.t === 'op' || t.t === 'kw' || t.t === 'id'); }
  eat(v) { return this.is(v) ? this.next() : null; }
  fin() { return this.peek().t === 'eof'; }
  err(m, line) { throw new ErrorJava(m, line ?? this.peek().line); }
  expect(v, msg) {
    if (this.is(v)) return this.next();
    const t = this.peek();
    const visto = t.t === 'eof' ? ' antes del final del código' : ` y se encontró «${t.v}»`;
    this.err(msg || `Se esperaba «${v}»${visto}`, v === ';' || v === ')' ? this.prev().line : t.line);
  }
  id() {
    const t = this.peek();
    if (t.t === 'id') return this.next();
    this.err(`Se esperaba un nombre y se encontró «${t.v ?? 'fin del código'}»`);
  }
  mods() {
    const r = { st: false, fin: false };
    for (;;) {
      const t = this.peek();
      if (t.t === 'kw' && MODS.includes(t.v)) { if (t.v === 'static') r.st = true; if (t.v === 'final') r.fin = true; this.next(); continue; }
      if (t.v === '@' && t.t === 'op') { this.next(); this.id(); if (this.is('(')) this.saltarParentesis(); continue; }
      return r;
    }
  }
  saltarParentesis() { let d = 0; do { const t = this.next(); if (t.v === '(') d++; else if (t.v === ')') d--; } while (d > 0 && !this.fin()); }
  esTipo(t) { return (t.t === 'kw' && (PRIM.has(t.v) || t.v === 'String' || t.v === 'var')) || t.t === 'id'; }
  esDecl() {
    let k = 0;
    while (this.peek(k).t === 'kw' && this.peek(k).v === 'final') k++;
    const t = this.peek(k);
    if (!this.esTipo(t)) return false;
    if (t.t === 'kw' && PRIM.has(t.v)) return true;
    let j = k + 1;
    while (this.peek(j).v === '[' && this.peek(j + 1).v === ']') j += 2;
    return this.peek(j).t === 'id';
  }
  esMetodo() {
    const t = this.peek();
    if (!(t.t === 'kw' && t.v === 'void') && !this.esTipo(t)) return false;
    let j = 1;
    while (this.peek(j).v === '[' && this.peek(j + 1).v === ']') j += 2;
    return this.peek(j).t === 'id' && this.peek(j + 1).v === '(';
  }
  tipo() {
    const t = this.next();
    if (!(this.esTipo(t) || (t.t === 'kw' && t.v === 'void'))) this.err(`Se esperaba un tipo (int, double, String…) y se encontró «${t.v}»`, t.line);
    let ty = t.v;
    while (this.is('[') && this.peek(1).v === ']') { this.next(); this.next(); ty += '[]'; }
    if (this.is('<')) this.err('Los genéricos (<…>) no están soportados en este laboratorio');
    return ty;
  }

  programa() {
    const P = { metodos: {}, campos: [], sueltas: [], clase: null };
    while (!this.fin()) {
      const t = this.peek();
      if (t.v === 'package' || t.v === 'import') { while (!this.is(';') && !this.fin()) this.next(); this.eat(';'); continue; }
      const save = this.p;
      this.mods();
      if (this.is('class')) {
        this.next();
        const nm = this.id();
        if (!P.clase) P.clase = nm.v;
        if (this.peek().v === 'extends' || this.peek().v === 'implements') this.err('La herencia (extends/implements) no está soportada');
        this.expect('{');
        this.cuerpoClase(P);
        this.expect('}', 'Falta la llave } que cierra la clase');
        continue;
      }
      if (this.esMetodo()) { this.metodo(P); continue; }
      this.p = save;
      P.sueltas.push(this.stmt());
    }
    return P;
  }
  cuerpoClase(P) {
    while (!this.is('}') && !this.fin()) {
      if (this.eat(';')) continue;
      const m = this.mods();
      if (this.is('class')) this.err('Las clases anidadas no están soportadas');
      if (this.esMetodo()) { this.metodo(P); continue; }
      if (this.esDecl()) { const d = this.decl(m.fin); d.campo = true; this.expect(';'); P.campos.push(d); continue; }
      const t = this.peek();
      if (t.t === 'id' && this.peek(1).v === '(') this.err('Los constructores y los objetos no están soportados: usa métodos static', t.line);
      if (t.v === '{') this.err('Los bloques de inicialización no están soportados', t.line);
      this.err(`No se esperaba «${t.v ?? 'el final'}» dentro de la clase`);
    }
  }
  metodo(P) {
    const line = this.peek().line;
    const ret = this.tipo();
    const nm = this.id();
    this.expect('(');
    const params = [];
    if (!this.is(')')) {
      do {
        this.mods();
        let ty = this.tipo();
        if (this.eat('...')) ty += '[]';
        const pn = this.id();
        while (this.is('[')) { this.next(); this.expect(']'); ty += '[]'; }
        params.push({ ty, n: pn.v });
      } while (this.eat(','));
    }
    this.expect(')');
    if (this.peek().v === 'throws') { this.next(); do this.id(); while (this.eat(',')); }
    const cuerpo = this.bloque();
    const lista = (P.metodos[nm.v] ||= []);
    if (lista.some(m => m.params.length === params.length)) this.err(`El método ${nm.v} ya está definido con ${params.length} parámetro(s)`, line);
    lista.push({ n: nm.v, ret, params, cuerpo, line });
  }

  bloque() {
    const t = this.expect('{');
    const b = [];
    while (!this.is('}') && !this.fin()) b.push(this.stmt());
    this.expect('}', 'Falta una llave } para cerrar el bloque');
    return { k: 'blk', b, line: t.line };
  }
  stmt() {
    const t = this.peek(), line = t.line;
    if (t.t === 'op' && t.v === '{') return this.bloque();
    if (t.t === 'op' && t.v === ';') { this.next(); return { k: 'nop', line }; }
    if (t.t === 'kw') {
      switch (t.v) {
        case 'if': {
          this.next(); this.expect('('); const c = this.expr(); this.expect(')');
          const a = this.stmt(); const b = this.eat('else') ? this.stmt() : null;
          return { k: 'if', c, a, b, line };
        }
        case 'while': { this.next(); this.expect('('); const c = this.expr(); this.expect(')'); return { k: 'while', c, cuerpo: this.stmt(), line }; }
        case 'do': {
          this.next(); const cuerpo = this.stmt(); this.expect('while'); this.expect('(');
          const c = this.expr(); this.expect(')'); this.expect(';');
          return { k: 'do', cuerpo, c, line };
        }
        case 'for': return this.forStmt();
        case 'return': { this.next(); const e = this.is(';') ? null : this.expr(); this.expect(';'); return { k: 'ret', e, line }; }
        case 'break': this.next(); if (this.peek().t === 'id') this.err('break con etiqueta no está soportado'); this.expect(';'); return { k: 'brk', line };
        case 'continue': this.next(); this.expect(';'); return { k: 'cnt', line };
        case 'switch': return this.switchStmt();
        case 'class': this.err('Las clases internas no están soportadas');
        case 'else': this.err('else sin if: revisa las llaves { } del if anterior');
      }
    }
    if (t.t === 'id' && t.v === 'try') return this.tryStmt();
    if (t.t === 'id' && t.v === 'throw') this.err('throw no está soportado todavía');
    if (this.esDecl()) { const d = this.decl(); this.expect(';'); return d; }
    const e = this.expr();
    this.expect(';');
    if (!['asg', 'pre', 'post', 'call'].includes(e.k)) this.err('Esto no es una sentencia: una expresión suelta tiene que asignarse a algo o ser una llamada a un método', line);
    return { k: 'exp', e, line };
  }
  decl(finalDeClase = false) {
    const line = this.peek().line;
    let fin = finalDeClase;
    while (this.peek().t === 'kw' && this.peek().v === 'final') { this.next(); fin = true; }
    const ty = this.tipo();
    const vars = [];
    do {
      const nt = this.id();
      let vty = ty;
      while (this.is('[')) { this.next(); this.expect(']'); vty += '[]'; }
      let init = null;
      if (this.eat('=')) init = this.is('{') ? this.inicializador() : this.expr();
      vars.push({ n: nt.v, ty: vty, init, line: nt.line });
    } while (this.eat(','));
    return { k: 'decl', vars, fin, line };
  }
  forStmt() {
    const line = this.next().line;
    this.expect('(');
    let init = [];
    if (this.esDecl()) {
      const save = this.p;
      while (this.peek().v === 'final') this.next();
      const ty = this.tipo();
      const id = this.id();
      if (this.eat(':')) {
        const e = this.expr(); this.expect(')');
        return { k: 'fore', ty, n: id.v, e, cuerpo: this.stmt(), line };
      }
      this.p = save;
      init = [this.decl()];
    } else if (!this.is(';')) {
      do init.push({ k: 'exp', e: this.expr(), line }); while (this.eat(','));
    }
    this.expect(';');
    const c = this.is(';') ? null : this.expr();
    this.expect(';');
    const upd = [];
    if (!this.is(')')) do upd.push(this.expr()); while (this.eat(','));
    this.expect(')');
    return { k: 'for', init, c, upd, cuerpo: this.stmt(), line };
  }
  switchStmt() {
    const line = this.next().line;
    this.expect('('); const e = this.expr(); this.expect(')'); this.expect('{');
    const casos = [];
    while (!this.is('}') && !this.fin()) {
      let tests;
      if (this.eat('default')) tests = null;
      else { this.expect('case'); tests = []; do tests.push(this.ternario()); while (this.eat(',')); }
      const flecha = !!this.eat('->');
      if (!flecha) this.expect(':');
      const cuerpo = [];
      if (flecha) cuerpo.push(this.stmt());
      else while (!this.is('case') && !this.is('default') && !this.is('}') && !this.fin()) cuerpo.push(this.stmt());
      casos.push({ tests, cuerpo, flecha });
    }
    this.expect('}');
    return { k: 'sw', e, casos, line };
  }
  tryStmt() {
    const line = this.next().line;
    const cuerpo = this.bloque();
    const catches = [];
    let fin = null;
    while (this.peek().v === 'catch') {
      this.next(); this.expect('('); this.mods();
      const tys = [this.id().v];
      while (this.eat('|')) tys.push(this.id().v);
      const n = this.id().v;
      this.expect(')');
      catches.push({ tys, n, cuerpo: this.bloque() });
    }
    if (this.peek().v === 'finally') { this.next(); fin = this.bloque(); }
    if (!catches.length && !fin) this.err('try necesita al menos un catch o un finally', line);
    return { k: 'try', cuerpo, catches, fin, line };
  }

  // ------------------------------------------------------ expresiones
  expr() { return this.asignacion(); }
  asignacion() {
    const l = this.ternario();
    const t = this.peek();
    if (t.t === 'op' && ASG.has(t.v)) {
      this.next();
      if (!['name', 'idx', 'mem'].includes(l.k)) this.err('No se puede asignar un valor a esta expresión', t.line);
      if (this.is('{')) this.err('Un inicializador {…} solo se puede usar al declarar. Usa new int[][]{{…}}', t.line);
      const r = this.asignacion();
      return { k: 'asg', op: t.v, l, r, line: t.line };
    }
    return l;
  }
  ternario() {
    const c = this.binario(0);
    if (this.is('?')) {
      const line = this.next().line;
      const a = this.expr(); this.expect(':'); const b = this.ternario();
      return { k: 'tern', c, a, b, line };
    }
    return c;
  }
  binario(nv) {
    if (nv === PREC.length) return this.unario();
    let l = this.binario(nv + 1);
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && PREC[nv].includes(t.v)) {
        this.next();
        const r = this.binario(nv + 1);
        l = { k: 'bin', op: t.v, l, r, line: t.line };
      } else return l;
    }
  }
  unario() {
    const t = this.peek();
    if (t.t === 'op') {
      if (t.v === '++' || t.v === '--') { this.next(); return { k: 'pre', op: t.v, e: this.unario(), line: t.line }; }
      if (t.v === '-' || t.v === '+' || t.v === '!' || t.v === '~') {
        this.next();
        const e = this.unario();
        if (t.v === '-' && e.k === 'lit' && typeof e.v === 'number') return { ...e, v: -e.v };
        return { k: 'un', op: t.v, e, line: t.line };
      }
      if (t.v === '(') {
        const a = this.peek(1), b = this.peek(2);
        if (a.t === 'kw' && (PRIM.has(a.v) || a.v === 'String') && (b.v === ')' || b.v === '[')) {
          this.next();
          const ty = this.tipo();
          this.expect(')');
          return { k: 'cast', ty, e: this.unario(), line: t.line };
        }
      }
    }
    const ini = this.peek().s;
    return this.postfijo(this.primario(), ini);
  }
  primario() {
    const t = this.next();
    switch (t.t) {
      case 'num': return { k: 'lit', v: t.v, t: t.nt, line: t.line };
      case 'str': return { k: 'lit', v: t.v, t: 'String', line: t.line };
      case 'chr': return { k: 'lit', v: t.v, t: 'char', line: t.line };
      case 'kw':
        if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true', t: 'boolean', line: t.line };
        if (t.v === 'null') return { k: 'lit', v: null, t: 'null', line: t.line };
        if (t.v === 'new') return this.nuevo(t);
        if (t.v === 'String' || PRIM.has(t.v)) return { k: 'name', n: t.v, line: t.line };
        break;
      case 'id':
        if (this.is('(')) { const { args, src } = this.argumentos(); return { k: 'call', o: null, n: t.v, args, src, line: t.line }; }
        return { k: 'name', n: t.v, line: t.line };
      case 'op':
        if (t.v === '(') { const e = this.expr(); this.expect(')'); return e; }
        if (t.v === '{') this.err('Un inicializador {…} solo se puede usar al declarar el array: int[][] m = {{1, 2}, {3, 4}};', t.line);
        break;
    }
    this.err(t.t === 'eof' ? 'El código termina antes de tiempo: ¿falta una llave o un paréntesis?' : `No se esperaba «${t.v}» aquí`, t.line);
  }
  postfijo(e, ini) {
    let src = this.src.slice(ini, this.prev().e);
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && t.v === '[') {
        this.next();
        const i = this.expr();
        this.expect(']');
        e = { k: 'idx', a: e, i, as: src, line: t.line };
      } else if (t.t === 'op' && t.v === '.') {
        this.next();
        const id = this.next();
        if (id.t !== 'id' && id.t !== 'kw') this.err('Se esperaba un nombre después del punto', id.line);
        if (this.is('(')) { const { args, src: as } = this.argumentos(); e = { k: 'call', o: e, osrc: src, n: id.v, args, src: as, line: id.line }; }
        else e = { k: 'mem', o: e, osrc: src, n: id.v, line: id.line };
      } else if (t.t === 'op' && (t.v === '++' || t.v === '--')) {
        this.next();
        e = { k: 'post', op: t.v, e, line: t.line };
      } else return e;
      src = this.src.slice(ini, this.prev().e);
    }
  }
  argumentos() {
    this.expect('(');
    const args = [], src = [];
    if (!this.is(')')) {
      do {
        const s = this.peek().s;
        args.push(this.expr());
        src.push(this.src.slice(s, this.prev().e));
      } while (this.eat(','));
    }
    this.expect(')');
    return { args, src };
  }
  nuevo(t) {
    const base = this.next();
    if (!((base.t === 'kw' && (PRIM.has(base.v) || base.v === 'String')) || base.t === 'id')) this.err('Después de new va un tipo: new int[3][4]', t.line);
    if (!this.is('[')) this.err(`Solo se pueden crear arrays con new (por ejemplo new int[3][4]); los objetos como ${base.v} no están soportados`, t.line);
    const dims = [];
    let vacias = 0;
    while (this.is('[')) {
      this.next();
      if (this.eat(']')) { vacias++; continue; }
      if (vacias > 0) this.err('Las dimensiones con tamaño van primero: new int[3][] es válido, new int[][3] no', t.line);
      dims.push(this.expr());
      this.expect(']');
    }
    const ty = base.v + '[]'.repeat(dims.length + vacias);
    let init = null;
    if (dims.length === 0) {
      if (!this.is('{')) this.err('Falta el tamaño del array: new int[5]', t.line);
      init = this.inicializador();
    } else if (this.is('{')) this.err('No se puede dar tamaño y valores a la vez: usa new int[]{1, 2, 3}', t.line);
    return { k: 'new', ty, dims, init, line: t.line };
  }
  inicializador() {
    const t = this.expect('{');
    const items = [];
    while (!this.is('}')) {
      items.push(this.is('{') ? this.inicializador() : this.expr());
      if (!this.eat(',')) break;
    }
    this.expect('}', 'Falta la llave } del inicializador');
    return { k: 'arr', items, line: t.line };
  }
}
const PREC = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%']];

/** Convierte el código en un programa (AST). Lanza ErrorJava si hay errores de sintaxis. */
export function compilar(src) { return new Parser(src).programa(); }

// ---------------------------------------------------------- utilidades
const RANGO = { byte: 1, short: 2, char: 2, int: 3, long: 4, float: 5, double: 6 };
const esNum = t => t in RANGO;
const esEntero = t => t === 'int' || t === 'long' || t === 'short' || t === 'byte' || t === 'char';
const unario = t => (t === 'byte' || t === 'short' || t === 'char') ? 'int' : t;
function prom(a, b) {
  if (!esNum(a) || !esNum(b)) return esNum(a) ? unario(a) : esNum(b) ? unario(b) : '?';
  if (a === 'double' || b === 'double') return 'double';
  if (a === 'float' || b === 'float') return 'float';
  if (a === 'long' || b === 'long') return 'long';
  return 'int';
}
export function defecto(t) {
  if (t === 'boolean') return false;
  if (PRIM.has(t)) return 0;
  return null;
}
export function fmtDouble(v) {
  if (Number.isNaN(v)) return 'NaN';
  if (!Number.isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity';
  if (v === 0) return Object.is(v, -0) ? '-0.0' : '0.0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e7) { const s = String(v); return s.includes('.') || s.includes('e') ? s : s + '.0'; }
  let [m, ex] = v.toExponential().split('e');
  if (!m.includes('.')) m += '.0';
  return m + 'E' + Number(ex);
}
const ids = new WeakMap();
let nid = 0;
export function idDe(o) { if (!ids.has(o)) ids.set(o, ++nid); return ids.get(o); }
function refArray(a) {
  const t = a.jt || 'int[]';
  const dims = (t.match(/\[\]/g) || []).length;
  const base = t.replace(/\[\]/g, '');
  const code = { int: 'I', double: 'D', boolean: 'Z', char: 'C', long: 'J', float: 'F', short: 'S', byte: 'B' }[base]
    || `L${base === 'String' ? 'java.lang.String' : base};`;
  return '['.repeat(dims) + code + '@' + ((0x1b6d3586 + idDe(a) * 0x9e3779b1) >>> 0).toString(16);
}
const RUNTIME = new Set(['ArrayIndexOutOfBoundsException', 'StringIndexOutOfBoundsException', 'NullPointerException',
  'ArithmeticException', 'NegativeArraySizeException', 'NumberFormatException', 'IllegalArgumentException',
  'IllegalFormatConversionException', 'MissingFormatArgumentException', 'ClassCastException']);
function atrapa(t, n) {
  if (t === n || t === 'Throwable') return true;
  if (t === 'Exception') return n !== 'StackOverflowError';
  if (t === 'RuntimeException') return RUNTIME.has(n);
  if (t === 'IndexOutOfBoundsException') return n.endsWith('IndexOutOfBoundsException');
  if (t === 'IllegalArgumentException') return n === 'NumberFormatException' || n.startsWith('Illegal') || n.startsWith('Missing');
  return false;
}
const CLASES = new Set(['System', 'System.out', 'System.err', 'Math', 'Arrays', 'Integer', 'Double', 'Character', 'String',
  'Thread', 'Boolean', 'Long', 'Escena', 'Mat', 'Geo']);
const CAMPOS = {
  'Math.PI': [Math.PI, 'double'], 'Math.E': [Math.E, 'double'],
  'Integer.MAX_VALUE': [2147483647, 'int'], 'Integer.MIN_VALUE': [-2147483648, 'int'],
  'Double.MAX_VALUE': [Number.MAX_VALUE, 'double'], 'Double.MIN_VALUE': [Number.MIN_VALUE, 'double'],
  'Long.MAX_VALUE': [Number.MAX_SAFE_INTEGER, 'long'], 'Long.MIN_VALUE': [Number.MIN_SAFE_INTEGER, 'long'],
};
const TSTR = {
  length: 'int', charAt: 'char', equals: 'boolean', equalsIgnoreCase: 'boolean', toUpperCase: 'String', toLowerCase: 'String',
  trim: 'String', isEmpty: 'boolean', substring: 'String', indexOf: 'int', lastIndexOf: 'int', contains: 'boolean',
  startsWith: 'boolean', endsWith: 'boolean', compareTo: 'int', replace: 'String', repeat: 'String', concat: 'String',
  split: 'String[]', toCharArray: 'char[]', hashCode: 'int', isBlank: 'boolean', strip: 'String',
};
const BRK = { k: 'brk' }, CNT = { k: 'cnt' };

class Env {
  constructor(p, fr = false) { this.p = p; this.fr = fr; this.v = new Map(); }
  get(n) { for (let e = this; e; e = e.p) { const s = e.v.get(n); if (s) return s; } return null; }
}

// -------------------------------------------------------- intérprete
export class Interprete {
  /**
   * @param prog  resultado de compilar()
   * @param host  { print(texto, esError), builtins: {'Clase.metodo': {f, t}} }
   */
  constructor(prog, host) {
    this.P = prog;
    this.h = host;
    this.B = Object.assign({}, BASE, host.builtins || {});
    this.G = new Env(null, true);
    this.pila = [];
    this.ce = this.G;
    this.mainEnv = null;
    this.accs = [];        // accesos a arrays del último paso: {a, i, k: 'r'|'w'}
    this.clase = prog.clase || 'Main';
  }

  /** Generador principal: campos static, sentencias sueltas y main(). */
  *ejecutar() {
    for (const d of this.P.campos) yield* this.exec(d, this.G);
    for (const s of this.P.sueltas) { const r = yield* this.exec(s, this.G); if (r && r.k === 'ret') return; }
    const ms = this.P.metodos.main;
    if (ms) {
      const m = ms[0];
      const args = []; args.jt = 'String[]';
      yield* this.invocar(m, m.params.length ? [args] : [], m.params.length ? ['String[]'] : [], m.line);
    } else if (!this.P.sueltas.length) {
      this.h.print('(No hay main ni sentencias que ejecutar)\n');
    }
  }
  tiene(n) { return !!this.P.metodos[n]; }

  /** Llama a animar(t[, dt]) de forma síncrona (sin pausas). */
  animar(t, dt) {
    const m = this.P.metodos.animar.find(x => x.params.length <= 2) || this.P.metodos.animar[0];
    const vals = [t, dt].slice(0, m.params.length);
    const g = this.invocar(m, vals, vals.map(() => 'double'), m.line);
    let n = 0;
    for (;;) {
      const r = g.next();
      if (r.done) return;
      if (++n > 400000) throw new ErrorJava('animar() no terminó tras 400 000 pasos: ¿hay un bucle infinito? Dentro de animar no uses while(true) ni Thread.sleep: ya se llama sola 60 veces por segundo.', m.line, 'excepcion', 'Error');
    }
  }

  /** Variables visibles: locales del marco actual (o de main) y static. */
  variables(enCurso) {
    const out = [], vistos = new Set();
    let e = enCurso ? this.ce : (this.mainEnv || this.G);
    while (e) {
      for (const [n, s] of e.v) {
        if (vistos.has(n)) continue;
        vistos.add(n);
        out.push({ n, t: s.t, v: s.v, amb: e === this.G ? 'static' : 'local' });
      }
      if (e === this.G) break;
      e = e.fr ? this.G : e.p;
    }
    return out;
  }
  metodoActual() { return this.pila.length ? this.pila[this.pila.length - 1].m.n : 'main'; }

  // --------------------------------------------------- errores
  cerr(m, line) { throw new ErrorJava(m, line, 'compilacion'); }
  jex(nombre, m, line) {
    const e = new ErrorJava(m, line, 'excepcion', nombre);
    e.traza = this.traza(line);
    throw e;
  }
  traza(line) {
    const out = [];
    let l = line;
    for (let k = this.pila.length - 1; k >= 0; k--) { out.push({ m: this.pila[k].m.n, line: l }); l = this.pila[k].line; }
    if (!out.length) out.push({ m: 'main', line: l });
    return out;
  }
  acc(a, i, k) { if (this.accs.length < 64) this.accs.push({ a, i, k }); }
  def(env, n, t, v, line, fin = false) {
    for (let e = env; e; e = e.p) {
      // En G viven los campos static (se pueden «tapar») y las variables de las sentencias sueltas (no)
      if (e.v.has(n) && (e !== this.G || e.v.get(n).loc)) this.cerr(`La variable ${n} ya está definida en este método`, line);
      if (e.fr) break;
    }
    env.v.set(n, { t, v, f: fin, loc: env === this.G });
  }

  // --------------------------------------------------- sentencias
  *exec(s, env) {
    switch (s.k) {
      case 'blk': {
        const e = new Env(env);
        for (const x of s.b) { const r = yield* this.exec(x, e); if (r) return r; }
        return;
      }
      case 'nop': return;
      case 'decl': {
        this.ce = env;
        if (!s.campo) yield s;
        for (const d of s.vars) {
          let ty = d.ty, v;
          if (d.init) {
            if (d.init.k === 'arr') {
              if (ty === 'var') this.cerr('var no se puede usar con un inicializador {…}', d.line);
              v = yield* this.arrLit(d.init, ty, env);
            } else {
              v = yield* this.ev(d.init, env);
              const vt = this.T(d.init, env);
              if (ty === 'var') { if (vt === 'null' || vt === '?') this.cerr('var necesita un valor con tipo conocido', d.line); ty = vt; }
              v = this.conv(v, vt, ty, d.line);
            }
          } else v = s.campo ? defecto(ty) : undefined;
          if (s.campo && this.G.v.has(d.n)) this.cerr(`El campo ${d.n} ya está definido`, d.line);
          if (s.campo) this.G.v.set(d.n, { t: ty, v, f: s.fin });
          else this.def(env, d.n, ty, v, d.line, s.fin);
        }
        return;
      }
      case 'exp': this.ce = env; yield s; yield* this.ev(s.e, env); return;
      case 'if': {
        this.ce = env; yield s;
        if (yield* this.cond(s.c, env)) return yield* this.exec(s.a, env);
        if (s.b) return yield* this.exec(s.b, env);
        return;
      }
      case 'while':
        for (;;) {
          this.ce = env; yield s;
          if (!(yield* this.cond(s.c, env))) return;
          const r = yield* this.exec(s.cuerpo, env);
          if (r) { if (r.k === 'brk') return; if (r.k === 'ret') return r; }
        }
      case 'do':
        for (;;) {
          const r = yield* this.exec(s.cuerpo, env);
          if (r) { if (r.k === 'brk') return; if (r.k === 'ret') return r; }
          this.ce = env; yield s;
          if (!(yield* this.cond(s.c, env))) return;
        }
      case 'for': {
        const e = new Env(env);
        for (const x of s.init) yield* this.exec(x, e);
        for (;;) {
          this.ce = e; yield s;
          if (s.c && !(yield* this.cond(s.c, e))) return;
          const r = yield* this.exec(s.cuerpo, e);
          if (r) { if (r.k === 'brk') return; if (r.k === 'ret') return r; }
          for (const u of s.upd) yield* this.ev(u, e);
        }
      }
      case 'fore': {
        const a = yield* this.ev(s.e, env);
        const at = this.T(s.e, env);
        if (a === null || a === undefined) this.jex('NullPointerException', `el array del for-each es null`, s.line);
        if (!Array.isArray(a)) this.cerr('for-each (for (tipo x : array)) solo recorre arrays', s.line);
        const et = at.endsWith('[]') ? at.slice(0, -2) : (a.jt ? a.jt.slice(0, -2) : '?');
        const ty = s.ty === 'var' ? et : s.ty;
        for (let k = 0; k < a.length; k++) {
          this.ce = env; yield s;
          const e = new Env(env);
          const v = a[k];
          if (!Array.isArray(v)) this.acc(a, k, 'r');
          this.def(e, s.n, ty, this.conv(v, et, ty, s.line), s.line);
          const r = yield* this.exec(s.cuerpo, e);
          if (r) { if (r.k === 'brk') return; if (r.k === 'ret') return r; }
        }
        return;
      }
      case 'ret': {
        this.ce = env; yield s;
        if (!s.e) return { k: 'ret' };
        const v = yield* this.ev(s.e, env);
        return { k: 'ret', v, t: this.T(s.e, env) };
      }
      case 'brk': this.ce = env; yield s; return BRK;
      case 'cnt': this.ce = env; yield s; return CNT;
      case 'sw': {
        this.ce = env; yield s;
        const v = yield* this.ev(s.e, env);
        let ini = -1, def = -1;
        for (let ci = 0; ci < s.casos.length && ini < 0; ci++) {
          const c = s.casos[ci];
          if (c.tests === null) { def = ci; continue; }
          for (const t of c.tests) { if ((yield* this.ev(t, env)) === v) { ini = ci; break; } }
        }
        if (ini < 0) ini = def;
        if (ini < 0) return;
        const e = new Env(env);
        for (let ci = ini; ci < s.casos.length; ci++) {
          for (const x of s.casos[ci].cuerpo) {
            const r = yield* this.exec(x, e);
            if (r) return r.k === 'brk' ? undefined : r;
          }
          if (s.casos[ci].flecha) return;
        }
        return;
      }
      case 'try': {
        this.ce = env; yield s;
        let r;
        try {
          r = yield* this.exec(s.cuerpo, env);
        } catch (err) {
          if (!(err instanceof ErrorJava) || err.tipo !== 'excepcion') throw err;
          const c = s.catches.find(c => c.tys.some(t => atrapa(t, err.nombre)));
          if (!c) throw err;
          const e = new Env(env);
          e.v.set(c.n, { t: 'Exception', v: { excepcion: err.nombre, msg: err.message } });
          r = yield* this.exec(c.cuerpo, e);
        } finally {
          if (s.fin) { const r2 = yield* this.exec(s.fin, env); if (r2) r = r2; }
        }
        return r;
      }
    }
    this.cerr('Sentencia no soportada', s.line);
  }

  *cond(c, env) {
    const v = yield* this.ev(c, env);
    const t = this.T(c, env);
    if (t !== 'boolean' && t !== '?') this.cerr(`La condición tiene que ser boolean y es ${t}${c.k === 'asg' ? ' (¿has escrito = en lugar de ==?)' : ''}`, c.line);
    return v;
  }

  // --------------------------------------------------- expresiones
  *ev(e, env) {
    switch (e.k) {
      case 'lit': return e.v;
      case 'name': {
        const s = env.get(e.n);
        if (!s) {
          if (CLASES.has(e.n)) this.cerr(`${e.n} es una clase, no una variable`, e.line);
          this.cerr(`No se encuentra el símbolo: variable ${e.n}`, e.line);
        }
        if (s.v === undefined) this.cerr(`La variable ${e.n} puede no haber sido inicializada`, e.line);
        return s.v;
      }
      case 'idx': {
        const a = yield* this.ev(e.a, env);
        const i = yield* this.ev(e.i, env);
        this.indice(e, env);
        this.chk(a, i, e);
        const v = a[i];
        if (!Array.isArray(v)) this.acc(a, i, 'r');
        return v;
      }
      case 'mem': {
        const q = this.qual(e, env);
        if (q) { if (CAMPOS[q]) return CAMPOS[q][0]; this.cerr(`No se encuentra el símbolo: ${q}`, e.line); }
        const o = yield* this.ev(e.o, env);
        if (e.n === 'length') {
          if (o === null || o === undefined) this.jex('NullPointerException', `Cannot read the array length because "${e.osrc}" is null`, e.line);
          if (Array.isArray(o)) return o.length;
          if (typeof o === 'string') this.cerr('En un String la longitud es un método: escribe s.length() con paréntesis', e.line);
        }
        this.cerr(`No se encuentra el símbolo: ${e.n}`, e.line);
      }
      case 'call': return yield* this.llamar(e, env);
      case 'new': {
        if (e.init) return yield* this.arrLit(e.init, e.ty, env);
        const sz = [];
        for (const d of e.dims) {
          const v = yield* this.ev(d, env);
          if (!esEntero(this.T(d, env))) this.cerr('El tamaño de un array tiene que ser un int', e.line);
          sz.push(v);
        }
        let total = 1;
        for (const v of sz) total *= Math.max(v, 1);
        if (total > 2e6) this.cerr('Array demasiado grande para el laboratorio (máximo 2 000 000 de elementos)', e.line);
        return this.mkArr(e.ty, sz, 0, e.line);
      }
      case 'arr': this.cerr('Un inicializador {…} solo se puede usar al declarar', e.line);
      case 'un': {
        const v = yield* this.ev(e.e, env);
        const t = this.T(e.e, env);
        if (e.op === '!') { if (t !== 'boolean') this.cerr('El operador ! solo se aplica a boolean', e.line); return !v; }
        if (!esNum(t)) this.cerr(`El operador ${e.op} no se puede aplicar a ${t}`, e.line);
        if (e.op === '+') return v;
        return this.num(e.op === '-' ? -v : ~v, unario(t));
      }
      case 'pre': case 'post': {
        const r = yield* this.ref(e.e, env);
        if (!esNum(r.t)) this.cerr(`${e.op} solo se aplica a variables numéricas`, e.line);
        const old = this.leer(r, e);
        const nv = this.num(e.op === '++' ? old + 1 : old - 1, r.t);
        this.escribir(r, nv, e);
        return e.k === 'pre' ? nv : old;
      }
      case 'bin': {
        if (e.op === '&&') { if (!(yield* this.ev(e.l, env))) return false; return !!(yield* this.ev(e.r, env)); }
        if (e.op === '||') { if (yield* this.ev(e.l, env)) return true; return !!(yield* this.ev(e.r, env)); }
        const a = yield* this.ev(e.l, env);
        const b = yield* this.ev(e.r, env);
        return this.bin(e.op, a, b, this.T(e.l, env), this.T(e.r, env), e.line);
      }
      case 'tern': {
        const c = yield* this.cond(e.c, env);
        return c ? (yield* this.ev(e.a, env)) : (yield* this.ev(e.b, env));
      }
      case 'asg': {
        const r = yield* this.ref(e.l, env);
        if (e.op === '=') {
          const v = yield* this.ev(e.r, env);
          const nv = this.conv(v, this.T(e.r, env), r.t, e.line);
          this.escribir(r, nv, e);
          return nv;
        }
        const old = this.leer(r, e);
        const b = yield* this.ev(e.r, env);
        let res = this.bin(e.op.slice(0, -1), old, b, r.t, this.T(e.r, env), e.line);
        if (r.t !== 'String') res = this.cast(res, r.t);
        this.escribir(r, res, e);
        return res;
      }
      case 'cast': {
        const v = yield* this.ev(e.e, env);
        return this.cast(v, e.ty, this.T(e.e, env), e.line);
      }
    }
    this.cerr('Expresión no soportada', e.line);
  }

  indice(e, env) {
    const t = this.T(e.i, env);
    if (t !== '?' && !esEntero(t)) this.cerr(`Un índice de array tiene que ser int, no ${t}. Usa un cast: [(int) x]`, e.line);
  }
  chk(a, i, e) {
    if (a === null || a === undefined) this.jex('NullPointerException', `Cannot load from array because "${e.as}" is null`, e.line);
    if (!Array.isArray(a)) this.cerr(`${e.as} no es un array: no se puede usar [ ]`, e.line);
    if (i < 0 || i >= a.length) this.jex('ArrayIndexOutOfBoundsException', `Index ${i} out of bounds for length ${a.length}`, e.line);
  }
  *ref(e, env) {
    if (e.k === 'name') {
      const s = env.get(e.n);
      if (!s) this.cerr(`No se encuentra el símbolo: variable ${e.n}`, e.line);
      return { s, t: s.t, n: e.n };
    }
    if (e.k === 'idx') {
      const a = yield* this.ev(e.a, env);
      const i = yield* this.ev(e.i, env);
      this.indice(e, env);
      this.chk(a, i, e);
      return { a, i, t: this.T(e, env) };
    }
    if (e.k === 'mem' && e.n === 'length') this.cerr('length es de solo lectura: el tamaño de un array no se puede cambiar', e.line);
    this.cerr('No se puede asignar un valor a esta expresión', e.line);
  }
  leer(r, e) {
    if (r.s) { if (r.s.v === undefined) this.cerr(`La variable ${r.n} puede no haber sido inicializada`, e.line); return r.s.v; }
    const v = r.a[r.i];
    this.acc(r.a, r.i, 'r');
    return v;
  }
  escribir(r, v, e) {
    if (r.s) {
      if (r.s.f && r.s.v !== undefined) this.cerr(`No se puede asignar un valor a la variable final ${r.n}`, e.line);
      r.s.v = v;
      return;
    }
    r.a[r.i] = v;
    if (!Array.isArray(v)) this.acc(r.a, r.i, 'w');
  }

  num(v, t) {
    switch (t) {
      case 'int': return v | 0;
      case 'short': return (v << 16) >> 16;
      case 'byte': return (v << 24) >> 24;
      case 'char': return v & 0xFFFF;
      case 'long': return Math.trunc(v);
      case 'float': return Math.fround(v);
      default: return v;
    }
  }
  bin(op, a, b, ta, tb, line) {
    switch (op) {
      case '+':
        if (ta === 'String' || tb === 'String') return this.str(a, ta) + this.str(b, tb);
      // falls through
      case '-': case '*': case '/': case '%': {
        if ((!esNum(ta) && ta !== '?') || (!esNum(tb) && tb !== '?')) this.cerr(`El operador ${op} no se puede aplicar a ${ta} y ${tb}`, line);
        const t = prom(ta, tb);
        const ent = t === 'int' || t === 'long';
        let r;
        if (op === '+') r = a + b;
        else if (op === '-') r = a - b;
        else if (op === '*') r = t === 'int' ? Math.imul(a, b) : a * b;
        else if (op === '/') {
          if (ent) { if (b === 0) this.jex('ArithmeticException', '/ by zero', line); r = Math.trunc(a / b); } else r = a / b;
        } else {
          if (ent && b === 0) this.jex('ArithmeticException', '/ by zero', line);
          r = a % b;
        }
        return this.num(r, t);
      }
      case '==': return a === b;
      case '!=': return a !== b;
      case '<': return a < b;
      case '>': return a > b;
      case '<=': return a <= b;
      case '>=': return a >= b;
      case '&': return ta === 'boolean' ? (a && b) : this.num(a & b, prom(ta, tb));
      case '|': return ta === 'boolean' ? (a || b) : this.num(a | b, prom(ta, tb));
      case '^': return ta === 'boolean' ? (a !== b) : this.num(a ^ b, prom(ta, tb));
      case '<<': return this.num(a << b, unario(ta));
      case '>>': return this.num(a >> b, unario(ta));
      case '>>>': return this.num(a >>> b, unario(ta));
    }
    this.cerr(`Operador ${op} no soportado`, line);
  }
  /** Conversión de asignación (la que hace Java sin cast). */
  conv(v, de, a, line) {
    if (a === de || a === '?' || de === '?' || a === 'var') return v;
    if (esNum(a)) {
      if (de === 'null') this.cerr(`Tipos incompatibles: un ${a} no puede ser null`, line);
      if (!esNum(de)) this.cerr(`Tipos incompatibles: ${de} no se puede convertir a ${a}`, line);
      if (RANGO[de] > RANGO[a] && !(['char', 'byte', 'short'].includes(a) && de === 'int'))
        this.cerr(`Tipos incompatibles: posible pérdida de precisión al convertir de ${de} a ${a}. Si es lo que quieres, usa un cast: (${a})`, line);
      return this.num(v, a);
    }
    if (a === 'boolean' && de !== 'boolean') this.cerr(`Tipos incompatibles: ${de} no se puede convertir a boolean`, line);
    if (a === 'String' && de !== 'String' && de !== 'null') this.cerr(`Tipos incompatibles: ${de} no se puede convertir a String (usa "" + valor o String.valueOf(valor))`, line);
    if (a.endsWith('[]')) {
      if (de === 'null') return null;
      if (de.endsWith('[]') && de !== a) this.cerr(`Tipos incompatibles: ${de} no se puede convertir a ${a}`, line);
      if (!de.endsWith('[]')) this.cerr(`Tipos incompatibles: ${de} no se puede convertir a ${a}`, line);
    }
    return v;
  }
  cast(v, a, de, line) {
    if (esNum(a)) {
      if (typeof v !== 'number') this.cerr(`No se puede convertir ${de || typeof v} a ${a}`, line);
      if (a === 'double') return v;
      if (a === 'float') return Math.fround(v);
      let x = v;
      if (!Number.isInteger(x)) x = Number.isNaN(x) ? 0 : Math.trunc(x);
      if (a === 'int') { if (x > 2147483647) return 2147483647; if (x < -2147483648) return -2147483648; return x | 0; }
      if (a === 'long') return x;
      return this.num(x, a);
    }
    if (a === 'String' && v !== null && typeof v !== 'string') this.jex('ClassCastException', `no se puede convertir a String`, line);
    return v;
  }

  /** Texto de un valor tal como lo imprimiría Java. */
  str(v, t) {
    if (v === null || v === undefined) return 'null';
    if (Array.isArray(v)) return refArray(v);
    if (typeof v === 'object' && v.excepcion) return 'java.lang.' + v.excepcion + (v.msg ? ': ' + v.msg : '');
    switch (t) {
      case 'char': return String.fromCharCode(v);
      case 'double': return fmtDouble(v);
      case 'float': return v === 0 ? '0.0' : fmtDouble(Number(Math.fround(v).toPrecision(7)));
      case 'boolean': return v ? 'true' : 'false';
    }
    return String(v);
  }
  strPrint(v, t) {
    if (Array.isArray(v) && v.jt === 'char[]') return v.map(c => String.fromCharCode(c)).join('');
    return this.str(v, t);
  }
  formato(f, args, tipos, line) {
    if (typeof f !== 'string') this.cerr('El primer argumento de printf/format tiene que ser un String', line);
    let ai = 0;
    return f.replace(/%([-#+ 0,(]*)(\d+)?(?:\.(\d+))?([dfsScbBnxXeE%])/g, (m, fl, w, p, c) => {
      if (c === 'n') return '\n';
      if (c === '%') return '%';
      if (ai >= args.length) this.jex('MissingFormatArgumentException', `Format specifier '${m}'`, line);
      const v = args[ai], t = tipos[ai];
      ai++;
      let s;
      const real = t === 'double' || t === 'float';
      switch (c) {
        case 'd':
          if (real || typeof v !== 'number') this.jex('IllegalFormatConversionException', `d != java.lang.${real ? 'Double' : t === 'String' ? 'String' : 'Object'}`, line);
          s = String(Math.abs(Math.trunc(v)));
          if (fl.includes(',')) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
          if (v < 0) s = '-' + s;
          break;
        case 'f': case 'e': case 'E':
          if (typeof v !== 'number' || (!real && t !== '?')) this.jex('IllegalFormatConversionException', `${c} != java.lang.${t === 'int' ? 'Integer' : t === 'String' ? 'String' : 'Object'}`, line);
          s = c === 'f' ? Math.abs(v).toFixed(p === undefined ? 6 : +p) : Math.abs(v).toExponential(p === undefined ? 6 : +p).replace(/e([+-])(\d)$/, 'e$10$2');
          if (c === 'f' && fl.includes(',')) { const [ent, dec] = s.split('.'); s = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec !== undefined ? '.' + dec : ''); s = s.replace(/\.(\d+)$/, ',$1'); }
          else s = s.replace('.', ',');           // Java en un PC en español usa coma decimal
          if (c === 'E') s = s.toUpperCase();
          if (v < 0 || Object.is(v, -0)) s = '-' + s;
          break;
        case 's': case 'S': s = this.str(v, t); if (p !== undefined) s = s.slice(0, +p); if (c === 'S') s = s.toUpperCase(); break;
        case 'c': s = typeof v === 'number' ? String.fromCharCode(v) : String(v); break;
        case 'b': case 'B': s = String(v === null ? false : typeof v === 'boolean' ? v : true); break;
        case 'x': case 'X': s = (v >>> 0).toString(16); if (c === 'X') s = s.toUpperCase(); break;
      }
      if (fl.includes('+') && typeof v === 'number' && v >= 0 && 'dfeE'.includes(c)) s = '+' + s;
      if (w && s.length < +w) {
        if (fl.includes('-')) s = s.padEnd(+w);
        else if (fl.includes('0') && 'dfeE'.includes(c)) s = s[0] === '-' || s[0] === '+' ? s[0] + s.slice(1).padStart(+w - 1, '0') : s.padStart(+w, '0');
        else s = s.padStart(+w);
      }
      return s;
    });
  }

  mkArr(ty, sz, d, line) {
    const n = sz[d];
    if (n < 0) this.jex('NegativeArraySizeException', String(n), line);
    const a = new Array(n);
    a.jt = ty;
    const et = ty.slice(0, -2);
    if (d + 1 < sz.length) for (let k = 0; k < n; k++) a[k] = this.mkArr(et, sz, d + 1, line);
    else a.fill(defecto(et));
    return a;
  }
  *arrLit(n, ty, env) {
    if (!ty.endsWith('[]')) this.cerr(`Un inicializador {…} solo sirve para arrays, no para ${ty}`, n.line);
    const et = ty.slice(0, -2);
    const a = [];
    a.jt = ty;
    for (const it of n.items) {
      if (it.k === 'arr') a.push(yield* this.arrLit(it, et, env));
      else { const v = yield* this.ev(it, env); a.push(this.conv(v, this.T(it, env), et, it.line)); }
    }
    return a;
  }

  /** Nombre cualificado de una clase conocida (System.out, Math…) o null si es una variable. */
  qual(node, env) {
    if (node.k === 'name') { if (env.get(node.n)) return null; return CLASES.has(node.n) ? node.n : null; }
    if (node.k === 'mem') { const q = this.qual(node.o, env); return q ? q + '.' + node.n : null; }
    return null;
  }

  *llamar(e, env) {
    if (!e.o) {
      const ms = this.P.metodos[e.n];
      if (!ms) this.cerr(`No se encuentra el método ${e.n}(…)${e.n === 'println' ? '. ¿Querías System.out.println?' : ''}`, e.line);
      const m = ms.find(m => m.params.length === e.args.length);
      if (!m) this.cerr(`El método ${e.n} espera ${ms[0].params.length} argumento(s) y recibe ${e.args.length}`, e.line);
      const vals = [];
      for (const a of e.args) vals.push(yield* this.ev(a, env));
      return yield* this.invocar(m, vals, e.args.map(a => this.T(a, env)), e.line);
    }
    const q = this.qual(e.o, env);
    if (q) {
      const clave = q + '.' + e.n;
      if (clave === 'Thread.sleep' || clave === 'Escena.esperar') {
        const ms = yield* this.ev(e.args[0], env);
        yield { dormir: Math.max(0, +ms || 0), line: e.line };
        return;
      }
      const b = this.B[clave];
      if (!b) this.cerr(`No se encuentra el método ${clave}(…). Mira la pestaña Referencia.`, e.line);
      const vals = [];
      for (const a of e.args) vals.push(yield* this.ev(a, env));
      return b.f.call(this, vals, e.args.map(a => this.T(a, env)), e);
    }
    const o = yield* this.ev(e.o, env);
    const vals = [];
    for (const a of e.args) vals.push(yield* this.ev(a, env));
    if (o === null || o === undefined) this.jex('NullPointerException', `Cannot invoke "${e.n}()" because "${e.osrc}" is null`, e.line);
    if (typeof o === 'string') return this.metString(o, e.n, vals, e);
    if (Array.isArray(o)) {
      if (e.n === 'clone') { const c = o.slice(); c.jt = o.jt; return c; }
      if (e.n === 'length') this.cerr('En un array length es un atributo, no un método: escribe m.length (sin paréntesis)', e.line);
      if (e.n === 'equals') return o === vals[0];
    }
    if (o && o.excepcion) {
      if (e.n === 'getMessage') return o.msg;
      if (e.n === 'toString') return this.str(o);
      if (e.n === 'printStackTrace') { this.h.print(this.str(o) + '\n', true); return; }
    }
    this.cerr(`No se puede llamar a ${e.n}() sobre ${e.osrc}`, e.line);
  }
  *invocar(m, vals, tipos, line) {
    if (this.pila.length > 300) this.jex('StackOverflowError', 'demasiadas llamadas anidadas', line);
    const env = new Env(this.G, true);
    m.params.forEach((p, i) => env.v.set(p.n, { t: p.ty, v: this.conv(vals[i], tipos[i], p.ty, line) }));
    if (m.n === 'main' && !this.mainEnv) this.mainEnv = env;
    this.pila.push({ m, env, line });
    try {
      const r = yield* this.exec(m.cuerpo, env);
      if (m.ret === 'void') return undefined;
      if (!r || r.k !== 'ret' || !('v' in r)) this.cerr(`Falta return en el método ${m.n}: tiene que devolver un ${m.ret}`, m.line);
      return this.conv(r.v, r.t, m.ret, line);
    } finally {
      this.pila.pop();
    }
  }
  metString(s, n, v, e) {
    const ch = x => (typeof x === 'number' ? String.fromCharCode(x) : x);
    switch (n) {
      case 'length': return s.length;
      case 'charAt': {
        const i = v[0];
        if (i < 0 || i >= s.length) this.jex('StringIndexOutOfBoundsException', `Index ${i} out of bounds for length ${s.length}`, e.line);
        return s.charCodeAt(i);
      }
      case 'equals': return s === v[0];
      case 'equalsIgnoreCase': return v[0] != null && s.toLowerCase() === String(v[0]).toLowerCase();
      case 'toUpperCase': return s.toUpperCase();
      case 'toLowerCase': return s.toLowerCase();
      case 'trim': case 'strip': return s.trim();
      case 'isEmpty': return s.length === 0;
      case 'isBlank': return s.trim().length === 0;
      case 'substring': {
        const a = v[0], b = v.length > 1 ? v[1] : s.length;
        if (a < 0 || b > s.length || a > b) this.jex('StringIndexOutOfBoundsException', `begin ${a}, end ${b}, length ${s.length}`, e.line);
        return s.substring(a, b);
      }
      case 'indexOf': return s.indexOf(ch(v[0]), v[1] ?? 0);
      case 'lastIndexOf': return s.lastIndexOf(ch(v[0]));
      case 'contains': return s.includes(v[0]);
      case 'startsWith': return s.startsWith(v[0]);
      case 'endsWith': return s.endsWith(v[0]);
      case 'compareTo': {
        const o = String(v[0]);
        for (let k = 0; k < Math.min(s.length, o.length); k++) if (s[k] !== o[k]) return s.charCodeAt(k) - o.charCodeAt(k);
        return s.length - o.length;
      }
      case 'replace': return s.split(ch(v[0])).join(ch(v[1]));
      case 'repeat': return s.repeat(v[0]);
      case 'concat': return s + v[0];
      case 'hashCode': { let h = 0; for (let k = 0; k < s.length; k++) h = (Math.imul(31, h) + s.charCodeAt(k)) | 0; return h; }
      case 'split': {
        const r = s.split(new RegExp(v[0]));
        while (r.length > 1 && r[r.length - 1] === '') r.pop();
        r.jt = 'String[]';
        return r;
      }
      case 'toCharArray': { const r = [...s].map(c => c.charCodeAt(0)); r.jt = 'char[]'; return r; }
    }
    this.cerr(`El método ${n}() de String no está soportado`, e.line);
  }

  /** Tipo estático de una expresión (se cachea en el nodo). */
  T(e, env) {
    if (e._t) return e._t;
    let t;
    switch (e.k) {
      case 'lit': t = e.t; break;
      case 'name': { const s = env.get(e.n); t = s ? s.t : '?'; break; }
      case 'idx': { const at = this.T(e.a, env); t = at.endsWith('[]') ? at.slice(0, -2) : '?'; break; }
      case 'mem': { const q = this.qual(e, env); t = q ? (CAMPOS[q] ? CAMPOS[q][1] : '?') : (e.n === 'length' ? 'int' : '?'); break; }
      case 'call': t = this.Tllamada(e, env); break;
      case 'new': t = e.ty; break;
      case 'un': t = e.op === '!' ? 'boolean' : unario(this.T(e.e, env)); break;
      case 'pre': case 'post': t = this.T(e.e, env); break;
      case 'bin': {
        const a = this.T(e.l, env), b = this.T(e.r, env);
        if (['==', '!=', '<', '>', '<=', '>=', '&&', '||'].includes(e.op)) t = 'boolean';
        else if (e.op === '+' && (a === 'String' || b === 'String')) t = 'String';
        else if ((e.op === '&' || e.op === '|' || e.op === '^') && a === 'boolean') t = 'boolean';
        else if (e.op === '<<' || e.op === '>>' || e.op === '>>>') t = unario(a);
        else t = prom(a, b);
        break;
      }
      case 'tern': {
        const a = this.T(e.a, env), b = this.T(e.b, env);
        t = esNum(a) && esNum(b) ? prom(a, b) : (a === 'null' ? b : a);
        break;
      }
      case 'asg': t = this.T(e.l, env); break;
      case 'cast': t = e.ty; break;
      default: t = '?';
    }
    if (t !== '?') e._t = t;
    return t;
  }
  Tllamada(e, env) {
    if (!e.o) {
      const ms = this.P.metodos[e.n];
      if (!ms) return '?';
      return (ms.find(m => m.params.length === e.args.length) || ms[0]).ret;
    }
    const q = this.qual(e.o, env);
    if (q) {
      const b = this.B[q + '.' + e.n];
      if (!b) return '?';
      return typeof b.t === 'function' ? b.t(e.args.map(a => this.T(a, env))) : b.t;
    }
    const ot = this.T(e.o, env);
    if (ot === 'String') return TSTR[e.n] || '?';
    if (ot.endsWith('[]') && e.n === 'clone') return ot;
    if (e.n === 'equals') return 'boolean';
    if (e.n === 'getMessage' || e.n === 'toString') return 'String';
    return '?';
  }
}

// ------------------------------------------------- biblioteca estándar
const mk = (f, t) => ({ f, t });
const D = 'double', I = 'int', S = 'String', BO = 'boolean', V = 'void';
const M1 = fn => mk(v => fn(v[0]), D);
const tipoElem = (a, t) => (a && a.jt ? a.jt : t || '?[]').slice(0, -2);
const imprimir = function (v, t, e, salto) {
  const err = e.o && e.o.k === 'mem' && e.o.n === 'err';
  if (!v.length) { if (!salto) this.cerr('print necesita un argumento', e.line); this.h.print('\n', err); return; }
  this.h.print(this.strPrint(v[0], t[0]) + (salto ? '\n' : ''), err);
};
const BASE = {
  'System.out.println': mk(function (v, t, e) { imprimir.call(this, v, t, e, true); }, V),
  'System.out.print': mk(function (v, t, e) { imprimir.call(this, v, t, e, false); }, V),
  'System.err.println': mk(function (v, t, e) { imprimir.call(this, v, t, e, true); }, V),
  'System.err.print': mk(function (v, t, e) { imprimir.call(this, v, t, e, false); }, V),
  'System.out.printf': mk(function (v, t, e) { this.h.print(this.formato(v[0], v.slice(1), t.slice(1), e.line)); }, V),
  'System.out.format': mk(function (v, t, e) { this.h.print(this.formato(v[0], v.slice(1), t.slice(1), e.line)); }, V),
  'String.format': mk(function (v, t, e) { return this.formato(v[0], v.slice(1), t.slice(1), e.line); }, S),
  'String.valueOf': mk(function (v, t) { return this.strPrint(v[0], t[0]); }, S),
  'String.join': mk(function (v) { return (Array.isArray(v[1]) ? v[1] : v.slice(1)).join(v[0]); }, S),
  'System.currentTimeMillis': mk(() => Date.now(), 'long'),
  'System.nanoTime': mk(() => Math.round(performance.now() * 1e6), 'long'),
  'System.arraycopy': mk(function (v, t, e) {
    const [src, sp, dst, dp, n] = v;
    if (!src || !dst) this.jex('NullPointerException', 'arraycopy con un array null', e.line);
    if (sp < 0 || dp < 0 || n < 0 || sp + n > src.length || dp + n > dst.length)
      this.jex('ArrayIndexOutOfBoundsException', `arraycopy: last index ${Math.max(sp, dp) + n} out of bounds`, e.line);
    const tmp = src.slice(sp, sp + n);
    for (let k = 0; k < n; k++) { dst[dp + k] = tmp[k]; this.acc(dst, dp + k, 'w'); }
  }, V),
  'Math.abs': mk(v => Math.abs(v[0]), ts => unario(ts[0])),
  'Math.max': mk(v => Math.max(v[0], v[1]), ts => prom(ts[0], ts[1])),
  'Math.min': mk(v => Math.min(v[0], v[1]), ts => prom(ts[0], ts[1])),
  'Math.pow': mk(v => Math.pow(v[0], v[1]), D),
  'Math.sqrt': M1(Math.sqrt), 'Math.cbrt': M1(Math.cbrt), 'Math.sin': M1(Math.sin), 'Math.cos': M1(Math.cos),
  'Math.tan': M1(Math.tan), 'Math.asin': M1(Math.asin), 'Math.acos': M1(Math.acos), 'Math.atan': M1(Math.atan),
  'Math.exp': M1(Math.exp), 'Math.log': M1(Math.log), 'Math.log10': M1(Math.log10), 'Math.floor': M1(Math.floor),
  'Math.ceil': M1(Math.ceil), 'Math.signum': M1(Math.sign), 'Math.rint': M1(x => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : r; }),
  'Math.toRadians': M1(x => x * Math.PI / 180), 'Math.toDegrees': M1(x => x * 180 / Math.PI),
  'Math.hypot': mk(v => Math.hypot(v[0], v[1]), D), 'Math.atan2': mk(v => Math.atan2(v[0], v[1]), D),
  'Math.random': mk(() => Math.random(), D),
  'Math.round': mk(v => Math.floor(v[0] + 0.5), ts => (ts[0] === 'float' ? I : 'long')),
  'Math.floorMod': mk(v => ((v[0] % v[1]) + v[1]) % v[1], ts => prom(ts[0], ts[1])),
  'Math.floorDiv': mk(v => Math.floor(v[0] / v[1]), ts => prom(ts[0], ts[1])),
  'Integer.parseInt': mk(function (v, t, e) {
    const s = String(v[0]).trim();
    if (!/^[+-]?\d+$/.test(s)) this.jex('NumberFormatException', `For input string: "${v[0]}"`, e.line);
    return parseInt(s, 10) | 0;
  }, I),
  'Integer.valueOf': mk(function (v, t, e) { return typeof v[0] === 'number' ? v[0] : BASE['Integer.parseInt'].f.call(this, v, t, e); }, I),
  'Integer.toString': mk(v => String(v[0]), S),
  'Integer.toBinaryString': mk(v => (v[0] >>> 0).toString(2), S),
  'Integer.max': mk(v => Math.max(v[0], v[1]), I), 'Integer.min': mk(v => Math.min(v[0], v[1]), I),
  'Integer.sum': mk(v => (v[0] + v[1]) | 0, I),
  'Double.parseDouble': mk(function (v, t, e) {
    const x = Number(String(v[0]).trim());
    if (String(v[0]).trim() === '' || Number.isNaN(x)) this.jex('NumberFormatException', `For input string: "${v[0]}"`, e.line);
    return x;
  }, D),
  'Double.toString': mk(v => fmtDouble(v[0]), S),
  'Double.compare': mk(v => Math.sign(v[0] - v[1]), I),
  'Character.isDigit': mk(v => /\p{Nd}/u.test(String.fromCharCode(v[0])), BO),
  'Character.isLetter': mk(v => /\p{L}/u.test(String.fromCharCode(v[0])), BO),
  'Character.isLetterOrDigit': mk(v => /[\p{L}\p{Nd}]/u.test(String.fromCharCode(v[0])), BO),
  'Character.isUpperCase': mk(v => /\p{Lu}/u.test(String.fromCharCode(v[0])), BO),
  'Character.isLowerCase': mk(v => /\p{Ll}/u.test(String.fromCharCode(v[0])), BO),
  'Character.isWhitespace': mk(v => /\s/.test(String.fromCharCode(v[0])), BO),
  'Character.toUpperCase': mk(v => String.fromCharCode(v[0]).toUpperCase().charCodeAt(0), 'char'),
  'Character.toLowerCase': mk(v => String.fromCharCode(v[0]).toLowerCase().charCodeAt(0), 'char'),
  'Character.getNumericValue': mk(v => parseInt(String.fromCharCode(v[0]), 36) || -1, I),
  'Arrays.toString': mk(function (v, t) {
    const a = v[0];
    if (a === null) return 'null';
    const et = tipoElem(a, t[0]);
    return '[' + a.map(x => this.str(x, et)).join(', ') + ']';
  }, S),
  'Arrays.deepToString': mk(function (v, t) {
    const ir = (a, ty) => {
      if (a === null || a === undefined) return 'null';
      if (!Array.isArray(a)) return this.str(a, ty);
      const et = (a.jt || ty || '?[]').slice(0, -2);
      return '[' + a.map(x => ir(x, et)).join(', ') + ']';
    };
    return ir(v[0], t[0]);
  }, S),
  'Arrays.fill': mk(function (v, t, e) {
    const a = v[0];
    if (!a) this.jex('NullPointerException', 'Arrays.fill con un array null', e.line);
    const et = tipoElem(a, t[0]);
    const x = this.conv(v[v.length - 1], t[t.length - 1], et, e.line);
    const [ini, fin] = v.length === 4 ? [v[1], v[2]] : [0, a.length];
    for (let k = ini; k < fin; k++) { a[k] = x; this.acc(a, k, 'w'); }
  }, V),
  'Arrays.sort': mk(function (v) {
    const a = v[0];
    const ord = a.slice().sort((x, y) => (typeof x === 'string' ? (x < y ? -1 : x > y ? 1 : 0) : x - y));
    for (let k = 0; k < a.length; k++) { a[k] = ord[k]; this.acc(a, k, 'w'); }
  }, V),
  'Arrays.copyOf': mk(function (v) {
    const a = v[0], n = v[1];
    const r = new Array(n).fill(defecto(tipoElem(a)));
    for (let k = 0; k < Math.min(n, a.length); k++) r[k] = a[k];
    r.jt = a.jt;
    return r;
  }, ts => ts[0]),
  'Arrays.equals': mk(v => !!v[0] && !!v[1] && v[0].length === v[1].length && v[0].every((x, k) => x === v[1][k]), BO),
  'Boolean.parseBoolean': mk(v => String(v[0]).toLowerCase() === 'true', BO),
};
