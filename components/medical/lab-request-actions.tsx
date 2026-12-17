import { CheckCircle2, FileText, FlaskConical, XCircle } from "lucide-react";

import { LabResultUploader } from "@/components/medical/lab-result-uploader";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  recordLabResultsFormAction,
  updateLabRequestStatusFormAction,
} from "@/lib/actions/prescriptions";
import type { LabRequestStatus } from "@/types/database";

export function LabResultUploadSection({
  requestId,
  status,
  resultFileName,
  canProcess,
}: {
  requestId: string;
  status: LabRequestStatus;
  resultFileName: string | null;
  canProcess: boolean;
}) {
  if (!canProcess || !["collected", "in_progress", "results_available"].includes(status)) {
    return null;
  }
  return (
    <div className="border-t pt-4">
      <p className="mb-3 text-sm font-medium">Compte rendu du laboratoire</p>
      <LabResultUploader requestId={requestId} currentFileName={resultFileName} />
    </div>
  );
}

export function LabResultsForm({
  requestId,
  redirectTo,
  status,
  resultsSummary,
  canProcess,
}: {
  requestId: string;
  redirectTo: string;
  status: LabRequestStatus;
  resultsSummary: string | null;
  canProcess: boolean;
}) {
  if (
    !canProcess ||
    !["collected", "in_progress", "results_available"].includes(status)
  ) {
    return null;
  }
  return (
    <form action={recordLabResultsFormAction} className="grid gap-3 border-t pt-4">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <div className="grid gap-2">
        <Label htmlFor="resultsSummary">Synthèse des résultats</Label>
        <Textarea
          id="resultsSummary"
          name="resultsSummary"
          rows={5}
          maxLength={8000}
          defaultValue={resultsSummary ?? ""}
          placeholder="Recopiez les résultats transmis par le laboratoire. N'ajoutez aucune interprétation non fournie."
        />
        <p className="text-muted-foreground text-xs">
          L&apos;enregistrement passe la demande au statut « Résultats disponibles ». Une synthèse
          ou un compte rendu joint est obligatoire.
        </p>
      </div>
      <div>
        <SubmitButton size="sm" pendingLabel="Enregistrement…">
          <FlaskConical className="size-4" />
          Enregistrer les résultats
        </SubmitButton>
      </div>
    </form>
  );
}

export function LabStatusActions({
  requestId,
  redirectTo,
  status,
  canProcess,
  canValidate,
}: {
  requestId: string;
  redirectTo: string;
  status: LabRequestStatus;
  canProcess: boolean;
  canValidate: boolean;
}) {
  if (status === "draft" || status === "validated" || status === "cancelled") {
    return null;
  }
  const canCancel = canProcess && ["requested", "collected", "in_progress"].includes(status);
  const canMarkCollected = canProcess && status === "requested";
  const canStart = canProcess && (status === "requested" || status === "collected");
  const canValidateNow = canValidate && status === "results_available";

  if (!canMarkCollected && !canStart && !canValidateNow && !canCancel) {
    return null;
  }

  return (
    <div className="grid gap-3 print:hidden">
      <div className="flex flex-wrap gap-2">
        {canMarkCollected ? (
          <form action={updateLabRequestStatusFormAction}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="redirectTo" value={redirectTo} />
            <input type="hidden" name="status" value="collected" />
            <SubmitButton size="sm" variant="outline" pendingLabel="Mise à jour…">
              <CheckCircle2 className="size-4" />
              Marquer prélevée
            </SubmitButton>
          </form>
        ) : null}
        {canStart ? (
          <form action={updateLabRequestStatusFormAction}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="redirectTo" value={redirectTo} />
            <input type="hidden" name="status" value="in_progress" />
            <SubmitButton size="sm" variant="outline" pendingLabel="Mise à jour…">
              <FlaskConical className="size-4" />
              {status === "requested" ? "Démarrer l'analyse" : "Analyse en cours"}
            </SubmitButton>
          </form>
        ) : null}
        {canValidateNow ? (
          <form action={updateLabRequestStatusFormAction}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="redirectTo" value={redirectTo} />
            <input type="hidden" name="status" value="validated" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" required className="accent-primary size-4" />
              Je confirme la validation des résultats
            </label>
            <SubmitButton size="sm" pendingLabel="Validation…">
              <CheckCircle2 className="size-4" />
              Valider les résultats
            </SubmitButton>
          </form>
        ) : null}
      </div>

      {canCancel ? (
        <details className="rounded-md border border-destructive/30 p-3">
          <summary className="text-destructive flex cursor-pointer items-center gap-2 text-sm font-medium">
            <XCircle className="size-4" />
            Annuler la demande
          </summary>
          <form action={updateLabRequestStatusFormAction} className="mt-3 grid gap-2">
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="redirectTo" value={redirectTo} />
            <input type="hidden" name="status" value="cancelled" />
            <Label htmlFor="cancelLabReason">Motif d&apos;annulation *</Label>
            <Textarea
              id="cancelLabReason"
              name="note"
              rows={2}
              maxLength={1000}
              required
              placeholder="Ex. : examen déjà réalisé ailleurs, erreur de prescription…"
            />
            <div>
              <Button type="submit" size="sm" variant="destructive">
                Confirmer l&apos;annulation
              </Button>
            </div>
          </form>
        </details>
      ) : null}
    </div>
  );
}

export function LabResultCard({
  requestId,
  status,
  resultsSummary,
  resultFileName,
  recordedAt,
}: {
  requestId: string;
  status: LabRequestStatus;
  resultsSummary: string | null;
  resultFileName: string | null;
  recordedAt: string | null;
}) {
  if (!["results_available", "validated"].includes(status)) {
    return null;
  }
  return (
    <section className="grid gap-3 rounded-lg border bg-success/5 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <FileText className="text-success size-4" />
        Résultats
      </div>
      {resultsSummary ? (
        <p className="text-sm whitespace-pre-line">{resultsSummary}</p>
      ) : (
        <p className="text-muted-foreground text-sm">Aucune synthèse saisie.</p>
      )}
      {resultFileName ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <a
            className="text-primary inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
            href={`/api/lab-requests/${requestId}/result`}
            target="_blank"
            rel="noreferrer"
          >
            <FileText className="size-4" />
            {resultFileName}
          </a>
          <a
            className="text-muted-foreground text-xs underline-offset-4 hover:underline"
            href={`/api/lab-requests/${requestId}/result?download=1`}
          >
            Télécharger
          </a>
        </div>
      ) : null}
      {recordedAt ? (
        <p className="text-muted-foreground text-xs">
          Enregistrés le {new Date(recordedAt).toLocaleString("fr-FR")}
        </p>
      ) : null}
    </section>
  );
}
