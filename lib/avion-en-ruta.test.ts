import test from "node:test";
import assert from "node:assert/strict";
import {
  avanceDelVuelo,
  codigoDeAeropuerto,
  curvaDeVuelo,
  poseDelAvion,
  puntoDelArco,
  rutaConCodigos,
  rutaDelAviso,
  trazoDelArco,
  type Arco,
} from "./avion-en-ruta.ts";

test("codigoDeAeropuerto reconoce la ciudad con o sin tildes, y un código ya escrito", () => {
  assert.equal(codigoDeAeropuerto("Santiago"), "SCL");
  assert.equal(codigoDeAeropuerto("Copiapó"), "CPO");
  assert.equal(codigoDeAeropuerto("copiapo"), "CPO");
  assert.equal(codigoDeAeropuerto("  CONCEPCIÓN "), "CCP");
  assert.equal(codigoDeAeropuerto("La  Serena"), "LSC");
  assert.equal(codigoDeAeropuerto("scl"), "SCL");
  assert.equal(codigoDeAeropuerto("ANF"), "ANF");
});

test("codigoDeAeropuerto no adivina: una ciudad desconocida o vacía no tiene código", () => {
  assert.equal(codigoDeAeropuerto("Vallenar"), null);
  assert.equal(codigoDeAeropuerto("Santiago Centro"), null);
  assert.equal(codigoDeAeropuerto("XYZ"), null);
  assert.equal(codigoDeAeropuerto(""), null);
  assert.equal(codigoDeAeropuerto(null), null);
  assert.equal(codigoDeAeropuerto(undefined), null);
});

test("rutaConCodigos necesita los dos códigos", () => {
  assert.deepEqual(rutaConCodigos("Santiago", "Copiapó"), { origen: "SCL", destino: "CPO" });
  assert.equal(rutaConCodigos("Santiago", "Vallenar"), null);
  assert.equal(rutaConCodigos("", "Copiapó"), null);
});

test("rutaDelAviso arma el dibujo con códigos, ciudades y la hora de salida", () => {
  assert.deepEqual(
    rutaDelAviso({ origin: "Santiago", destination: "Copiapó", requested_time: "07:40:00", status: "Planificado" }),
    { codigoOrigen: "SCL", codigoDestino: "CPO", ciudadOrigen: "Santiago", ciudadDestino: "Copiapó", hora: "07:40" },
  );
  assert.equal(
    rutaDelAviso({ origin: "Copiapó", destination: "Concepción", requested_time: null, status: "Emitido" })?.hora,
    null,
  );
  assert.equal(
    rutaDelAviso({ origin: "Copiapó", destination: "Concepción", requested_time: "", status: "Emitido" })?.hora,
    null,
  );
});

test("rutaDelAviso no dibuja sin códigos ni para un viaje anulado", () => {
  assert.equal(rutaDelAviso({ origin: "Vallenar", destination: "Copiapó", requested_time: null, status: "Planificado" }), null);
  assert.equal(rutaDelAviso({ origin: "Santiago", destination: "Copiapó", requested_time: null, status: "Anulado" }), null);
});

test("avanceDelVuelo: en el origen antes del día, a mitad el día del vuelo, en destino después", () => {
  const hoy = "2026-12-02";
  assert.equal(avanceDelVuelo({ fecha: "2026-12-04", estado: "Emitido" }, hoy), 0);
  assert.equal(avanceDelVuelo({ fecha: "2026-12-02", estado: "Emitido" }, hoy), 0.5);
  assert.equal(avanceDelVuelo({ fecha: "2026-12-01", estado: "Emitido" }, hoy), 1);
  // Volado el mismo día: ya llegó.
  assert.equal(avanceDelVuelo({ fecha: "2026-12-02", estado: "Completado" }, hoy), 1);
  // No se presentó: el avión no salió.
  assert.equal(avanceDelVuelo({ fecha: "2026-12-01", estado: "No presentado" }, hoy), 0);
});

test("curvaDeVuelo parte en 0, pasa por la mitad en 0,5 y termina en 1, sin salirse", () => {
  assert.equal(curvaDeVuelo(0), 0);
  assert.equal(curvaDeVuelo(0.5), 0.5);
  assert.equal(curvaDeVuelo(1), 1);
  assert.equal(curvaDeVuelo(-1), 0);
  assert.equal(curvaDeVuelo(2), 1);
  // Arranca lento y frena lento.
  assert.ok(curvaDeVuelo(0.1) < 0.1);
  assert.ok(curvaDeVuelo(0.9) > 0.9);
  for (let u = 0; u < 1; u += 0.05) assert.ok(curvaDeVuelo(u + 0.05) >= curvaDeVuelo(u));
});

const ARCO: Arco = { desde: { x: 44, y: 86 }, control: { x: 200, y: -6 }, hasta: { x: 356, y: 86 } };

test("el arco del aviso es el de la referencia", () => {
  assert.equal(trazoDelArco(ARCO), "M44 86 Q200 -6 356 86");
});

test("puntoDelArco: extremos, mitad y tangente", () => {
  const inicio = puntoDelArco(ARCO, 0);
  assert.deepEqual([inicio.x, inicio.y], [44, 86]);
  assert.ok(inicio.angulo < 0, "despega hacia arriba");
  const mitad = puntoDelArco(ARCO, 0.5);
  assert.deepEqual([mitad.x, mitad.y], [200, 40]);
  assert.equal(mitad.angulo, 0, "en la cima vuela derecho");
  const fin = puntoDelArco(ARCO, 1);
  assert.deepEqual([fin.x, fin.y], [356, 86]);
  assert.ok(fin.angulo > 0, "aterriza hacia abajo");
  assert.equal(Math.round(fin.angulo), -Math.round(inicio.angulo), "simétrico");
});

test("poseDelAvion escribe el transform del avión", () => {
  assert.equal(poseDelAvion({ x: 200, y: 40, angulo: 0 }), "translate(200.00 40.00) rotate(0.0)");
});
