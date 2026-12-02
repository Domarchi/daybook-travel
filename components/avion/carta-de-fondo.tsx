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
// desde la cabecera sin cruzar títulos ni textos. La escala es fija
// (`ESCALA_DEL_FONDO`) y no depende del tamaño de la ventana: la carta va
// pegada arriba a la derecha (x = 100 % menos su ancho) y la rosa abajo a la
// derecha, y la rejilla se extiende fuera de la vista (overflow visible) para
// cubrir ventanas más anchas o más altas. Así las rutas quedan siempre en la
// misma franja, lejos de los textos, y los rótulos a la misma distancia del borde.

import { trazoDelArco } from "@/lib/avion-en-ruta";
import {
  aeropuertosDelFondo,
  ESCALA_DEL_FONDO,
  meridianosDelFondo,
  paralelosDelFondo,
  rutasDelFondo,
  SUBIDA_DE_LA_CARTA,
  VISTA_DEL_FONDO,
  X_DE_LA_REJILLA,
} from "@/lib/carta-de-fondo";
import { ALTO_DE_LA_CARTA, ANCHO_DE_LA_CARTA } from "@/lib/carta-de-vuelo";
import { Rombo } from "./avion";
import RosaDeLosVientos, { CENTRO_DE_LA_ROSA } from "./rosa-de-los-vientos";

/** La rosa va en la carta de la entrada sin subir, pegada abajo a la derecha. */
const VISTA_DE_LA_ROSA = `0 0 ${ANCHO_DE_LA_CARTA} ${ALTO_DE_LA_CARTA}`;
const MERIDIANOS = meridianosDelFondo();
const PARALELOS = paralelosDelFondo();
/** Hasta dónde bajan los meridianos: el último paralelo. */
const Y_MAS_BAJA = PARALELOS.at(-1)?.y ?? SUBIDA_DE_LA_CARTA + ALTO_DE_LA_CARTA;
/** El tamaño de la carta en la pantalla, en píxeles. */
const ANCHO = ANCHO_DE_LA_CARTA * ESCALA_DEL_FONDO;
const ALTO = ALTO_DE_LA_CARTA * ESCALA_DEL_FONDO;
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
      {/* Pegada arriba a la derecha: x = 100 % y la corre su propio ancho. */}
      <g transform={`translate(${-ANCHO} 0)`}>
        <svg x="100%" y={0} width={ANCHO} height={ALTO} viewBox={VISTA_DEL_FONDO} overflow="visible">
          {MERIDIANOS.map((x) => (
            <line key={x} className="carta-fondo-linea" x1={x} x2={x} y1={SUBIDA_DE_LA_CARTA} y2={Y_MAS_BAJA} />
          ))}
          {PARALELOS.map(({ grados, y, soloAncho: omitir }) => (
            <line
              key={grados}
              className="carta-fondo-linea"
              x1={X_DE_LA_REJILLA}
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
      </g>
      {/* La rosa, pegada abajo a la derecha con la misma escala. */}
      <g transform={`translate(${-ANCHO} ${-ALTO})`} data-solo-ancho="">
        <svg x="100%" y="100%" width={ANCHO} height={ALTO} viewBox={VISTA_DE_LA_ROSA} overflow="visible">
          <RosaDeLosVientos enElFondo transform={ROSA} />
        </svg>
      </g>
    </svg>
  );
}
