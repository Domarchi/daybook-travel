"use client";

import { FormEvent, useState } from "react";
import { ArrowRight } from "lucide-react";
import BrandIdentity from "@/components/ui/brand-identity";
import BrandMark from "@/components/ui/brand-mark";
import ThemeToggle from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Label } from "@/components/ui/field";
import ArcoDeLaEntrada from "@/components/avion/arco-de-la-entrada";
import AvionCargando from "@/components/avion/avion-cargando";
import MapaDeRutas from "@/components/avion/mapa-de-rutas";
import { SectionKicker } from "@/components/ui/section-kicker";

// El pie es el mismo de la aplicación, así que las clases son las mismas.
const PIE =
  "mt-6 flex items-center justify-between gap-5 border-t border-line pt-[18px] max-[760px]:pt-3 text-overline font-bold tracking-[0.06em] text-muted uppercase max-[430px]:mt-3 max-[430px]:flex-col max-[430px]:items-start max-[430px]:gap-[3px] max-[430px]:pt-2";

// Pantalla que se ve mientras la aplicación decide si hay sesión abierta: el
// avión cruza la línea punteada (components/avion/avion-cargando.tsx). Todavía
// no se cargan viajes, así que el texto sigue diciendo qué se está cargando.
export function LoadingView() {
  return (
    <main
      className="relative isolate flex min-h-screen flex-col items-center justify-center gap-2 text-muted"
      aria-live="polite"
    >
      <AvionCargando />
      <p className="relative z-[1]">Cargando Daybook Travel…</p>
    </main>
  );
}

// Pantalla de entrada: acceso con correo y acceso a la demostracion.
//
// Antes tenía dos columnas: a la izquierda un titular grande ("Tu equipo viaja.
// La obra continúa.") con las rutas, y a la derecha el formulario. Se quitó por
// decisión de Joaquín: quien entra aquí ya sabe qué es esto y viene a entrar,
// no a que le expliquen el producto. Queda el formulario solo, centrado. Detrás,
// tenue, la carta de vuelo con las rutas de la obra en pantallas anchas
// (components/avion/mapa-de-rutas.tsx) y, en las angostas, el arco CPO → SCL
// dentro de la cabecera (components/avion/arco-de-la-entrada.tsx). La tarjeta
// no cambia.
export function LoginView({
  theme,
  toggleTheme,
  login,
  busy,
  notice,
  enterDemo,
}: {
  theme: string;
  toggleTheme: () => void;
  login: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  notice: string;
  enterDemo: () => void;
}) {
  // Quien escribe en un celular se equivoca de letra y no lo ve. Es una casilla
  // y no un icono dentro del campo para que `form button` siga siendo el botón
  // de entrar, y para que lectores de pantalla y teclado la usen sin ayuda.
  const [mostrarClave, setMostrarClave] = useState(false);
  return (
    <main className="relative isolate grid min-h-screen grid-rows-[auto_1fr_auto] bg-bg px-[clamp(22px,5vw,74px)] pb-[22px] max-[760px]:px-[18px] max-[760px]:pb-4">
      <MapaDeRutas />
      <header className="relative z-[1] flex min-h-[76px] max-[760px]:min-h-16 items-center justify-between gap-5 border-b border-line py-3">
        <ArcoDeLaEntrada />
        <BrandIdentity />
        <div className="flex items-center gap-[14px] text-overline font-bold tracking-[0.09em] text-muted">
          <ThemeToggle theme={theme} onToggle={toggleTheme} compact />
        </div>
      </header>
      <section className="relative z-[1] mx-auto my-5 grid w-[min(100%,430px)] content-center gap-3 max-[760px]:my-2">
        <div
          data-login-card
          className="rounded-lg border border-line bg-surface p-[clamp(24px,3.5vw,34px)] text-center shadow-[var(--shadow)] max-[760px]:px-6 max-[760px]:py-4"
        >
          <BrandMark grande className="mb-4" />
          {/* El dorado de la marca, en los dos temas, como en Ticket y Parte Diario. */}
          <SectionKicker className="text-caption font-bold tracking-[0.08em] text-[color:var(--db-brand)]">
            Acceso seguro
          </SectionKicker>
          <h1 className="text-display leading-[1.15] font-semibold tracking-[-0.035em] text-foreground">
            Inicia sesión
          </h1>
          <p className="mt-2 mb-[22px] text-meta text-muted max-[760px]:mb-4">
            Usa el mismo correo y contraseña de Daybook Asistencia.
          </p>
          <form onSubmit={login} aria-busy={busy} className="grid gap-[15px] text-left max-[760px]:gap-3">
            <Label>
              Correo
              <Input
                name="email"
                type="email"
                autoComplete="username"
                required
                placeholder="nombre@empresa.cl"
              />
            </Label>
            <Label>
              Contraseña
              <Input
                name="password"
                type={mostrarClave ? "text" : "password"}
                autoComplete="current-password"
                required
                minLength={6}
              />
            </Label>
            <Label className="min-h-11 grid-cols-[18px_1fr] items-center gap-[10px] font-normal">
              <Checkbox
                data-show-password
                checked={mostrarClave}
                onChange={(evento) => setMostrarClave(evento.target.checked)}
              />
              Mostrar contraseña
            </Label>
            <Button
              type="submit"
              disabled={busy}
              variant="primary"
              className="mt-[3px] w-full justify-between"
            >
              {busy ? "Ingresando…" : "Entrar"}
              {!busy && <ArrowRight size={18} aria-hidden="true" />}
            </Button>
          </form>
          <a href="/recuperar-clave" data-recovery-action className="flex min-h-11 items-center justify-center text-meta text-foreground-soft underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]">
            ¿Olvidaste tu contraseña?
          </a>
          {notice && (
            <p
              role="alert"
              className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--danger)_45%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] px-3 py-[11px] text-meta text-danger [overflow-wrap:anywhere]"
            >
              {notice}
            </p>
          )}
          <small className="block text-muted">
            El responsable de la aplicación debe habilitar tu correo.
          </small>
        </div>
        <Button
          data-demo-action
          type="button"
          onClick={enterDemo}
          className="w-full justify-between"
        >
          Abrir demostración <ArrowRight size={18} aria-hidden="true" />
        </Button>
      </section>
      <footer className={"relative z-[1] " + PIE}>
        <span>Daybook Travel</span>
        <span>Coordinación de viajes de obra</span>
      </footer>
    </main>
  );
}
