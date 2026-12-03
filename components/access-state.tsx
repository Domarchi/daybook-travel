"use client";

import { RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingMark } from "@/components/ui/dialog-parts";
import { StatePanel, StateText, StateTitle } from "@/components/ui/state-panel";
import { useApp } from "../app/store";

export default function AccessState() {
  const { accessStatus, cargaSinConexion, reload } = useApp();

  return (
    <StatePanel as="section" aria-live="polite">
      {accessStatus === "checking" ? (
        <>
          <LoadingMark />
          <StateTitle as="h1">Comprobando tu acceso…</StateTitle>
        </>
      ) : accessStatus === "error" ? (
        <>
          <RefreshCw size={25} />
          <StateTitle as="h1">No se pudo cargar la información</StateTitle>
          <StateText>
            {cargaSinConexion
              ? "Revisa la conexión e intenta de nuevo."
              : "Falló el servidor, no tu conexión. Intenta de nuevo en unos minutos."}
          </StateText>
          <Button type="button" variant="primary" onClick={reload}>
            Reintentar
          </Button>
        </>
      ) : (
        <>
          <Users size={25} />
          <StateTitle as="h1">Tu cuenta todavía no está habilitada</StateTitle>
          <StateText>
            Solicita al responsable de Daybook Travel que agregue tu correo al
            equipo.
          </StateText>
          <Button type="button" onClick={reload}>
            Volver a comprobar
          </Button>
        </>
      )}
    </StatePanel>
  );
}
