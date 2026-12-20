import type { Metadata } from "next";
import BrandIdentity from "@/components/ui/brand-identity";
import { responsableDelTratamiento } from "@/lib/responsable";

// La política de privacidad. Pública y sin sesión: Meta la exige para publicar
// la app del bot de WhatsApp, y es la que se le muestra a un trabajador que
// pregunta qué se hace con sus datos. Si cambia lo que la aplicación guarda o a
// quién se lo manda, se actualiza aquí y la fecha de abajo.
export const metadata: Metadata = {
  title: "Privacidad · Daybook Travel",
  description: "Qué datos usa Daybook Travel, para qué y con quién se comparten.",
};

const ACTUALIZADA = "20 de diciembre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="text-body leading-[1.3] font-semibold text-foreground">{titulo}</h2>
      {children}
    </section>
  );
}

function Lista({ children }: { children: React.ReactNode }) {
  return <ul className="grid list-disc gap-1 pl-5 text-foreground-soft">{children}</ul>;
}

export default function Page() {
  // Se lee al compilar: el nombre no está en el repositorio (ver lib/responsable.ts).
  const responsable = responsableDelTratamiento(process.env.PRIVACIDAD_RESPONSABLE);

  return (
    <main className="grid min-h-screen grid-rows-[auto_1fr] bg-bg px-4 pb-10">
      <header className="mx-auto flex w-full max-w-[680px] min-h-16 items-center border-b border-line py-3">
        <BrandIdentity />
      </header>
      <article className="mx-auto grid w-full max-w-[680px] gap-6 pt-6 text-meta leading-[1.55] text-foreground-soft">
        <div className="grid gap-1">
          <h1 className="text-title leading-[1.2] font-semibold text-foreground">Política de privacidad</h1>
          <p className="text-muted">Actualizada el {ACTUALIZADA}.</p>
        </div>

        <p>
          Daybook Travel es la herramienta interna con que la coordinación de traslados organiza los turnos y
          los pasajes aéreos del personal de la obra en Copiapó. Incluye «Mis vuelos», donde cada trabajador ve
          sus propios viajes, y un canal de WhatsApp por el que recibe avisos de sus vuelos y puede responder.
          Aquí se explica qué datos usa, para qué y con quién se comparten.
        </p>

        <Seccion titulo="Qué datos usamos">
          <Lista>
            <li>
              <strong className="text-foreground">De cada trabajador:</strong> nombre, RUT, turno, fechas de
              subida y bajada, y los datos de sus viajes (fecha, ruta, vuelo, hora y código de reserva). El
              teléfono y el correo son opcionales y sirven solo para los avisos.
            </li>
            <li>
              <strong className="text-foreground">De la acreditación:</strong> la fecha de vencimiento de los
              documentos que exige la obra.
            </li>
            <li>
              <strong className="text-foreground">Por WhatsApp:</strong> el número, los mensajes que el
              trabajador manda y los que recibe, y sus confirmaciones de viaje. Las fotos y los PDF que manda
              quedan guardados en WhatsApp (Meta los conserva unos 30 días); Travel guarda solo la referencia
              para abrirlos.
            </li>
            <li>
              <strong className="text-foreground">De la coordinación:</strong> el correo con que entra cada
              persona autorizada y quién hizo cada cambio.
            </li>
          </Lista>
        </Seccion>

        <Seccion titulo="Para qué los usamos">
          <p>Solo para organizar los viajes de la obra:</p>
          <Lista>
            <li>planificar los turnos y pedir los pasajes a la agencia;</li>
            <li>avisarle al trabajador el día antes de su vuelo, cuando se emite su pasaje y cuando su viaje cambia o se anula;</li>
            <li>registrar que el trabajador confirmó su viaje o avisó un problema, para que la coordinación lo revise;</li>
            <li>mostrarle a cada trabajador sus propios vuelos.</li>
          </Lista>
          <p>No usamos los datos para publicidad y no los vendemos.</p>
        </Seccion>

        <Seccion titulo="Lectura con inteligencia artificial">
          <p>
            Cuando un trabajador escribe un mensaje libre o manda un PDF por WhatsApp, un modelo de inteligencia
            artificial (Claude, de Anthropic) lo lee para entender qué necesita. Antes de enviárselo quitamos el
            nombre, el RUT, el correo, el teléfono y los montos, y el código de reserva y el vuelo viajan como
            marcas que el modelo no puede leer. Las fotos no se le envían. Lo que el modelo entiende es solo una
            propuesta: una persona de la coordinación la revisa antes de cambiar un viaje.
          </p>
        </Seccion>

        <Seccion titulo="Con quién se comparten">
          <Lista>
            <li>con la agencia de viajes y la aerolínea, lo necesario para emitir cada pasaje;</li>
            <li>
              con los servicios que hacen funcionar la aplicación, cada uno solo para su tarea: Supabase (base de
              datos), Vercel (alojamiento), Meta (WhatsApp), Resend (correo) y Anthropic (lectura con IA, con los
              datos ya enmascarados).
            </li>
          </Lista>
          <p>No se entregan a nadie más, salvo que la ley lo exija.</p>
        </Seccion>

        <Seccion titulo="Cómo se protegen y cuánto se guardan">
          <p>
            Solo entran a Travel las personas que la coordinación autoriza, y cada trabajador ve únicamente sus
            propios vuelos. Cada cambio queda registrado con quién lo hizo, para poder reconstruir por qué se
            compró o se cambió un pasaje. Por eso los registros se conservan mientras sirvan a la operación de la
            obra y a sus obligaciones.
          </p>
        </Seccion>

        <Seccion titulo="Tus derechos">
          <p>
            Puedes pedir ver los datos que tenemos sobre ti, corregirlos o que dejemos de usarlos. Si ya no
            quieres recibir mensajes por WhatsApp, avísale a la coordinación de traslados (por el mismo WhatsApp o
            en persona): se quita tu teléfono de la ficha y dejas de recibirlos. El registro de los cambios
            conserva constancia de que se hizo.
          </p>
        </Seccion>

        {responsable ? (
          <Seccion titulo="Responsable de los datos">
            <p>
              El responsable del tratamiento de los datos de Daybook Travel es{" "}
              <strong className="text-foreground">{responsable}</strong>, que opera la aplicación para la
              coordinación de traslados de la obra.
            </p>
          </Seccion>
        ) : null}

        <Seccion titulo="Contacto">
          <p>
            Para cualquier pregunta sobre esta política, escribe al WhatsApp de Daybook Travel o habla con la
            coordinación de traslados de la obra.
          </p>
        </Seccion>
      </article>
    </main>
  );
}
