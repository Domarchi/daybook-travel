// La bandeja de WhatsApp: aplicar, resolver o descartar lo que un trabajador
// avisó por el bot, y ver la foto o el PDF que mandó.
//
// Aplicar edita el viaje desde este navegador, por la misma vía que el diálogo
// de viaje (RLS, validate_trip y el historial a nombre de quien aplica), con el
// motivo automático «Según WhatsApp del trabajador: …» (lib/bandeja.ts).
// Después marca la novedad con `wa_resolve_report`, que exige ser
// administrador. Si el viaje se guarda y la marca falla, la novedad queda
// pendiente a la vista: se marca resuelta a mano.

import { cambioDeNovedad, type MedioDeNovedad, type Novedad } from "../../lib/bandeja";
import { db } from "../../lib/supabase";
import { problemaDeVigencia } from "../../lib/vigencia";
import { avisoDeError, avisoDeExito } from "@/lib/avisos";
import type { Avisos } from "./use-avisos";
import type { Datos } from "./use-datos";
import type { Sesion } from "./use-sesion";

type Entrada = Avisos & Sesion & Datos;

export function useAccionesWhatsapp(e: Entrada) {
  const { demo, isAdmin, people, trips, setTrips, setBandeja, reload, runAction, setNotice } = e;

  const puedeResolver = isAdmin || demo;

  function marcarEnDemo(novedad: Novedad, estado: "aplicada" | "descartada", nota: string) {
    setBandeja((actuales) =>
      actuales.map((n) =>
        n.id === novedad.id ? { ...n, status: estado, resolution_note: nota, reviewed_at: new Date().toISOString() } : n,
      ),
    );
  }

  async function aplicarNovedad(novedad: Novedad) {
    await runAction(async () => {
      if (!puedeResolver) throw new Error("Solo un administrador aplica las novedades de WhatsApp.");
      const viaje = trips.find((trip) => trip.id === novedad.trip_id);
      const resultado = cambioDeNovedad(novedad, viaje);
      if ("problema" in resultado) throw new Error(resultado.problema);
      const { cambio, motivo } = resultado;
      if (cambio.date && viaje) {
        const persona = people.find((p) => p.id === viaje.person_id);
        const fuera = persona ? problemaDeVigencia(persona, cambio.date) : null;
        if (fuera) throw new Error(fuera);
        if (trips.some((t) => t.id !== viaje.id && t.person_id === viaje.person_id && t.date === cambio.date && t.direction === viaje.direction)) {
          throw new Error("Ese movimiento ya existe para la persona y fecha. Abre los viajes y ajústalos a mano.");
        }
      }
      const updatedAt = new Date().toISOString();
      if (demo) {
        setTrips((actuales) =>
          actuales
            .map((t) => (t.id === viaje!.id ? { ...t, ...cambio, updated_at: updatedAt } : t))
            .sort((a, b) => a.date.localeCompare(b.date)),
        );
        marcarEnDemo(novedad, "aplicada", motivo);
      } else {
        const guardado = await db()
          .from("trips")
          .update({ ...cambio, updated_at: updatedAt })
          .eq("id", viaje!.id)
          .eq("updated_at", viaje!.updated_at!)
          .select("id");
        if (guardado.error) throw guardado.error;
        if (!guardado.data?.length) throw new Error("Otra persona modificó este viaje. Actualiza la vista antes de aplicar.");
        const marca = await db().rpc("wa_resolve_report", { p_report: novedad.id, p_status: "aplicada", p_note: motivo });
        await reload();
        if (marca.error) throw new Error("El viaje quedó actualizado, pero la novedad no se pudo marcar. Márcala como resuelta.");
      }
      setNotice(avisoDeExito("Novedad aplicada: el viaje quedó actualizado."));
    });
  }

  /** Resolver sin aplicar la propuesta: porque se ajustó a mano («aplicada») o porque no corresponde («descartada»). */
  async function resolverNovedad(novedad: Novedad, estado: "aplicada" | "descartada", nota: string) {
    await runAction(async () => {
      if (!puedeResolver) throw new Error("Solo un administrador resuelve las novedades de WhatsApp.");
      const limpia = nota.trim();
      if (estado === "descartada" && limpia.length < 3) throw new Error("Escribe por qué se descarta.");
      const texto = limpia || "Resuelta a mano.";
      if (demo) marcarEnDemo(novedad, estado, texto);
      else {
        const { error } = await db().rpc("wa_resolve_report", { p_report: novedad.id, p_status: estado, p_note: texto });
        if (error) throw error;
        await reload();
      }
      setNotice(avisoDeExito(estado === "descartada" ? "Novedad descartada." : "Novedad marcada como resuelta."));
    });
  }

  /** Abre la foto o el PDF en otra pestaña. El archivo lo trae el servidor desde Meta, no se guarda en Travel. */
  async function verMedio(medio: MedioDeNovedad) {
    if (demo) {
      setNotice(avisoDeError("La demostración no tiene archivos."));
      return;
    }
    const ventana = window.open("", "_blank");
    try {
      const { data } = await db().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Tu sesión venció. Vuelve a entrar.");
      const respuesta = await fetch(`/api/whatsapp/medio/${encodeURIComponent(medio.id)}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!respuesta.ok) throw new Error("Meta ya no tiene ese archivo (los guarda unos 30 días) o no respondió.");
      const url = URL.createObjectURL(await respuesta.blob());
      if (ventana) ventana.location.href = url;
      else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      ventana?.close();
      setNotice(avisoDeError(error instanceof Error ? error.message : "No se pudo abrir el archivo."));
    }
  }

  /** Cuántas esperan revisión: el número de la barra lateral. */
  const pendientesWa = e.bandeja.filter((n) => n.status === "pendiente").length;

  return { aplicarNovedad, resolverNovedad, verMedio, puedeResolver, pendientesWa };
}

export type AccionesWhatsapp = ReturnType<typeof useAccionesWhatsapp>;
