// =====================================================================
//  escenarios.js — Biblioteca de ejemplos. Para añadir uno nuevo copia
//  un objeto y cambia id (letras, números y guiones), grupo, titulo,
//  vel (pasos por segundo al cargarlo; Infinity = instantáneo),
//  teoria (qué observar) y codigo (Java).
// =====================================================================

export const ESCENARIOS = [
  // ------------------------------------------------------------ 1
  {
    id: 'bienvenida', grupo: 'Empieza aquí', titulo: 'Bienvenida: figuras que recorren los ejes', vel: 60,
    teoria: 'Una matriz pos[3][3] guarda una fila por figura y tres columnas {x, y, z}. Cuando main termina, animar(t) se ejecuta 60 veces por segundo y mueve cada figura por su eje. Haz clic en una figura para arrastrarla y ver su matriz 4×4 en la pestaña Figura.',
    codigo: `// Tres figuras recorren los ejes X, Y y Z mientras
// una matriz se rellena celda a celda.
public class Bienvenida {

    // Una fila por figura y tres columnas: {x, y, z}
    static double[][] pos = new double[3][3];
    static int[] figuras = new int[3];
    static int toro;

    public static void main(String[] args) {
        int[][] tabla = new int[4][6];
        Escena.ver(tabla, 3, -7);

        figuras[0] = Escena.cubo(0, 0.5, 0);           // eje X
        figuras[1] = Escena.esfera(0, 1, 0, 0.45);     // eje Y
        figuras[2] = Escena.cono(0, 0.5, 0, 0.45, 1);  // eje Z
        for (int k = 0; k < figuras.length; k++) {
            Escena.rastro(figuras[k], true);
        }
        toro = Escena.toro(-5, 1.5, -5, 0.9, 0.28);

        // Tabla de multiplicar: tabla[i][j] = (i + 1) * (j + 1)
        for (int i = 0; i < tabla.length; i++) {
            for (int j = 0; j < tabla[i].length; j++) {
                tabla[i][j] = (i + 1) * (j + 1);
            }
        }
        System.out.println("tabla tiene " + tabla.length + " filas y "
                + tabla[0].length + " columnas");
        System.out.println("Haz clic en una figura para moverla o ver su matriz.");
    }

    // Se llama sola 60 veces por segundo cuando main termina
    static void animar(double t) {
        pos[0][0] = 4 * Math.sin(t);                // x del cubo
        pos[0][1] = 0.5;
        pos[1][1] = 2.2 + 1.7 * Math.sin(t * 1.3);  // y de la esfera
        pos[2][1] = 0.5;
        pos[2][2] = 4 * Math.cos(t * 0.8);          // z del cono
        for (int k = 0; k < figuras.length; k++) {
            Escena.mover(figuras[k], pos[k][0], pos[k][1], pos[k][2]);
        }
        Escena.rotar(toro, t, t * 0.7, 0);
    }
}
`,
  },
  {
    id: 'libre', grupo: 'Empieza aquí', titulo: 'Lienzo libre (sin clase ni main)', vel: 20,
    teoria: 'Aquí puedes escribir sentencias sueltas: se ejecutan de arriba abajo, como dentro de un main. Las variables de primer nivel valen también dentro de animar(). Prueba a cambiar números y mira cómo cambia la escena en directo.',
    codigo: `// Escribe sin clase ni main: estas sentencias se ejecutan directamente.
int[][] m = new int[3][3];
Escena.ver(m);
for (int i = 0; i < m.length; i++) {
    m[i][i] = i + 1;
}
int c = Escena.cubo(0, 0.5, 4);
int e = Escena.esfera(0, 0.5, 4, 0.4);

void animar(double t) {
    Escena.mover(c, 3 * Math.sin(t), 0.5, 4);
    Escena.mover(e, -3 * Math.sin(t), 0.5 + Math.abs(Math.sin(t * 2)), 4);
    m[1][1] = (int) (3 + 2 * Math.sin(t * 2));
}
`,
  },

  // ------------------------------------------------------------ 2
  {
    id: 'recorrer', grupo: 'Matrices: lo básico', titulo: 'Declarar, crear y recorrer', vel: 8,
    teoria: 'Un int[][] es un array de arrays: m.length cuenta las filas y m[i].length las columnas de la fila i. En la escena, el índice de fila i avanza por el eje Z y el de columna j por el eje X; la altura de cada barra es el valor. Pon la velocidad en Manual y pulsa Paso para seguir el recorrido.',
    codigo: `public class Recorrer {
    public static void main(String[] args) {
        // 1) Declarar y crear: 3 filas y 4 columnas, todo a 0
        int[][] m = new int[3][4];
        Escena.ver(m);

        System.out.println("Filas:    m.length    = " + m.length);
        System.out.println("Columnas: m[0].length = " + m[0].length);

        // 2) Recorrer por filas: i elige la fila, j la columna
        int contador = 1;
        for (int i = 0; i < m.length; i++) {
            for (int j = 0; j < m[i].length; j++) {
                m[i][j] = contador;
                contador++;
            }
        }

        // 3) Mostrar como tabla
        for (int i = 0; i < m.length; i++) {
            for (int j = 0; j < m[i].length; j++) {
                System.out.print(m[i][j] + "\\t");
            }
            System.out.println();
        }
        System.out.println(Arrays.deepToString(m));
    }
}
`,
  },
  {
    id: 'inicializador', grupo: 'Matrices: lo básico', titulo: 'Inicializador {{…}} y medias por fila', vel: 20,
    teoria: 'Con llaves anidadas creas y rellenas la matriz a la vez: cada {…} interior es una fila. El for-each (for (int nota : notas[i])) recorre una fila entera sin índices. Fíjate en el cast (double) suma: sin él la división sería entera.',
    codigo: `public class Notas {
    public static void main(String[] args) {
        // Cada fila es un alumno y cada columna una asignatura
        int[][] notas = {
            {7, 5, 9, 6},
            {4, 8, 6, 5},
            {10, 3, 7, 9},
            {6, 6, 8, 7}
        };
        double[] medias = new double[notas.length];
        Escena.ver(notas);
        Escena.ver(medias, 6, 0);

        for (int i = 0; i < notas.length; i++) {
            int suma = 0;
            for (int nota : notas[i]) {    // recorre la fila i
                suma += nota;
            }
            medias[i] = (double) suma / notas[i].length;
            System.out.printf("Alumno %d: media %.2f%n", i, medias[i]);
        }
        System.out.println("medias = " + Arrays.toString(medias));
    }
}
`,
  },
  {
    id: 'orden', grupo: 'Matrices: lo básico', titulo: 'Recorrido por filas frente a por columnas', vel: 20,
    teoria: 'El mismo contador rellena dos matrices iguales. En la primera el bucle exterior recorre filas; en la segunda, columnas. Los números muestran el orden en que se visitó cada celda: en memoria Java guarda cada fila como un array independiente.',
    codigo: `public class Orden {
    public static void main(String[] args) {
        int[][] porFilas = new int[4][5];
        int[][] porColumnas = new int[4][5];
        Escena.ver(porFilas, 0, 0);
        Escena.ver(porColumnas, 7, 0);

        int paso = 1;
        for (int i = 0; i < 4; i++) {        // fila a fila
            for (int j = 0; j < 5; j++) {
                porFilas[i][j] = paso++;
            }
        }

        paso = 1;
        for (int j = 0; j < 5; j++) {        // columna a columna
            for (int i = 0; i < 4; i++) {
                porColumnas[i][j] = paso++;
            }
        }
        System.out.println(Arrays.deepToString(porFilas));
        System.out.println(Arrays.deepToString(porColumnas));
    }
}
`,
  },
  {
    id: 'pascal', grupo: 'Matrices: lo básico', titulo: 'Matriz irregular: triángulo de Pascal', vel: 20,
    teoria: 'new int[n][] solo crea el array de filas: cada fila vale null (se ve en rojo) hasta que haces p[i] = new int[i + 1]. Así cada fila puede tener un tamaño distinto. Si accedes a una fila null, Java lanza NullPointerException.',
    codigo: `public class Pascal {
    public static void main(String[] args) {
        int n = 8;
        int[][] p = new int[n][];      // filas sin crear: todas null
        Escena.ver(p);

        for (int i = 0; i < n; i++) {
            p[i] = new int[i + 1];     // cada fila con su propio tamaño
            p[i][0] = 1;
            p[i][i] = 1;
            for (int j = 1; j < i; j++) {
                p[i][j] = p[i - 1][j - 1] + p[i - 1][j];
            }
        }

        for (int[] fila : p) {
            System.out.println(Arrays.toString(fila));
        }
        System.out.println("La fila 5 tiene " + p[5].length + " elementos");
    }
}
`,
  },
  {
    id: 'diagonales', grupo: 'Matrices: lo básico', titulo: 'Diagonales y traza', vel: 20,
    teoria: 'En una matriz cuadrada la diagonal principal cumple i == j y la secundaria i + j == N - 1. La traza es la suma de la diagonal principal. El centro está en las dos diagonales, por eso vale 3.',
    codigo: `public class Diagonales {
    public static void main(String[] args) {
        final int N = 7;
        int[][] m = new int[N][N];
        Escena.ver(m);

        for (int i = 0; i < N; i++) {
            m[i][i] = 2;              // diagonal principal: fila == columna
            m[i][N - 1 - i] += 1;     // diagonal secundaria: i + j == N - 1
        }

        int traza = 0;
        for (int i = 0; i < N; i++) {
            traza += m[i][i];
        }
        System.out.println("Traza (suma de la diagonal) = " + traza);
        for (int[] fila : m) System.out.println(Arrays.toString(fila));
    }
}
`,
  },
  {
    id: 'traspuesta', grupo: 'Matrices: lo básico', titulo: 'Traspuesta: filas por columnas', vel: 20,
    teoria: 'La traspuesta intercambia filas y columnas: t[j][i] = a[i][j]. Una matriz de 3×5 se convierte en una de 5×3. Observa cómo el cursor azul lee a[i][j] y el naranja escribe en t[j][i].',
    codigo: `public class Traspuesta {
    public static void main(String[] args) {
        int[][] a = {
            {1, 2, 3, 4, 5},
            {6, 7, 8, 9, 10},
            {11, 12, 13, 14, 15}
        };
        // 3x5  ->  5x3
        int[][] t = new int[a[0].length][a.length];
        Escena.ver(a, 0, 0);
        Escena.ver(t, 8, 0);

        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < a[i].length; j++) {
                t[j][i] = a[i][j];
            }
        }
        System.out.println("a: " + a.length + "x" + a[0].length
                + "   t: " + t.length + "x" + t[0].length);
        System.out.println(Arrays.deepToString(t));
    }
}
`,
  },

  // ------------------------------------------------------------ 3
  {
    id: 'maximo', grupo: 'Algoritmos con matrices', titulo: 'Buscar el máximo y sumar por filas', vel: 20,
    teoria: 'Para buscar el máximo se recorre toda la matriz guardando la posición del mejor valor visto. Escena.resaltar marca esa celda con una flecha dorada cada vez que cambia. Después se suma cada fila en un array 1D.',
    codigo: `public class Maximo {
    public static void main(String[] args) {
        int[][] ventas = new int[5][7];        // 5 tiendas x 7 días
        for (int i = 0; i < ventas.length; i++)
            for (int j = 0; j < ventas[i].length; j++)
                ventas[i][j] = 1 + (int) (Math.random() * 9);
        Escena.ver(ventas);

        int filaMax = 0, colMax = 0;
        Escena.resaltar(ventas, 0, 0);
        for (int i = 0; i < ventas.length; i++) {
            for (int j = 0; j < ventas[i].length; j++) {
                if (ventas[i][j] > ventas[filaMax][colMax]) {
                    filaMax = i;
                    colMax = j;
                    Escena.resaltar(ventas, i, j);   // nuevo máximo
                }
            }
        }
        System.out.println("Máximo: " + ventas[filaMax][colMax]
                + " en la tienda " + filaMax + ", día " + colMax);

        int[] totales = new int[ventas.length];
        Escena.ver(totales, 10, 0);
        for (int i = 0; i < ventas.length; i++)
            for (int j = 0; j < ventas[i].length; j++)
                totales[i] += ventas[i][j];
        System.out.println("Totales por tienda: " + Arrays.toString(totales));
    }
}
`,
  },
  {
    id: 'producto', grupo: 'Algoritmos con matrices', titulo: 'Multiplicación de matrices paso a paso', vel: 3,
    teoria: 'c[i][j] es la fila i de a multiplicada por la columna j de b: suma de a[i][k] * b[k][j]. Para multiplicar, las columnas de a tienen que ser tantas como las filas de b (2×3 · 3×2 = 2×2). Los contornos azules marcan qué celdas se leen en cada paso.',
    codigo: `public class Producto {
    public static void main(String[] args) {
        int[][] a = {
            {1, 2, 3},
            {4, 5, 6}
        };                       // 2 x 3
        int[][] b = {
            {7, 8},
            {9, 1},
            {2, 3}
        };                       // 3 x 2
        int[][] c = new int[a.length][b[0].length];   // 2 x 2
        Escena.ver(a, 0, 0);
        Escena.ver(b, 5, 0);
        Escena.ver(c, 9, 0);

        // c[i][j] = fila i de a  ·  columna j de b
        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < b[0].length; j++) {
                for (int k = 0; k < b.length; k++) {
                    c[i][j] += a[i][k] * b[k][j];
                }
                System.out.println("c[" + i + "][" + j + "] = " + c[i][j]);
            }
        }
        System.out.println(Arrays.deepToString(c));
    }
}
`,
  },
  {
    id: 'burbuja', grupo: 'Algoritmos con matrices', titulo: 'Ordenar cada fila (burbuja)', vel: 60,
    teoria: 'En el for-each, fila es una referencia a m[i]: al ordenar fila se ordena la matriz. Cada pasada de la burbuja lleva el mayor al final de la fila; mira los contornos para ver cada comparación e intercambio.',
    codigo: `public class OrdenarFilas {
    public static void main(String[] args) {
        int[][] m = new int[5][9];
        for (int i = 0; i < m.length; i++)
            for (int j = 0; j < m[i].length; j++)
                m[i][j] = 1 + (int) (Math.random() * 10);
        Escena.ver(m);

        for (int[] fila : m) {           // fila apunta a m[i]
            for (int pasada = 0; pasada < fila.length - 1; pasada++) {
                for (int j = 0; j < fila.length - 1 - pasada; j++) {
                    if (fila[j] > fila[j + 1]) {
                        int tmp = fila[j];
                        fila[j] = fila[j + 1];
                        fila[j + 1] = tmp;
                    }
                }
            }
        }
        for (int[] fila : m) System.out.println(Arrays.toString(fila));
    }
}
`,
  },
  {
    id: 'girar', grupo: 'Algoritmos con matrices', titulo: 'Girar una imagen 90°', vel: Infinity,
    teoria: 'Una imagen es una matriz de píxeles. Girar 90° en sentido horario es g[j][n-1-i] = img[i][j]. Se copia valor a valor (no img = g) para que la escena siga mostrando el mismo array. Pulsa la vista Arriba para verlo como una imagen.',
    codigo: `public class Girar {
    public static void main(String[] args) throws InterruptedException {
        int[][] img = {
            {0, 0, 0, 0, 0, 0, 0},
            {0, 3, 3, 3, 3, 3, 0},
            {0, 3, 0, 0, 0, 0, 0},
            {0, 3, 3, 3, 3, 0, 0},
            {0, 3, 0, 0, 0, 0, 0},
            {0, 3, 0, 0, 0, 0, 0},
            {0, 0, 0, 0, 0, 0, 0}
        };
        Escena.ver(img);
        int n = img.length;
        int giros = 0;
        while (true) {
            Thread.sleep(1000);
            int[][] g = new int[n][n];
            for (int i = 0; i < n; i++)
                for (int j = 0; j < n; j++)
                    g[j][n - 1 - i] = img[i][j];     // giro horario
            for (int i = 0; i < n; i++)
                for (int j = 0; j < n; j++)
                    img[i][j] = g[i][j];             // copiar valores
            giros++;
            System.out.println("Giro " + giros + " (" + (giros * 90 % 360) + "°)");
        }
    }
}
`,
  },
  {
    id: 'vida', grupo: 'Algoritmos con matrices', titulo: 'Juego de la vida de Conway', vel: Infinity,
    teoria: 'Cada celda de un boolean[][] vive o muere según sus 8 vecinas. Se calcula la generación nueva en otra matriz y se copia con System.arraycopy. Si hicieras celdas = nueva, la escena seguiría mostrando el array antiguo: Escena.ver sigue a ese objeto, no al nombre de la variable.',
    codigo: `public class Vida {
    static final int N = 22;
    static boolean[][] celdas = new boolean[N][N];

    public static void main(String[] args) throws InterruptedException {
        // Un planeador en la esquina y una zona aleatoria en el centro
        celdas[1][2] = true; celdas[2][3] = true;
        celdas[3][1] = true; celdas[3][2] = true; celdas[3][3] = true;
        for (int i = 8; i < 15; i++)
            for (int j = 8; j < 15; j++)
                celdas[i][j] = Math.random() < 0.45;
        Escena.ver(celdas);

        int generacion = 0;
        while (true) {
            Thread.sleep(150);
            boolean[][] nueva = siguiente(celdas);
            for (int i = 0; i < N; i++)
                System.arraycopy(nueva[i], 0, celdas[i], 0, N);
            generacion++;
            if (generacion % 25 == 0)
                System.out.println("Generación " + generacion + ": " + vivas(celdas) + " vivas");
        }
    }

    static boolean[][] siguiente(boolean[][] m) {
        boolean[][] nueva = new boolean[N][N];
        for (int i = 0; i < N; i++) {
            for (int j = 0; j < N; j++) {
                int v = vecinas(m, i, j);
                nueva[i][j] = m[i][j] ? (v == 2 || v == 3) : (v == 3);
            }
        }
        return nueva;
    }

    static int vecinas(boolean[][] m, int f, int c) {
        int n = 0;
        for (int df = -1; df <= 1; df++) {
            for (int dc = -1; dc <= 1; dc++) {
                if (df == 0 && dc == 0) continue;
                int ff = (f + df + N) % N;     // los bordes se unen
                int cc = (c + dc + N) % N;
                if (m[ff][cc]) n++;
            }
        }
        return n;
    }

    static int vivas(boolean[][] m) {
        int n = 0;
        for (boolean[] fila : m)
            for (boolean b : fila)
                if (b) n++;
        return n;
    }
}
`,
  },
  {
    id: 'cubo3d', grupo: 'Algoritmos con matrices', titulo: 'Array 3D: capas, filas y columnas', vel: 60,
    teoria: 'Un int[4][4][4] es un array de matrices. El primer índice elige la capa (eje Y), el segundo la fila (eje Z) y el tercero la columna (eje X). El tamaño y el color de cada cubo indican su valor; en animar los valores forman una onda.',
    codigo: `public class Cubo3D {
    static int[][][] c = new int[4][4][4];   // [capa][fila][columna]

    public static void main(String[] args) {
        Escena.ver(c);
        System.out.println("capas = " + c.length + ", filas = " + c[0].length
                + ", columnas = " + c[0][0].length);
        for (int capa = 0; capa < c.length; capa++)
            for (int f = 0; f < c[capa].length; f++)
                for (int col = 0; col < c[capa][f].length; col++)
                    c[capa][f][col] = capa + f + col;
        System.out.println("Celdas en total: " + c.length * c[0].length * c[0][0].length);
    }

    static void animar(double t) {
        for (int capa = 0; capa < c.length; capa++)
            for (int f = 0; f < c[capa].length; f++)
                for (int col = 0; col < c[capa][f].length; col++)
                    c[capa][f][col] = (int) (5 + 4 * Math.sin(t * 2 + capa * 0.8 + f * 0.5 + col * 0.3));
    }
}
`,
  },
  {
    id: 'ola', grupo: 'Algoritmos con matrices', titulo: 'Mapa de alturas en movimiento', vel: Infinity,
    teoria: 'Cada celda h[i][j] guarda una altura calculada con su distancia al centro. Al recalcularla en animar(t), la matriz entera se convierte en una onda. Pasa el ratón por una barra para ver su índice y su valor.',
    codigo: `public class Ola {
    static double[][] h = new double[18][18];

    public static void main(String[] args) {
        Escena.ver(h, -8.5, -8.5);   // centrada en el origen
        System.out.println("Cada h[i][j] es una altura que cambia con el tiempo.");
    }

    static void animar(double t) {
        for (int i = 0; i < h.length; i++) {
            for (int j = 0; j < h[i].length; j++) {
                double x = j - 8.5, z = i - 8.5;
                double r = Math.sqrt(x * x + z * z);
                h[i][j] = 2.2 + 1.8 * Math.sin(r * 0.7 - t * 2.5);
            }
        }
    }
}
`,
  },

  // ------------------------------------------------------------ 4
  {
    id: 'vertices', grupo: 'Geometría con matrices', titulo: 'Una figura es una matriz de vértices', vel: 60,
    teoria: 'Una malla 3D son dos matrices: v (una fila por vértice con {x, y, z}) y caras (una fila por triángulo con tres índices de fila de v). La misma matriz v se dibuja a la vez como pirámide y como barras: cambia un número de v y la figura cambia.',
    codigo: `public class Vertices {
    // Cada fila es un vértice {x, y, z}
    static double[][] base = {
        {-1, 0, -1}, {1, 0, -1}, {1, 0, 1}, {-1, 0, 1},   // base cuadrada
        {0, 2, 0}                                        // cúspide
    };
    // Cada fila es un triángulo: tres índices de fila de v
    static int[][] caras = {
        {0, 1, 4}, {1, 2, 4}, {2, 3, 4}, {3, 0, 4},
        {0, 2, 1}, {0, 3, 2}
    };
    static double[][] v = new double[5][3];

    public static void main(String[] args) {
        for (int i = 0; i < base.length; i++)
            for (int j = 0; j < 3; j++)
                v[i][j] = base[i][j];
        Escena.malla(v, caras);
        Escena.puntos(v);
        Escena.ver(v, 4, -2);      // la misma matriz vista como datos
        System.out.println("v es " + v.length + "x" + v[0].length);
        System.out.println(Arrays.deepToString(v));
    }

    static void animar(double t) {
        // Solo cambia la columna y (j = 1) de la cúspide
        v[4][1] = 2 + Math.sin(t * 2);
        // y la base se abre y se cierra multiplicando x y z
        double s = 1 + 0.25 * Math.sin(t);
        for (int i = 0; i < 4; i++) {
            v[i][0] = base[i][0] * s;
            v[i][2] = base[i][2] * s;
        }
    }
}
`,
  },
  {
    id: 'rotacion', grupo: 'Geometría con matrices', titulo: 'Rotación con una matriz hecha a mano', vel: 60,
    teoria: 'Girar un punto es multiplicarlo por una matriz de rotación R (3×3). El método multiplicar aplica R a cada fila de la matriz de vértices. Las barras muestran los 9 valores de R oscilando entre -1 y 1 mientras el cubo gira.',
    codigo: `public class Rotacion {
    static double[][] cubo = {
        {-1, -1, -1}, {1, -1, -1}, {1, 1, -1}, {-1, 1, -1},
        {-1, -1, 1}, {1, -1, 1}, {1, 1, 1}, {-1, 1, 1}
    };
    static int[][] caras = {
        {0, 3, 2, 1}, {4, 5, 6, 7}, {0, 1, 5, 4},
        {2, 3, 7, 6}, {1, 2, 6, 5}, {0, 4, 7, 3}
    };
    static double[][] v = new double[8][3];   // vértices ya girados
    static double[][] r = new double[3][3];   // matriz de rotación

    public static void main(String[] args) {
        Escena.malla(v, caras);
        Escena.ver(r, 4, -5);
        actualizar(0);
        System.out.println("Cada vértice girado = R · vértice");
    }

    static void animar(double t) {
        actualizar(t);
    }

    static void actualizar(double a) {
        // Rotación alrededor del eje Y
        r[0][0] = Math.cos(a);  r[0][1] = 0;  r[0][2] = Math.sin(a);
        r[1][0] = 0;            r[1][1] = 1;  r[1][2] = 0;
        r[2][0] = -Math.sin(a); r[2][1] = 0;  r[2][2] = Math.cos(a);
        multiplicar(r, cubo, v);
        for (int i = 0; i < v.length; i++) v[i][1] += 1.6;   // lo subimos
    }

    // salida[i] = r · puntos[i]   (cada fila es un punto)
    static void multiplicar(double[][] r, double[][] puntos, double[][] salida) {
        for (int i = 0; i < puntos.length; i++) {
            for (int f = 0; f < 3; f++) {
                double suma = 0;
                for (int k = 0; k < 3; k++) {
                    suma += r[f][k] * puntos[i][k];
                }
                salida[i][f] = suma;
            }
        }
    }
}
`,
  },
  {
    id: 'transformaciones', grupo: 'Geometría con matrices', titulo: 'Escalar, cizallar y componer', vel: 60,
    teoria: 'Una matriz 3×3 transforma cada vértice (v\' = M·v). La escala estira los ejes, la cizalla inclina (x\' = x + k·y) y componer transformaciones es multiplicar matrices: R·S no es lo mismo que S·R. Haz clic en un cubo y mira su matriz 4×4 en la pestaña Figura.',
    codigo: `public class Transformaciones {
    static int a, b, c;

    public static void main(String[] args) {
        a = Escena.cubo(-4, 1, 0);
        b = Escena.cubo(0, 1, 0);
        c = Escena.cubo(4, 1, 0);
        Escena.texto("Escala", -4, 2.8, 0);
        Escena.texto("Cizalla", 0, 2.8, 0);
        Escena.texto("Rotar · Escalar", 4, 2.8, 0);
    }

    static void animar(double t) {
        double s = 1 + 0.5 * Math.sin(t);
        double[][] escala = {
            {s, 0, 0},
            {0, 1 / s, 0},
            {0, 0, 1}
        };
        double k = Math.sin(t * 0.8);
        double[][] cizalla = {
            {1, k, 0},
            {0, 1, 0},
            {0, 0, 1}
        };
        Escena.matriz(a, escala);
        Escena.matriz(b, cizalla);
        // Componer = multiplicar. Cambia el orden y compara.
        Escena.matriz(c, Mat.multiplicar(Mat.rotY(t), escala));
    }
}
`,
  },
  {
    id: 'solar', grupo: 'Geometría con matrices', titulo: 'Sistema solar: una matriz de parámetros', vel: 60,
    teoria: 'Cada fila de planetas describe un planeta {radio de órbita, velocidad, tamaño}. La posición sale de x = r·cos(ángulo), z = r·sin(ángulo). La luna usa la posición de su planeta: es una transformación relativa, como las piezas de una máquina.',
    codigo: `public class SistemaSolar {
    // Cada fila: {radio de órbita, velocidad angular, tamaño}
    static double[][] planetas = {
        {2.5, 1.6, 0.25},
        {4.0, 1.0, 0.4},
        {6.0, 0.6, 0.55},
        {8.5, 0.35, 0.35}
    };
    static int[] ids = new int[planetas.length];
    static int sol, luna;

    public static void main(String[] args) {
        sol = Escena.esfera(0, 1, 0, 1);
        Escena.color(sol, "amarillo");
        for (int i = 0; i < planetas.length; i++) {
            ids[i] = Escena.esfera(planetas[i][0], 1, 0, planetas[i][2]);
            Escena.rastro(ids[i], true);
        }
        luna = Escena.esfera(0, 1, 0, 0.12);
        Escena.color(luna, "gris");
        Escena.ver(planetas, 11, -2);
    }

    static void animar(double t) {
        for (int i = 0; i < planetas.length; i++) {
            double ang = t * planetas[i][1];
            double x = planetas[i][0] * Math.cos(ang);
            double z = planetas[i][0] * Math.sin(ang);
            Escena.mover(ids[i], x, 1, z);
        }
        // La luna gira alrededor del planeta 2
        double[] p = Escena.posicion(ids[2]);
        Escena.mover(luna, p[0] + Math.cos(t * 4), 1, p[2] + Math.sin(t * 4));
        Escena.rotar(sol, 0, t * 0.3, 0);
    }
}
`,
  },
  {
    id: 'particulas', grupo: 'Geometría con matrices', titulo: 'Partículas: posición y velocidad N×3', vel: 60,
    teoria: 'p y v son matrices de N filas × 3 columnas: cada fila es una partícula. Cada frame, la gravedad solo cambia la columna y de v, y luego p += v·dt. Al tocar el plano y = 0 rebotan; las lentas se relanzan desde el origen.',
    codigo: `public class Particulas {
    static final int N = 150;
    static double[][] p = new double[N][3];   // posición {x, y, z}
    static double[][] v = new double[N][3];   // velocidad
    static final double G = -9.8;

    public static void main(String[] args) {
        for (int i = 0; i < N; i++) {
            lanzar(i);
            p[i][1] = Math.random() * 5;
            v[i][1] = (Math.random() - 0.5) * 8;
        }
        Escena.puntos(p);
        System.out.println("p y v son matrices de " + N + " filas x 3 columnas");
    }

    static void lanzar(int i) {
        double ang = Math.random() * 2 * Math.PI;
        double abre = Math.random() * 1.6;
        p[i][0] = 0; p[i][1] = 0.1; p[i][2] = 0;
        v[i][0] = Math.cos(ang) * abre;
        v[i][1] = 6 + Math.random() * 3;
        v[i][2] = Math.sin(ang) * abre;
    }

    static void animar(double t, double dt) {
        for (int i = 0; i < N; i++) {
            v[i][1] += G * dt;                  // la gravedad: solo la columna y
            for (int k = 0; k < 3; k++) p[i][k] += v[i][k] * dt;
            if (p[i][1] < 0) {                  // rebote contra el plano
                p[i][1] = 0;
                v[i][1] = -v[i][1] * 0.55;
                if (Math.abs(v[i][1]) < 0.8) lanzar(i);
            }
        }
    }
}
`,
  },
  {
    id: 'superficie', grupo: 'Geometría con matrices', titulo: 'Superficie y = f(x, z) desde una matriz', vel: 60,
    teoria: 'Una superficie de ingeniería es una matriz de alturas sobre una rejilla: h[i][j] = f(x, z) con x = (j - 15)·0.4 y z = (i - 15)·0.4. Escena.superficie une las celdas vecinas en triángulos. Aquí la altura va en el eje Y.',
    codigo: `public class Superficie {
    static final int N = 31;
    static double[][] h = new double[N][N];

    public static void main(String[] args) {
        Escena.superficie(h, 0.4);    // celdas separadas 0.4 unidades
        System.out.println("h es una matriz de " + N + "x" + N + " alturas");
    }

    static void animar(double t) {
        for (int i = 0; i < N; i++) {
            for (int j = 0; j < N; j++) {
                double x = (j - 15) * 0.4;
                double z = (i - 15) * 0.4;
                double r = Math.sqrt(x * x + z * z);
                h[i][j] = 1.5 + 1.2 * Math.sin(r * 2 - t * 3) / (1 + r * 0.6);
            }
        }
    }
}
`,
  },
  {
    id: 'determinante', grupo: 'Geometría con matrices', titulo: 'Determinante = volumen', vel: 60,
    teoria: 'Las tres filas de m son tres vectores. El determinante de m es el volumen (con signo) del paralelepípedo que forman. Cuando el tercer vector se tumba sobre el plano de los otros dos, la figura se aplana y det = 0.',
    codigo: `public class Determinante {
    // Tres vectores, uno por fila
    static double[][] m = {
        {2, 0, 0},
        {0.5, 2, 0},
        {0, 0, 2}
    };
    static double[][] v = new double[8][3];   // vértices del paralelepípedo
    static int[][] caras = {
        {0, 1, 3, 2}, {4, 6, 7, 5}, {0, 4, 5, 1},
        {2, 3, 7, 6}, {0, 2, 6, 4}, {1, 5, 7, 3}
    };
    static int fa, fb, fc, cuerpo, etiqueta;

    public static void main(String[] args) {
        cuerpo = Escena.malla(v, caras);
        Escena.opacidad(cuerpo, 0.55);
        fa = Escena.flecha(0, 0, 0, m[0][0], m[0][1], m[0][2]);
        fb = Escena.flecha(0, 0, 0, m[1][0], m[1][1], m[1][2]);
        fc = Escena.flecha(0, 0, 0, m[2][0], m[2][1], m[2][2]);
        Escena.color(fa, "rojo");
        Escena.color(fb, "verde");
        Escena.color(fc, "azul");
        etiqueta = Escena.texto("det", 1.2, 3.6, 0);
        Escena.ver(m, 5, -3);
    }

    static void animar(double t) {
        // El tercer vector gira en el plano YZ
        double fi = t * 0.6;
        m[2][0] = 0;
        m[2][1] = 2 * Math.sin(fi);
        m[2][2] = 2 * Math.cos(fi);
        Escena.extremo(fc, m[2][0], m[2][1], m[2][2]);

        // Vértices: todas las sumas de 0 o 1 vez cada vector
        for (int i = 0; i < 8; i++) {
            int ua = i & 1, ub = (i >> 1) & 1, uc = (i >> 2) & 1;
            for (int k = 0; k < 3; k++)
                v[i][k] = ua * m[0][k] + ub * m[1][k] + uc * m[2][k];
        }
        Escena.cambiarTexto(etiqueta, String.format("det = %.2f", det(m)));
    }

    // Regla de Sarrus
    static double det(double[][] a) {
        return a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
             - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
             + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    }
}
`,
  },
  {
    id: 'toro', grupo: 'Geometría con matrices', titulo: 'Malla paramétrica: un toro desde una rejilla', vel: 60,
    teoria: 'Los programas de CAD y de cálculo por elementos finitos guardan las piezas así: una matriz de vértices generada con ecuaciones paramétricas y una matriz de caras que une vértices vecinos de la rejilla (u, w). El % NU cierra la rejilla sobre sí misma.',
    codigo: `public class Toro {
    static final int NU = 36, NV = 16;
    static double[][] v = new double[NU * NV][3];
    static int[][] caras = new int[NU * NV][4];

    public static void main(String[] args) {
        // Cada cuadrilátero une 4 vértices vecinos de la rejilla (u, w)
        for (int u = 0; u < NU; u++) {
            for (int w = 0; w < NV; w++) {
                int f = u * NV + w;
                caras[f][0] = u * NV + w;
                caras[f][1] = ((u + 1) % NU) * NV + w;
                caras[f][2] = ((u + 1) % NU) * NV + (w + 1) % NV;
                caras[f][3] = u * NV + (w + 1) % NV;
            }
        }
        Escena.malla(v, caras);
        System.out.println("v: " + v.length + " vértices x 3   caras: " + caras.length + " x 4");
    }

    static void animar(double t) {
        double R = 2.2, r = 0.7;
        for (int u = 0; u < NU; u++) {
            double a = 2 * Math.PI * u / NU;
            for (int w = 0; w < NV; w++) {
                double b = 2 * Math.PI * w / NV;
                double rr = r * (1 + 0.25 * Math.sin(3 * a + t * 2));   // el tubo respira
                int i = u * NV + w;
                v[i][0] = (R + rr * Math.cos(b)) * Math.cos(a);
                v[i][1] = 1.8 + rr * Math.sin(b);
                v[i][2] = (R + rr * Math.cos(b)) * Math.sin(a);
            }
        }
    }
}
`,
  },
];
