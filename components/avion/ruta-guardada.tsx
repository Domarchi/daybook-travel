"use client";

// El dibujo del aviso «Viaje guardado.»: el arco de origen a destino con los
// códigos de aeropuerto, y el avión que lo recorre en 1,8 s dejando la estela
// dorada hasta detenerse junto al rombo del destino. Va encima de la fila del aviso, que no
// cambia (texto, duración y «Deshacer» siguen igual).
//
// Con «reducir movimiento» aparece quieto en su pose final.

import { useLayoutEffect, useRef } from "react";
import { curvaDeVuelo, poseDelAvion, puntoDelArco, trazoDelArco, type Arco, type RutaDelAviso } from "@/lib/avion-en-ruta";
import { Avion, Rombo } from "./avion";

const ARCO: Arco = { desde: { x: 44, y: 86 }, control: { x: 200, y: -6 }, hasta: { x: 356, y: 86 } };
const TRAZO = trazoDelArco(ARCO);
export const DURACION_DEL_VUELO_MS = 1800;
/** El avión se detiene justo antes del rombo: encima lo taparía. */
const PARADA = 0.9;

/** Los textos van alineados por fuera: un nombre largo crece hacia el centro. */
const X_ORIGEN = ARCO.desde.x - 16;
const X_DESTINO = ARCO.hasta.x + 16;

export default function RutaGuardada({ ruta }: { ruta: RutaDelAviso }) {
  const camino = useRef<SVGPathElement>(null);
  const estela = useRef<SVGPathElement>(null);
  const avion = useRef<SVGGElement>(null);
  const destino = useRef<SVGPolygonElement>(null);

  // De layout y no de efecto: la pose inicial (o la final, si se pide menos
  // movimiento) queda puesta antes del primer cuadro pintado.
  useLayoutEffect(() => {
    const trazo = camino.current;
    const hecha = estela.current;
    const nave = avion.current;
    if (!trazo || !hecha || !nave) return;
    const largo = trazo.getTotalLength();
    const ubicar = (t: number) => {
      const punto = trazo.getPointAtLength(largo * t);
      const antes = trazo.getPointAtLength(Math.max(0, largo * t - 1));
      const despues = trazo.getPointAtLength(Math.min(largo, largo * t + 1));
      const angulo = (Math.atan2(despues.y - antes.y, despues.x - antes.x) * 180) / Math.PI;
      nave.setAttribute("transform", poseDelAvion({ x: punto.x, y: punto.y, angulo }));
      // La estela usa pathLength=1: lo recorrido es 1 - offset.
      hecha.style.strokeDashoffset = String(1 - t);
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ubicar(PARADA);
      return;
    }
    ubicar(0);
    let cuadro = 0;
    let inicio: number | null = null;
    const paso = (ahora: number) => {
      inicio ??= ahora;
      const avance = Math.min(1, (ahora - inicio) / DURACION_DEL_VUELO_MS);
      ubicar(PARADA * curvaDeVuelo(avance));
      if (avance < 1) cuadro = requestAnimationFrame(paso);
      else destino.current?.classList.add("avion-aterriza");
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, []);

  return (
    <svg className="avion-en-ruta block h-auto w-full" viewBox="0 0 400 128" aria-hidden="true" focusable="false">
      <path ref={camino} d={TRAZO} className="ruta-punteada stroke-[var(--db-toast-border)]" />
      <path
        ref={estela}
        d={TRAZO}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1}
        className="ruta-hecha"
      />
      <circle
        cx={ARCO.desde.x}
        cy={ARCO.desde.y}
        r={3.5}
        className="fill-[color-mix(in_srgb,var(--db-toast-text)_70%,transparent)]"
      />
      <Rombo ref={destino} x={ARCO.hasta.x} y={ARCO.hasta.y} alto={8} className="avion-destino fill-[var(--avion-dorado)]" />
      <g ref={avion} transform={poseDelAvion(puntoDelArco(ARCO, 0))}>
        <Avion transform="scale(1.15)" className="fill-[var(--db-toast-text)]" />
      </g>
      <text x={X_ORIGEN} y={110} className="avion-codigo fill-[var(--db-toast-text)] text-[17px]">
        {ruta.codigoOrigen}
      </text>
      <text x={X_ORIGEN} y={124} className="avion-ciudad fill-[color-mix(in_srgb,var(--db-toast-text)_70%,transparent)] text-[13px]">
        {ruta.hora ? `${ruta.ciudadOrigen} ${ruta.hora}` : ruta.ciudadOrigen}
      </text>
      <text x={X_DESTINO} y={110} textAnchor="end" className="avion-codigo fill-[var(--db-toast-text)] text-[17px]">
        {ruta.codigoDestino}
      </text>
      <text x={X_DESTINO} y={124} textAnchor="end" className="avion-ciudad fill-[color-mix(in_srgb,var(--db-toast-text)_70%,transparent)] text-[13px]">
        {ruta.ciudadDestino}
      </text>
    </svg>
  );
}
