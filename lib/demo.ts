// Datos ficticios del botón "Abrir demostración": permiten recorrer la aplicación
// sin credenciales y sin tocar Supabase. Las fechas salen del mismo motor que
// usa la operación real, así que la demostración no puede mentir sobre ellas.
import { addDays } from "./calendar.ts";
import { movimientos } from "./cycles.ts";
import { localDate, nextWeekday } from "./format.ts";
import type { DocumentoDePersona, TipoDeDocumento } from "./accreditation.ts";
import type { Person, Trip } from "./types.ts";
import type { Confirmacion, Novedad } from "./bandeja.ts";

export function makeDemoPeople(): Person[] {
  const firstMonday = nextWeekday(localDate(), 1);
  return [
    {
      id: "p1",
      name: "Persona de ejemplo 1",
      origin: "Santiago",
      destination: "Copiapó",
      shift: "4×3",
      start_date: firstMonday,
      end_date: null,
      up_weekday: 1,
      down_weekday: 4,
      baggage: "Mochila",
      active: true,
      // RUT y teléfono de prueba (no son de nadie): con ellos la ficha muestra
      // el acceso a Mis vuelos y el botón de WhatsApp.
      rut: "11111111-1",
      phone: "+56900000000",
    },
    {
      id: "p2",
      name: "Persona de ejemplo 2",
      origin: "Concepción",
      destination: "Copiapó",
      shift: "10×10",
      start_date: firstMonday,
      end_date: null,
      baggage: "Maleta en bodega",
      active: true,
    },
    {
      id: "p3",
      name: "Jefatura de ejemplo",
      origin: "Santiago",
      destination: "Copiapó",
      shift: "Sin turno",
      start_date: localDate(),
      end_date: null,
      baggage: "Maleta de cabina",
      active: true,
    },
  ];
}

export function makeDemoTrips(people: Person[]): Trip[] {
  const firstMonday = people[0].start_date;
  const fourByThree = movimientos(people[0], addDays(firstMonday, 35)).map(
    (row, index) => ({
      id: "t" + index,
      person_id: "p1",
      ...row,
      origin: row.direction === "SUBIDA" ? "Santiago" : "Copiapó",
      destination: row.direction === "SUBIDA" ? "Copiapó" : "Santiago",
      requested_time: index === 0 ? "08:30" : null,
      baggage: "Mochila",
      status:
        index === 0 ? "Solicitado" : index === 1 ? "Emitido" : "Planificado",
      pnr: index === 1 ? "DEMO01" : "",
      flight: index === 1 ? "LA 112" : "",
      amount: index === 1 ? 84990 : null,
      notes: "",
    }),
  );
  // El 10×10 tambien sale del motor: antes eran dos viajes escritos a mano.
  const tenByTen: Trip[] = movimientos(people[1], addDays(firstMonday, 35)).map(
    (row, index) => ({
      id: "t-10x10-" + index,
      person_id: "p2",
      ...row,
      origin: row.direction === "SUBIDA" ? "Concepción" : "Copiapó",
      destination: row.direction === "SUBIDA" ? "Copiapó" : "Concepción",
      requested_time: index === 0 ? "09:00" : index === 1 ? "17:00" : null,
      baggage: "Maleta en bodega",
      status: "Planificado",
      pnr: "",
      flight: "",
      amount: null,
      notes: "",
    }),
  );
  // La jefatura no tiene ciclo: sus dos movimientos se cargan manualmente.
  const manual: Trip[] = [
    {
      id: "t-manual-up",
      person_id: "p3",
      date: addDays(firstMonday, 2),
      direction: "SUBIDA",
      origin: "Santiago",
      destination: "Copiapó",
      requested_time: "10:15",
      baggage: "Maleta de cabina",
      status: "Planificado",
      pnr: "",
      flight: "",
      amount: null,
      notes: "Visita mensual de jefatura",
    },
    {
      id: "t-manual-down",
      person_id: "p3",
      date: addDays(firstMonday, 4),
      direction: "BAJADA",
      origin: "Copiapó",
      destination: "Santiago",
      requested_time: "18:30",
      baggage: "Maleta de cabina",
      status: "Planificado",
      pnr: "",
      flight: "",
      amount: null,
      notes: "Regreso de visita mensual",
    },
  ];
  return [...fourByThree, ...tenByTen, ...manual].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

// Documentos de la demostración: uno vigente, uno vencido y uno sin registrar,
// para que el manifiesto muestre de verdad cómo se ve cada caso.
export function makeDemoDocumentTypes(): TipoDeDocumento[] {
  return [
    { id: "d-cedula", name: "Cédula de identidad", active: true },
    { id: "d-medico", name: "Examen médico", active: true },
    { id: "d-induccion", name: "Inducción de seguridad", active: true },
  ];
}

export function makeDemoDocuments(
  people: Person[],
  tipos: TipoDeDocumento[],
): DocumentoDePersona[] {
  const hoy = localDate();
  const lejos = addDays(hoy, 400);
  const [cedula, medico, induccion] = tipos;
  return [
    // La persona 1 está al día.
    { person_id: people[0].id, type_id: cedula.id, expires_on: lejos },
    { person_id: people[0].id, type_id: medico.id, expires_on: lejos },
    { person_id: people[0].id, type_id: induccion.id, expires_on: lejos },
    // La persona 2 tiene el examen médico vencido.
    { person_id: people[1].id, type_id: cedula.id, expires_on: lejos },
    { person_id: people[1].id, type_id: medico.id, expires_on: addDays(hoy, -20) },
    { person_id: people[1].id, type_id: induccion.id, expires_on: lejos },
    // La jefatura no tiene registrada la inducción.
    { person_id: people[2].id, type_id: cedula.id, expires_on: lejos },
    { person_id: people[2].id, type_id: medico.id, expires_on: lejos },
  ];
}

// El bot de WhatsApp en la demostración: la persona 1 (la que tiene teléfono)
// confirmó su viaje emitido y mandó dos novedades que esperan revisión; una
// tercera ya se descartó. Así la bandeja y la pastilla «Confirmado» se ven sin
// Supabase ni Meta.
export function makeDemoBandeja(trips: Trip[]): { novedades: Novedad[]; confirmaciones: Confirmacion[] } {
  const ahora = Date.now();
  const hace = (horas: number) => new Date(ahora - horas * 3_600_000).toISOString();
  const dePersona1 = trips.filter((trip) => trip.person_id === "p1");
  const solicitado = dePersona1.find((trip) => trip.status === "Solicitado");
  const emitido = dePersona1.find((trip) => trip.status === "Emitido");
  const planificado = dePersona1.find((trip) => trip.status === "Planificado" && trip.direction === "SUBIDA");
  const novedades: Novedad[] = [];
  if (planificado) {
    novedades.push({
      id: "wa-otra-fecha",
      person_id: "p1",
      trip_id: planificado.id,
      kind: "otra_fecha",
      text: "Me cambiaron el turno, subo un día después.",
      proposal: { fecha: addDays(planificado.date, 1), resumen: "Sube un día después porque le cambiaron el turno." },
      media: [],
      status: "pendiente",
      resolution_note: "",
      reviewed_at: null,
      created_at: hace(5),
    });
  }
  if (solicitado) {
    novedades.push({
      id: "wa-pasaje",
      person_id: "p1",
      trip_id: solicitado.id,
      kind: "datos_pasaje",
      text: "Código DEMO02, vuelo LA 345 a las 7:45",
      proposal: { reserva: "DEMO02", vuelo: "LA 345", hora: "07:45", resumen: "Mandó el código, el vuelo y la hora de su pasaje." },
      media: [],
      status: "pendiente",
      resolution_note: "",
      reviewed_at: null,
      created_at: hace(2),
    });
  }
  novedades.push({
    id: "wa-descartada",
    person_id: "p1",
    trip_id: null,
    kind: "problema",
    text: "¿Me pueden dar asiento en la ventana?",
    proposal: {},
    media: [],
    status: "descartada",
    resolution_note: "Lo elige el trabajador al hacer el check-in.",
    reviewed_at: hace(20),
    created_at: hace(26),
  });
  const confirmaciones: Confirmacion[] = emitido
    ? [
        {
          trip_id: emitido.id,
          created_at: hace(30),
          snapshot: {
            fecha: emitido.date,
            hora: emitido.requested_time ? emitido.requested_time.slice(0, 5) : null,
            vuelo: emitido.flight.trim().toUpperCase(),
            reserva: emitido.pnr.trim().toUpperCase(),
          },
        },
      ]
    : [];
  return { novedades, confirmaciones };
}
