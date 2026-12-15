// El aviso del navegador al servidor después de guardar: «revisa la cola de
// avisos de WhatsApp». La cola la llena la base (migración 017) con cada cambio
// de viaje que el trabajador tiene que saber; el servidor la vacía y manda las
// plantillas (app/api/whatsapp/despachar). Si este aviso no llega (sin señal, se
// cerró la pestaña), el cron de la tarde la vacía igual.
//
// Varios guardados seguidos son un solo aviso: espera un momento sin cambios.
// No hace nada en la demostración ni si la base todavía no tiene la 017.
import { db } from "./supabase";

const ESPERA_MS = 1500;
let habilitado = false;
let reloj: ReturnType<typeof setTimeout> | null = null;

/** Lo enciende la carga de datos cuando la bandeja de WhatsApp existe en la base. */
export function habilitarDespacho(si: boolean) {
  habilitado = si;
}

export function avisarDespacho() {
  if (!habilitado || typeof window === "undefined") return;
  if (reloj) clearTimeout(reloj);
  reloj = setTimeout(() => {
    reloj = null;
    void (async () => {
      try {
        const { data } = await db().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        await fetch("/api/whatsapp/despachar", {
          method: "POST",
          headers: { authorization: `Bearer ${token}` },
          keepalive: true,
        });
      } catch {
        // El cron de la tarde lo vuelve a intentar.
      }
    })();
  }, ESPERA_MS);
}
