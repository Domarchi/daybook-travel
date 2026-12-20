import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { responsableDelTratamiento } from "./responsable.ts";

test("sin la variable no hay responsable y la sección no se dibuja", () => {
  assert.equal(responsableDelTratamiento(undefined), null);
  assert.equal(responsableDelTratamiento(""), null);
  assert.equal(responsableDelTratamiento("   \n "), null);
});

test("el nombre llega limpio: sin espacios sobrantes ni saltos de línea", () => {
  assert.equal(responsableDelTratamiento("  Ana   María  Pérez \n"), "Ana María Pérez");
});

test("la política de privacidad lee el nombre de la variable, no lo trae escrito", async () => {
  const pagina = await readFile(new URL("../app/privacidad/page.tsx", import.meta.url), "utf8");
  assert.match(pagina, /responsableDelTratamiento\(process\.env\.PRIVACIDAD_RESPONSABLE\)/);
  assert.match(pagina, /Responsable de los datos/);
});
