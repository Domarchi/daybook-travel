// Si un viaje cae dentro de la vigencia de su persona (regla 6 de CLAUDE.md:
// la base la exige con validate_trip()). El diálogo de viaje la revisa al
// elegir la persona o la fecha, para decirlo junto al campo y con el rango
// válido, en vez de un error vago al guardar. Sin React.

import { formatDate } from "./format.ts";
import type { Person } from "./types.ts";

/** Qué falla, ya escrito para mostrar junto a la fecha; null si está bien o falta un dato. */
export function problemaDeVigencia(
  persona: Pick<Person, "active" | "start_date" | "end_date"> | null | undefined,
  fecha: string,
): string | null {
  if (!persona || !fecha) return null;
  if (!persona.active) return "La persona está inactiva: no se le pueden agregar viajes.";
  const antes = fecha < persona.start_date;
  const despues = Boolean(persona.end_date) && fecha > persona.end_date!;
  if (!antes && !despues) return null;
  const rango = persona.end_date
    ? `Vigente del ${formatDate(persona.start_date)} al ${formatDate(persona.end_date)}`
    : `Vigente desde ${formatDate(persona.start_date)}`;
  return `La fecha queda fuera de la vigencia de la persona. ${rango}.`;
}
