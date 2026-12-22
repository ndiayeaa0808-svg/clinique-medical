-- Complète les droits par défaut pour que l'union des rôles admin + doctor
-- couvre réellement les 64 permissions du catalogue (tous les onglets et actions).
insert into public.role_permissions (role, permission_key, allowed)
select r.role, p.permission_key, true
from unnest(array['admin'::public.user_role, 'doctor'::public.user_role]) as r(role)
cross join (values ('medical_records.export')) as p(permission_key)
on conflict (role, permission_key) do update
  set allowed = true,
      updated_at = now();
