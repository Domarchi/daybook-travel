// La carta de vuelo de la entrada sigue adentro en detalles chicos: el rumbo
// sobre el título de cada pantalla y el calendario que entra desde el lado de
// la flecha. Aquí vive lo que se puede probar sin navegador. Sin React ni
// Supabase.

/** El código de la obra y su latitud, a la izquierda de la línea del encabezado. */
export const RUMBO_DE_LA_OBRA = "CPO · 27°16′ S";

const DIAS = ["DOMINGO", "LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO"];
const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

/**
 * «2026-12-02» → «MIÉRCOLES 2 DIC». El día lo pone `localDate()` (hora de
 * Chile), como en el resto de la aplicación; aquí solo se escribe. Los nombres
 * van escritos a mano y no con `Intl`: así no dependen de cómo abrevie cada
 * navegador («sept.», «dic.»). Una fecha que no se entiende devuelve "".
 */
export function fechaDelEncabezado(dia: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!partes) return "";
  const fecha = new Date(`${dia}T12:00:00Z`);
  const mes = Number(partes[2]);
  if (Number.isNaN(fecha.getTime()) || fecha.getUTCMonth() + 1 !== mes) return "";
  return `${DIAS[fecha.getUTCDay()]} ${fecha.getUTCDate()} ${MESES[mes - 1]}`;
}

/** Cuánto se corre la rejilla del calendario al entrar, en píxeles. */
export const ENTRADA_DEL_CALENDARIO_PX = 24;

/**
 * Desde dónde entra la rejilla al cambiar de mes (o de semana) con las
 * flechas: desde la derecha (+24) si se avanzó, desde la izquierda (−24) si se
 * retrocedió, y sin movimiento si no cambió. Compara dos claves del mismo
 * formato («2026-12» o «2026-12-02»), que se ordenan como texto.
 */
export function entradaDelCalendario(antes: string, despues: string): number {
  if (despues > antes) return ENTRADA_DEL_CALENDARIO_PX;
  if (despues < antes) return -ENTRADA_DEL_CALENDARIO_PX;
  return 0;
}
