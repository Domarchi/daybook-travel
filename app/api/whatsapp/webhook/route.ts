// El webhook del bot de WhatsApp. Meta llama aquí con cada mensaje de un
// trabajador. La lógica y el orden de las comprobaciones están en
// lib/whatsapp-handler.ts (firma, forma) y lib/whatsapp-bot.ts (la conversación).
import { after } from "next/server";
import { manejarVerificacion, manejarWebhook } from "@/lib/whatsapp-handler";
import { entorno, procesarMensaje, responderSinNumero } from "../_dependencias";

export const dynamic = "force-dynamic";
// pdf.js necesita Node, no el entorno ligero.
export const runtime = "nodejs";
// Responde al tiro y sigue trabajando con `after`: un PDF y una lectura con IA caben aquí.
export const maxDuration = 60;

export function GET(request: Request) {
  return manejarVerificacion(request, entorno());
}

export function POST(request: Request) {
  return manejarWebhook({
    request,
    entorno: entorno(),
    procesar: procesarMensaje,
    responderSinNumero,
    enDiferido: (tarea) => after(tarea),
  });
}
