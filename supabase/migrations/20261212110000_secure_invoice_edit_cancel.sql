-- Edition et annulation securisees des factures (code PIN + audit + remboursements).

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_role text;
  v_entity_id uuid;
  v_changed jsonb := '[]'::jsonb;
  v_operation text := nullif(current_setting('app.audit_operation', true), '');
begin
  if tg_op = 'DELETE' then
    v_entity_id := (to_jsonb(old) ->> 'id')::uuid;
  else
    v_entity_id := (to_jsonb(new) ->> 'id')::uuid;
  end if;

  if v_actor is not null then
    select ur.role::text
      into v_actor_role
      from public.user_roles ur
      where ur.user_id = v_actor
        and ur.is_active
      order by ur.created_at
      limit 1;
  end if;

  if tg_op <> 'DELETE' then
    select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
      into v_changed
      from (
        select key as k
        from jsonb_each(to_jsonb(new))
        where tg_op = 'INSERT'
           or (to_jsonb(old) ->> key) is distinct from (to_jsonb(new) ->> key)
      ) as diff;
  end if;

  insert into public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    v_actor,
    v_actor_role,
    lower(tg_op),
    tg_table_name,
    v_entity_id,
    jsonb_strip_nulls(
      jsonb_build_object('changed', v_changed, 'operation', v_operation)
    )
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.staff_update_invoice(
  p_invoice_id uuid,
  p_pin text,
  p_discount_xof bigint default 0,
  p_items jsonb default null
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices;
  v_item jsonb;
  v_item_id uuid;
  v_quantity integer;
  v_unit_price bigint;
  v_new_total bigint;
  v_status public.invoice_status;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.update') then
    raise exception 'Acces refuse : modification de facture non autorisee.' using errcode = '42501';
  end if;

  if p_pin is null or not public.verify_clinic_pin(p_pin) then
    raise exception 'Code PIN incorrect ou non configure.' using errcode = 'P0001';
  end if;

  if p_discount_xof is null or p_discount_xof < 0 then
    raise exception 'Remise invalide.' using errcode = '22023';
  end if;

  select * into v_invoice
  from public.invoices
  where id = p_invoice_id
    and clinic_id = public.current_clinic_id()
  for update;

  if not found then
    raise exception 'Facture introuvable.' using errcode = 'P0001';
  end if;

  if v_invoice.status in ('cancelled', 'refunded') then
    raise exception 'Cette facture est annulee ou remboursee.' using errcode = 'P0001';
  end if;

  perform set_config('app.audit_operation', 'invoice.update', true);

  if p_items is not null then
    if jsonb_typeof(p_items) <> 'array' then
      raise exception 'Liste des lignes invalide.' using errcode = '22023';
    end if;

    for v_item in select * from jsonb_array_elements(p_items) loop
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'Ligne de facture invalide.' using errcode = '22023';
      end if;

      v_item_id := nullif(v_item ->> 'id', '')::uuid;
      v_quantity := nullif(v_item ->> 'quantity', '')::integer;
      v_unit_price := nullif(v_item ->> 'unit_price_xof', '')::bigint;

      if v_item_id is null then
        raise exception 'Ligne de facture invalide.' using errcode = '22023';
      end if;
      if v_quantity is null or v_quantity < 1 or v_quantity > 1000 then
        raise exception 'Quantite invalide (1 a 1000).' using errcode = '22023';
      end if;
      if v_unit_price is null or v_unit_price < 0 or v_unit_price > 100000000 then
        raise exception 'Prix unitaire invalide.' using errcode = '22023';
      end if;

      update public.invoice_items
      set quantity = v_quantity,
          unit_price_xof = v_unit_price
      where id = v_item_id
        and invoice_id = p_invoice_id;

      if not found then
        raise exception 'Ligne de facture introuvable.' using errcode = 'P0001';
      end if;
    end loop;
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id;

  if p_discount_xof > v_invoice.subtotal_xof then
    raise exception 'La remise ne peut pas depasser le sous-total.' using errcode = 'P0001';
  end if;

  v_new_total := greatest(v_invoice.subtotal_xof - p_discount_xof, 0);

  if v_invoice.amount_paid_xof > v_new_total then
    raise exception
      'Le nouveau total est inferieur aux paiements deja encaisses. Remboursez d''abord la difference.'
      using errcode = 'P0001';
  end if;

  v_status := case
    when v_invoice.amount_paid_xof <= 0 then 'unpaid'::public.invoice_status
    when v_invoice.amount_paid_xof >= v_new_total then 'paid'::public.invoice_status
    else 'partially_paid'::public.invoice_status
  end;

  update public.invoices
  set discount_xof = p_discount_xof,
      status = v_status,
      updated_at = now()
  where id = p_invoice_id
  returning * into v_invoice;

  return v_invoice;
end;
$$;

create or replace function public.cancel_invoice_secure(
  p_invoice_id uuid,
  p_pin text,
  p_reason text default null
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices;
  v_payment record;
  v_reason text := nullif(trim(p_reason), '');
  v_refund_reason text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.cancel') then
    raise exception 'Acces refuse : annulation de facture non autorisee.' using errcode = '42501';
  end if;

  if p_pin is null or not public.verify_clinic_pin(p_pin) then
    raise exception 'Code PIN incorrect ou non configure.' using errcode = 'P0001';
  end if;

  select * into v_invoice
  from public.invoices
  where id = p_invoice_id
    and clinic_id = public.current_clinic_id()
  for update;

  if not found then
    raise exception 'Facture introuvable.' using errcode = 'P0001';
  end if;

  if v_invoice.status in ('cancelled', 'refunded') then
    raise exception 'Cette facture est deja annulee ou remboursee.' using errcode = 'P0001';
  end if;

  v_refund_reason := coalesce(v_reason, 'Annulation de facture');

  perform set_config('app.audit_operation', 'invoice.cancel', true);

  if v_invoice.amount_paid_xof > 0 then
    for v_payment in
      select id, amount_xof
      from public.payments
      where invoice_id = p_invoice_id
        and status = 'confirmed'
      for update
    loop
      insert into public.refunds (payment_id, invoice_id, amount_xof, reason, processed_by)
      values (v_payment.id, p_invoice_id, v_payment.amount_xof, v_refund_reason, auth.uid());
    end loop;

    update public.payments
    set status = 'refunded'
    where invoice_id = p_invoice_id
      and status = 'confirmed';

    update public.cash_receipts
    set status = 'cancelled',
        cancelled_by = auth.uid(),
        cancelled_at = now(),
        cancelled_reason = v_refund_reason,
        updated_at = now()
    where invoice_id = p_invoice_id
      and status = 'issued';
  end if;

  update public.payments
  set status = 'failed'
  where invoice_id = p_invoice_id
    and status = 'pending';

  update public.invoices
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      cancel_reason = v_reason,
      updated_at = now()
  where id = p_invoice_id
  returning * into v_invoice;

  return v_invoice;
end;
$$;

revoke all on function public.staff_update_invoice(uuid, text, bigint, jsonb) from public, anon;
revoke all on function public.cancel_invoice_secure(uuid, text, text) from public, anon;
grant execute on function public.staff_update_invoice(uuid, text, bigint, jsonb) to authenticated;
grant execute on function public.cancel_invoice_secure(uuid, text, text) to authenticated;
