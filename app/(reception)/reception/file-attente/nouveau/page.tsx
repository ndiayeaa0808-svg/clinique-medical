import { redirect } from "next/navigation";

type SearchParams = { patientId?: string };

export default async function NewQueueTicketRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const patientId = query.patientId?.trim();

  redirect(patientId ? `/reception/guichet/${patientId}#ticket` : "/reception");
}
