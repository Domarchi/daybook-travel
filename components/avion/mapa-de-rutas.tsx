// El fondo de la entrada: las rutas de la obra en puntos tenues, con Copiapó
// marcado por el rombo. Decorativo (aria-hidden, sin eventos) y detrás de la
// tarjeta, que no cambia. En el teléfono no se dibuja: la tarjeta ocupa el
// ancho y el mapa quedaría fuera de la pantalla.
//
// Las coordenadas están en píxeles de una pantalla de 1440 × 900 y el dibujo
// recorta por los bordes (slice): así los trazos y las letras mantienen su
// tamaño en vez de agrandarse con la ventana.

import { Rombo } from "./avion";

const AEROPUERTOS = [
  { codigo: "SCL", x: 989, y: 806, texto: { x: 1003, y: 828, anchor: "start" } },
  { codigo: "CJC", x: 1133, y: 106, texto: { x: 1147, y: 111, anchor: "start" } },
  { codigo: "ANF", x: 634, y: 144, texto: { x: 620, y: 149, anchor: "end" } },
] as const;

const COPIAPO = { codigo: "CPO", x: 1008, y: 384, texto: { x: 1024, y: 389 } };

const RUTAS = [
  "M989 806 Q1210 576 1008 384",
  "M1008 384 Q1133 240 1133 106",
  "M1008 384 Q864 211 634 144",
  "M989 806 Q384 576 634 144",
];

export default function MapaDeRutas() {
  return (
    <svg
      className="avion-en-ruta pointer-events-none absolute inset-0 z-0 size-full max-[760px]:hidden"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      data-mapa-de-rutas
    >
      <g className="opacity-50">
        {RUTAS.map((d) => (
          <path key={d} d={d} className="ruta-punteada avion-mapa-ruta stroke-[var(--db-text-muted)]" />
        ))}
        {AEROPUERTOS.map(({ codigo, x, y }) => (
          <circle key={codigo} cx={x} cy={y} r={3} className="fill-[var(--db-text-muted)]" />
        ))}
      </g>
      <Rombo x={COPIAPO.x} y={COPIAPO.y} alto={8} className="fill-[var(--avion-dorado)]" />
      <g className="avion-codigo fill-[var(--db-text-muted)] text-[13px] opacity-80">
        {AEROPUERTOS.map(({ codigo, texto }) => (
          <text key={codigo} x={texto.x} y={texto.y} textAnchor={texto.anchor}>
            {codigo}
          </text>
        ))}
        <text x={COPIAPO.texto.x} y={COPIAPO.texto.y}>
          {COPIAPO.codigo}
        </text>
      </g>
    </svg>
  );
}
