"use client";

// «Códigos de Mis vuelos»: dar código a muchas personas de una vez y mandarlos
// uno por uno. La cuenta (a quiénes, a quiénes por omisión, los enlaces) está en
// lib/entrega-codigos.ts; la regla de verdad, en la base (migración 016).
//
// Cada código se genera en la base y se muestra solo mientras este diálogo está
// abierto: por eso, si quedan códigos sin marcar como enviados, cerrar pregunta
// antes. Mandarlos sigue siendo un toque de quien coordina (WhatsApp o su
// correo): la aplicación no escribe a nadie.

import { useEffect, useMemo, useState } from "react";
import { KeyRound, Mail, MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogBody, Hint, LoadingMark } from "@/components/ui/dialog-parts";
import { Checkbox } from "@/components/ui/field";
import { BotonCopiar } from "@/components/ui/copy-button";
import { useCopiar } from "@/components/ui/use-copiar";
import { db } from "@/lib/supabase";
import { formatDateTime } from "@/lib/format";
import { mensajeDeError } from "@/lib/errores";
import { formatearRut } from "@/lib/contacto";
import { direccionDeMisVuelos, enlaceDeWhatsapp, mensajeDeCodigo } from "@/lib/mis-vuelos";
import {
  canalesDe,
  clasificarParaEntrega,
  enlaceDeCorreo,
  seleccionInicial,
  textoDeAvance,
  textoDeGenerados,
  textoDelBoton,
  type AccesoGuardado,
  type FilaDeEntrega,
} from "@/lib/entrega-codigos";
import { cn } from "@/lib/utils";
import { useApp } from "../app/store";
import type { Person } from "@/lib/types";

export default function CodesDialog() {
  const { busy, busyRef, demo, fijarModificado, people, pedirCierre, setBusy, setFormError } = useApp();

  // undefined: cargando. null: no se pudo leer.
  const [accesos, setAccesos] = useState<AccesoGuardado[] | null | undefined>(demo ? [] : undefined);
  const [marcadas, setMarcadas] = useState<Set<string> | null>(null);
  const [codigos, setCodigos] = useState<Map<string, string>>(() => new Map());
  const [enviados, setEnviados] = useState<Set<string>>(() => new Set());
  const [avance, setAvance] = useState("");

  useEffect(() => {
    if (demo) return;
    let vigente = true;
    db()
      .rpc("worker_access_list")
      .then(({ data, error }) => {
        if (!vigente) return;
        setAccesos(error ? null : ((data ?? []) as AccesoGuardado[]));
      });
    return () => {
      vigente = false;
    };
  }, [demo]);

  const { filas, sinRut } = useMemo(() => clasificarParaEntrega(people, accesos ?? []), [people, accesos]);
  // La selección inicial se arma cuando llegan los accesos, una sola vez.
  const seleccion = marcadas ?? (accesos ? seleccionInicial(filas) : new Set<string>());
  const porDar = filas.filter((fila) => seleccion.has(fila.persona.id) && !codigos.has(fila.persona.id));
  const reemplazan = porDar.filter((fila) => fila.estado !== "sin-codigo").length;
  const pendientesDeEnvio = [...codigos.keys()].filter((id) => !enviados.has(id)).length;

  // Cerrar con códigos sin enviar pregunta antes: no se pueden volver a ver.
  useEffect(() => {
    fijarModificado(pendientesDeEnvio > 0);
  }, [pendientesDeEnvio, fijarModificado]);

  function alternar(id: string) {
    const siguiente = new Set(seleccion);
    if (siguiente.has(id)) siguiente.delete(id);
    else siguiente.add(id);
    setMarcadas(siguiente);
  }

  function marcarEnviado(id: string, enviado = true) {
    setEnviados((actual) => {
      const siguiente = new Set(actual);
      if (enviado) siguiente.add(id);
      else siguiente.delete(id);
      return siguiente;
    });
  }

  async function darCodigos() {
    const lote = porDar;
    if (!lote.length) return;
    setBusy(true);
    busyRef.current = true;
    setFormError("");
    let generados = 0;
    // De a una: cada llamada genera y guarda un código. Si una falla, las
    // anteriores ya quedaron, con su código en pantalla.
    try {
      for (const fila of lote) {
        setAvance(`Dando código ${generados + 1} de ${lote.length}…`);
        let codigo: string;
        if (demo) {
          codigo = String(1000 + Math.floor(Math.random() * 9000));
        } else {
          const { data, error } = await db().rpc("worker_access_give_code", { p_person: fila.persona.id });
          if (error) throw error;
          codigo = String(data ?? "");
        }
        generados += 1;
        setCodigos((actual) => new Map(actual).set(fila.persona.id, codigo));
        setMarcadas((actual) => {
          const siguiente = new Set(actual ?? seleccion);
          siguiente.delete(fila.persona.id);
          return siguiente;
        });
      }
      setAvance(textoDeGenerados(generados, lote.length));
    } catch (causa) {
      setAvance("");
      setFormError(`${textoDeGenerados(generados, lote.length)} ${mensajeDeError(causa)}`);
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }

  const direccion = direccionDeMisVuelos(typeof window === "undefined" ? "" : window.location.origin);
  const conCodigo = filas.filter((fila) => codigos.has(fila.persona.id));
  const sinEntregar = filas.filter((fila) => !codigos.has(fila.persona.id));

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-entrega-codigos>
      <DialogBody>
        {accesos === undefined ? (
          <p className="flex items-center gap-2 text-meta text-muted" aria-live="polite">
            <LoadingMark /> Revisando quién tiene código…
          </p>
        ) : accesos === null ? (
          <p role="alert" className="text-meta text-danger">
            No se pudo leer quién tiene código. Cierra e intenta de nuevo.
          </p>
        ) : (
          <div className="grid gap-5">
            {conCodigo.length > 0 && (
              <section aria-labelledby="codigos-por-enviar" className="grid gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 id="codigos-por-enviar" className="text-meta text-foreground">
                    Códigos por enviar
                  </h3>
                  <span className="text-caption text-muted" aria-live="polite" data-entrega-avance>
                    {textoDeAvance(conCodigo.filter((fila) => enviados.has(fila.persona.id)).length, conCodigo.length)}
                  </span>
                </div>
                <p className="text-caption text-muted">
                  Se muestran solo ahora. Cada botón abre WhatsApp o tu correo con el mensaje escrito: falta
                  que lo envíes tú.
                </p>
                <ul className="m-0 grid list-none overflow-hidden rounded-md border border-line p-0">
                  {conCodigo.map((fila) => (
                    <FilaConCodigo
                      key={fila.persona.id}
                      persona={fila.persona}
                      codigo={codigos.get(fila.persona.id) ?? ""}
                      direccion={direccion}
                      enviado={enviados.has(fila.persona.id)}
                      onEnviado={(enviado) => marcarEnviado(fila.persona.id, enviado)}
                    />
                  ))}
                </ul>
              </section>
            )}

            {sinEntregar.length > 0 && (
              <section aria-labelledby="codigos-quienes" className="grid gap-2">
                <h3 id="codigos-quienes" className="text-meta text-foreground">
                  {conCodigo.length ? "El resto" : "A quiénes"}
                </h3>
                <ul className="m-0 grid list-none overflow-hidden rounded-md border border-line p-0">
                  {sinEntregar.map((fila) => (
                    <FilaParaElegir
                      key={fila.persona.id}
                      fila={fila}
                      marcada={seleccion.has(fila.persona.id)}
                      onAlternar={() => alternar(fila.persona.id)}
                      deshabilitada={busy}
                    />
                  ))}
                </ul>
              </section>
            )}

            {filas.length === 0 && (
              <p className="text-meta text-foreground-soft">
                Ninguna persona activa tiene RUT todavía. Agrégalo en su ficha para poder darle código.
              </p>
            )}

            {sinRut.length > 0 && (
              <section
                aria-labelledby="codigos-sin-rut"
                className="rounded-md border border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_8%,var(--surface))] px-3 py-[11px]"
                data-entrega-sin-rut
              >
                <h3 id="codigos-sin-rut" className="text-meta text-foreground">
                  {sinRut.length === 1 ? "1 persona activa sin RUT" : `${sinRut.length} personas activas sin RUT`}
                </h3>
                <p className="mt-1 text-caption text-muted">
                  No pueden entrar a Mis vuelos hasta que su ficha tenga RUT:{" "}
                  {sinRut.map((persona) => persona.name).join(", ")}.
                </p>
              </section>
            )}

            <Hint>
              Un código nuevo cierra la sesión del teléfono anterior. Por eso solo vienen marcadas las personas
              que nunca tuvieron uno.
            </Hint>
          </div>
        )}
      </DialogBody>
      <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-6 py-3 max-[760px]:px-4">
        <p className="mr-auto text-caption text-muted" aria-live="polite" data-entrega-estado>
          {busy
            ? avance
            : reemplazan > 0
              ? `${reemplazan === 1 ? "A 1 persona" : `A ${reemplazan} personas`} se le cierra la sesión que tenía.`
              : avance}
        </p>
        <Button type="button" onClick={pedirCierre} disabled={busy}>
          Cerrar
        </Button>
        {sinEntregar.length > 0 && (
          <Button type="button" variant="primary" onClick={() => void darCodigos()} disabled={busy || porDar.length === 0}>
            <KeyRound size={16} /> {textoDelBoton(porDar.length)}
          </Button>
        )}
      </div>
    </div>
  );
}

const ESTADO: Record<FilaDeEntrega["estado"], string> = {
  "sin-codigo": "Sin código",
  bloqueado: "Bloqueado",
  "con-codigo": "Ya tiene código",
};

function FilaParaElegir({
  fila,
  marcada,
  onAlternar,
  deshabilitada,
}: {
  fila: FilaDeEntrega<Person>;
  marcada: boolean;
  onAlternar: () => void;
  deshabilitada: boolean;
}) {
  const { persona, estado, desde } = fila;
  const canales = canalesDe(persona);
  return (
    <li className="border-b border-line last:border-b-0" data-entrega-fila={estado}>
      <label className="grid min-h-[52px] cursor-pointer grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-[2px] px-3 py-[9px] max-[560px]:grid-cols-[20px_minmax(0,1fr)]">
        <Checkbox checked={marcada} onChange={onAlternar} disabled={deshabilitada} />
        <span className="grid min-w-0">
          <strong className="overflow-hidden text-meta text-ellipsis whitespace-nowrap text-foreground">
            {persona.name}
          </strong>
          <small className="text-caption text-muted">
            {formatearRut(persona.rut ?? "")} ·{" "}
            {canales.whatsapp && canales.correo
              ? "WhatsApp y correo"
              : canales.whatsapp
                ? "WhatsApp"
                : canales.correo
                  ? "Correo"
                  : "Sin teléfono ni correo: copia el mensaje"}
          </small>
        </span>
        <span
          className={cn(
            "text-caption max-[560px]:col-start-2",
            estado === "sin-codigo" ? "font-semibold text-foreground-soft" : "text-muted",
          )}
          title={desde ? `Desde el ${formatDateTime(desde)}` : undefined}
        >
          {ESTADO[estado]}
        </span>
      </label>
    </li>
  );
}

function FilaConCodigo({
  persona,
  codigo,
  direccion,
  enviado,
  onEnviado,
}: {
  persona: Person;
  codigo: string;
  direccion: string;
  enviado: boolean;
  onEnviado: (enviado: boolean) => void;
}) {
  const mensaje = mensajeDeCodigo(persona.name, codigo, direccion);
  const { copiado, copiar } = useCopiar(mensaje);
  const canales = canalesDe(persona);
  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-l-2 border-line px-3 py-[10px] last:border-b-0 max-[640px]:grid-cols-1",
        enviado ? "border-l-success" : "border-l-warning",
      )}
      data-entrega-codigo
    >
      <div className="grid min-w-0 gap-[2px]">
        <span className="flex flex-wrap items-baseline gap-x-3">
          <strong className="overflow-hidden text-meta text-ellipsis whitespace-nowrap text-foreground">
            {persona.name}
          </strong>
          <strong className="font-mono text-emphasis tracking-[0.3em] text-foreground" data-entrega-pin>
            {codigo}
          </strong>
        </span>
        <label className="flex w-fit cursor-pointer items-center gap-2 text-caption text-muted">
          <Checkbox checked={enviado} onChange={(event) => onEnviado(event.target.checked)} />
          Enviado
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {canales.whatsapp && (
          <a
            href={enlaceDeWhatsapp(persona.phone, mensaje)}
            target="_blank"
            rel="noreferrer"
            onClick={() => onEnviado(true)}
            className={cn(buttonVariants({ variant: enviado ? "default" : "primary" }))}
          >
            <MessageCircle size={16} /> WhatsApp
          </a>
        )}
        {canales.correo && (
          <a
            href={enlaceDeCorreo(persona.email ?? "", mensaje)}
            onClick={() => onEnviado(true)}
            className={cn(buttonVariants({ variant: canales.whatsapp || enviado ? "default" : "primary" }))}
          >
            <Mail size={16} /> Correo
          </a>
        )}
        <BotonCopiar copiado={copiado} onClick={() => void copiar()} />
      </div>
    </li>
  );
}
