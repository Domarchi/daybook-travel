// Las rutas del bot de WhatsApp, sin Next ni Supabase adentro: lo que toca
// afuera entra por parámetro, como en el cron de recordatorios y en Bita.
//
//   GET  /api/whatsapp/webhook     Meta verifica la dirección (una vez, al configurarla).
//   POST /api/whatsapp/webhook     Meta avisa de mensajes nuevos. Firma obligatoria.
//   POST /api/whatsapp/despachar   El navegador, después de guardar: manda los
//                                  avisos de la cola. Exige sesión de miembro.
//
// Todo falla cerrado: sin la configuración, 503; con una firma o un token que
// no calzan, 401/403. Las respuestas no traen nombres ni números.

import { firmaValida, leerMensajes, leerSinNumero, type MensajeEntrante } from "./whatsapp-entrada.ts";
import { leerCola, planDeEnvio, type Cierre, type Envio, type Plantillas } from "./whatsapp-avisos.ts";
import { webhookListo, type EntornoDelBot } from "./whatsapp-config.ts";

const json = (cuerpo: unknown, status = 200) =>
  Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });

/** Meta manda como mucho unos pocos KB por aviso; un cuerpo enorme no es de Meta. */
export const MAX_CUERPO = 256 * 1024;

export function manejarVerificacion(request: Request, entorno: EntornoDelBot): Response {
  const esperado = (entorno.WHATSAPP_VERIFY_TOKEN ?? "").trim();
  if (!esperado) return json({ error: "El bot de WhatsApp no está configurado." }, 503);
  const url = new URL(request.url);
  const modo = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const desafio = url.searchParams.get("hub.challenge") ?? "";
  if (modo !== "subscribe" || token !== esperado || !/^[\w-]{1,200}$/.test(desafio)) {
    return json({ error: "No autorizado." }, 403);
  }
  // Meta espera el desafío tal cual, en texto.
  return new Response(desafio, { status: 200, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
}

export async function manejarWebhook({
  request,
  entorno,
  procesar,
  enDiferido,
  responderSinNumero,
  registrar = (evento, datos) => console.info(JSON.stringify({ evento, ...datos })),
}: {
  request: Request;
  entorno: EntornoDelBot;
  /** Atiende un mensaje (lib/whatsapp-bot.ts). */
  procesar: (mensaje: MensajeEntrante) => Promise<unknown>;
  /**
   * Contesta a quien escribió con nombre de usuario y sin número (ver
   * `leerSinNumero`): no se le puede reconocer, pero no se le deja sin respuesta.
   */
  responderSinNumero?: (usuario: string) => Promise<unknown>;
  /** Corre después de responder (`after` de Next). Meta reintenta si se tarda. */
  enDiferido: (tarea: () => Promise<void>) => void;
  registrar?: (evento: string, datos: Record<string, unknown>) => void;
}): Promise<Response> {
  if (!webhookListo(entorno)) return json({ error: "El bot de WhatsApp no está configurado." }, 503);
  const declarado = Number(request.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > MAX_CUERPO) return json({ error: "Demasiado grande." }, 413);
  const cuerpo = await request.text().catch(() => null);
  if (cuerpo === null || cuerpo.length > MAX_CUERPO) return json({ error: "Cuerpo no válido." }, 400);
  if (!firmaValida(cuerpo, request.headers.get("x-hub-signature-256"), (entorno.WHATSAPP_APP_SECRET ?? "").trim())) {
    registrar("whatsapp_firma_invalida", {});
    return json({ error: "No autorizado." }, 401);
  }
  let datos: unknown;
  try {
    datos = JSON.parse(cuerpo);
  } catch {
    return json({ error: "Cuerpo no válido." }, 400);
  }
  const mensajes = leerMensajes(datos);
  const sinNumero = leerSinNumero(datos);
  if (sinNumero.length) {
    // Solo la cantidad: el identificador también es un dato de la persona.
    registrar("whatsapp_sin_numero", { cantidad: sinNumero.length });
    if (responderSinNumero) {
      enDiferido(async () => {
        for (const { usuario } of sinNumero) {
          try {
            await responderSinNumero(usuario);
          } catch (error) {
            registrar("whatsapp_sin_numero_fallo", { motivo: error instanceof Error ? error.message.slice(0, 120) : "error" });
          }
        }
      });
    }
  }
  if (mensajes.length) {
    enDiferido(async () => {
      // De a uno y en orden: dos mensajes seguidos de la misma persona dependen del anterior.
      for (const mensaje of mensajes) {
        try {
          const resultado = await procesar(mensaje);
          registrar("whatsapp_mensaje", { tipo: mensaje.tipo, resultado });
        } catch (error) {
          registrar("whatsapp_fallo", { tipo: mensaje.tipo, motivo: error instanceof Error ? error.message.slice(0, 120) : "error" });
        }
      }
    });
  }
  return json(sinNumero.length ? { recibidos: mensajes.length, sinNumero: sinNumero.length } : { recibidos: mensajes.length });
}

// ---------------------------------------------------------------------------
// El despacho de la cola de avisos (lo usan la ruta y el cron de la tarde).

export type DependenciasDelDespacho = {
  /** wa_outbox_claim(). */
  reclamar: () => Promise<unknown>;
  /** wa_outbox_mark(). */
  marcar: (ids: string[], estado: "enviado" | "omitido" | "reemplazado" | "fallido", detalle: string) => Promise<void>;
  /** Manda la plantilla; devuelve el id de Meta. */
  enviar: (envio: Envio) => Promise<string | null>;
  /** Anota el saliente (wa_log_outgoing). Si falla, el envío igual cuenta. */
  anotar: (envio: Envio, idDeMeta: string | null) => Promise<void>;
  plantillas: Plantillas;
};

export type CuentaDelDespacho = { enviados: number; omitidos: number; fallidos: number };

export async function despacharAvisos(deps: DependenciasDelDespacho): Promise<CuentaDelDespacho> {
  const cola = leerCola(await deps.reclamar());
  const cuenta: CuentaDelDespacho = { enviados: 0, omitidos: 0, fallidos: 0 };
  if (!cola.avisos.length) return cuenta;
  const { envios, cierres } = planDeEnvio(cola, deps.plantillas);
  for (const cierre of cierres as Cierre[]) {
    await deps.marcar(cierre.avisos, cierre.estado, cierre.detalle);
    if (cierre.estado === "omitido") cuenta.omitidos += cierre.avisos.length;
  }
  for (const envio of envios) {
    try {
      const id = await deps.enviar(envio);
      await deps.marcar(envio.avisos, "enviado", "");
      cuenta.enviados += 1;
      await deps.anotar(envio, id).catch(() => {});
    } catch (error) {
      cuenta.fallidos += 1;
      await deps.marcar(envio.avisos, "fallido", error instanceof Error ? error.message.slice(0, 200) : "Falló el envío.");
    }
  }
  return cuenta;
}

export async function manejarDespacho({
  request,
  listo,
  esMiembro,
  despachar,
}: {
  request: Request;
  /** Cuenta de WhatsApp y llave de servicio configuradas. */
  listo: boolean;
  /** Verifica el token de sesión y que sea miembro de Travel. */
  esMiembro: (token: string) => Promise<boolean>;
  despachar: () => Promise<CuentaDelDespacho>;
}): Promise<Response> {
  const m = /^Bearer\s+(\S+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  if (!m) return json({ error: "Inicia sesión." }, 401);
  if (!(await esMiembro(m[1]).catch(() => false))) return json({ error: "Tu cuenta no tiene acceso a Travel." }, 403);
  if (!listo) return json({ error: "Los avisos por WhatsApp no están configurados." }, 503);
  try {
    return json(await despachar());
  } catch (error) {
    console.error("whatsapp: despacho fallido", error instanceof Error ? error.message : "error");
    return json({ error: "No se pudieron mandar los avisos." }, 502);
  }
}
