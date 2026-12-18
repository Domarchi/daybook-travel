// Los avisos salientes del bot (pasaje emitido, viaje cambiado, anulado), las
// rutas del webhook y del despacho, y los botones del recordatorio. Sin red.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { leerCola, planDeEnvio, queCambio, type AvisoEnCola } from "./whatsapp-avisos.ts";
import { despacharAvisos, manejarDespacho, manejarVerificacion, manejarWebhook } from "./whatsapp-handler.ts";
import { accion } from "./whatsapp-entrada.ts";
import { manejarRecordatorios } from "./recordatorios-handler.ts";
import type { MensajeDeWhatsapp } from "./send-whatsapp.ts";
import { enviarBotones, enviarLista, enviarPorWhatsapp, enviarTextoAUsuario } from "./send-whatsapp.ts";

const V1 = "11111111-1111-4111-8111-111111111111";
const V2 = "22222222-2222-4222-8222-222222222222";
const HOY = "2026-12-15";

function avisoEnCola(parcial: Partial<AvisoEnCola> & { id: string; tipo: AvisoEnCola["tipo"] }, viaje: Partial<AvisoEnCola["viaje"]> = {}): AvisoEnCola {
  return {
    antes: null,
    despues: { fecha: "2026-12-16", hora: "08:30", vuelo: "LA 340", reserva: "ABC123" },
    viaje: { id: V1, fecha: "2026-12-16", sentido: "SUBIDA", origen: "Santiago", destino: "Copiapó", hora: "08:30", estado: "Emitido", reserva: "ABC123", vuelo: "LA 340", ...viaje },
    persona: { id: "p1", nombre: "Persona Ejemplo", telefono: "+56911111111", activa: true },
    ...parcial,
  };
}

const TODAS = { emitido: "pasaje_emitido", cambiado: "viaje_cambiado", anulado: "viaje_anulado" };

test("«emitido» lleva los datos del pasaje y los botones Confirmo y Tengo un problema", () => {
  const { envios, cierres } = planDeEnvio({ hoy: HOY, avisos: [avisoEnCola({ id: "a1", tipo: "emitido" })] }, TODAS);
  assert.deepEqual(cierres, []);
  assert.equal(envios.length, 1);
  assert.deepEqual(envios[0].parametros, ["Persona", "miércoles 16 de diciembre", "Santiago → Copiapó", "LA 340, a las 08:30", "ABC123"]);
  assert.deepEqual(envios[0].botones, [accion.confirmar(V1), accion.problema(V1)]);
  assert.equal(envios[0].plantilla, "pasaje_emitido");
  assert.match(envios[0].texto, /ya está tu pasaje para el miércoles 16 de diciembre/);
});

test("varios cambios del mismo viaje son un solo aviso, con cómo quedó", () => {
  // Emitido y después cambiado: el trabajador no sabía del pasaje, va «emitido» con lo de ahora.
  const emitidoYCambiado = planDeEnvio(
    { hoy: HOY, avisos: [avisoEnCola({ id: "a1", tipo: "emitido" }), avisoEnCola({ id: "a2", tipo: "cambiado" }, { hora: "10:00" })] },
    TODAS,
  );
  assert.deepEqual(emitidoYCambiado.envios.map((e) => [e.tipo, e.avisos]), [["emitido", ["a2"]]]);
  assert.equal(emitidoYCambiado.envios[0].parametros[3], "LA 340, a las 10:00");
  assert.deepEqual(emitidoYCambiado.cierres, [{ avisos: ["a1"], estado: "reemplazado", detalle: "Se juntó con un cambio posterior." }]);

  // Emitido y anulado antes de avisar: nada.
  const emitidoYAnulado = planDeEnvio(
    { hoy: HOY, avisos: [avisoEnCola({ id: "a1", tipo: "emitido" }), avisoEnCola({ id: "a2", tipo: "anulado" }, { estado: "Anulado" })] },
    TODAS,
  );
  assert.deepEqual(emitidoYAnulado.envios, []);
  assert.deepEqual(emitidoYAnulado.cierres, [{ avisos: ["a1", "a2"], estado: "omitido", detalle: "Se anuló antes de avisar el pasaje." }]);

  // Dos cambios: compara con lo de antes del primero.
  const antes = { fecha: "2026-12-16", hora: "08:30", vuelo: "LA 340", reserva: "ABC123" };
  const dosCambios = planDeEnvio(
    {
      hoy: HOY,
      avisos: [
        avisoEnCola({ id: "a1", tipo: "cambiado", antes }, { fecha: "2026-12-17", hora: "08:30" }),
        avisoEnCola({ id: "a2", tipo: "cambiado", antes: { ...antes, fecha: "2026-12-17" }, despues: { ...antes, fecha: "2026-12-17", hora: "10:00" } }, { fecha: "2026-12-17", hora: "10:00" }),
      ],
    },
    TODAS,
  );
  assert.equal(dosCambios.envios[0].tipo, "cambiado");
  assert.equal(dosCambios.envios[0].parametros[2], "la fecha (antes miércoles 16 de diciembre), la hora (antes 08:30)");

  // Cambió y volvió a quedar igual: nada.
  const ida = avisoEnCola({ id: "a1", tipo: "cambiado", antes, despues: { ...antes, hora: "10:00" } });
  const vuelta = avisoEnCola({ id: "a2", tipo: "cambiado", antes: { ...antes, hora: "10:00" }, despues: antes });
  assert.deepEqual(planDeEnvio({ hoy: HOY, avisos: [ida, vuelta] }, TODAS).envios, []);
});

test("no avisa de un viaje pasado, a una ficha sin teléfono, ni sin plantilla", () => {
  const pasado = planDeEnvio({ hoy: HOY, avisos: [avisoEnCola({ id: "a1", tipo: "emitido" }, { fecha: "2026-12-14" })] }, TODAS);
  assert.deepEqual(pasado.cierres[0], { avisos: ["a1"], estado: "omitido", detalle: "El viaje ya pasó." });
  const sinTelefono = avisoEnCola({ id: "a1", tipo: "emitido" });
  sinTelefono.persona = { ...sinTelefono.persona, telefono: null };
  assert.equal(planDeEnvio({ hoy: HOY, avisos: [sinTelefono] }, TODAS).cierres[0].estado, "omitido");
  const sinPlantilla = planDeEnvio({ hoy: HOY, avisos: [avisoEnCola({ id: "a1", tipo: "anulado" }, { estado: "Anulado" })] }, { emitido: "x" });
  assert.deepEqual(sinPlantilla.cierres[0], { avisos: ["a1"], estado: "omitido", detalle: "Falta la plantilla del aviso «anulado»." });
  // Un anulado lleva fecha y ruta, sin botones.
  const anulado = planDeEnvio({ hoy: HOY, avisos: [avisoEnCola({ id: "a1", tipo: "anulado" }, { estado: "Anulado" })] }, TODAS).envios[0];
  assert.deepEqual(anulado.parametros, ["Persona", "miércoles 16 de diciembre", "Santiago → Copiapó"]);
  assert.deepEqual(anulado.botones, []);
});

test("qué cambió se dice en palabras", () => {
  assert.equal(
    queCambio({ fecha: "2026-12-16", hora: null, vuelo: "", reserva: "A1" }, { fecha: "2026-12-16", hora: "07:00", vuelo: "H2 1", reserva: "B2" }),
    "la hora (antes sin hora), el vuelo (antes sin vuelo), el código de reserva (antes A1)",
  );
});

test("la cola rechaza una forma rara y descarta avisos incompletos", () => {
  assert.throws(() => leerCola({ avisos: [] }), /forma inesperada/);
  assert.deepEqual(leerCola({ hoy: HOY, avisos: [{ id: "x", tipo: "borrado" }] }).avisos, []);
});

test("el despacho manda, marca y cuenta; un envío fallido vuelve a la cola", async () => {
  const marcas: [string[], string][] = [];
  const anotados: string[] = [];
  let intento = 0;
  const cuenta = await despacharAvisos({
    reclamar: async () => ({
      hoy: HOY,
      avisos: [
        { id: "a1", tipo: "emitido", antes: null, despues: { fecha: "2026-12-16", hora: "08:30", vuelo: "LA 340", reserva: "ABC123" }, viaje: { id: V1, fecha: "2026-12-16", sentido: "SUBIDA", origen: "Santiago", destino: "Copiapó", hora: "08:30", estado: "Emitido", reserva: "ABC123", vuelo: "LA 340" }, persona: { id: "p1", nombre: "A", telefono: "+56911111111", activa: true } },
        { id: "a2", tipo: "emitido", antes: null, despues: { fecha: "2026-12-17", hora: null, vuelo: "", reserva: "QQQ111" }, viaje: { id: V2, fecha: "2026-12-17", sentido: "BAJADA", origen: "Copiapó", destino: "Santiago", hora: null, estado: "Emitido", reserva: "QQQ111", vuelo: "" }, persona: { id: "p2", nombre: "B", telefono: "+56922222222", activa: true } },
        { id: "a3", tipo: "emitido", antes: null, despues: { fecha: "2026-12-01", hora: null, vuelo: "", reserva: "OLD" }, viaje: { id: "v3", fecha: "2026-12-01", sentido: "BAJADA", origen: "Copiapó", destino: "Santiago", hora: null, estado: "Emitido", reserva: "OLD", vuelo: "" }, persona: { id: "p3", nombre: "C", telefono: "+56933333333", activa: true } },
      ],
    }),
    marcar: async (ids, estado) => void marcas.push([ids, estado]),
    enviar: async () => {
      intento += 1;
      if (intento === 2) throw new Error("WhatsApp rechazó el envío (HTTP 500).");
      return "wamid.out";
    },
    anotar: async (envio) => void anotados.push(envio.viajeId),
    plantillas: TODAS,
  });
  assert.deepEqual(cuenta, { enviados: 1, omitidos: 1, fallidos: 1 });
  assert.deepEqual(marcas, [[["a3"], "omitido"], [["a1"], "enviado"], [["a2"], "fallido"]]);
  assert.deepEqual(anotados, [V1]);
});

test("la ruta del despacho exige sesión de miembro y no trae datos en la respuesta", async () => {
  const pedir = (auth?: string) => new Request("https://x/api/whatsapp/despachar", { method: "POST", headers: auth ? { authorization: auth } : {} });
  const base = { listo: true, esMiembro: async (t: string) => t === "bueno", despachar: async () => ({ enviados: 2, omitidos: 0, fallidos: 0 }) };
  assert.equal((await manejarDespacho({ request: pedir(), ...base })).status, 401);
  assert.equal((await manejarDespacho({ request: pedir("Bearer malo"), ...base })).status, 403);
  assert.equal((await manejarDespacho({ request: pedir("Bearer bueno"), ...base, listo: false })).status, 503);
  const ok = await manejarDespacho({ request: pedir("Bearer bueno"), ...base });
  assert.deepEqual(await ok.json(), { enviados: 2, omitidos: 0, fallidos: 0 });
});

const ENTORNO = {
  WHATSAPP_APP_SECRET: "secreto-app",
  WHATSAPP_VERIFY_TOKEN: "verifica-esto",
  WHATSAPP_TOKEN: "t",
  WHATSAPP_PHONE_NUMBER_ID: "1",
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "s",
};

test("la verificación de Meta devuelve el desafío solo con el token correcto", async () => {
  const url = (token: string) => `https://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=12345`;
  const bien = manejarVerificacion(new Request(url("verifica-esto")), ENTORNO);
  assert.equal(bien.status, 200);
  assert.equal(await bien.text(), "12345");
  assert.equal(manejarVerificacion(new Request(url("otro")), ENTORNO).status, 403);
  assert.equal(manejarVerificacion(new Request(url("verifica-esto")), {}).status, 503, "sin configurar, no verifica");
});

test("el webhook exige la firma, responde al tiro y atiende después, de a uno", async () => {
  const cuerpo = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: { messages: [
      { id: "m1", from: "56911111111", type: "text", text: { body: "hola" } },
      { id: "m2", from: "56911111111", type: "button", button: { text: "Confirmo", payload: accion.confirmar(V1) } },
    ] } }] }],
  });
  const firma = "sha256=" + createHmac("sha256", ENTORNO.WHATSAPP_APP_SECRET).update(cuerpo).digest("hex");
  const pedir = (f: string | null) =>
    new Request("https://x/api/whatsapp/webhook", { method: "POST", body: cuerpo, headers: f ? { "x-hub-signature-256": f } : {} });
  const atendidos: string[] = [];
  let pendiente: (() => Promise<void>) | null = null;
  const comun = {
    entorno: ENTORNO,
    procesar: async (m: { id: string }) => void atendidos.push(m.id),
    enDiferido: (tarea: () => Promise<void>) => {
      pendiente = tarea;
    },
    registrar: () => {},
  };
  assert.equal((await manejarWebhook({ request: pedir(null), ...comun })).status, 401);
  assert.equal((await manejarWebhook({ request: pedir("sha256=" + "0".repeat(64)), ...comun })).status, 401);
  assert.equal(pendiente, null, "sin firma no se atiende nada");
  assert.equal((await manejarWebhook({ request: pedir(firma), ...comun, entorno: { ...ENTORNO, WHATSAPP_APP_SECRET: "" } })).status, 503);
  const respuesta = await manejarWebhook({ request: pedir(firma), ...comun });
  assert.deepEqual(await respuesta.json(), { recibidos: 2 });
  assert.deepEqual(atendidos, [], "responde antes de atender");
  await (pendiente as unknown as () => Promise<void>)();
  assert.deepEqual(atendidos, ["m1", "m2"]);
});

test("a quien escribe sin número se le contesta a su identificador, y queda registrado sin datos", async () => {
  const cuerpo = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: { messages: [
      { id: "s1", from_user_id: "CL.13491208655302741918", type: "text", text: { body: "hola" } },
      { id: "m1", from: "56911111111", type: "text", text: { body: "hola" } },
    ] } }] }],
  });
  const firma = "sha256=" + createHmac("sha256", ENTORNO.WHATSAPP_APP_SECRET).update(cuerpo).digest("hex");
  const tareas: (() => Promise<void>)[] = [];
  const eventos: { evento: string; datos: Record<string, unknown> }[] = [];
  const contestados: string[] = [];
  const atendidos: string[] = [];
  const respuesta = await manejarWebhook({
    request: new Request("https://x/api/whatsapp/webhook", { method: "POST", body: cuerpo, headers: { "x-hub-signature-256": firma } }),
    entorno: ENTORNO,
    procesar: async (m: { id: string }) => void atendidos.push(m.id),
    responderSinNumero: async (usuario) => {
      contestados.push(usuario);
      if (contestados.length > 1) throw new Error("no debería repetirse");
    },
    enDiferido: (tarea) => void tareas.push(tarea),
    registrar: (evento, datos) => void eventos.push({ evento, datos }),
  });
  assert.deepEqual(await respuesta.json(), { recibidos: 1, sinNumero: 1 });
  assert.deepEqual(eventos, [{ evento: "whatsapp_sin_numero", datos: { cantidad: 1 } }], "solo la cantidad, sin el identificador");
  for (const tarea of tareas) await tarea();
  assert.deepEqual(contestados, ["CL.13491208655302741918"]);
  assert.deepEqual(atendidos, ["m1"], "el que trae número se atiende como siempre");

  // Si la respuesta falla, se anota el motivo y no se cae el resto.
  const tareasConFalla: (() => Promise<void>)[] = [];
  const fallas: string[] = [];
  await manejarWebhook({
    request: new Request("https://x/api/whatsapp/webhook", { method: "POST", body: cuerpo, headers: { "x-hub-signature-256": firma } }),
    entorno: ENTORNO,
    procesar: async () => {},
    responderSinNumero: async () => {
      throw new Error("WhatsApp rechazó el envío (HTTP 400).");
    },
    enDiferido: (tarea) => void tareasConFalla.push(tarea),
    registrar: (evento) => void fallas.push(evento),
  });
  for (const tarea of tareasConFalla) await tarea();
  assert.deepEqual(fallas, ["whatsapp_sin_numero", "whatsapp_sin_numero_fallo", "whatsapp_mensaje"]);
});

test("el texto a un identificador va en «recipient», no en «to», y no acepta cualquier cosa", async () => {
  const cuerpos: Record<string, unknown>[] = [];
  const falso = (async (_url: string, init: RequestInit) => {
    cuerpos.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ messages: [{ id: "wamid.2" }] }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal(await enviarTextoAUsuario({ token: "t", numeroId: "1" }, "CL.13491208655302741918", "Hola", falso), "wamid.2");
  assert.deepEqual(cuerpos[0], {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    recipient: "CL.13491208655302741918",
    type: "text",
    text: { preview_url: false, body: "Hola" },
  });
  await assert.rejects(enviarTextoAUsuario({ token: "t", numeroId: "1" }, "56911111111", "Hola", falso), /no es válido/);
  assert.equal(cuerpos.length, 1, "lo inválido no sale");
});

test("las plantillas con botones y los mensajes interactivos van como los espera Meta", async () => {
  const cuerpos: unknown[] = [];
  const falso = (async (_url: string, init: RequestInit) => {
    cuerpos.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const id = await enviarPorWhatsapp(
    { token: "t", numeroId: "1", plantilla: "pasaje_emitido", idioma: "es" },
    { para: "+56911111111", parametros: ["A"], botones: [accion.confirmar(V1), accion.problema(V1)] },
    falso,
  );
  assert.equal(id, "wamid.1");
  const plantilla = cuerpos[0] as { template: { components: unknown[] } };
  assert.deepEqual(plantilla.template.components.slice(1), [
    { type: "button", sub_type: "quick_reply", index: "0", parameters: [{ type: "payload", payload: accion.confirmar(V1) }] },
    { type: "button", sub_type: "quick_reply", index: "1", parameters: [{ type: "payload", payload: accion.problema(V1) }] },
  ]);
  await enviarBotones({ token: "t", numeroId: "1" }, "569", "¿Qué necesitas?", [{ id: "M:V", titulo: "Un título demasiado largo para Meta" }], falso);
  const botones = cuerpos[1] as { interactive: { action: { buttons: { reply: { title: string } }[] } } };
  assert.ok(botones.interactive.action.buttons[0].reply.title.length <= 20);
  await assert.rejects(enviarBotones({ token: "t", numeroId: "1" }, "569", "x", [], falso), /de uno a tres/);
  await assert.rejects(
    enviarLista({ token: "t", numeroId: "1" }, "569", "x", "Elegir", Array.from({ length: 11 }, (_, i) => ({ id: String(i), titulo: "x" })), falso),
    /de una a diez/,
  );
});

test("el recordatorio lleva los botones solo si la plantilla los tiene, y vacía la cola de avisos", async () => {
  const datos = {
    hoy: HOY,
    viajes: [{ id: V1, persona: "Persona Ejemplo", correo: null, telefono: "+56911111111", fecha: "2026-12-16", sentido: "SUBIDA", origen: "Santiago", destino: "Copiapó", hora: "08:30", vuelo: "LA 340", reserva: "ABC123", equipaje: "Mochila" }],
  };
  const correr = async (extra: Record<string, string>) => {
    const enviados: MensajeDeWhatsapp[] = [];
    let despachos = 0;
    const respuesta = await manejarRecordatorios({
      request: new Request("https://x/api/cron/recordatorios", { headers: { authorization: "Bearer cron" } }),
      entorno: { CRON_SECRET: "cron", WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", WHATSAPP_TEMPLATE: "recordatorio", ...extra },
      consultar: async () => datos,
      enviarCorreo: async () => {},
      enviarWhatsapp: async (m) => void enviados.push(m),
      despachar: async () => {
        despachos += 1;
        return { enviados: 1, omitidos: 0, fallidos: 0 };
      },
    });
    return { enviados, despachos, cuerpo: await respuesta.json() };
  };
  const sinBotones = await correr({});
  assert.equal(sinBotones.enviados[0].botones, undefined);
  assert.equal(sinBotones.despachos, 1);
  assert.deepEqual(sinBotones.cuerpo.avisos, { enviados: 1, omitidos: 0, fallidos: 0 });
  const conBotones = await correr({ WHATSAPP_TEMPLATE_BOTONES: "1" });
  assert.deepEqual(conBotones.enviados[0].botones, [accion.confirmar(V1), accion.problema(V1)]);
});
