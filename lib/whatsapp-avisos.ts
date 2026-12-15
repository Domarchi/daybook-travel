// Los avisos que el bot manda solo: «pasaje emitido», «viaje cambiado» y
// «viaje anulado». Los encola la base (trigger de la migración 017) y aquí se
// decide qué mandar de cada viaje y qué dice cada plantilla.
//
// Varios cambios seguidos del mismo viaje son un solo aviso, con cómo quedó:
//   - si el primero fue «emitido» (el trabajador todavía no sabía del pasaje)
//     se manda «emitido» con los datos de ahora; si además ya se anuló, no se
//     manda nada;
//   - si el viaje quedó anulado, «anulado»;
//   - si solo cambió, «cambiado», comparando con lo que tenía antes del primer
//     cambio; si volvió a quedar igual, nada.
// Nunca se avisa de un viaje que ya pasó ni a una ficha inactiva o sin
// teléfono. Si la plantilla de ese aviso no está configurada, se omite con ese
// motivo: no queda esperando para salir de golpe el día que se configure.
//
// Puro: sin red ni base.

import { accion } from "./whatsapp-entrada.ts";
import { fechaLarga } from "./whatsapp-bot.ts";

export type TipoDeAviso = "emitido" | "cambiado" | "anulado";
export type Copia = { fecha: string; hora: string | null; vuelo: string; reserva: string };

export type AvisoEnCola = {
  id: string;
  tipo: TipoDeAviso;
  antes: Copia | null;
  despues: Copia;
  viaje: {
    id: string;
    fecha: string;
    sentido: string;
    origen: string;
    destino: string;
    hora: string | null;
    estado: string;
    reserva: string;
    vuelo: string;
  };
  persona: { id: string; nombre: string; telefono: string | null; activa: boolean };
};

export type Cola = { hoy: string; avisos: AvisoEnCola[] };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const cadena = (v: unknown) => (typeof v === "string" ? v : "");
const objeto = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function copiaDe(v: unknown): Copia | null {
  const c = objeto(v);
  if (!c || !FECHA.test(cadena(c.fecha))) return null;
  return { fecha: cadena(c.fecha), hora: cadena(c.hora) || null, vuelo: cadena(c.vuelo).trim(), reserva: cadena(c.reserva).trim() };
}

/** Valida lo que devuelve `wa_outbox_claim()`. Un aviso con forma rara se descarta. */
export function leerCola(crudo: unknown): Cola {
  const datos = objeto(crudo);
  if (!datos || !FECHA.test(cadena(datos.hoy))) throw new Error("La base devolvió la cola de avisos con una forma inesperada.");
  const avisos: AvisoEnCola[] = [];
  for (const fila of Array.isArray(datos.avisos) ? datos.avisos : []) {
    const a = objeto(fila);
    const viaje = objeto(a?.viaje);
    const persona = objeto(a?.persona);
    const despues = copiaDe(a?.despues);
    if (!a || !viaje || !persona || !despues || !["emitido", "cambiado", "anulado"].includes(cadena(a.tipo))) continue;
    if (!FECHA.test(cadena(viaje.fecha))) continue;
    avisos.push({
      id: cadena(a.id),
      tipo: cadena(a.tipo) as TipoDeAviso,
      antes: copiaDe(a.antes),
      despues,
      viaje: {
        id: cadena(viaje.id),
        fecha: cadena(viaje.fecha),
        sentido: cadena(viaje.sentido),
        origen: cadena(viaje.origen),
        destino: cadena(viaje.destino),
        hora: cadena(viaje.hora) || null,
        estado: cadena(viaje.estado),
        reserva: cadena(viaje.reserva).trim(),
        vuelo: cadena(viaje.vuelo).trim(),
      },
      persona: {
        id: cadena(persona.id),
        nombre: cadena(persona.nombre),
        telefono: cadena(persona.telefono) || null,
        activa: persona.activa === true,
      },
    });
  }
  return { hoy: cadena(datos.hoy), avisos };
}

export type Plantillas = Partial<Record<TipoDeAviso, string>>;

export type Envio = {
  tipo: TipoDeAviso;
  /** Los avisos de la cola que este envío cierra. */
  avisos: string[];
  para: string;
  plantilla: string;
  parametros: string[];
  botones: string[];
  personaId: string;
  viajeId: string;
  /** El mismo mensaje que dirá la plantilla, para el registro y el modo simulado. */
  texto: string;
};

export type Cierre = { avisos: string[]; estado: "omitido" | "reemplazado"; detalle: string };

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? "";
const ruta = (v: AvisoEnCola["viaje"]) => `${v.origen} → ${v.destino}`;
const vueloYHora = (c: { vuelo: string; hora: string | null }) =>
  [c.vuelo || "vuelo por confirmar", c.hora ? `a las ${c.hora}` : "hora por confirmar"].join(", ");

/** Qué cambió, dicho para el trabajador: «la fecha (antes lunes 21 de diciembre), la hora (antes 08:30)». */
export function queCambio(antes: Copia, despues: Copia): string {
  const partes: string[] = [];
  if (antes.fecha !== despues.fecha) partes.push(`la fecha (antes ${fechaLarga(antes.fecha)})`);
  if ((antes.hora ?? "") !== (despues.hora ?? "")) partes.push(`la hora (antes ${antes.hora ?? "sin hora"})`);
  if (antes.vuelo !== despues.vuelo) partes.push(`el vuelo (antes ${antes.vuelo || "sin vuelo"})`);
  if (antes.reserva !== despues.reserva) partes.push(`el código de reserva (antes ${antes.reserva || "sin código"})`);
  return partes.join(", ");
}

const igual = (a: Copia, b: Copia) => a.fecha === b.fecha && (a.hora ?? "") === (b.hora ?? "") && a.vuelo === b.vuelo && a.reserva === b.reserva;

/**
 * Los parámetros de cada plantilla, en orden (el texto aprobado está en
 * docs/whatsapp-bot.md):
 *   emitido:  {{1}} nombre, {{2}} fecha, {{3}} ruta, {{4}} vuelo y hora, {{5}} código
 *   cambiado: {{1}} nombre, {{2}} ruta, {{3}} qué cambió, {{4}} fecha, {{5}} vuelo y hora, {{6}} código
 *   anulado:  {{1}} nombre, {{2}} fecha, {{3}} ruta
 */
export function parametrosDeAviso(tipo: TipoDeAviso, aviso: AvisoEnCola, antes: Copia | null): string[] {
  const v = aviso.viaje;
  const nombre = primerNombre(aviso.persona.nombre);
  if (tipo === "emitido") return [nombre, fechaLarga(v.fecha), ruta(v), vueloYHora(v), v.reserva];
  if (tipo === "anulado") return [nombre, fechaLarga(v.fecha), ruta(v)];
  return [nombre, ruta(v), antes ? queCambio(antes, aviso.despues) : "el viaje", fechaLarga(v.fecha), vueloYHora(v), v.reserva];
}

export function textoDeAviso(tipo: TipoDeAviso, p: string[]): string {
  if (tipo === "emitido") return `Hola ${p[0]}, ya está tu pasaje para el ${p[1]}: ${p[2]}, ${p[3]}. Código de reserva: ${p[4]}. ¿Confirmas que viajas?`;
  if (tipo === "anulado") return `Hola ${p[0]}, se anuló tu viaje del ${p[1]}: ${p[2]}. Si no corresponde, responde a este mensaje.`;
  return `Hola ${p[0]}, cambió tu viaje ${p[1]}: ${p[2]}. Ahora es el ${p[3]}, ${p[4]}. Código de reserva: ${p[5]}. ¿Confirmas que viajas?`;
}

/** Lo que devuelve cada botón de la plantilla, en el orden en que se aprobaron. */
export function botonesDeAviso(tipo: TipoDeAviso, viajeId: string): string[] {
  if (tipo === "anulado") return [];
  return [accion.confirmar(viajeId), accion.problema(viajeId)];
}

/** Junta los avisos de la cola por viaje y decide qué se manda y qué se cierra sin mandar. */
export function planDeEnvio(cola: Cola, plantillas: Plantillas): { envios: Envio[]; cierres: Cierre[] } {
  const porViaje = new Map<string, AvisoEnCola[]>();
  for (const aviso of cola.avisos) porViaje.set(aviso.viaje.id, [...(porViaje.get(aviso.viaje.id) ?? []), aviso]);

  const envios: Envio[] = [];
  const cierres: Cierre[] = [];
  for (const grupo of porViaje.values()) {
    const ids = grupo.map((a) => a.id);
    const ultimo = grupo[grupo.length - 1];
    const { viaje, persona } = ultimo;
    const omitir = (detalle: string) => cierres.push({ avisos: ids, estado: "omitido", detalle });

    if (!persona.activa || !persona.telefono) {
      omitir("La ficha está inactiva o no tiene teléfono.");
      continue;
    }
    if (viaje.fecha < cola.hoy) {
      omitir("El viaje ya pasó.");
      continue;
    }
    const anulado = viaje.estado === "Anulado";
    const conPasaje = !anulado && Boolean(viaje.reserva);
    const empezoEmitido = grupo[0].tipo === "emitido";

    let tipo: TipoDeAviso | null;
    let antes: Copia | null = null;
    if (anulado) tipo = empezoEmitido ? null : "anulado";
    else if (!conPasaje) tipo = null;
    else if (grupo.some((a) => a.tipo === "emitido")) tipo = "emitido";
    else {
      antes = grupo[0].antes;
      tipo = antes && !igual(antes, ultimo.despues) ? "cambiado" : null;
    }
    if (!tipo) {
      omitir(anulado ? "Se anuló antes de avisar el pasaje." : "El viaje quedó como estaba.");
      continue;
    }
    const plantilla = plantillas[tipo];
    if (!plantilla) {
      omitir(`Falta la plantilla del aviso «${tipo}».`);
      continue;
    }
    // El que se manda cierra el último; los anteriores quedan reemplazados por él.
    if (ids.length > 1) cierres.push({ avisos: ids.slice(0, -1), estado: "reemplazado", detalle: "Se juntó con un cambio posterior." });
    const parametros = parametrosDeAviso(tipo, ultimo, antes);
    envios.push({
      tipo,
      avisos: [ultimo.id],
      para: persona.telefono,
      plantilla,
      parametros,
      botones: botonesDeAviso(tipo, viaje.id),
      personaId: persona.id,
      viajeId: viaje.id,
      texto: textoDeAviso(tipo, parametros),
    });
  }
  return { envios, cierres };
}
