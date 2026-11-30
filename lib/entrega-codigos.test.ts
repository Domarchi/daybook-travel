import test from "node:test";
import assert from "node:assert/strict";
import {
  canalesDe,
  clasificarParaEntrega,
  enlaceDeCorreo,
  seleccionInicial,
  textoDeAvance,
  textoDeGenerados,
  textoDelBoton,
} from "./entrega-codigos.ts";

const persona = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  active: true,
  rut: `1${id}-1`,
  phone: "+56900000000",
  email: null as string | null,
  ...extra,
});

test("clasifica a las activas con RUT: sin código primero, después bloqueadas y con código", () => {
  const personas = [
    persona("1", "Persona C"),
    persona("2", "Persona A"),
    persona("3", "Persona B"),
    persona("4", "Persona D"),
  ];
  const { filas, sinRut } = clasificarParaEntrega(personas, [
    { person_id: "1", pin_set_at: "2026-11-24T10:00:00Z", locked: false },
    { person_id: "3", pin_set_at: "2026-11-25T10:00:00Z", locked: true },
  ]);
  assert.deepEqual(
    filas.map((fila) => [fila.persona.name, fila.estado, fila.desde]),
    [
      ["Persona A", "sin-codigo", null],
      ["Persona D", "sin-codigo", null],
      ["Persona B", "bloqueado", "2026-11-25T10:00:00Z"],
      ["Persona C", "con-codigo", "2026-11-24T10:00:00Z"],
    ],
  );
  assert.deepEqual(sinRut, []);
});

test("deja fuera a las inactivas y aparta a las activas sin RUT", () => {
  const { filas, sinRut } = clasificarParaEntrega(
    [
      persona("1", "Persona A", { active: false }),
      persona("2", "Persona Z", { rut: null }),
      persona("3", "Persona B", { rut: "" }),
      persona("4", "Persona C", { rut: null, active: false }),
      persona("5", "Persona D"),
    ],
    [],
  );
  assert.deepEqual(filas.map((fila) => fila.persona.name), ["Persona D"]);
  assert.deepEqual(sinRut.map((p) => p.name), ["Persona B", "Persona Z"]);
});

test("por omisión se marcan solo quienes nunca tuvieron código", () => {
  const { filas } = clasificarParaEntrega(
    [persona("1", "A"), persona("2", "B"), persona("3", "C")],
    [
      { person_id: "2", pin_set_at: "2026-11-24T10:00:00Z", locked: false },
      { person_id: "3", pin_set_at: "2026-11-24T10:00:00Z", locked: true },
    ],
  );
  assert.deepEqual([...seleccionInicial(filas)], ["1"]);
});

test("los canales salen del teléfono y del correo de la ficha", () => {
  assert.deepEqual(canalesDe({ phone: "+56 9 1234 5678", email: "a@b.cl" }), { whatsapp: true, correo: true });
  assert.deepEqual(canalesDe({ phone: null, email: " " }), { whatsapp: false, correo: false });
  assert.deepEqual(canalesDe({ phone: "+", email: undefined }), { whatsapp: false, correo: false });
});

test("el enlace de correo lleva asunto y el mensaje con saltos de línea de correo", () => {
  const enlace = enlaceDeCorreo(" persona@ejemplo.cl ", "Hola\nEntra con 1234");
  assert.ok(enlace.startsWith("mailto:persona%40ejemplo.cl?subject="), enlace);
  const cuerpo = new URL(enlace).searchParams;
  assert.equal(cuerpo.get("subject"), "Tus vuelos en Daybook Travel");
  assert.equal(cuerpo.get("body"), "Hola\r\nEntra con 1234");
});

test("los textos dicen cuántos, en singular y plural, y qué falta si algo falló", () => {
  assert.equal(textoDelBoton(1), "Dar código a 1 persona");
  assert.equal(textoDelBoton(21), "Dar código a 21 personas");
  assert.equal(textoDeGenerados(21, 21), "Códigos listos para 21 personas. Mándalos antes de cerrar.");
  assert.equal(textoDeGenerados(1, 1), "Código listo para 1 persona. Mándalo antes de cerrar.");
  assert.equal(textoDeGenerados(5, 6), "Se dieron 5 de 6 códigos. Falta 1 persona, que sigue marcada: intenta de nuevo.");
  assert.equal(textoDeGenerados(0, 3), "Se dieron 0 de 3 códigos. Faltan 3 personas, que siguen marcadas: intenta de nuevo.");
  assert.equal(textoDeAvance(3, 21), "3 de 21 personas con su código enviado");
  assert.equal(textoDeAvance(0, 1), "0 de 1 persona con su código enviado");
});
