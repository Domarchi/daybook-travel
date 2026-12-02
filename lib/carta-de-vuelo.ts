// La carta de vuelo del fondo de la entrada (components/avion/mapa-de-rutas.tsx
// en pantallas anchas y components/avion/arco-de-la-entrada.tsx en las
// angostas). Aquí está lo que se puede probar sin navegador: la escala de la
// carta, los aeropuertos y las rutas de la obra, el orden en que el avión las
// vuela, en qué punto de su vuelo va a cada momento y el pulso de Copiapó.
// Sin React.

import { curvaDeVuelo, invertirArco, type Arco } from "./avion-en-ruta.ts";

/** La carta se dibuja en píxeles de una pantalla de 1440 × 900 y recorta por los bordes. */
export const ANCHO_DE_LA_CARTA = 1440;
export const ALTO_DE_LA_CARTA = 900;

/** 62 px por grado de latitud, con 22° S en y = 80: la escala en que ya estaban los aeropuertos. */
export const PIXELES_POR_GRADO = 62;

/** La y de una latitud sur, en grados. */
export const yDeLatitud = (grados: number) => 80 + (grados - 22) * PIXELES_POR_GRADO;

/** Los paralelos punteados con su rótulo: cada 2°, de 24° S a 34° S. */
export function paralelos(desde = 24, hasta = 34, paso = 2): { grados: number; y: number }[] {
  const lista = [];
  for (let grados = desde; grados <= hasta; grados += paso) lista.push({ grados, y: yDeLatitud(grados) });
  return lista;
}

/** Los meridianos, cada 160 px desde x = 80. Son guías del dibujo, sin longitud escrita. */
export function meridianos(ancho = ANCHO_DE_LA_CARTA, paso = 160, primero = 80): number[] {
  const lista = [];
  for (let x = primero; x < ancho; x += paso) lista.push(x);
  return lista;
}

/** Un grado de latitud mide 111,2 km en cualquier parte. */
const KM_POR_GRADO = 111.2;

/** Cuántos píxeles de la carta mide una distancia norte-sur, para la escala gráfica. */
export const pixelesDeKm = (km: number) => (km / KM_POR_GRADO) * PIXELES_POR_GRADO;

/**
 * Las marcas de la rosa de los vientos, cada 15°: cada una va desde su radio
 * interior hasta el borde. Las de los cuatro puntos cardinales son las más
 * largas y las de 45° las siguen.
 */
export function marcasDeLaRosa(): { angulo: number; interior: number }[] {
  const marcas = [];
  for (let angulo = 0; angulo < 360; angulo += 15) {
    marcas.push({ angulo, interior: angulo % 90 === 0 ? 50 : angulo % 45 === 0 ? 56 : 60 });
  }
  return marcas;
}

type Punto = { x: number; y: number };

/** Los aeropuertos de la carta y dónde va su código. Copiapó, la obra, lleva el rombo. */
export const AEROPUERTOS_DE_LA_CARTA: Record<string, Punto> = {
  CPO: { x: 1090, y: 430 },
  SCL: { x: 1170, y: 760 },
  CJC: { x: 1200, y: 130 },
  ANF: { x: 1040, y: 170 },
};

/** Las cuatro rutas de la obra, en el sentido en que se escribe su arco. */
const RUTAS: { origen: string; destino: string; control: Punto }[] = [
  { origen: "CPO", destino: "ANF", control: { x: 1010, y: 300 } },
  { origen: "CPO", destino: "CJC", control: { x: 1210, y: 290 } },
  { origen: "SCL", destino: "CPO", control: { x: 1250, y: 590 } },
  { origen: "SCL", destino: "CJC", control: { x: 1340, y: 440 } },
];

export const RUTAS_DE_LA_CARTA: Arco[] = RUTAS.map(({ origen, destino, control }) => ({
  desde: AEROPUERTOS_DE_LA_CARTA[origen],
  control,
  hasta: AEROPUERTOS_DE_LA_CARTA[destino],
}));

/** Un vuelo del plan: de un código a otro. */
export type Vuelo = { origen: string; destino: string };

/**
 * El orden en que el avión vuela las rutas, uno por vez: cada ruta una vez de
 * ida y otra de vuelta. Es el plan de la maqueta aprobada.
 */
export const PLAN_DE_LA_CARTA: Vuelo[] = [
  { origen: "CPO", destino: "ANF" },
  { origen: "CJC", destino: "CPO" },
  { origen: "CJC", destino: "SCL" },
  { origen: "CPO", destino: "SCL" },
  { origen: "SCL", destino: "CPO" },
  { origen: "SCL", destino: "CJC" },
  { origen: "CPO", destino: "CJC" },
  { origen: "ANF", destino: "CPO" },
];

/**
 * El arco de un vuelo, en el sentido en que se vuela: el de su ruta tal cual o
 * dado vuelta. Si el vuelo no corresponde a ninguna ruta de la carta, null.
 */
export function arcoDelVuelo(vuelo: Vuelo): Arco | null {
  const indice = RUTAS.findIndex(
    (ruta) =>
      (ruta.origen === vuelo.origen && ruta.destino === vuelo.destino) ||
      (ruta.origen === vuelo.destino && ruta.destino === vuelo.origen),
  );
  if (indice < 0) return null;
  const arco = RUTAS_DE_LA_CARTA[indice];
  return RUTAS[indice].origen === vuelo.origen ? arco : invertirArco(arco);
}

/** 9 s en el aire y 2 s en tierra, mientras se apagan la estela y el avión. */
export const EN_EL_AIRE_MS = 9000;
export const EN_TIERRA_MS = 2000;
const OPACIDAD_DE_LA_ESTELA = 0.9;

/**
 * Lo que se ve de un vuelo en un momento: cuál del plan es, qué parte de su
 * largo lleva recorrida (0 a 1) y la opacidad de la estela y del avión.
 */
export type MomentoDelVuelo = { vuelo: number; avance: number; estela: number; avion: number };

/**
 * Dónde va el avión a los `ms` de empezar, en un plan de `vuelos` vuelos que
 * se repite. En el aire avanza con la curva de despegue y aterrizaje
 * (`curvaDeVuelo`); en tierra se queda en el destino y se apaga: el avión
 * antes que la estela.
 */
export function momentoDelPlan(ms: number, vuelos: number): MomentoDelVuelo {
  const ciclo = EN_EL_AIRE_MS + EN_TIERRA_MS;
  const tiempo = Math.max(0, ms);
  const vuelo = Math.floor(tiempo / ciclo) % Math.max(1, vuelos);
  const dentro = tiempo % ciclo;
  if (dentro < EN_EL_AIRE_MS) {
    return { vuelo, avance: curvaDeVuelo(dentro / EN_EL_AIRE_MS), estela: OPACIDAD_DE_LA_ESTELA, avion: 1 };
  }
  const apagado = (dentro - EN_EL_AIRE_MS) / EN_TIERRA_MS;
  return {
    vuelo,
    avance: 1,
    estela: OPACIDAD_DE_LA_ESTELA * (1 - apagado),
    avion: 1 - Math.min(1, apagado * 1.4),
  };
}

/**
 * La pose quieta: la que trae el HTML del servidor y la que queda con
 * «reducir movimiento». El avión al 90 % del primer vuelo, con su estela.
 */
export const POSE_QUIETA: MomentoDelVuelo = { vuelo: 0, avance: 0.9, estela: OPACIDAD_DE_LA_ESTELA, avion: 1 };

export const PERIODO_DEL_PULSO_MS = 4000;

/**
 * El pulso de Copiapó: un anillo que crece de 0,4 a 2,6 veces y se apaga en
 * el 70 % de cada período de 4 s, frenando al final; el resto del período no
 * se ve.
 */
export function pulsoEn(ms: number): { escala: number; opacidad: number } {
  const u = (((ms % PERIODO_DEL_PULSO_MS) + PERIODO_DEL_PULSO_MS) % PERIODO_DEL_PULSO_MS) / PERIODO_DEL_PULSO_MS;
  if (u >= 0.7) return { escala: 2.6, opacidad: 0 };
  const e = 1 - Math.pow(1 - u / 0.7, 3);
  return { escala: 0.4 + 2.2 * e, opacidad: 0.55 * (1 - e) };
}
