// La migración 017 (bot de WhatsApp) contra un PostgreSQL de verdad, con los
// permisos que Supabase pone por omisión a lo nuevo en `public`.
//
// Lo que importa: que el navegador no puede llamar a las funciones del servidor
// ni escribir en las tablas nuevas; que un miembro lee y solo un administrador
// resuelve; que un mensaje repetido de Meta no se procesa dos veces; que nadie
// confirma ni avisa sobre un viaje ajeno; que el trigger encola los avisos que
// tocan y ninguno más; y que confirmar no edita el viaje.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runCommand, runWithinDeadline } from "./travel-agent-postgres-runner.ts";
import { docker, psql, requireDocker, waitForPostgres } from "./postgres-docker.ts";

const NOMBRES = [
  "initial", "integrity", "excel_sync", "completed_trip_status",
  "dias_de_viaje", "ventana_de_compra", "sin_turno", "trip_proposal_apply", "accesos",
];
const previas = NOMBRES.map((nombre, index) =>
  new URL(`../supabase/${String(index + 1).padStart(3, "0")}_${nombre}.sql`, import.meta.url),
);
const misVuelos = new URL("../supabase/016_mis_vuelos.sql", import.meta.url);
const migracion = new URL("../supabase/017_bot_whatsapp.sql", import.meta.url);

const ADMIN = "admin@example.test";
const ID_ADMIN = "11111111-1111-1111-1111-111111111111";
const MIEMBRO = "miembro@example.test";
const ID_MIEMBRO = "22222222-2222-2222-2222-222222222222";
const PERSONA_A = "aaaaaaaa-0000-0000-0000-000000000001";
const PERSONA_B = "bbbbbbbb-0000-0000-0000-000000000002";
const PERSONA_C = "cccccccc-0000-0000-0000-000000000003";
const VIAJE_A1 = "a1a1a1a1-0000-0000-0000-000000000001";
const VIAJE_A2 = "a2a2a2a2-0000-0000-0000-000000000002";
const VIAJE_B1 = "b1b1b1b1-0000-0000-0000-000000000001";
const WA_A = "56911111111";

test("017 bot de WhatsApp: el servidor escribe por funciones, los miembros leen y el trigger encola avisos", { timeout: 120_000 }, async (t) => {
  if (!await requireDocker(t)) return;

  const container = `travel-whatsapp-${process.pid}-${Date.now()}`;
  t.after(async () => {
    const cleanup = await runCommand("docker", ["rm", "-f", container], { timeoutMs: 30_000 });
    assert.equal(cleanup.status, 0, `rm -f ${container}\n${cleanup.stdout}\n${cleanup.stderr}`);
  });

  await runWithinDeadline(110_000, async (signal) => {
    await docker(["run", "--rm", "-d", "--name", container, "-e", "POSTGRES_PASSWORD=postgres", "postgres:16-alpine"], undefined, 30_000, signal);
    await waitForPostgres(container, signal);

    await psql(container, `
      create schema auth;
      create role anon;
      create role authenticated;
      create role service_role;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.current_user_id', true), '')::uuid
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select jsonb_build_object('email', nullif(current_setting('app.current_user_email', true), ''))
      $$;
    `, signal);

    for (const archivo of previas.slice(0, 8)) await psql(container, await readFile(archivo, "utf8"), signal);
    await psql(container, `insert into public.members (email) values ('${ADMIN}'), ('${MIEMBRO}');`, signal);
    await psql(container, await readFile(previas[8], "utf8"), signal);
    await psql(container, `update public.members set role = 'admin' where email = '${ADMIN}';`, signal);
    await psql(container, `
      grant usage on schema public to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    `, signal);
    await psql(container, await readFile(misVuelos, "utf8"), signal);
    await psql(container, await readFile(migracion, "utf8"), signal);

    const hoy = `(now() at time zone 'America/Santiago')::date`;
    // A tiene teléfono; B no; C tiene el mismo teléfono que... nadie (otro número).
    // Viajes de A: A1 mañana con reserva; A2 en 8 días, planificado sin reserva.
    await psql(container, `
      insert into public.people (id, name, origin, destination, shift, start_date, phone) values
        ('${PERSONA_A}', 'Trabajador A', 'Santiago', 'Copiapó', 'Sin turno', current_date - 200, '+${WA_A}'),
        ('${PERSONA_B}', 'Trabajador B', 'La Serena', 'Copiapó', 'Sin turno', current_date - 200, null),
        ('${PERSONA_C}', 'Trabajador C', 'Santiago', 'Copiapó', 'Sin turno', current_date - 200, '+56933333333');
      insert into public.trips (id, person_id, date, direction, origin, destination, requested_time, status, pnr, flight, amount, notes) values
        ('${VIAJE_A1}', '${PERSONA_A}', ${hoy} + 1, 'SUBIDA', 'Santiago', 'Copiapó', '08:30', 'Emitido', 'ABC123', 'LA 340', 99999, 'nota interna'),
        ('${VIAJE_A2}', '${PERSONA_A}', ${hoy} + 8, 'BAJADA', 'Copiapó', 'Santiago', null, 'Planificado', '', '', null, ''),
        ('${VIAJE_B1}', '${PERSONA_B}', ${hoy} + 1, 'SUBIDA', 'La Serena', 'Copiapó', null, 'Emitido', 'XYZ789', 'H2 100', 50000, '');
    `, signal);

    const como = (rol: string, sql: string, quien: { id: string; email: string } | null = null) => `
      set app.current_user_id = '${quien?.id ?? ""}';
      set app.current_user_email = '${quien?.email ?? ""}';
      set role ${rol};
      ${sql}
    `;
    const admin = { id: ID_ADMIN, email: ADMIN };
    const miembro = { id: ID_MIEMBRO, email: MIEMBRO };
    const consulta = async (rol: string, sql: string, quien: { id: string; email: string } | null = null) =>
      (await psql(container, como(rol, sql, quien), signal)).trim();
    const servicio = async (sql: string) => consulta("service_role", sql);
    const json = async (sql: string) => JSON.parse(await servicio(sql));
    const falla = async (rol: string, sql: string, patron: RegExp, quien: { id: string; email: string } | null = null) => {
      const resultado = await runCommand(
        "docker",
        ["exec", "-i", container, "psql", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
        { input: como(rol, sql, quien), timeoutMs: 30_000, signal },
      );
      assert.notEqual(resultado.status, 0, `debía fallar: ${sql}`);
      assert.match(resultado.stderr, patron, sql);
    };
    const sql = async (texto: string) => (await psql(container, texto, signal)).trim();

    // 0. Insertar A1 con reserva encoló «emitido»; B no tiene teléfono y A2 no tiene reserva.
    assert.equal(await sql(`select string_agg(kind || ':' || trip_id, ',') from public.whatsapp_outbox;`), `emitido:${VIAJE_A1}`);

    // 1. El navegador no llama a ninguna función del servidor, con sesión o sin ella.
    const delServidor = [
      `public.wa_receive('m', '${WA_A}', 'texto', 'hola', '{}')`,
      `public.wa_log_outgoing('${WA_A}', null, null, 'texto', 'x', '{}', null)`,
      `public.wa_trips('${PERSONA_A}')`,
      `public.wa_confirm('${PERSONA_A}', '${VIAJE_A1}', null)`,
      `public.wa_report('${PERSONA_A}', null, 'problema', 'x', '{}', '[]', null)`,
      `public.wa_report_detail('${PERSONA_A}', '${PERSONA_A}', 'x', '{}', '[]')`,
      `public.wa_set_state('${WA_A}', null, null, null, null, 30)`,
      `public.wa_ai_reserve('${PERSONA_A}', 5)`,
      `public.wa_outbox_claim(10)`,
      `public.wa_outbox_mark('{}', 'enviado', '')`,
    ];
    for (const llamada of delServidor) {
      await falla("anon", `select ${llamada};`, /permission denied/);
      await falla("authenticated", `select ${llamada};`, /permission denied/, admin);
    }

    // 2. Tablas: sin sesión no se lee nada; un miembro lee las cuatro de la
    //    bandeja y ninguna de las cuentas; nadie escribe directo.
    for (const tabla of ["whatsapp_messages", "worker_reports", "trip_confirmations", "whatsapp_outbox", "whatsapp_state", "whatsapp_ai_usage"]) {
      await falla("anon", `select count(*) from public.${tabla};`, /permission denied/);
    }
    for (const tabla of ["whatsapp_messages", "worker_reports", "trip_confirmations", "whatsapp_outbox"]) {
      assert.match(await consulta("authenticated", `select count(*) from public.${tabla};`, miembro), /^\d+$/);
      await falla("authenticated", `delete from public.${tabla};`, /permission denied/, admin);
    }
    for (const tabla of ["whatsapp_state", "whatsapp_ai_usage"]) {
      await falla("authenticated", `select count(*) from public.${tabla};`, /permission denied/, admin);
    }
    await falla("authenticated", `insert into public.worker_reports (person_id, kind) values ('${PERSONA_A}', 'problema');`, /permission denied/, admin);
    await falla("authenticated", `insert into public.trip_confirmations (trip_id, person_id, snapshot) values ('${VIAJE_A1}', '${PERSONA_A}', '{}');`, /permission denied/, admin);
    await falla("authenticated", `update public.whatsapp_outbox set status = 'enviado';`, /permission denied/, admin);
    // Un usuario que no está en la lista no lee nada (RLS).
    assert.equal(await consulta("authenticated", `select count(*) from public.whatsapp_outbox;`, { id: ID_MIEMBRO, email: "otro@example.test" }), "0");

    // 3. Recibir: reconoce al trabajador por su número y no repite un mensaje.
    const r1 = await json(`select public.wa_receive('wamid.1', '${WA_A}', 'texto', 'hola', '{}');`);
    assert.equal(r1.nuevo, true);
    assert.deepEqual(r1.persona, { id: PERSONA_A, nombre: "Trabajador A" });
    assert.equal(r1.espera, null);
    assert.deepEqual(await json(`select public.wa_receive('wamid.1', '${WA_A}', 'texto', 'hola', '{}');`), { nuevo: false });
    const desconocido = await json(`select public.wa_receive('wamid.2', '56999999999', 'texto', 'hola', '{}');`);
    assert.equal(desconocido.nuevo, true);
    assert.equal(desconocido.persona, null);
    // Un número en dos fichas activas no es de ninguna.
    await sql(`update public.people set phone = '+${WA_A}' where id = '${PERSONA_C}';`);
    assert.equal((await json(`select public.wa_receive('wamid.3', '${WA_A}', 'texto', 'hola', '{}');`)).persona, null);
    await sql(`update public.people set phone = '+56933333333' where id = '${PERSONA_C}';`);

    // 4. Sus viajes: solo los suyos, sin monto ni notas.
    const viajes = await json(`select public.wa_trips('${PERSONA_A}');`);
    assert.deepEqual(viajes.viajes.map((v: { id: string }) => v.id), [VIAJE_A1, VIAJE_A2]);
    assert.equal(viajes.viajes[0].confirmado, false);
    const texto = JSON.stringify(viajes);
    for (const ajeno of ["XYZ789", "99999", "nota interna", "Trabajador B"]) assert.ok(!texto.includes(ajeno), ajeno);

    // 5. Confirmar: no edita el viaje, queda la copia y el historial; un viaje
    //    ajeno no se confirma.
    const antes = await sql(`select updated_at || notes from public.trips where id = '${VIAJE_A1}';`);
    assert.equal((await json(`select public.wa_confirm('${PERSONA_A}', '${VIAJE_A1}', '${r1.mensaje}');`)).ok, true);
    assert.equal(await sql(`select updated_at || notes from public.trips where id = '${VIAJE_A1}';`), antes, "confirmar no toca el viaje");
    assert.deepEqual(await json(`select public.wa_confirm('${PERSONA_A}', '${VIAJE_B1}', null);`), { ok: false, motivo: "no_existe" });
    assert.equal((await json(`select public.wa_trips('${PERSONA_A}');`)).viajes[0].confirmado, true);
    assert.equal(await sql(`select count(*) from public.history where entity = 'trip_confirmations';`), "1");

    // 6. Novedades: una sobre un viaje ajeno no entra; el detalle se suma.
    await falla("service_role", `select public.wa_report('${PERSONA_A}', '${VIAJE_B1}', 'no_viajo', 'x', '{}', '[]', null);`, /no es de esa persona/);
    const novedad = await servicio(`select public.wa_report('${PERSONA_A}', '${VIAJE_A1}', 'otra_fecha', 'Me cambiaron el turno', '{"fecha":"2030-01-02"}', '[]', '${r1.mensaje}');`);
    assert.equal(await servicio(`select public.wa_report_detail('${novedad}', '${PERSONA_A}', 'Mejor el martes', '{"hora":"10:00"}', '[{"id":"m1","tipo":"imagen"}]');`), "t");
    // Otra persona no agrega detalle a una novedad ajena.
    assert.equal(await servicio(`select public.wa_report_detail('${novedad}', '${PERSONA_B}', 'x', '{}', '[]');`), "f");
    const fila = JSON.parse(await sql(`select row_to_json(r) from public.worker_reports r where id = '${novedad}';`));
    assert.equal(fila.text, "Me cambiaron el turno\nMejor el martes");
    assert.deepEqual(fila.proposal, { fecha: "2030-01-02", hora: "10:00" });
    assert.equal(fila.media.length, 1);
    assert.equal(fila.status, "pendiente");

    // 7. Estado de la conversación: se lee al recibir y vence.
    await servicio(`select public.wa_set_state('${WA_A}', '${PERSONA_A}', 'detalle', '${novedad}', '${VIAJE_A1}', 30);`);
    const r2 = await json(`select public.wa_receive('wamid.4', '${WA_A}', 'texto', 'algo', '{}');`);
    assert.deepEqual(r2.espera, { tipo: "detalle", novedad, viaje: VIAJE_A1 });
    await sql(`update public.whatsapp_state set expires_at = now() - interval '1 minute';`);
    assert.equal((await json(`select public.wa_receive('wamid.5', '${WA_A}', 'texto', 'algo', '{}');`)).espera, null);

    // 8. Resolver: un miembro común no; un administrador sí, una sola vez;
    //    descartar exige nota.
    await falla("anon", `select public.wa_resolve_report('${novedad}', 'aplicada', '');`, /permission denied/);
    await falla("authenticated", `select public.wa_resolve_report('${novedad}', 'aplicada', '');`, /Solo un administrador/, miembro);
    await falla("authenticated", `select public.wa_resolve_report('${novedad}', 'descartada', '');`, /por qué se descarta/, admin);
    await consulta("authenticated", `select public.wa_resolve_report('${novedad}', 'aplicada', 'Se cambió la fecha');`, admin);
    await falla("authenticated", `select public.wa_resolve_report('${novedad}', 'descartada', 'otra vez');`, /ya fue resuelta/, admin);
    assert.equal(await sql(`select status || ':' || reviewed_by from public.worker_reports where id = '${novedad}';`), `aplicada:${ID_ADMIN}`);
    assert.equal(await sql(`select count(*) from public.history where entity = 'worker_reports' and actor = '${ID_ADMIN}';`), "1");

    // 9. Cupo de IA.
    assert.equal(await servicio(`select public.wa_ai_reserve('${PERSONA_A}', 2);`), "t");
    assert.equal(await servicio(`select public.wa_ai_reserve('${PERSONA_A}', 2);`), "t");
    assert.equal(await servicio(`select public.wa_ai_reserve('${PERSONA_A}', 2);`), "f");

    // 10. El trigger: cambiar la hora de un viaje con reserva encola «cambiado»;
    //     un cambio de equipaje no; dar código a A2 encola «emitido»; anularlo,
    //     «anulado». Un viaje pasado y una ficha sin teléfono no encolan nada.
    const avisos = () => sql(`select coalesce(string_agg(kind, ',' order by created_at), '') from public.whatsapp_outbox where status = 'pendiente' and trip_id <> '${VIAJE_A1}' or (trip_id = '${VIAJE_A1}' and kind <> 'emitido' and status = 'pendiente');`);
    await consulta("authenticated", `update public.trips set baggage = 'Mochila', notes = 'Motivo del cambio: equipaje' where id = '${VIAJE_A1}';`, miembro);
    assert.equal(await avisos(), "");
    await consulta("authenticated", `update public.trips set requested_time = '10:00', notes = 'Motivo del cambio: hora' where id = '${VIAJE_A1}';`, miembro);
    assert.equal(await avisos(), "cambiado");
    // Al cambiar el viaje, la confirmación deja de valer sola.
    assert.equal((await json(`select public.wa_trips('${PERSONA_A}');`)).viajes[0].confirmado, false);
    await consulta("authenticated", `update public.trips set pnr = 'DEF456', status = 'Emitido', notes = 'Motivo del cambio: reserva' where id = '${VIAJE_A2}';`, miembro);
    await consulta("authenticated", `update public.trips set status = 'Anulado', notes = 'Motivo del cambio: no viaja' where id = '${VIAJE_A2}';`, miembro);
    assert.equal(await avisos(), "cambiado,emitido,anulado");
    await consulta("authenticated", `update public.trips set pnr = 'QQQ111', notes = 'Motivo del cambio: reserva' where id = '${VIAJE_B1}';`, miembro);
    await sql(`insert into public.trips (person_id, date, direction, origin, destination, status, pnr) values ('${PERSONA_A}', ${hoy} - 3, 'BAJADA', 'Copiapó', 'Santiago', 'Completado', 'OLD111');`);
    assert.equal(await avisos(), "cambiado,emitido,anulado");

    // 11. Despacho: tomar marca «enviando» (otro despacho no los vuelve a tomar),
    //     y un fallido vuelve a pendiente hasta tres intentos.
    const tomados = await json(`select public.wa_outbox_claim(50);`);
    assert.equal(tomados.avisos.length, 4);
    assert.equal(tomados.avisos[0].persona.telefono, `+${WA_A}`);
    assert.ok(!JSON.stringify(tomados).includes("99999"), "el despacho no lleva montos");
    assert.equal((await json(`select public.wa_outbox_claim(50);`)).avisos.length, 0);
    const ids = tomados.avisos.map((a: { id: string }) => a.id);
    assert.equal(await servicio(`select public.wa_outbox_mark(array['${ids[0]}']::uuid[], 'fallido', 'HTTP 500');`), "1");
    assert.equal(await sql(`select status from public.whatsapp_outbox where id = '${ids[0]}';`), "pendiente");
    assert.equal(await servicio(`select public.wa_outbox_mark(array['${ids.slice(1).join("','")}']::uuid[], 'enviado', '');`), "3");
    await falla("service_role", `select public.wa_outbox_mark('{}', 'borrado', '');`, /no válido/);

    // 12. Mensajes salientes y nada se borra.
    assert.match(await servicio(`select public.wa_log_outgoing('${WA_A}', '${PERSONA_A}', '${VIAJE_A1}', 'plantilla', 'Hola', '{"plantilla":"x"}', 'wamid.out1');`), /^[0-9a-f-]{36}$/);
    assert.equal(await sql(`select count(*) from pg_policies where tablename in ('whatsapp_messages','worker_reports','trip_confirmations','whatsapp_outbox') and cmd <> 'SELECT';`), "0");
  });
});
