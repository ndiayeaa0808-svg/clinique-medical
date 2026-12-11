import { ConfirmSubmitButton } from "@/components/shared/confirm-submit-button";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetClinicPinFormAction, setClinicPinFormAction } from "@/lib/actions/admin-settings";

export function ClinicPinForm({
  configured,
  updatedAt,
}: {
  configured: boolean;
  updatedAt: string | null;
}) {
  return (
    <div className="grid gap-6">
      <div className="text-muted-foreground text-sm">
        {configured
          ? `Code PIN actif${updatedAt ? `, défini le ${updatedAt}` : ""}. Il est demandé pour toute annulation ou suppression.`
          : "Aucun code PIN défini. Les annulations et suppressions resteront bloquées jusqu'à sa création."}
      </div>

      <form action={setClinicPinFormAction} className="grid gap-3">
        <p className="text-sm font-medium">{configured ? "Changer le code PIN" : "Définir un code PIN"}</p>
        {configured ? (
          <div className="grid gap-1">
            <Label htmlFor="currentPin" className="text-xs">
              Code PIN actuel
            </Label>
            <Input
              id="currentPin"
              name="currentPin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              minLength={4}
              maxLength={6}
              required
            />
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1">
            <Label htmlFor="pin" className="text-xs">
              Nouveau code PIN (4 à 6 chiffres)
            </Label>
            <Input
              id="pin"
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              minLength={4}
              maxLength={6}
              pattern="\d{4,6}"
              required
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="confirmPin" className="text-xs">
              Confirmer le code PIN
            </Label>
            <Input
              id="confirmPin"
              name="confirmPin"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              minLength={4}
              maxLength={6}
              pattern="\d{4,6}"
              required
            />
          </div>
        </div>
        <SubmitButton size="sm" className="w-fit">
          {configured ? "Changer le code PIN" : "Créer le code PIN"}
        </SubmitButton>
      </form>

      {configured ? (
        <form action={resetClinicPinFormAction} className="grid gap-3 border-t pt-4">
          <p className="text-sm font-medium">Réinitialiser le code PIN</p>
          <p className="text-muted-foreground text-xs">
            Utilisez cette option si le code est oublié. Le nouveau code remplace immédiatement
            l&apos;ancien.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label htmlFor="resetPin" className="text-xs">
                Nouveau code PIN
              </Label>
              <Input
                id="resetPin"
                name="pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                minLength={4}
                maxLength={6}
                pattern="\d{4,6}"
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="resetConfirmPin" className="text-xs">
                Confirmer le code PIN
              </Label>
              <Input
                id="resetConfirmPin"
                name="confirmPin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                minLength={4}
                maxLength={6}
                pattern="\d{4,6}"
                required
              />
            </div>
          </div>
          <ConfirmSubmitButton
            size="sm"
            variant="outline"
            className="w-fit"
            message="Réinitialiser le code PIN de la clinique ?"
          >
            Réinitialiser le code PIN
          </ConfirmSubmitButton>
        </form>
      ) : null}
    </div>
  );
}
