// La entrega de códigos de Mis vuelos en bloque: a quiénes se les puede dar
// código, a quiénes se les da por omisión y cómo se manda cada uno.
//
// Antes se entregaba de a uno desde cada ficha. Para la puesta en marcha son
// todas las personas activas a la vez, así que la coordinación los genera de una
// y después los manda uno por uno: cada envío sigue siendo un toque suyo en
// WhatsApp o en su correo, porque la aplicación no manda mensajes a nombre de
// nadie. Los códigos se muestran solo mientras el diálogo está abierto.
//
// La regla de verdad está en la base (migración 016): solo un miembro da
// códigos, solo a una persona activa con RUT, y nunca se devuelve uno ya dado.

/** Lo que devuelve worker_access_list(). */
export type AccesoGuardado = { person_id: string; pin_set_at: string; locked: boolean };

export type EstadoDeAcceso = "sin-codigo" | "bloqueado" | "con-codigo";

type PersonaConContacto = {
  id: string;
  name: string;
  active: boolean;
  rut?: string | null;
  phone?: string | null;
  email?: string | null;
};

export type FilaDeEntrega<P extends PersonaConContacto = PersonaConContacto> = {
  persona: P;
  estado: EstadoDeAcceso;
  /** Desde cuándo tiene el código vigente o bloqueado. */
  desde: string | null;
};

const ORDEN: Record<EstadoDeAcceso, number> = { "sin-codigo": 0, bloqueado: 1, "con-codigo": 2 };
const porNombre = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es");

/**
 * Las personas activas con RUT, primero las que no tienen código, y aparte las
 * activas sin RUT (que no pueden entrar hasta completar su ficha). Las
 * inactivas no aparecen: la base no les da código.
 */
export function clasificarParaEntrega<P extends PersonaConContacto>(personas: P[], accesos: AccesoGuardado[]) {
  const porPersona = new Map(accesos.map((acceso) => [acceso.person_id, acceso]));
  const activas = personas.filter((persona) => persona.active);
  const filas: FilaDeEntrega<P>[] = activas
    .filter((persona) => persona.rut)
    .map((persona) => {
      const acceso = porPersona.get(persona.id);
      const estado: EstadoDeAcceso = !acceso ? "sin-codigo" : acceso.locked ? "bloqueado" : "con-codigo";
      return { persona, estado, desde: acceso?.pin_set_at ?? null };
    })
    .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || porNombre(a.persona, b.persona));
  const sinRut = activas.filter((persona) => !persona.rut).sort(porNombre);
  return { filas, sinRut };
}

/**
 * Por omisión, solo quienes nunca tuvieron código. A quien ya tiene uno, uno
 * nuevo le cierra la sesión del teléfono; y un bloqueado puede estar bloqueado
 * a propósito («Quitar acceso»). Esos se marcan a mano.
 */
export function seleccionInicial(filas: FilaDeEntrega[]): Set<string> {
  return new Set(filas.filter((fila) => fila.estado === "sin-codigo").map((fila) => fila.persona.id));
}

/** Cómo se le puede mandar: por WhatsApp, por correo, por los dos o a mano. */
export function canalesDe(persona: { phone?: string | null; email?: string | null }) {
  return { whatsapp: Boolean(persona.phone?.replace(/\D/g, "")), correo: Boolean(persona.email?.trim()) };
}

export const ASUNTO_DEL_CODIGO = "Tus vuelos en Daybook Travel";

/** Un enlace que abre el correo de quien coordina con el mensaje escrito. */
export function enlaceDeCorreo(correo: string, mensaje: string): string {
  const cuerpo = encodeURIComponent(mensaje.replace(/\n/g, "\r\n"));
  return `mailto:${encodeURIComponent(correo.trim())}?subject=${encodeURIComponent(ASUNTO_DEL_CODIGO)}&body=${cuerpo}`;
}

const personas = (n: number) => (n === 1 ? "persona" : "personas");

/** Lo que dice el botón de generar. */
export function textoDelBoton(n: number): string {
  return n === 1 ? "Dar código a 1 persona" : `Dar código a ${n} personas`;
}

/**
 * El aviso después de generar. Si falló alguno, los anteriores ya quedaron
 * guardados (y sus códigos están en pantalla): se dice cuántos y que los que
 * faltan siguen marcados para intentar de nuevo.
 */
export function textoDeGenerados(generados: number, total: number): string {
  if (generados === total) {
    return generados === 1
      ? "Código listo para 1 persona. Mándalo antes de cerrar."
      : `Códigos listos para ${generados} personas. Mándalos antes de cerrar.`;
  }
  const faltan = total - generados;
  return `Se dieron ${generados} de ${total} códigos. ${faltan === 1 ? "Falta 1 persona, que sigue marcada" : `Faltan ${faltan} personas, que siguen marcadas`}: intenta de nuevo.`;
}

/** «Enviados 3 de 21», para seguir la cuenta mientras se mandan. */
export function textoDeAvance(enviados: number, total: number): string {
  return `${enviados} de ${total} ${personas(total)} con su código enviado`;
}
