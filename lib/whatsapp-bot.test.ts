// El bot de WhatsApp sin red: lo que entra por el webhook, el enmascarado, la
// lectura con IA (con un modelo de mentira) y cada camino de la conversación.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { accion, firmaValida, leerAccion, leerMensajes, leerSinNumero, type MensajeEntrante } from "./whatsapp-entrada.ts";
import { enmascararMensaje, extraerDatos } from "./whatsapp-mascara.ts";
import { crearLector, interpretarLectura, lineasDeViajes } from "./whatsapp-ia.ts";
import { atenderMensaje, fechaLarga, TEXTOS, textoDeVuelos, type DependenciasDelBot, type Espera, type ViajeDelBot } from "./whatsapp-bot.ts";
import type { ClienteMensajes } from "./bita-agente.ts";

const V1 = "11111111-1111-4111-8111-111111111111";
const V2 = "22222222-2222-4222-8222-222222222222";
const AJENO = "99999999-9999-4999-8999-999999999999";
const HOY = "2026-12-15";

test("los botones llevan una acción que vuelve tal cual, y nada más se acepta", () => {
  assert.deepEqual(leerAccion(accion.confirmar(V1)), { tipo: "confirmar", viaje: V1 });
  assert.deepEqual(leerAccion(accion.problema(V1)), { tipo: "problema", viaje: V1 });
  assert.deepEqual(leerAccion(accion.novedad("otra_fecha", V1)), { tipo: "novedad", clase: "otra_fecha", viaje: V1 });
  assert.deepEqual(leerAccion(accion.menu("pasaje")), { tipo: "menu", opcion: "pasaje" });
  for (const malo of ["C:no-es-uuid", "N:borrar:" + V1, "X:" + V1, "", null, 42, `C:${V1}:extra`]) {
    assert.equal(leerAccion(malo), null, String(malo));
  }
  assert.ok(accion.novedad("datos_pasaje", V1).length <= 256, "Meta acepta hasta 256 caracteres");
});

test("la firma de Meta se comprueba sobre el cuerpo exacto, en tiempo constante", () => {
  const cuerpo = '{"object":"whatsapp_business_account"}';
  const firma = "sha256=" + createHmac("sha256", "secreto").update(cuerpo).digest("hex");
  assert.equal(firmaValida(cuerpo, firma, "secreto"), true);
  assert.equal(firmaValida(cuerpo + " ", firma, "secreto"), false, "un byte distinto no vale");
  assert.equal(firmaValida(cuerpo, firma, "otro"), false);
  assert.equal(firmaValida(cuerpo, null, "secreto"), false);
  assert.equal(firmaValida(cuerpo, firma, ""), false, "sin secreto no vale nada");
  assert.equal(firmaValida(cuerpo, "sha256=abc", "secreto"), false);
});

function aviso(mensajes: unknown[]) {
  return { object: "whatsapp_business_account", entry: [{ changes: [{ value: { messages: mensajes, statuses: [{ id: "x" }] } }] }] };
}

test("lee texto, botones de plantilla, respuestas interactivas, fotos y PDF; deja fuera lo raro", () => {
  const mensajes = leerMensajes(
    aviso([
      { id: "m1", from: "56911111111", type: "text", text: { body: "hola" } },
      { id: "m2", from: "56911111111", type: "button", button: { text: "Confirmo", payload: accion.confirmar(V1) } },
      { id: "m3", from: "56911111111", type: "interactive", interactive: { list_reply: { id: accion.novedad("no_viajo", V1), title: "No viajo" } } },
      { id: "m4", from: "56911111111", type: "image", image: { id: "777", mime_type: "image/jpeg", caption: "mi pasaje" } },
      { id: "m5", from: "56911111111", type: "document", document: { id: "888", mime_type: "application/pdf", filename: "../pasaje.pdf" } },
      { id: "m6", from: "56911111111", type: "audio", audio: { id: "999" } },
      { id: "m7", from: "no-es-numero", type: "text", text: { body: "x" } },
      { from: "56911111111", type: "text", text: { body: "sin id" } },
    ]),
  );
  assert.deepEqual(mensajes.map((m) => m.tipo), ["texto", "boton", "boton", "imagen", "documento", "otro"]);
  assert.deepEqual(mensajes[1].accion, { tipo: "confirmar", viaje: V1 });
  assert.deepEqual(mensajes[2].accion, { tipo: "novedad", clase: "no_viajo", viaje: V1 });
  assert.deepEqual(mensajes[3].medio, { id: "777", tipo: "imagen", mime: "image/jpeg", nombre: "" });
  assert.equal(mensajes[3].texto, "mi pasaje");
  assert.equal(mensajes[4].medio?.nombre, "..pasaje.pdf", "sin barras en el nombre");
  assert.deepEqual(leerMensajes({ object: "page" }), []);
  assert.deepEqual(leerMensajes(null), []);
});

test("con nombre de usuario y sin número: no se atiende como mensaje, pero tampoco se pierde", () => {
  const cuerpo = aviso([
    // Meta omite `from` y manda el identificador del negocio (`from_user_id`).
    { id: "s1", from_user_id: "CL.13491208655302741918", type: "text", text: { body: "hola" } },
    { id: "s2", from_user_id: "CL.13491208655302741918", type: "text", text: { body: "¿estás?" } },
    // Con número y con identificador: se atiende por el número, como siempre.
    { id: "s3", from: "56911111111", from_user_id: "CL.99999999999999999999", type: "text", text: { body: "hola" } },
    { id: "s4", from_user_id: "no es un identificador", type: "text", text: { body: "x" } },
    { from_user_id: "CL.1", type: "text", text: { body: "sin id" } },
  ]);
  assert.deepEqual(leerMensajes(cuerpo).map((m) => m.id), ["s3"]);
  assert.deepEqual(leerSinNumero(cuerpo), [{ id: "s1", usuario: "CL.13491208655302741918" }], "uno por persona");
  assert.deepEqual(leerSinNumero({ object: "page" }), []);
  assert.deepEqual(leerSinNumero(null), []);
});

test("el enmascarado quita nombre, RUT, teléfono, correo y montos, y cambia código y vuelo por marcas", () => {
  const original =
    "Hola, soy Persona Ejemplo Prueba (rut 12.345.678-5, +56 9 1234 5678, yo@example.test). Mi código de reserva es djvhqq, vuelo LA 340 a las 08:30 el 22/12, pagué $84.990";
  const m = enmascararMensaje(original, "Persona Ejemplo Prueba");
  for (const dato of ["Persona", "Ejemplo", "12.345.678", "1234 5678", "yo@example", "djvhqq", "DJVHQQ", "LA 340", "84.990"]) {
    assert.ok(!m.texto.includes(dato), `no debía llegar ${dato}: ${m.texto}`);
  }
  assert.match(m.texto, /\[RESERVA 1\]/);
  assert.match(m.texto, /\[VUELO 1\]/);
  assert.match(m.texto, /08:30 el 22\/12/, "la hora y la fecha sí llegan");
  assert.equal(m.restaurar("[RESERVA 1]"), "DJVHQQ");
  assert.equal(m.restaurar("[VUELO 1]"), "LA 340");
  assert.equal(m.restaurar("[RESERVA 2]"), null);
  assert.equal(m.restaurar("ABC123"), null, "el modelo no puede inventar un código");
  // Un pasaje copiado: APELLIDO/NOMBRE y dos palabras con mayúscula que no son lugares.
  const pasaje = enmascararMensaje("PASAJERO/UNO MR Santiago Copiapó XYZ789 Otra Persona viaja", "Nadie");
  assert.ok(!/PASAJERO\/UNO|Otra Persona/.test(pasaje.texto), pasaje.texto);
  assert.match(pasaje.texto, /Santiago Copiapó/, "las ciudades quedan");
  assert.equal(pasaje.restaurar("[RESERVA 1]"), "XYZ789");
});

test("sin modelo se leen el código, el vuelo, la hora y la fecha inequívocos", () => {
  assert.deepEqual(extraerDatos("código ABC123, vuelo LA 340 a las 8:30 el 22/12", HOY), {
    reserva: "ABC123",
    vuelo: "LA 340",
    hora: "08:30",
    fecha: "2026-12-22",
  });
  assert.deepEqual(extraerDatos("viajo el 3 de enero", HOY), { fecha: "2027-01-03" }, "sin año, la próxima");
  assert.deepEqual(extraerDatos("el martes 22 viajo mejor, en el vuelo de las 10", HOY), {}, "nada dudoso");
  assert.deepEqual(extraerDatos("31/02", HOY), {}, "una fecha que no existe no se inventa");
});

const viajes: ViajeDelBot[] = [
  { id: V1, fecha: "2026-12-16", sentido: "SUBIDA", origen: "Santiago", destino: "Copiapó", hora: "08:30", estado: "Emitido", reserva: "ABC123", vuelo: "LA 340", confirmado: false },
  { id: V2, fecha: "2026-12-22", sentido: "BAJADA", origen: "Copiapó", destino: "Santiago", hora: null, estado: "Planificado", reserva: "", vuelo: "", confirmado: false },
];

test("al modelo le llegan los viajes sin código ni vuelo, y lo que responde se comprueba", () => {
  const lineas = lineasDeViajes(viajes);
  assert.match(lineas, /V1: miércoles 2026-12-16, subida a la obra, Santiago → Copiapó, a las 08:30, con pasaje/);
  assert.ok(!/ABC123|LA 340/.test(lineas));
  const mascara = enmascararMensaje("el código es QWE789 vuelo H2 100", "Nadie");
  const leida = interpretarLectura(
    { intencion: "datos_pasaje", viaje: "V2", fecha: null, hora: "10:00", vuelo: "[VUELO 1]", reserva: "[RESERVA 1]", resumen: "Manda su pasaje." },
    { viajes, mascara, original: "el código es QWE789 vuelo H2 100", hoy: HOY },
  );
  assert.deepEqual(leida, {
    intencion: "datos_pasaje",
    viajeId: V2,
    propuesta: { hora: "10:00", vuelo: "H2 100", reserva: "QWE789", resumen: "Manda su pasaje." },
  });
  // Un viaje que no existe, una fecha imposible o un código inventado no pasan.
  const inventada = interpretarLectura(
    { intencion: "otra_fecha", viaje: "V9", fecha: "2026-02-30", hora: "25:00", vuelo: "LA 999", reserva: "ZZZ999", resumen: "x" },
    { viajes, mascara: enmascararMensaje("otro día", "Nadie"), original: "otro día", hoy: HOY },
  );
  assert.deepEqual(inventada, { intencion: "otra_fecha", viajeId: null, propuesta: { resumen: "x" } });
  assert.equal(interpretarLectura({ intencion: "borrar" }, { viajes, mascara, original: "", hoy: HOY }), null);
  assert.deepEqual(
    interpretarLectura({ intencion: "no_viajo", viaje: "V1", resumen: "" }, { viajes, mascara, original: "no viajo", hoy: HOY })?.propuesta,
    { anular: true },
  );
});

test("el lector gasta cupo, no manda datos personales al modelo y sin cupo no pregunta", async () => {
  const pedidos: string[] = [];
  const cliente: ClienteMensajes = {
    messages: {
      async create(params) {
        pedidos.push(JSON.stringify(params));
        return {
          stop_reason: "tool_use",
          usage: { input_tokens: 10, output_tokens: 5 },
          content: [{ type: "tool_use", name: "leer_mensaje", id: "t", input: { intencion: "otra_fecha", viaje: "V1", fecha: "2026-12-17", hora: null, vuelo: null, reserva: null, resumen: "Viaja un día después." } }],
        } as never;
      },
    },
  };
  let cupo = 1;
  const leer = crearLector({ cliente: () => cliente, modelo: "m", reservar: async () => cupo-- > 0, enmascarar: enmascararMensaje });
  const entrada = { personaId: "p", nombre: "Persona Ejemplo", texto: "Soy Persona Ejemplo, viajo el jueves. Mi fono 912345678", viajes, hoy: HOY };
  const lectura = await leer(entrada);
  assert.deepEqual(lectura, { intencion: "otra_fecha", viajeId: V1, propuesta: { fecha: "2026-12-17", resumen: "Viaja un día después." } });
  assert.equal(pedidos.length, 1);
  for (const dato of ["Persona Ejemplo", "912345678", "ABC123", "LA 340"]) assert.ok(!pedidos[0].includes(dato), dato);
  assert.equal(await leer(entrada), null, "sin cupo, sin IA");
  assert.equal(pedidos.length, 1);
});

// --- La conversación, con todo lo externo de mentira. ---

type Registro = {
  respuestas: { tipo: string; texto: string; ids: string[] }[];
  novedades: { tipo: string; viajeId: string | null; texto: string; propuesta: object; medios: number }[];
  detalles: { novedad: string; texto: string; propuesta: object }[];
  confirmados: string[];
  esperas: (Espera | null)[];
};

function bot(opciones: { persona?: boolean; espera?: Espera | null; viajes?: ViajeDelBot[]; leer?: DependenciasDelBot["leer"]; nuevo?: boolean } = {}) {
  const r: Registro = { respuestas: [], novedades: [], detalles: [], confirmados: [], esperas: [] };
  const lista = opciones.viajes ?? viajes;
  const deps: DependenciasDelBot = {
    recibir: async () =>
      opciones.nuevo === false
        ? { nuevo: false }
        : { nuevo: true, mensaje: "msg-1", persona: opciones.persona === false ? null : { id: "p1", nombre: "Persona Ejemplo" }, espera: opciones.espera ?? null },
    viajes: async () => ({ hoy: HOY, viajes: lista }),
    confirmar: async (_p, viaje) => {
      if (!lista.some((v) => v.id === viaje)) return { ok: false, motivo: "no_existe" };
      r.confirmados.push(viaje);
      return { ok: true };
    },
    crearNovedad: async (n) => {
      r.novedades.push({ tipo: n.tipo, viajeId: n.viajeId, texto: n.texto, propuesta: n.propuesta, medios: n.medios.length });
      return "nov-1";
    },
    agregarDetalle: async (novedad, _p, texto, propuesta) => {
      r.detalles.push({ novedad, texto, propuesta });
      return true;
    },
    fijarEspera: async (_wa, _p, espera) => {
      r.esperas.push(espera);
    },
    responder: {
      texto: async (_para, texto) => void r.respuestas.push({ tipo: "texto", texto, ids: [] }),
      botones: async (_para, texto, botones) => void r.respuestas.push({ tipo: "botones", texto, ids: botones.map((b) => b.id) }),
      lista: async (_para, texto, _boton, filas) => void r.respuestas.push({ tipo: "lista", texto, ids: filas.map((f) => f.id) }),
    },
    leer: opciones.leer,
  };
  return { deps, r };
}

const msg = (parcial: Partial<MensajeEntrante>): MensajeEntrante => ({
  id: "wamid.x",
  de: "56911111111",
  tipo: "texto",
  texto: "",
  accion: null,
  medio: null,
  ...parcial,
});

test("un mensaje repetido no se atiende y un número desconocido recibe la respuesta amable", async () => {
  const repetido = bot({ nuevo: false });
  assert.equal(await atenderMensaje(msg({ texto: "hola" }), repetido.deps), "repetido");
  assert.equal(repetido.r.respuestas.length, 0);
  const desconocido = bot({ persona: false });
  assert.equal(await atenderMensaje(msg({ texto: "hola" }), desconocido.deps), "desconocido");
  assert.equal(desconocido.r.respuestas[0].texto, TEXTOS.desconocido);
});

test("«Confirmo» confirma su viaje y no el de otro", async () => {
  const { deps, r } = bot();
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "confirmar", viaje: V1 } }), deps), "confirmado");
  assert.deepEqual(r.confirmados, [V1]);
  assert.match(r.respuestas[0].texto, /confirmado tu vuelo del miércoles 16 de diciembre/);
  const ajeno = bot();
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "confirmar", viaje: AJENO } }), ajeno.deps), "no_confirmado");
  assert.deepEqual(ajeno.r.confirmados, []);
  assert.equal(ajeno.r.respuestas[0].texto, TEXTOS.noEsTuyo);
});

test("«Tengo un problema» ofrece la lista, y «No viajo» crea la novedad y pide el motivo", async () => {
  const { deps, r } = bot();
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "problema", viaje: V1 } }), deps), "lista_de_problemas");
  assert.deepEqual(r.respuestas[0].ids, [
    accion.novedad("no_viajo", V1),
    accion.novedad("otra_fecha", V1),
    accion.novedad("datos_pasaje", V1),
    accion.novedad("problema", V1),
  ]);
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "novedad", clase: "no_viajo", viaje: V1 } }), deps), "pide_detalle");
  assert.deepEqual(r.novedades, [{ tipo: "no_viajo", viajeId: V1, texto: "", propuesta: { anular: true }, medios: 0 }]);
  assert.deepEqual(r.esperas.at(-1), { tipo: "detalle", novedad: "nov-1", viaje: V1 });
  // Lo siguiente que escribe se suma a esa novedad.
  const siguiente = bot({ espera: { tipo: "detalle", novedad: "nov-1", viaje: V1 } });
  assert.equal(await atenderMensaje(msg({ texto: "Me enfermé" }), siguiente.deps), "detalle");
  assert.deepEqual(siguiente.r.detalles, [{ novedad: "nov-1", texto: "Me enfermé", propuesta: {} }]);
  assert.equal(siguiente.r.respuestas[0].texto, TEXTOS.gracias);
  assert.equal(siguiente.r.esperas.at(-1), null, "y el bot deja de esperar");
});

test("los datos del pasaje: pide, lee sin IA y no crea nada si no encuentra datos", async () => {
  const { deps, r } = bot();
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "menu", opcion: "pasaje" } }), deps), "pide_pasaje");
  assert.deepEqual(r.esperas.at(-1), { tipo: "datos_pasaje", novedad: null, viaje: null }, "con dos viajes no adivina");
  const vacio = bot({ espera: { tipo: "datos_pasaje", novedad: null, viaje: V2 } });
  assert.equal(await atenderMensaje(msg({ texto: "no sé" }), vacio.deps), "pide_pasaje");
  assert.equal(vacio.r.novedades.length, 0);
  const lleno = bot({ espera: { tipo: "datos_pasaje", novedad: null, viaje: V2 } });
  assert.equal(await atenderMensaje(msg({ texto: "código QWE789 vuelo H2 100 a las 17:40" }), lleno.deps), "novedad");
  assert.deepEqual(lleno.r.novedades, [
    { tipo: "datos_pasaje", viajeId: V2, texto: "código QWE789 vuelo H2 100 a las 17:40", propuesta: { reserva: "QWE789", vuelo: "H2 100", hora: "17:40" }, medios: 0 },
  ]);
  // Una foto entra como novedad con su archivo, aunque no se pueda leer.
  const foto = bot({ espera: { tipo: "datos_pasaje", novedad: null, viaje: V2 } });
  await atenderMensaje(msg({ tipo: "imagen", medio: { id: "777", tipo: "imagen", mime: "image/jpeg", nombre: "" } }), foto.deps);
  assert.equal(foto.r.novedades[0].medios, 1);
  assert.equal(foto.r.novedades[0].texto, "[foto]");
  assert.equal(foto.r.respuestas[0].texto, TEXTOS.graciasFoto);
});

test("un saludo recibe el menú y «Mis vuelos» la lista, sin montos", async () => {
  const { deps, r } = bot();
  assert.equal(await atenderMensaje(msg({ texto: "Hola!" }), deps), "menu");
  assert.deepEqual(r.respuestas[0].ids, [accion.menu("vuelos"), accion.menu("cambio"), accion.menu("pasaje")]);
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "menu", opcion: "vuelos" } }), deps), "vuelos");
  assert.equal(r.respuestas[1].texto, textoDeVuelos(viajes));
  assert.match(r.respuestas[1].texto, /Miércoles 16 de diciembre: Subida Santiago → Copiapó, LA 340 a las 08:30\. Código ABC123\./);
  assert.match(r.respuestas[1].texto, /Martes 22 de diciembre: Bajada Copiapó → Santiago\. Pasaje por confirmar\./);
  // «Avisar un cambio» con dos viajes pregunta cuál.
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "menu", opcion: "cambio" } }), deps), "lista_de_problemas");
  assert.deepEqual(r.respuestas[2].ids, [accion.problema(V1), accion.problema(V2)]);
  // Sin viajes, lo dice.
  const sinViajes = bot({ viajes: [] });
  assert.equal(await atenderMensaje(msg({ tipo: "boton", accion: { tipo: "menu", opcion: "cambio" } }), sinViajes.deps), "sin_viajes");
});

test("un mensaje libre: con IA se clasifica; sin IA queda como novedad tal cual", async () => {
  const conIa = bot({
    leer: async () => ({ intencion: "otra_fecha", viajeId: V2, propuesta: { fecha: "2026-12-23", resumen: "Baja un día después." } }),
  });
  assert.equal(await atenderMensaje(msg({ texto: "me cambiaron, bajo el miércoles 23" }), conIa.deps), "novedad");
  assert.deepEqual(conIa.r.novedades, [
    { tipo: "otra_fecha", viajeId: V2, texto: "me cambiaron, bajo el miércoles 23", propuesta: { fecha: "2026-12-23", resumen: "Baja un día después." }, medios: 0 },
  ]);
  const sinIa = bot();
  assert.equal(await atenderMensaje(msg({ texto: "tengo un problema con el traslado" }), sinIa.deps), "novedad");
  assert.deepEqual(sinIa.r.novedades[0].tipo, "problema");
  // «confirmo» escrito no confirma solo: pide tocar el botón del viaje.
  const confirma = bot({ leer: async () => ({ intencion: "confirmar", viajeId: V1, propuesta: {} }) });
  assert.equal(await atenderMensaje(msg({ texto: "sí, confirmo lo de mañana" }), confirma.deps), "menu");
  assert.deepEqual(confirma.r.confirmados, []);
  assert.deepEqual(confirma.r.respuestas[0].ids, [accion.confirmar(V1), accion.problema(V1)]);
});

test("las fechas se escriben como las lee el trabajador", () => {
  assert.equal(fechaLarga("2026-12-22"), "martes 22 de diciembre");
});
