// La configuración del bot de WhatsApp. Todo sale de variables del servidor;
// ninguna lleva NEXT_PUBLIC_ y ninguna se manda al navegador. Las pone una
// persona en Vercel (ver docs/whatsapp-bot.md).

import type { Plantillas } from "./whatsapp-avisos.ts";
import type { CuentaDeWhatsapp } from "./send-whatsapp.ts";

export type EntornoDelBot = {
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  /** El «secreto de la app» de Meta: firma cada aviso del webhook. */
  WHATSAPP_APP_SECRET?: string;
  /** Lo que Meta repite al verificar el webhook. Lo inventa quien lo configura. */
  WHATSAPP_VERIFY_TOKEN?: string;
  WHATSAPP_TEMPLATE_LANG?: string;
  WHATSAPP_TEMPLATE_EMITIDO?: string;
  WHATSAPP_TEMPLATE_CAMBIADO?: string;
  WHATSAPP_TEMPLATE_ANULADO?: string;
  /** Lecturas con IA por trabajador y día (1 a 50). Por omisión, 10. */
  WHATSAPP_IA_DIARIA?: string;
  /** El modelo para leer mensajes. Por omisión, el de Bita. */
  WHATSAPP_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

const valor = (v: string | undefined) => (v ?? "").trim();

/** El token y el número que envía. Sin los dos, el bot no manda nada. */
export function cuentaDe(entorno: EntornoDelBot): CuentaDeWhatsapp | null {
  const token = valor(entorno.WHATSAPP_TOKEN);
  const numeroId = valor(entorno.WHATSAPP_PHONE_NUMBER_ID);
  return token && numeroId ? { token, numeroId } : null;
}

export const idiomaDe = (entorno: EntornoDelBot) => valor(entorno.WHATSAPP_TEMPLATE_LANG) || "es";

export function plantillasDe(entorno: EntornoDelBot): Plantillas {
  return {
    emitido: valor(entorno.WHATSAPP_TEMPLATE_EMITIDO) || undefined,
    cambiado: valor(entorno.WHATSAPP_TEMPLATE_CAMBIADO) || undefined,
    anulado: valor(entorno.WHATSAPP_TEMPLATE_ANULADO) || undefined,
  };
}

/** El webhook recibe solo con el secreto (firma), la verificación, la cuenta y la base. */
export function webhookListo(entorno: EntornoDelBot): boolean {
  return Boolean(
    valor(entorno.WHATSAPP_APP_SECRET) &&
      valor(entorno.WHATSAPP_VERIFY_TOKEN) &&
      cuentaDe(entorno) &&
      valor(entorno.NEXT_PUBLIC_SUPABASE_URL) &&
      valor(entorno.SUPABASE_SERVICE_ROLE_KEY),
  );
}

export const IA_POR_OMISION = 10;

export function iaDiaria(entorno: EntornoDelBot): number {
  const n = Number.parseInt(valor(entorno.WHATSAPP_IA_DIARIA), 10);
  return Number.isFinite(n) ? Math.min(50, Math.max(1, n)) : IA_POR_OMISION;
}

export const tieneIa = (entorno: EntornoDelBot) => Boolean(valor(entorno.ANTHROPIC_API_KEY));
