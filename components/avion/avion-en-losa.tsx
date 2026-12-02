// «Mis vuelos» sin viajes por delante: el vacío común de la familia
// (`.db-empty` de @daybook/design/estados.css) con el avión estacionado sobre
// la pista, sin ruta. El dibujo es decorativo; el título y la frase dicen lo
// que pasa. El mismo dibujo va en el vacío de Viajes (components/avion/vacios.tsx).

import { DibujoAvionEnLosa } from "./vacios";

export default function AvionEnLosa() {
  return (
    <div className="db-empty rounded-lg border border-line bg-surface" data-mis-vuelos-vacio>
      <DibujoAvionEnLosa />
      <p className="db-empty__title">Sin vuelos programados</p>
      <p className="db-empty__text">Cuando coordinación emita tu pasaje, aparece aquí.</p>
    </div>
  );
}
