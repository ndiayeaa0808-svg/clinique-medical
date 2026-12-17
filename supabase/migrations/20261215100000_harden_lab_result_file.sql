-- ===========================================================================
-- Sécurisation du rattachement des comptes rendus d'analyses :
-- le chemin stocké doit rester dans le préfixe de la demande concernée.
-- ===========================================================================

create or replace function public.set_lab_result_file(
  p_request_id uuid,
  p_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns public.lab_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.lab_requests;
  v_path text := trim(coalesce(p_path, ''));
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not public.has_permission('lab_requests.process') then
    raise exception 'Accès refusé : autorisation insuffisante.' using errcode = '42501';
  end if;

  if v_path = '' or coalesce(trim(p_file_name), '') = ''
    or p_size_bytes is null or p_size_bytes <= 0
  then
    raise exception 'Pièce jointe invalide.' using errcode = 'P0001';
  end if;

  select * into v_request
  from public.lab_requests
  where id = p_request_id
    and clinic_id = public.current_clinic_id()
  for update;

  if not found then
    raise exception 'Demande d''analyses introuvable.' using errcode = 'P0001';
  end if;

  if v_path not like (
    'lab-results/' || v_request.clinic_id::text || '/' || v_request.id::text || '/%'
  ) then
    raise exception 'Chemin de pièce jointe invalide.' using errcode = 'P0001';
  end if;

  if v_request.status not in ('collected', 'in_progress', 'results_available') then
    raise exception 'Le compte rendu ne peut être joint qu''après le prélèvement.'
      using errcode = 'P0001';
  end if;

  update public.lab_requests
  set result_file_path = v_path,
      result_file_name = left(trim(p_file_name), 255),
      result_mime_type = left(trim(coalesce(p_mime_type, '')), 120),
      result_size_bytes = p_size_bytes,
      results_recorded_at = coalesce(results_recorded_at, now()),
      results_recorded_by = coalesce(results_recorded_by, auth.uid()),
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_request_id
  returning * into v_request;

  return v_request;
end;
$$;

revoke all on function public.set_lab_result_file(uuid, text, text, text, bigint) from public, anon;
grant execute on function public.set_lab_result_file(uuid, text, text, text, bigint) to authenticated;
