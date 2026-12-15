"use client";

// La bandeja de WhatsApp: lo que los trabajadores avisaron por el bot (no
// viajo, otra fecha, datos del pasaje, otro problema) y espera revisión.
//
// La ven todos los miembros; aplicar, marcar resuelta o descartar es de un
// administrador (decisión del dueño, diciembre de 2026; la base lo exige en
// `wa_resolve_report`). Aplicar edita el viaje con el motivo «Según WhatsApp del
// trabajador: …» (lib/bandeja.ts, app/estado/use-acciones-whatsapp.ts).
//
// Los datos llegan con la carga de siempre (use-datos), así que la cifra de la
// barra lateral y esta lista son la misma.
import { useMemo, useState } from "react";
import { ArrowRight, FileText, Image as ImageIcon, MessageCircle } from "lucide-react";
import EmptyState from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { ETIQUETA_DE_TIPO, lineasDePropuesta, ordenarNovedades, type Novedad } from "../lib/bandeja";
import { formatDate, formatDateTime } from "../lib/format";
import { useApp } from "../app/store";

const TONO_DE_TIPO: Record<Novedad["kind"], string> = {
  no_viajo: "border-danger-line bg-danger-soft text-danger",
  otra_fecha: "border-line bg-surface-soft text-warning",
  datos_pasaje: "border-info-line bg-info-soft text-info",
  problema: "border-line bg-surface-soft text-foreground-soft",
};

function TarjetaDeNovedad({ novedad }: { novedad: Novedad }) {
  const { people, trips, openTrip, aplicarNovedad, resolverNovedad, verMedio, puedeResolver, busy } = useApp();
  const [descartando, setDescartando] = useState(false);
  const [nota, setNota] = useState("");
  const persona = people.find((p) => p.id === novedad.person_id);
  const viaje = trips.find((t) => t.id === novedad.trip_id);
  const lineas = lineasDePropuesta(novedad, viaje);
  const pendiente = novedad.status === "pendiente";
  const idNota = `nota-${novedad.id}`;

  return (
    <li className="grid gap-3 border-b border-line px-4 py-4 last:border-b-0" data-novedad={novedad.kind}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <strong className="text-foreground">{persona?.name ?? "Persona"}</strong>
        <span className={cn("rounded-full border px-2 text-overline font-bold leading-[20px]", TONO_DE_TIPO[novedad.kind])}>
          {ETIQUETA_DE_TIPO[novedad.kind]}
        </span>
        <small className="text-muted">{formatDateTime(novedad.created_at)}</small>
        {!pendiente && (
          <StatusPill status={novedad.status === "aplicada" ? "Completado" : "Anulado"} className="ml-auto">
            {novedad.status === "aplicada" ? "Resuelta" : "Descartada"}
          </StatusPill>
        )}
      </div>

      {viaje ? (
        <p className="text-meta text-foreground-soft">
          {viaje.direction === "SUBIDA" ? "Subida" : "Bajada"} del {formatDate(viaje.date)} · {viaje.origin} → {viaje.destination} ·{" "}
          {viaje.status}
          {viaje.pnr ? ` · ${viaje.pnr}` : ""}
        </p>
      ) : (
        <p className="text-meta text-muted">Sin viaje identificado.</p>
      )}

      {novedad.text && (
        <blockquote className="border-l-2 border-line-strong pl-3 text-meta whitespace-pre-wrap text-foreground">
          {novedad.text}
        </blockquote>
      )}

      {novedad.proposal.resumen && <p className="text-caption text-muted">{novedad.proposal.resumen}</p>}

      {pendiente && lineas.length > 0 && (
        <ul className="grid gap-[2px] text-caption text-foreground-soft" aria-label="Cambio propuesto">
          {lineas.map((linea) => (
            <li key={linea.campo} className="flex flex-wrap items-center gap-x-[6px]">
              <span className="font-semibold text-foreground">{linea.campo}:</span>
              <span className={linea.antes === "—" ? "text-muted" : "line-through decoration-muted"}>{linea.antes}</span>
              <ArrowRight size={12} aria-label="pasa a" className="text-muted" />
              <span>{linea.despues}</span>
            </li>
          ))}
        </ul>
      )}

      {novedad.media.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {novedad.media.map((medio) => (
            <Button key={medio.id} type="button" className="px-[10px]" onClick={() => void verMedio(medio)}>
              {medio.tipo === "imagen" ? <ImageIcon size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
              {medio.tipo === "imagen" ? "Ver foto" : `Ver ${medio.nombre || "PDF"}`}
            </Button>
          ))}
        </div>
      )}

      {!pendiente && novedad.resolution_note && (
        <p className="text-caption text-muted">
          {novedad.reviewed_at ? `${formatDateTime(novedad.reviewed_at)} · ` : ""}
          {novedad.resolution_note}
        </p>
      )}

      {pendiente &&
        (puedeResolver ? (
          descartando ? (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(evento) => {
                evento.preventDefault();
                void resolverNovedad(novedad, "descartada", nota);
              }}
            >
              <label className="grid min-w-[240px] flex-1 gap-1 text-caption font-semibold text-foreground-soft" htmlFor={idNota}>
                Por qué se descarta
                <Input id={idNota} value={nota} onChange={(e) => setNota(e.target.value)} autoFocus maxLength={500} />
              </label>
              <Button type="submit" variant="danger" disabled={busy || nota.trim().length < 3}>
                Descartar
              </Button>
              <Button type="button" onClick={() => setDescartando(false)}>
                Cancelar
              </Button>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {lineas.length > 0 && (
                <Button type="button" variant="primary" disabled={busy} onClick={() => void aplicarNovedad(novedad)}>
                  Aplicar al viaje
                </Button>
              )}
              {viaje && (
                <Button type="button" onClick={() => openTrip(viaje)}>
                  Abrir viaje
                </Button>
              )}
              <Button type="button" disabled={busy} onClick={() => void resolverNovedad(novedad, "aplicada", "")}>
                Marcar resuelta
              </Button>
              <Button type="button" onClick={() => setDescartando(true)}>
                Descartar…
              </Button>
            </div>
          )
        ) : (
          <p className="text-caption text-muted">Solo un administrador resuelve las novedades.</p>
        ))}
    </li>
  );
}

export default function WhatsappView() {
  const { bandeja, confirmaciones, trips } = useApp();
  const [verResueltas, setVerResueltas] = useState(false);
  const { pendientes, resueltas } = useMemo(() => ordenarNovedades(bandeja), [bandeja]);
  const confirmadosProximos = useMemo(() => {
    const ids = new Set(confirmaciones.map((c) => c.trip_id));
    return trips.filter((t) => ids.has(t.id) && t.status !== "Anulado").length;
  }, [confirmaciones, trips]);

  return (
    <section aria-label="WhatsApp de los trabajadores" className="grid gap-5">
      <p className="text-meta text-foreground-soft">
        Lo que los trabajadores avisan por WhatsApp. «Confirmo» se registra solo en el viaje
        {confirmadosProximos > 0 ? ` (${confirmadosProximos} ${confirmadosProximos === 1 ? "viaje confirmado" : "viajes confirmados"})` : ""};
        lo demás espera aquí a que alguien lo revise.
      </p>

      <div>
        <h2 className="mb-2 text-caption font-extrabold tracking-[0.05em] text-muted uppercase">
          Pendientes{pendientes.length ? ` (${pendientes.length})` : ""}
        </h2>
        {pendientes.length ? (
          <ol className="overflow-hidden rounded-lg border border-line bg-surface">
            {pendientes.map((novedad) => (
              <TarjetaDeNovedad key={novedad.id} novedad={novedad} />
            ))}
          </ol>
        ) : (
          <EmptyState
            icon={<MessageCircle />}
            title="Sin novedades pendientes"
            description="Cuando un trabajador avise un cambio o mande su pasaje por WhatsApp, aparece aquí."
          />
        )}
      </div>

      {resueltas.length > 0 && (
        <div>
          <Button type="button" aria-expanded={verResueltas} onClick={() => setVerResueltas((v) => !v)}>
            {verResueltas ? "Ocultar resueltas" : `Ver resueltas (${resueltas.length})`}
          </Button>
          {verResueltas && (
            <ol className="mt-3 overflow-hidden rounded-lg border border-line bg-surface">
              {resueltas.slice(0, 50).map((novedad) => (
                <TarjetaDeNovedad key={novedad.id} novedad={novedad} />
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
