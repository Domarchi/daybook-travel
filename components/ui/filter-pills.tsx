"use client";

// El grupo de filtros en forma de pastillas: Activas, 4×3, 10×10, etc.
// Se desplaza a lo ancho cuando no caben, y en pantalla angosta ocupa todo.
//
// Hay dos variantes, y la diferencia no es capricho: viene del CSS viejo, donde
// `.filter-pills` (Personas) y `.shift-filter` (el calendario) compartían la
// caja pero no los botones.
//
//   lista     el filtro de Personas. La pastilla encendida va en gris, y en
//             pantalla angosta cada una conserva su ancho y la fila se desliza.
//
//   jornadas  el filtro del calendario. La pastilla encendida toma el color de
//             su turno —naranja el 4×3, azul el 10×10— porque ahí el color
//             significa algo: es el mismo con el que están pintados los días.
//             En angosto se reparten el ancho en partes iguales.
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { tonoDeJornada } from "@/components/ui/shift-badge";
import { useFondoDelSegmentado } from "@/components/ui/use-movimiento";

// El fondo y el borde de la pastilla encendida no van en el botón: los pinta un
// solo fondo que se desliza hasta la opción elegida (`.db-seg-thumb` de
// @daybook/design 0.11). El botón encendido queda transparente y conserva el
// color del texto.
const FONDO = {
  neutro: "border-line [--db-seg-thumb-bg:var(--surface-soft)]",
  four: "border-four-line [--db-seg-thumb-bg:var(--four-soft)]",
  ten: "border-ten-line [--db-seg-thumb-bg:var(--ten-soft)]",
  manual: "border-line-strong [--db-seg-thumb-bg:var(--surface-raised)]",
};

const TEXTO = {
  neutro: "text-foreground",
  four: "text-four",
  ten: "text-ten",
  manual: "text-foreground",
};

export function FilterPills({
  opciones,
  valor,
  onCambio,
  label,
  className,
  variante = "lista",
}: {
  opciones: string[];
  valor: string;
  onCambio: (opcion: string) => void;
  label: string;
  className?: string;
  variante?: "lista" | "jornadas";
}) {
  const jornadas = variante === "jornadas";
  const fondo = useFondoDelSegmentado(valor);
  const tonoDe = (opcion: string) => {
    const tono = jornadas ? tonoDeJornada(opcion) : "pending";
    return jornadas && tono !== "pending" ? tono : "neutro";
  };
  return (
    <div
      aria-label={label}
      className={cn(
        "db-seg flex items-center gap-[3px] rounded-md border border-line bg-bg p-[3px] [--db-seg-inset:3px]",
        "overflow-x-auto",
        "max-[760px]:w-full",
        className,
      )}
    >
      <span
        ref={fondo}
        aria-hidden="true"
        className={cn(
          "db-seg-thumb border rounded-[var(--db-button-radius)]!",
          FONDO[tonoDe(valor)],
        )}
      />
      {opciones.map((opcion) => (
        <Button
          type="button"
          key={opcion}
          aria-pressed={valor === opcion}
          onClick={() => onCambio(opcion)}
          className={cn(
            "min-h-11 px-[11px] text-caption leading-[1.2]",
            "max-[760px]:flex-[0_0_auto]",
            "border-transparent bg-transparent",
            valor === opcion ? TEXTO[tonoDe(opcion)] : "text-muted",
          )}
        >
          {opcion}
        </Button>
      ))}
    </div>
  );
}
