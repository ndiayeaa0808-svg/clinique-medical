-- ===========================================================================
-- 0003 — Row Level Security : activation + politiques par rôle
-- Principe du moindre privilège. La RLS est la dernière ligne de défense.
-- ===========================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'user_roles', 'patients', 'medical_specialties', 'doctors',
    'receptionists', 'clinic_settings', 'clinic_hours', 'services',
    'doctor_services', 'doctor_schedules', 'doctor_leaves', 'blocked_slots',
    'appointments', 'appointment_status_history', 'patient_medical_records',
    'medical_consultations', 'consultation_amendments', 'medical_notes',
    'diagnoses', 'allergies', 'prescriptions', 'prescription_items',
    'medical_documents', 'invoices', 'invoice_items', 'payments',
    'payment_transactions', 'refunds', 'notifications',
    'notification_preferences', 'notification_outbox', 'audit_logs',
    'consent_records', 'public_pages', 'blog_posts', 'contact_messages'
  ]
  loop
    execute format('alter table public.%I enable row level security;', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles_select_self_or_staff"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

create policy "profiles_update_self"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_admin_all"
  on public.profiles for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- user_roles (écriture privilégiée via RPC assign_role)
-- ---------------------------------------------------------------------------
create policy "user_roles_select_self_or_admin"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "user_roles_admin_all"
  on public.user_roles for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- patients
-- ---------------------------------------------------------------------------
create policy "patients_select"
  on public.patients for select to authenticated
  using (
    profile_id = auth.uid()
    or public.is_receptionist()
    or public.is_admin()
    or public.can_access_patient(id)
  );

create policy "patients_insert_staff"
  on public.patients for insert to authenticated
  with check (public.is_receptionist() or public.is_admin());

create policy "patients_update_staff"
  on public.patients for update to authenticated
  using (public.is_receptionist() or public.is_admin())
  with check (public.is_receptionist() or public.is_admin());

create policy "patients_delete_admin"
  on public.patients for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- doctors / receptionists
-- ---------------------------------------------------------------------------
create policy "doctors_select_public_or_staff"
  on public.doctors for select to anon, authenticated
  using (is_active or public.is_staff());

create policy "doctors_admin_write"
  on public.doctors for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "receptionists_select_self_or_admin"
  on public.receptionists for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

create policy "receptionists_admin_write"
  on public.receptionists for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Paramètres clinique & offres
-- ---------------------------------------------------------------------------
create policy "clinic_settings_select_all"
  on public.clinic_settings for select to anon, authenticated
  using (true);

create policy "clinic_settings_admin_write"
  on public.clinic_settings for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "clinic_hours_select_all"
  on public.clinic_hours for select to anon, authenticated
  using (true);

create policy "clinic_hours_admin_write"
  on public.clinic_hours for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "specialties_select_all"
  on public.medical_specialties for select to anon, authenticated
  using (true);

create policy "specialties_admin_write"
  on public.medical_specialties for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "services_select_public_or_staff"
  on public.services for select to anon, authenticated
  using (is_active or public.is_staff());

create policy "services_admin_write"
  on public.services for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "doctor_services_select_all"
  on public.doctor_services for select to anon, authenticated
  using (true);

create policy "doctor_services_admin_write"
  on public.doctor_services for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Planification
-- ---------------------------------------------------------------------------
create policy "doctor_schedules_select_owner_or_staff"
  on public.doctor_schedules for select to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_staff());

create policy "doctor_schedules_admin_write"
  on public.doctor_schedules for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "doctor_leaves_select_owner_or_staff"
  on public.doctor_leaves for select to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_staff());

create policy "doctor_leaves_admin_write"
  on public.doctor_leaves for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "blocked_slots_select_owner_or_staff"
  on public.blocked_slots for select to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_staff());

create policy "blocked_slots_staff_write"
  on public.blocked_slots for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Rendez-vous
-- ---------------------------------------------------------------------------
create policy "appointments_select"
  on public.appointments for select to authenticated
  using (
    patient_id = public.current_patient_id()
    or doctor_id = public.current_doctor_id()
    or public.is_receptionist()
    or public.is_admin()
  );

create policy "appointments_insert"
  on public.appointments for insert to authenticated
  with check (
    patient_id = public.current_patient_id()
    or doctor_id = public.current_doctor_id()
    or public.is_receptionist()
    or public.is_admin()
  );

create policy "appointments_update_staff"
  on public.appointments for update to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_receptionist() or public.is_admin())
  with check (doctor_id = public.current_doctor_id() or public.is_receptionist() or public.is_admin());

create policy "appointments_delete_reception_admin"
  on public.appointments for delete to authenticated
  using (public.is_receptionist() or public.is_admin());

create policy "appointment_history_select"
  on public.appointment_status_history for select to authenticated
  using (
    exists (
      select 1 from public.appointments a
      where a.id = appointment_status_history.appointment_id
        and (
          a.patient_id = public.current_patient_id()
          or a.doctor_id = public.current_doctor_id()
          or public.is_receptionist()
          or public.is_admin()
        )
    )
  );

create policy "appointment_history_insert_staff"
  on public.appointment_status_history for insert to authenticated
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Dossier médical (médecins auteurs uniquement ; patient en lecture restreinte)
-- ---------------------------------------------------------------------------
create policy "medical_records_select"
  on public.patient_medical_records for select to authenticated
  using (public.can_access_patient(patient_id) or patient_id = public.current_patient_id());

create policy "medical_records_doctor_write"
  on public.patient_medical_records for all to authenticated
  using (public.is_doctor() and public.can_access_patient(patient_id))
  with check (public.is_doctor() and public.can_access_patient(patient_id));

create policy "consultations_select"
  on public.medical_consultations for select to authenticated
  using (
    public.can_access_patient(patient_id)
    or (patient_id = public.current_patient_id() and status in ('finalized', 'amended'))
  );

create policy "consultations_doctor_insert"
  on public.medical_consultations for insert to authenticated
  with check (public.is_doctor() and doctor_id = public.current_doctor_id() and public.can_access_patient(patient_id));

create policy "consultations_doctor_update"
  on public.medical_consultations for update to authenticated
  using (public.is_doctor() and doctor_id = public.current_doctor_id() and public.can_access_patient(patient_id))
  with check (public.is_doctor() and doctor_id = public.current_doctor_id() and public.can_access_patient(patient_id));

create policy "amendments_doctor_select"
  on public.consultation_amendments for select to authenticated
  using (
    exists (
      select 1 from public.medical_consultations c
      where c.id = consultation_amendments.consultation_id
        and public.can_access_patient(c.patient_id)
    )
  );

create policy "amendments_doctor_insert"
  on public.consultation_amendments for insert to authenticated
  with check (
    changed_by = auth.uid()
    and exists (
      select 1 from public.medical_consultations c
      where c.id = consultation_amendments.consultation_id
        and c.doctor_id = public.current_doctor_id()
        and public.can_access_patient(c.patient_id)
    )
  );

create policy "notes_select"
  on public.medical_notes for select to authenticated
  using (
    public.can_access_patient(patient_id)
    or (
      patient_id = public.current_patient_id()
      and is_private = false
      and type <> 'internal'
    )
  );

create policy "notes_doctor_write"
  on public.medical_notes for all to authenticated
  using (public.is_doctor() and public.can_access_patient(patient_id))
  with check (public.is_doctor() and author_id = auth.uid() and public.can_access_patient(patient_id));

create policy "diagnoses_select"
  on public.diagnoses for select to authenticated
  using (public.can_access_patient(patient_id) or patient_id = public.current_patient_id());

create policy "diagnoses_doctor_write"
  on public.diagnoses for all to authenticated
  using (public.is_doctor() and public.can_access_patient(patient_id))
  with check (public.is_doctor() and public.can_access_patient(patient_id));

create policy "allergies_select"
  on public.allergies for select to authenticated
  using (public.can_access_patient(patient_id) or patient_id = public.current_patient_id());

create policy "allergies_doctor_write"
  on public.allergies for all to authenticated
  using (public.is_doctor() and public.can_access_patient(patient_id))
  with check (public.is_doctor() and public.can_access_patient(patient_id));

create policy "prescriptions_select"
  on public.prescriptions for select to authenticated
  using (
    public.can_access_patient(patient_id)
    or (patient_id = public.current_patient_id() and status = 'issued')
  );

create policy "prescriptions_doctor_write"
  on public.prescriptions for all to authenticated
  using (public.is_doctor() and doctor_id = public.current_doctor_id() and public.can_access_patient(patient_id))
  with check (public.is_doctor() and doctor_id = public.current_doctor_id() and public.can_access_patient(patient_id));

create policy "prescription_items_select"
  on public.prescription_items for select to authenticated
  using (
    exists (
      select 1
      from public.prescriptions rx
      where rx.id = prescription_items.prescription_id
        and (
          public.can_access_patient(rx.patient_id)
          or (rx.patient_id = public.current_patient_id() and rx.status = 'issued')
        )
    )
  );

create policy "prescription_items_doctor_write"
  on public.prescription_items for all to authenticated
  using (
    exists (
      select 1
      from public.prescriptions rx
      where rx.id = prescription_items.prescription_id
        and rx.doctor_id = public.current_doctor_id()
        and public.can_access_patient(rx.patient_id)
    )
  )
  with check (
    exists (
      select 1
      from public.prescriptions rx
      where rx.id = prescription_items.prescription_id
        and rx.doctor_id = public.current_doctor_id()
        and public.can_access_patient(rx.patient_id)
    )
  );

-- ---------------------------------------------------------------------------
-- Documents médicaux
-- ---------------------------------------------------------------------------
create policy "documents_select"
  on public.medical_documents for select to authenticated
  using (
    public.can_access_patient(patient_id)
    or (patient_id = public.current_patient_id() and is_confidential = false)
  );

create policy "documents_insert"
  on public.medical_documents for insert to authenticated
  with check (
    (public.is_doctor() and public.can_access_patient(patient_id))
    or (public.is_receptionist() and category = 'admin')
  );

create policy "documents_update_owner_or_admin"
  on public.medical_documents for update to authenticated
  using (uploaded_by = auth.uid() or public.is_admin())
  with check (uploaded_by = auth.uid() or public.is_admin());

create policy "documents_delete_admin"
  on public.medical_documents for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Finance
-- ---------------------------------------------------------------------------
create policy "invoices_select"
  on public.invoices for select to authenticated
  using (patient_id = public.current_patient_id() or public.is_receptionist() or public.is_admin());

create policy "invoices_insert_staff"
  on public.invoices for insert to authenticated
  with check (public.is_receptionist() or public.is_admin());

create policy "invoices_update_staff"
  on public.invoices for update to authenticated
  using (public.is_receptionist() or public.is_admin())
  with check (public.is_receptionist() or public.is_admin());

create policy "invoices_delete_admin"
  on public.invoices for delete to authenticated
  using (public.is_admin());

create policy "invoice_items_select"
  on public.invoice_items for select to authenticated
  using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_items.invoice_id
        and (i.patient_id = public.current_patient_id() or public.is_receptionist() or public.is_admin())
    )
  );

create policy "invoice_items_staff_write"
  on public.invoice_items for all to authenticated
  using (public.is_receptionist() or public.is_admin())
  with check (public.is_receptionist() or public.is_admin());

create policy "payments_select"
  on public.payments for select to authenticated
  using (patient_id = public.current_patient_id() or public.is_receptionist() or public.is_admin());

create policy "payments_staff_write"
  on public.payments for all to authenticated
  using (public.is_receptionist() or public.is_admin())
  with check (public.is_receptionist() or public.is_admin());

create policy "payment_transactions_admin_select"
  on public.payment_transactions for select to authenticated
  using (public.is_admin());

create policy "refunds_staff_all"
  on public.refunds for all to authenticated
  using (public.is_receptionist() or public.is_admin())
  with check (public.is_receptionist() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create policy "notifications_select_self"
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

create policy "notifications_update_self"
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "notification_preferences_self"
  on public.notification_preferences for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "notification_outbox_admin_select"
  on public.notification_outbox for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Audit & consentements
-- ---------------------------------------------------------------------------
create policy "audit_logs_admin_select"
  on public.audit_logs for select to authenticated
  using (public.is_admin());

create policy "consent_records_select"
  on public.consent_records for select to authenticated
  using (patient_id = public.current_patient_id() or public.is_admin());

create policy "consent_records_patient_insert"
  on public.consent_records for insert to authenticated
  with check (patient_id = public.current_patient_id() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Contenu public
-- ---------------------------------------------------------------------------
create policy "public_pages_select_published"
  on public.public_pages for select to anon, authenticated
  using (status = 'published' or public.is_admin());

create policy "public_pages_admin_write"
  on public.public_pages for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "blog_posts_select_published"
  on public.blog_posts for select to anon, authenticated
  using (status = 'published' or public.is_admin());

create policy "blog_posts_admin_write"
  on public.blog_posts for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "contact_messages_public_insert"
  on public.contact_messages for insert to anon, authenticated
  with check (true);

create policy "contact_messages_admin_all"
  on public.contact_messages for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
