// La conversación del bot de WhatsApp con el trabajador. Recibe un mensaje ya
// leído (lib/whatsapp-entrada.ts) y decide qué guardar y qué responder.
//
// Todo lo que toca afuera (la base, el envío, el modelo, la descarga de un PDF)
// llega inyectado, así que cada camino se prueba sin red.
//
// Lo que nunca hace: editar un viaje. «Confirmo» queda como confirmación del
// trabajador (no toca `trips`) y todo lo demás es una novedad que un
// administrador revisa en la bandeja (ver docs/whatsapp-bot.md).
//
// Qué entiende:
//   - los botones (de las plantillas y de nuestros mensajes): confirmar,
//     «Tengo un problema», el tipo de problema y el menú;
//   - lo que manda después de que el bot le pidió algo (el detalle de una
//     novedad, o los datos de un pasaje);
//   - un mensaje libre: con IA, si está disponible, se clasifica; sin IA, se
//     guarda como novedad tal cual. Un saludo recibe el menú.

import { accion, type Accion, type MensajeEntrante, type Medio, type TipoDeNovedad } from "./whatsapp-entrada.ts";
import type { LecturaDeMensaje, Propuesta, ViajeParaLeer } from "./whatsapp-ia.ts";
import { extraerDatos } from "./whatsapp-mascara.ts";
import type { Boton, FilaDeLista } from "./send-whatsapp.ts";

export type Persona = { id: string; nombre: string };
export type Espera = { tipo: "detalle" | "datos_pasaje"; novedad: string | null; viaje: string | null };
export type Recepcion =
  | { nuevo: false }
  | { nuevo: true; mensaje: string; persona: Persona | null; espera: Espera | null };

export type ViajeDelBot = ViajeParaLeer & { vuelo: string; confirmado: boolean };
export type ViajesDelBot = { hoy: string; viajes: ViajeDelBot[] };

export type Contexto = { personaId: string | null; viajeId?: string | null };

export type DependenciasDelBot = {
  /** wa_receive: guarda el mensaje y dice quién es y qué esperaba el bot. */
  recibir: (mensaje: MensajeEntrante) => Promise<Recepcion>;
  viajes: (personaId: string) => Promise<ViajesDelBot>;
  confirmar: (personaId: string, viajeId: string, mensajeId: string) => Promise<{ ok: boolean; motivo?: string }>;
  crearNovedad: (novedad: {
    personaId: string;
    viajeId: string | null;
    tipo: TipoDeNovedad;
    texto: string;
    propuesta: Propuesta;
    medios: Medio[];
    mensajeId: string;
  }) => Promise<string>;
  agregarDetalle: (novedadId: string, personaId: string, texto: string, propuesta: Propuesta, medios: Medio[]) => Promise<boolean>;
  fijarEspera: (waId: string, personaId: string | null, espera: Espera | null) => Promise<void>;
  /** Cada respuesta queda anotada como saliente por quien la implementa. */
  responder: {
    texto: (para: string, texto: string, contexto: Contexto) => Promise<void>;
    botones: (para: string, texto: string, botones: Boton[], contexto: Contexto) => Promise<void>;
    lista: (para: string, texto: string, boton: string, filas: FilaDeLista[], contexto: Contexto) => Promise<void>;
  };
  /** La lectura con IA (cupo, enmascarado y modelo adentro). null: no hay IA o se acabó el cupo. */
  leer?: (entrada: { personaId: string; nombre: string; texto: string; viajes: ViajeDelBot[]; hoy: string; contexto?: string }) => Promise<LecturaDeMensaje | null>;
  /** El texto de un PDF que mandó. null si no se pudo leer. */
  textoDeDocumento?: (medio: Medio) => Promise<string | null>;
  registrar?: (evento: string, datos: Record<string, unknown>) => void;
};

export type Resultado =
  | "repetido"
  | "desconocido"
  | "confirmado"
  | "no_confirmado"
  | "lista_de_problemas"
  | "pide_detalle"
  | "pide_pasaje"
  | "novedad"
  | "detalle"
  | "vuelos"
  | "menu"
  | "sin_viajes";

// ---------------------------------------------------------------------------
// Textos. En español de Chile, tuteando, cortos, sin emojis.

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const SEMANA_CORTA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** «martes 22 de diciembre». */
export function fechaLarga(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  return `${SEMANA[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

/** «mar 22 dic». */
export function fechaCorta(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  return `${SEMANA_CORTA[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()].slice(0, 3)}`;
}

const sentido = (s: string) => (s === "SUBIDA" ? "Subida" : s === "BAJADA" ? "Bajada" : "Viaje");
const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? "";

export const TEXTOS = {
  desconocido:
    "Hola. Este número no está registrado en la coordinación de viajes de la obra. Si trabajas en la obra, pide a la coordinación que agregue tu celular a tu ficha.",
  sinNumero:
    "Hola. Como usas nombre de usuario en WhatsApp, no me llegó tu número y no puedo saber quién eres. Avísale a la coordinación de viajes de la obra: cuando te escribamos a tu celular desde este número, ya te voy a reconocer.",
  sinViajes: "No tienes vuelos próximos registrados. Si crees que falta alguno, escríbeme qué pasa y se lo paso a la coordinación.",
  pidePasaje: "Mándame el código de reserva, el vuelo y la hora, o una foto o PDF del pasaje.",
  pasajeSinDatos:
    "No encontré el código ni el vuelo en tu mensaje. Escríbemelos (por ejemplo «código ABC123, vuelo LA 340 a las 08:30») o manda el PDF del pasaje.",
  gracias: "Gracias, se lo pasé a la coordinación. Si cambia tu pasaje, te avisamos por aquí.",
  graciasFoto:
    "Recibí la foto y se la pasé a la coordinación. Si puedes, escríbeme también el código de reserva: así lo registran más rápido.",
  otroTipo: "Por ahora solo leo texto, fotos y PDF. Escríbeme qué necesitas.",
  noEsTuyo: "No encontré ese viaje entre los tuyos. Escríbeme qué pasa y se lo paso a la coordinación.",
};

function textoDeConfirmacion(motivo: string | undefined, viaje: ViajeDelBot | undefined): string {
  if (motivo === "anulado") return "Ese viaje está anulado. Si igual viajas, escríbeme qué pasa y se lo paso a la coordinación.";
  if (motivo === "pasado") return "Ese viaje ya pasó.";
  if (motivo === "no_existe" || !viaje) return TEXTOS.noEsTuyo;
  return "No pude registrar tu confirmación. Intenta de nuevo en un rato.";
}

export function lineaDeViaje(viaje: ViajeDelBot): string {
  const vuelo = [viaje.vuelo || null, viaje.hora ? `a las ${viaje.hora}` : null].filter(Boolean).join(" ");
  const pasaje = viaje.reserva ? `Código ${viaje.reserva}` : "Pasaje por confirmar";
  return [
    `• ${fechaLarga(viaje.fecha).replace(/^./, (l) => l.toUpperCase())}: ${sentido(viaje.sentido)} ${viaje.origen} → ${viaje.destino}`,
    vuelo ? `, ${vuelo}` : "",
    `. ${pasaje}.`,
    viaje.confirmado ? " Confirmado." : "",
  ].join("");
}

export function textoDeVuelos(viajes: ViajeDelBot[]): string {
  if (!viajes.length) return TEXTOS.sinViajes;
  return ["Tus próximos vuelos:", ...viajes.map(lineaDeViaje)].join("\n");
}

const tituloDeViaje = (viaje: ViajeDelBot) => `${sentido(viaje.sentido)} ${fechaCorta(viaje.fecha)}`;
const descripcionDeViaje = (viaje: ViajeDelBot) =>
  `${viaje.origen} → ${viaje.destino}${viaje.hora ? `, ${viaje.hora}` : ""}`;

const PEDIDO_DE_DETALLE: Record<Exclude<TipoDeNovedad, "datos_pasaje">, (viaje?: ViajeDelBot) => string> = {
  no_viajo: (viaje) =>
    `Anotado: no viajas${viaje ? ` el ${fechaLarga(viaje.fecha)}` : ""}. Se lo pasé a la coordinación. Si quieres, cuéntame el motivo en un mensaje.`,
  otra_fecha: () => "Anotado. ¿Qué día viajas? Escríbelo en un mensaje (por ejemplo «el martes 22» o «22/12»).",
  problema: () => "Cuéntame qué pasa en un mensaje y se lo paso a la coordinación.",
};

const SALUDOS = /^(hola|holi|buen[oa]s?( d[ií]as| tardes| noches)?|al[oó]|menu|men[uú]|ayuda|inicio|\?+|ok|gracias|hey|wena[s]?)[\s.!¡¿?]*$/i;

// ---------------------------------------------------------------------------

export async function atenderMensaje(mensaje: MensajeEntrante, deps: DependenciasDelBot): Promise<Resultado> {
  const registrar = deps.registrar ?? (() => {});
  const recepcion = await deps.recibir(mensaje);
  if (!recepcion.nuevo) return "repetido";
  const { persona, espera } = recepcion;
  const para = mensaje.de;
  if (!persona) {
    await deps.responder.texto(para, TEXTOS.desconocido, { personaId: null });
    return "desconocido";
  }
  const contexto: Contexto = { personaId: persona.id };
  const conMensaje = { ...recepcion, persona };

  if (mensaje.accion) return porAccion(mensaje.accion, mensaje, conMensaje, deps);
  if (mensaje.tipo === "otro") {
    await deps.responder.texto(para, TEXTOS.otroTipo, contexto);
    return "menu";
  }
  if (espera) return porEspera(espera, mensaje, conMensaje, deps);
  registrar("whatsapp_mensaje_libre", { tipo: mensaje.tipo });
  return libre(mensaje, conMensaje, deps);
}

type Recibido = { mensaje: string; persona: Persona };

async function viajeDe(deps: DependenciasDelBot, persona: Persona, viajeId: string) {
  const { hoy, viajes } = await deps.viajes(persona.id);
  return { hoy, viajes, viaje: viajes.find((v) => v.id === viajeId) };
}

async function menu(para: string, persona: Persona, deps: DependenciasDelBot): Promise<Resultado> {
  await deps.responder.botones(
    para,
    `Hola ${primerNombre(persona.nombre)}. Soy el asistente de viajes de la obra. ¿Qué necesitas?`,
    [
      { id: accion.menu("vuelos"), titulo: "Mis vuelos" },
      { id: accion.menu("cambio"), titulo: "Avisar un cambio" },
      { id: accion.menu("pasaje"), titulo: "Enviar pasaje" },
    ],
    { personaId: persona.id },
  );
  return "menu";
}

async function listaDeProblemas(para: string, persona: Persona, viaje: ViajeDelBot, deps: DependenciasDelBot): Promise<Resultado> {
  await deps.responder.lista(
    para,
    `¿Qué pasa con tu ${sentido(viaje.sentido).toLowerCase()} del ${fechaLarga(viaje.fecha)} (${viaje.origen} → ${viaje.destino})?`,
    "Elegir",
    [
      { id: accion.novedad("no_viajo", viaje.id), titulo: "No viajo", descripcion: "No vas a tomar este vuelo" },
      { id: accion.novedad("otra_fecha", viaje.id), titulo: "Viajo otro día", descripcion: "Te cambiaron la fecha" },
      { id: accion.novedad("datos_pasaje", viaje.id), titulo: "Datos del pasaje", descripcion: "Código, vuelo u hora" },
      { id: accion.novedad("problema", viaje.id), titulo: "Otro problema" },
    ],
    { personaId: persona.id, viajeId: viaje.id },
  );
  return "lista_de_problemas";
}

async function porAccion(a: Accion, mensaje: MensajeEntrante, r: Recibido, deps: DependenciasDelBot): Promise<Resultado> {
  const para = mensaje.de;
  const { persona } = r;
  const contexto: Contexto = { personaId: persona.id };
  // Un botón corta cualquier cosa que el bot estuviera esperando.
  await deps.fijarEspera(para, persona.id, null);

  if (a.tipo === "menu") {
    const { viajes } = await deps.viajes(persona.id);
    if (a.opcion === "vuelos") {
      await deps.responder.texto(para, textoDeVuelos(viajes), contexto);
      return "vuelos";
    }
    if (!viajes.length) {
      await deps.responder.texto(para, TEXTOS.sinViajes, contexto);
      return "sin_viajes";
    }
    if (a.opcion === "pasaje") {
      const unico = viajes.length === 1 ? viajes[0].id : null;
      await deps.fijarEspera(para, persona.id, { tipo: "datos_pasaje", novedad: null, viaje: unico });
      await deps.responder.texto(para, TEXTOS.pidePasaje, { ...contexto, viajeId: unico });
      return "pide_pasaje";
    }
    if (viajes.length === 1) return listaDeProblemas(para, persona, viajes[0], deps);
    await deps.responder.lista(
      para,
      "¿De qué viaje se trata?",
      "Elegir viaje",
      viajes.slice(0, 10).map((viaje) => ({
        id: accion.problema(viaje.id),
        titulo: tituloDeViaje(viaje),
        descripcion: descripcionDeViaje(viaje),
      })),
      contexto,
    );
    return "lista_de_problemas";
  }

  const { viaje } = await viajeDe(deps, persona, a.viaje);

  if (a.tipo === "confirmar") {
    const resultado = await deps.confirmar(persona.id, a.viaje, r.mensaje);
    if (resultado.ok && viaje) {
      await deps.responder.texto(
        para,
        `Listo, quedó confirmado tu vuelo del ${fechaLarga(viaje.fecha)} (${viaje.origen} → ${viaje.destino}). Buen viaje.`,
        { ...contexto, viajeId: viaje.id },
      );
      return "confirmado";
    }
    await deps.responder.texto(para, textoDeConfirmacion(resultado.motivo, viaje), { ...contexto, viajeId: viaje?.id ?? null });
    return "no_confirmado";
  }

  if (!viaje) {
    await deps.responder.texto(para, TEXTOS.noEsTuyo, contexto);
    return "sin_viajes";
  }
  if (a.tipo === "problema") return listaDeProblemas(para, persona, viaje, deps);

  // a.tipo === "novedad"
  if (a.clase === "datos_pasaje") {
    await deps.fijarEspera(para, persona.id, { tipo: "datos_pasaje", novedad: null, viaje: viaje.id });
    await deps.responder.texto(para, TEXTOS.pidePasaje, { ...contexto, viajeId: viaje.id });
    return "pide_pasaje";
  }
  const novedad = await deps.crearNovedad({
    personaId: persona.id,
    viajeId: viaje.id,
    tipo: a.clase,
    texto: "",
    propuesta: a.clase === "no_viajo" ? { anular: true } : {},
    medios: [],
    mensajeId: r.mensaje,
  });
  await deps.fijarEspera(para, persona.id, { tipo: "detalle", novedad, viaje: viaje.id });
  await deps.responder.texto(para, PEDIDO_DE_DETALLE[a.clase](viaje), { ...contexto, viajeId: viaje.id });
  return "pide_detalle";
}

/** Lo que trae el mensaje para leer: lo escrito y, si es un PDF, su texto. */
async function contenidoDe(mensaje: MensajeEntrante, deps: DependenciasDelBot) {
  const medios = mensaje.medio ? [mensaje.medio] : [];
  let texto = mensaje.texto.trim();
  if (mensaje.medio?.tipo === "documento" && /pdf/i.test(mensaje.medio.mime) && deps.textoDeDocumento) {
    const delDocumento = await deps.textoDeDocumento(mensaje.medio).catch(() => null);
    if (delDocumento) texto = [texto, delDocumento].filter(Boolean).join("\n");
  }
  return { texto, medios };
}

const tieneDatos = (p: Propuesta) => Boolean(p.reserva || p.vuelo || p.hora || p.fecha);

async function porEspera(espera: Espera, mensaje: MensajeEntrante, r: Recibido, deps: DependenciasDelBot): Promise<Resultado> {
  const para = mensaje.de;
  const { persona } = r;
  const { texto, medios } = await contenidoDe(mensaje, deps);
  const { hoy, viajes } = await deps.viajes(persona.id);
  const lectura = texto
    ? await deps
        .leer?.({
          personaId: persona.id,
          nombre: persona.nombre,
          texto,
          viajes,
          hoy,
          contexto: espera.tipo === "datos_pasaje" ? "los datos de su pasaje" : "el detalle de lo que pasa con su viaje",
        })
        .catch(() => null)
    : null;
  const propuesta: Propuesta = { ...extraerDatos(texto, hoy), ...(lectura?.propuesta ?? {}) };
  delete propuesta.anular;
  const loEscrito = mensaje.texto.trim() || (mensaje.medio ? (mensaje.medio.tipo === "imagen" ? "[foto]" : `[documento ${mensaje.medio.nombre || "PDF"}]`) : "");

  if (espera.tipo === "detalle" && espera.novedad) {
    const ok = await deps.agregarDetalle(espera.novedad, persona.id, loEscrito, propuesta, medios);
    await deps.fijarEspera(para, persona.id, null);
    if (ok) {
      await deps.responder.texto(para, mensaje.medio?.tipo === "imagen" ? TEXTOS.graciasFoto : TEXTOS.gracias, {
        personaId: persona.id,
        viajeId: espera.viaje,
      });
      return "detalle";
    }
    // La novedad ya se resolvió: lo que mandó entra como una nueva.
    return libre(mensaje, r, deps);
  }

  // Datos del pasaje.
  if (!tieneDatos(propuesta) && !medios.length) {
    await deps.responder.texto(para, TEXTOS.pasajeSinDatos, { personaId: persona.id, viajeId: espera.viaje });
    return "pide_pasaje";
  }
  const viajeId = espera.viaje ?? lectura?.viajeId ?? viajePorFecha(viajes, propuesta.fecha);
  await deps.crearNovedad({
    personaId: persona.id,
    viajeId,
    tipo: "datos_pasaje",
    texto: loEscrito,
    propuesta,
    medios,
    mensajeId: r.mensaje,
  });
  await deps.fijarEspera(para, persona.id, null);
  await deps.responder.texto(para, mensaje.medio?.tipo === "imagen" ? TEXTOS.graciasFoto : TEXTOS.gracias, {
    personaId: persona.id,
    viajeId,
  });
  return "novedad";
}

/** El único viaje de esa fecha, si hay uno solo. */
function viajePorFecha(viajes: ViajeDelBot[], fecha: string | undefined): string | null {
  if (!fecha) return viajes.length === 1 ? viajes[0].id : null;
  const delDia = viajes.filter((v) => v.fecha === fecha);
  return delDia.length === 1 ? delDia[0].id : null;
}

async function libre(mensaje: MensajeEntrante, r: Recibido, deps: DependenciasDelBot): Promise<Resultado> {
  const para = mensaje.de;
  const { persona } = r;
  const contexto: Contexto = { personaId: persona.id };
  if (!mensaje.medio && (!mensaje.texto.trim() || SALUDOS.test(mensaje.texto.trim()))) return menu(para, persona, deps);

  const { texto, medios } = await contenidoDe(mensaje, deps);
  const { hoy, viajes } = await deps.viajes(persona.id);
  const lectura = texto
    ? await deps.leer?.({ personaId: persona.id, nombre: persona.nombre, texto, viajes, hoy }).catch(() => null)
    : null;
  const loEscrito = mensaje.texto.trim() || (mensaje.medio?.tipo === "imagen" ? "[foto]" : `[documento ${mensaje.medio?.nombre || "PDF"}]`);

  if (lectura?.intencion === "saludo" && !medios.length) return menu(para, persona, deps);
  if (lectura?.intencion === "consulta" && !medios.length) {
    await deps.responder.texto(para, textoDeVuelos(viajes), contexto);
    return "vuelos";
  }
  if (lectura?.intencion === "confirmar" && !medios.length) {
    const viaje = viajes.find((v) => v.id === lectura.viajeId) ?? (viajes.length === 1 ? viajes[0] : undefined);
    if (viaje) {
      // Confirmar por texto pasa por un botón: así nunca se confirma el viaje equivocado.
      await deps.responder.botones(
        para,
        `¿Confirmas tu ${sentido(viaje.sentido).toLowerCase()} del ${fechaLarga(viaje.fecha)} (${viaje.origen} → ${viaje.destino})?`,
        [
          { id: accion.confirmar(viaje.id), titulo: "Confirmo" },
          { id: accion.problema(viaje.id), titulo: "Tengo un problema" },
        ],
        { ...contexto, viajeId: viaje.id },
      );
      return "menu";
    }
    await deps.responder.texto(para, textoDeVuelos(viajes), contexto);
    return "vuelos";
  }

  // Todo lo demás es una novedad. Sin IA (o sin respuesta válida), un archivo
  // se toma como pasaje y un texto como «otro problema», con lo que se pudo leer sin modelo.
  const sinModelo = extraerDatos(texto, hoy);
  const tipo: TipoDeNovedad =
    lectura && lectura.intencion !== "saludo" && lectura.intencion !== "consulta" && lectura.intencion !== "confirmar"
      ? lectura.intencion
      : medios.length || sinModelo.reserva || sinModelo.vuelo
        ? "datos_pasaje"
        : "problema";
  const propuesta: Propuesta = lectura?.propuesta ?? (tipo === "datos_pasaje" ? sinModelo : {});
  const viajeId = lectura?.viajeId ?? viajePorFecha(viajes, tipo === "datos_pasaje" ? sinModelo.fecha : undefined);
  const novedad = await deps.crearNovedad({
    personaId: persona.id,
    viajeId,
    tipo,
    texto: loEscrito,
    propuesta,
    medios,
    mensajeId: r.mensaje,
  });
  // Para «otra fecha» sin fecha, el próximo mensaje se suma a esta novedad.
  if (tipo === "otra_fecha" && !propuesta.fecha) {
    await deps.fijarEspera(para, persona.id, { tipo: "detalle", novedad, viaje: viajeId });
    await deps.responder.texto(para, PEDIDO_DE_DETALLE.otra_fecha(), { ...contexto, viajeId });
    return "pide_detalle";
  }
  await deps.responder.texto(para, mensaje.medio?.tipo === "imagen" ? TEXTOS.graciasFoto : TEXTOS.gracias, { ...contexto, viajeId });
  return "novedad";
}

