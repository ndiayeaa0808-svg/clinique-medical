import type { Metadata } from "next";
import Link from "next/link";
import { CalendarOff, Search } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { LeaveDecisionActions } from "@/components/admin/leave-decision-actions";
import { LeaveStatusBadge } from "@/components/admin/leave-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { LEAVE_TYPE_LABEL } from "@/lib/consultations/status";
import { getAdminDoctors, getAdminDoctorStats, getAdminLeaves } from "@/lib/services/admin-doctors";
import { formatDate } from "@/lib/utils/format";
import type { LeaveStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Congés",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

type SearchParams = {
  statut?: string;
  medecin?: string;
  q?: string;
  erreur?: string;
  conges?: string;
};

function parseStatus(value: string | undefined): LeaveStatus | undefined {
  return value === "pending" || value === "approved" || value === "rejected" ? value : undefined;
}

export default async function AdminLeavesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("users.view");
  const query = await searchParams;
  const term = query.q?.trim() ?? "";
  const doctorId = query.medecin?.trim() ?? "";
  const status = parseStatus(query.statut);

  const [leaves, doctors, stats] = await Promise.all([
    getAdminLeaves({
      status,
      doctorId: doctorId || undefined,
      q: term || undefined,
    }),
    getAdminDoctors(),
    getAdminDoctorStats(),
  ]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <CalendarOff className="text-primary size-5" />
          Congés et absences
        </h1>
        <p className="text-muted-foreground text-sm">
          Validez ou refusez les demandes des médecins. Un congé approuvé bloque les rendez-vous sur
          la période.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.conges ? (
        <FormAlert variant="success" message="La demande de congé a été mise à jour." />
      ) : null}

      <Card className="gap-2 py-4">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 px-4">
          <div className="grid gap-0.5">
            <p className="text-muted-foreground text-xs">Demandes en attente</p>
            <p className="text-2xl font-semibold">{stats.pendingLeaves}</p>
          </div>
          <p className="text-muted-foreground text-xs">
            {leaves.length} demande{leaves.length > 1 ? "s" : ""} affichée
            {leaves.length > 1 ? "s" : ""}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer</CardTitle>
          <CardDescription>Recherche par nom de médecin ou email du compte.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <Input
              name="q"
              defaultValue={term}
              placeholder="Rechercher un médecin"
              aria-label="Rechercher un médecin"
            />
            <select
              name="medecin"
              defaultValue={doctorId}
              aria-label="Filtrer par médecin"
              className={SELECT_CLASS}
            >
              <option value="">Tous les médecins</option>
              {doctors.map(({ doctor, profile }) => (
                <option key={doctor.id} value={doctor.id}>
                  {profile
                    ? `Dr ${profile.first_name} ${profile.last_name}`.trim()
                    : doctor.doctor_number}
                </option>
              ))}
            </select>
            <select
              name="statut"
              defaultValue={status ?? ""}
              aria-label="Filtrer par statut"
              className={SELECT_CLASS}
            >
              <option value="">Tous les statuts</option>
              <option value="pending">En attente</option>
              <option value="approved">Approuvés</option>
              <option value="rejected">Refusés</option>
            </select>
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Appliquer
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Demandes</CardTitle>
          <CardDescription>
            Les décisions sont enregistrées avec leur auteur et leur horodatage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {leaves.length === 0 ? (
            <div className="bg-muted/40 rounded-lg border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Aucune demande de congé.</p>
              <p className="text-muted-foreground mt-1 text-xs">
                Aucune demande ne correspond aux filtres sélectionnés.
              </p>
            </div>
          ) : (
            <ul className="grid gap-2">
              {leaves.map((leave) => (
                <li key={leave.id} className="grid gap-2 rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="grid gap-0.5">
                      <span className="font-medium">
                        {LEAVE_TYPE_LABEL[leave.type] ?? leave.type} ·{" "}
                        {formatDate(leave.start_date)} – {formatDate(leave.end_date)}
                      </span>
                      <Link
                        href={`/admin/medecins/${leave.doctor_id}`}
                        className="text-muted-foreground text-xs underline-offset-4 hover:underline"
                      >
                        {leave.doctorName ?? leave.doctorNumber ?? "Médecin inconnu"}
                        {leave.doctorNumber ? ` · ${leave.doctorNumber}` : ""}
                      </Link>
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
                    redirectTo="/admin/conges"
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
