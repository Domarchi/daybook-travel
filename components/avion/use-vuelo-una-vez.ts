"use client";

// El vuelo de una sola vez: al montar, el avión recorre el arco desde el
// origen hasta `hasta` (0 a 1 del largo) dejando la estela dorada, y se queda
// ahí. Lo usan la tarjeta «Próximo movimiento» de la Agenda y la del próximo
// vuelo en Mis vuelos.
//
// - Solo al montar: un nuevo dibujo de React no lo repite.
// - El HTML ya trae la pose final; el efecto la cambia por la del origen antes
//   del primer cuadro pintado y la devuelve al terminar. Con «reducir
//   movimiento», o con `hasta` en 0, no hace nada y queda la pose final.
// - Mueve el avión y la estela por `ref` (transform y trazo): React no dibuja
//   nada mientras vuela.

import { useLayoutEffect, type RefObject } from "react";
import { curvaDeVuelo, poseDelAvion, puntoPorLargo, type Arco } from "@/lib/avion-en-ruta";

export const DURACION_DEL_VUELO_CORTO_MS = 1200;

export function useVueloUnaVez({
  arco,
  hasta,
  poseFinal,
  avion,
  estela,
  duracion = DURACION_DEL_VUELO_CORTO_MS,
}: {
  arco: Arco;
  /** Dónde queda el avión, de 0 a 1 del largo del arco. */
  hasta: number;
  /** El `transform` que trae el HTML para el avión: se repone tal cual al final. */
  poseFinal: string;
  avion: RefObject<SVGGElement | null>;
  /** El trazo de la estela, con `pathLength={1}` y `strokeDasharray="1 1"`. */
  estela: RefObject<SVGPathElement | null>;
  duracion?: number;
}) {
  // De layout y no de efecto: el origen queda puesto antes del primer cuadro.
  // Sin dependencias a propósito: vuela una vez, al montar.
  useLayoutEffect(() => {
    const nave = avion.current;
    const hecha = estela.current;
    if (!nave || !hecha || hasta <= 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ubicar = (fraccion: number) => {
      nave.setAttribute("transform", poseDelAvion(puntoPorLargo(arco, fraccion)));
      // Con pathLength=1, lo recorrido es 1 - offset.
      hecha.style.strokeDashoffset = String(1 - fraccion);
    };
    const terminar = () => {
      nave.setAttribute("transform", poseFinal);
      hecha.style.strokeDashoffset = "";
    };

    ubicar(0);
    let cuadro = 0;
    let inicio: number | null = null;
    const paso = (ahora: number) => {
      inicio ??= ahora;
      const avance = Math.min(1, (ahora - inicio) / duracion);
      if (avance < 1) {
        ubicar(hasta * curvaDeVuelo(avance));
        cuadro = requestAnimationFrame(paso);
      } else {
        terminar();
      }
    };
    cuadro = requestAnimationFrame(paso);
    return () => {
      cancelAnimationFrame(cuadro);
      terminar();
    };
  }, []);
}
