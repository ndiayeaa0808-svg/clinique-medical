import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createPublicPageFormAction,
  updatePublicPageFormAction,
} from "@/lib/actions/admin-content";
import type { PublicPageRow } from "@/types/database";

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function PublicPageForm({
  page,
  redirectTo,
  submitLabel,
  error,
}: {
  page?: PublicPageRow;
  redirectTo: string;
  submitLabel: string;
  error?: string;
}) {
  const action = page ? updatePublicPageFormAction : createPublicPageFormAction;
  const contentValue = page ? JSON.stringify(page.content, null, 2) : '{\n  "blocks": []\n}';

  return (
    <form action={action} className="grid gap-4">
      {page ? <input type="hidden" name="pageId" value={page.id} /> : null}
      <input type="hidden" name="redirectTo" value={redirectTo} />

      {error ? <FormAlert variant="error" message={error} /> : null}

      <div className="grid gap-2">
        <Label htmlFor="title">Titre</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={160}
          defaultValue={page?.title ?? ""}
          placeholder="Ex. : Mentions légales"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="slug">Identifiant URL</Label>
          <Input
            id="slug"
            name="slug"
            maxLength={120}
            defaultValue={page?.slug ?? ""}
            placeholder="Généré depuis le titre"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="status">Statut</Label>
          <select
            id="status"
            name="status"
            defaultValue={page?.status ?? "draft"}
            className={SELECT_CLASS}
          >
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
            <option value="archived">Archivé</option>
          </select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="content">Contenu (JSON)</Label>
        <Textarea
          id="content"
          name="content"
          rows={12}
          defaultValue={contentValue}
          className="font-mono text-xs"
          spellCheck={false}
        />
        <p className="text-muted-foreground text-xs">
          Blocs structurés au format JSON. Laisser vide pour initialiser avec des blocs vides.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="seoTitle">Titre SEO (optionnel)</Label>
          <Input
            id="seoTitle"
            name="seoTitle"
            maxLength={160}
            defaultValue={page?.seo_title ?? ""}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ogImage">Image de partage (URL, optionnel)</Label>
          <Input
            id="ogImage"
            name="ogImage"
            maxLength={500}
            defaultValue={page?.og_image ?? ""}
            placeholder="https://…"
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="seoDescription">Description SEO (optionnel)</Label>
        <Textarea
          id="seoDescription"
          name="seoDescription"
          rows={3}
          maxLength={320}
          defaultValue={page?.seo_description ?? ""}
        />
      </div>

      <div>
        <Button type="submit" size="sm">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
