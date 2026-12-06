-- ===========================================================================
-- 0005 — Vues publiques en lecture seule (champs non sensibles)
-- ===========================================================================

create or replace view public.v_public_doctors as
select
  d.id,
  p.first_name,
  p.last_name,
  p.avatar_url,
  d.bio,
  d.consultation_duration_minutes,
  s.name as specialty_name,
  s.slug as specialty_slug
from public.doctors d
join public.profiles p on p.id = d.profile_id
left join public.medical_specialties s on s.id = d.primary_specialty_id
where d.is_active
  and p.is_active
  and p.deleted_at is null;

revoke all on public.v_public_doctors from public;
grant select on public.v_public_doctors to anon, authenticated;
