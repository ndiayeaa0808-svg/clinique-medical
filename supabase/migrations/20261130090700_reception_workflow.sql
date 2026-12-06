-- ===========================================================================
-- 0008 — Réception : transitions de statut contrôlées au comptoir.
-- ===========================================================================

create or replace function public.staff_set_appointment_status(
  p_appointment_id uuid,
  p_status public.appointment_status,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointment public.appointments;
  v_allowed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.' using errcode = '28000';
  end if;

  if not (public.is_receptionist() or public.is_admin()) then
    raise exception 'Accès réservé à la réception.' using errcode = '42501';
  end if;

  select * into v_appointment
  from public.appointments
  where id = p_appointment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Rendez-vous introuvable.' using errcode = 'P0001';
  end if;

  if p_status = v_appointment.status then
    return v_appointment;
  end if;

  v_allowed :=
    (v_appointment.status = 'pending' and p_status in ('confirmed', 'cancelled', 'no_show'))
    or (v_appointment.status = 'confirmed' and p_status in ('checked_in', 'cancelled', 'no_show'))
    or (v_appointment.status = 'checked_in' and p_status in ('cancelled', 'no_show'));

  if not v_allowed then
    raise exception 'Ce changement de statut n''est pas autorisé au comptoir.' using errcode = 'P0001';
  end if;

  update public.appointments
  set status = p_status,
      cancelled_reason = case
        when p_status = 'cancelled' then nullif(trim(p_reason), '')
        else cancelled_reason
      end,
      cancelled_by = case
        when p_status = 'cancelled' then auth.uid()
        else cancelled_by
      end,
      updated_at = now()
  where id = p_appointment_id
  returning * into v_appointment;

  return v_appointment;
end;
$$;

revoke all on function public.staff_set_appointment_status(uuid, public.appointment_status, text)
  from public, anon;
grant execute on function public.staff_set_appointment_status(uuid, public.appointment_status, text)
  to authenticated;
