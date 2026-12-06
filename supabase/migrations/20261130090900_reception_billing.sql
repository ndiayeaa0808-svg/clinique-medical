-- ===========================================================================
-- 0010 — Réception : facturation et encaissement au comptoir.
-- ===========================================================================

create or replace function public.staff_create_invoice(
  p_patient_id uuid,
  p_service_id uuid,
  p_quantity integer default 1,
  p_discount_xof bigint default 0,
  p_due_days integer default 0
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_service public.services;
  v_invoice public.invoices;
  v_unit bigint;
  v_max_discount bigint;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (public.is_receptionist() or public.is_admin()) then
    raise exception 'Accès réservé à la réception.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id and deleted_at is null
  ) then
    raise exception 'Patient introuvable.' using errcode = 'P0001';
  end if;

  if p_quantity is null or p_quantity < 1 or p_quantity > 50 then
    raise exception 'Quantité invalide.' using errcode = 'P0001';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and is_active;

  if not found then
    raise exception 'Cette prestation n''est pas disponible.' using errcode = 'P0001';
  end if;

  v_unit := v_service.price_xof;
  v_max_discount := v_unit * p_quantity;

  if p_discount_xof is null or p_discount_xof < 0 or p_discount_xof > v_max_discount then
    raise exception 'Remise invalide.' using errcode = 'P0001';
  end if;

  insert into public.invoices (
    patient_id, status, discount_xof, due_at, created_by
  )
  values (
    p_patient_id,
    'unpaid',
    p_discount_xof,
    now() + make_interval(days => greatest(coalesce(p_due_days, 0), 0)),
    auth.uid()
  )
  returning * into v_invoice;

  insert into public.invoice_items (
    invoice_id, service_id, description, quantity, unit_price_xof
  )
  values (
    v_invoice.id, p_service_id, v_service.name, p_quantity, v_unit
  );

  select * into v_invoice from public.invoices where id = v_invoice.id;

  return v_invoice;
end;
$$;

revoke all on function public.staff_create_invoice(uuid, uuid, integer, bigint, integer)
  from public, anon;
grant execute on function public.staff_create_invoice(uuid, uuid, integer, bigint, integer)
  to authenticated;

create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount_xof bigint,
  p_method public.payment_method,
  p_reference text default null,
  p_notes text default null
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices;
  v_balance bigint;
  v_payment public.payments;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (public.is_receptionist() or public.is_admin()) then
    raise exception 'Accès réservé à la réception.' using errcode = '42501';
  end if;

  select * into v_invoice
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Facture introuvable.' using errcode = 'P0001';
  end if;

  if v_invoice.status in ('cancelled', 'refunded') then
    raise exception 'Cette facture ne peut plus recevoir de paiement.' using errcode = 'P0001';
  end if;

  v_balance := v_invoice.total_xof - v_invoice.amount_paid_xof;

  if p_amount_xof is null or p_amount_xof <= 0 then
    raise exception 'Montant invalide.' using errcode = 'P0001';
  end if;

  if p_amount_xof > v_balance then
    raise exception 'Le montant dépasse le solde restant (% XOF).', v_balance using errcode = 'P0001';
  end if;

  insert into public.payments (
    invoice_id, patient_id, amount_xof, method, status, reference, notes, recorded_by
  )
  values (
    p_invoice_id,
    v_invoice.patient_id,
    p_amount_xof,
    p_method,
    'confirmed',
    nullif(trim(p_reference), ''),
    nullif(trim(p_notes), ''),
    auth.uid()
  )
  returning * into v_payment;

  return v_payment;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, bigint, public.payment_method, text, text)
  from public, anon;
grant execute on function public.record_invoice_payment(uuid, bigint, public.payment_method, text, text)
  to authenticated;
