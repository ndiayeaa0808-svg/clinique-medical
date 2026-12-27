"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DOCUMENT_CATEGORY_LABEL } from "@/lib/documents/status";
import { isEffectivelyOffline } from "@/lib/offline/connectivity";
import { notifyOfflineDataRefreshed } from "@/lib/offline/events";
import { enqueueOfflineFileUpload } from "@/lib/offline/files";
import { DOCUMENT_CATEGORIES } from "@/lib/validations/documents";

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function DocumentUploadForm({ patientId }: { patientId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Sélectionnez un fichier.");
      return;
    }
    const fields: [string, string][] = [];
    formData.forEach((value, key) => {
      if (key !== "file" && typeof value === "string") {
        fields.push([key, value]);
      }
    });
    const endpoint = "/api/documents/upload";
    const selectedFile: File = file;

    async function queueForLater() {
      const queued = await enqueueOfflineFileUpload({
        label: "Document du dossier patient",
        endpoint,
        fields,
        file: selectedFile,
      });
      if ("error" in queued) {
        setError(queued.error);
        return;
      }
      formRef.current?.reset();
      notifyOfflineDataRefreshed();
      setSuccess(
        "Document enregistré sur l'appareil. Il sera ajouté automatiquement au dossier au retour du réseau.",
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
        setError(payload?.message ?? "L'envoi du document a échoué.");
        return;
      }

      formRef.current?.reset();
      setSuccess("Le document a bien été ajouté au dossier.");
      router.refresh();
    } catch {
      await queueForLater();
    } finally {
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="grid gap-3 border-t pt-4">
      <input type="hidden" name="patientId" value={patientId} />

      {error ? <FormAlert variant="error" message={error} /> : null}
      {success ? <FormAlert variant="success" message={success} /> : null}

      <div className="grid gap-2">
        <Label htmlFor={`document-file-${patientId}`}>Fichier</Label>
        <Input
          id={`document-file-${patientId}`}
          name="file"
          type="file"
          required
          accept="application/pdf,image/jpeg,image/png,image/webp"
        />
        <p className="text-muted-foreground text-xs">
          PDF, JPEG, PNG ou WebP · 10 Mo maximum.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`document-category-${patientId}`}>Catégorie</Label>
        <select
          id={`document-category-${patientId}`}
          name="category"
          defaultValue="report"
          className={SELECT_CLASS}
        >
          {DOCUMENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {DOCUMENT_CATEGORY_LABEL[category]}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isConfidential"
          value="true"
          defaultChecked
          className="accent-primary size-4"
        />
        Document confidentiel (non visible par le patient)
      </label>

      <div>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          <Upload className="size-4" />
          {pending ? "Envoi…" : "Déposer le document"}
        </Button>
      </div>
    </form>
  );
}
