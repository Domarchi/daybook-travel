// El fondo de la entrada: las rutas de la obra en puntos tenues, con Copiapó
// marcado por el rombo. Decorativo (aria-hidden, sin eventos) y detrás de la
// tarjeta, que no cambia. Todo el mapa va en el margen derecho, al lado de la
// tarjeta centrada; bajo 1100 px ese margen no alcanza y no se dibuja. Queda
// fijo a la ventana para que SCL no se pierda bajo el pliegue.
//
// Las coordenadas están en píxeles de una pantalla de 1440 × 900 y el dibujo
// recorta por los bordes (slice): así los trazos y las letras mantienen su
// tamaño en vez de agrandarse con la ventana.

import { Rombo } from "./avion";

const AEROPUERTOS = [
  { codigo: "SCL", x: 1170, y: 760, texto: { x: 1184, y: 765, anchor: "start" } },
  { codigo: "CJC", x: 1200, y: 130, texto: { x: 1214, y: 135, anchor: "start" } },
  { codigo: "ANF", x: 1040, y: 170, texto: { x: 1026, y: 175, anchor: "end" } },
] as const;

const COPIAPO = { codigo: "CPO", x: 1090, y: 430, texto: { x: 1106, y: 435 } };

const RUTAS = [
  "M1170 760 Q1250 590 1090 430",
  "M1090 430 Q1010 300 1040 170",
  "M1090 430 Q1210 290 1200 130",
  "M1170 760 Q1340 440 1200 130",
];

export default function MapaDeRutas() {
  return (
    <svg
      className="avion-en-ruta pointer-events-none fixed inset-0 z-0 size-full max-[1099px]:hidden"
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
