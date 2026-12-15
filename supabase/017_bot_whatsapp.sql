begin;

-- Bot de WhatsApp de dos vías (diciembre de 2026, ver docs/whatsapp-bot.md).
--
-- El trabajador recibe avisos (el día antes, al emitirse su pasaje, al cambiar
-- o anularse su viaje) y contesta por WhatsApp: confirma que viaja, avisa un
-- cambio, manda los datos de su pasaje o pregunta por sus vuelos. Lo que dice
-- entra a Travel así:
--
--   * «Confirmo» queda en `trip_confirmations`, sin tocar `trips`:
--     `validate_trip()` exige motivo para editar un viaje, y una confirmación no
--     es un cambio del viaje. Se guarda una copia de fecha, hora, vuelo y
--     reserva: si el viaje cambia después, la pantalla deja de decir
--     «Confirmado» sola, sin borrar nada.
--   * Todo lo demás es una novedad en `worker_reports`, la bandeja. Un
--     administrador la aplica (el navegador edita el viaje por la vía normal,
--     con motivo automático), la resuelve a mano o la descarta. Ninguna novedad
--     cambia un viaje por sí sola.
--
-- Reglas de siempre:
--   * Nadie borra nada: no hay DELETE en ninguna tabla nueva.
--   * `worker_reports` y `trip_confirmations` pasan por audit_change(). Los
--     mensajes (`whatsapp_messages`) son ellos mismos un registro que solo
--     crece; la cola de avisos sale de cambios de viajes que ya están en el
--     historial; el estado de la conversación y el cupo de IA son cuentas, como
--     `bita_usage` (014). Auditarlos sería una fila de historial por mensaje.
--   * El servidor (el webhook de WhatsApp y el despacho de avisos) escribe solo
--     con las funciones `wa_*`, que ejecuta únicamente `service_role`. El
--     navegador no puede llamarlas.
--   * Los miembros leen con RLS. Resolver una novedad exige `is_admin()`.
--
-- La base es compartida con Daybook Asistencia: todo es nuevo y con nombre de
-- Travel; lo único que toca de lo existente es un trigger nuevo sobre `trips`
-- que encola avisos. Se registra como travel_017_bot_whatsapp.

-- ---------------------------------------------------------------------------
-- Mensajes que entran y salen.

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  -- El id que pone Meta. Único: si Meta reintenta la entrega, el mensaje no se
  -- procesa dos veces. Un saliente que falló no tiene.
  wa_message_id text unique,
  direction text not null check (direction in ('entrante', 'saliente')),
  -- El número en el formato de Meta: solo dígitos, con código de país.
  wa_id text not null check (wa_id ~ '^[0-9]{6,20}$'),
  -- Null si el número no está en ninguna ficha activa (o en más de una).
  person_id uuid references public.people(id),
  trip_id uuid references public.trips(id),
  kind text not null check (length(kind) between 1 and 40),
  body text not null default '' check (length(body) <= 4096),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_messages_person_idx on public.whatsapp_messages (person_id, created_at desc);
create index if not exists whatsapp_messages_wa_idx on public.whatsapp_messages (wa_id, created_at desc);
alter table public.whatsapp_messages enable row level security;
revoke all on public.whatsapp_messages from public, anon, authenticated;
grant select on public.whatsapp_messages to authenticated;
drop policy if exists whatsapp_messages_read on public.whatsapp_messages;
create policy whatsapp_messages_read on public.whatsapp_messages
  for select to authenticated using (public.is_member());

-- ---------------------------------------------------------------------------
-- La bandeja: lo que el trabajador avisó y espera revisión.

create table if not exists public.worker_reports (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id),
  trip_id uuid references public.trips(id),
  message_id uuid references public.whatsapp_messages(id),
  kind text not null check (kind in ('no_viajo', 'otra_fecha', 'problema', 'datos_pasaje')),
  text text not null default '' check (length(text) <= 4096),
  -- Lo que se propone cambiar en el viaje: {fecha, hora, vuelo, reserva,
  -- resumen}. Lo arma el servidor (con o sin IA); la pantalla lo valida de
  -- nuevo antes de aplicarlo.
  proposal jsonb not null default '{}'::jsonb check (jsonb_typeof(proposal) = 'object'),
  -- Fotos y PDF que mandó: solo el id de Meta, el tipo y el nombre. El archivo
  -- no se guarda aquí; quien revisa lo pide a Meta mientras Meta lo conserva.
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  status text not null default 'pendiente' check (status in ('pendiente', 'aplicada', 'descartada')),
  resolution_note text not null default '' check (length(resolution_note) <= 500),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'pendiente') = (reviewed_at is null))
);
create index if not exists worker_reports_status_idx on public.worker_reports (status, created_at desc);
alter table public.worker_reports enable row level security;
revoke all on public.worker_reports from public, anon, authenticated;
grant select on public.worker_reports to authenticated;
drop policy if exists worker_reports_read on public.worker_reports;
create policy worker_reports_read on public.worker_reports
  for select to authenticated using (public.is_member());
drop trigger if exists worker_reports_audit on public.worker_reports;
create trigger worker_reports_audit
  after insert or update on public.worker_reports
  for each row execute function public.audit_change();

-- ---------------------------------------------------------------------------
-- «Confirmo»: una fila por confirmación, con la copia del viaje de ese momento.

create table if not exists public.trip_confirmations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id),
  person_id uuid not null references public.people(id),
  message_id uuid references public.whatsapp_messages(id),
  -- {fecha, hora, vuelo, reserva} del viaje al confirmar.
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists trip_confirmations_trip_idx on public.trip_confirmations (trip_id, created_at desc);
alter table public.trip_confirmations enable row level security;
revoke all on public.trip_confirmations from public, anon, authenticated;
grant select on public.trip_confirmations to authenticated;
drop policy if exists trip_confirmations_read on public.trip_confirmations;
create policy trip_confirmations_read on public.trip_confirmations
  for select to authenticated using (public.is_member());
drop trigger if exists trip_confirmations_audit on public.trip_confirmations;
create trigger trip_confirmations_audit
  after insert or update on public.trip_confirmations
  for each row execute function public.audit_change();

-- Una novedad o una confirmación solo puede hablar de un viaje de esa persona.
create or replace function public.wa_check_trip_owner()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.trip_id is not null and not exists (
    select 1 from public.trips t where t.id = new.trip_id and t.person_id = new.person_id
  ) then
    raise exception 'El viaje no es de esa persona';
  end if;
  return new;
end;
$$;
revoke all on function public.wa_check_trip_owner() from public, anon, authenticated;
drop trigger if exists worker_reports_owner on public.worker_reports;
create trigger worker_reports_owner
  before insert or update on public.worker_reports
  for each row execute function public.wa_check_trip_owner();
drop trigger if exists trip_confirmations_owner on public.trip_confirmations;
create trigger trip_confirmations_owner
  before insert or update on public.trip_confirmations
  for each row execute function public.wa_check_trip_owner();

-- ---------------------------------------------------------------------------
-- La cola de avisos («pasaje emitido», «viaje cambiado», «viaje anulado»).
--
-- La llena un trigger sobre `trips`, dentro de la base y sin red: así se avisa
-- de todo cambio, venga de la pantalla, del importador de Excel, de Bita o de
-- SQL. La vacía el servidor: el navegador lo llama después de guardar y el
-- cron de la tarde la vacía de nuevo por si algo no pasó por la pantalla.

create table if not exists public.whatsapp_outbox (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id),
  person_id uuid not null references public.people(id),
  kind text not null check (kind in ('emitido', 'cambiado', 'anulado')),
  -- {fecha, hora, vuelo, reserva} antes y después del cambio.
  before_data jsonb,
  after_data jsonb not null,
  status text not null default 'pendiente'
    check (status in ('pendiente', 'enviando', 'enviado', 'omitido', 'reemplazado', 'fallido')),
  attempts integer not null default 0 check (attempts >= 0),
  detail text not null default '' check (length(detail) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_outbox_pending_idx on public.whatsapp_outbox (status, created_at)
  where status in ('pendiente', 'enviando');
create index if not exists whatsapp_outbox_trip_idx on public.whatsapp_outbox (trip_id, created_at desc);
alter table public.whatsapp_outbox enable row level security;
revoke all on public.whatsapp_outbox from public, anon, authenticated;
grant select on public.whatsapp_outbox to authenticated;
drop policy if exists whatsapp_outbox_read on public.whatsapp_outbox;
create policy whatsapp_outbox_read on public.whatsapp_outbox
  for select to authenticated using (public.is_member());

create or replace function public.wa_trip_snapshot(t public.trips)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'fecha', t.date,
    'hora', to_char(t.requested_time, 'HH24:MI'),
    'vuelo', upper(trim(t.flight)),
    'reserva', upper(trim(t.pnr))
  );
$$;
revoke all on function public.wa_trip_snapshot(public.trips) from public, anon, authenticated;

-- Qué cuenta como aviso:
--   emitido   el viaje recibe su código de reserva (o se crea ya con él);
--   cambiado  cambia la fecha, la hora, el vuelo o el código de un viaje que ya
--             tenía reserva;
--   anulado   se anula un viaje que tenía reserva.
-- Solo viajes de hoy en adelante, de fichas activas con teléfono. Un Planificado
-- sin pasaje no avisa: el trabajador todavía no sabe de él.
create or replace function public.wa_queue_trip_notice()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Santiago')::date;
  tenia boolean := false;
  tiene boolean := length(trim(new.pnr)) > 0 and new.status <> 'Anulado';
  v_kind text;
begin
  if new.date < hoy then
    return new;
  end if;
  if not exists (
    select 1 from public.people p where p.id = new.person_id and p.active and p.phone is not null
  ) then
    return new;
  end if;

  if TG_OP = 'INSERT' then
    if tiene then v_kind := 'emitido'; end if;
  else
    tenia := length(trim(old.pnr)) > 0 and old.status <> 'Anulado';
    if not tenia and tiene then
      v_kind := 'emitido';
    elsif tenia and new.status = 'Anulado' then
      v_kind := 'anulado';
    elsif tenia and tiene and public.wa_trip_snapshot(new) is distinct from public.wa_trip_snapshot(old) then
      v_kind := 'cambiado';
    end if;
  end if;

  if v_kind is not null then
    insert into public.whatsapp_outbox (trip_id, person_id, kind, before_data, after_data)
    values (
      new.id,
      new.person_id,
      v_kind,
      case when TG_OP = 'UPDATE' then public.wa_trip_snapshot(old) end,
      public.wa_trip_snapshot(new)
    );
  end if;
  return new;
end;
$$;
revoke all on function public.wa_queue_trip_notice() from public, anon, authenticated;
drop trigger if exists trips_whatsapp_notice on public.trips;
create trigger trips_whatsapp_notice
  after insert or update on public.trips
  for each row execute function public.wa_queue_trip_notice();

-- ---------------------------------------------------------------------------
-- Estado de la conversación y cupo de IA: cuentas del servidor, sin permisos
-- para el navegador.

create table if not exists public.whatsapp_state (
  wa_id text primary key check (wa_id ~ '^[0-9]{6,20}$'),
  person_id uuid references public.people(id),
  -- Qué espera el bot: el detalle de una novedad ya creada, o los datos de un pasaje.
  awaiting text check (awaiting in ('detalle', 'datos_pasaje')),
  report_id uuid references public.worker_reports(id),
  trip_id uuid references public.trips(id),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.whatsapp_state enable row level security;
revoke all on public.whatsapp_state from public, anon, authenticated;

create table if not exists public.whatsapp_ai_usage (
  person_id uuid not null references public.people(id),
  day date not null,
  messages integer not null default 0 check (messages >= 0),
  updated_at timestamptz not null default now(),
  primary key (person_id, day)
);
alter table public.whatsapp_ai_usage enable row level security;
revoke all on public.whatsapp_ai_usage from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Lo que llama el servidor (llave de servicio).

-- Guarda un mensaje entrante y dice quién lo mandó y qué esperaba el bot.
-- {nuevo:false} si ya se había recibido (Meta reintenta).
create or replace function public.wa_receive(
  p_wa_message_id text, p_wa_id text, p_kind text, p_body text, p_payload jsonb
)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_person uuid;
  v_name text;
  v_count integer;
  v_id uuid;
  v_state public.whatsapp_state;
begin
  if coalesce(p_wa_message_id, '') = '' then
    raise exception 'Falta el id del mensaje';
  end if;
  -- Un número que está en dos fichas activas no se le atribuye a ninguna.
  select count(*), min(p.id::text)::uuid into v_count, v_person
  from public.people p
  where p.active and p.phone is not null and regexp_replace(p.phone, '\D', '', 'g') = p_wa_id;
  if v_count <> 1 then
    v_person := null;
  else
    select p.name into v_name from public.people p where p.id = v_person;
  end if;

  insert into public.whatsapp_messages (wa_message_id, direction, wa_id, person_id, kind, body, payload)
  values (p_wa_message_id, 'entrante', p_wa_id, v_person, left(coalesce(p_kind, 'otro'), 40),
          left(coalesce(p_body, ''), 4096), coalesce(p_payload, '{}'::jsonb))
  on conflict (wa_message_id) do nothing
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('nuevo', false);
  end if;

  select * into v_state from public.whatsapp_state s
  where s.wa_id = p_wa_id and s.awaiting is not null and s.expires_at > now()
    and s.person_id is not distinct from v_person;

  return jsonb_build_object(
    'nuevo', true,
    'mensaje', v_id,
    'persona', case when v_person is null then null
                    else jsonb_build_object('id', v_person, 'nombre', v_name) end,
    'espera', case when v_state.wa_id is null then null
                   else jsonb_build_object('tipo', v_state.awaiting, 'novedad', v_state.report_id, 'viaje', v_state.trip_id) end
  );
end;
$$;

-- Anota un mensaje que salió.
create or replace function public.wa_log_outgoing(
  p_wa_id text, p_person uuid, p_trip uuid, p_kind text, p_body text, p_payload jsonb, p_wa_message_id text
)
returns uuid
language sql volatile security definer set search_path = ''
as $$
  insert into public.whatsapp_messages (wa_message_id, direction, wa_id, person_id, trip_id, kind, body, payload)
  values (nullif(p_wa_message_id, ''), 'saliente', p_wa_id, p_person, p_trip, left(coalesce(p_kind, 'texto'), 40),
          left(coalesce(p_body, ''), 4096), coalesce(p_payload, '{}'::jsonb))
  on conflict (wa_message_id) do nothing
  returning id;
$$;

-- Los próximos viajes no anulados de la persona, como los ve en Mis vuelos (sin
-- monto ni notas), y si ya los confirmó.
create or replace function public.wa_trips(p_person uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with hoy as (select (now() at time zone 'America/Santiago')::date as dia)
  select jsonb_build_object(
    'hoy', h.dia,
    'viajes', coalesce((
      select jsonb_agg(v order by v.fecha, v.hora nulls last, v.sentido desc)
      from (
        select
          t.id,
          t.date as fecha,
          t.direction as sentido,
          t.origin as origen,
          t.destination as destino,
          to_char(t.requested_time, 'HH24:MI') as hora,
          t.status as estado,
          t.pnr as reserva,
          t.flight as vuelo,
          exists (
            select 1 from public.trip_confirmations c
            where c.trip_id = t.id
              and c.snapshot = public.wa_trip_snapshot(t)
          ) as confirmado
        from public.trips t
        join public.people p on p.id = t.person_id
        where t.person_id = p_person
          and p.active
          and t.status <> 'Anulado'
          and t.date >= h.dia
        order by t.date, t.requested_time nulls last
        limit 10
      ) v
    ), '[]'::jsonb)
  )
  from hoy h;
$$;

-- «Confirmo». Solo un viaje propio, no anulado y de hoy en adelante.
create or replace function public.wa_confirm(p_person uuid, p_trip uuid, p_message uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t public.trips;
  hoy date := (now() at time zone 'America/Santiago')::date;
begin
  select * into t from public.trips where id = p_trip and person_id = p_person;
  if t.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'no_existe');
  end if;
  if t.status = 'Anulado' then
    return jsonb_build_object('ok', false, 'motivo', 'anulado');
  end if;
  if t.date < hoy then
    return jsonb_build_object('ok', false, 'motivo', 'pasado');
  end if;
  insert into public.trip_confirmations (trip_id, person_id, message_id, snapshot)
  values (t.id, p_person, p_message, public.wa_trip_snapshot(t));
  return jsonb_build_object('ok', true, 'fecha', t.date, 'origen', t.origin, 'destino', t.destination);
end;
$$;

-- Una novedad nueva en la bandeja.
create or replace function public.wa_report(
  p_person uuid, p_trip uuid, p_kind text, p_text text, p_proposal jsonb, p_media jsonb, p_message uuid
)
returns uuid
language sql volatile security definer set search_path = ''
as $$
  insert into public.worker_reports (person_id, trip_id, message_id, kind, text, proposal, media)
  values (p_person, p_trip, p_message, p_kind, left(coalesce(p_text, ''), 4096),
          coalesce(p_proposal, '{}'::jsonb), coalesce(p_media, '[]'::jsonb))
  returning id;
$$;

-- El trabajador agrega el detalle a una novedad suya que sigue pendiente.
create or replace function public.wa_report_detail(
  p_report uuid, p_person uuid, p_text text, p_proposal jsonb, p_media jsonb
)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.worker_reports r
  set text = left(trim(both from concat_ws(E'\n', nullif(r.text, ''), nullif(trim(coalesce(p_text, '')), ''))), 4096),
      proposal = r.proposal || coalesce(p_proposal, '{}'::jsonb),
      media = r.media || coalesce(p_media, '[]'::jsonb),
      updated_at = clock_timestamp()
  where r.id = p_report and r.person_id = p_person and r.status = 'pendiente';
  return found;
end;
$$;

-- Qué espera el bot de este número. p_awaiting null lo olvida.
create or replace function public.wa_set_state(
  p_wa_id text, p_person uuid, p_awaiting text, p_report uuid, p_trip uuid, p_minutes integer
)
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.whatsapp_state as s (wa_id, person_id, awaiting, report_id, trip_id, expires_at, updated_at)
  values (p_wa_id, p_person, p_awaiting, p_report, p_trip,
          now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 30), 1440))), now())
  on conflict (wa_id) do update
    set person_id = excluded.person_id,
        awaiting = excluded.awaiting,
        report_id = excluded.report_id,
        trip_id = excluded.trip_id,
        expires_at = excluded.expires_at,
        updated_at = excluded.updated_at;
$$;

-- Reserva una lectura con IA si quedan hoy (hora de Santiago). Una sola sentencia.
create or replace function public.wa_ai_reserve(p_person uuid, p_limit integer)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Santiago')::date;
  n integer;
begin
  if p_person is null or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Cupo de IA no válido';
  end if;
  insert into public.whatsapp_ai_usage as u (person_id, day, messages, updated_at)
  values (p_person, hoy, 1, now())
  on conflict (person_id, day) do update
    set messages = u.messages + 1, updated_at = now()
    where u.messages < p_limit
  returning u.messages into n;
  return n is not null;
end;
$$;

-- Toma los avisos por mandar y los marca «enviando», para que dos despachos a
-- la vez no manden el mismo. Un aviso que quedó «enviando» más de diez minutos
-- (el despacho se cortó) se vuelve a tomar. Devuelve el viaje y la persona como
-- están ahora.
create or replace function public.wa_outbox_claim(p_limit integer)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select array_agg(o.id) into v_ids
  from (
    select id from public.whatsapp_outbox
    where status = 'pendiente'
       or (status = 'enviando' and updated_at < now() - interval '10 minutes')
    order by created_at
    limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  ) o;

  if v_ids is null then
    return jsonb_build_object('hoy', (now() at time zone 'America/Santiago')::date, 'avisos', '[]'::jsonb);
  end if;

  update public.whatsapp_outbox
  set status = 'enviando', attempts = attempts + 1, updated_at = clock_timestamp()
  where id = any (v_ids);

  return jsonb_build_object(
    'hoy', (now() at time zone 'America/Santiago')::date,
    'avisos', (
      select jsonb_agg(
        jsonb_build_object(
          'id', o.id,
          'tipo', o.kind,
          'creado', o.created_at,
          'antes', o.before_data,
          'despues', o.after_data,
          'viaje', jsonb_build_object(
            'id', t.id,
            'fecha', t.date,
            'sentido', t.direction,
            'origen', t.origin,
            'destino', t.destination,
            'hora', to_char(t.requested_time, 'HH24:MI'),
            'estado', t.status,
            'reserva', t.pnr,
            'vuelo', t.flight
          ),
          'persona', jsonb_build_object(
            'id', p.id,
            'nombre', p.name,
            'telefono', p.phone,
            'activa', p.active
          )
        )
        order by o.created_at
      )
      from public.whatsapp_outbox o
      join public.trips t on t.id = o.trip_id
      join public.people p on p.id = o.person_id
      where o.id = any (v_ids)
    )
  );
end;
$$;

-- Cierra avisos tomados: enviado, omitido (con el motivo), reemplazado por uno
-- más nuevo del mismo viaje, o fallido (vuelve a «pendiente» hasta 3 intentos).
create or replace function public.wa_outbox_mark(p_ids uuid[], p_status text, p_detail text)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n integer;
begin
  if p_status not in ('enviado', 'omitido', 'reemplazado', 'fallido') then
    raise exception 'Estado de aviso no válido';
  end if;
  update public.whatsapp_outbox
  set status = case when p_status = 'fallido' and attempts < 3 then 'pendiente' else p_status end,
      detail = left(coalesce(p_detail, ''), 300),
      updated_at = clock_timestamp()
  where id = any (coalesce(p_ids, '{}')) and status = 'enviando';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.wa_receive(text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.wa_log_outgoing(text, uuid, uuid, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.wa_trips(uuid) from public, anon, authenticated;
revoke all on function public.wa_confirm(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.wa_report(uuid, uuid, text, text, jsonb, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.wa_report_detail(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.wa_set_state(text, uuid, text, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.wa_ai_reserve(uuid, integer) from public, anon, authenticated;
revoke all on function public.wa_outbox_claim(integer) from public, anon, authenticated;
revoke all on function public.wa_outbox_mark(uuid[], text, text) from public, anon, authenticated;
grant execute on function public.wa_receive(text, text, text, text, jsonb) to service_role;
grant execute on function public.wa_log_outgoing(text, uuid, uuid, text, text, jsonb, text) to service_role;
grant execute on function public.wa_trips(uuid) to service_role;
grant execute on function public.wa_confirm(uuid, uuid, uuid) to service_role;
grant execute on function public.wa_report(uuid, uuid, text, text, jsonb, jsonb, uuid) to service_role;
grant execute on function public.wa_report_detail(uuid, uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.wa_set_state(text, uuid, text, uuid, uuid, integer) to service_role;
grant execute on function public.wa_ai_reserve(uuid, integer) to service_role;
grant execute on function public.wa_outbox_claim(integer) to service_role;
grant execute on function public.wa_outbox_mark(uuid[], text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Lo que llama la pantalla: resolver una novedad. Solo un administrador.
--
-- «aplicada» se usa después de editar el viaje (con la propuesta o a mano);
-- «descartada» exige una nota. El viaje lo edita el navegador por la vía
-- normal, con su motivo: esta función no toca `trips`.
create or replace function public.wa_resolve_report(p_report uuid, p_status text, p_note text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador resuelve las novedades de WhatsApp';
  end if;
  if p_status not in ('aplicada', 'descartada') then
    raise exception 'Estado de novedad no válido';
  end if;
  if p_status = 'descartada' and length(v_note) < 3 then
    raise exception 'Escribe por qué se descarta';
  end if;
  update public.worker_reports
  set status = p_status,
      resolution_note = v_note,
      reviewed_by = auth.uid(),
      reviewed_at = clock_timestamp(),
      updated_at = clock_timestamp()
  where id = p_report and status = 'pendiente';
  if not found then
    raise exception 'La novedad ya fue resuelta o no existe';
  end if;
end;
$$;
revoke all on function public.wa_resolve_report(uuid, text, text) from public, anon, authenticated;
grant execute on function public.wa_resolve_report(uuid, text, text) to authenticated;

commit;
