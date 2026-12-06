import type { Metadata } from "next";
import { CalendarOff, Plus, Trash2 } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteLeaveFormAction, requestLeaveFormAction } from "@/lib/actions/doctor";
import { requireRole } from "@/lib/auth/session";
import { LEAVE_STATUS_LABEL, LEAVE_TYPE_LABEL } from "@/lib/consultations/status";
import { getCurrentDoctor, getDoctorLeaves } from "@/lib/services/doctor";
import { cn } from "@/lib/utils";
import { formatDate, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Congés",
};

type SearchParams = { erreur?: string; enregistre?: string };

const LEAVE_STATUS_CLASS: Record<string, string> = {
  pending: "bg-warning/15 text-warning-foreground border-warning/30",
  approved: "bg-success/15 text-success border-success/30",
  rejected: "bg-destructive/10 text-destructive border-destructive/20",
};

export default async function DoctorLeavesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("doctor");
  const doctor = await getCurrentDoctor();
  const query = await searchParams;

  if (!doctor) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Profil médecin incomplet</CardTitle>
          <CardDescription>Contactez l&apos;administration pour activer votre profil.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const leaves = await getDoctorLeaves(doctor.id);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <CalendarOff className="text-primary size-5" />
          Congés et absences
        </h1>
        <p className="text-muted-foreground text-sm">
          Les congés approuvés bloquent automatiquement la prise de rendez-vous sur la période.
        </p>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.enregistre ? (
        <FormAlert variant="success" message="Votre demande a été enregistrée et sera traitée." />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mes demandes</CardTitle>
          <CardDescription>{leaves.length} demande(s).</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          {leaves.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune demande enregistrée.</p>
          ) : (
            <ul className="grid gap-2">
              {leaves.map((leave) => (
                <li
                  key={leave.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div className="grid gap-0.5">
                    <span className="font-medium">
                      {LEAVE_TYPE_LABEL[leave.type] ?? leave.type} · {formatDate(leave.start_date)} –{" "}
                      {formatDate(leave.end_date)}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {leave.reason ?? "Sans motif"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                        LEAVE_STATUS_CLASS[leave.status] ?? "",
                      )}
                    >
                      {LEAVE_STATUS_LABEL[leave.status] ?? leave.status}
                    </span>
                    {leave.status === "pending" ? (
                      <form action={deleteLeaveFormAction}>
                        <input type="hidden" name="leaveId" value={leave.id} />
                        <Button
                          type="submit"
                          variant="ghost"
                          size="icon"
                          aria-label="Annuler la demande"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </form>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form action={requestLeaveFormAction} className="grid gap-3 border-t pt-5">
            <p className="text-sm font-medium">Nouvelle demande</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="grid gap-2">
                <Label htmlFor="type">Type</Label>
                <select
                  id="type"
                  name="type"
                  defaultValue="leave"
                  className="border-input h-9 rounded-md border bg-transparent px-3 text-sm"
                >
                  <option value="leave">Congé</option>
                  <option value="absence">Absence</option>
                  <option value="training">Formation</option>
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="startDate">Du</Label>
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  defaultValue={todayInDakar()}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="endDate">Au</Label>
                <Input id="endDate" name="endDate" type="date" required />
              </div>
              <div className="grid gap-2 sm:col-span-2 lg:col-span-4">
                <Label htmlFor="reason">Motif</Label>
                <Textarea id="reason" name="reason" rows={2} maxLength={500} />
              </div>
            </div>
            <div>
              <Button type="submit" size="sm">
                <Plus className="size-4" />
                Envoyer la demande
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
