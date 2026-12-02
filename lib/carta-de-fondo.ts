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
  meridianos,
  paralelos,
  yDeLatitud,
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

/**
 * Cuántos píxeles de pantalla mide un píxel de la carta, en cualquier ventana.
 * Antes la carta se estiraba hasta cubrir la ventana (slice): en una ventana
 * más alta que ancha, o en una captura de página completa, crecía al doble y
 * las rutas bajaban hasta el aviso de la demostración, los filtros y los
 * botones, y los rótulos de canto quedaban cortados en el borde. Con la escala
 * fija, la carta va pegada arriba a la derecha y lo que se ve depende solo de
 * la distancia a esa esquina; lo que sobra de ventana lo cubre la rejilla
 * extendida (`meridianosDelFondo`, `paralelosDelFondo`).
 */
export const ESCALA_DEL_FONDO = 0.9;

/**
 * Hasta dónde llega la rejilla, en píxeles de pantalla desde la esquina de
 * arriba a la derecha: un área de trabajo de 4000 px de ancho y 1700 de alto.
 */
export const ANCHO_CUBIERTO = 4000;
export const ALTO_CUBIERTO = 1700;

/** Los meridianos de la carta, cada 160 px, extendidos a la izquierda hasta cubrir `ANCHO_CUBIERTO`. */
export function meridianosDelFondo(): number[] {
  const paso = 160;
  const izquierda = ANCHO_DE_LA_CARTA - ANCHO_CUBIERTO / ESCALA_DEL_FONDO;
  const primero = meridianos()[0] - Math.ceil((meridianos()[0] - izquierda) / paso) * paso;
  return meridianos(ANCHO_DE_LA_CARTA, paso, primero);
}

/** La x donde empiezan los paralelos: el meridiano de más a la izquierda. */
export const X_DE_LA_REJILLA = meridianosDelFondo()[0];

/** «26° S», como en la carta de la entrada. */
export const rotuloDeLatitud = (grados: number) => `${grados}° S`;

/** El primer paralelo par que ya queda más abajo de `ALTO_CUBIERTO`: la rejilla no termina a la vista. */
const ULTIMO_PARALELO = (() => {
  const yMasBaja = SUBIDA_DE_LA_CARTA + ALTO_CUBIERTO / ESCALA_DEL_FONDO;
  let grados = 24;
  while (yDeLatitud(grados) < yMasBaja) grados += 2;
  return grados;
})();

/** Un paralelo del fondo: su latitud, su y, su rótulo (si lleva) y si en el teléfono se omite. */
export type ParaleloDelFondo = { grados: number; y: number; rotulo: string | null; soloAncho: boolean };

/**
 * Los paralelos de la carta, cada 2°, desde 24° S hasta cubrir `ALTO_CUBIERTO`
 * bajo la carta subida (56° S). Llevan rótulo uno de cada `cada` grados, desde
 * el primero: 24°, 28°, 32°… En el teléfono quedan solo esos, para que la
 * rejilla no se vea cargada en 390 px.
 */
export function paralelosDelFondo(cada = 4): ParaleloDelFondo[] {
  const lista = paralelos(24, ULTIMO_PARALELO);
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
