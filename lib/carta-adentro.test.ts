import test from "node:test";
import assert from "node:assert/strict";
import {
  ENTRADA_DEL_CALENDARIO_PX,
  RUMBO_DE_LA_OBRA,
  entradaDelCalendario,
  fechaDelEncabezado,
} from "./carta-adentro.ts";

test("fechaDelEncabezado escribe el día de la semana, el día y el mes en mayúsculas", () => {
  assert.equal(fechaDelEncabezado("2026-12-01"), "MARTES 1 DIC");
  assert.equal(fechaDelEncabezado("2026-12-02"), "MIÉRCOLES 2 DIC");
  assert.equal(fechaDelEncabezado("2026-09-05"), "SÁBADO 5 SEP");
  assert.equal(fechaDelEncabezado("2027-01-31"), "DOMINGO 31 ENE");
  assert.equal(fechaDelEncabezado("2028-02-29"), "MARTES 29 FEB");
});

test("fechaDelEncabezado no inventa una fecha que no entiende", () => {
  assert.equal(fechaDelEncabezado(""), "");
  assert.equal(fechaDelEncabezado("2026-13-01"), "");
  assert.equal(fechaDelEncabezado("2026-02-30"), "");
  assert.equal(fechaDelEncabezado("2 dic"), "");
});

test("el rumbo de la obra es el de la carta de la entrada", () => {
  assert.equal(RUMBO_DE_LA_OBRA, "CPO · 27°16′ S");
});

test("entradaDelCalendario: desde la derecha al avanzar, desde la izquierda al retroceder", () => {
  assert.equal(ENTRADA_DEL_CALENDARIO_PX, 24);
  assert.equal(entradaDelCalendario("2026-12", "2027-01"), 24);
  assert.equal(entradaDelCalendario("2027-01", "2026-12"), -24);
  assert.equal(entradaDelCalendario("2026-09", "2026-10"), 24);
  // La vista semanal compara el lunes de cada semana.
  assert.equal(entradaDelCalendario("2026-11-30", "2026-12-07"), 24);
  assert.equal(entradaDelCalendario("2026-12-07", "2026-11-30"), -24);
});

test("entradaDelCalendario no mueve nada si la rejilla no cambió", () => {
  assert.equal(entradaDelCalendario("2026-12", "2026-12"), 0);
});
