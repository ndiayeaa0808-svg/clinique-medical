-- ---------------------------------------------------------------------------
-- Catalogue par défaut : ajoute les actes de soins facturables pendant un
-- séjour pour toute nouvelle clinique (et complète les cliniques existantes).
-- ---------------------------------------------------------------------------

create or replace function public.seed_clinic_care_acts(p_clinic_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_clinic_id is null then
    return;
  end if;

  insert into public.services (
    clinic_id, name, slug, description, category,
    price_xof, duration_minutes, sort_order, is_active
  )
  select
    p_clinic_id,
    v.name,
    v.slug,
    v.description,
    v.category,
    v.price_xof,
    30,
    v.sort_order,
    true
  from (values
    ('Perfusion', 'perfusion', 'Pose et surveillance d''une perfusion.', 'perfusion', 10000::bigint, 10),
    ('Soins infirmiers', 'soins-infirmiers', 'Soins infirmiers et surveillance.', 'soin', 5000::bigint, 11),
    ('Injection', 'injection', 'Injection intramusculaire ou intraveineuse.', 'soin', 2500::bigint, 12),
    ('Pansement', 'pansement', 'Pansement simple ou complexe.', 'soin', 5000::bigint, 13),
    ('Prélèvement sanguin', 'prelevement-sanguin', 'Prélèvement pour analyses.', 'examen', 4000::bigint, 14)
  ) as v(name, slug, description, category, price_xof, sort_order)
  where not exists (
    select 1
    from public.services s
    where s.clinic_id = p_clinic_id
      and (s.slug = v.slug or lower(s.name) = lower(v.name))
  )
  on conflict (clinic_id, slug) do nothing;
end;
$$;

revoke all on function public.seed_clinic_care_acts(uuid) from public, anon, authenticated;
grant execute on function public.seed_clinic_care_acts(uuid) to service_role;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'seed_clinic_catalog'
  ) and not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'seed_clinic_catalog_base'
  ) then
    alter function public.seed_clinic_catalog(uuid) rename to seed_clinic_catalog_base;
  end if;
end;
$$;

create or replace function public.seed_clinic_catalog(p_clinic_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_clinic_catalog_base(p_clinic_id);
  perform public.seed_clinic_care_acts(p_clinic_id);
end;
$$;

revoke all on function public.seed_clinic_catalog(uuid) from public, anon, authenticated;
grant execute on function public.seed_clinic_catalog(uuid) to service_role;

do $$
declare
  v_clinic uuid;
begin
  for v_clinic in select id from public.clinics loop
    perform public.seed_clinic_catalog(v_clinic);
  end loop;
end;
$$;
