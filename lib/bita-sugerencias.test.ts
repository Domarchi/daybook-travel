import assert from "node:assert/strict";
import test from "node:test";
import { preguntasSugeridas } from "./bita-ui.ts";

test("cada pantalla sugiere tres preguntas sobre lo que se está mirando", () => {
  for (const pantalla of ["Agenda", "Viajes", "Personas", "Costos", "Configuración"]) {
    const preguntas = preguntasSugeridas(pantalla);
    assert.equal(preguntas.length, 3, pantalla);
    assert.equal(new Set(preguntas).size, 3, pantalla);
  }
  assert.match(preguntasSugeridas("Costos")[0], /gastado/);
  assert.match(preguntasSugeridas("Personas")[0], /documentos/);
  assert.match(preguntasSugeridas("Viajes")[0], /comprar/);
});

test("una pantalla sin preguntas propias usa las generales", () => {
  assert.deepEqual(preguntasSugeridas("Actividad"), preguntasSugeridas("Agenda"));
  assert.deepEqual(preguntasSugeridas(""), preguntasSugeridas("Agenda"));
});
