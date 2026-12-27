"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { enqueueOfflineFileUpload } from "@/lib/offline/files";
import { notifyOfflineDataRefreshed } from "@/lib/offline/events";

export function LabResultUploader({
  requestId,
  currentFileName,
}: {
  requestId: string;
  currentFileName?: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Sélectionnez un fichier.");
      return;
    }

    const endpoint = `/api/lab-requests/${requestId}/result`;
    const selectedFile: File = file;
    async function queueForLater() {
      const queued = await enqueueOfflineFileUpload({
        label: "Compte rendu d'analyses",
        endpoint,
        fields: [],
        file: selectedFile,
      });
      if ("error" in queued) {
        setError(queued.error);
        return;
      }
      form.reset();
      notifyOfflineDataRefreshed();
      setSuccess(
        "Compte rendu enregistré sur l'appareil. Il sera envoyé automatiquement au retour du réseau.",
      );
    }

    setPending(true);
    setError(null);
    setSuccess(null);
    if (isEffectivelyOffline()) {
      await queueForLater();
      setPending(false);
      return;
    }
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !payload?.ok) {
        if (response.status >= 500 || response.status === 408 || response.status === 429) {
          await queueForLater();
          return;
        }
        setError(payload?.message ?? "L'envoi du compte rendu a échoué.");
        return;
      }
      form.reset();
      setSuccess("Le compte rendu a été joint à la demande.");
      router.refresh();
    } catch {
      await queueForLater();
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-3">
      {error ? <FormAlert variant="error" message={error} /> : null}
      {success ? <FormAlert variant="success" message={success} /> : null}
      {currentFileName ? (
        <p className="text-muted-foreground text-xs">
          Compte rendu actuel : <span className="font-medium">{currentFileName}</span>. Un nouveau
          fichier remplacera l&apos;ancien.
        </p>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor={`result-file-${requestId}`}>Compte rendu (PDF ou image)</Label>
        <Input
          id={`result-file-${requestId}`}
          name="file"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png,image/webp"
        />
        <p className="text-muted-foreground text-xs">PDF, JPEG, PNG ou WebP — 10 Mo maximum.</p>
      </div>
      <div>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          <Upload className="size-4" />
          {pending ? "Envoi…" : "Joindre le compte rendu"}
        </Button>
      </div>
    </form>
  );
}
