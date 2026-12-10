-- ---------------------------------------------------------------------------
-- Annulation contrôlée des factures
-- ---------------------------------------------------------------------------
-- Une facture ne peut être annulée que si aucun paiement n'a été encaissé.
-- L'autorisation dépend de la permission granulaire `invoices.cancel`, que
-- l'administrateur peut accorder ou retirer à chaque compte.

alter table public.invoices
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles (id) on delete set null,
  add column if not exists cancel_reason text;

create or replace function public.cancel_invoice(
  p_invoice_id uuid,
  p_reason text default null
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice public.invoices;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('invoices.cancel') then
    raise exception 'Accès refusé : annulation de facture non autorisée.' using errcode = '42501';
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
    raise exception 'Cette facture est déjà annulée ou remboursée.' using errcode = 'P0001';
  end if;

  if v_invoice.amount_paid_xof > 0 then
    raise exception
      'Impossible d''annuler une facture déjà payée : remboursez d''abord le paiement.'
      using errcode = 'P0001';
  end if;

  update public.invoices
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      cancel_reason = nullif(trim(p_reason), ''),
      updated_at = now()
  where id = p_invoice_id
  returning * into v_invoice;

  return v_invoice;
end;
$$;

revoke all on function public.cancel_invoice(uuid, text) from public, anon;
grant execute on function public.cancel_invoice(uuid, text) to authenticated;
