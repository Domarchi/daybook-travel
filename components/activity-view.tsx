"use client";

// Actividad reciente: los últimos cambios de viajes, personas y documentos de
// todo el proyecto, agrupados por día, con quién los hizo y qué cambió.
//
// Carga sus propios datos al abrirse, como Accesos: no son parte del estado de
// todos los días y no tiene sentido traerlos al entrar. Lo que cada entrada dice
// sale de lib/actividad.ts y lib/historial.ts. Lo que otras personas cambiaron
// desde tu última visita se marca «Nuevo» (lib/novedades.ts).
//
// Con la vista abierta, cada minuto (como la recarga de datos) pregunta si
// llegó algo más nuevo que lo que muestra. Lo que llega entra arriba con la
// hora volteándose, como las paletas de un tablero de salidas
// (`.tablero-llega` en app/globals.css); lo que ya estaba al cargar no se mueve.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Clock } from "lucide-react";
import EmptyState from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { filaEnCascada, useCascadaAlLlegar } from "@/components/ui/cascada";
import { EsqueletoDeLista } from "@/components/ui/esqueleto";
import { ENTIDADES_DE_ACTIVIDAD, agruparPorDia, describir, idsDesconocidos, juntarLlegadas } from "../lib/actividad";
import { localDate } from "../lib/format";
import { esNovedad, textoDeNovedades } from "../lib/novedades";
import { db } from "../lib/supabase";
import type { HistoryItem } from "../lib/types";
import { conCorreoDelAutor } from "../app/estado/use-acciones-viajes";
import { useApp } from "../app/store";

const POR_PAGINA = 50;
/** Cada cuánto se pregunta por cambios nuevos con la vista abierta: lo mismo que la recarga de datos. */
const CADA_CUANTO_MS = 60_000;

const hora = (instante: string) =>
  new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Santiago" }).format(
    new Date(instante),
  );

/** Quién hizo el cambio. Los de la cuenta que mira dicen «Tú». */
function autorDe(item: HistoryItem, yo: string | null | undefined) {
  if (yo && item.actor === yo) return "Tú";
  if (item.actor_email) return item.actor_email;
  if (item.actor) return `Usuario ${item.actor.slice(0, 8)}`;
  return "Cambio interno";
}

export default function ActivityView() {
  const { demo, documentTypes, marcarActividadVista, openPerson, openTrip, people, reload, trips, userId, visitaAnterior } =
    useApp();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const cargar = useCallback(async (desde: number) => {
    setCargando(true);
    setError("");
    try {
      const { data, error: fallo } = await db()
        .from("history")
        .select("*")
        .in("entity", [...ENTIDADES_DE_ACTIVIDAD])
        .order("created_at", { ascending: false })
        .range(desde, desde + POR_PAGINA - 1);
      if (fallo) throw fallo;
      const pagina = await conCorreoDelAutor((data ?? []) as HistoryItem[]);
      setItems((actuales) => (desde === 0 ? pagina : [...(actuales ?? []), ...pagina]));
      setHayMas(pagina.length === POR_PAGINA);
      // Lo más reciente que se mostró queda como visto.
      if (desde === 0 && pagina[0]) marcarActividadVista(pagina[0].created_at);
    } catch {
      setError("No se pudo cargar la actividad. Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }, [marcarActividadVista]);

  useEffect(() => {
    if (!demo) void cargar(0);
  }, [demo, cargar]);

  // La primera página reemplaza al esqueleto y sus filas entran en cascada.
  const cascada = useCascadaAlLlegar(items !== null);

  // Los ids de lo que llegó con la vista abierta: solo esas filas entran animadas.
  const [llegadas, setLlegadas] = useState<ReadonlySet<number>>(() => new Set());
  const itemsActuales = useRef(items);
  itemsActuales.current = items;
  const cargandoAhora = useRef(cargando);
  cargandoAhora.current = cargando;

  useEffect(() => {
    if (demo) return;
    let vigente = true;
    const revisar = async () => {
      if (document.hidden) return;
      const actuales = itemsActuales.current;
      // Si la primera carga falló, cada minuto se vuelve a intentar: la vista
      // se repone sola cuando vuelve la conexión.
      if (!actuales) {
        if (!cargandoAhora.current) await cargar(0);
        return;
      }
      let consulta = db()
        .from("history")
        .select("*")
        .in("entity", [...ENTIDADES_DE_ACTIVIDAD])
        .order("created_at", { ascending: false })
        .limit(POR_PAGINA);
      if (actuales[0]) consulta = consulta.gt("created_at", actuales[0].created_at);
      const { data, error: fallo } = await consulta;
      if (fallo || !data?.length || !vigente) return;
      const recientes = await conCorreoDelAutor(data as HistoryItem[]);
      if (!vigente) return;
      const junto = juntarLlegadas(itemsActuales.current ?? [], recientes);
      if (!junto.llegadas.length) return;
      setItems((antes) => juntarLlegadas(antes ?? [], recientes).items);
      setLlegadas((antes) => new Set([...antes, ...junto.llegadas]));
      marcarActividadVista(junto.items[0].created_at);
    };
    const reloj = setInterval(() => void revisar().catch(() => {}), CADA_CUANTO_MS);
    return () => {
      vigente = false;
      clearInterval(reloj);
    };
  }, [demo, marcarActividadVista, cargar]);

  const mapas = useMemo(
    () => ({
      trips: new Map(trips.map((trip) => [trip.id, trip])),
      people: new Map(people.map((person) => [person.id, person])),
      tiposDeDocumento: new Map(documentTypes.map((tipo) => [tipo.id, tipo.name])),
    }),
    [trips, people, documentTypes],
  );

  // Un viaje o una persona que otra persona acaba de crear llega antes a la
  // actividad que a los datos (cada uno se pregunta cada minuto, por separado):
  // sin esto la fila decía «Persona» y no tenía «Abrir» hasta un minuto. Cada
  // id se pide una sola vez, para no recargar en bucle si algo no aparece.
  const pedidos = useRef(new Set<string>());
  const recargar = useRef(reload);
  recargar.current = reload;
  useEffect(() => {
    if (demo || !items) return;
    const faltan = idsDesconocidos(items, mapas).filter((id) => !pedidos.current.has(id));
    if (!faltan.length) return;
    for (const id of faltan) pedidos.current.add(id);
    void recargar.current();
  }, [demo, items, mapas]);

  if (demo) {
    return (
      <EmptyState
        icon={<Clock />}
        title="La demostración no guarda actividad"
        description="Entra con tu cuenta para verla."
      />
    );
  }

  if (items === null) {
    return error ? (
      <div className="grid justify-items-start gap-3">
        <p className="text-danger" role="alert">{error}</p>
        <Button type="button" onClick={() => void cargar(0)} disabled={cargando}>
          {cargando ? "Cargando…" : "Reintentar"}
        </Button>
      </div>
    ) : (
      <EsqueletoDeLista etiqueta="Cargando actividad…" filas={4} lineas={2} />
    );
  }

  if (!items.length) {
    return (
      <EmptyState icon={<Clock />} title="Sin actividad todavía" />
    );
  }

  const grupos = agruparPorDia(items, localDate());
  // El número de fila de la cascada sigue de un día al otro.
  const filaDe = new Map(items.map((item, indice) => [item.id, indice]));
  const nuevas = items.filter((item) => esNovedad(item, visitaAnterior, userId)).length;

  return (
    <section aria-label="Actividad reciente" className="grid gap-5">
      {nuevas > 0 && (
        <p className="text-meta text-foreground-soft" data-novedades-resumen>
          <strong className="text-foreground">
            {nuevas === items.length && hayMas ? `Más de ${textoDeNovedades(nuevas)}` : textoDeNovedades(nuevas)}
          </strong>{" "}
          de otras personas desde tu última visita.
        </p>
      )}
      {grupos.map((grupo) => (
        <div key={grupo.dia}>
          <h2 className="mb-2 text-caption font-extrabold tracking-[0.05em] text-muted uppercase">{grupo.nombre}</h2>
          <ol className="overflow-hidden rounded-lg border border-line bg-surface">
            {grupo.items.map((item) => {
              const e = describir(item, mapas);
              const nueva = esNovedad(item, visitaAnterior, userId);
              const enCascada = filaEnCascada(cascada, filaDe.get(item.id) ?? 0);
              const abrir = e.abre
                ? () => {
                    if (e.abre?.tipo === "viaje") {
                      const trip = trips.find((t) => t.id === e.abre!.id);
                      if (trip) openTrip(trip);
                    } else if (e.abre) {
                      const person = people.find((p) => p.id === e.abre!.id);
                      if (person) openPerson(person);
                    }
                  }
                : undefined;
              return (
                <li
                  key={e.id}
                  style={enCascada.style}
                  className={cn(
                    enCascada.className,
                    "grid grid-cols-[52px_1fr_auto] items-start gap-3 border-b border-line px-4 py-3 last:border-b-0 max-[760px]:grid-cols-[44px_1fr]",
                    llegadas.has(item.id) && "tablero-llega",
                  )}
                >
                  {/* La hora como en un tablero de salidas: mono y en el dorado de texto. */}
                  <span className="tablero-hora pt-[2px] font-mono text-caption font-semibold text-[var(--db-brand)] tabular-nums">
                    <span className="inline-block">{hora(item.created_at)}</span>
                  </span>
                  <div className="tablero-texto grid min-w-0 gap-1">
                    <p className="text-meta text-foreground-soft">
                      {nueva && (
                        <span className="mr-1.5 inline-block rounded-full border border-info-line bg-info-soft px-1.5 align-[1px] text-overline font-bold text-info leading-[16px]">
                          Nuevo
                        </span>
                      )}
                      <strong className="text-foreground">{e.titulo}</strong> · {e.sujeto}
                    </p>
                    <small className="text-muted">{autorDe(item, userId)}</small>
                    {e.cambios.length > 0 && (
                      <ul className="grid gap-[2px] text-caption text-foreground-soft">
                        {e.cambios.map((cambio) => (
                          <li key={cambio.campo} className="flex flex-wrap items-center gap-x-[6px]">
                            <span className="font-semibold text-foreground">{cambio.campo}:</span>
                            <span className={cambio.antes === "—" ? "text-muted" : "line-through decoration-muted"}>
                              {cambio.antes}
                            </span>
                            <ArrowRight size={12} aria-label="cambió a" className="text-muted" />
                            <span>{cambio.despues}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {e.nota && (
                      <p className="text-caption whitespace-pre-wrap text-muted">{e.nota}</p>
                    )}
                  </div>
                  {abrir && (
                    <Button
                      type="button"
                      className="px-[10px] max-[760px]:col-start-2 max-[760px]:w-fit"
                      onClick={abrir}
                      aria-label={`Abrir ${e.abre?.tipo === "viaje" ? "el viaje" : "la ficha"}: ${e.sujeto}`}
                    >
                      Abrir
                    </Button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
      {error && <p className="text-danger" role="alert">{error}</p>}
      {hayMas && (
        <Button type="button" className="w-fit justify-self-center" onClick={() => void cargar(items.length)} disabled={cargando}>
          {cargando ? "Cargando…" : "Ver cambios anteriores"}
        </Button>
      )}
    </section>
  );
}
