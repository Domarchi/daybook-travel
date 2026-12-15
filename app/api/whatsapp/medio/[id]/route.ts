// Una foto o un PDF que mandó un trabajador, para verlo desde la bandeja. El
// archivo no se guarda en Travel: se le pide a Meta (que lo conserva unos 30
// días) solo si el id está en una novedad que quien pregunta puede leer.
import { esMiembro, medioDeNovedad } from "../../_dependencias";

export const dynamic = "force-dynamic";

const json = (cuerpo: unknown, status: number) => Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });

// El tipo va escrito a mano y no con RouteContext<…>: ese lo genera Next al
// compilar, y el CI corre `tsc` antes que `next build`.
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const m = /^Bearer\s+(\S+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  if (!m) return json({ error: "Inicia sesión." }, 401);
  if (!/^[0-9A-Za-z_.-]{1,128}$/.test(id)) return json({ error: "No encontrado." }, 404);
  if (!(await esMiembro(m[1]).catch(() => false))) return json({ error: "Tu cuenta no tiene acceso a Travel." }, 403);
  try {
    const medio = await medioDeNovedad(m[1], id);
    if (!medio) return json({ error: "No encontrado." }, 404);
    // Solo imágenes y PDF, y nunca interpretados por el navegador como página.
    const tipo = /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(medio.tipo) ? medio.tipo : "application/octet-stream";
    return new Response(medio.bytes, {
      headers: {
        "Content-Type": tipo,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch {
    return json({ error: "Meta ya no tiene ese archivo o no respondió." }, 502);
  }
}
