"use client";

// El fondo de la entrada bajo 1100 px, donde la carta de vuelo no cabe: el arco
// de Copiapó a Santiago con sus dos códigos y el avión que lo vuela de ida y de
// vuelta, como en la carta (9 s en el aire y 2 s en tierra, mientras se apaga).
//
// Va dentro de la cabecera, tenue y detrás de su contenido, entre la marca y el
// botón de tema. Sobre la tarjeta no había lugar: en un teléfono de 375 × 667
// la cabecera, la tarjeta y el pie ya pasan del alto de la pantalla, así que
// cualquier franja encima habría bajado el formulario. Está posicionado de
// forma absoluta: no ocupa lugar ni recibe eventos. Los códigos se alinean hacia
// adentro del arco para no tocar «Gestión de traslados». Bajo 360 px el arco no
// se dibuja: ahí ya no queda espacio entre la marca y el botón de tema.
//
// Con «reducir movimiento» queda quieto al 90 % de la ida, con su estela, como
// el HTML del servidor (`useBucleDelAvion`).

import { useRef, type CSSProperties } from "react";
import { invertirArco, poseDelAvion, puntoPorLargo, trazoDelArco, type Arco } from "@/lib/avion-en-ruta";
import { POSE_QUIETA } from "@/lib/carta-de-vuelo";
import { Avion, Rombo } from "./avion";
import { escenaDeVuelos, useBucleDelAvion } from "./use-bucle-del-avion";

/** CPO a la izquierda, SCL a la derecha, en un dibujo de 120 × 64 px. */
const ARCO: Arco = { desde: { x: 14, y: 40 }, control: { x: 60, y: 0 }, hasta: { x: 106, y: 40 } };
/** La ida y la vuelta. */
const VUELOS = [ARCO, invertirArco(ARCO)];
const POSE_DEL_AVION = poseDelAvion(puntoPorLargo(VUELOS[POSE_QUIETA.vuelo], POSE_QUIETA.avance));
const ESTELA_QUIETA = +(1 - POSE_QUIETA.avance).toFixed(3);

export default function ArcoDeLaEntrada() {
  const avion = useRef<SVGGElement>(null);
  const estelas = useRef<(SVGPathElement | null)[]>([]);

  useBucleDelAvion("not all and (min-width: 1100px)", () =>
    avion.current ? escenaDeVuelos({ arcos: VUELOS, avion: avion.current, estelas: estelas.current }) : null,
  );

  return (
    <svg
      className="avion-en-ruta pointer-events-none absolute inset-y-0 right-11 -z-[1] my-auto h-16 w-[120px] opacity-75 max-[359px]:hidden min-[1100px]:hidden"
      viewBox="0 0 120 64"
      aria-hidden="true"
      focusable="false"
      data-arco-de-la-entrada
    >
      <path
        className="carta-ruta carta-traza"
        d={trazoDelArco(ARCO)}
        pathLength={1}
        strokeDasharray="1 1"
        style={{ "--retardo": "0.2s" } as CSSProperties}
      />
      {VUELOS.map((arco, i) => (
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
      <Rombo x={ARCO.desde.x} y={ARCO.desde.y} alto={5} className="fill-[var(--avion-dorado)]" />
      <circle className="carta-aeropuerto" cx={ARCO.hasta.x} cy={ARCO.hasta.y} r={2.5} />
      <g className="avion-codigo fill-[var(--db-text-muted)] text-overline">
        <text x={ARCO.desde.x - 6} y={60} textAnchor="start">
          CPO
        </text>
        <text x={ARCO.hasta.x + 6} y={60} textAnchor="end">
          SCL
        </text>
      </g>
      <g ref={avion} className="carta-avion" transform={POSE_DEL_AVION}>
        <Avion transform="scale(0.7)" className="fill-[var(--db-text-soft)]" />
      </g>
    </svg>
  );
}
