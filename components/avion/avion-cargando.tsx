// La primera carga: el avión cruza una línea punteada, una y otra vez, mientras
// la aplicación decide si hay sesión abierta. Reemplaza al círculo que giraba.
// Con «reducir movimiento» queda quieto a mitad de la línea
// (`.avion-cargando` en app/globals.css).

import { Avion } from "./avion";

export default function AvionCargando() {
  return (
    <span className="avion-cargando avion-en-ruta" aria-hidden="true">
      <span className="avion-cargando-linea" />
      <span className="avion-cargando-vuelo">
        <svg width={24} height={22} viewBox="-12 -11 24 22" focusable="false">
          <Avion className="fill-[var(--db-text-soft)]" />
        </svg>
      </span>
    </span>
  );
}
