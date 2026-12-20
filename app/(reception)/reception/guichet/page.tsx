import { redirect } from "next/navigation";

type SearchParams = { q?: string };

export default async function GuichetRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const term = query.q?.trim() ?? "";

  redirect(term ? `/reception?q=${encodeURIComponent(term)}` : "/reception");
}
