-- ===========================================================================
-- Prestations multiples et tarifs modifiables à l'enregistrement
-- ===========================================================================
-- - Factures : création de plusieurs lignes avec prix unitaire libre.
-- - Hospitalisation : ajout de plusieurs actes avec prix unitaire libre.
-- - Ticket d'accueil : plusieurs prestations demandées et tarifs enregistrés.

alter table public.queue_tickets
  add column if not exists requested_services jsonb not null default '[]'::jsonb;

alter table public.queue_tickets
  drop constraint if exists queue_tickets_requested_services_check;
alter table public.queue_tickets
  add constraint queue_tickets_requested_services_check
  check (jsonb_typeof(requested_services) = 'array');

-- ---------------------------------------------------------------------------
-- Création d'une facture avec plusieurs prestations et prix unitaires libres
-- ---------------------------------------------------------------------------
create or replace function public.staff_create_invoice_items(
  p_patient_id uuid,
  p_items jsonb,
  p_discount_xof bigint default 0,
  p_due_days integer default 0
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic uuid := public.current_clinic_id();
  v_invoice public.invoices;
  v_service public.services;
  v_line jsonb;
  v_normalized jsonb := '[]'::jsonb;
  v_count integer;
  v_service_text text;
  v_quantity_text text;
  v_price_text text;
  v_quantity integer;
  v_price bigint;
  v_subtotal bigint := 0;
  v_discount bigint := coalesce(p_discount_xof, 0);
  v_due integer := coalesce(p_due_days, 0);
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.create') then
    raise exception 'Acces refuse : creation de facture non autorisee.' using errcode = '42501';
  end if;

  if v_clinic is null or not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null and clinic_id = v_clinic
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Selection de prestations invalide.' using errcode = 'P0001';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 30 then
    raise exception 'Selectionnez entre 1 et 30 prestations.' using errcode = 'P0001';
  end if;

  if v_due < 0 or v_due > 365 then
    raise exception 'Echeance invalide.' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'Ligne de prestation invalide.' using errcode = 'P0001';
    end if;

    v_service_text := trim(coalesce(v_line ->> 'service_id', ''));
    if v_service_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Prestation invalide.' using errcode = 'P0001';
    end if;

    select * into v_service
    from public.services
    where id = v_service_text::uuid
      and clinic_id = v_clinic
      and is_active;

    if not found then
      raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
    end if;

    v_quantity_text := coalesce(nullif(trim(v_line ->> 'quantity'), ''), '1');
    if v_quantity_text !~ '^\d+$' then
      raise exception 'Quantite invalide.' using errcode = 'P0001';
    end if;
    v_quantity := v_quantity_text::integer;
    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'Quantite invalide (1 a 100).' using errcode = 'P0001';
    end if;

    v_price_text := nullif(trim(coalesce(v_line ->> 'unit_price_xof', '')), '');
    if v_price_text is null then
      v_price := v_service.price_xof;
    elsif v_price_text !~ '^\d+$' then
      raise exception 'Prix unitaire invalide.' using errcode = 'P0001';
    else
      v_price := v_price_text::bigint;
    end if;

    if v_price < 0 or v_price > 10000000 then
      raise exception 'Prix unitaire invalide.' using errcode = 'P0001';
    end if;

    v_subtotal := v_subtotal + (v_quantity * v_price);
    v_normalized := v_normalized || jsonb_build_object(
      'service_id', v_service.id,
      'description', v_service.name,
      'quantity', v_quantity,
      'unit_price_xof', v_price
    );
  end loop;

  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'Remise invalide.' using errcode = 'P0001';
  end if;

  insert into public.invoices (
    clinic_id, patient_id, status, discount_xof, due_at, created_by
  )
  values (
    v_clinic,
    p_patient_id,
    'unpaid',
    v_discount,
    now() + make_interval(days => v_due),
    auth.uid()
  )
  returning * into v_invoice;

  for v_line in select value from jsonb_array_elements(v_normalized) loop
    insert into public.invoice_items (
      clinic_id, invoice_id, service_id, description, quantity, unit_price_xof
    )
    values (
      v_clinic,
      v_invoice.id,
      (v_line ->> 'service_id')::uuid,
      v_line ->> 'description',
      (v_line ->> 'quantity')::integer,
      (v_line ->> 'unit_price_xof')::bigint
    );
  end loop;

  select * into v_invoice from public.invoices where id = v_invoice.id;
  return v_invoice;
end;
$$;

revoke all on function public.staff_create_invoice_items(uuid, jsonb, bigint, integer)
  from public, anon;
grant execute on function public.staff_create_invoice_items(uuid, jsonb, bigint, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Hospitalisation : ajout de plusieurs actes avec prix unitaires libres
-- ---------------------------------------------------------------------------
create or replace function public.add_hospitalization_charges(
  p_hospitalization_id uuid,
  p_items jsonb,
  p_note text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stay public.hospitalizations;
  v_service public.services;
  v_invoice public.invoices;
  v_line jsonb;
  v_count integer;
  v_inserted integer := 0;
  v_clinic uuid := public.current_clinic_id();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_service_text text;
  v_quantity_text text;
  v_price_text text;
  v_quantity integer;
  v_price bigint;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('invoices.create')
  ) then
    raise exception 'Acces refuse : ajout d''acte non autorise.' using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Selection d''actes invalide.' using errcode = 'P0001';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 30 then
    raise exception 'Selectionnez entre 1 et 30 actes.' using errcode = 'P0001';
  end if;

  select * into v_stay
  from public.hospitalizations
  where id = p_hospitalization_id
    and clinic_id = v_clinic
  for update;

  if not found then
    raise exception 'Sejour introuvable.' using errcode = 'P0001';
  end if;

  if v_stay.status <> 'admitted' then
    raise exception 'Ce sejour n''est plus en cours.' using errcode = 'P0001';
  end if;

  if v_stay.invoice_id is null then
    raise exception 'Ce sejour ne possede pas de facture.' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'Ligne d''acte invalide.' using errcode = 'P0001';
    end if;

    v_service_text := trim(coalesce(v_line ->> 'service_id', ''));
    if v_service_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Acte invalide.' using errcode = 'P0001';
    end if;

    select * into v_service
    from public.services
    where id = v_service_text::uuid
      and clinic_id = v_clinic
      and is_active
      and category <> 'consultation';

    if not found then
      raise exception 'Acte introuvable ou non facturable en sejour.' using errcode = 'P0001';
    end if;

    v_quantity_text := coalesce(nullif(trim(v_line ->> 'quantity'), ''), '1');
    if v_quantity_text !~ '^\d+$' then
      raise exception 'Quantite invalide.' using errcode = 'P0001';
    end if;
    v_quantity := v_quantity_text::integer;
    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'Quantite invalide (1 a 100).' using errcode = 'P0001';
    end if;

    v_price_text := nullif(trim(coalesce(v_line ->> 'unit_price_xof', '')), '');
    if v_price_text is null then
      v_price := v_service.price_xof;
    elsif v_price_text !~ '^\d+$' then
      raise exception 'Prix unitaire invalide.' using errcode = 'P0001';
    else
      v_price := v_price_text::bigint;
    end if;

    if v_price < 0 or v_price > 10000000 then
      raise exception 'Prix unitaire invalide.' using errcode = 'P0001';
    end if;

    insert into public.invoice_items (
      clinic_id, invoice_id, service_id, description, quantity, unit_price_xof,
      hospitalization_id
    )
    values (
      v_clinic,
      v_stay.invoice_id,
      v_service.id,
      v_service.name || coalesce(' — ' || v_note, ''),
      v_quantity,
      v_price,
      v_stay.id
    );

    v_inserted := v_inserted + 1;
  end loop;

  select * into v_invoice from public.invoices where id = v_stay.invoice_id;

  update public.invoices
  set status = case
        when v_invoice.total_xof <= 0 then 'unpaid'::public.invoice_status
        when v_invoice.amount_paid_xof <= 0 then 'unpaid'::public.invoice_status
        when v_invoice.amount_paid_xof >= v_invoice.total_xof then 'paid'::public.invoice_status
        else 'partially_paid'::public.invoice_status
      end,
      updated_at = now()
  where id = v_stay.invoice_id;

  return v_inserted;
end;
$$;

revoke all on function public.add_hospitalization_charges(uuid, jsonb, text)
  from public, anon;
grant execute on function public.add_hospitalization_charges(uuid, jsonb, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Ticket d'accueil : conservation de plusieurs prestations demandées
-- ---------------------------------------------------------------------------
create or replace function public.issue_queue_ticket_with_services(
  p_patient_id uuid,
  p_services jsonb default '[]'::jsonb,
  p_doctor_id uuid default null,
  p_appointment_id uuid default null,
  p_visit_type public.visit_type default 'walk_in',
  p_notes text default null
)
returns public.queue_tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.queue_tickets;
  v_date date := (now() at time zone 'Africa/Dakar')::date;
  v_clinic uuid := public.current_clinic_id();
  v_service public.services;
  v_line jsonb;
  v_services jsonb := '[]'::jsonb;
  v_primary_service uuid := null;
  v_count integer;
  v_service_text text;
  v_quantity_text text;
  v_price_text text;
  v_quantity integer;
  v_price bigint;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('queue.ticket.create') then
    raise exception 'Acces refuse : generation de ticket non autorisee.' using errcode = '42501';
  end if;

  if v_clinic is null or not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null and clinic_id = v_clinic
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_doctor_id is not null and not exists (
    select 1 from public.doctors
    where id = p_doctor_id and is_active and clinic_id = v_clinic
  ) then
    raise exception 'Praticien introuvable ou inactif.' using errcode = 'P0001';
  end if;

  if p_services is null or jsonb_typeof(p_services) <> 'array' then
    raise exception 'Selection de prestations invalide.' using errcode = 'P0001';
  end if;

  v_count := jsonb_array_length(p_services);
  if v_count > 30 then
    raise exception 'Selectionnez au maximum 30 prestations.' using errcode = 'P0001';
  end if;

  for v_line in select value from jsonb_array_elements(p_services) loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'Ligne de prestation invalide.' using errcode = 'P0001';
    end if;

    v_service_text := trim(coalesce(v_line ->> 'service_id', ''));
    if v_service_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Prestation invalide.' using errcode = 'P0001';
    end if;

    select * into v_service
    from public.services
    where id = v_service_text::uuid
      and clinic_id = v_clinic
      and is_active;

    if not found then
      raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
    end if;

    v_quantity_text := coalesce(nullif(trim(v_line ->> 'quantity'), ''), '1');
    if v_quantity_text !~ '^\d+$' then
      raise exception 'Quantite invalide.' using errcode = 'P0001';
    end if;
    v_quantity := v_quantity_text::integer;
    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'Quantite invalide (1 a 100).' using errcode = 'P0001';
    end if;

    v_price_text := nullif(trim(coalesce(v_line ->> 'unit_price_xof', '')), '');
    if v_price_text is null then
      v_price := v_service.price_xof;
    elsif v_price_text !~ '^\d+$' then
      raise exception 'Prix unitaire invalide.' using errcode = 'P0001';
    else
      v_price := v_price_text::bigint;
    end if;

    if v_price < 0 or v_price > 10000000 then
      raise exception 'Prix unitaire invalide.' using errcode = 'P0001';
    end if;

    if v_primary_service is null then
      v_primary_service := v_service.id;
    end if;

    v_services := v_services || jsonb_build_object(
      'service_id', v_service.id,
      'name', v_service.name,
      'quantity', v_quantity,
      'unit_price_xof', v_price
    );
  end loop;

  if p_appointment_id is not null then
    update public.appointments
    set status = 'checked_in', updated_at = now()
    where id = p_appointment_id
      and status = 'confirmed'
      and deleted_at is null;
  end if;

  update public.patients
  set first_visit_at = coalesce(first_visit_at, now()),
      last_visit_at = now(),
      updated_at = now()
  where id = p_patient_id;

  insert into public.queue_tickets (
    clinic_id, ticket_number, ticket_date, patient_id, doctor_id, service_id,
    appointment_id, visit_type, status, issued_by, notes, requested_services
  )
  values (
    v_clinic, public.next_queue_ticket_number(v_date, v_clinic), v_date,
    p_patient_id, p_doctor_id, v_primary_service, p_appointment_id, p_visit_type,
    'waiting', auth.uid(), nullif(trim(coalesce(p_notes, '')), ''), v_services
  )
  returning * into v_ticket;

  return v_ticket;
end;
$$;

revoke all on function public.issue_queue_ticket_with_services(uuid, jsonb, uuid, uuid, public.visit_type, text)
  from public, anon;
grant execute on function public.issue_queue_ticket_with_services(uuid, jsonb, uuid, uuid, public.visit_type, text)
  to authenticated;
