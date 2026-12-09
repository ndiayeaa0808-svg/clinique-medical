-- ---------------------------------------------------------------------------
-- Catalogue par défaut, déduplication patients et guichet unique
-- ---------------------------------------------------------------------------

create or replace function public.seed_clinic_catalog(p_clinic_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_clinic_id is null then
    return;
  end if;

  insert into public.medical_specialties (
    clinic_id, name, slug, description, icon, sort_order, is_active
  )
  select p_clinic_id, v.name, v.slug, v.description, v.icon, v.sort_order, true
  from (values
    ('Médecine générale', 'medecine-generale', 'Suivi médical général et consultations de proximité.', 'stethoscope', 10),
    ('Pédiatrie', 'pediatrie', 'Santé et suivi des nourrissons, enfants et adolescents.', 'baby', 20),
    ('Gynécologie', 'gynecologie', 'Santé de la femme, suivi gynécologique et grossesse.', 'heart', 30),
    ('Cardiologie', 'cardiologie', 'Prévention et suivi des maladies cardiovasculaires.', 'heart-pulse', 40),
    ('Dermatologie', 'dermatologie', 'Diagnostic et traitement des affections de la peau.', 'sparkles', 50),
    ('ORL', 'orl', 'Oreilles, nez et gorge.', 'ear', 60),
    ('Ophtalmologie', 'ophtalmologie', 'Santé des yeux et de la vision.', 'eye', 70),
    ('Dentaire', 'dentaire', 'Soins bucco-dentaires et prévention.', 'smile', 80),
    ('Chirurgie générale', 'chirurgie-generale', 'Consultations et suivi chirurgical.', 'scissors', 90),
    ('Médecine interne', 'medecine-interne', 'Prise en charge des pathologies complexes de l''adulte.', 'activity', 100),
    ('Radiologie', 'radiologie', 'Imagerie médicale et examens diagnostiques.', 'scan', 110),
    ('Laboratoire', 'laboratoire', 'Analyses biologiques et examens de laboratoire.', 'flask-conical', 120)
  ) as v(name, slug, description, icon, sort_order)
  where not exists (
    select 1
    from public.medical_specialties ms
    where ms.clinic_id = p_clinic_id
      and (ms.slug = v.slug or lower(ms.name) = lower(v.name))
  )
  on conflict (clinic_id, slug) do nothing;

  insert into public.services (
    clinic_id, name, slug, description, specialty_id,
    price_xof, duration_minutes, sort_order, is_active
  )
  select
    p_clinic_id,
    v.name,
    v.slug,
    v.description,
    ms.id,
    v.price_xof,
    v.duration_minutes,
    v.sort_order,
    true
  from (values
    ('Consultation générale', 'consultation-generale', 'Consultation médicale générale.', 'medecine-generale', 10000, 20, 10),
    ('Consultation de suivi', 'consultation-de-suivi', 'Consultation de contrôle ou de suivi.', 'medecine-generale', 5000, 15, 20),
    ('Urgence médicale', 'urgence-medicale', 'Prise en charge d''une urgence non vitale.', 'medecine-generale', 20000, 30, 30),
    ('Certificat médical', 'certificat-medical', 'Rédaction d''un certificat médical.', 'medecine-generale', 5000, 15, 40),
    ('Injection / pansement', 'injection-pansement', 'Soins infirmiers courants.', 'medecine-generale', 5000, 15, 50),
    ('Consultation pédiatrique', 'consultation-pediatrique', 'Consultation et suivi de l''enfant.', 'pediatrie', 10000, 20, 60),
    ('Consultation gynécologique', 'consultation-gynecologique', 'Consultation gynécologique et suivi de grossesse.', 'gynecologie', 15000, 30, 70),
    ('Consultation cardiologique', 'consultation-cardiologique', 'Bilan et suivi cardiovasculaire.', 'cardiologie', 20000, 30, 80),
    ('Consultation dermatologique', 'consultation-dermatologique', 'Consultation de dermatologie.', 'dermatologie', 15000, 30, 90),
    ('Consultation ORL', 'consultation-orl', 'Consultation oreilles, nez et gorge.', 'orl', 15000, 30, 100),
    ('Consultation ophtalmologique', 'consultation-ophtalmologique', 'Consultation des yeux et de la vision.', 'ophtalmologie', 15000, 30, 110),
    ('Consultation dentaire', 'consultation-dentaire', 'Consultation et soins dentaires.', 'dentaire', 15000, 30, 120)
  ) as v(name, slug, description, specialty_slug, price_xof, duration_minutes, sort_order)
  left join public.medical_specialties ms
    on ms.clinic_id = p_clinic_id and ms.slug = v.specialty_slug
  where not exists (
    select 1
    from public.services s
    where s.clinic_id = p_clinic_id
      and (s.slug = v.slug or lower(s.name) = lower(v.name))
  )
  on conflict (clinic_id, slug) do nothing;
end;
$$;

revoke all on function public.seed_clinic_catalog(uuid) from public, anon, authenticated;
grant execute on function public.seed_clinic_catalog(uuid) to service_role;

create or replace function public.trg_seed_clinic_catalog()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_clinic_catalog(new.id);
  return new;
end;
$$;

revoke all on function public.trg_seed_clinic_catalog() from public, anon, authenticated;

drop trigger if exists clinics_seed_default_catalog on public.clinics;
create trigger clinics_seed_default_catalog
  after insert on public.clinics
  for each row execute function public.trg_seed_clinic_catalog();

do $$
declare
  v_clinic uuid;
begin
  for v_clinic in select id from public.clinics loop
    perform public.seed_clinic_catalog(v_clinic);
  end loop;
end;
$$;

create or replace function public.find_duplicate_patient(
  p_clinic_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text default null,
  p_email text default null,
  p_date_of_birth date default null
)
returns table (
  id uuid,
  patient_number text,
  first_name text,
  last_name text
)
language sql
stable
security invoker
set search_path = public
as $$
  select p.id, p.patient_number, p.first_name, p.last_name
  from public.patients p
  where p.clinic_id = p_clinic_id
    and p.clinic_id = public.current_clinic_id()
    and p.deleted_at is null
    and (
      (
        nullif(trim(p_phone), '') is not null
        and regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')
          = regexp_replace(p_phone, '\D', '', 'g')
      )
      or (
        nullif(trim(p_email), '') is not null
        and lower(p.email) = lower(trim(p_email))
      )
      or (
        p_date_of_birth is not null
        and p.date_of_birth = p_date_of_birth
        and lower(p.first_name) = lower(trim(p_first_name))
        and lower(p.last_name) = lower(trim(p_last_name))
      )
    )
  limit 1;
$$;

revoke all on function public.find_duplicate_patient(uuid, text, text, text, text, date)
  from public, anon;
grant execute on function public.find_duplicate_patient(uuid, text, text, text, text, date)
  to authenticated, service_role;
