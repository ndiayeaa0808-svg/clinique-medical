import { redirect } from "next/navigation";

type SearchParams = {
  ok?: string;
  existant?: string;
  facture?: string;
  erreur?: string;
};

export default async function AccueilRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const params = new URLSearchParams();

  for (const key of ["ok", "existant", "facture", "erreur"] as const) {
    const value = query[key];
    if (value) {
      params.set(key, value);
    }
  }

  const suffix = params.toString();
  redirect(suffix ? `/reception?${suffix}` : "/reception");
}
