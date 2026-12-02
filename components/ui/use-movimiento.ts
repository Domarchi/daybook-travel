"use client";

// Las piezas de movimiento común de @daybook/design 0.11 (`movimiento.css` y la
// raya de `riel.css`) piden que la app mida y ponga unas variables. Aquí están
// esas mediciones, iguales para el riel y los segmentados.
//
// El orden importa y lo fija el paquete: primero las variables, después forzar
// el cálculo (leer offsetHeight) y recién entonces `data-ready`. Así la pieza
// aparece en su lugar en la primera pintura, sin deslizarse desde la esquina,
// y solo se desliza cuando la opción o la fila cambian. Ni el `style` ni
// `data-ready` van en el JSX: si React los manejara, los pisaría al dibujar.

import { useLayoutEffect, useRef } from "react";

/**
 * La raya dorada del riel (`.db-rail-marker`): la lleva hasta la fila marcada.
 * `activo` es la vista; vuelve a medir al cambiar y cuando cambia el alto de la
 * lista (aparece Accesos, cargan las letras).
 */
export function useRayaDelRiel(activo: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pieza = ref.current;
    const riel = pieza?.parentElement;
    if (!pieza || !riel) return;
    const medir = () => {
      const fila = riel.querySelector<HTMLElement>('.db-rail-link[aria-current="page"]');
      if (!fila) {
        pieza.removeAttribute("data-ready");
        return;
      }
      pieza.style.setProperty("--db-rail-marker-y", `${fila.offsetTop}px`);
      pieza.style.setProperty("--db-rail-marker-h", `${fila.offsetHeight}px`);
      if (!pieza.hasAttribute("data-ready")) {
        void pieza.offsetHeight;
        pieza.setAttribute("data-ready", "");
      }
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(riel.querySelector(".db-rail-nav") ?? riel);
    return () => observador.disconnect();
  }, [activo]);
  return ref;
}

/**
 * El fondo que se desliza en un segmentado (`.db-seg-thumb`): lo lleva hasta
 * la opción marcada (`aria-pressed="true"`). `valor` es la opción elegida;
 * vuelve a medir al cambiar y cuando cambia el ancho del control.
 */
export function useFondoDelSegmentado(valor: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pieza = ref.current;
    const control = pieza?.parentElement;
    if (!pieza || !control) return;
    const medir = () => {
      const opcion = control.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!opcion) {
        pieza.removeAttribute("data-ready");
        return;
      }
      pieza.style.setProperty("--db-seg-x", `${opcion.offsetLeft}px`);
      pieza.style.setProperty("--db-seg-w", `${opcion.offsetWidth}px`);
      if (!pieza.hasAttribute("data-ready")) {
        void pieza.offsetWidth;
        pieza.setAttribute("data-ready", "");
      }
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(control);
    for (const opcion of control.querySelectorAll("button")) observador.observe(opcion);
    return () => observador.disconnect();
  }, [valor]);
  return ref;
}
