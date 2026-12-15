"use client";

import { Check, ChevronRight, Menu, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import AccessState from "@/components/access-state";
import ConfiguracionView from "@/components/configuracion-view";
import CostsView from "@/components/costs-view";
import ActivityView from "@/components/activity-view";
import AgendaPanel from "@/components/agenda-panel";
import Bita from "@/components/bita";
import { LoadingView, LoginView } from "@/components/login-view";
import MembersView from "@/components/members-view";
import ModalLayer from "@/components/modal-layer";
import PageHead from "@/components/ui/page-head";
import PeopleView from "@/components/people-view";
import CartaDeFondo from "@/components/avion/carta-de-fondo";
import RutaGuardada from "@/components/avion/ruta-guardada";
import { EsqueletoDeAgenda, EsqueletoDePersonas, EsqueletoDeViajes } from "@/components/ui/esqueleto";
import SideNav from "@/components/side-nav";
import TripsView from "@/components/trips-view";
import WhatsappView from "@/components/whatsapp-view";
import { useApp } from "../app/store";
import { cn } from "@/lib/utils";

// La primera carga de Agenda, Personas y Viajes: su silueta mientras se
// comprueba el acceso y llegan los datos (las demás dicen «Comprobando…» o
// cargan lo suyo al abrirse).
const ESQUELETOS: Record<string, React.ReactNode> = {
  Agenda: <EsqueletoDeAgenda />,
  Personas: <EsqueletoDePersonas />,
  Viajes: <EsqueletoDeViajes />,
};

// Workspace es el armazon: decide que pantalla se ve y ordena las piezas.
// Cada pieza pide su estado a useApp(); aqui no se pasan props.

export default function Workspace() {
  const {
    theme,
    ready,
    email,
    demo,
    accessStatus,
    isAdmin,
    whatsappDisponible,
    people,
    trips,
    view,
    menuAbierto,
    setMenuAbierto,
    modal,
    notice,
    setNotice,
    busy,
    toggleTheme,
    login,
    enterDemo,
  } = useApp();

  if (!ready) {
    return <LoadingView />;
  }

  if (!email && !demo) {
    return (
      <LoginView
        theme={theme}
        toggleTheme={toggleTheme}
        login={login}
        busy={busy}
        notice={notice?.mensaje ?? ""}
        enterDemo={enterDemo}
      />
    );
  }

  return (
    <div className="shell">
      {/* La carta de vuelo quieta y tenue detrás del área de trabajo. Va antes
          del contenido y por debajo de él (`.carta-de-fondo`). */}
      <CartaDeFondo />
      <div
        className="app-content ml-[var(--db-rail-width)] max-[1025px]:ml-[var(--db-rail-width-compact)] max-[820px]:ml-0"
        inert={modal ? true : undefined}
        aria-hidden={modal ? true : undefined}
      >
        {/* El primer Tab de cada pantalla: sin él había que pasar por las ocho
            filas del riel para llegar al contenido. Solo se ve con el foco. */}
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:border-line-strong focus:bg-surface focus:px-4 focus:py-3 focus:text-meta focus:font-semibold focus:text-foreground focus:shadow-[var(--shadow)] focus:outline-2 focus:outline-offset-2 focus:outline-[var(--focus)]"
          onClick={(evento) => {
            evento.preventDefault();
            document.getElementById("contenido")?.focus();
          }}
        >
          Saltar al contenido
        </a>
        <SideNav />
        {/* El velo detrás del menú del teléfono: tocarlo lo cierra. Siempre
            montado (`.db-rail-scrim`): se funde al abrir y al cerrar, y cerrado
            deja pasar los toques. */}
        <div
          className="db-rail-scrim min-[820px]:hidden"
          data-open={menuAbierto}
          aria-hidden="true"
          onClick={() => {
            setMenuAbierto(false);
            document.getElementById("boton-menu")?.focus();
          }}
        />

        {/* La cabecera fija de la familia Daybook (64 px, negra en oscuro), con
            el lugar donde uno está. En el teléfono lleva además el botón ☰ que
            abre el riel como cajón; sin símbolo, como en Ticket y Parte Diario:
            la marca vive en el riel. */}
        <header className="sticky top-0 z-20 flex h-[var(--db-topbar-height)] items-center gap-3 border-b border-line bg-[color-mix(in_srgb,var(--bg)_91%,transparent)] px-[max(var(--db-content-gutter),calc((100%_-_var(--db-content-max))/2_+_var(--db-content-gutter)))] backdrop-blur-[18px] max-[760px]:px-4">
          <Button
            id="boton-menu"
            type="button"
            variant="icon"
            className="min-[820px]:hidden"
            aria-label="Abrir menú"
            aria-controls="menu-principal"
            aria-expanded={menuAbierto}
            onClick={() => setMenuAbierto(true)}
          >
            <Menu size={20} />
          </Button>
          <nav aria-label="Ubicación" className="flex min-w-0 items-center gap-2 text-meta">
            <span className="text-muted max-[820px]:hidden">Traslados · Copiapó</span>
            <ChevronRight size={14} aria-hidden="true" className="flex-none text-muted max-[820px]:hidden" />
            <span aria-current="page" className="truncate font-semibold text-foreground">{view}</span>
          </nav>
        </header>

        {/* Contenido con el tope y el margen de la familia: 1360 px y 32 px. */}
        <main id="contenido" tabIndex={-1} className="mx-auto min-h-screen outline-none w-[min(100%,calc(var(--db-content-max)_+_2_*_var(--db-content-gutter)))] px-[var(--db-content-gutter)] pt-7 pb-6 max-[820px]:pt-[22px] max-[760px]:px-4">
          {demo && (
            <div className="mb-4 border-l-2 border-line-strong pl-3 text-meta text-foreground-soft">
              <span>
                Demostración con datos ficticios. Los cambios duran hasta que
                cierres esta sesión.
              </span>
            </div>
          )}

          {/* Configuración se ve aunque el acceso no esté habilitado: ahí está
              «Cerrar sesión». La vista entra con el fundido común
              (`.db-view-enter`), con key por vista y no por datos: una recarga
              no la vuelve a animar. */}
          <div key={view} className="db-view-enter">
            {view === "Configuración" ? (
              <>
                <PageHead />
                <ConfiguracionView />
              </>
            ) : accessStatus === "checking" && !demo && ESQUELETOS[view] ? (
              <>
                <PageHead cargando />
                {ESQUELETOS[view]}
              </>
            ) : accessStatus !== "allowed" && !demo ? (
              <AccessState />
            ) : (
              <>
                <PageHead />

                {view === "Agenda" ? (
                  <AgendaPanel />
                ) : view === "Personas" ? (
                  <PeopleView />
                ) : view === "Costos" ? (
                  <CostsView />
                ) : view === "Actividad" ? (
                  <ActivityView />
                ) : view === "WhatsApp" && whatsappDisponible ? (
                  <WhatsappView />
                ) : view === "Accesos" && isAdmin ? (
                  <MembersView />
                ) : (
                  <TripsView />
                )}
              </>
            )}
          </div>
          <footer className="mt-9 border-t border-line pt-[18px] text-overline font-bold tracking-[0.06em] text-muted uppercase">
            Daybook Travel / Copiapó
          </footer>
        </main>
      </div>

      {/* El aviso tras una acción (Fase 5): flota abajo al centro del contenido,
          como en Parte Diario y Ticket. Va fuera de `.app-content`, que queda
          `inert` con un diálogo abierto, y dentro de una región viva que ya
          estaba montada, para que el lector de pantalla lo anuncie. El número
          del aviso en la `key` hace que uno repetido se vuelva a anunciar. */}
      <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {notice &&
          (() => {
            // La fila de siempre. Con `ruta` (un viaje que guardó la
            // coordinación) va igual, con el avión dibujado encima.
            const fila = (
              <>
                <span aria-hidden="true">
                  {notice.tono === "error" ? <TriangleAlert size={18} /> : <Check size={18} />}
                </span>
                {notice.mensaje}
                {notice.deshacer && (
                  <button
                    type="button"
                    className="toast-undo"
                    onClick={() => {
                      const deshacer = notice.deshacer;
                      setNotice(null);
                      deshacer?.();
                    }}
                  >
                    Deshacer
                  </button>
                )}
                {notice.tono === "error" && (
                  <button type="button" className="toast-close" aria-label="Cerrar aviso" onClick={() => setNotice(null)}>
                    <X size={16} />
                  </button>
                )}
              </>
            );
            return notice.ruta ? (
              <div className="toast toast-con-dibujo" key={notice.id}>
                {/* El dibujo se pliega cuando el avión llega (`.toast-dibujo`):
                    después queda la fila sola, que tapa menos de la tabla. */}
                <div className="toast-dibujo">
                  <div>
                    <RutaGuardada ruta={notice.ruta} />
                  </div>
                </div>
                <div className="toast-fila">{fila}</div>
              </div>
            ) : (
              <div className={cn("toast", notice.tono === "error" && "error")} key={notice.id}>
                {fila}
              </div>
            );
          })()}
      </div>

      <ModalLayer />
      {/* Bita flota sobre la página, fuera del contenido que se vuelve inerte con un diálogo abierto. */}
      {/* Con el menú del ☰ abierto, Bita se esconde (sin desmontarse, para no perder
          la conversación): si no, su botón quedaba encima del menú y del velo. */}
      {(accessStatus === "allowed" || demo) && (
        <div hidden={menuAbierto}>
          <Bita />
        </div>
      )}
    </div>
  );
}
