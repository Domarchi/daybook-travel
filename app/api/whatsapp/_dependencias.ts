// Lo que las rutas del bot de WhatsApp necesitan de afuera, conectado de
// verdad. La lógica está en lib/whatsapp-*.ts y se prueba sin esto.
//
// Dos clientes de Supabase, con papeles separados:
//   - el de SERVICIO: solo llama a las funciones wa_* de la migración 017, que
//     son las únicas que escriben. No lee tablas directo.
//   - el de la PERSONA (la coordinación): para saber si quien pide el despacho
//     o un archivo es miembro, y para leer con sus permisos.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { crearCliente } from "@/lib/bita-agente";
import { MODELO_POR_OMISION } from "@/lib/bita-config";
import { aTexto, extraerDocumento } from "@/lib/bita-documento";
import { descargarMedio, enviarBotones, enviarLista, enviarPorWhatsapp, enviarTexto, enviarTextoAUsuario } from "@/lib/send-whatsapp";
import { atenderMensaje, TEXTOS, type DependenciasDelBot, type Recepcion, type ViajesDelBot } from "@/lib/whatsapp-bot";
import { cuentaDe, iaDiaria, idiomaDe, plantillasDe, tieneIa, type EntornoDelBot } from "@/lib/whatsapp-config";
import type { MensajeEntrante } from "@/lib/whatsapp-entrada";
import { despacharAvisos, type CuentaDelDespacho } from "@/lib/whatsapp-handler";
import { crearLector } from "@/lib/whatsapp-ia";
import { enmascararMensaje } from "@/lib/whatsapp-mascara";

const SIN_SESION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

export const entorno = () => process.env as EntornoDelBot & Record<string, string | undefined>;

function deServicio(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !llave) throw new Error("Falta la llave de servicio de Supabase.");
  return createClient(url, llave, { auth: SIN_SESION });
}

export function deLaPersona(token: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !llave) throw new Error("Falta la URL o la llave publicable de Supabase.");
  return createClient(url, llave, { auth: SIN_SESION, global: { headers: { Authorization: `Bearer ${token}` } } });
}

export async function esMiembro(token: string): Promise<boolean> {
  const cliente = deLaPersona(token);
  const { data: usuario, error } = await cliente.auth.getUser(token);
  if (error || !usuario.user) return false;
  const { data, error: fallo } = await cliente.rpc("is_member");
  return !fallo && data === true;
}

async function rpc<T>(nombre: string, argumentos: Record<string, unknown>): Promise<T> {
  const { data, error } = await deServicio().rpc(nombre, argumentos);
  // Solo el código: el mensaje de Postgres puede traer datos.
  if (error) throw new Error(`Supabase respondió ${error.code ?? "con un error"} en ${nombre}.`);
  return data as T;
}

const registrar = (evento: string, datos: Record<string, unknown>) => console.info(JSON.stringify({ evento, ...datos }));

/** El bot, conectado: guarda con wa_*, responde por WhatsApp y lee con IA si hay llave. */
export function dependenciasDelBot(): DependenciasDelBot {
  const env = entorno();
  const cuenta = cuentaDe(env);
  if (!cuenta) throw new Error("Falta la cuenta de WhatsApp.");

  const anotar = (para: string, contexto: { personaId: string | null; viajeId?: string | null }, tipo: string, texto: string, carga: object, id: string | null) =>
    rpc("wa_log_outgoing", {
      p_wa_id: para.replace(/\D/g, ""),
      p_person: contexto.personaId,
      p_trip: contexto.viajeId ?? null,
      p_kind: tipo,
      p_body: texto,
      p_payload: carga,
      p_wa_message_id: id ?? "",
    }).catch(() => registrar("whatsapp_saliente_sin_anotar", {}));

  return {
    recibir: (m: MensajeEntrante) =>
      rpc<Recepcion>("wa_receive", {
        p_wa_message_id: m.id,
        p_wa_id: m.de,
        p_kind: m.tipo,
        p_body: m.texto,
        p_payload: { accion: m.accion, medio: m.medio },
      }),
    viajes: (personaId) => rpc<ViajesDelBot>("wa_trips", { p_person: personaId }),
    confirmar: (personaId, viajeId, mensajeId) =>
      rpc<{ ok: boolean; motivo?: string }>("wa_confirm", { p_person: personaId, p_trip: viajeId, p_message: mensajeId }),
    crearNovedad: (n) =>
      rpc<string>("wa_report", {
        p_person: n.personaId,
        p_trip: n.viajeId,
        p_kind: n.tipo,
        p_text: n.texto,
        p_proposal: n.propuesta,
        p_media: n.medios,
        p_message: n.mensajeId,
      }),
    agregarDetalle: (novedad, personaId, texto, propuesta, medios) =>
      rpc<boolean>("wa_report_detail", { p_report: novedad, p_person: personaId, p_text: texto, p_proposal: propuesta, p_media: medios }),
    fijarEspera: async (waId, personaId, espera) => {
      await rpc("wa_set_state", {
        p_wa_id: waId,
        p_person: personaId,
        p_awaiting: espera?.tipo ?? null,
        p_report: espera?.novedad ?? null,
        p_trip: espera?.viaje ?? null,
        p_minutes: 120,
      });
    },
    responder: {
      async texto(para, texto, contexto) {
        const id = await enviarTexto(cuenta, para, texto);
        await anotar(para, contexto, "texto", texto, {}, id);
      },
      async botones(para, texto, botones, contexto) {
        const id = await enviarBotones(cuenta, para, texto, botones);
        await anotar(para, contexto, "botones", texto, { botones }, id);
      },
      async lista(para, texto, boton, filas, contexto) {
        const id = await enviarLista(cuenta, para, texto, boton, filas);
        await anotar(para, contexto, "lista", texto, { filas }, id);
      },
    },
    leer: tieneIa(env)
      ? crearLector({
          cliente: () => crearCliente(env.ANTHROPIC_API_KEY),
          modelo: (env.WHATSAPP_MODEL ?? "").trim() || MODELO_POR_OMISION,
          reservar: (personaId) => rpc<boolean>("wa_ai_reserve", { p_person: personaId, p_limit: iaDiaria(env) }),
          enmascarar: enmascararMensaje,
          registrar,
        })
      : undefined,
    async textoDeDocumento(medio) {
      const { bytes } = await descargarMedio(cuenta, medio.id);
      const extraido = await extraerDocumento(bytes);
      return aTexto(extraido.bloques, 8000).texto;
    },
    registrar,
  };
}

export const procesarMensaje = (mensaje: MensajeEntrante) => atenderMensaje(mensaje, dependenciasDelBot());

/**
 * A quien escribió sin número (nombre de usuario de WhatsApp) se le contesta a
 * su identificador. No se anota en la base: `whatsapp_messages` exige un número.
 */
export function responderSinNumero(usuario: string) {
  const cuenta = cuentaDe(entorno());
  if (!cuenta) throw new Error("Falta la cuenta de WhatsApp.");
  return enviarTextoAUsuario(cuenta, usuario, TEXTOS.sinNumero);
}

/** ¿Se puede despachar? La cuenta de WhatsApp y la llave de servicio. */
export function despachoListo(): boolean {
  const env = entorno();
  return Boolean(cuentaDe(env) && env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

export function despacharConectado(): Promise<CuentaDelDespacho> {
  const env = entorno();
  const cuenta = cuentaDe(env);
  if (!cuenta) throw new Error("Falta la cuenta de WhatsApp.");
  return despacharAvisos({
    reclamar: () => rpc("wa_outbox_claim", { p_limit: 50 }),
    marcar: async (ids, estado, detalle) => {
      await rpc("wa_outbox_mark", { p_ids: ids, p_status: estado, p_detail: detalle });
    },
    enviar: (envio) =>
      enviarPorWhatsapp(
        { ...cuenta, plantilla: envio.plantilla, idioma: idiomaDe(env) },
        { para: envio.para, parametros: envio.parametros, botones: envio.botones },
      ),
    anotar: async (envio, id) => {
      await rpc("wa_log_outgoing", {
        p_wa_id: envio.para.replace(/\D/g, ""),
        p_person: envio.personaId,
        p_trip: envio.viajeId,
        p_kind: `aviso_${envio.tipo}`,
        p_body: envio.texto,
        p_payload: { plantilla: envio.plantilla },
        p_wa_message_id: id ?? "",
      });
    },
    plantillas: plantillasDe(env),
  });
}

/** Para la ruta de archivos: el archivo de Meta, si el id está en alguna novedad que la persona puede leer. */
export async function medioDeNovedad(token: string, medioId: string) {
  const cuenta = cuentaDe(entorno());
  if (!cuenta) throw new Error("Falta la cuenta de WhatsApp.");
  const { data, error } = await deLaPersona(token)
    .from("worker_reports")
    .select("id")
    .contains("media", [{ id: medioId }])
    .limit(1);
  if (error || !data?.length) return null;
  return descargarMedio(cuenta, medioId);
}
