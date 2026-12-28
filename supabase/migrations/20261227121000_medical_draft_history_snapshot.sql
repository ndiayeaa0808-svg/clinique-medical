-- ===========================================================================
-- Historique des brouillons : enregistrer le nouvel état (et non l'ancien)
-- lors d'une mise à jour, afin d'obtenir une ligne par version (1, 2, 3...)
-- sans doublon sur la version initiale.
-- ===========================================================================

create or replace function public.record_medical_draft_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.medical_draft_history (
      clinic_id, entity_type, entity_id, version, change_kind, changed_by, snapshot
    )
    values (
      new.clinic_id, tg_argv[0], new.id, new.version, 'created', auth.uid(), to_jsonb(new)
    );
  elsif tg_op = 'UPDATE' then
    insert into public.medical_draft_history (
      clinic_id, entity_type, entity_id, version, change_kind, changed_by, snapshot
    )
    values (
      new.clinic_id, tg_argv[0], new.id, new.version, 'updated', auth.uid(), to_jsonb(new)
    );
  end if;

  return coalesce(new, old);
end;
$$;

revoke all on function public.record_medical_draft_history() from public, anon, authenticated;
