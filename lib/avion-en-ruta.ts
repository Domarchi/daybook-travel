// El avión en ruta: los dibujos de Travel que muestran de dónde a dónde va un
// viaje (el aviso de «Viaje guardado», la tarjeta del próximo vuelo en «Mis
// vuelos» y la ruta en la tabla de Viajes). Aquí vive lo que se puede probar
// sin navegador: el código de aeropuerto de cada ciudad, en qué punto del arco
// va el avión según la fecha del viaje, la curva de la animación y la
// geometría del arco. Sin React ni Supabase.

/**
 * Los aeropuertos de Chile con vuelos de línea, por la ciudad a la que sirven.
 * La base guarda ciudades («Santiago», «Copiapó»), no códigos: el código se
 * deduce aquí. Una ciudad que no está devuelve null y la pantalla muestra el
 * texto de siempre; no se adivina.
 */
const AEROPUERTOS: Record<string, string> = {
  arica: "ARI",
  iquique: "IQQ",
  calama: "CJC",
  antofagasta: "ANF",
  copiapo: "CPO",
  "la serena": "LSC",
  santiago: "SCL",
  concepcion: "CCP",
  temuco: "ZCO",
  valdivia: "ZAL",
  osorno: "ZOS",
  "puerto montt": "PMC",
  castro: "MHC",
  balmaceda: "BBA",
  "punta arenas": "PUQ",
  "puerto natales": "PNT",
  "isla de pascua": "IPC",
};

const CODIGOS = new Set(Object.values(AEROPUERTOS));

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * «Santiago» → «SCL». Acepta mayúsculas, tildes y espacios de más, y un código
 * ya escrito («SCL», «scl»). Cualquier otra cosa, null.
 */
export function codigoDeAeropuerto(ciudad: string | null | undefined): string | null {
  const limpia = normalizar(ciudad ?? "");
  if (!limpia) return null;
  const porCiudad = AEROPUERTOS[limpia];
  if (porCiudad) return porCiudad;
  const comoCodigo = limpia.toUpperCase();
  return CODIGOS.has(comoCodigo) ? comoCodigo : null;
}

export type RutaConCodigos = { origen: string; destino: string };

/** Los dos códigos, o null si falta cualquiera de los dos. */
export function rutaConCodigos(origen: string, destino: string): RutaConCodigos | null {
  const desde = codigoDeAeropuerto(origen);
  const hasta = codigoDeAeropuerto(destino);
  return desde && hasta ? { origen: desde, destino: hasta } : null;
}

/**
 * La ruta que dibuja la tarjeta «Próximo movimiento» de la Agenda: los dos
 * códigos del viaje que viene. Sin viaje, con uno que ya no vuela (anulado,
 * completado, no presentado) o sin los dos códigos, no hay arco.
 */
export function rutaDelProximoMovimiento(
  viaje: { origin: string; destination: string; status: string } | null | undefined,
): RutaConCodigos | null {
  if (!viaje || ["Anulado", "Completado", "No presentado"].includes(viaje.status)) return null;
  return rutaConCodigos(viaje.origin, viaje.destination);
}

/** Lo que dibuja el aviso de «Viaje guardado»: códigos, ciudades y la hora si la hay. */
export type RutaDelAviso = {
  codigoOrigen: string;
  codigoDestino: string;
  ciudadOrigen: string;
  ciudadDestino: string;
  /** «07:40»: la hora pedida del vuelo, que es la de salida. */
  hora: string | null;
};

/**
 * El dibujo del aviso para un viaje recién guardado. Sin códigos de aeropuerto
 * no hay dibujo (el aviso sale igual, solo con su texto); un viaje anulado
 * tampoco vuela.
 */
export function rutaDelAviso(viaje: {
  origin: string;
  destination: string;
  requested_time: string | null;
  status: string;
}): RutaDelAviso | null {
  if (viaje.status === "Anulado") return null;
  const ruta = rutaConCodigos(viaje.origin, viaje.destination);
  if (!ruta) return null;
  const hora = /^\d{2}:\d{2}/.test(viaje.requested_time ?? "") ? viaje.requested_time!.slice(0, 5) : null;
  return {
    codigoOrigen: ruta.origen,
    codigoDestino: ruta.destino,
    ciudadOrigen: viaje.origin.trim(),
    ciudadDestino: viaje.destination.trim(),
    hora,
  };
}

/**
 * Dónde va el avión en la tarjeta del próximo vuelo: 0 en el origen, 0,5 a
 * mitad del arco, 1 en el destino.
 *
 * - Antes del día del vuelo espera en el origen.
 * - El día del vuelo está a mitad de camino. No se sabe la hora de llegada,
 *   así que no se inventa un avance más fino.
 * - Volado (Completado) o con la fecha ya pasada, está en el destino.
 * - «No presentado» no voló: se queda en el origen.
 */
export function avanceDelVuelo(viaje: { fecha: string; estado: string }, hoy: string): 0 | 0.5 | 1 {
  if (viaje.estado === "No presentado") return 0;
  if (viaje.estado === "Completado" || viaje.fecha < hoy) return 1;
  if (viaje.fecha === hoy) return 0.5;
  return 0;
}

/** Ease-in-out cúbica: arranca y frena suave, como un despegue y un aterrizaje. */
export function curvaDeVuelo(u: number): number {
  const t = Math.min(1, Math.max(0, u));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** El arco punteado: una cuadrática de `desde` a `hasta` con su punto de control. */
export type Arco = {
  desde: { x: number; y: number };
  control: { x: number; y: number };
  hasta: { x: number; y: number };
};

/** El `d` del `<path>` del arco. */
export const trazoDelArco = ({ desde, control, hasta }: Arco) =>
  `M${desde.x} ${desde.y} Q${control.x} ${control.y} ${hasta.x} ${hasta.y}`;

/**
 * El punto del arco en `t` (0 a 1) y hacia dónde apunta, en grados. Es la
 * fórmula de la cuadrática, así que sirve sin navegador (el primer cuadro y
 * la tarjeta quieta). En un arco simétrico, 0, 0,5 y 1 caen justo donde caen
 * con `getPointAtLength`; la animación usa `getPointAtLength` para el resto.
 */
export function puntoDelArco({ desde, control, hasta }: Arco, t: number) {
  const u = Math.min(1, Math.max(0, t));
  const a = (1 - u) * (1 - u);
  const b = 2 * (1 - u) * u;
  const c = u * u;
  const x = a * desde.x + b * control.x + c * hasta.x;
  const y = a * desde.y + b * control.y + c * hasta.y;
  const dx = 2 * (1 - u) * (control.x - desde.x) + 2 * u * (hasta.x - control.x);
  const dy = 2 * (1 - u) * (control.y - desde.y) + 2 * u * (hasta.y - control.y);
  return { x, y, angulo: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** El `transform` que pone el avión en el punto y lo gira sobre la tangente. */
export const poseDelAvion = (punto: { x: number; y: number; angulo: number }) =>
  `translate(${punto.x.toFixed(2)} ${punto.y.toFixed(2)}) rotate(${punto.angulo.toFixed(1)})`;

/** El mismo arco recorrido al revés, para el vuelo de vuelta. */
export const invertirArco = ({ desde, control, hasta }: Arco): Arco => ({ desde: hasta, control, hasta: desde });

const MUESTRAS_DEL_ARCO = 64;
const largosPorArco = new WeakMap<Arco, number[]>();

/** El largo recorrido hasta cada una de las muestras del arco, de 0 al largo total. */
function largosDelArco(arco: Arco): number[] {
  const guardados = largosPorArco.get(arco);
  if (guardados) return guardados;
  const largos = [0];
  let anterior = puntoDelArco(arco, 0);
  for (let i = 1; i <= MUESTRAS_DEL_ARCO; i++) {
    const punto = puntoDelArco(arco, i / MUESTRAS_DEL_ARCO);
    largos.push(largos[i - 1] + Math.hypot(punto.x - anterior.x, punto.y - anterior.y));
    anterior = punto;
  }
  largosPorArco.set(arco, largos);
  return largos;
}

/**
 * El punto del arco cuando ya se recorrió `fraccion` de su largo (0 a 1), con
 * su tangente. En un arco que no es simétrico, `puntoDelArco` avanza más rápido
 * en un tramo que en otro; este va parejo, como `getPointAtLength`, y calza con
 * la punta de una estela dibujada con `pathLength={1}`. A diferencia de
 * `getPointAtLength`, sirve sin navegador: el servidor dibuja con él la pose
 * quieta.
 */
export function puntoPorLargo(arco: Arco, fraccion: number) {
  const largos = largosDelArco(arco);
  const meta = Math.min(1, Math.max(0, fraccion)) * largos[MUESTRAS_DEL_ARCO];
  let i = 1;
  while (i < MUESTRAS_DEL_ARCO && largos[i] < meta) i++;
  const tramo = largos[i] - largos[i - 1];
  const dentro = tramo > 0 ? (meta - largos[i - 1]) / tramo : 0;
  return puntoDelArco(arco, (i - 1 + dentro) / MUESTRAS_DEL_ARCO);
}
