// Envío por WhatsApp con la API de WhatsApp Cloud (Meta). Es lo único que sabe
// que existe ese servicio: si se cambia de proveedor, se cambia este archivo.
//
// Un mensaje que inicia la empresa tiene que usar una plantilla aprobada por
// Meta; el texto libre y los mensajes con botones o listas solo se pueden
// mandar dentro de las 24 horas siguientes a un mensaje de la persona (ver
// docs/whatsapp-bot.md). La plantilla se crea y se aprueba en el administrador
// de WhatsApp de Meta: aquí se dice su nombre y se mandan los valores de
// {{1}}, {{2}}… y, si tiene botones de respuesta rápida, lo que cada botón
// devuelve al tocarlo.
//
// El token no se guarda en el repositorio ni se escribe en ningún registro.

import { IDENTIFICADOR_DE_USUARIO } from "./whatsapp-entrada.ts";

export type CuentaDeWhatsapp = {
  token: string;
  /** El id del número que envía, no el número mismo. */
  numeroId: string;
};

export type ConfiguracionDeWhatsapp = CuentaDeWhatsapp & {
  plantilla: string;
  /** El idioma con que se aprobó la plantilla: «es», «es_CL»… */
  idioma: string;
};

export type MensajeDeWhatsapp = {
  /** Internacional, con o sin «+»: +56912345678. */
  para: string;
  parametros: string[];
  /**
   * Lo que devuelve cada botón de respuesta rápida de la plantilla, en orden.
   * Solo si la plantilla aprobada tiene esos botones: si no, Meta rechaza el envío.
   */
  botones?: string[];
};

export type Boton = { id: string; titulo: string };
export type FilaDeLista = { id: string; titulo: string; descripcion?: string };

export const VERSION_DE_LA_API = "v23.0";

// Topes de Meta para los mensajes interactivos.
export const MAX_BOTONES = 3;
export const MAX_TITULO_BOTON = 20;
export const MAX_FILAS = 10;
export const MAX_TITULO_FILA = 24;
export const MAX_DESCRIPCION_FILA = 72;
export const MAX_CUERPO_INTERACTIVO = 1024;
export const MAX_TEXTO = 4096;

/**
 * Lo que WhatsApp acepta en un parámetro: sin saltos de línea ni tabulaciones,
 * sin más de cuatro espacios seguidos, y nunca vacío (lo rechaza entero).
 */
export function limpiarParametro(valor: string): string {
  const limpio = valor.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();
  return limpio || "—";
}

/** Corta sin dejar la palabra a medias cuando se puede, con «…». */
export function cortar(texto: string, largo: number): string {
  const limpio = texto.trim();
  if (limpio.length <= largo) return limpio;
  const corte = limpio.slice(0, largo - 1);
  const espacio = corte.lastIndexOf(" ");
  return (espacio > largo / 2 ? corte.slice(0, espacio) : corte).trimEnd() + "…";
}

const soloDigitos = (numero: string) => numero.replace(/\D/g, "");

async function publicar(
  cuenta: CuentaDeWhatsapp,
  para: string,
  cuerpo: Record<string, unknown>,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const destino = soloDigitos(para);
  if (!destino) throw new Error("El mensaje de WhatsApp no tiene destinatario.");
  return publicarA(cuenta, { to: destino }, cuerpo, fetchImpl);
}

/** Manda a un número (`to`) o a un identificador de usuario de Meta (`recipient`). */
async function publicarA(
  cuenta: CuentaDeWhatsapp,
  destinatario: { to: string } | { recipient_type: "individual"; recipient: string },
  cuerpo: Record<string, unknown>,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const respuesta = await fetchImpl(
    `https://graph.facebook.com/${VERSION_DE_LA_API}/${encodeURIComponent(cuenta.numeroId)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cuenta.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...destinatario, ...cuerpo }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  // Si Meta responde con un error, se dice solo el código HTTP: el cuerpo puede
  // repetir el número o el token.
  if (!respuesta.ok) throw new Error(`WhatsApp rechazó el envío (HTTP ${respuesta.status}).`);
  const datos = (await respuesta.json().catch(() => null)) as { messages?: { id?: unknown }[] } | null;
  const id = datos?.messages?.[0]?.id;
  return typeof id === "string" ? id : null;
}

/** Envía una plantilla aprobada. Devuelve el id del mensaje que dio Meta. */
export async function enviarPorWhatsapp(
  configuracion: ConfiguracionDeWhatsapp,
  mensaje: MensajeDeWhatsapp,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const componentes: Record<string, unknown>[] = [
    {
      type: "body",
      parameters: mensaje.parametros.map((texto) => ({ type: "text", text: limpiarParametro(texto) })),
    },
  ];
  (mensaje.botones ?? []).forEach((payload, indice) => {
    componentes.push({
      type: "button",
      sub_type: "quick_reply",
      index: String(indice),
      parameters: [{ type: "payload", payload }],
    });
  });
  return publicar(
    configuracion,
    mensaje.para,
    {
      type: "template",
      template: {
        name: configuracion.plantilla,
        language: { code: configuracion.idioma },
        components: componentes,
      },
    },
    fetchImpl,
  );
}

/** Texto libre. Solo dentro de las 24 horas desde el último mensaje de la persona. */
export async function enviarTexto(cuenta: CuentaDeWhatsapp, para: string, texto: string, fetchImpl: typeof fetch = fetch) {
  return publicar(cuenta, para, { type: "text", text: { preview_url: false, body: cortar(texto, MAX_TEXTO) } }, fetchImpl);
}

/**
 * Texto libre a quien escribió con nombre de usuario y sin número: se le
 * contesta a su identificador de Meta («CL.1349…»), no a un teléfono. Solo
 * dentro de las 24 horas, como cualquier texto libre.
 */
export async function enviarTextoAUsuario(cuenta: CuentaDeWhatsapp, usuario: string, texto: string, fetchImpl: typeof fetch = fetch) {
  if (!IDENTIFICADOR_DE_USUARIO.test(usuario)) throw new Error("El identificador de WhatsApp no es válido.");
  return publicarA(
    cuenta,
    { recipient_type: "individual", recipient: usuario },
    { type: "text", text: { preview_url: false, body: cortar(texto, MAX_TEXTO) } },
    fetchImpl,
  );
}

/** Hasta tres botones de respuesta. Solo dentro de las 24 horas. */
export async function enviarBotones(
  cuenta: CuentaDeWhatsapp,
  para: string,
  texto: string,
  botones: Boton[],
  fetchImpl: typeof fetch = fetch,
) {
  if (!botones.length || botones.length > MAX_BOTONES) throw new Error("Un mensaje lleva de uno a tres botones.");
  return publicar(
    cuenta,
    para,
    {
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: cortar(texto, MAX_CUERPO_INTERACTIVO) },
        action: {
          buttons: botones.map((boton) => ({
            type: "reply",
            reply: { id: boton.id, title: cortar(boton.titulo, MAX_TITULO_BOTON) },
          })),
        },
      },
    },
    fetchImpl,
  );
}

/** Una lista de hasta diez opciones detrás de un botón. Solo dentro de las 24 horas. */
export async function enviarLista(
  cuenta: CuentaDeWhatsapp,
  para: string,
  texto: string,
  boton: string,
  filas: FilaDeLista[],
  fetchImpl: typeof fetch = fetch,
) {
  if (!filas.length || filas.length > MAX_FILAS) throw new Error("Una lista lleva de una a diez opciones.");
  return publicar(
    cuenta,
    para,
    {
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: cortar(texto, MAX_CUERPO_INTERACTIVO) },
        action: {
          button: cortar(boton, MAX_TITULO_BOTON),
          sections: [
            {
              rows: filas.map((fila) => ({
                id: fila.id,
                title: cortar(fila.titulo, MAX_TITULO_FILA),
                ...(fila.descripcion ? { description: cortar(fila.descripcion, MAX_DESCRIPCION_FILA) } : {}),
              })),
            },
          ],
        },
      },
    },
    fetchImpl,
  );
}

export const MAX_MEDIO_BYTES = 8 * 1024 * 1024;

/**
 * Descarga una foto o un PDF que mandó la persona. Meta da primero una
 * dirección temporal (unos minutos) y después el archivo, los dos con el token.
 * Meta conserva el archivo unos 30 días.
 */
export async function descargarMedio(
  cuenta: CuentaDeWhatsapp,
  medioId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; tipo: string }> {
  if (!/^[0-9A-Za-z_.-]{1,128}$/.test(medioId)) throw new Error("El id del archivo no es válido.");
  const encabezados = { Authorization: `Bearer ${cuenta.token}` };
  const datos = await fetchImpl(`https://graph.facebook.com/${VERSION_DE_LA_API}/${encodeURIComponent(medioId)}`, {
    headers: encabezados,
    signal: AbortSignal.timeout(15_000),
  });
  if (!datos.ok) throw new Error(`WhatsApp no entregó el archivo (HTTP ${datos.status}).`);
  const info = (await datos.json().catch(() => null)) as { url?: unknown; mime_type?: unknown; file_size?: unknown } | null;
  const url = typeof info?.url === "string" ? info.url : "";
  // Solo se sigue una dirección de Meta: el token no sale hacia otro lado.
  if (!/^https:\/\/[a-z0-9.-]+\.(?:fbcdn\.net|whatsapp\.net|facebook\.com)\//i.test(url)) {
    throw new Error("WhatsApp entregó una dirección de archivo inesperada.");
  }
  if (Number(info?.file_size) > MAX_MEDIO_BYTES) throw new Error("El archivo es demasiado grande.");
  const archivo = await fetchImpl(url, { headers: encabezados, signal: AbortSignal.timeout(20_000) });
  if (!archivo.ok) throw new Error(`WhatsApp no entregó el archivo (HTTP ${archivo.status}).`);
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes.length > MAX_MEDIO_BYTES) throw new Error("El archivo es demasiado grande.");
  return { bytes, tipo: typeof info?.mime_type === "string" ? info.mime_type : "application/octet-stream" };
}
