// Las filas de la primera carga entran en cascada (`.db-row-in` de
// @daybook/design 0.11). Solo cuando las filas reemplazan al esqueleto: nunca
// al filtrar, buscar, pedir más ni recargar. Desde la octava fila entran todas
// juntas; eso lo resuelve el paquete.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/** Cuánto queda encendida la cascada: la más larga (7 × 30 + 180 ms) y un margen. */
export const MS_DE_LA_CASCADA = 600;

/** La clase y el número de fila, o nada si no toca. */
export function filaEnCascada(encendida: boolean, indice: number): { className?: string; style?: CSSProperties } {
  if (!encendida) return {};
  return { className: "db-row-in", style: { "--db-i": indice } as CSSProperties };
}

/**
 * Para una vista que carga sus propios datos con su esqueleto (Actividad,
 * Accesos): se enciende cuando `llego` pasa a verdadero por primera vez y se
 * apaga sola. De layout: la primera pintura de las filas ya trae la clase.
 */
export function useCascadaAlLlegar(llego: boolean) {
  const [encendida, setEncendida] = useState(false);
  const yaLlego = useRef(llego);
  useLayoutEffect(() => {
    if (!llego || yaLlego.current) return;
    yaLlego.current = true;
    setEncendida(true);
  }, [llego]);
  useEffect(() => {
    if (!encendida) return;
    const reloj = setTimeout(() => setEncendida(false), MS_DE_LA_CASCADA);
    return () => clearTimeout(reloj);
  }, [encendida]);
  return encendida;
}
