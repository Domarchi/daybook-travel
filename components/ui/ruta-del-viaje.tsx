// La ruta de un viaje en códigos de aeropuerto y en mono («SCL → CPO»), como en
// el arco de Mis vuelos. La usan la tabla de Viajes y la de Costos por ruta. El
// lector de pantalla oye las ciudades, y el puntero las muestra al pasar. Si
// falta un código, el texto de siempre.
import { rutaConCodigos } from "@/lib/avion-en-ruta";

export default function RutaDelViaje({
  origen,
  destino,
  className = "block text-muted",
}: {
  origen: string;
  destino: string;
  /** El contenedor es un `<small>`: en Viajes va bajo el nombre, en Costos es la celda entera. */
  className?: string;
}) {
  const ruta = rutaConCodigos(origen, destino);
  if (!ruta) {
    return (
      <small className={className}>
        {origen} → {destino}
      </small>
    );
  }
  return (
    <small className={className} title={`${origen} → ${destino}`} data-ruta-codigos>
      <span aria-hidden="true" className="font-mono tracking-[0.04em]">
        {ruta.origen} → {ruta.destino}
      </span>
      <span className="sr-only">
        {origen} → {destino}
      </span>
    </small>
  );
}
