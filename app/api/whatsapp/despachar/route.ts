// Manda los avisos de la cola («pasaje emitido», «viaje cambiado», «viaje
// anulado»). La llama el navegador después de guardar, con la sesión de quien
// guardó; el cron de la tarde vacía la cola de nuevo por si algo no pasó por
// la pantalla. La lógica está en lib/whatsapp-handler.ts y lib/whatsapp-avisos.ts.
import { manejarDespacho } from "@/lib/whatsapp-handler";
import { despacharConectado, despachoListo, esMiembro } from "../_dependencias";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export function POST(request: Request) {
  return manejarDespacho({ request, listo: despachoListo(), esMiembro, despachar: despacharConectado });
}
