// La cabecera de la tarjeta del próximo vuelo en «Mis vuelos»: el mismo arco del
// aviso de «Viaje guardado», quieto. El avión espera en el origen antes del día
// del vuelo, va a mitad del arco el día del vuelo y queda en el destino cuando
// ya llegó (`avanceDelVuelo` en lib/avion-en-ruta.ts). La estela dorada marca lo
// recorrido.
//
// No se anima: es una pose que sale de la fecha y del estado, y no cambia
// mientras se mira. Es decorativo: la tarjeta dice la ruta y la fecha en texto.

import { poseDelAvion, puntoDelArco, trazoDelArco, type Arco, type RutaConCodigos } from "@/lib/avion-en-ruta";
import { Avion, Rombo } from "./avion";

const ARCO: Arco = { desde: { x: 28, y: 50 }, control: { x: 130, y: -6 }, hasta: { x: 232, y: 50 } };
const TRAZO = trazoDelArco(ARCO);

export default function ArcoDelVuelo({ ruta, avance }: { ruta: RutaConCodigos; avance: number }) {
  return (
    <svg
      className="avion-en-ruta mx-auto block h-auto w-full max-w-[340px]"
      viewBox="0 0 260 78"
      aria-hidden="true"
      focusable="false"
      data-avance={avance}
    >
      <path d={TRAZO} className="ruta-punteada stroke-[var(--db-border)]" />
      <path
        d={TRAZO}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1 - avance}
        className="ruta-hecha"
      />
      <Rombo x={ARCO.hasta.x} y={ARCO.hasta.y} alto={6} className="fill-[var(--avion-dorado)]" />
      <g transform={poseDelAvion(puntoDelArco(ARCO, avance))}>
        <Avion className="fill-[var(--db-text-soft)]" />
      </g>
      <text x={ARCO.desde.x} y={72} textAnchor="middle" className="avion-codigo fill-[var(--db-text)] text-[11px]">
        {ruta.origen}
      </text>
      <text x={ARCO.hasta.x} y={72} textAnchor="middle" className="avion-codigo fill-[var(--db-text)] text-[11px]">
        {ruta.destino}
      </text>
    </svg>
  );
}
