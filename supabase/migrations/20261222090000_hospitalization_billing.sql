-- ===========================================================================
-- Hospitalisation facturée : admission, actes du séjour, sortie et facture
-- ===========================================================================
-- Un séjour hospitalier dispose de sa propre facture, alimentée pendant le
-- séjour (perfusions, soins, injections, médicaments…) puis clôturée à la
-- sortie avec l'hébergement (nombre de jours × tarif journalier).
-- Les fonctions SECURITY DEFINER contrôlent les permissions, la clinique et
-- tracent les opérations dans le journal d'audit.

-- ---------------------------------------------------------------------------
-- Catégorie des prestations (les actes de séjour ne sont pas réservables)
-- ---------------------------------------------------------------------------
alter table public.services
  add column if not exists category text not null default 'consultation';

alter table public.services
  drop constraint if exists services_category_check;
alter table public.services
  add constraint services_category_check
  check (category in (
    'consultation', 'hospitalisation', 'soin', 'perfusion', 'medicament', 'examen', 'autre'
  ));

-- Actes de soins par défaut pour chaque clinique (tarifs modifiables par l'admin)
insert into public.services (
  clinic_id, name, slug, description, category, price_xof, duration_minutes, sort_order, is_active
)
select
  c.id, t.name, t.slug, t.description, t.category, t.price_xof, 30, t.sort_order, true
from public.clinics c
cross join (values
  ('Perfusion', 'perfusion', 'Pose et surveillance d''une perfusion.', 'perfusion', 10000::bigint, 10),
  ('Soins infirmiers', 'soins-infirmiers', 'Soins infirmiers et surveillance.', 'soin', 5000::bigint, 11),
  ('Injection', 'injection', 'Injection intramusculaire ou intraveineuse.', 'soin', 2500::bigint, 12),
  ('Pansement', 'pansement', 'Pansement simple ou complexe.', 'soin', 5000::bigint, 13),
  ('Prélèvement sanguin', 'prelevement-sanguin', 'Prélèvement pour analyses.', 'examen', 4000::bigint, 14)
) as t(name, slug, description, category, price_xof, sort_order)
where not exists (
  select 1
  from public.services s
  where s.clinic_id = c.id
    and s.slug = t.slug
);

-- ---------------------------------------------------------------------------
-- Statut et facturation du séjour
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'hospitalization_status') then
    create type public.hospitalization_status as enum ('admitted', 'discharged', 'cancelled');
  end if;
end;
$$;

alter table public.hospitalizations
  add column if not exists status public.hospitalization_status not null default 'admitted',
  add column if not exists consultation_id uuid references public.medical_consultations (id) on delete set null,
  add column if not exists invoice_id uuid references public.invoices (id) on delete set null,
  add column if not exists daily_rate_xof bigint not null default 0,
  add column if not exists discharge_reason text,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles (id) on delete set null;

alter table public.hospitalizations
  drop constraint if exists hospitalizations_daily_rate_check;
alter table public.hospitalizations
  add constraint hospitalizations_daily_rate_check check (daily_rate_xof >= 0);

-- Les hospitalisations antérieures étaient documentaires : on les clôture.
update public.hospitalizations
set status = 'discharged'
where status = 'admitted';

create unique index if not exists hospitalizations_one_active_per_patient
  on public.hospitalizations (patient_id)
  where status = 'admitted';

create index if not exists hospitalizations_clinic_status_idx
  on public.hospitalizations (clinic_id, status, admitted_at desc);

create index if not exists hospitalizations_invoice_idx
  on public.hospitalizations (invoice_id)
  where invoice_id is not null;

-- Lignes de facture rattachées à un séjour (actes, hébergement)
alter table public.invoice_items
  add column if not exists hospitalization_id uuid references public.hospitalizations (id) on delete set null,
  add column if not exists charged_at timestamptz not null default now();

create index if not exists invoice_items_hospitalization_idx
  on public.invoice_items (hospitalization_id)
  where hospitalization_id is not null;

-- Les médecins doivent lire les actes du séjour sans accéder aux autres factures
drop policy if exists invoice_items_hospitalization_medical_select on public.invoice_items;
create policy invoice_items_hospitalization_medical_select
  on public.invoice_items for select to authenticated
  using (
    hospitalization_id is not null
    and public.has_permission('medical_records.view')
    and exists (
      select 1
      from public.hospitalizations h
      where h.id = invoice_items.hospitalization_id
        and h.clinic_id = public.current_clinic_id()
    )
  );

-- ---------------------------------------------------------------------------
-- Admission d'un patient : crée le séjour et sa facture provisoire
-- ---------------------------------------------------------------------------
create or replace function public.admit_hospitalization(
  p_patient_id uuid,
  p_reason text,
  p_ward text default null,
  p_daily_rate_xof bigint default 0,
  p_notes text default null,
  p_consultation_id uuid default null,
  p_doctor_id uuid default null,
  p_admitted_at timestamptz default now()
)
returns public.hospitalizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.hospitalizations;
  v_clinic uuid := public.current_clinic_id();
  v_reason text := nullif(trim(p_reason), '');
  v_invoice public.invoices;
  v_admitted timestamptz := coalesce(p_admitted_at, now());
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('invoices.create')
  ) then
    raise exception 'Acces refuse : admission non autorisee.' using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
  end if;

  if v_reason is null then
    raise exception 'Le motif d''hospitalisation est obligatoire.' using errcode = '22023';
  end if;

  if p_daily_rate_xof is null or p_daily_rate_xof < 0 then
    raise exception 'Le tarif journalier est invalide.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id
      and clinic_id = v_clinic
      and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_consultation_id is not null and not exists (
    select 1 from public.medical_consultations
    where id = p_consultation_id
      and patient_id = p_patient_id
      and clinic_id = v_clinic
  ) then
    raise exception 'Consultation introuvable pour ce patient.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.hospitalizations
    where patient_id = p_patient_id
      and status = 'admitted'
  ) then
    raise exception 'Ce patient a deja une hospitalisation en cours.' using errcode = 'P0001';
  end if;

  perform set_config('app.audit_operation', 'hospitalization.create', true);

  insert into public.invoices (
    clinic_id, patient_id, doctor_id, consultation_id, status, created_by
  )
  values (
    v_clinic, p_patient_id, p_doctor_id, p_consultation_id, 'unpaid', auth.uid()
  )
  returning * into v_invoice;

  insert into public.hospitalizations (
    clinic_id, patient_id, doctor_id, consultation_id, invoice_id,
    admitted_at, ward, reason, notes, daily_rate_xof, status, created_by
  )
  values (
    v_clinic, p_patient_id, p_doctor_id, p_consultation_id, v_invoice.id,
    v_admitted, nullif(trim(p_ward), ''), v_reason, nullif(trim(p_notes), ''),
    p_daily_rate_xof, 'admitted', auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.admit_hospitalization(
  uuid, text, text, bigint, text, uuid, uuid, timestamptz
) from public, anon;
grant execute on function public.admit_hospitalization(
  uuid, text, text, bigint, text, uuid, uuid, timestamptz
) to authenticated;

-- ---------------------------------------------------------------------------
-- Ajout d'un acte au séjour (ligne ajoutée à la facture du séjour)
-- ---------------------------------------------------------------------------
create or replace function public.add_hospitalization_charge(
  p_hospitalization_id uuid,
  p_service_id uuid,
  p_quantity integer default 1,
  p_note text default null
)
returns public.invoice_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stay public.hospitalizations;
  v_service public.services;
  v_item public.invoice_items;
  v_invoice public.invoices;
  v_clinic uuid := public.current_clinic_id();
  v_note text := nullif(trim(p_note), '');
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

  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception 'Quantite invalide (1 a 100).' using errcode = '22023';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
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

  select * into v_service
  from public.services
  where id = p_service_id
    and clinic_id = v_clinic
    and is_active
    and category <> 'consultation';

  if not found then
    raise exception 'Acte introuvable ou non facturable en sejour.' using errcode = 'P0001';
  end if;

  insert into public.invoice_items (
    clinic_id, invoice_id, service_id, description, quantity, unit_price_xof, hospitalization_id
  )
  values (
    v_clinic,
    v_stay.invoice_id,
    v_service.id,
    v_service.name || coalesce(' — ' || v_note, ''),
    p_quantity,
    v_service.price_xof,
    v_stay.id
  )
  returning * into v_item;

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

  return v_item;
end;
$$;

revoke all on function public.add_hospitalization_charge(uuid, uuid, integer, text)
  from public, anon;
grant execute on function public.add_hospitalization_charge(uuid, uuid, integer, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Sortie du patient : ajoute l'hébergement et clôture le séjour
-- ---------------------------------------------------------------------------
create or replace function public.discharge_hospitalization(
  p_hospitalization_id uuid,
  p_discharged_at timestamptz default now(),
  p_discharge_reason text default null,
  p_notes text default null
)
returns public.hospitalizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stay public.hospitalizations;
  v_row public.hospitalizations;
  v_invoice public.invoices;
  v_clinic uuid := public.current_clinic_id();
  v_discharged timestamptz := coalesce(p_discharged_at, now());
  v_days integer;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('invoices.create')
  ) then
    raise exception 'Acces refuse : sortie non autorisee.' using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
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

  if v_discharged < v_stay.admitted_at then
    raise exception 'La date de sortie precede la date d''admission.' using errcode = '22023';
  end if;

  v_days := least(
    greatest(
      1,
      ceil(extract(epoch from (v_discharged - v_stay.admitted_at)) / 86400.0)::integer
    ),
    3650
  );

  perform set_config('app.audit_operation', 'hospitalization.discharge', true);

  if v_stay.invoice_id is not null and v_stay.daily_rate_xof > 0 then
    insert into public.invoice_items (
      clinic_id, invoice_id, service_id, description, quantity, unit_price_xof, hospitalization_id
    )
    values (
      v_clinic,
      v_stay.invoice_id,
      null,
      'Hebergement hospitalier'
        || coalesce(' — ' || v_stay.ward, '')
        || ' (' || v_days || ' jour' || case when v_days > 1 then 's' else '' end || ')',
      v_days,
      v_stay.daily_rate_xof,
      v_stay.id
    );
  end if;

  update public.hospitalizations
  set status = 'discharged',
      discharged_at = v_discharged,
      discharge_reason = nullif(trim(p_discharge_reason), ''),
      notes = coalesce(nullif(trim(p_notes), ''), notes)
  where id = v_stay.id
  returning * into v_row;

  if v_stay.invoice_id is not null then
    select * into v_invoice from public.invoices where id = v_stay.invoice_id;

    update public.invoices
    set status = case
          when v_invoice.total_xof <= 0 then 'paid'::public.invoice_status
          when v_invoice.amount_paid_xof <= 0 then 'unpaid'::public.invoice_status
          when v_invoice.amount_paid_xof >= v_invoice.total_xof then 'paid'::public.invoice_status
          else 'partially_paid'::public.invoice_status
        end,
        updated_at = now()
    where id = v_stay.invoice_id;
  end if;

  return v_row;
end;
$$;

revoke all on function public.discharge_hospitalization(uuid, timestamptz, text, text)
  from public, anon;
grant execute on function public.discharge_hospitalization(uuid, timestamptz, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Annulation d'un séjour (avant tout encaissement), PIN requis
-- ---------------------------------------------------------------------------
create or replace function public.cancel_hospitalization(
  p_hospitalization_id uuid,
  p_pin text,
  p_reason text default null
)
returns public.hospitalizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stay public.hospitalizations;
  v_invoice public.invoices;
  v_clinic uuid := public.current_clinic_id();
  v_reason text := coalesce(nullif(trim(p_reason), ''), 'Annulation d''hospitalisation');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.cancel') then
    raise exception 'Acces refuse : annulation de sejour non autorisee.' using errcode = '42501';
  end if;

  if p_pin is null or not public.verify_clinic_pin(p_pin) then
    raise exception 'Code PIN incorrect ou non configure.' using errcode = 'P0001';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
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

  if v_stay.invoice_id is not null then
    select * into v_invoice
    from public.invoices
    where id = v_stay.invoice_id
    for update;

    if v_invoice.amount_paid_xof > 0 then
      raise exception
        'Impossible d''annuler ce sejour : des paiements ont deja ete encaisses. Remboursez-les d''abord.'
        using errcode = 'P0001';
    end if;
  end if;

  perform set_config('app.audit_operation', 'hospitalization.cancel', true);

  update public.hospitalizations
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      discharge_reason = v_reason
  where id = v_stay.id
  returning * into v_stay;

  if v_stay.invoice_id is not null then
    update public.invoices
    set status = 'cancelled',
        cancelled_at = now(),
        cancelled_by = auth.uid(),
        cancel_reason = v_reason,
        updated_at = now()
    where id = v_stay.invoice_id;
  end if;

  return v_stay;
end;
$$;

revoke all on function public.cancel_hospitalization(uuid, text, text) from public, anon;
grant execute on function public.cancel_hospitalization(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Garde-fou : pas d'annulation de facture pendant un séjour en cours
-- ---------------------------------------------------------------------------
create or replace function public.guard_hospitalization_invoice_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('cancelled', 'refunded')
     and old.status is distinct from new.status
     and exists (
       select 1 from public.hospitalizations h
       where h.invoice_id = new.id
         and h.status = 'admitted'
     ) then
    raise exception
      'Facture liee a un sejour en cours : terminez ou annulez l''hospitalisation d''abord.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists invoices_guard_hospitalization on public.invoices;
create trigger invoices_guard_hospitalization
  before update of status on public.invoices
  for each row execute function public.guard_hospitalization_invoice_status();

-- ---------------------------------------------------------------------------
-- Compatibilité : l'ancienne fonction d'enregistrement passe par le séjour
-- facturé lorsqu'aucune date de sortie n'est fournie.
-- ---------------------------------------------------------------------------
create or replace function public.record_hospitalization(
  p_patient_id uuid,
  p_admitted_at timestamptz,
  p_discharged_at timestamptz,
  p_ward text,
  p_reason text,
  p_notes text,
  p_doctor_id uuid default null
)
returns public.hospitalizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.hospitalizations;
  v_clinic uuid := public.current_clinic_id();
  v_reason text := nullif(trim(p_reason), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if p_discharged_at is null then
    return public.admit_hospitalization(
      p_patient_id,
      p_reason,
      p_ward,
      0,
      p_notes,
      null,
      p_doctor_id,
      coalesce(p_admitted_at, now())
    );
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('patients.update')
  ) then
    raise exception 'Acces refuse : enregistrement d''hospitalisation non autorise.'
      using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
  end if;

  if v_reason is null then
    raise exception 'Le motif d''hospitalisation est obligatoire.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id
      and clinic_id = v_clinic
      and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_admitted_at is not null and p_discharged_at < p_admitted_at then
    raise exception 'La date de sortie precede la date d''admission.' using errcode = '22023';
  end if;

  perform set_config('app.audit_operation', 'hospitalization.create', true);

  insert into public.hospitalizations (
    clinic_id, patient_id, doctor_id, admitted_at, discharged_at,
    ward, reason, notes, status, created_by
  )
  values (
    v_clinic, p_patient_id, p_doctor_id, coalesce(p_admitted_at, now()),
    p_discharged_at, nullif(trim(p_ward), ''), v_reason,
    nullif(trim(p_notes), ''), 'discharged', auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.record_hospitalization(
  uuid, timestamptz, timestamptz, text, text, text, uuid
) from public, anon;
grant execute on function public.record_hospitalization(
  uuid, timestamptz, timestamptz, text, text, text, uuid
) to authenticated;
