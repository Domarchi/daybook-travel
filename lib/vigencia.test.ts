import test from "node:test";
import assert from "node:assert/strict";
import { problemaDeVigencia } from "./vigencia.ts";

const persona = (extra: Partial<{ active: boolean; start_date: string; end_date: string | null }> = {}) => ({
  active: true,
  start_date: "2026-12-07",
  end_date: null,
  ...extra,
});

test("dentro de la vigencia no hay problema, incluidos el primer y el último día", () => {
  assert.equal(problemaDeVigencia(persona(), "2026-12-07"), null);
  assert.equal(problemaDeVigencia(persona(), "2027-06-01"), null);
  assert.equal(problemaDeVigencia(persona({ end_date: "2027-01-31" }), "2027-01-31"), null);
});

test("antes del inicio dice desde cuándo vale la ficha", () => {
  assert.equal(
    problemaDeVigencia(persona(), "2026-12-02"),
    "La fecha queda fuera de la vigencia de la persona. Vigente desde 7 dic 2026.",
  );
});

test("con término, dice el rango completo, antes o después", () => {
  const conTermino = persona({ end_date: "2027-01-31" });
  const texto = "La fecha queda fuera de la vigencia de la persona. Vigente del 7 dic 2026 al 31 ene 2027.";
  assert.equal(problemaDeVigencia(conTermino, "2026-12-01"), texto);
  assert.equal(problemaDeVigencia(conTermino, "2027-02-01"), texto);
});

test("una persona inactiva no recibe viajes; sin persona o sin fecha todavía no se dice nada", () => {
  assert.match(problemaDeVigencia(persona({ active: false }), "2026-12-10") ?? "", /inactiva/);
  assert.equal(problemaDeVigencia(undefined, "2026-12-10"), null);
  assert.equal(problemaDeVigencia(persona(), ""), null);
});
