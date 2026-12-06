-- ===========================================================================
-- Documents médicaux : l'administration peut également déposer un document.
-- L'upload des fichiers reste serveur (URL signée / service_role), la ligne est
-- créée avec le client utilisateur afin que la RLS fasse foi.
-- ===========================================================================

drop policy if exists "documents_insert" on public.medical_documents;

create policy "documents_insert"
  on public.medical_documents for insert to authenticated
  with check (
    (public.is_doctor() and public.can_access_patient(patient_id))
    or (public.is_receptionist() and category = 'admin')
    or public.is_admin()
  );

drop policy if exists "documents_select" on public.medical_documents;

create policy "documents_select"
  on public.medical_documents for select to authenticated
  using (
    public.can_access_patient(patient_id)
    or (patient_id = public.current_patient_id() and is_confidential = false)
    or public.is_admin()
  );

-- L'administration peut consulter les fichiers correspondants.
drop policy if exists "medical_documents_read" on storage.objects;

create policy "medical_documents_read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'medical-documents'
    and exists (
      select 1
      from public.medical_documents md
      where md.file_path = storage.objects.name
        and md.deleted_at is null
        and (
          public.can_access_patient(md.patient_id)
          or (md.patient_id = public.current_patient_id() and md.is_confidential = false)
          or public.is_admin()
        )
    )
  );
