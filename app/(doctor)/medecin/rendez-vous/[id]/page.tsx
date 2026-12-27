import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList, FileText, Phone, UserRound } from "lucide-react";

import { AppointmentStatusBadge } from "@/components/patient/appointment-status-badge";
import { OfflineForm } from "@/components/shared/offline-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { getClinicDoctors, getDoctorAppointmentDetail } from "@/lib/services/doctor";
import { formatDate, formatSlotTime } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Rendez-vous",
};

function StatusButton({
  appointmentId,
  redirectTo,
  status,
  label,
  variant = "outline",
}: {
  appointmentId: string;
  redirectTo: string;
  status: "confirmed" | "checked_in" | "completed" | "cancelled" | "no_show";
  label: string;
  variant?: "default" | "outline" | "destructive" | "secondary";
}) {
  return (
    <OfflineForm operation="doctor_update_appointment_status">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </OfflineForm>
  );
}

export default async function DoctorAppointmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("appointments.view");
  const { id } = await params;
  const [detail, doctors] = await Promise.all([
    getDoctorAppointmentDetail(id),
    getClinicDoctors(),
  ]);

  if (!detail) {
    notFound();
  }

  const {
    appointment,
    patient,
    serviceName,
    consultation,
    history,
    doctorName,
    responsibleDoctorName,
    responsibilityHistory,
  } = detail;
  const redirectTo = `/medecin/rendez-vous/${appointment.id}`;
  const isClosed = appointment.status === "cancelled" || appointment.status === "no_show";
  const transferTargets = doctors.filter(
    (doctor) => doctor.id !== appointment.responsible_doctor_id,
  );

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/medecin/agenda">
            <ChevronLeft className="size-4" />
            Agenda
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              Rendez-vous du {formatDate(appointment.starts_at)}
            </h1>
            <p className="text-muted-foreground text-sm">
              {formatSlotTime(appointment.starts_at)} – {formatSlotTime(appointment.ends_at)}
              {serviceName ? ` · ${serviceName}` : ""}
            </p>
          </div>
          <AppointmentStatusBadge status={appointment.status} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="text-primary size-4" />
              Patient
            </CardTitle>
            <CardDescription>Informations administratives et motif.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {patient ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid gap-0.5">
                    <Link
                      href={`/medecin/patients/${patient.id}`}
                      className="font-medium hover:underline"
                    >
                      {patient.first_name} {patient.last_name}
                    </Link>
                    <span className="text-muted-foreground text-xs">
                      {patient.patient_number} ·{" "}
                      {patient.sex === "F"
                        ? "Féminin"
                        : patient.sex === "M"
                          ? "Masculin"
                          : "Sexe non renseigné"}
                      {patient.date_of_birth ? ` · né(e) le ${formatDate(patient.date_of_birth)}` : ""}
                    </span>
                  </div>
                  {patient.phone ? (
                    <Button asChild variant="outline" size="sm">
                      <a href={`tel:${patient.phone}`}>
                        <Phone className="size-4" />
                        {patient.phone}
                      </a>
                    </Button>
                  ) : null}
                </div>
                <div className="bg-muted/40 grid gap-1 rounded-md p-3">
                  <span className="text-muted-foreground text-xs">Motif de consultation</span>
                  <span>{appointment.reason ?? "Non renseigné"}</span>
                </div>
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Médecin prévu</dt>
                    <dd>{doctorName ?? "Aucun médecin désigné"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Prise en charge</dt>
                    <dd>
                      {responsibleDoctorName
                        ? responsibleDoctorName
                        : "En attente de prise en charge"}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="text-muted-foreground">Patient introuvable.</p>
            )}
            {appointment.notes_admin ? (
              <div className="grid gap-1">
                <span className="text-muted-foreground text-xs">Notes internes</span>
                <span>{appointment.notes_admin}</span>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Actions</CardTitle>
            <CardDescription>Faire avancer le parcours du patient.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {appointment.status === "pending" ? (
              <StatusButton
                appointmentId={appointment.id}
                redirectTo={redirectTo}
                status="confirmed"
                label="Confirmer"
                variant="default"
              />
            ) : null}

            {appointment.status === "confirmed" ? (
              <StatusButton
                appointmentId={appointment.id}
                redirectTo={redirectTo}
                status="checked_in"
                label="Marquer comme arrivé"
              />
            ) : null}

            {!isClosed && appointment.status !== "completed" ? (
              consultation ? (
                <Button asChild size="sm">
                  <Link href={`/medecin/consultations/${consultation.id}`}>
                    <ClipboardList className="size-4" />
                    Ouvrir la consultation
                  </Link>
                </Button>
              ) : (
                <OfflineForm operation="take_appointment_charge">
                  <input type="hidden" name="appointmentId" value={appointment.id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <Button type="submit" size="sm" className="w-full">
                    <ClipboardList className="size-4" />
                    Prendre en charge le patient
                  </Button>
                </OfflineForm>
              )
            ) : null}

            {consultation ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/medecin/consultations/${consultation.id}`}>
                  <FileText className="size-4" />
                  Voir la consultation
                </Link>
              </Button>
            ) : null}

            {appointment.status === "checked_in" || appointment.status === "in_consultation" ? (
              <StatusButton
                appointmentId={appointment.id}
                redirectTo={redirectTo}
                status="completed"
                label="Marquer comme terminé"
              />
            ) : null}

            {!isClosed && appointment.status !== "completed" ? (
              <>
                <StatusButton
                  appointmentId={appointment.id}
                  redirectTo={redirectTo}
                  status="no_show"
                  label="Patient absent"
                  variant="secondary"
                />
                <StatusButton
                  appointmentId={appointment.id}
                  redirectTo={redirectTo}
                  status="cancelled"
                  label="Annuler le rendez-vous"
                  variant="destructive"
                />
              </>
            ) : null}

            {appointment.status === "completed" || isClosed ? (
              <p className="text-muted-foreground text-xs">
                Ce rendez-vous est clôturé. Aucune action supplémentaire.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {appointment.responsible_doctor_id && !isClosed && transferTargets.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transférer la prise en charge</CardTitle>
            <CardDescription>
              Confiez ce patient à un confrère de la clinique. Le transfert est tracé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OfflineForm
              operation="transfer_appointment_charge"
              className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
            >
              <input type="hidden" name="appointmentId" value={appointment.id} />
              <input type="hidden" name="redirectTo" value={redirectTo} />
              <div className="grid gap-2">
                <label htmlFor="newDoctorId" className="text-sm font-medium">
                  Nouveau médecin
                </label>
                <select
                  id="newDoctorId"
                  name="newDoctorId"
                  required
                  defaultValue=""
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                >
                  <option value="" disabled>
                    Choisir un confrère
                  </option>
                  {transferTargets.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.name}
                      {doctor.specialtyName ? ` — ${doctor.specialtyName}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <label htmlFor="transferReason" className="text-sm font-medium">
                  Motif du transfert
                </label>
                <input
                  id="transferReason"
                  name="reason"
                  required
                  minLength={5}
                  maxLength={500}
                  placeholder="Ex. : médecin indisponible, garde confiée au confrère."
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                />
              </div>
              <Button type="submit" variant="outline">
                Transférer
              </Button>
            </OfflineForm>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historique de la prise en charge</CardTitle>
        </CardHeader>
        <CardContent>
          {responsibilityHistory.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucun transfert de responsabilité enregistré.
            </p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {responsibilityHistory.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground w-40 text-xs">
                    {formatDate(entry.created_at)} · {formatSlotTime(entry.created_at)}
                  </span>
                  <span className="text-xs">{entry.reason ?? "Transfert"}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historique du statut</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun historique enregistré.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {history.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground w-40 text-xs">
                    {formatDate(entry.created_at)} · {formatSlotTime(entry.created_at)}
                  </span>
                  <span>
                    {entry.from_status ? (
                      <AppointmentStatusBadge status={entry.from_status} />
                    ) : (
                      "Création"
                    )}
                  </span>
                  <span className="text-muted-foreground">→</span>
                  <AppointmentStatusBadge status={entry.to_status} />
                  {entry.reason ? (
                    <span className="text-muted-foreground text-xs">{entry.reason}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
