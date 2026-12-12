-- Acces lecture seule au dossier patient pour le personnel autorise.
-- Les ecritures medicales restent reservees aux medecins.

insert into public.role_permissions (role, permission_key, allowed)
select 'receptionist'::public.user_role, t.key, true
from unnest(array[
  'medical_records.view',
  'consultations.view',
  'prescriptions.view',
  'prescriptions.print'
]) as t(key)
on conflict (role, permission_key) do update set allowed = true;

insert into public.role_permissions (role, permission_key, allowed)
select 'admin'::public.user_role, t.key, true
from unnest(array[
  'medical_records.view',
  'consultations.view',
  'prescriptions.view',
  'prescriptions.print'
]) as t(key)
on conflict (role, permission_key) do update set allowed = true;

drop policy if exists "medical_records_staff_select" on public.patient_medical_records;
create policy "medical_records_staff_select"
  on public.patient_medical_records for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('medical_records.view')
  );

drop policy if exists "consultations_staff_select" on public.medical_consultations;
create policy "consultations_staff_select"
  on public.medical_consultations for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('consultations.view')
  );

drop policy if exists "diagnoses_staff_select" on public.diagnoses;
create policy "diagnoses_staff_select"
  on public.diagnoses for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('consultations.view')
  );

drop policy if exists "allergies_staff_select" on public.allergies;
create policy "allergies_staff_select"
  on public.allergies for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('medical_records.view')
  );

drop policy if exists "prescriptions_staff_select" on public.prescriptions;
create policy "prescriptions_staff_select"
  on public.prescriptions for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('prescriptions.view')
  );

drop policy if exists "prescription_items_staff_select" on public.prescription_items;
create policy "prescription_items_staff_select"
  on public.prescription_items for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('prescriptions.view')
  );

drop policy if exists "documents_staff_select" on public.medical_documents;
create policy "documents_staff_select"
  on public.medical_documents for select to authenticated
  using (
    clinic_id = public.current_clinic_id()
    and public.has_permission('medical_records.view')
    and (is_confidential = false or public.is_doctor())
  );
