import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, Plus, Receipt, Trash2, Wallet } from "lucide-react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createExpenseFormAction, deleteExpenseFormAction } from "@/lib/actions/expenses";
import { requirePermission } from "@/lib/auth/session";
import { getExpenses, summarizeExpenses } from "@/lib/services/expenses";
import { addDaysToIsoDate, formatIsoDateShort, formatXof, todayInDakar } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Dépenses",
};

const SELECT_CLASS =
  "border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

const EXPENSE_CATEGORIES = [
  "Loyer",
  "Salaires",
  "Fournitures",
  "Électricité",
  "Eau",
  "Internet",
  "Maintenance",
  "Transport",
  "Autre",
];

function monthBounds(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, monthNumber, 1));
  const first = `${month}-01`;
  const last = addDaysToIsoDate(next.toISOString().slice(0, 10), -1);
  return { from: first, to: last };
}

function currentMonth(): string {
  return todayInDakar().slice(0, 7);
}

type SearchParams = {
  mois?: string;
  erreur?: string;
  cree?: string;
  supprime?: string;
};

export default async function AdminExpensesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requirePermission("expenses.view");
  const query = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(query.mois ?? "") ? (query.mois as string) : currentMonth();
  const { from, to } = monthBounds(month);

  const expenses = await getExpenses({ from, to });
  const totals = summarizeExpenses(expenses);
  const canManage = session.permissions.includes("expenses.manage");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Wallet className="text-primary size-5" />
            Dépenses
          </h1>
          <p className="text-muted-foreground text-sm">
            Suivi des charges de la clinique et calcul du résultat mensuel.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/statistiques">Voir les statistiques</Link>
        </Button>
      </div>

      {query.erreur ? <FormAlert variant="error" message={query.erreur} /> : null}
      {query.cree ? <FormAlert variant="success" message="La dépense a été enregistrée." /> : null}
      {query.supprime ? <FormAlert variant="success" message="La dépense a été supprimée." /> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Dépenses du mois</p>
              <p className="text-2xl font-semibold">{formatXof(totals.total)}</p>
            </div>
            <Banknote className="text-destructive size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Écritures</p>
              <p className="text-2xl font-semibold">{totals.count}</p>
            </div>
            <Receipt className="text-muted-foreground size-5" />
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardContent className="flex items-center justify-between px-4">
            <div className="grid gap-0.5">
              <p className="text-muted-foreground text-xs">Poste principal</p>
              <p className="truncate text-lg font-semibold">
                {totals.byCategory[0]?.category ?? "—"}
              </p>
              <p className="text-muted-foreground text-xs">
                {totals.byCategory[0] ? formatXof(totals.byCategory[0].total) : "Aucune dépense"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nouvelle dépense</CardTitle>
            <CardDescription>Enregistrez une charge avec sa date et sa catégorie.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createExpenseFormAction} className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Libellé</span>
                  <Input name="label" required maxLength={160} placeholder="Loyer décembre" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Catégorie</span>
                  <select name="category" className={SELECT_CLASS} defaultValue="">
                    <option value="">Non classé</option>
                    {EXPENSE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Montant (XOF)</span>
                  <Input name="amountXof" type="number" min={1} step={1} required placeholder="50000" />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground text-xs font-medium">Date</span>
                  <Input name="spentAt" type="date" required defaultValue={todayInDakar()} />
                </label>
              </div>
              <label className="grid gap-1 text-sm">
                <span className="text-muted-foreground text-xs font-medium">Notes (facultatif)</span>
                <Input name="notes" maxLength={500} placeholder="Précisions, justificatif…" />
              </label>
              <div>
                <Button type="submit" size="sm">
                  <Plus className="size-4" />
                  Enregistrer la dépense
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtrer par mois</CardTitle>
          <CardDescription>Les 200 dépenses les plus récentes de la période sont affichées.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">
              <span className="text-muted-foreground text-xs font-medium">Mois</span>
              <Input name="mois" type="month" defaultValue={month} className="w-44" />
            </label>
            <Button type="submit" variant="outline" size="sm">
              Afficher
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dépenses enregistrées</CardTitle>
          <CardDescription>
            Du {formatIsoDateShort(from)} au {formatIsoDateShort(to)}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {expenses.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucune dépense sur cette période.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground border-b text-left text-xs uppercase">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Libellé</th>
                    <th className="py-2 pr-3 font-medium">Catégorie</th>
                    <th className="py-2 pr-3 font-medium">Saisi par</th>
                    <th className="py-2 pr-3 text-right font-medium">Montant</th>
                    {canManage ? <th className="py-2 text-right font-medium">Action</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((expense) => (
                    <tr key={expense.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {formatIsoDateShort(expense.spent_at)}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="font-medium">{expense.label}</span>
                        {expense.notes ? (
                          <span className="text-muted-foreground block text-xs">{expense.notes}</span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3">{expense.category ?? "Non classé"}</td>
                      <td className="text-muted-foreground py-2 pr-3">
                        {expense.recordedByName ?? "—"}
                      </td>
                      <td className="py-2 pr-3 text-right font-medium">
                        {formatXof(expense.amount_xof)}
                      </td>
                      {canManage ? (
                        <td className="py-2 text-right">
                          <form action={deleteExpenseFormAction} className="inline">
                            <input type="hidden" name="expenseId" value={expense.id} />
                            <Button type="submit" variant="ghost" size="sm">
                              <Trash2 className="size-4" />
                              <span className="sr-only">Supprimer</span>
                            </Button>
                          </form>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
