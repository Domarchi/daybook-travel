"use client";

// El reloj de los dibujos del avión que se repiten (el fondo de la entrada).
// Un solo requestAnimationFrame por dibujo, que corre solo mientras sirve:
//
// - se detiene con la pestaña oculta y sigue donde quedó al volver;
// - no corre donde el dibujo no se ve (`dondeSeVe`, la misma media query que
//   lo esconde con CSS);
// - con «reducir movimiento» no corre y el dibujo vuelve a su pose quieta.
//
// Escucha los cambios de las dos media queries y de la visibilidad, así que
// responde si se cambia la preferencia o el tamaño de la ventana con la
// página abierta.
//
// El dibujo pone sus valores por `ref` (transform, opacidad, trazo): React no
// vuelve a dibujar nada mientras el avión vuela.

import { useEffect } from "react";
import { poseDelAvion, puntoPorLargo, type Arco } from "@/lib/avion-en-ruta";
import { momentoDelPlan, POSE_QUIETA, type MomentoDelVuelo } from "@/lib/carta-de-vuelo";

export type EscenaDelAvion = {
  /** Pone el dibujo como va a los `ms` de animación. */
  cuadro: (ms: number) => void;
  /** Lo deja en la pose quieta, la misma que trae el HTML del servidor. */
  quieto: () => void;
};

/** Un salto más largo que esto entre cuadros (el equipo se durmió) no adelanta el reloj. */
const SALTO_MAXIMO_MS = 100;

export function useBucleDelAvion(dondeSeVe: string, crearEscena: () => EscenaDelAvion | null) {
  useEffect(() => {
    const escena = crearEscena();
    if (!escena) return;
    const menosMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
    const seVe = window.matchMedia(dondeSeVe);
    let cuadro = 0;
    let anterior: number | null = null;
    let transcurrido = 0;

    const paso = (ahora: number) => {
      if (anterior !== null) transcurrido += Math.min(ahora - anterior, SALTO_MAXIMO_MS);
      anterior = ahora;
      escena.cuadro(transcurrido);
      cuadro = requestAnimationFrame(paso);
    };

    const decidir = () => {
      const corre = !menosMovimiento.matches && seVe.matches && !document.hidden;
      if (corre && !cuadro) {
        anterior = null;
        cuadro = requestAnimationFrame(paso);
      } else if (!corre && cuadro) {
        cancelAnimationFrame(cuadro);
        cuadro = 0;
      }
      if (menosMovimiento.matches) escena.quieto();
    };

    decidir();
    menosMovimiento.addEventListener("change", decidir);
    seVe.addEventListener("change", decidir);
    document.addEventListener("visibilitychange", decidir);
    return () => {
      cancelAnimationFrame(cuadro);
      menosMovimiento.removeEventListener("change", decidir);
      seVe.removeEventListener("change", decidir);
      document.removeEventListener("visibilitychange", decidir);
    };
    // La escena se arma una vez, con los `ref` del dibujo, que no cambian.
  }, [dondeSeVe]);
}

/**
 * La escena de un avión que vuela una lista de arcos, uno por vez: lo mueve
 * sobre el arco del vuelo que toca, orientado según la tangente, y muestra la
 * estela de ese vuelo (un `<path pathLength={1} strokeDasharray="1 1">` por
 * vuelo, en el mismo orden que `arcos`). El tamaño del avión lo da el dibujo
 * dentro del grupo `avion`; aquí solo se mueve el grupo.
 */
export function escenaDeVuelos({
  arcos,
  avion,
  estelas,
}: {
  arcos: Arco[];
  avion: SVGGElement;
  estelas: (SVGPathElement | null)[];
}): EscenaDelAvion {
  let activa = POSE_QUIETA.vuelo;
  const poner = (momento: MomentoDelVuelo) => {
    if (momento.vuelo !== activa) {
      estelas[activa]?.style.setProperty("opacity", "0");
      activa = momento.vuelo;
    }
    avion.setAttribute("transform", poseDelAvion(puntoPorLargo(arcos[momento.vuelo], momento.avance)));
    avion.style.opacity = String(momento.avion);
    const estela = estelas[momento.vuelo];
    if (estela) {
      // Con pathLength=1, lo recorrido es 1 - offset.
      estela.style.strokeDashoffset = String(1 - momento.avance);
      estela.style.opacity = String(momento.estela);
    }
  };
  return {
    cuadro: (ms) => poner(momentoDelPlan(ms, arcos.length)),
    quieto: () => poner(POSE_QUIETA),
  };
}
