// @daybook/design 0.11: el movimiento común dentro de las vistas. Que el CSS
// del paquete esté importado y que cada pieza esté conectada donde va.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { filaEnCascada } from "../components/ui/cascada.ts";

const leer = (ruta: string) => readFile(new URL(`../${ruta}`, import.meta.url), "utf8");

test("el paquete es la 0.11 y su movimiento.css va después de estados.css", async () => {
  const paquete = JSON.parse(await leer("package.json"));
  assert.match(paquete.dependencies["@daybook/design"], /#v0\.11\.0$/);
  const layout = await leer("app/layout.tsx");
  assert.match(layout, /import "@daybook\/design\/estados\.css";\nimport "@daybook\/design\/movimiento\.css";/);
  const css = await leer("node_modules/@daybook/design/src/movimiento.css");
  for (const clase of [".db-row-in", ".db-seg-thumb", ".db-cifra-sube"]) assert.ok(css.includes(clase), clase);
});

test("la raya del riel va primera dentro de .db-rail-scroll, sin style ni data-ready en el JSX", async () => {
  const riel = await leer("components/side-nav.tsx");
  assert.match(riel, /<div className="db-rail-scroll">\s*<span ref=\{raya\} className="db-rail-marker" aria-hidden="true" \/>/);
});

test("el segmentado lleva su fondo y las opciones son transparentes", async () => {
  const pastillas = await leer("components/ui/filter-pills.tsx");
  assert.match(pastillas, /"db-seg /);
  assert.match(pastillas, /db-seg-thumb/);
  assert.match(pastillas, /border-transparent bg-transparent/);
});

test("con movimiento reducido la raya y el fondo saltan a su lugar", async () => {
  const css = await leer("app/globals.css");
  assert.match(css, /\.db-rail-marker,\s*\.db-seg-thumb \{\s*transition-property: opacity !important;/);
});

test("filaEnCascada: la clase y el número solo si está encendida", () => {
  assert.deepEqual(filaEnCascada(false, 3), {});
  const fila = filaEnCascada(true, 3);
  assert.equal(fila.className, "db-row-in");
  assert.deepEqual(fila.style, { "--db-i": 3 });
});
