// La carta de vuelo detrás de las pantallas de la coordinación
// (components/avion/carta-de-fondo.tsx): la misma carta de la entrada, quieta y
// mucho más tenue. Aquí se decide qué parte de ella se dibuja, dónde queda y qué
// se omite en el teléfono. La geometría no se repite: sale de
// lib/carta-de-vuelo.ts. Sin React.

import type { Arco } from "./avion-en-ruta.ts";
import {
  AEROPUERTOS_DE_LA_CARTA,
  ALTO_DE_LA_CARTA,
  ANCHO_DE_LA_CARTA,
  arcoDelVuelo,
  paralelos,
  type Vuelo,
} from "./carta-de-vuelo.ts";

/**
 * Cuánto sube la carta respecto de la entrada, en píxeles de la carta. Así
 * Copiapó queda en la franja del título, a la derecha del rumbo, y las rutas
 * salen hacia arriba, bajo la cabecera, en vez de cruzar las tarjetas y los
 * textos de la Agenda.
 */
export const SUBIDA_DE_LA_CARTA = 280;

/** El viewBox de la carta del fondo: la de la entrada, subida. */
export const VISTA_DEL_FONDO = `0 ${SUBIDA_DE_LA_CARTA} ${ANCHO_DE_LA_CARTA} ${ALTO_DE_LA_CARTA}`;

/** La y donde termina lo que se ve de la carta del fondo. */
export const FONDO_DE_LA_VISTA = SUBIDA_DE_LA_CARTA + ALTO_DE_LA_CARTA;

/** «26° S», como en la carta de la entrada. */
export const rotuloDeLatitud = (grados: number) => `${grados}° S`;

/** Un paralelo del fondo: su latitud, su y, su rótulo (si lleva) y si en el teléfono se omite. */
export type ParaleloDelFondo = { grados: number; y: number; rotulo: string | null; soloAncho: boolean };

/**
 * Los paralelos de la carta, cada 2°, hasta 38° S para cubrir la carta subida.
 * Llevan rótulo uno de cada `cada` grados, desde el primero: 24°, 28°, 32° y
 * 36° S. En el teléfono quedan solo esos, para que la rejilla no se vea cargada
 * en 390 px.
 */
export function paralelosDelFondo(cada = 4): ParaleloDelFondo[] {
  const lista = paralelos(24, 38);
  const primero = lista[0]?.grados ?? 0;
  return lista.map(({ grados, y }) => {
    const conRotulo = (grados - primero) % cada === 0;
    return { grados, y, rotulo: conRotulo ? rotuloDeLatitud(grados) : null, soloAncho: !conRotulo };
  });
}

/**
 * Las rutas del fondo: dos de las cuatro de la obra, las que salen de Copiapó
 * hacia el norte (Calama y Antofagasta). Con la carta subida, sus otros
 * extremos quedan bajo la cabecera y los arcos bajan hasta Copiapó. Solo en
 * pantallas anchas: en el teléfono cruzaban el título.
 */
export const VUELOS_DEL_FONDO: Vuelo[] = [
  { origen: "CPO", destino: "CJC" },
  { origen: "CPO", destino: "ANF" },
];

export type RutaDelFondo = { vuelo: Vuelo; arco: Arco };

export function rutasDelFondo(vuelos: Vuelo[] = VUELOS_DEL_FONDO): RutaDelFondo[] {
  return vuelos.flatMap((vuelo) => {
    const arco = arcoDelVuelo(vuelo);
    return arco ? [{ vuelo, arco }] : [];
  });
}

export type AeropuertoDelFondo = { codigo: string; x: number; y: number; esLaObra: boolean };

/** Los aeropuertos que tocan las rutas del fondo, sin repetir. Copiapó, la obra, lleva el rombo. */
export function aeropuertosDelFondo(rutas: RutaDelFondo[] = rutasDelFondo()): AeropuertoDelFondo[] {
  const vistos = new Map<string, AeropuertoDelFondo>();
  for (const { vuelo } of rutas) {
    for (const codigo of [vuelo.origen, vuelo.destino]) {
      const punto = AEROPUERTOS_DE_LA_CARTA[codigo];
      if (punto && !vistos.has(codigo)) vistos.set(codigo, { codigo, ...punto, esLaObra: codigo === "CPO" });
    }
  }
  return [...vistos.values()];
}
