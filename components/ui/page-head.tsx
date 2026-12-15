"use client";

// El encabezado de cada pantalla: la línea del rumbo, el titulo y el boton de crear.
//
// El "kicker" que habia arriba del titulo ya no se dibuja. No es un cambio de
// diseno: estaba con display:none desde que compactamos el encabezado, o sea
// que no lo veia nadie ni lo leia un lector de pantalla. Se saca el markup
// muerto en vez de traducirlo escondido.
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "../../app/store";
import { localDate } from "@/lib/format";
import { RUMBO_DE_LA_OBRA, fechaDelEncabezado } from "@/lib/carta-adentro";

// Sin bajada: la pantalla se explica sola y un subtítulo descriptivo solo
// repetía lo que se ve debajo.
const TITULOS: Record<string, string> = {
  Agenda: "Agenda de viajes",
  Personas: "Personas del proyecto",
  Costos: "Costos de la obra",
  Actividad: "Actividad reciente",
  WhatsApp: "WhatsApp de los trabajadores",
  Accesos: "Accesos",
  Viajes: "Viajes y solicitudes",
  Configuración: "Configuración",
};

// Las pantallas donde no se crea nada desde el encabezado.
const SIN_BOTON = new Set(["Costos", "Accesos", "Actividad", "WhatsApp", "Configuración"]);

/**
 * Con `cargando` (la primera carga, mientras se comprueba el acceso) el botón
 * de crear es su silueta: todavía no se sabe si hay personas ni si hay acceso,
 * y el encabezado mide lo mismo que cuando llega.
 */
export default function PageHead({ cargando = false }: { cargando?: boolean }) {
  const { view, openPerson, openTrip } = useApp();
  const titulo = TITULOS[view] ?? TITULOS.Viajes;

  return (
    <header className="mb-4">
      <Rumbo />
      <div className="flex items-center justify-between gap-7 max-[760px]:gap-3">
        <h1 className="min-w-0 text-[clamp(22px,1.9vw,27px)] leading-[1.15] font-semibold tracking-[-0.035em] text-foreground">
          {titulo}
        </h1>
        {!SIN_BOTON.has(view) && cargando && (
          <span aria-hidden="true" className="db-skeleton db-skeleton--control w-[150px] shrink-0 max-[430px]:w-[118px]" />
        )}
        {!SIN_BOTON.has(view) && !cargando && (
          <Button
            type="button"
            variant="primary"
            className="shrink-0 max-[430px]:px-3 max-[430px]:text-caption max-[430px]:[&_svg]:hidden"
            onClick={() => (view === "Personas" ? openPerson() : openTrip(null))}
          >
            <Plus size={18} />
            {view === "Personas" ? "Nueva persona" : "Nuevo viaje"}
          </Button>
        )}
      </div>
    </header>
  );
}

/**
 * La línea fina sobre el título: el código de la obra con su latitud, una
 * línea punteada que termina en el rombo dorado y la fecha de hoy, como en la
 * carta de vuelo de la entrada. Quieta y decorativa: la fecha ya está en la
 * Agenda y el lector de pantalla no la necesita antes de cada título. En una
 * pantalla muy angosta (bajo 320 px), donde no cabe, queda solo el código.
 */
function Rumbo() {
  // Se calcula en cada dibujo, que ocurre al menos con cada recarga de datos
  // (cada minuto): pasada la medianoche cambia sola.
  const hoy = fechaDelEncabezado(localDate());
  return (
    <p
      aria-hidden="true"
      data-rumbo
      className="avion-en-ruta mb-1.5 flex max-w-[460px] items-center gap-2.5 font-mono text-overline leading-none tracking-[0.04em] whitespace-nowrap text-muted"
    >
      <span className="flex-none">{RUMBO_DE_LA_OBRA}</span>
      <span className="flex min-w-8 flex-1 items-center gap-1">
        <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,var(--db-border-strong)_0_3px,transparent_3px_7px)]" />
        <svg className="h-2.5 w-2 flex-none" viewBox="0 0 8 10" focusable="false">
          <path d="M4 .5 7.5 5 4 9.5 .5 5Z" className="fill-[var(--avion-dorado)]" />
        </svg>
      </span>
      <span className="flex-none max-[319px]:hidden" suppressHydrationWarning>
        {hoy}
      </span>
    </p>
  );
}
