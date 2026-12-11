# Matrices en 3D

Laboratorio para estudiar **arrays multidimensionales en Java** viéndolos en 3D.
Escribes (o eliges) un programa Java y la escena lo dibuja mientras se ejecuta:

- cada `int[][]` se ve como un tablero de barras (fila → eje Z, columna → eje X, valor → altura);
- un `int[][][]` se ve como un cubo de capas;
- la línea que se está ejecutando se resalta en el editor, y en 3D se marcan con cursores la celda que se **lee** (azul) y la que se **escribe** (naranja);
- las figuras (cubo, esfera, toro, mallas…) se mueven sobre unos ejes con marcas y un plano con rejilla infinita, para poder medir.

Viene con 23 escenarios: desde «declarar y recorrer» hasta la multiplicación de matrices, el juego de la vida, matrices de rotación, determinantes y mallas paramétricas.

## Cómo se usa

| Acción | Cómo |
|---|---|
| Ejecutar desde el principio | botón **Ejecutar** o `Ctrl + Enter` |
| Ir sentencia a sentencia | **Paso** (con la velocidad en *Manual*) |
| Ver la ejecución en directo mientras escribes | casilla **En directo** |
| Girar / desplazar / acercar la cámara | arrastrar / botón derecho / rueda |
| Mover, rotar o escalar una figura | clic en ella y teclas `W` `E` `R` (`Esc` para soltarla) |
| Encuadrar todo | botón **Centrar** o tecla `F` |
| Ver variables y arrays en memoria | pestaña **Memoria** |
| Editar la matriz 4×4 de una figura | pestaña **Figura** |
| Lista de métodos disponibles | pestaña **Referencia** |

El programa admite una clase con `main` o sentencias sueltas (escenario *Lienzo libre*).
Si declaras `static void animar(double t)`, se llama 60 veces por segundo cuando `main` termina.

### Lo que entiende el intérprete

Es un subconjunto de Java pensado para el tema de arrays: tipos primitivos, `String`, arrays de
cualquier dimensión (también irregulares), `if/switch/for/for-each/while/do`, métodos `static`
(con recursión), `try/catch`, `System.out.printf`, `Math`, `Arrays` e `Integer/Double/Character`.
Reproduce los errores que da `javac` (pérdida de precisión, variable sin inicializar, variable ya
definida…) y las excepciones de la JVM (`ArrayIndexOutOfBoundsException`, `NullPointerException`…),
con su traza y una pista.

No hay objetos propios (`new MiClase()`), herencia ni genéricos: para eso, IntelliJ.

## Ejecutarlo en tu ordenador

Al usar módulos de JavaScript, el navegador no lo abre con doble clic (`file://`); necesita un servidor:

```powershell
cd VisualizadorMatrices3D
python -m http.server 8000
```

y abre <http://localhost:8000>. Three.js y CodeMirror se cargan desde CDN, así que hace falta conexión.

## Publicarlo en GitHub Pages

1. Sube la carpeta a un repositorio de GitHub (puede ser la raíz del repo o una subcarpeta).
2. En el repositorio: **Settings → Pages → Build and deployment → Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En un par de minutos estará en `https://<tu-usuario>.github.io/<repositorio>/` (añade `/VisualizadorMatrices3D/` si está en una subcarpeta).

No necesita compilación: son ficheros estáticos.

## Estructura

```
index.html          página, paneles y referencia de la API
css/estilos.css     estilos (tema claro y oscuro automáticos)
js/app.js           une editor, intérprete y escena; bucle de ejecución
js/interprete.js    lexer + parser + intérprete de Java paso a paso
js/escena.js        mundo 3D (Three.js): rejilla, ejes, figuras, arrays
js/apis.js          clases Escena, Mat y Geo que se usan desde Java
js/escenarios.js    biblioteca de ejemplos
```

## Ampliarlo

**Añadir un escenario:** copia un objeto de `js/escenarios.js` y cambia `id` (letras, números y
guiones; también es el `#enlace` del escenario), `grupo`, `titulo`, `vel` (pasos por segundo al
cargarlo, `Infinity` = instantáneo), `teoria` y `codigo`.

**Añadir un método Java nuevo** (por ejemplo `Mat.inversa`): añade una entrada en `js/apis.js`
con la forma `'Clase.metodo': { t: 'tipoDeRetorno', f(valores, tipos, nodo) { … } }`. Dentro
de `f`, `this` es el intérprete y `this.jex('NombreExcepcion', 'mensaje', nodo.line)` lanza una
excepción de Java. Documéntalo en la pestaña Referencia de `index.html`.

Ideas para más adelante (Ingeniería): inversa y sistemas de ecuaciones (Gauss), valores propios,
cuaterniones, proyección perspectiva con una matriz 4×4, curvas de Bézier a partir de una matriz
de puntos de control.
