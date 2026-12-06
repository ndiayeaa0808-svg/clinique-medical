import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function DashboardOverview({
  greeting,
  email,
  roleLabel,
  note,
}: {
  greeting: string;
  email: string;
  roleLabel: string;
  note: string;
}) {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
        <p className="text-muted-foreground text-sm">Voici votre espace de travail.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Votre compte</CardTitle>
          <CardDescription>Informations de session</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p>
            <span className="text-muted-foreground">Email :</span> {email}
          </p>
          <p>
            <span className="text-muted-foreground">Rôle :</span> {roleLabel}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Prochaines étapes</CardTitle>
          <CardDescription>{note}</CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
