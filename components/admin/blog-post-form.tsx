import { CloudinaryUpload } from "@/components/admin/cloudinary-upload";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createBlogPostFormAction, updateBlogPostFormAction } from "@/lib/actions/admin-content";
import type { BlogPostRow } from "@/types/database";

const SELECT_CLASS =
  "border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export function BlogPostForm({
  post,
  redirectTo,
  submitLabel,
  error,
}: {
  post?: BlogPostRow;
  redirectTo: string;
  submitLabel: string;
  error?: string;
}) {
  const action = post ? updateBlogPostFormAction : createBlogPostFormAction;

  return (
    <form action={action} className="grid gap-4">
      {post ? <input type="hidden" name="postId" value={post.id} /> : null}
      <input type="hidden" name="redirectTo" value={redirectTo} />

      {error ? <FormAlert variant="error" message={error} /> : null}

      <div className="grid gap-2">
        <Label htmlFor="title">Titre</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={160}
          defaultValue={post?.title ?? ""}
          placeholder="Ex. : Prévenir les maladies cardiovasculaires"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="slug">Identifiant URL</Label>
          <Input
            id="slug"
            name="slug"
            maxLength={120}
            defaultValue={post?.slug ?? ""}
            placeholder="Généré depuis le titre"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="status">Statut</Label>
          <select
            id="status"
            name="status"
            defaultValue={post?.status ?? "draft"}
            className={SELECT_CLASS}
          >
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
            <option value="archived">Archivé</option>
          </select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="excerpt">Accroche (optionnel)</Label>
        <Textarea
          id="excerpt"
          name="excerpt"
          rows={3}
          maxLength={300}
          defaultValue={post?.excerpt ?? ""}
          placeholder="Résumé affiché dans la liste des articles."
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="content">Contenu</Label>
        <Textarea
          id="content"
          name="content"
          rows={16}
          required
          minLength={20}
          maxLength={50000}
          defaultValue={post?.content ?? ""}
          placeholder="Texte de l'article. Les retours à la ligne sont conservés."
        />
      </div>

      <CloudinaryUpload
        name="coverUrl"
        label="Image de couverture (optionnel)"
        defaultValue={post?.cover_url ?? ""}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="seoTitle">Titre SEO (optionnel)</Label>
          <Input
            id="seoTitle"
            name="seoTitle"
            maxLength={160}
            defaultValue={post?.seo_title ?? ""}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="seoDescription">Description SEO (optionnel)</Label>
          <Input
            id="seoDescription"
            name="seoDescription"
            maxLength={320}
            defaultValue={post?.seo_description ?? ""}
          />
        </div>
      </div>

      <div>
        <Button type="submit" size="sm">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
