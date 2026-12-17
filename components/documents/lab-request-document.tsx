import type {
  ClinicSettingsRow,
  LabExam,
  LabRequestRow,
  PatientRow,
} from "@/types/database";
import { LAB_REQUEST_STATUS_LABEL } from "@/lib/consultations/status";
import { formatDate } from "@/lib/utils/format";

type ClinicDocumentInfo = Pick<
  ClinicSettingsRow,
  "name" | "legal_name" | "address" | "city" | "country" | "phone" | "email" | "logo_url"
>;

export function LabRequestDocument({
  clinic,
  doctorName,
  request,
  patient,
  exams,
}: {
  clinic: ClinicDocumentInfo;
  doctorName: string;
  request: LabRequestRow;
  patient: PatientRow | null;
  exams: LabExam[];
}) {
  const watermark =
    request.status === "draft"
      ? "BROUILLON"
      : request.status === "cancelled"
        ? "DEMANDE ANNULÉE"
        : null;

  return (
    <article className="medical-print-sheet relative mx-auto w-full max-w-[210mm] overflow-hidden rounded-lg border bg-white p-6 text-[13px] leading-relaxed text-neutral-900 shadow-sm sm:p-10">
      {watermark ? (
        <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center select-none">
          <span className="-rotate-[28deg] text-5xl font-bold tracking-[0.2em] whitespace-nowrap text-red-600/10 uppercase sm:text-6xl">
            {watermark}
          </span>
        </div>
      ) : null}

      <div className="relative z-10 grid gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-teal-800/80 pb-4">
          <div className="flex items-start gap-3">
            {clinic.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinic.logo_url}
                alt=""
                className="h-12 w-auto max-w-28 object-contain"
              />
            ) : null}
            <div className="grid gap-0.5">
              <span className="text-base font-bold text-teal-900">{clinic.name}</span>
              {clinic.legal_name && clinic.legal_name !== clinic.name ? (
                <span className="text-muted-foreground text-[11px]">{clinic.legal_name}</span>
              ) : null}
              {clinic.address ? (
                <span className="text-muted-foreground text-[11px]">{clinic.address}</span>
              ) : null}
              {clinic.city || clinic.country ? (
                <span className="text-muted-foreground text-[11px]">
                  {[clinic.city, clinic.country].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {clinic.phone || clinic.email ? (
                <span className="text-muted-foreground text-[11px]">
                  {[clinic.phone ? `Tél. : ${clinic.phone}` : null, clinic.email]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : null}
            </div>
          </div>
          <div className="grid gap-1 text-right">
            <span className="text-lg font-bold tracking-wide text-teal-900 uppercase">
              Demande d&apos;analyses
            </span>
            <span className="text-xs font-medium">N° {request.request_number}</span>
            <span className="text-muted-foreground text-xs">
              {formatDate(request.requested_at)}
            </span>
          </div>
        </header>

        {request.status === "cancelled" ? (
          <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
            <span className="font-semibold">Demande annulée</span>
            {request.cancel_reason ? ` — ${request.cancel_reason}` : ""}
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="grid gap-0.5">
            <span className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
              Patient
            </span>
            <span className="text-sm font-semibold">
              {patient ? `${patient.first_name} ${patient.last_name}` : "Patient non renseigné"}
            </span>
            {patient ? (
              <span className="text-muted-foreground text-xs">
                {[
                  `Dossier ${patient.patient_number}`,
                  patient.date_of_birth
                    ? `Né(e) le ${formatDate(patient.date_of_birth)}`
                    : null,
                  patient.sex === "M" ? "Homme" : patient.sex === "F" ? "Femme" : null,
                  patient.phone ? `Tél. : ${patient.phone}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
          </div>
          <div className="grid gap-0.5 sm:text-right">
            <span className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
              Médecin prescripteur
            </span>
            <span className="text-sm font-semibold">{doctorName}</span>
            <span className="text-xs">
              Priorité :{" "}
              <span
                className={
                  request.priority === "urgent"
                    ? "font-semibold text-red-700 uppercase"
                    : "font-medium"
                }
              >
                {request.priority === "urgent" ? "Urgente" : "Normale"}
              </span>
            </span>
          </div>
        </section>

        {request.clinical_notes ? (
          <section className="grid gap-1">
            <h2 className="text-xs font-bold tracking-wider text-teal-900 uppercase">
              Renseignements cliniques
            </h2>
            <p className="text-sm whitespace-pre-line">{request.clinical_notes}</p>
          </section>
        ) : null}

        <section className="grid gap-2">
          <h2 className="text-xs font-bold tracking-wider text-teal-900 uppercase">
            Examens demandés
          </h2>
          {exams.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun examen renseigné.</p>
          ) : (
            <ol className="grid gap-0">
              {exams.map((exam, index) => (
                <li
                  key={`${exam.name}-${index}`}
                  className="grid grid-cols-[1.5rem_1fr] gap-2 border-b border-neutral-200 py-2 first:pt-0 last:border-b-0"
                >
                  <span className="text-sm font-semibold text-teal-900 tabular-nums">
                    {index + 1}.
                  </span>
                  <div className="grid gap-0.5">
                    <span className="font-semibold">{exam.name}</span>
                    {exam.notes ? (
                      <span className="text-muted-foreground text-xs">
                        Précisions : {exam.notes}
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {request.sample_instructions ? (
          <section className="grid gap-1">
            <h2 className="text-xs font-bold tracking-wider text-teal-900 uppercase">
              Instructions de prélèvement
            </h2>
            <p className="text-sm whitespace-pre-line">{request.sample_instructions}</p>
          </section>
        ) : null}

        <footer className="grid gap-1 border-t pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <span className="text-muted-foreground text-[11px]">
              Demande n° {request.request_number} · {LAB_REQUEST_STATUS_LABEL[request.status]}
            </span>
            <div className="grid min-w-56 gap-1 text-right">
              <span className="text-muted-foreground text-[11px]">
                Signature et cachet du médecin
              </span>
              <span className="text-sm font-semibold">{doctorName}</span>
              <span className="h-12" />
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
