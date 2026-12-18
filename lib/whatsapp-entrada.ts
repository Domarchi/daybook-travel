// Lo que entra por el webhook de WhatsApp: la firma de Meta, los mensajes que
// trae cada aviso y lo que devuelven los botones.
//
// Puro: sin red ni base. La firma se comprueba con node:crypto.

import { createHmac, timingSafeEqual } from "node:crypto";

export type TipoDeNovedad = "no_viajo" | "otra_fecha" | "problema" | "datos_pasaje";
export const TIPOS_DE_NOVEDAD: TipoDeNovedad[] = ["no_viajo", "otra_fecha", "problema", "datos_pasaje"];

/**
 * Lo que devuelve un botón o una opción de lista. Va escrito en el botón al
 * mandarlo (plantilla o mensaje interactivo) y vuelve tal cual al tocarlo.
 */
export type Accion =
  | { tipo: "confirmar"; viaje: string }
  | { tipo: "problema"; viaje: string }
  | { tipo: "novedad"; clase: TipoDeNovedad; viaje: string }
  | { tipo: "menu"; opcion: "vuelos" | "cambio" | "pasaje" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MENU = { V: "vuelos", C: "cambio", P: "pasaje" } as const;

/** Lo que lleva escrito cada botón. Cortos: Meta acepta hasta 256 caracteres. */
export const accion = {
  confirmar: (viaje: string) => `C:${viaje}`,
  problema: (viaje: string) => `P:${viaje}`,
  novedad: (clase: TipoDeNovedad, viaje: string) => `N:${clase}:${viaje}`,
  menu: (opcion: "vuelos" | "cambio" | "pasaje") => `M:${opcion === "vuelos" ? "V" : opcion === "cambio" ? "C" : "P"}`,
};

/** Lee lo que devolvió un botón. Cualquier otra cosa es null: no se confía en el texto. */
export function leerAccion(valor: unknown): Accion | null {
  if (typeof valor !== "string") return null;
  const partes = valor.trim().split(":");
  if (partes[0] === "C" && partes.length === 2 && UUID.test(partes[1])) return { tipo: "confirmar", viaje: partes[1].toLowerCase() };
  if (partes[0] === "P" && partes.length === 2 && UUID.test(partes[1])) return { tipo: "problema", viaje: partes[1].toLowerCase() };
  if (
    partes[0] === "N" &&
    partes.length === 3 &&
    (TIPOS_DE_NOVEDAD as string[]).includes(partes[1]) &&
    UUID.test(partes[2])
  ) {
    return { tipo: "novedad", clase: partes[1] as TipoDeNovedad, viaje: partes[2].toLowerCase() };
  }
  if (partes[0] === "M" && partes.length === 2 && partes[1] in MENU) {
    return { tipo: "menu", opcion: MENU[partes[1] as keyof typeof MENU] };
  }
  return null;
}

/**
 * La firma que pone Meta en `X-Hub-Signature-256`: «sha256=» y el HMAC del
 * cuerpo tal como llegó, con el secreto de la app. Se compara en tiempo
 * constante. Sin secreto o sin firma, no vale.
 */
export function firmaValida(cuerpo: string, firma: string | null, secreto: string): boolean {
  if (!secreto || !firma) return false;
  const m = /^sha256=([0-9a-f]{64})$/i.exec(firma.trim());
  if (!m) return false;
  const esperada = createHmac("sha256", secreto).update(cuerpo, "utf8").digest();
  const recibida = Buffer.from(m[1], "hex");
  return recibida.length === esperada.length && timingSafeEqual(recibida, esperada);
}

export type Medio = { id: string; tipo: "imagen" | "documento"; mime: string; nombre: string };

export type MensajeEntrante = {
  /** El id de Meta: sirve para no procesar dos veces el mismo mensaje. */
  id: string;
  /** El número de quien escribe, solo dígitos. */
  de: string;
  tipo: "texto" | "boton" | "imagen" | "documento" | "otro";
  /** Lo escrito, el texto del botón o el pie de la foto. */
  texto: string;
  accion: Accion | null;
  medio: Medio | null;
};

const objeto = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown) => (typeof v === "string" ? v : "");
const MAX_TEXTO = 4096;

function medioDe(tipo: "imagen" | "documento", crudo: unknown): Medio | null {
  const m = objeto(crudo);
  const id = texto(m?.id);
  if (!m || !/^[0-9A-Za-z_.-]{1,128}$/.test(id)) return null;
  return {
    id,
    tipo,
    mime: texto(m.mime_type).slice(0, 100),
    nombre: texto(m.filename).replace(/[\\/\u0000-\u001f]/g, "").slice(0, 120),
  };
}

/** Los mensajes crudos de un aviso del webhook, sin mirar todavía su forma. */
function mensajesCrudos(cuerpo: unknown): Record<string, unknown>[] {
  const raiz = objeto(cuerpo);
  if (!raiz || raiz.object !== "whatsapp_business_account") return [];
  const crudos: Record<string, unknown>[] = [];
  for (const entrada of lista(raiz.entry)) {
    for (const cambio of lista(objeto(entrada)?.changes)) {
      for (const crudo of lista(objeto(objeto(cambio)?.value)?.messages)) {
        const m = objeto(crudo);
        if (m) crudos.push(m);
      }
    }
  }
  return crudos;
}

/**
 * Los mensajes que trae un aviso del webhook. Los avisos de estado (entregado,
 * leído) y todo lo que no tenga la forma esperada se dejan fuera sin error:
 * Meta tiene que recibir un 200 igual.
 */
export function leerMensajes(cuerpo: unknown): MensajeEntrante[] {
  const mensajes: MensajeEntrante[] = [];
  for (const m of mensajesCrudos(cuerpo)) {
    const id = texto(m.id);
    const de = texto(m.from).replace(/\D/g, "");
    if (!id || id.length > 200 || !/^\d{6,20}$/.test(de)) continue;
    const base = { id, de, accion: null, medio: null } as const;
    switch (m.type) {
      case "text":
        mensajes.push({ ...base, tipo: "texto", texto: texto(objeto(m.text)?.body).slice(0, MAX_TEXTO) });
        break;
      case "button": {
        // El botón de una plantilla.
        const boton = objeto(m.button);
        mensajes.push({ ...base, tipo: "boton", texto: texto(boton?.text).slice(0, 100), accion: leerAccion(boton?.payload) });
        break;
      }
      case "interactive": {
        // Un botón o una opción de un mensaje interactivo nuestro.
        const interactivo = objeto(m.interactive);
        const elegido = objeto(interactivo?.button_reply) ?? objeto(interactivo?.list_reply);
        mensajes.push({ ...base, tipo: "boton", texto: texto(elegido?.title).slice(0, 100), accion: leerAccion(elegido?.id) });
        break;
      }
      case "image": {
        const medio = medioDe("imagen", m.image);
        mensajes.push({ ...base, tipo: medio ? "imagen" : "otro", texto: texto(objeto(m.image)?.caption).slice(0, MAX_TEXTO), medio });
        break;
      }
      case "document": {
        const medio = medioDe("documento", m.document);
        mensajes.push({ ...base, tipo: medio ? "documento" : "otro", texto: texto(objeto(m.document)?.caption).slice(0, MAX_TEXTO), medio });
        break;
      }
      default:
        // Audio, stickers, ubicación, reacciones: se anotan sin contenido.
        mensajes.push({ ...base, tipo: "otro", texto: "" });
    }
  }
  return mensajes;
}

/**
 * Un mensaje de alguien que usa nombre de usuario en WhatsApp. Si no hubo
 * contacto con su teléfono en los últimos 30 días, Meta no manda el número
 * (`from`) sino un identificador propio de este negocio (`from_user_id`, del
 * tipo «CL.1349…»). Sin número no se sabe quién es: el bot no reconoce a nadie
 * por ese identificador y la base exige un número (migración 017).
 */
export type MensajeSinNumero = { id: string; usuario: string };

/** El identificador de Meta: país, punto y hasta 128 letras o dígitos. */
export const IDENTIFICADOR_DE_USUARIO = /^[A-Z]{2}\.[0-9A-Za-z.]{1,140}$/;

/**
 * Los mensajes que llegaron sin número y con identificador. Si trae los dos,
 * no está aquí: `leerMensajes` lo atiende por el número. Uno por persona.
 */
export function leerSinNumero(cuerpo: unknown): MensajeSinNumero[] {
  const vistos = new Map<string, MensajeSinNumero>();
  for (const m of mensajesCrudos(cuerpo)) {
    const id = texto(m.id);
    const usuario = texto(m.from_user_id).trim();
    if (!id || id.length > 200 || texto(m.from).replace(/\D/g, "")) continue;
    if (!IDENTIFICADOR_DE_USUARIO.test(usuario) || vistos.has(usuario)) continue;
    vistos.set(usuario, { id, usuario });
  }
  return [...vistos.values()];
}
