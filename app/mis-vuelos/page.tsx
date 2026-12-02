import type { Metadata } from "next";
import { connection } from "next/server";
import MisVuelosView from "@/components/mis-vuelos-view";
import { canalesDeRecordatorio } from "@/lib/recordatorios-handler";

// La pantalla del trabajador: solo sus vuelos, con RUT y código. Aparte de la
// de la coordinación (app/page.tsx), sin su store ni su sesión.
export const metadata: Metadata = {
  title: "Mis vuelos · Daybook Travel",
  description: "Tus vuelos de obra, con fecha, vuelo, hora y código de reserva.",
};

export default async function Page() {
  // Por qué canales sale el recordatorio se lee al pedir la página, no al
  // compilar: así refleja las variables del despliegue. A la pantalla solo
  // llegan dos sí o no, nunca los valores.
  await connection();
  return <MisVuelosView canales={canalesDeRecordatorio(process.env)} />;
}
