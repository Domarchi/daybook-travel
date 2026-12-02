// La carta de vuelo detrás de las pantallas: qué parte de la carta de la
// entrada se dibuja, qué se omite en el teléfono, y que la capa sea un fondo de
// verdad (decorativa, fija, sin toques, sin movimiento, sin imprimirse y con
// los colores de @daybook/design).
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  aeropuertosDelFondo,
  ALTO_CUBIERTO,
  ANCHO_CUBIERTO,
  ESCALA_DEL_FONDO,
  FONDO_DE_LA_VISTA,
  meridianosDelFondo,
  paralelosDelFondo,
  rotuloDeLatitud,
  rutasDelFondo,
  SUBIDA_DE_LA_CARTA,
  VISTA_DEL_FONDO,
  X_DE_LA_REJILLA,
} from "./carta-de-fondo.ts";
import { puntoDelArco } from "./avion-en-ruta.ts";
import { AEROPUERTOS_DE_LA_CARTA, ANCHO_DE_LA_CARTA, arcoDelVuelo, meridianos, paralelos } from "./carta-de-vuelo.ts";

const leer = (ruta: string) => readFile(new URL(`../${ruta}`, import.meta.url), "utf8");

test("rotuloDeLatitud: como en la carta de la entrada", () => {
  assert.equal(rotuloDeLatitud(26), "26° S");
});

test("paralelos del fondo: los de la carta, extendidos hasta 56° S, con rótulo cada 4° y el resto solo en pantallas anchas", () => {
  const lista = paralelosDelFondo();
  assert.deepEqual(
    lista.map(({ grados, y }) => ({ grados, y })),
    paralelos(24, 56),
    "la misma rejilla que la entrada, más larga",
  );
  assert.deepEqual(
    lista.filter(({ rotulo }) => rotulo).map(({ rotulo }) => rotulo),
    ["24° S", "28° S", "32° S", "36° S", "40° S", "44° S", "48° S", "52° S", "56° S"],
  );
  assert.deepEqual(
    lista.filter(({ soloAncho }) => soloAncho).map(({ grados }) => grados),
    [26, 30, 34, 38, 42, 46, 50, 54],
  );
  assert.ok(
    lista.every(({ rotulo, soloAncho }) => (rotulo === null) === soloAncho),
    "en el teléfono quedan justo los que tienen rótulo",
  );
});

test("la carta subida: la vista empieza 280 px más abajo y la rejilla cubre ventanas anchas y altas", () => {
  assert.equal(VISTA_DEL_FONDO, `0 ${SUBIDA_DE_LA_CARTA} 1440 900`);
  assert.equal(FONDO_DE_LA_VISTA, SUBIDA_DE_LA_CARTA + 900);
  const ys = paralelosDelFondo().map(({ y }) => y);
  assert.ok(ys.some((y) => y > SUBIDA_DE_LA_CARTA && y < SUBIDA_DE_LA_CARTA + 150), "hay un paralelo arriba");
  // Con la escala fija, lo que se ve de la carta crece con la ventana: la
  // rejilla sigue más allá del dibujo de la entrada.
  assert.ok(Math.max(...ys) >= SUBIDA_DE_LA_CARTA + ALTO_CUBIERTO / ESCALA_DEL_FONDO, "los paralelos bajan hasta el alto cubierto");
  const xs = meridianosDelFondo();
  assert.equal(X_DE_LA_REJILLA, xs[0]);
  assert.ok(ANCHO_DE_LA_CARTA - xs[0] >= ANCHO_CUBIERTO / ESCALA_DEL_FONDO, "los meridianos llegan al ancho cubierto");
  for (const x of meridianos()) assert.ok(xs.includes(x), `incluye el meridiano ${x} de la entrada`);
  assert.ok(xs.every((x, i) => i === 0 || x - xs[i - 1] === 160), "cada 160 px, como en la entrada");
});

test("con la escala fija, las rutas quedan siempre en la misma esquina de arriba a la derecha", () => {
  // En píxeles de pantalla, medidos desde esa esquina: no dependen del tamaño
  // de la ventana. Antes, en una ventana alta la carta crecía al doble y las
  // rutas bajaban hasta el aviso de la demostración y los filtros.
  let masBaja = 0;
  let masLejos = 0;
  for (const { arco } of rutasDelFondo()) {
    for (let t = 0; t <= 1; t += 0.01) {
      const { x, y } = puntoDelArco(arco, t);
      if (y < SUBIDA_DE_LA_CARTA) continue; // fuera de la vista, sobre la cabecera
      masBaja = Math.max(masBaja, (y - SUBIDA_DE_LA_CARTA) * ESCALA_DEL_FONDO);
      masLejos = Math.max(masLejos, (ANCHO_DE_LA_CARTA - x) * ESCALA_DEL_FONDO);
    }
  }
  assert.ok(masBaja <= 140, `la ruta más baja queda a ${masBaja} px, sobre el título`);
  assert.ok(masLejos <= 380, `y a lo más a ${masLejos} px del borde derecho`);
});

test("rutas del fondo: los arcos de la carta, las dos desde Copiapó", () => {
  const rutas = rutasDelFondo();
  for (const { vuelo, arco } of rutas) assert.deepEqual(arco, arcoDelVuelo(vuelo), "sin una segunda copia de la geometría");
  assert.deepEqual(
    rutas.map(({ vuelo }) => `${vuelo.origen}-${vuelo.destino}`),
    ["CPO-CJC", "CPO-ANF"],
  );
});

test("rutas del fondo: un vuelo que no está en la carta no se dibuja", () => {
  assert.deepEqual(rutasDelFondo([{ origen: "CPO", destino: "PMC" }]), []);
});

test("con la carta subida, Copiapó queda en la franja del título y las rutas salen por arriba", () => {
  // La vista empieza en SUBIDA_DE_LA_CARTA: lo que queda bajo esa y está
  // bajo la cabecera o fuera de la ventana.
  const cpo = AEROPUERTOS_DE_LA_CARTA.CPO.y - SUBIDA_DE_LA_CARTA;
  assert.ok(cpo > 100 && cpo < 200, `Copiapó a ${cpo} px del borde de arriba de la carta`);
  for (const { vuelo, arco } of rutasDelFondo()) {
    assert.ok(AEROPUERTOS_DE_LA_CARTA[vuelo.destino].y < SUBIDA_DE_LA_CARTA, `${vuelo.destino} queda arriba, fuera de la vista`);
    for (let t = 0; t <= 1; t += 0.05) {
      const { y } = puntoDelArco(arco, t);
      assert.ok(y <= AEROPUERTOS_DE_LA_CARTA.CPO.y + 0.5, `${vuelo.destino}: el arco no baja de Copiapó (t ${t.toFixed(2)})`);
    }
  }
});

test("aeropuertos del fondo: los extremos de las rutas, sin repetir, con el rombo en Copiapó", () => {
  const aeropuertos = aeropuertosDelFondo();
  assert.deepEqual(
    aeropuertos.map(({ codigo }) => codigo),
    ["CPO", "CJC", "ANF"],
  );
  for (const { codigo, x, y } of aeropuertos) assert.deepEqual({ x, y }, AEROPUERTOS_DE_LA_CARTA[codigo]);
  assert.deepEqual(
    aeropuertos.filter(({ esLaObra }) => esLaObra).map(({ codigo }) => codigo),
    ["CPO"],
  );
});

test("en el teléfono no hay rutas ni rosa: su grupo y su capa llevan data-solo-ancho", async () => {
  const capa = await leer("components/avion/carta-de-fondo.tsx");
  assert.match(capa, /<g className="carta-fondo-rutas" data-solo-ancho="">/);
  assert.match(capa, /<g transform=\{`translate\(\$\{-ANCHO\} \$\{-ALTO\}\)`\} data-solo-ancho="">\s*<svg[^>]*>\s*<RosaDeLosVientos enElFondo/);
  const css = await cssDelFondo();
  assert.match(css, /@media \(width < 820px\) \{[\s\S]*?\.carta-de-fondo \[data-solo-ancho\] \{\s*display: none;/);
});

test("las rutas se ven solo desde 1200 px, y la carta no se estira con la ventana", async () => {
  // Bajo 1200 px la esquina de las rutas ya alcanza el aviso de la
  // demostración y la línea «CPO · 27°16′ S» (medido en la Agenda).
  const css = await cssDelFondo();
  assert.match(css, /@media \(width < 1200px\) \{\s*\.carta-fondo-rutas \{\s*display: none;/);
  const capa = await leer("components/avion/carta-de-fondo.tsx");
  assert.doesNotMatch(capa, /slice/, "sin preserveAspectRatio slice: la escala no depende de la ventana");
  assert.match(capa, /ESCALA_DEL_FONDO/);
});

/** El bloque de app/globals.css de la carta de fondo, desde su comentario hasta el siguiente dibujo. */
async function cssDelFondo() {
  const css = await leer("app/globals.css");
  const desde = css.indexOf("/* La carta de vuelo detrás de las pantallas");
  const hasta = css.indexOf("/* La primera carga:", desde);
  assert.ok(desde >= 0 && hasta > desde, "el bloque de la carta de fondo está en app/globals.css");
  return css.slice(desde, hasta);
}

const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(|\b(?:black|white)\b/i;

test("la capa es decorativa: aria-hidden, sin foco y sin movimiento", async () => {
  const capa = await leer("components/avion/carta-de-fondo.tsx");
  assert.match(capa, /<svg className="carta-de-fondo" aria-hidden="true" focusable="false"/);
  for (const animado of ["carta-traza", "carta-aparece", "requestAnimationFrame", "useBucleDelAvion", "useEffect", "useState"]) {
    assert.ok(!capa.includes(animado), `sin ${animado}: es quieta`);
  }
  assert.doesNotMatch(capa, /^"use client"/m, "no necesita el navegador para dibujarse");
  assert.doesNotMatch(capa.replace(/^\s*\/\/.*$/gm, ""), COLOR_LITERAL, "los colores salen de los tokens");
});

test("la capa es fija, no recibe toques, va debajo del contenido y no se imprime", async () => {
  const css = await cssDelFondo();
  const regla = /\.carta-de-fondo \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(regla, /position: fixed;/);
  assert.match(regla, /pointer-events: none;/);
  assert.match(regla, /z-index: 0;/);
  assert.match(css, /@media print \{\s*\.carta-de-fondo \{\s*display: none;\s*\}\s*\}/);
  assert.doesNotMatch(css, /animation|transition/, "sin movimiento");
  // El contenido va encima: `.shell > .app-content` tiene z-index 1.
  assert.match(await leer("app/globals.css"), /\.shell > \.app-content \{\s*position: relative;\s*z-index: 1;/);
});

test("la capa no escribe colores literales: todo sale de @daybook/design", async () => {
  const sinComentarios = (await cssDelFondo()).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(sinComentarios, COLOR_LITERAL);
  for (const token of ["--db-text", "--db-brand"]) assert.ok(sinComentarios.includes(`var(${token})`), token);
});

test("la capa va en el armazón, antes del contenido y fuera del riel", async () => {
  const armazon = await leer("components/workspace.tsx");
  const capa = armazon.indexOf("<CartaDeFondo />");
  assert.ok(capa > armazon.indexOf('<div className="shell">'), "dentro de .shell");
  assert.ok(capa < armazon.indexOf('className="app-content'), "antes del contenido, que la tapa");
  assert.ok(!(await leer("components/side-nav.tsx")).includes("CartaDeFondo"), "el riel no la lleva");
});
