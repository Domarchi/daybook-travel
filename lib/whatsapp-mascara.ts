// Lo que escribe el trabajador, antes de llegar al modelo.
//
// Misma regla que Bita (docs/bita.md): Anthropic no recibe nombres, RUT,
// correos, teléfonos ni montos. Aquí hay una diferencia: lo que se quiere sacar
// del mensaje es justamente el código de reserva y el vuelo. Por eso esos dos no
// se borran: se cambian por una marca numerada («[RESERVA 1]», «[VUELO 1]»), el
// modelo responde con la marca y el servidor la vuelve a cambiar por el valor.
// El modelo nunca ve el código ni el número de vuelo.
//
// También aquí está la lectura sin modelo de esos datos (`extraerDatos`), que
// sirve cuando no hay IA y como respaldo de lo que dice el modelo.
//
// Límite dicho en voz alta: un nombre de una sola palabra en minúsculas, o un
// código de reserva sin etiqueta y de solo letras minúsculas, puede pasar.
//
// Puro: sin red, sin base, sin reloj.

import { addDays } from "./calendar.ts";
import { enmascarar } from "./bita-seudonimos.ts";

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MONTO = /(?:\$|\b(?:CLP|USD|UF)\b)\s?\d[\d.,]*|\b\d[\d.,]*\s?(?:CLP|USD|UF|pesos|lucas)\b/gi;
const RESERVA_CON_ETIQUETA =
  /\b(pnr|reserva|localizador|booking|c[oó]digo(?:\s+de\s+(?:la\s+)?reserva)?)(\s*(?:es|:|#|-)?\s*)([A-Za-z0-9]{5,8})\b/gi;
const RESERVA_SUELTA = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}\b|\b[A-Z]{6}\b/g;
// Un vuelo con la palabra «vuelo» delante, en cualquier caja; o suelto, en
// mayúsculas («LA 340», «H2100»): en minúsculas «el 22» no es un vuelo.
const VUELO_CON_ETIQUETA = /\bvuelo\s*(?:n[°ºo.]?\s*)?((?:[A-Za-z]{2}|[A-Za-z]\d|\d[A-Za-z])\s?\d{2,4})\b/gi;
const VUELO_SUELTO = /\b((?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\s?\d{2,4})\b/g;
const APELLIDO_BARRA = /\b[A-ZÑ]{2,}\/[A-ZÑ]{2,}(?:\s+(?:MR|MRS|MS|SR|SRA|SRTA))?\b/g;
const PALABRA = String.raw`(?:\p{Lu}\p{Ll}+|\p{Lu}{3,})`;
const RACHA = new RegExp(String.raw`(?<![\p{L}\p{N}])${PALABRA}(?:[ \t]+${PALABRA})+(?![\p{L}\p{N}])`, "gu");

/** Ciudades, aerolíneas y palabras de la operación: dos de ellas seguidas no son un nombre. */
const NO_SON_NOMBRES = new Set(
  [
    "santiago", "copiapo", "calama", "antofagasta", "la", "serena", "concepcion", "iquique", "arica", "puerto", "montt",
    "temuco", "valdivia", "punta", "arenas", "el", "salvador", "vallenar", "caldera", "chamonate", "desierto", "de", "atacama",
    "latam", "sky", "jetsmart", "airlines", "airline", "aerolineas", "aeropuerto", "terminal", "chile", "lima", "buenos", "aires",
    "subida", "bajada", "vuelo", "reserva", "codigo", "pasaje", "pasajero", "salida", "llegada", "hora", "fecha", "puerta",
    "embarque", "asiento", "equipaje", "tarjeta", "boarding", "pass", "itinerario", "economy", "economica", "light", "plus", "top",
    "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo", "hola", "buenas", "buenos", "dias", "tardes", "noches",
    "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
    "no", "si", "ok", "gracias", "confirmo", "obra", "faena", "turno", "daybook", "travel",
  ],
);
const PALABRAS_COMUNES = new Set(["del", "las", "los", "san", "santa", "paz", "luz", "sol", "mar", "rosa", "flor", "angel", "cruz"]);

export type Mascara = {
  texto: string;
  /** «[RESERVA 1]» → el código; «[VUELO 2]» → el vuelo. Cualquier otra cosa: null. */
  restaurar: (marca: unknown) => string | null;
};

const normalizarVuelo = (vuelo: string) => vuelo.toUpperCase().replace(/^([A-Z0-9]{2})\s*(\d+)$/, "$1 $2");

/**
 * Enmascara un mensaje del trabajador. `nombre` es el de su ficha: sus palabras
 * se tapan donde aparezcan, con o sin tildes y mayúsculas.
 */
export function enmascararMensaje(texto: string, nombre: string): Mascara {
  const reservas: string[] = [];
  const vuelos: string[] = [];
  const marcaDe = (lista: string[], valor: string, prefijo: string) => {
    let indice = lista.indexOf(valor);
    if (indice < 0) indice = lista.push(valor) - 1;
    return `[${prefijo} ${indice + 1}]`;
  };

  let limpio = enmascarar(texto.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")).replace(MONTO, "[monto omitido]");
  limpio = limpio.replace(RESERVA_CON_ETIQUETA, (_todo, etiqueta: string, medio: string, codigo: string) =>
    /^\d+$/.test(codigo) ? `${etiqueta}${medio}[número omitido]` : `${etiqueta}${medio}${marcaDe(reservas, codigo.toUpperCase(), "RESERVA")}`,
  );
  const marcarVuelo = (todo: string, numero: string) => todo.replace(numero, marcaDe(vuelos, normalizarVuelo(numero), "VUELO"));
  limpio = limpio.replace(VUELO_CON_ETIQUETA, marcarVuelo).replace(VUELO_SUELTO, marcarVuelo);
  limpio = limpio.replace(RESERVA_SUELTA, (codigo) =>
    NO_SON_NOMBRES.has(sinTildes(codigo)) ? codigo : marcaDe(reservas, codigo, "RESERVA"),
  );
  limpio = limpio.replace(APELLIDO_BARRA, "[nombre omitido]");
  // Las palabras del nombre de la ficha (de tres letras o más, y no las que son
  // también palabras de todos los días).
  for (const parte of nombre.split(/\s+/)) {
    const base = sinTildes(parte);
    if (base.length < 3 || PALABRAS_COMUNES.has(base)) continue;
    const patron = new RegExp(
      `(?<![\\p{L}\\p{N}])${[...base]
        .map((letra) => ({ a: "[aáàä]", e: "[eéèë]", i: "[iíìï]", o: "[oóòö]", u: "[uúùü]", n: "[nñ]" } as Record<string, string>)[letra] ?? escapar(letra))
        .join("")}(?![\\p{L}\\p{N}])`,
      "giu",
    );
    limpio = limpio.replace(patron, "[nombre omitido]");
  }
  // Dos o más palabras con mayúscula seguidas que no son lugares ni palabras de
  // la operación: casi siempre, un nombre.
  limpio = limpio.replace(RACHA, (racha) =>
    racha.split(/[ \t]+/).every((palabra) => NO_SON_NOMBRES.has(sinTildes(palabra))) ? racha : "[nombre omitido]",
  );

  return {
    texto: limpio,
    restaurar(marca) {
      if (typeof marca !== "string") return null;
      const m = /^\[(RESERVA|VUELO) (\d+)\]$/.exec(marca.trim());
      if (!m) return null;
      const lista = m[1] === "RESERVA" ? reservas : vuelos;
      return lista[Number(m[2]) - 1] ?? null;
    },
  };
}

export type DatosDelPasaje = { reserva?: string; vuelo?: string; hora?: string; fecha?: string };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dos = (n: number) => String(n).padStart(2, "0");

function fechaValida(anio: number, mes: number, dia: number): string | null {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return `${anio}-${dos(mes)}-${dos(dia)}`;
}

/** Una fecha sin año es la próxima desde hoy (o de hasta una semana atrás). */
function proximaFecha(mes: number, dia: number, hoy: string): string | null {
  const anio = Number(hoy.slice(0, 4));
  for (const candidato of [anio, anio + 1]) {
    const fecha = fechaValida(candidato, mes, dia);
    if (fecha && fecha >= addDays(hoy, -7)) return fecha;
  }
  return null;
}

/**
 * Código, vuelo, hora y fecha escritos en el mensaje, sin modelo. Solo lo que
 * es inequívoco: un código con etiqueta (o de seis caracteres con letras y
 * números), un vuelo con su aerolínea, una hora HH:MM y una fecha con día y mes.
 */
export function extraerDatos(texto: string, hoy: string): DatosDelPasaje {
  const datos: DatosDelPasaje = {};
  const conEtiqueta = new RegExp(RESERVA_CON_ETIQUETA.source, "i").exec(texto);
  if (conEtiqueta && !/^\d+$/.test(conEtiqueta[3])) datos.reserva = conEtiqueta[3].toUpperCase();
  const sinReserva = texto.replace(new RegExp(RESERVA_CON_ETIQUETA.source, "gi"), " ");
  const vuelo = new RegExp(VUELO_CON_ETIQUETA.source, "i").exec(sinReserva) ?? new RegExp(VUELO_SUELTO.source).exec(sinReserva);
  if (vuelo) datos.vuelo = normalizarVuelo(vuelo[1]);
  if (!datos.reserva) {
    const sinVuelos = texto.replace(VUELO_CON_ETIQUETA, " ").replace(VUELO_SUELTO, " ");
    const suelta = [...sinVuelos.matchAll(RESERVA_SUELTA)].find((m) => !NO_SON_NOMBRES.has(sinTildes(m[0])));
    if (suelta) datos.reserva = suelta[0];
  }
  const hora = /\b([01]?\d|2[0-3])[:.h]([0-5]\d)\s*(?:h(?:rs?)?|hrs)?\b/i.exec(texto);
  if (hora) datos.hora = `${dos(Number(hora[1]))}:${hora[2]}`;
  const numerica = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(texto);
  const escrita = new RegExp(`\\b(\\d{1,2})\\s+de\\s+(${MESES.join("|")})\\b`, "i").exec(sinTildes(texto));
  if (numerica) {
    const dia = Number(numerica[1]);
    const mes = Number(numerica[2]);
    const anio = numerica[3] ? Number(numerica[3].length === 2 ? `20${numerica[3]}` : numerica[3]) : null;
    const fecha = anio ? fechaValida(anio, mes, dia) : proximaFecha(mes, dia, hoy);
    if (fecha) datos.fecha = fecha;
  } else if (escrita) {
    const fecha = proximaFecha(MESES.indexOf(escrita[2].toLowerCase()) + 1, Number(escrita[1]), hoy);
    if (fecha) datos.fecha = fecha;
  }
  return datos;
}
