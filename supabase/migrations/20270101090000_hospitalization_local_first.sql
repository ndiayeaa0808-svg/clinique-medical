-- ===========================================================================
-- Hospitalisations local-first : synchronisation idempotente d'un séjour
-- ===========================================================================
-- L'application réception crée le séjour localement (UUID généré par le
-- client), ajoute les actes avec des UUID locaux puis enregistre la sortie.
-- Cette fonction applique l'état complet du séjour de façon idempotente :
--   * le séjour et sa facture provisoire sont créés une seule fois ;
--   * chaque acte est inséré au plus une fois (déduplication par identifiant) ;
--   * la sortie ajoute l'hébergement (jours calendaires, minimum 1) une seule
--     fois et clôture le séjour ;
--   * un état "discharged" déjà appliqué n'est jamais rouvert.
-- Les contrôles de permission et d'audit restent équivalents aux RPC existantes.

alter table public.invoice_items
  add column if not exists hospitalization_kind text
  check (hospitalization_kind is null or hospitalization_kind in ('care', 'accommodation'));

update public.invoice_items
set hospitalization_kind = 'accommodation'
where hospitalization_id is not null
  and hospitalization_kind is null
  and service_id is null
  and description like 'Hebergement hospitalier%';

update public.invoice_items
set hospitalization_kind = 'care'
where hospitalization_id is not null
  and hospitalization_kind is null;

create or replace function public.sync_hospitalization(
  p_id uuid,
  p_patient_id uuid,
  p_reason text,
  p_ward text default null,
  p_daily_rate_xof bigint default 0,
  p_admitted_at timestamptz default now(),
  p_notes text default null,
  p_status text default 'admitted',
  p_discharged_at timestamptz default null,
  p_discharge_reason text default null,
  p_discharge_notes text default null,
  p_discharge_item_id uuid default null,
  p_charges jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stay public.hospitalizations;
  v_invoice public.invoices;
  v_service public.services;
  v_existing public.invoice_items;
  v_clinic uuid := public.current_clinic_id();
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_admitted timestamptz := coalesce(p_admitted_at, now());
  v_discharged timestamptz := coalesce(p_discharged_at, now());
  v_created boolean := false;
  v_already_discharged boolean := false;
  v_charge jsonb;
  v_item_id uuid;
  v_service_id uuid;
  v_label text;
  v_note text;
  v_quantity integer;
  v_unit_price bigint;
  v_charged_at timestamptz;
  v_days integer;
  v_accommodation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (
    public.has_permission('medical_records.update')
    or public.has_permission('invoices.create')
  ) then
    raise exception 'Acces refuse : gestion des sejours non autorisee.' using errcode = '42501';
  end if;

  if v_clinic is null then
    raise exception 'Votre compte n''est rattache a aucune clinique.' using errcode = 'P0001';
  end if;

  if p_id is null then
    raise exception 'Identifiant de sejour requis.' using errcode = '22023';
  end if;

  if p_patient_id is null then
    raise exception 'Patient requis.' using errcode = '22023';
  end if;

  if p_status not in ('admitted', 'discharged') then
    raise exception 'Statut de sejour invalide.' using errcode = '22023';
  end if;

  if p_daily_rate_xof is null or p_daily_rate_xof < 0 or p_daily_rate_xof > 10000000 then
    raise exception 'Le tarif journalier est invalide.' using errcode = '22023';
  end if;

  if p_charges is null or jsonb_typeof(p_charges) <> 'array' then
    raise exception 'Liste des actes invalide.' using errcode = '22023';
  end if;

  select * into v_stay
  from public.hospitalizations
  where id = p_id
    and clinic_id = v_clinic
  for update;

  if found then
    if v_stay.patient_id <> p_patient_id then
      raise exception 'Ce sejour appartient a un autre patient.' using errcode = 'P0001';
    end if;

    if v_stay.status = 'cancelled' then
      raise exception 'Ce sejour a ete annule.' using errcode = 'P0001';
    end if;

    if v_stay.status = 'discharged' then
      v_already_discharged := true;
    end if;
  else
    if v_reason is null or length(v_reason) < 3 then
      raise exception 'Le motif d''hospitalisation est requis.' using errcode = '22023';
    end if;

    if not exists (
      select 1 from public.patients
      where id = p_patient_id
        and clinic_id = v_clinic
        and deleted_at is null
    ) then
      raise exception 'Patient introuvable.' using errcode = 'P0001';
    end if;

    if exists (
      select 1 from public.hospitalizations
      where patient_id = p_patient_id
        and status = 'admitted'
    ) then
      raise exception 'Ce patient a deja une hospitalisation en cours.' using errcode = 'P0001';
    end if;

    if p_status = 'discharged' and v_discharged < v_admitted then
      raise exception 'La date de sortie precede la date d''admission.' using errcode = '22023';
    end if;

    perform set_config('app.audit_operation', 'hospitalization.create', true);

    insert into public.invoices (clinic_id, patient_id, status, created_by)
    values (v_clinic, p_patient_id, 'unpaid', auth.uid())
    returning * into v_invoice;

    insert into public.hospitalizations (
      id, clinic_id, patient_id, invoice_id, admitted_at, ward, reason, notes,
      daily_rate_xof, status, created_by
    )
    values (
      p_id, v_clinic, p_patient_id, v_invoice.id, v_admitted,
      nullif(trim(coalesce(p_ward, '')), ''), v_reason,
      nullif(trim(coalesce(p_notes, '')), ''), p_daily_rate_xof,
      'admitted', auth.uid()
    )
    returning * into v_stay;

    v_created := true;
  end if;

  for v_charge in select * from jsonb_array_elements(p_charges)
  loop
    v_item_id := nullif(trim(coalesce(v_charge->>'id', '')), '')::uuid;
    if v_item_id is null then
      raise exception 'Identifiant d''acte requis.' using errcode = '22023';
    end if;

    select * into v_existing from public.invoice_items where id = v_item_id;

    if found then
      if v_existing.hospitalization_id is distinct from v_stay.id then
        raise exception 'Identifiant d''acte deja utilise.' using errcode = '23505';
      end if;
      continue;
    end if;

    if v_stay.status = 'discharged' then
      raise exception 'Ce sejour est deja cloture : acte refuse.' using errcode = 'P0001';
    end if;

    v_service_id := nullif(trim(coalesce(v_charge->>'serviceId', '')), '')::uuid;
    v_note := nullif(trim(coalesce(v_charge->>'note', '')), '');
    v_quantity := coalesce(nullif(trim(coalesce(v_charge->>'quantity', '')), '')::integer, 1);

    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'Quantite d''acte invalide (1 a 100).' using errcode = '22023';
    end if;

    if v_service_id is not null then
      select * into v_service
      from public.services
      where id = v_service_id
        and clinic_id = v_clinic
        and is_active
        and category <> 'consultation';

      if not found then
        raise exception 'Acte introuvable ou non facturable en sejour.' using errcode = 'P0001';
      end if;

      v_label := v_service.name || coalesce(' — ' || v_note, '');
      v_unit_price := v_service.price_xof;
    else
      v_label := nullif(trim(coalesce(v_charge->>'label', '')), '');
      if v_label is null or length(v_label) < 2 then
        raise exception 'Libelle d''acte requis.' using errcode = '22023';
      end if;
      v_label := v_label || coalesce(' — ' || v_note, '');
      v_unit_price := nullif(trim(coalesce(v_charge->>'unitPriceXof', '')), '')::bigint;
      if v_unit_price is null or v_unit_price < 0 or v_unit_price > 10000000 then
        raise exception 'Montant d''acte invalide.' using errcode = '22023';
      end if;
    end if;

    v_charged_at := coalesce(
      nullif(trim(coalesce(v_charge->>'chargedAt', '')), '')::timestamptz,
      now()
    );

    insert into public.invoice_items (
      id, clinic_id, invoice_id, service_id, description, quantity,
      unit_price_xof, hospitalization_id, charged_at, hospitalization_kind
    )
    values (
      v_item_id, v_clinic, v_stay.invoice_id, v_service_id, v_label,
      v_quantity, v_unit_price, v_stay.id, v_charged_at, 'care'
    );
  end loop;

  if v_stay.invoice_id is not null and not v_already_discharged then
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
  end if;

  if p_status = 'discharged' and not v_already_discharged then
    if v_discharged < v_stay.admitted_at then
      raise exception 'La date de sortie precede la date d''admission.' using errcode = '22023';
    end if;

    v_days := least(
      3650,
      greatest(
        1,
        ((v_discharged at time zone 'Africa/Dakar')::date
          - (v_stay.admitted_at at time zone 'Africa/Dakar')::date)
      )
    );

    perform set_config('app.audit_operation', 'hospitalization.discharge', true);

    if v_stay.invoice_id is not null and v_stay.daily_rate_xof > 0 then
      v_accommodation_id := coalesce(p_discharge_item_id, gen_random_uuid());

      select * into v_existing from public.invoice_items where id = v_accommodation_id;

      if not found then
        insert into public.invoice_items (
          id, clinic_id, invoice_id, service_id, description, quantity,
          unit_price_xof, hospitalization_id, hospitalization_kind
        )
        values (
          v_accommodation_id, v_clinic, v_stay.invoice_id, null,
          'Hebergement hospitalier'
            || coalesce(' - ' || v_stay.ward, '')
            || ' (' || v_days || ' jour' || case when v_days > 1 then 's' else '' end || ')',
          v_days, v_stay.daily_rate_xof, v_stay.id, 'accommodation'
        );
      end if;
    end if;

    update public.hospitalizations
    set status = 'discharged',
        discharged_at = v_discharged,
        discharge_reason = nullif(trim(coalesce(p_discharge_reason, '')), ''),
        notes = coalesce(nullif(trim(coalesce(p_discharge_notes, '')), ''), notes)
    where id = v_stay.id
    returning * into v_stay;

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
  end if;

  select * into v_stay from public.hospitalizations where id = v_stay.id;
  select * into v_invoice from public.invoices where id = v_stay.invoice_id;

  return jsonb_build_object(
    'hospitalization_id', v_stay.id,
    'status', v_stay.status,
    'invoice_id', v_stay.invoice_id,
    'invoice_number', v_invoice.invoice_number,
    'total_xof', coalesce(v_invoice.total_xof, 0),
    'amount_paid_xof', coalesce(v_invoice.amount_paid_xof, 0),
    'balance_xof', coalesce(v_invoice.balance_xof, 0),
    'created', v_created
  );
end;
$$;

revoke all on function public.sync_hospitalization(
  uuid, uuid, text, text, bigint, timestamptz, text, text, timestamptz, text, text, uuid, jsonb
) from public, anon;

grant execute on function public.sync_hospitalization(
  uuid, uuid, text, text, bigint, timestamptz, text, text, timestamptz, text, text, uuid, jsonb
) to authenticated;
