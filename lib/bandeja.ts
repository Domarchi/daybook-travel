// La bandeja de WhatsApp en la pantalla: lo que los trabajadores avisaron por
// el bot (migración 017) y espera que un administrador lo revise.
//
// Aquí se decide qué cambio le toca a un viaje al aplicar una novedad y con qué
// motivo, y si la confirmación del trabajador sigue valiendo. El viaje lo
// edita el navegador por la vía normal (RLS, validate_trip, historial a nombre
// de quien aplica): esto solo arma el cambio.
//
// Puro: sin React ni Supabase.

import { problemaDeMotivo } from "./motivo.ts";
import { notasConMotivo, observacionesDe } from "./notas.ts";
import type { Trip } from "./types.ts";

export type TipoDeNovedad = "no_viajo" | "otra_fecha" | "problema" | "datos_pasaje";
export type EstadoDeNovedad = "pendiente" | "aplicada" | "descartada";

export type PropuestaDeNovedad = {
  fecha?: string;
  hora?: string;
  vuelo?: string;
  reserva?: string;
  anular?: boolean;
  resumen?: string;
};

export type MedioDeNovedad = { id: string; tipo: "imagen" | "documento"; mime?: string; nombre?: string };

export type Novedad = {
  id: string;
  person_id: string;
  trip_id: string | null;
  kind: TipoDeNovedad;
  text: string;
  proposal: PropuestaDeNovedad;
  media: MedioDeNovedad[];
  status: EstadoDeNovedad;
  resolution_note: string;
  reviewed_at: string | null;
  created_at: string;
};

export type Confirmacion = {
  trip_id: string;
  created_at: string;
  snapshot: { fecha?: string; hora?: string | null; vuelo?: string; reserva?: string };
};

export const ETIQUETA_DE_TIPO: Record<TipoDeNovedad, string> = {
  no_viajo: "No viaja",
  otra_fecha: "Otra fecha",
  problema: "Problema",
  datos_pasaje: "Datos del pasaje",
};

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;
const texto = (v: unknown) => (typeof v === "string" ? v : "");

/** Lo que viene de la base, con la forma de la propuesta comprobada: la arma el servidor, pero se vuelve a mirar. */
export function leerNovedad(fila: Record<string, unknown>): Novedad {
  const p = fila.proposal && typeof fila.proposal === "object" ? (fila.proposal as Record<string, unknown>) : {};
  const propuesta: PropuestaDeNovedad = {};
  if (FECHA.test(texto(p.fecha))) propuesta.fecha = texto(p.fecha);
  if (HORA.test(texto(p.hora))) propuesta.hora = texto(p.hora);
  if (/^[A-Z0-9]{1,3} ?\d{1,4}$/i.test(texto(p.vuelo).trim())) propuesta.vuelo = texto(p.vuelo).trim().toUpperCase();
  if (/^[A-Z0-9]{5,8}$/i.test(texto(p.reserva).trim())) propuesta.reserva = texto(p.reserva).trim().toUpperCase();
  if (p.anular === true) propuesta.anular = true;
  if (texto(p.resumen).trim()) propuesta.resumen = texto(p.resumen).trim().slice(0, 200);
  const medios = Array.isArray(fila.media)
    ? (fila.media as Record<string, unknown>[])
        .filter((m) => m && /^[0-9A-Za-z_.-]{1,128}$/.test(texto(m.id)))
        .map((m) => ({
          id: texto(m.id),
          tipo: m.tipo === "documento" ? ("documento" as const) : ("imagen" as const),
          mime: texto(m.mime),
          nombre: texto(m.nombre),
        }))
    : [];
  return {
    id: texto(fila.id),
    person_id: texto(fila.person_id),
    trip_id: texto(fila.trip_id) || null,
    kind: (["no_viajo", "otra_fecha", "problema", "datos_pasaje"].includes(texto(fila.kind)) ? fila.kind : "problema") as TipoDeNovedad,
    text: texto(fila.text),
    proposal: propuesta,
    media: medios,
    status: (["pendiente", "aplicada", "descartada"].includes(texto(fila.status)) ? fila.status : "pendiente") as EstadoDeNovedad,
    resolution_note: texto(fila.resolution_note),
    reviewed_at: texto(fila.reviewed_at) || null,
    created_at: texto(fila.created_at),
  };
}

const horaDe = (viaje: Pick<Trip, "requested_time">) => (viaje.requested_time ?? "").slice(0, 5);
const limpio = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();

/**
 * La confirmación más reciente del trabajador, si el viaje sigue como estaba
 * cuando confirmó (fecha, hora, vuelo y código) y no está anulado. Si el viaje
 * cambió después, ya no vale: el trabajador confirmó otra cosa.
 */
export function confirmacionVigente(viaje: Trip, confirmaciones: Confirmacion[]): Confirmacion | null {
  if (viaje.status === "Anulado") return null;
  const delViaje = confirmaciones
    .filter((c) => c.trip_id === viaje.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const ultima = delViaje[0];
  if (!ultima) return null;
  const s = ultima.snapshot ?? {};
  const igual =
    s.fecha === viaje.date &&
    (s.hora ?? "") === horaDe(viaje) &&
    limpio(s.vuelo) === limpio(viaje.flight) &&
    limpio(s.reserva) === limpio(viaje.pnr);
  return igual ? ultima : null;
}

/** El índice para la tabla: id de viaje → confirmación vigente. */
export function confirmacionesVigentes(viajes: Trip[], confirmaciones: Confirmacion[]): Map<string, Confirmacion> {
  const mapa = new Map<string, Confirmacion>();
  if (!confirmaciones.length) return mapa;
  const conConfirmacion = new Set(confirmaciones.map((c) => c.trip_id));
  for (const viaje of viajes) {
    if (!conConfirmacion.has(viaje.id)) continue;
    const vigente = confirmacionVigente(viaje, confirmaciones);
    if (vigente) mapa.set(viaje.id, vigente);
  }
  return mapa;
}

const fechaCorta = (fecha: string) => `${fecha.slice(8, 10)}-${fecha.slice(5, 7)}-${fecha.slice(0, 4)}`;

export type LineaDePropuesta = { campo: string; antes: string; despues: string };

/** Lo que la novedad cambiaría en el viaje, campo por campo, para mostrarlo antes de aplicar. */
export function lineasDePropuesta(novedad: Novedad, viaje: Trip | undefined): LineaDePropuesta[] {
  if (!viaje) return [];
  const p = novedad.proposal;
  const lineas: LineaDePropuesta[] = [];
  if (p.anular || novedad.kind === "no_viajo") {
    if (viaje.status !== "Anulado") lineas.push({ campo: "Estado", antes: viaje.status, despues: "Anulado" });
    return lineas;
  }
  if (p.fecha && p.fecha !== viaje.date) lineas.push({ campo: "Fecha", antes: fechaCorta(viaje.date), despues: fechaCorta(p.fecha) });
  if (p.hora && p.hora !== horaDe(viaje)) lineas.push({ campo: "Hora", antes: horaDe(viaje) || "—", despues: p.hora });
  if (p.vuelo && p.vuelo !== limpio(viaje.flight)) lineas.push({ campo: "Vuelo", antes: viaje.flight || "—", despues: p.vuelo });
  if (p.reserva && p.reserva !== limpio(viaje.pnr)) {
    lineas.push({ campo: "Reserva", antes: viaje.pnr || "—", despues: p.reserva });
    if (viaje.status === "Planificado" || viaje.status === "Solicitado") {
      lineas.push({ campo: "Estado", antes: viaje.status, despues: "Emitido" });
    }
  }
  return lineas;
}

/** El motivo que queda en el viaje: dice de dónde vino el cambio. */
export function motivoDeNovedad(novedad: Novedad): string {
  const detalle =
    novedad.proposal.resumen ||
    (novedad.kind === "no_viajo"
      ? "no viaja"
      : novedad.kind === "otra_fecha"
        ? "viaja otro día"
        : novedad.kind === "datos_pasaje"
          ? "mandó los datos del pasaje"
          : "avisó un problema");
  return `Según WhatsApp del trabajador: ${detalle.replace(/\.$/, "")}.`;
}

export type CambioDeNovedad = { cambio: Partial<Trip>; motivo: string } | { problema: string };

/**
 * El cambio que se guarda al aplicar. Si la novedad no trae nada que cambiar,
 * o no dice de qué viaje habla, lo dice: entonces se abre el viaje y se ajusta
 * a mano, o se marca resuelta.
 */
export function cambioDeNovedad(novedad: Novedad, viaje: Trip | undefined): CambioDeNovedad {
  if (!viaje) return { problema: "La novedad no dice de qué viaje se trata. Ábrelo desde Viajes y márcala como resuelta." };
  if (viaje.person_id !== novedad.person_id) return { problema: "El viaje no es de esa persona." };
  const lineas = lineasDePropuesta(novedad, viaje);
  if (!lineas.length) {
    return { problema: "La novedad no trae un cambio para el viaje. Ábrelo y ajústalo, o márcala como resuelta." };
  }
  const p = novedad.proposal;
  const cambio: Partial<Trip> = {};
  for (const linea of lineas) {
    if (linea.campo === "Estado") cambio.status = linea.despues;
    if (linea.campo === "Fecha") cambio.date = p.fecha;
    if (linea.campo === "Hora") cambio.requested_time = p.hora;
    if (linea.campo === "Vuelo") cambio.flight = p.vuelo;
    if (linea.campo === "Reserva") cambio.pnr = p.reserva;
  }
  const motivo = motivoDeNovedad(novedad);
  const problema = problemaDeMotivo(motivo);
  if (problema) return { problema };
  cambio.notes = notasConMotivo(observacionesDe(viaje.notes), motivo);
  return { cambio, motivo };
}

/** Pendientes primero (la más antigua arriba: es la que más espera); después las resueltas, la más reciente arriba. */
export function ordenarNovedades(novedades: Novedad[]) {
  const pendientes = novedades.filter((n) => n.status === "pendiente").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const resueltas = novedades
    .filter((n) => n.status !== "pendiente")
    .sort((a, b) => (b.reviewed_at ?? b.created_at).localeCompare(a.reviewed_at ?? a.created_at));
  return { pendientes, resueltas };
}
