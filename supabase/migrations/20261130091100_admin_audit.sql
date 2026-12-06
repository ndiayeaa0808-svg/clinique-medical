-- ===========================================================================
-- 0012 — Journal d'audit alimenté automatiquement
-- Un trigger générique trace les écritures sur les tables sensibles.
-- Seuls l'acteur, l'action, l'entité et les NOMS de colonnes modifiées sont
-- enregistrés : aucune valeur métier ou médicale n'est dupliquée dans
-- `metadata` (principe de minimisation, cf. conception §7.5).
-- ===========================================================================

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
    jsonb_build_object('changed', v_changed)
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles',
    'user_roles',
    'patients',
    'doctor_schedules',
    'doctor_leaves',
    'appointments',
    'medical_consultations',
    'prescriptions',
    'medical_documents',
    'invoices',
    'payments',
    'refunds',
    'medical_specialties',
    'services',
    'clinic_settings',
    'clinic_hours',
    'public_pages',
    'blog_posts',
    'contact_messages'
  ]
  loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s;', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$s
         for each row execute function public.audit_row_change();',
      t
    );
  end loop;
end;
$$;
