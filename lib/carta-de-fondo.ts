// La carta de vuelo detrás de las pantallas de la coordinación
// (components/avion/carta-de-fondo.tsx): la misma carta de la entrada, quieta y
// mucho más tenue. Aquí se decide qué parte de ella se dibuja y qué queda solo
// en pantallas anchas. La geometría no se repite: sale de lib/carta-de-vuelo.ts.
// Sin React.

import type { Arco } from "./avion-en-ruta.ts";
import { AEROPUERTOS_DE_LA_CARTA, arcoDelVuelo, paralelos, type Vuelo } from "./carta-de-vuelo.ts";

/** «26° S», como en la carta de la entrada. */
export const rotuloDeLatitud = (grados: number) => `${grados}° S`;

/** Un paralelo del fondo: su latitud, su y, su rótulo (si lleva) y si en el teléfono se omite. */
export type ParaleloDelFondo = { grados: number; y: number; rotulo: string | null; soloAncho: boolean };

/**
 * Los paralelos de la carta (cada 2°, de 24° S a 34° S). Llevan rótulo uno de
 * cada `cada` grados, desde el primero: 24°, 28° y 32° S. En el teléfono quedan
 * solo esos, para que la rejilla no se vea cargada en 390 px.
 */
export function paralelosDelFondo(cada = 4): ParaleloDelFondo[] {
  const lista = paralelos();
  const primero = lista[0]?.grados ?? 0;
  return lista.map(({ grados, y }) => {
    const conRotulo = (grados - primero) % cada === 0;
    return { grados, y, rotulo: conRotulo ? rotuloDeLatitud(grados) : null, soloAncho: !conRotulo };
  });
}

/**
 * Las rutas del fondo: dos de las cuatro de la obra, las que salen de Copiapó
 * hacia el norte y quedan arriba a la derecha, donde la carta se ve más. La
 * segunda (la de Antofagasta, que en el teléfono quedaría pegada al borde
 * izquierdo) solo en pantallas anchas.
 */
export const VUELOS_DEL_FONDO: Vuelo[] = [
  { origen: "CPO", destino: "CJC" },
  { origen: "CPO", destino: "ANF" },
];

export type RutaDelFondo = { vuelo: Vuelo; arco: Arco; soloAncho: boolean };

export function rutasDelFondo(vuelos: Vuelo[] = VUELOS_DEL_FONDO): RutaDelFondo[] {
  return vuelos.flatMap((vuelo, i) => {
    const arco = arcoDelVuelo(vuelo);
    return arco ? [{ vuelo, arco, soloAncho: i > 0 }] : [];
  });
}

export type AeropuertoDelFondo = { codigo: string; x: number; y: number; esLaObra: boolean; soloAncho: boolean };

/**
 * Los aeropuertos que tocan las rutas del fondo, sin repetir. Copiapó, la obra,
 * lleva el rombo. Un aeropuerto se omite en el teléfono si todas sus rutas se
 * omiten: un punto sin ruta no dice nada.
 */
export function aeropuertosDelFondo(rutas: RutaDelFondo[] = rutasDelFondo()): AeropuertoDelFondo[] {
  const vistos = new Map<string, AeropuertoDelFondo>();
  for (const { vuelo, soloAncho } of rutas) {
    for (const codigo of [vuelo.origen, vuelo.destino]) {
      const punto = AEROPUERTOS_DE_LA_CARTA[codigo];
      if (!punto) continue;
      const antes = vistos.get(codigo);
      vistos.set(codigo, {
        codigo,
        x: punto.x,
        y: punto.y,
        esLaObra: codigo === "CPO",
        soloAncho: antes ? antes.soloAncho && soloAncho : soloAncho,
      });
    }
  }
  return [...vistos.values()];
}
