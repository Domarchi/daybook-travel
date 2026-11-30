// «Mis vuelos» sin viajes por delante: el vacío común de la familia
// (`.db-empty` de @daybook/design/estados.css) con el avión estacionado sobre
// la pista, sin ruta. El dibujo es decorativo; el título y la frase dicen lo
// que pasa.

import { Avion } from "./avion";

export default function AvionEnLosa() {
  return (
    <div className="db-empty rounded-lg border border-line bg-surface" data-mis-vuelos-vacio>
      <svg
        className="avion-en-ruta mb-3 block"
        viewBox="0 0 120 50"
        width={108}
        height={45}
        aria-hidden="true"
        focusable="false"
      >
        <line x1={4} y1={42} x2={116} y2={42} className="avion-pista stroke-[var(--db-text-muted)]" />
        <g transform="translate(60 24) scale(1.4)">
          <Avion className="fill-[var(--db-text-soft)]" />
        </g>
      </svg>
      <p className="db-empty__title">Sin vuelos programados</p>
      <p className="db-empty__text">Cuando coordinación emita tu pasaje, aparece aquí.</p>
    </div>
  );
}
