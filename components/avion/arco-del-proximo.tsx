"use client";

// El arco de la tarjeta «Próximo movimiento» de la Agenda: los códigos del
// viaje que viene a los dos lados y, al abrir la Agenda, el avión que hace el
// tramo una sola vez en 1,2 s y se posa junto al rombo del destino con la
// estela dorada (`useVueloUnaVez`). Después queda quieto.
//
// Los códigos van en HTML y no dentro del dibujo: en el teléfono la tarjeta
// mide la mitad del ancho y un texto del SVG se achicaría con él.
//
// Va dentro del botón de la tarjeta, que ya dice la fecha y la persona: todo
// esto es decorativo para el lector de pantalla.

import { useRef } from "react";
import { poseDelAvion, puntoPorLargo, trazoDelArco, type Arco, type RutaConCodigos } from "@/lib/avion-en-ruta";
import { Avion, Rombo } from "./avion";
import { useVueloUnaVez } from "./use-vuelo-una-vez";

const ARCO: Arco = { desde: { x: 6, y: 34 }, control: { x: 100, y: -8 }, hasta: { x: 194, y: 34 } };
const TRAZO = trazoDelArco(ARCO);
/** Se posa justo antes del rombo, como en el aviso: encima lo taparía. */
const PARADA = 0.9;
const POSE_FINAL = poseDelAvion(puntoPorLargo(ARCO, PARADA));

const CODIGO = "flex-none font-mono text-overline leading-none font-semibold tracking-[0.04em] text-foreground-soft";

export default function ArcoDelProximo({ ruta }: { ruta: RutaConCodigos }) {
  const avion = useRef<SVGGElement>(null);
  const estela = useRef<SVGPathElement>(null);
  useVueloUnaVez({ arco: ARCO, hasta: PARADA, poseFinal: POSE_FINAL, avion, estela });

  return (
    <small
      aria-hidden="true"
      data-arco-proximo
      className="avion-en-ruta mt-2 flex w-full max-w-[300px] items-end gap-1.5"
    >
      <span className={CODIGO}>{ruta.origen}</span>
      <svg className="block h-auto min-w-0 flex-1 overflow-visible" viewBox="0 0 200 40" focusable="false">
        <path d={TRAZO} className="ruta-punteada stroke-[var(--db-border-strong)]" />
        <path
          ref={estela}
          d={TRAZO}
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={1 - PARADA}
          className="ruta-hecha"
        />
        <circle cx={ARCO.desde.x} cy={ARCO.desde.y} r={2.5} className="fill-[var(--db-text-muted)]" />
        <Rombo x={ARCO.hasta.x} y={ARCO.hasta.y} alto={5} className="fill-[var(--avion-dorado)]" />
        <g ref={avion} transform={POSE_FINAL}>
          <Avion transform="scale(0.75)" className="fill-[var(--db-text-soft)]" />
        </g>
      </svg>
      <span className={CODIGO}>{ruta.destino}</span>
    </small>
  );
}
