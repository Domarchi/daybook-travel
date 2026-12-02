"use client";

// Una cifra de las tarjetas de resumen que muestra que cambió (`.db-cifra` de
// @daybook/design 0.11): la nueva entra desde abajo si subió y desde arriba si
// bajó, en 200 ms. Al montar va quieta: no se cuenta desde cero. Solo para
// cifras que cambian por algo que pasó (un viaje comprado, un acceso dado), no
// por un filtro.

import { useRef } from "react";

export default function Cifra({ valor, children }: { valor: number; children?: React.ReactNode }) {
  // Se recuerda el sentido del último cambio, no se recalcula en cada dibujo:
  // un dibujo cualquiera durante los 200 ms le quitaría la clase y cortaría la
  // entrada. El número se vuelve a montar (key) solo cuando cambia.
  const anterior = useRef(valor);
  const sentido = useRef<"db-cifra-sube" | "db-cifra-baja" | undefined>(undefined);
  if (valor !== anterior.current) {
    sentido.current = valor > anterior.current ? "db-cifra-sube" : "db-cifra-baja";
    anterior.current = valor;
  }
  return (
    <span className="db-cifra">
      <span key={valor} className={sentido.current}>
        {children ?? valor}
      </span>
    </span>
  );
}
