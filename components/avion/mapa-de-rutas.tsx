"use client";

// El fondo de la entrada en pantallas de 1100 px o más: una carta de vuelo con
// las rutas de la obra. Paralelos cada 2° con su latitud, meridianos tenues, la
// costa y el Pacífico, la rosa de los vientos a la izquierda y, sobre las
// rutas, un avión que las vuela de a una dejando la estela dorada. Copiapó, la
// obra, lleva el rombo y un pulso. Decorativo (aria-hidden, sin eventos) y
// detrás de la tarjeta, que no cambia. Fijo a la ventana para que SCL no se
// pierda bajo el pliegue. Bajo 1100 px no se dibuja: ahí está
// components/avion/arco-de-la-entrada.tsx.
//
// La geometría y los tiempos están en lib/carta-de-vuelo.ts. Las coordenadas
// son píxeles de una pantalla de 1440 × 900 y el dibujo recorta por los bordes
// (slice): los trazos y las letras mantienen su tamaño. Son tres capas con la
// misma escala: la carta, centrada; las latitudes, pegadas al borde derecho, y
// la rosa, pegada al izquierdo. Así las latitudes no se cortan en una ventana
// angosta y quedan a la altura de su paralelo.
//
// Movimiento: al cargar, la costa y las rutas se dibujan y los rótulos
// aparecen (CSS, `.carta-traza` y `.carta-aparece`); después el avión y el
// pulso van con un solo requestAnimationFrame (`useBucleDelAvion`). El HTML del
// servidor trae la pose quieta, que es la que queda con «reducir movimiento»:
// todo dibujado, el avión al 90 % del primer vuelo con su estela y sin pulso.

import { useRef, type CSSProperties } from "react";
import { poseDelAvion, puntoPorLargo, trazoDelArco } from "@/lib/avion-en-ruta";
import {
  AEROPUERTOS_DE_LA_CARTA,
  ALTO_DE_LA_CARTA,
  ANCHO_DE_LA_CARTA,
  arcoDelVuelo,
  meridianos,
  paralelos,
  PLAN_DE_LA_CARTA,
  POSE_QUIETA,
  pulsoEn,
  RUTAS_DE_LA_CARTA,
} from "@/lib/carta-de-vuelo";
import { Avion, Rombo } from "./avion";
import RosaDeLosVientos from "./rosa-de-los-vientos";
import { escenaDeVuelos, useBucleDelAvion } from "./use-bucle-del-avion";

const VISTA = `0 0 ${ANCHO_DE_LA_CARTA} ${ALTO_DE_LA_CARTA}`;
const MERIDIANOS = meridianos();
const PARALELOS = paralelos();
const ARCOS_DEL_PLAN = PLAN_DE_LA_CARTA.flatMap((vuelo) => arcoDelVuelo(vuelo) ?? []);
const POSE_DEL_AVION = poseDelAvion(puntoPorLargo(ARCOS_DEL_PLAN[POSE_QUIETA.vuelo], POSE_QUIETA.avance));
const ESTELA_QUIETA = +(1 - POSE_QUIETA.avance).toFixed(3);

const COSTA = "M995 40C1015 120 1003 200 1022 262S1040 380 1046 452 1070 600 1088 682 1110 820 1122 900";
const COPIAPO = AEROPUERTOS_DE_LA_CARTA.CPO;
const OTROS_AEROPUERTOS = ["SCL", "CJC", "ANF"].map((codigo) => AEROPUERTOS_DE_LA_CARTA[codigo]);
const CODIGOS = [
  { codigo: "SCL", x: 1184, y: 765, anchor: "start" },
  { codigo: "CJC", x: 1214, y: 135, anchor: "start" },
  { codigo: "ANF", x: 1026, y: 175, anchor: "end" },
  { codigo: "CPO", x: 1106, y: 435, anchor: "start" },
] as const;

/** El retraso y la duración del dibujado de entrada (ver `.carta-traza` en app/globals.css). */
const tiempos = (retardo: number, duracion?: number) =>
  ({ "--retardo": `${retardo}s`, ...(duracion ? { "--duracion": `${duracion}s` } : {}) }) as CSSProperties;

export default function MapaDeRutas() {
  const avion = useRef<SVGGElement>(null);
  const estelas = useRef<(SVGPathElement | null)[]>([]);
  const pulso = useRef<SVGCircleElement>(null);

  useBucleDelAvion("(min-width: 1100px)", () => {
    const nave = avion.current;
    const anillo = pulso.current;
    if (!nave || !anillo) return null;
    const vuelos = escenaDeVuelos({ arcos: ARCOS_DEL_PLAN, avion: nave, estelas: estelas.current });
    return {
      cuadro(ms) {
        vuelos.cuadro(ms);
        const { escala, opacidad } = pulsoEn(ms);
        anillo.setAttribute("transform", `scale(${escala.toFixed(3)})`);
        anillo.style.opacity = opacidad.toFixed(3);
      },
      quieto() {
        vuelos.quieto();
        anillo.style.opacity = "0";
      },
    };
  });

  return (
    <svg
      className="avion-en-ruta pointer-events-none fixed inset-0 z-0 size-full max-[1100px]:hidden"
      aria-hidden="true"
      focusable="false"
      data-mapa-de-rutas
    >
      <svg viewBox={VISTA} preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
        {MERIDIANOS.map((x) => (
          <line key={x} className="carta-meridiano" x1={x} x2={x} y1={0} y2={ALTO_DE_LA_CARTA} />
        ))}
        {PARALELOS.map(({ grados, y }) => (
          <line key={grados} className="carta-paralelo" x1={0} x2={ANCHO_DE_LA_CARTA} y1={y} y2={y} />
        ))}
        <path className="carta-costa carta-traza" d={COSTA} pathLength={1} strokeDasharray="1 1" style={tiempos(0, 1.6)} />
        <text className="carta-oceano carta-aparece" transform="translate(978 560) rotate(-90)" style={tiempos(0.8)}>
          OCÉANO PACÍFICO
        </text>
        {RUTAS_DE_LA_CARTA.map((arco, i) => (
          <path
            key={i}
            className="carta-ruta carta-traza"
            d={trazoDelArco(arco)}
            pathLength={1}
            strokeDasharray="1 1"
            style={tiempos(0.2 + i * 0.25)}
          />
        ))}
        {ARCOS_DEL_PLAN.map((arco, i) => (
          <path
            key={i}
            ref={(nodo) => {
              estelas.current[i] = nodo;
            }}
            className="ruta-hecha carta-estela"
            d={trazoDelArco(arco)}
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={i === POSE_QUIETA.vuelo ? ESTELA_QUIETA : 1}
            opacity={i === POSE_QUIETA.vuelo ? POSE_QUIETA.estela : 0}
          />
        ))}
        {OTROS_AEROPUERTOS.map(({ x, y }) => (
          <circle key={`${x},${y}`} className="carta-aeropuerto" cx={x} cy={y} r={3} />
        ))}
        <g transform={`translate(${COPIAPO.x} ${COPIAPO.y})`}>
          <circle ref={pulso} className="carta-pulso" r={7} opacity={0} />
        </g>
        <Rombo x={COPIAPO.x} y={COPIAPO.y} alto={8} className="fill-[var(--avion-dorado)]" />
        <g className="avion-codigo fill-[var(--db-text-muted)] text-[13px] opacity-80">
          {CODIGOS.map(({ codigo, x, y, anchor }) => (
            <text key={codigo} x={x} y={y} textAnchor={anchor}>
              {codigo}
            </text>
          ))}
        </g>
        <g ref={avion} className="carta-avion" transform={POSE_DEL_AVION}>
          <Avion transform="scale(1.3)" className="fill-[var(--db-text-soft)]" />
        </g>
      </svg>
      <svg viewBox={VISTA} preserveAspectRatio="xMaxYMid slice" width="100%" height="100%">
        {PARALELOS.map(({ grados, y }) => (
          <text key={grados} className="carta-latitud" x={ANCHO_DE_LA_CARTA - 40} y={y - 6} textAnchor="end">
            {grados}° S
          </text>
        ))}
      </svg>
      <svg viewBox={VISTA} preserveAspectRatio="xMinYMid slice" width="100%" height="100%">
        <RosaDeLosVientos />
      </svg>
    </svg>
  );
}
