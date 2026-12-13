-- L'administrateur est aussi médecin : on lui accorde le rôle « doctor »
-- et une fiche praticien complète, afin qu'il puisse utiliser tous les écrans
-- (agenda, consultations, ordonnances, disponibilités…) sans limite.
-- Le rôle principal reste « admin » (priorité de pickPrimaryRole), donc la
-- navigation et l'accueil restent ceux de l'administration. Comme
-- has_permission() agrège tous les rôles actifs, l'admin hérite aussi des
-- permissions médicales.

-- 1) Accorder le rôle « doctor » aux administrateurs qui ne l'ont pas.
insert into public.user_roles (user_id, role, clinic_id, is_active)
select p.id, 'doctor', p.clinic_id, true
from public.profiles p
where p.clinic_id is not null
  and exists (
    select 1 from public.user_roles a
    where a.user_id = p.id and a.role = 'admin' and a.is_active
  )
  and not exists (
    select 1 from public.user_roles d
    where d.user_id = p.id and d.role = 'doctor'
  );

-- Réactiver le rôle « doctor » s'il existait déjà mais était désactivé.
update public.user_roles d
set is_active = true
from public.profiles p
where d.user_id = p.id
  and d.role = 'doctor'
  and d.is_active = false
  and exists (
    select 1 from public.user_roles a
    where a.user_id = p.id and a.role = 'admin' and a.is_active
  );

-- 2) Créer la fiche praticien manquante (spécialité médecine générale par défaut).
insert into public.doctors (profile_id, clinic_id, primary_specialty_id, is_active)
select
  p.id,
  p.clinic_id,
  (
    select ms.id
    from public.medical_specialties ms
    where ms.clinic_id = p.clinic_id
      and ms.slug = 'medecine-generale'
    limit 1
  ),
  true
from public.profiles p
where p.clinic_id is not null
  and exists (
    select 1 from public.user_roles a
    where a.user_id = p.id and a.role = 'admin' and a.is_active
  )
  and not exists (
    select 1 from public.doctors d
    where d.profile_id = p.id
  );
