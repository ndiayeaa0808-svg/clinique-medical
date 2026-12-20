"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SignatureResponse = {
  ok?: boolean;
  message?: string;
  cloudName?: string;
  apiKey?: string;
  timestamp?: number;
  signature?: string;
  folder?: string;
};

type CloudinaryResponse = {
  secure_url?: string;
  error?: { message?: string };
};

/**
 * Champ d'image avec upload signé direct vers Cloudinary.
 * La valeur finale est soumise via un input contrôlé portant `name`,
 * ce qui reste compatible avec les server actions existantes.
 */
export function CloudinaryUpload({
  name,
  label = "Image (optionnel)",
  defaultValue = "",
}: {
  name: string;
  label?: string;
  defaultValue?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(defaultValue);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputId = `cloudinary-${name}`;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      const signatureResponse = await fetch("/api/cloudinary/signature", { method: "POST" });
      const signature = (await signatureResponse.json().catch(() => null)) as
        | SignatureResponse
        | null;

      if (
        !signatureResponse.ok ||
        !signature?.ok ||
        !signature.cloudName ||
        !signature.apiKey ||
        !signature.timestamp ||
        !signature.signature ||
        !signature.folder
      ) {
        setError(signature?.message ?? "L'envoi d'images n'est pas disponible.");
        return;
      }

      const data = new FormData();
      data.append("file", file);
      data.append("api_key", signature.apiKey);
      data.append("timestamp", String(signature.timestamp));
      data.append("signature", signature.signature);
      data.append("folder", signature.folder);

      const uploadResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`,
        { method: "POST", body: data },
      );
      const uploaded = (await uploadResponse.json().catch(() => null)) as
        | CloudinaryResponse
        | null;

      if (!uploadResponse.ok || !uploaded?.secure_url) {
        setError(uploaded?.error?.message ?? "L'envoi de l'image a échoué.");
        return;
      }

      setUrl(uploaded.secure_url);
    } catch {
      setError("Impossible de contacter le service d'images. Vérifiez votre connexion.");
    } finally {
      setPending(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        name={name}
        maxLength={500}
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder="https://res.cloudinary.com/…"
      />

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml"
          aria-label={`Envoyer un fichier image pour ${label}`}
          className="sr-only"
          onChange={handleFileChange}
          disabled={pending}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={pending}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {pending ? "Envoi…" : "Envoyer une image"}
        </Button>
        {url ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setUrl("")}
            disabled={pending}
          >
            <Trash2 className="size-4" />
            Retirer
          </Button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">
          JPEG, PNG, WebP, AVIF ou SVG. L&apos;image est envoyée sur Cloudinary.
        </p>
      )}

      {url ? (
        <div className="border-border bg-muted/40 mt-1 flex h-24 w-full items-center justify-center overflow-hidden rounded-md border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Aperçu de l'image"
            className="h-full w-full object-contain"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        </div>
      ) : (
        <div className="border-border text-muted-foreground flex h-24 w-full items-center justify-center gap-2 rounded-md border border-dashed text-xs">
          <ImageIcon className="size-4" />
          Aucune image
        </div>
      )}
    </div>
  );
}
