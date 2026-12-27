import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Ban,
  CalendarClock,
  CalendarOff,
  ChevronLeft,
  Mail,
  Phone,
  ReceiptText,
  Stethoscope,
  UserRound,
} from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { DoctorBlockedSlots } from "@/components/admin/doctor-blocked-slots";
import { DoctorScheduleEditor } from "@/components/admin/doctor-schedule-editor";
import { LeaveDecisionActions } from "@/components/admin/leave-decision-actions";
import { LeaveStatusBadge } from "@/components/admin/leave-status-badge";
import { AccountStatusBadge } from "@/components/admin/user-badges";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/session";
import { LEAVE_TYPE_LABEL } from "@/lib/consultations/status";
import { getActiveSpecialties, getAdminDoctorDetail } from "@/lib/services/admin-doctors";
import { formatDate, formatXof, initials } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Fiche médecin",
};

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  erreur?: string;
  cree?: string;
  maj?: string;
  planning?: string;
  blocage?: string;
  conges?: string;
};

export default async function AdminDoctorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.view");
  const { id } = await params;
  const query = await searchParams;
  const detail = await getAdminDoctorDetail(id);

  if (!detail) {
    notFound();
  }

  const specialties = await getActiveSpecialties();
  const { doctor, profile, specialtyName, schedules, leaves, blockedSlots, services } = detail;
  const redirectTo = `/admin/medecins/${doctor.id}`;
  const displayName = profile
    ? `Dr ${profile.first_name} ${profile.last_name}`.trim()
    : doctor.doctor_number;
  const pendingLeaves = leaves.filter((leave) => leave.status === "pending").length;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/admin/medecins">
            <ChevronLeft className="size-4" />
            Médecins
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
              {profile ? (
                initials(profile.first_name, profile.last_name) || <UserRound className="size-5" />
              ) : (
                <Stethoscope className="size-5" />
              )}
            </span>
            <div className="grid gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{displayName}</h1>
                <AccountStatusBadge isActive={doctor.is_active} />
              </div>
              <p className="text-muted-foreground text-sm">
                {doctor.doctor_number}
                {specialtyName ? ` · ${specialtyName}` : ""}
              </p>
            </div>
          </div>
          {profile ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/admin/utilisateurs/${profile.id}`}>
                <UserRound className="size-4" />
                Compte utilisateur
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.cree ? <FormAlert variant="success" message="La fiche médecin a été créée." /> : null}
      {query.maj ? (
        <FormAlert variant="success" message="La fiche médecin a été mise à jour." />
      ) : null}
      {query.planning ? (
        <FormAlert variant="success" message="Les disponibilités ont été mises à jour." />
      ) : null}
      {query.blocage ? (
        <FormAlert variant="success" message="Les créneaux bloqués ont été mis à jour." />
      ) : null}
      {query.conges ? (
        <FormAlert variant="success" message="La demande de congé a été mise à jour." />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Fiche praticien</CardTitle>
            <CardDescription>
              La spécialité pilote les prestations associées automatiquement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OfflineForm operation="update_doctor" className="grid gap-4">
              <input type="hidden" name="doctorId" value={doctor.id} />
              <input type="hidden" name="redirectTo" value={redirectTo} />

              <div className="grid gap-2">
                <Label htmlFor="specialtyId">Spécialité principale</Label>
                <select
                  id="specialtyId"
                  name="specialtyId"
                  defaultValue={doctor.primary_specialty_id ?? ""}
                  className={SELECT_CLASS}
                >
                  <option value="">Non définie</option>
                  {specialties.map((specialty) => (
                    <option key={specialty.id} value={specialty.id}>
                      {specialty.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="duration">Durée de consultation (min)</Label>
                <Input
                  id="duration"
                  name="duration"
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  defaultValue={doctor.consultation_duration_minutes}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="bio">Présentation</Label>
                <Textarea
                  id="bio"
                  name="bio"
                  rows={4}
                  maxLength={2000}
                  defaultValue={doctor.bio ?? ""}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="isActive">Statut de la fiche</Label>
                <select
                  id="isActive"
                  name="isActive"
                  defaultValue={doctor.is_active ? "true" : "false"}
                  className={SELECT_CLASS}
                >
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </div>

              <div>
                <Button type="submit" size="sm">
                  Enregistrer
                </Button>
              </div>
            </OfflineForm>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Coordonnées</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div className="flex items-center gap-2">
                <Mail className="text-muted-foreground size-4" />
                <span className="truncate">{profile?.email ?? "Email non renseigné"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="text-muted-foreground size-4" />
                <span>{profile?.phone ? profile.phone : "Téléphone non renseigné"}</span>
              </div>
              <div className="text-muted-foreground border-t pt-3 text-xs">
                Fiche créée le {formatDate(doctor.created_at)}
                {pendingLeaves > 0
                  ? ` · ${pendingLeaves} congé${pendingLeaves > 1 ? "s" : ""} en attente`
                  : ""}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ReceiptText className="text-primary size-4" />
                Prestations associées
              </CardTitle>
              <CardDescription>Générées automatiquement à partir de la spécialité.</CardDescription>
            </CardHeader>
            <CardContent>
              {services.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucune prestation active. Définissez une spécialité ou créez des prestations pour
                  celle-ci.
                </p>
              ) : (
                <ul className="divide-y text-sm">
                  {services.map((service) => (
                    <li
                      key={service.id}
                      className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <span>{service.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {formatXof(service.price_xof)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="text-primary size-4" />
            Disponibilités
          </CardTitle>
          <CardDescription>
            Plages utilisées pour calculer les créneaux proposés aux patients.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DoctorScheduleEditor doctorId={doctor.id} schedules={schedules} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Ban className="text-primary size-4" />
            Créneaux bloqués
          </CardTitle>
          <CardDescription>Bloquez une période ponctuelle pour ce praticien.</CardDescription>
        </CardHeader>
        <CardContent>
          <DoctorBlockedSlots doctorId={doctor.id} slots={blockedSlots} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarOff className="text-primary size-4" />
            Congés et absences
          </CardTitle>
          <CardDescription>
            Les congés approuvés bloquent la prise de rendez-vous sur la période.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {leaves.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune demande de congé enregistrée.</p>
          ) : (
            <ul className="grid gap-2">
              {leaves.map((leave) => (
                <li key={leave.id} className="grid gap-2 rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="grid gap-0.5">
                      <span className="font-medium">
                        {LEAVE_TYPE_LABEL[leave.type] ?? leave.type} ·{" "}
                        {formatDate(leave.start_date)} – {formatDate(leave.end_date)}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {leave.reason ?? "Sans motif"}
                      </span>
                    </div>
                    <LeaveStatusBadge status={leave.status} />
                  </div>
                  {leave.decision_note ? (
                    <p className="text-muted-foreground text-xs">Note : {leave.decision_note}</p>
                  ) : null}
                  <LeaveDecisionActions
                    leaveId={leave.id}
                    status={leave.status}
                    decisionNote={leave.decision_note}
                    redirectTo={redirectTo}
                  />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
