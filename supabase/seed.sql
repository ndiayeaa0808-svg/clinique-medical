-- ===========================================================================
-- Données de démonstration (idempotent)
-- ===========================================================================
-- Les comptes utilisateurs (auth.users) ne sont volontairement pas insérés ici :
-- la création passe par l'inscription ou le tableau de bord Supabase, puis
-- l'attribution des rôles via la fonction public.assign_role(...).
--
-- Exemple, une fois un utilisateur créé avec l'email medecin@clinique.test :
--   select public.assign_role(
--     (select id from public.profiles where email = 'medecin@clinique.test'),
--     'doctor'
--   );
--   insert into public.doctors (profile_id, primary_specialty_id, bio)
--   select p.id, s.id, 'Médecin généraliste'
--   from public.profiles p, public.medical_specialties s
--   where p.email = 'medecin@clinique.test' and s.slug = 'medecine-generale';
-- ===========================================================================

insert into public.clinic_settings (id, name, legal_name, address, city, country)
values (
  '00000000-0000-0000-0000-000000000001',
  '[NOM_CLINIQUE]',
  '[NOM_CLINIQUE]',
  '[ADRESSE]',
  'Dakar',
  'SN'
)
on conflict (id) do nothing;

insert into public.clinic_hours (day_of_week, open_time, close_time, is_closed)
values
  (1, '08:00', '18:00', false),
  (2, '08:00', '18:00', false),
  (3, '08:00', '18:00', false),
  (4, '08:00', '18:00', false),
  (5, '08:00', '18:00', false),
  (6, '08:00', '14:00', false),
  (0, '00:00', '00:01', true)
on conflict (day_of_week) do nothing;

insert into public.medical_specialties (id, name, slug, description, sort_order)
values
  ('11111111-1111-1111-1111-111111111111', 'Médecine générale', 'medecine-generale', 'Consultations générales et suivi médical.', 1),
  ('22222222-2222-2222-2222-222222222222', 'Pédiatrie', 'pediatrie', 'Santé de l''enfant et de l''adolescent.', 2),
  ('33333333-3333-3333-3333-333333333333', 'Cardiologie', 'cardiologie', 'Diagnostic et suivi des maladies cardiovasculaires.', 3),
  ('44444444-4444-4444-4444-444444444444', 'Gynécologie', 'gynecologie', 'Santé de la femme et suivi de grossesse.', 4),
  ('55555555-5555-5555-5555-555555555555', 'Dermatologie', 'dermatologie', 'Affections de la peau.', 5)
on conflict (id) do nothing;

insert into public.services (id, name, slug, description, specialty_id, price_xof, duration_minutes, sort_order)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Consultation générale', 'consultation-generale', 'Consultation de médecine générale.', '11111111-1111-1111-1111-111111111111', 15000, 30, 1),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Consultation pédiatrique', 'consultation-pediatrique', 'Consultation pour enfant.', '22222222-2222-2222-2222-222222222222', 20000, 30, 2),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'Consultation cardiologique', 'consultation-cardiologique', 'Bilan et suivi cardiologique.', '33333333-3333-3333-3333-333333333333', 30000, 45, 3),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'Consultation gynécologique', 'consultation-gynecologique', 'Consultation gynécologique.', '44444444-4444-4444-4444-444444444444', 25000, 30, 4),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'Consultation dermatologique', 'consultation-dermatologique', 'Consultation dermatologique.', '55555555-5555-5555-5555-555555555555', 20000, 30, 5)
on conflict (id) do nothing;

insert into public.patients (
  id, patient_number, first_name, last_name, date_of_birth, sex, phone, email, address
)
values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'PAT-2026-900001', 'Aminata', 'Diop', '1992-04-12', 'F', '+221770000001', 'aminata.diop@example.test', 'Plateau, Dakar'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'PAT-2026-900002', 'Moussa', 'Ndiaye', '1985-11-03', 'M', '+221770000002', 'moussa.ndiaye@example.test', 'Médina, Dakar'),
  ('bbbbbbbb-0000-0000-0000-000000000003', 'PAT-2026-900003', 'Fatou', 'Sarr', '2001-07-21', 'F', '+221770000003', 'fatou.sarr@example.test', 'Point E, Dakar'),
  ('bbbbbbbb-0000-0000-0000-000000000004', 'PAT-2026-900004', 'Ibrahima', 'Fall', '1978-01-30', 'M', '+221770000004', 'ibrahima.fall@example.test', 'Ouakam, Dakar'),
  ('bbbbbbbb-0000-0000-0000-000000000005', 'PAT-2026-900005', 'Awa', 'Gueye', '2015-09-09', 'F', '+221770000005', null, 'Yoff, Dakar')
on conflict (id) do nothing;

insert into public.public_pages (slug, title, content, status, seo_title, seo_description)
values (
  'accueil',
  'Bienvenue à la clinique',
  '{"blocks": []}'::jsonb,
  'draft',
  '[NOM_CLINIQUE] — Votre santé, notre priorité',
  'Plateforme de gestion médicale de la clinique.'
)
on conflict (slug) do nothing;
