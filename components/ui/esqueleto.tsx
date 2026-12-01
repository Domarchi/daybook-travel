"use client";

// La carga con la forma del contenido (Fase 5c del estándar Daybook). El dibujo
// es `.db-skeleton` de `@daybook/design/estados.css`, el mismo de Parte Diario y
// Ticket. El contenedor es `role="status"` y lleva «Cargando X…» oculto a la
// vista: el lector de pantalla lo sigue anunciando. El «…» visible queda solo en
// los botones.
import type { CSSProperties, ReactNode } from "react";

// Fijos y no al azar: el servidor y el cliente tienen que dibujar lo mismo.
const ANCHOS = ["72%", "48%", "86%", "60%", "40%", "78%"];

function RegionDeCarga({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="db-skeleton-region" role="status" aria-live="polite" aria-busy="true">
      <span className="db-visually-hidden">{etiqueta}</span>
      {children}
    </div>
  );
}

/** Las filas de una tabla que todavía no llegó. */
export function EsqueletoDeTabla({
  etiqueta,
  filas = 4,
  columnas = 4,
}: {
  etiqueta: string;
  filas?: number;
  columnas?: number;
}) {
  return (
    <RegionDeCarga etiqueta={etiqueta}>
      {Array.from({ length: filas }, (_, fila) => (
        <div
          className="db-skeleton-row"
          key={fila}
          style={{ "--db-skeleton-columns": columnas } as CSSProperties}
        >
          {Array.from({ length: columnas }, (_, columna) => (
            <span
              key={columna}
              className="db-skeleton db-skeleton--text"
              style={{ width: ANCHOS[(fila + columna) % ANCHOS.length] }}
            />
          ))}
        </div>
      ))}
    </RegionDeCarga>
  );
}

/** Tarjetas de una lista: un título y una o dos líneas. */
export function EsqueletoDeLista({
  etiqueta,
  filas = 3,
  lineas = 2,
}: {
  etiqueta: string;
  filas?: number;
  lineas?: number;
}) {
  return (
    <RegionDeCarga etiqueta={etiqueta}>
      {Array.from({ length: filas }, (_, fila) => (
        <div className="db-skeleton-card" key={fila}>
          <span
            className="db-skeleton db-skeleton--title"
            style={{ width: ANCHOS[fila % ANCHOS.length] }}
          />
          {Array.from({ length: lineas }, (_, linea) => (
            <span
              key={linea}
              className="db-skeleton db-skeleton--text"
              style={{ width: ANCHOS[(fila + linea + 2) % ANCHOS.length] }}
            />
          ))}
        </div>
      ))}
    </RegionDeCarga>
  );
}

// ── Las tres pantallas que cargan con el acceso ─────────────────────────────
// Agenda, Personas y Viajes llegan juntas con la primera carga (use-datos). En
// vez de «Comprobando tu acceso…» dibujan su silueta: los controles de arriba y
// las filas o tarjetas de abajo, con los mismos anchos y columnas que la
// pantalla real, para que nada salte cuando llegan los datos.
//
// Ojo: el CSS de estados.css viene sin capa y le gana a las utilidades de
// Tailwind en lo que fija (`display` y el radio de `.db-skeleton`, el alto y el
// relleno de `.db-skeleton-row`, el espacio de `.db-skeleton-card`). Por eso lo
// que se esconde en el teléfono se esconde en el contenedor, el radio de la
// pastilla va en `style` y las filas de Viajes son una grilla propia.

const CONTROL = "db-skeleton db-skeleton--control";

/** El buscador y dos filtros; en el teléfono, solo el buscador y un botón. */
function BarraDeControles() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={CONTROL + " min-w-[min(100%,240px)] flex-[1_1_240px]"} />
      <span className="contents max-[760px]:hidden">
        <span className={CONTROL + " w-[155px]"} />
        <span className={CONTROL + " w-[150px]"} />
      </span>
      <span className={CONTROL + " w-[104px]"} />
    </div>
  );
}

/** Viajes: la barra de búsqueda y filtros, y la tabla. */
export function EsqueletoDeViajes() {
  return (
    <RegionDeCarga etiqueta="Cargando viajes…">
      <BarraDeControles />
      <div className="overflow-hidden rounded-md border border-line bg-surface">
        {Array.from({ length: 6 }, (_, fila) => (
          // Seis columnas como la tabla; en el teléfono la tabla es de
          // tarjetas, y las mismas celdas se acomodan de a dos.
          <div
            key={fila}
            className="grid min-h-16 grid-cols-6 items-center gap-4 border-b border-[var(--db-border-subtle)] px-4 last:border-b-0 max-[760px]:grid-cols-2 max-[760px]:gap-y-3 max-[760px]:py-4"
          >
            {Array.from({ length: 6 }, (_, columna) => (
              <span
                key={columna}
                className="db-skeleton db-skeleton--text"
                style={{ width: ANCHOS[(fila + columna) % ANCHOS.length] }}
              />
            ))}
          </div>
        ))}
      </div>
    </RegionDeCarga>
  );
}

/** Personas: la barra y la lista de fichas (número, nombre, ruta y turno). */
export function EsqueletoDePersonas() {
  return (
    <RegionDeCarga etiqueta="Cargando personas…">
      <BarraDeControles />
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        {Array.from({ length: 5 }, (_, fila) => (
          <div
            key={fila}
            className="grid min-h-[106px] grid-cols-[42px_minmax(0,1.25fr)_minmax(0,0.9fr)_minmax(0,0.55fr)] items-center gap-[18px] border-b border-line px-[18px] py-[17px] last:border-b-0 max-[1120px]:grid-cols-[36px_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.55fr)] max-[760px]:grid-cols-[28px_minmax(0,1fr)] max-[760px]:gap-3 max-[760px]:px-[14px] max-[760px]:py-[15px]"
          >
            <span className="db-skeleton db-skeleton--text w-5" />
            <span className="grid gap-2">
              <span className="db-skeleton db-skeleton--title" style={{ width: ANCHOS[fila % ANCHOS.length] }} />
              <span className="db-skeleton db-skeleton--text w-[30%]" />
            </span>
            <span className="grid gap-2 max-[760px]:col-start-2">
              <span className="db-skeleton db-skeleton--text w-[40%]" />
              <span className="db-skeleton db-skeleton--text" style={{ width: ANCHOS[(fila + 2) % ANCHOS.length] }} />
            </span>
            <span className="max-[760px]:col-start-2">
              <span className="db-skeleton h-6 w-[72px]" style={{ borderRadius: "var(--db-radius-pill)" }} />
            </span>
          </div>
        ))}
      </div>
    </RegionDeCarga>
  );
}

/** Agenda: las cuatro tarjetas de resumen y el calendario del mes. */
export function EsqueletoDeAgenda() {
  return (
    <RegionDeCarga etiqueta="Cargando agenda…">
      <div className="grid grid-cols-[1.45fr_repeat(3,1fr)] gap-[10px] max-[1120px]:grid-cols-2 max-[760px]:grid-cols-[repeat(2,minmax(0,1fr))] max-[760px]:gap-[7px]">
        {Array.from({ length: 4 }, (_, tarjeta) => (
          <div key={tarjeta} className="db-skeleton-card min-h-[104px] bg-surface">
            <span className="db-skeleton db-skeleton--text w-[55%]" />
            <span className="db-skeleton h-7 w-[38%]" />
            <span className="db-skeleton db-skeleton--text" style={{ width: ANCHOS[tarjeta % ANCHOS.length] }} />
          </div>
        ))}
      </div>
      <div className="db-skeleton-card bg-surface">
        <div className="flex items-center justify-between gap-3">
          <span className="db-skeleton db-skeleton--title w-[34%]" />
          <span className={CONTROL + " w-[132px]"} />
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 35 }, (_, dia) => (
            <span key={dia} className="db-skeleton h-16 max-[760px]:h-11" />
          ))}
        </div>
      </div>
    </RegionDeCarga>
  );
}
