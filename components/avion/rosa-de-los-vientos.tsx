// La rosa de los vientos de la carta de vuelo, en el margen izquierdo de la
// entrada: marcas cada 15°, la aguja dorada al norte, las coordenadas del
// aeropuerto de Copiapó y una escala gráfica en kilómetros, medida con la
// misma escala de latitud que los paralelos (lib/carta-de-vuelo.ts).
//
// Es quieta. Aparece con un fundido al cargar (`.carta-aparece`), salvo con
// «reducir movimiento». Se esconde en ventanas angostas para su alto, donde
// tocaría la tarjeta (`.carta-rosa` en app/globals.css).
//
// Con `enElFondo` es la de la carta detrás de las pantallas
// (components/avion/carta-de-fondo.tsx): solo el círculo, las marcas, la aguja
// y la N, sin fundido ni coordenadas ni escala. Los colores los pone ahí
// `.carta-de-fondo`.

import type { CSSProperties, SVGProps } from "react";
import { marcasDeLaRosa, pixelesDeKm } from "@/lib/carta-de-vuelo";

const X = 250;
const Y = 600;
const RADIO = 64;
const MARCAS = marcasDeLaRosa();
const UN_DECIMAL = (n: number) => Math.round(n * 10) / 10;

/** El centro de la rosa en la carta de 1440 × 900 y su radio exterior. */
export const CENTRO_DE_LA_ROSA = { x: X, y: Y, radio: RADIO };

/** La escala gráfica: 0, 100 y 200 km, centrada bajo la rosa. */
const CIEN_KM = UN_DECIMAL(pixelesDeKm(100));
const INICIO_DE_LA_ESCALA = UN_DECIMAL(X - CIEN_KM);
const Y_DE_LA_ESCALA = Y + 128;

export default function RosaDeLosVientos({ enElFondo = false, ...props }: { enElFondo?: boolean } & SVGProps<SVGGElement>) {
  return (
    <g
      className={enElFondo ? "carta-fondo-rosa" : "carta-rosa carta-aparece"}
      style={enElFondo ? undefined : ({ "--retardo": "0.4s" } as CSSProperties)}
      {...props}
    >
      <circle className="carta-rosa-linea" cx={X} cy={Y} r={RADIO} />
      <circle className="carta-rosa-linea" cx={X} cy={Y} r={44} strokeDasharray="2 4" />
      {MARCAS.map(({ angulo, interior }) => {
        const radianes = (angulo * Math.PI) / 180;
        const seno = Math.sin(radianes);
        const coseno = Math.cos(radianes);
        return (
          <line
            key={angulo}
            className="carta-rosa-linea"
            x1={UN_DECIMAL(X + seno * interior)}
            y1={UN_DECIMAL(Y - coseno * interior)}
            x2={UN_DECIMAL(X + seno * RADIO)}
            y2={UN_DECIMAL(Y - coseno * RADIO)}
          />
        );
      })}
      <path className="carta-aguja-norte" d={`M${X} ${Y - 40}l6 40-6 6-6-6z`} />
      <path className="carta-aguja-sur" d={`M${X} ${Y + 40}l6-40-6-6-6 6z`} />
      <text className="carta-rosa-texto" x={X} y={Y - 74} textAnchor="middle">
        N
      </text>
      {!enElFondo && <Coordenadas />}
    </g>
  );
}

/** Las coordenadas del aeropuerto de Copiapó y la escala gráfica, bajo la rosa. */
function Coordenadas() {
  return (
    <>
      <text className="carta-rosa-texto" x={X} y={Y + 96} textAnchor="middle">
        CPO · 27°16′ S · 70°47′ O
      </text>
      <line
        className="carta-rosa-linea"
        x1={INICIO_DE_LA_ESCALA}
        x2={UN_DECIMAL(INICIO_DE_LA_ESCALA + 2 * CIEN_KM)}
        y1={Y_DE_LA_ESCALA}
        y2={Y_DE_LA_ESCALA}
      />
      {[0, 100, 200].map((km) => {
        const x = UN_DECIMAL(INICIO_DE_LA_ESCALA + (km / 100) * CIEN_KM);
        return (
          <g key={km}>
            <line className="carta-rosa-linea" x1={x} x2={x} y1={Y_DE_LA_ESCALA - 5} y2={Y_DE_LA_ESCALA + 5} />
            <text className="carta-rosa-texto" x={x} y={Y_DE_LA_ESCALA + 20} textAnchor="middle">
              {km === 200 ? "200 km" : km}
            </text>
          </g>
        );
      })}
    </>
  );
}
