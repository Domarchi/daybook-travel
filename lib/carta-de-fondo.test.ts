// La carta de vuelo detrás de las pantallas: qué parte de la carta de la
// entrada se dibuja, qué se omite en el teléfono, y que la capa sea un fondo de
// verdad (decorativa, fija, sin toques, sin movimiento, sin imprimirse y con
// los colores de @daybook/design).
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { aeropuertosDelFondo, paralelosDelFondo, rotuloDeLatitud, rutasDelFondo } from "./carta-de-fondo.ts";
import { AEROPUERTOS_DE_LA_CARTA, arcoDelVuelo, paralelos } from "./carta-de-vuelo.ts";

const leer = (ruta: string) => readFile(new URL(`../${ruta}`, import.meta.url), "utf8");

test("rotuloDeLatitud: como en la carta de la entrada", () => {
  assert.equal(rotuloDeLatitud(26), "26° S");
});

test("paralelos del fondo: los de la carta, con rótulo cada 4° y el resto solo en pantallas anchas", () => {
  const lista = paralelosDelFondo();
  assert.deepEqual(
    lista.map(({ grados, y }) => ({ grados, y })),
    paralelos(),
    "la misma rejilla que la entrada",
  );
  assert.deepEqual(
    lista.filter(({ rotulo }) => rotulo).map(({ rotulo }) => rotulo),
    ["24° S", "28° S", "32° S"],
  );
  assert.deepEqual(
    lista.filter(({ soloAncho }) => soloAncho).map(({ grados }) => grados),
    [26, 30, 34],
  );
  assert.ok(
    lista.every(({ rotulo, soloAncho }) => (rotulo === null) === soloAncho),
    "en el teléfono quedan justo los que tienen rótulo",
  );
});

test("rutas del fondo: los arcos de la carta, la primera también en el teléfono", () => {
  const rutas = rutasDelFondo();
  assert.equal(rutas.length, 2);
  for (const { vuelo, arco } of rutas) assert.deepEqual(arco, arcoDelVuelo(vuelo), "sin una segunda copia de la geometría");
  assert.deepEqual(
    rutas.map(({ vuelo, soloAncho }) => [`${vuelo.origen}-${vuelo.destino}`, soloAncho]),
    [
      ["CPO-CJC", false],
      ["CPO-ANF", true],
    ],
  );
  assert.ok(rutas.every(({ vuelo }) => vuelo.origen === "CPO"), "todas salen de la obra");
});

test("rutas del fondo: un vuelo que no está en la carta no se dibuja", () => {
  assert.deepEqual(rutasDelFondo([{ origen: "CPO", destino: "PMC" }]), []);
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

test("aeropuertos del fondo: se omiten en el teléfono solo si todas sus rutas se omiten", () => {
  const solo = Object.fromEntries(aeropuertosDelFondo().map(({ codigo, soloAncho }) => [codigo, soloAncho]));
  assert.deepEqual(solo, { CPO: false, CJC: false, ANF: true });
  // Copiapó está en una ruta omitida y en otra que no: se dibuja.
  const alReves = rutasDelFondo([
    { origen: "CPO", destino: "ANF" },
    { origen: "CPO", destino: "CJC" },
  ]);
  const deNuevo = Object.fromEntries(aeropuertosDelFondo(alReves).map(({ codigo, soloAncho }) => [codigo, soloAncho]));
  assert.deepEqual(deNuevo, { CPO: false, ANF: false, CJC: true });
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
