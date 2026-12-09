-- ---------------------------------------------------------------------------
-- Catalogue par défaut étendu : spécialités supplémentaires et grille tarifaire
-- complète (prix en XOF). Idempotent : n'écrase aucune donnée existante.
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
    ('Laboratoire', 'laboratoire', 'Analyses biologiques et examens de laboratoire.', 'flask-conical', 120),
    ('Neurologie', 'neurologie', 'Diagnostic et suivi des affections du système nerveux.', 'brain', 130),
    ('Psychiatrie', 'psychiatrie', 'Santé mentale et accompagnement psychologique.', 'brain-circuit', 140),
    ('Gastro-entérologie', 'gastro-enterologie', 'Troubles digestifs et hépatiques.', 'activity', 150),
    ('Urologie', 'urologie', 'Santé de l''appareil urinaire et masculin.', 'droplet', 160),
    ('Rhumatologie', 'rhumatologie', 'Articulations, os et maladies rhumatismales.', 'bone', 170),
    ('Endocrinologie', 'endocrinologie', 'Diabète, thyroïde et troubles hormonaux.', 'activity', 180),
    ('Pneumologie', 'pneumologie', 'Maladies respiratoires et poumons.', 'wind', 190),
    ('Orthopédie', 'orthopedie', 'Traumatologie et chirurgie de l''appareil locomoteur.', 'bone', 200),
    ('Kinésithérapie', 'kinesitherapie', 'Rééducation et réadaptation fonctionnelle.', 'dumbbell', 210),
    ('Maternité', 'maternite', 'Suivi de grossesse, accouchement et post-partum.', 'baby', 220),
    ('Nutrition', 'nutrition', 'Conseils diététiques et suivi nutritionnel.', 'apple', 230),
    ('Vaccination', 'vaccination', 'Vaccins et prévention.', 'syringe', 240)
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
    ('Consultation dentaire', 'consultation-dentaire', 'Consultation et soins dentaires.', 'dentaire', 15000, 30, 120),
    ('Consultation neurologique', 'consultation-neurologique', 'Consultation et suivi neurologique.', 'neurologie', 25000, 30, 130),
    ('Consultation psychiatrique', 'consultation-psychiatrique', 'Consultation et suivi psychiatrique.', 'psychiatrie', 25000, 45, 140),
    ('Consultation gastro-entérologique', 'consultation-gastro-enterologique', 'Consultation digestive et hépatique.', 'gastro-enterologie', 20000, 30, 150),
    ('Consultation urologique', 'consultation-urologique', 'Consultation et suivi urologique.', 'urologie', 20000, 30, 160),
    ('Consultation rhumatologique', 'consultation-rhumatologique', 'Consultation des articulations et des os.', 'rhumatologie', 20000, 30, 170),
    ('Consultation endocrinologique', 'consultation-endocrinologique', 'Suivi diabète, thyroïde et hormones.', 'endocrinologie', 20000, 30, 180),
    ('Consultation pneumologique', 'consultation-pneumologique', 'Consultation des voies respiratoires.', 'pneumologie', 20000, 30, 190),
    ('Consultation orthopédique', 'consultation-orthopedique', 'Consultation traumatologique et orthopédique.', 'orthopedie', 25000, 30, 200),
    ('Séance de kinésithérapie', 'seance-kinesitherapie', 'Séance de rééducation fonctionnelle.', 'kinesitherapie', 10000, 45, 210),
    ('Consultation prénatale', 'consultation-prenatale', 'Suivi de grossesse et consultation prénatale.', 'maternite', 15000, 30, 220),
    ('Consultation nutritionnelle', 'consultation-nutritionnelle', 'Conseils diététiques et suivi nutritionnel.', 'nutrition', 10000, 30, 230),
    ('Vaccination', 'vaccination-service', 'Acte de vaccination et prévention.', 'vaccination', 5000, 15, 240),
    ('Échographie', 'echographie', 'Examen d''imagerie par ultrasons.', 'radiologie', 20000, 30, 250),
    ('Radiographie', 'radiographie', 'Examen radiographique standard.', 'radiologie', 15000, 20, 260),
    ('Bilan sanguin complet', 'bilan-sanguin-complet', 'Prélèvement et analyse sanguine complète.', 'laboratoire', 15000, 15, 270),
    ('Test de grossesse', 'test-de-grossesse', 'Test biologique de grossesse.', 'laboratoire', 5000, 15, 280),
    ('Suture / petite chirurgie', 'suture-petite-chirurgie', 'Petite chirurgie et soins de plaies.', 'chirurgie-generale', 25000, 45, 290)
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

-- Applique le catalogue étendu à toutes les cliniques existantes.
do $$
declare
  v_clinic uuid;
begin
  for v_clinic in select id from public.clinics loop
    perform public.seed_clinic_catalog(v_clinic);
  end loop;
end;
$$;
