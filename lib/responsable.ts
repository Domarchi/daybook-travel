// Quién responde por los datos que usa Daybook Travel. La política de
// privacidad lo nombra porque así lo pide toda política, y porque Meta, para
// verificar el negocio dueño del bot de WhatsApp, exige que su nombre legal
// aparezca en el sitio. El nombre no va en el repositorio (es público): vive en
// la variable PRIVACIDAD_RESPONSABLE de Vercel y la página lo lee al compilar.
// Sin la variable, la sección no aparece.

export function responsableDelTratamiento(valor: string | undefined): string | null {
  const nombre = (valor ?? "").replace(/\s+/g, " ").trim();
  return nombre.length > 0 ? nombre : null;
}
