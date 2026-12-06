-- ===========================================================================
-- 0004 — Stockage privé des documents médicaux
-- Les fichiers sont nommés selon medical_documents.file_path.
-- Les uploads se font via URLs signées générées côté serveur (service_role).
-- ===========================================================================

insert into storage.buckets (id, name, public)
values ('medical-documents', 'medical-documents', false)
on conflict (id) do update set public = false;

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
        )
    )
  );
