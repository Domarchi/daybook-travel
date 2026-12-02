"use client";

import { CalendarDays, ChevronRight, Tent } from "lucide-react";
import { formatDate } from "../lib/format";
import { rutaDelProximoMovimiento } from "../lib/avion-en-ruta";
import { textoDeEspera } from "../lib/solicitudes";
import type { Trip } from "../lib/types";
import ArcoDelProximo from "@/components/avion/arco-del-proximo";
import Cifra from "@/components/ui/cifra";
import { Button } from "@/components/ui/button";
import { OverviewCard } from "@/components/ui/overview-card";
import { Select } from "@/components/ui/field";

const VENTANAS_SUGERIDAS = [7, 14, 21, 30, 45, 60];

// Un enlace dentro de la frase bajo las tarjetas. El área que recibe el toque
// crece hacia arriba y abajo sin mover el texto: el enlace mide 18 px de alto y
// un dedo necesita unos 44.
const ENLACE_EN_TEXTO =
  "relative cursor-pointer font-semibold text-foreground-soft underline underline-offset-2 after:absolute after:-inset-x-1 after:-inset-y-[13px] after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[var(--focus)]";

export default function AgendaView({
  nextTrip,
  purchaseSummary,
  purchaseWindow,
  onPurchase,
  onUnclosed,
  reviewCount,
  onReview,
  onWindowChange,
  puedeCambiarVentana,
  requestedCount,
  esperaMasLarga,
  activeCount,
  personName,
  onTrip,
  onRequested,
  onPeople,
  onGenerate,
  onCamp,
  entrega,
  children,
}: {
  nextTrip?: Trip;
  purchaseSummary: {
    sinCerrar: number;
    urgentes: number;
    vencidos: number;
    fechasAbiertas: string[];
  };
  purchaseWindow: number;
  onPurchase: () => void;
  onUnclosed: () => void;
  reviewCount: number;
  onReview: () => void;
  onWindowChange: (dias: number) => void;
  /** Solo un administrador cambia la anticipación: es de todo el equipo. */
  puedeCambiarVentana: boolean;
  requestedCount: number;
  esperaMasLarga: number | null;
  activeCount: number;
  personName: (id: string) => string;
  onTrip: (trip: Trip) => void;
  onRequested: () => void;
  onPeople: () => void;
  onGenerate: () => void;
  onCamp: () => void;
  /** Lo que falta resolver hoy y mañana: va antes del calendario. */
  entrega?: React.ReactNode;
  children: React.ReactNode;
}) {
  // Lo que espera una gestion hoy: lo que vuela dentro de la ventana mas lo que
  // volo hace poco sin comprarse. Lo que paso hace semanas no entra: ya no se
  // compra, se cierra (ver "sin cerrar" en lib/purchase.ts).
  const porComprar = purchaseSummary.urgentes + purchaseSummary.vencidos;
  // El arco de la primera tarjeta: solo con un viaje que viene y sus dos códigos.
  const rutaDelProximo = rutaDelProximoMovimiento(nextTrip);
  const opciones = VENTANAS_SUGERIDAS.includes(purchaseWindow)
    ? VENTANAS_SUGERIDAS
    : [...VENTANAS_SUGERIDAS, purchaseWindow].sort((a, b) => a - b);

  return (
    <>
      <section
        className="mb-3 grid grid-cols-[1.45fr_repeat(3,1fr)] gap-[10px] max-[1120px]:grid-cols-2 max-[760px]:grid-cols-[repeat(2,minmax(0,1fr))] max-[760px]:gap-[7px]"
        aria-label="Resumen operativo"
      >
        <OverviewCard
          type="button"
          variante="next"
          onClick={() => nextTrip && onTrip(nextTrip)}
          disabled={!nextTrip}
        >
          <span>Próximo movimiento</span>
          {nextTrip ? (
            <>
              <strong>{formatDate(nextTrip.date)}</strong>
              <small>
                {personName(nextTrip.person_id)} ·{" "}
                {nextTrip.requested_time?.slice(0, 5) || "hora por confirmar"}
              </small>
              {rutaDelProximo && <ArcoDelProximo ruta={rutaDelProximo} />}
            </>
          ) : (
            <>
              <strong>Sin viajes próximos</strong>
              <small>La agenda está despejada</small>
            </>
          )}
          <ChevronRight size={18} />
        </OverviewCard>
        <OverviewCard
          type="button"
          variante={porComprar > 0 ? "urgente" : "normal"}
          onClick={onPurchase}
        >
          <span>Por comprar ahora</span>
          <strong><Cifra valor={porComprar} /></strong>
          <small>
            {purchaseSummary.vencidos > 0
              ? `${purchaseSummary.vencidos} con fecha vencida`
              : porComprar === 0
                ? "Nada urgente por ahora"
                : `En ${purchaseSummary.fechasAbiertas.length} ${
                    purchaseSummary.fechasAbiertas.length === 1
                      ? "fecha"
                      : "fechas"
                  }`}
          </small>
          <ChevronRight size={18} />
        </OverviewCard>
        <OverviewCard type="button" onClick={onRequested}>
          <span>Pendientes de confirmación</span>
          <strong><Cifra valor={requestedCount} /></strong>
          <small>
            {requestedCount && esperaMasLarga !== null
              ? `La más antigua, ${textoDeEspera(esperaMasLarga)}`
              : "Solicitudes enviadas"}
          </small>
          <ChevronRight size={18} />
        </OverviewCard>
        <OverviewCard type="button" onClick={onPeople}>
          <span>Personas activas</span>
          <strong><Cifra valor={activeCount} /></strong>
          <small>En el proyecto</small>
          <ChevronRight size={18} />
        </OverviewCard>
      </section>
      <p className="mb-4 text-caption">
        Resumen del proyecto completo. El filtro de turno aplica al calendario.
        {purchaseSummary.sinCerrar > 0 && (
          <>
            {" "}
            <button type="button" className={ENLACE_EN_TEXTO} onClick={onUnclosed}>
              {purchaseSummary.sinCerrar}{" "}
              {purchaseSummary.sinCerrar === 1
                ? "viaje pasado quedó sin reserva"
                : "viajes pasados quedaron sin reserva"}
            </button>
            : ya no se compran, hay que cerrarlos.
          </>
        )}
        {reviewCount > 0 && (
          <>
            {" "}
            <button type="button" className={ENLACE_EN_TEXTO} onClick={onReview}>
              {reviewCount}{" "}
              {reviewCount === 1 ? "viaje próximo para revisar" : "viajes próximos para revisar"}
            </button>
            : se repiten, no siguen el orden de subida y bajada, o no calzan con el turno.
          </>
        )}
      </p>
      {entrega}
      <div className="mb-3 flex min-h-[52px] flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={onGenerate}
          >
            <CalendarDays size={17} /> Planificar turnos
          </Button>
          <Button type="button" onClick={onCamp}>
            <Tent size={17} /> Lista para el campamento
          </Button>
        </div>
        {/* Es un ajuste del proyecto (la tabla settings), no de esta vista: el
            rótulo lo dice y guardar lo confirma con un aviso. Lo cambia un
            administrador; los demás lo ven escrito. */}
        {puedeCambiarVentana ? (
          <label className="m-0 inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-caption font-semibold text-foreground-soft">
            Avisar compras con
            <Select
              className="min-h-11 w-auto px-2 py-1 font-bold"
              value={purchaseWindow}
              onChange={(event) => onWindowChange(Number(event.target.value))}
            >
              {opciones.map((dias) => (
                <option key={dias} value={dias}>
                  {dias} días
                </option>
              ))}
            </Select>
            de anticipación
            <span className="font-normal text-muted">(para todo el equipo)</span>
          </label>
        ) : (
          <p className="m-0 inline-flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 text-caption font-semibold text-foreground-soft">
            Ventana: {purchaseWindow} días
            <span className="font-normal text-muted">(la cambia un administrador)</span>
          </p>
        )}
      </div>
      {children}
    </>
  );
}
