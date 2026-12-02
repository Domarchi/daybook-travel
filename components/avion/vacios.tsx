// Los dibujos de los vacíos de la coordinación, en el lugar del ícono suelto:
// Viajes (el avión en la losa, el mismo de Mis vuelos), Personas (un
// manifiesto en blanco) y Costos (un talón de embarque sin monto). Chicos,
// decorativos y con los colores de @daybook/design; el título y la frase del
// vacío no cambian. Quietos: un vacío no tiene nada que contar en movimiento.

import type { ReactNode } from "react";
import { Avion, Rombo } from "./avion";

function Lamina({ children }: { children: ReactNode }) {
  return (
    <svg
      className="avion-en-ruta mb-3 block"
      viewBox="0 0 120 50"
      width={108}
      height={45}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** El avión estacionado sobre la pista, sin ruta. Lo usan Viajes y Mis vuelos. */
export function DibujoAvionEnLosa() {
  return (
    <Lamina>
      <line x1={4} y1={42} x2={116} y2={42} className="avion-pista stroke-[var(--db-text-muted)]" />
      <g transform="translate(60 24) scale(1.4)">
        <Avion className="fill-[var(--db-text-soft)]" />
      </g>
    </Lamina>
  );
}

/** La hoja del manifiesto con su título y tres filas sin nadie. */
export function ManifiestoEnBlanco() {
  const filas = [22, 30, 38];
  return (
    <Lamina>
      <rect x={38} y={3} width={44} height={44} rx={3} className="fill-[var(--db-surface)] stroke-[var(--db-text-muted)] [stroke-width:1.5]" />
      <line x1={45} y1={11} x2={64} y2={11} className="stroke-[var(--db-text-soft)] [stroke-width:2] [stroke-linecap:round]" />
      <Rombo x={74} y={11} alto={3.5} className="fill-[var(--avion-dorado)]" />
      {filas.map((y) => (
        <g key={y}>
          <rect x={45} y={y - 2} width={4} height={4} rx={1} className="fill-none stroke-[var(--db-border-strong)]" />
          <line
            x1={53}
            y1={y}
            x2={75}
            y2={y}
            className="stroke-[var(--db-border-strong)] [stroke-dasharray:2_3] [stroke-linecap:round]"
          />
        </g>
      ))}
    </Lamina>
  );
}

/** El talón de embarque con la ruta y la casilla del monto vacía. */
export function TalonSinMonto() {
  return (
    <Lamina>
      {/* Con las muescas de la perforación arriba y abajo. */}
      <path
        d="M24 8H70a4 4 0 0 0 8 0H96a2 2 0 0 1 2 2V40a2 2 0 0 1-2 2H78a4 4 0 0 0-8 0H24a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z"
        className="fill-[var(--db-surface)] stroke-[var(--db-text-muted)] [stroke-width:1.5] [stroke-linejoin:round]"
      />
      <line x1={74} y1={14} x2={74} y2={36} className="stroke-[var(--db-border-strong)] [stroke-dasharray:2_3]" />
      <g transform="translate(34 18) scale(0.55)">
        <Avion className="fill-[var(--db-text-soft)]" />
      </g>
      <line x1={43} y1={18} x2={64} y2={18} className="stroke-[var(--db-text-muted)] [stroke-dasharray:1_3] [stroke-linecap:round]" />
      <rect
        x={29}
        y={27}
        width={36}
        height={9}
        rx={2}
        className="fill-none stroke-[var(--db-text-muted)] [stroke-dasharray:2_2]"
      />
      <Rombo x={86} y={25} alto={5} className="fill-[var(--avion-dorado)]" />
    </Lamina>
  );
}
