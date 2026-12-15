// La bandeja de WhatsApp en la pantalla: qué cambio le toca a un viaje al
// aplicar una novedad, con qué motivo, y cuándo vale la confirmación del
// trabajador.
import assert from "node:assert/strict";
import test from "node:test";
import {
  cambioDeNovedad,
  confirmacionVigente,
  confirmacionesVigentes,
  leerNovedad,
  lineasDePropuesta,
  motivoDeNovedad,
  ordenarNovedades,
  type Novedad,
} from "./bandeja.ts";
import { makeDemoBandeja, makeDemoPeople, makeDemoTrips } from "./demo.ts";
import { problemaDeMotivo } from "./motivo.ts";
import type { Trip } from "./types.ts";

const viaje: Trip = {
  id: "t1",
  person_id: "p1",
  date: "2026-12-16",
  direction: "SUBIDA",
  origin: "Santiago",
  destination: "Copiapó",
  requested_time: "08:30:00",
  baggage: "Mochila",
  status: "Solicitado",
  pnr: "",
  flight: "",
  amount: 84990,
  notes: "Viaja con herramientas\nMotivo del cambio: Se pidió a la agencia.",
};

const novedad = (parcial: Partial<Novedad>): Novedad => ({
  id: "n1",
  person_id: "p1",
  trip_id: "t1",
  kind: "datos_pasaje",
  text: "",
  proposal: {},
  media: [],
  status: "pendiente",
  resolution_note: "",
  reviewed_at: null,
  created_at: "2026-12-15T12:00:00Z",
  ...parcial,
});

test("los datos del pasaje registran código, vuelo y hora, y dejan el viaje Emitido", () => {
  const n = novedad({ proposal: { reserva: "QWE789", vuelo: "LA 345", hora: "10:00", resumen: "Mandó su pasaje." } });
  assert.deepEqual(lineasDePropuesta(n, viaje).map((l) => `${l.campo}: ${l.antes} → ${l.despues}`), [
    "Hora: 08:30 → 10:00",
    "Vuelo: — → LA 345",
    "Reserva: — → QWE789",
    "Estado: Solicitado → Emitido",
  ]);
  const resultado = cambioDeNovedad(n, viaje);
  assert.ok("cambio" in resultado);
  // El monto no está: la bandeja nunca lo toca.
  assert.deepEqual(resultado.cambio, {
    requested_time: "10:00",
    flight: "LA 345",
    pnr: "QWE789",
    status: "Emitido",
    notes: "Viaja con herramientas\nMotivo del cambio: Según WhatsApp del trabajador: Mandó su pasaje.",
  });
});

test("«no viajo» anula; «otra fecha» cambia la fecha; el motivo dice de dónde vino y pasa el mínimo", () => {
  const anular = cambioDeNovedad(novedad({ kind: "no_viajo", proposal: { anular: true } }), viaje);
  assert.ok("cambio" in anular && anular.cambio.status === "Anulado");
  assert.equal(anular.motivo, "Según WhatsApp del trabajador: no viaja.");
  const fecha = cambioDeNovedad(novedad({ kind: "otra_fecha", proposal: { fecha: "2026-12-17" } }), viaje);
  assert.ok("cambio" in fecha && fecha.cambio.date === "2026-12-17" && fecha.cambio.status === undefined);
  for (const kind of ["no_viajo", "otra_fecha", "problema", "datos_pasaje"] as const) {
    assert.equal(problemaDeMotivo(motivoDeNovedad(novedad({ kind }))), null, kind);
  }
});

test("sin cambio o sin viaje no aplica: lo dice para ajustarlo a mano", () => {
  assert.match((cambioDeNovedad(novedad({ kind: "problema" }), viaje) as { problema: string }).problema, /no trae un cambio/);
  assert.match((cambioDeNovedad(novedad({ proposal: { reserva: "QWE789" } }), undefined) as { problema: string }).problema, /de qué viaje/);
  assert.match((cambioDeNovedad(novedad({ person_id: "otra", proposal: { reserva: "QWE789" } }), viaje) as { problema: string }).problema, /no es de esa persona/);
  // Lo que ya está así no es un cambio.
  assert.deepEqual(lineasDePropuesta(novedad({ proposal: { hora: "08:30", fecha: "2026-12-16" } }), viaje), []);
  assert.deepEqual(lineasDePropuesta(novedad({ kind: "no_viajo" }), { ...viaje, status: "Anulado" }), []);
});

test("la propuesta que viene de la base se vuelve a comprobar", () => {
  const n = leerNovedad({
    id: "n1",
    person_id: "p1",
    trip_id: null,
    kind: "borrar",
    proposal: { fecha: "mañana", hora: "8", vuelo: "<script>", reserva: "QWE789", anular: "sí", resumen: "x".repeat(300) },
    media: [{ id: "123", tipo: "imagen" }, { id: "../../etc", tipo: "documento" }],
    status: "otra",
    created_at: "2026-12-15T12:00:00Z",
  });
  assert.equal(n.kind, "problema");
  assert.equal(n.status, "pendiente");
  assert.equal(n.trip_id, null);
  assert.deepEqual(Object.keys(n.proposal).sort(), ["reserva", "resumen"]);
  assert.equal(n.proposal.resumen?.length, 200);
  assert.deepEqual(n.media.map((m) => m.id), ["123"]);
});

test("la confirmación vale mientras el viaje siga como estaba cuando confirmó", () => {
  const emitido: Trip = { ...viaje, status: "Emitido", pnr: "QWE789", flight: "LA 345" };
  const confirmacion = { trip_id: "t1", created_at: "2026-12-15T10:00:00Z", snapshot: { fecha: "2026-12-16", hora: "08:30", vuelo: "LA 345", reserva: "QWE789" } };
  assert.equal(confirmacionVigente(emitido, [confirmacion]), confirmacion);
  assert.equal(confirmacionVigente({ ...emitido, requested_time: "10:00" }, [confirmacion]), null, "cambió la hora");
  assert.equal(confirmacionVigente({ ...emitido, date: "2026-12-17" }, [confirmacion]), null, "cambió la fecha");
  assert.equal(confirmacionVigente({ ...emitido, status: "Anulado" }, [confirmacion]), null, "anulado");
  // Vale la más reciente.
  const vieja = { ...confirmacion, created_at: "2026-12-14T10:00:00Z", snapshot: { ...confirmacion.snapshot, hora: "07:00" } };
  assert.equal(confirmacionVigente(emitido, [vieja, confirmacion]), confirmacion);
  assert.deepEqual([...confirmacionesVigentes([emitido, { ...viaje, id: "t2" }], [confirmacion]).keys()], ["t1"]);
});

test("pendientes primero, de la más antigua; resueltas después, de la más reciente", () => {
  const { pendientes, resueltas } = ordenarNovedades([
    novedad({ id: "a", created_at: "2026-12-15T12:00:00Z" }),
    novedad({ id: "b", created_at: "2026-12-14T12:00:00Z" }),
    novedad({ id: "c", status: "descartada", reviewed_at: "2026-12-10T00:00:00Z" }),
    novedad({ id: "d", status: "aplicada", reviewed_at: "2026-12-12T00:00:00Z" }),
  ]);
  assert.deepEqual(pendientes.map((n) => n.id), ["b", "a"]);
  assert.deepEqual(resueltas.map((n) => n.id), ["d", "c"]);
});

test("la demostración trae una confirmación vigente y dos novedades que se pueden aplicar o resolver", () => {
  const viajes = makeDemoTrips(makeDemoPeople());
  const { novedades, confirmaciones } = makeDemoBandeja(viajes);
  assert.equal(confirmacionesVigentes(viajes, confirmaciones).size, 1);
  const pendientes = novedades.filter((n) => n.status === "pendiente");
  assert.deepEqual(pendientes.map((n) => n.kind).sort(), ["datos_pasaje", "otra_fecha"]);
  for (const n of pendientes) {
    assert.ok("cambio" in cambioDeNovedad(n, viajes.find((v) => v.id === n.trip_id)), n.kind);
  }
});
