// El fondo de las pantallas de la coordinación: la carta de vuelo de la
// entrada, quieta y mucho más tenue, para que el lienzo no quede plano. La
// rejilla de paralelos y meridianos con algunas latitudes en el borde derecho,
// dos rutas punteadas que salen de Copiapó, la rosa de los vientos chica abajo
// a la derecha y un brillo dorado arriba a la derecha.
//
// Es una sola capa fija detrás del área de trabajo (no del riel), decorativa
// (aria-hidden, sin eventos) y sin movimiento: se dibuja una vez y el servidor
// la trae igual. Tarjetas, tablas y diálogos tienen su superficie opaca, así
// que la carta solo asoma en los huecos y los márgenes. Se desvanece hacia
// abajo a la izquierda, donde están las tablas y los formularios, y no se
// imprime. Colores, máscara y lo que se omite en el teléfono: `.carta-de-fondo`
// en app/globals.css.
//
// Las coordenadas son las de la carta de la entrada (1440 × 900, ver
// lib/carta-de-vuelo.ts), subida 280 px (`VISTA_DEL_FONDO`): Copiapó queda en
// la franja del título, a la derecha del rumbo, y las rutas bajan hasta ahí
// desde la cabecera sin cruzar títulos ni textos. El dibujo recorta por los
// bordes (slice), así que trazos y letras mantienen su tamaño. La carta va
// pegada arriba a la derecha y la rosa abajo a la derecha, con la misma
// escala: es la técnica de components/avion/mapa-de-rutas.tsx.

import { trazoDelArco } from "@/lib/avion-en-ruta";
import {
  aeropuertosDelFondo,
  FONDO_DE_LA_VISTA,
  paralelosDelFondo,
  rutasDelFondo,
  SUBIDA_DE_LA_CARTA,
  VISTA_DEL_FONDO,
} from "@/lib/carta-de-fondo";
import { ALTO_DE_LA_CARTA, ANCHO_DE_LA_CARTA, meridianos } from "@/lib/carta-de-vuelo";
import { Rombo } from "./avion";
import RosaDeLosVientos, { CENTRO_DE_LA_ROSA } from "./rosa-de-los-vientos";

/** La rosa va en la carta de la entrada sin subir, pegada abajo a la derecha. */
const VISTA_DE_LA_ROSA = `0 0 ${ANCHO_DE_LA_CARTA} ${ALTO_DE_LA_CARTA}`;
const MERIDIANOS = meridianos();
const PARALELOS = paralelosDelFondo();
const RUTAS = rutasDelFondo();
const AEROPUERTOS = aeropuertosDelFondo(RUTAS);

/**
 * Los rótulos de latitud van de canto (girados, leyendo hacia arriba) y suben
 * desde su paralelo, cerca del borde derecho: así caben en el margen de la
 * derecha (32 px más la barra de desplazamiento) y no quedan a medio tapar por
 * una tarjeta ni encima de un texto. En el teléfono, donde el margen es de
 * 16 px, se corren hacia el borde (`.carta-fondo-rotulos`).
 */
const X_DE_LOS_ROTULOS = ANCHO_DE_LA_CARTA - 17;

/**
 * La rosa, a un 60 % de su tamaño, con el centro a 110 px del borde derecho y
 * 140 del de abajo: queda sobre el botón de Bita, que vive en esa esquina.
 */
const ESCALA_DE_LA_ROSA = 0.6;
const ROSA = `translate(${ANCHO_DE_LA_CARTA - 110} ${ALTO_DE_LA_CARTA - 140}) scale(${ESCALA_DE_LA_ROSA}) translate(${-CENTRO_DE_LA_ROSA.x} ${-CENTRO_DE_LA_ROSA.y})`;

/** Lo que en el teléfono no se dibuja (ver `.carta-de-fondo [data-solo-ancho]`). */
const soloAncho = (omitir: boolean) => (omitir ? { "data-solo-ancho": "" } : {});

export default function CartaDeFondo() {
  return (
    <svg className="carta-de-fondo" aria-hidden="true" focusable="false" data-carta-de-fondo>
      <svg viewBox={VISTA_DEL_FONDO} preserveAspectRatio="xMaxYMin slice" width="100%" height="100%">
        {MERIDIANOS.map((x) => (
          <line key={x} className="carta-fondo-linea" x1={x} x2={x} y1={SUBIDA_DE_LA_CARTA} y2={FONDO_DE_LA_VISTA} />
        ))}
        {PARALELOS.map(({ grados, y, soloAncho: omitir }) => (
          <line
            key={grados}
            className="carta-fondo-linea"
            x1={0}
            x2={ANCHO_DE_LA_CARTA}
            y1={y}
            y2={y}
            {...soloAncho(omitir)}
          />
        ))}
        <g className="carta-fondo-rotulos">
          {PARALELOS.map(({ grados, y, rotulo }) =>
            rotulo ? (
              <text
                key={grados}
                className="carta-fondo-rotulo"
                transform={`translate(${X_DE_LOS_ROTULOS} ${y - 6}) rotate(-90)`}
                dominantBaseline="central"
              >
                {rotulo}
              </text>
            ) : null,
          )}
        </g>
        {/* Las rutas solo en pantallas anchas: en el teléfono cruzaban el título. */}
        <g className="carta-fondo-rutas" data-solo-ancho="">
          {RUTAS.map(({ vuelo, arco }) => (
            <path key={`${vuelo.origen}-${vuelo.destino}`} className="carta-fondo-ruta" d={trazoDelArco(arco)} />
          ))}
          {AEROPUERTOS.map(({ codigo, x, y, esLaObra }) =>
            esLaObra ? (
              <Rombo key={codigo} x={x} y={y} alto={7} className="carta-fondo-obra" />
            ) : (
              <circle key={codigo} className="carta-fondo-aeropuerto" cx={x} cy={y} r={3} />
            ),
          )}
        </g>
      </svg>
      <svg viewBox={VISTA_DE_LA_ROSA} preserveAspectRatio="xMaxYMax slice" width="100%" height="100%" data-solo-ancho="">
        <RosaDeLosVientos enElFondo transform={ROSA} />
      </svg>
    </svg>
  );
}
