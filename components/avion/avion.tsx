// Las piezas comunes de los dibujos del avión en ruta: la silueta del avión y
// el rombo del destino. Cada dibujo (aviso, tarjeta, vacío, carga, acceso) es
// su propio componente en esta carpeta y arma su escena con estas dos.
//
// Los colores no se escriben aquí: los pone quien las usa, con variables de
// @daybook/design. El dorado es `--avion-dorado` (app/globals.css), que vale
// `--db-brand` sobre una superficie y `--db-rail-indicator` dentro del aviso
// oscuro.

import type { SVGProps } from "react";

/** El avión visto desde arriba, con la nariz hacia +x, centrado en 0,0 (22 × 18). */
export const SILUETA_DEL_AVION =
  "M11 0L4 -1.6L-1 -9L-3.6 -9L-.6 -1.6L-7 -1.6L-9.4 -4.6L-11 -4.6L-9.6 0L-11 4.6L-9.4 4.6L-7 1.6L-.6 1.6L-3.6 9L-1 9L4 1.6Z";

export function Avion(props: SVGProps<SVGPathElement>) {
  return <path d={SILUETA_DEL_AVION} {...props} />;
}

/** El rombo del logo, que marca el destino: `alto` es la mitad de su altura. */
export function Rombo({
  x,
  y,
  alto,
  ...props
}: { x: number; y: number; alto: number } & SVGProps<SVGPolygonElement>) {
  const ancho = +(alto * 0.72).toFixed(2);
  return (
    <polygon
      points={`${x},${y - alto} ${x + ancho},${y} ${x},${y + alto} ${x - ancho},${y}`}
      {...props}
    />
  );
}
