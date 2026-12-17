import type {
  ClinicSettingsRow,
  PatientRow,
  PrescriptionItemRow,
  PrescriptionRow,
} from "@/types/database";
import { PRESCRIPTION_STATUS_LABEL } from "@/lib/consultations/status";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";

type ClinicDocumentInfo = Pick<
  ClinicSettingsRow,
  "name" | "legal_name" | "address" | "city" | "country" | "phone" | "email" | "logo_url"
>;

function sexLabel(sex: PatientRow["sex"]): string | null {
  if (sex === "M") return "Homme";
  if (sex === "F") return "Femme";
  return null;
}

export function PrescriptionDocument({
  clinic,
  doctorName,
  prescription,
  items,
  patient,
}: {
  clinic: ClinicDocumentInfo;
  doctorName: string;
  prescription: PrescriptionRow;
  items: PrescriptionItemRow[];
  patient: PatientRow | null;
}) {
  const watermark =
    prescription.status === "draft"
      ? "BROUILLON"
      : prescription.status === "cancelled"
        ? "ORDONNANCE ANNULÉE"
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
              Ordonnance médicale
            </span>
            <span className="text-xs font-medium">N° {prescription.prescription_number}</span>
            <span className="text-muted-foreground text-xs">
              {formatDate(prescription.issued_at)}
            </span>
          </div>
        </header>

        {prescription.status === "cancelled" ? (
          <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
            <span className="font-semibold">Ordonnance annulée</span>
            {prescription.cancel_reason ? ` — ${prescription.cancel_reason}` : ""}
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
                  sexLabel(patient.sex),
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
          </div>
        </section>

        <section className="grid gap-3">
          <h2 className="text-xs font-bold tracking-wider text-teal-900 uppercase">Prescription</h2>
          {items.length === 0 ? (
            <p className="text-muted-foreground text-sm">Aucun médicament renseigné.</p>
          ) : (
            <ol className="grid gap-3">
              {items.map((item, index) => {
                const description = [
                  item.presentation,
                  item.form ? `Forme : ${item.form}` : null,
                  item.route ? `Voie : ${item.route}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                const posology = [
                  item.dosage ? `Dosage : ${item.dosage}` : null,
                  item.frequency ? `Fréquence : ${item.frequency}` : null,
                  item.duration ? `Durée : ${item.duration}` : null,
                  item.quantity ? `Quantité : ${item.quantity}` : null,
                ].filter(Boolean);

                return (
                  <li
                    key={item.id}
                    className="grid grid-cols-[1.5rem_1fr] gap-2 border-b border-neutral-200 pb-3 last:border-b-0"
                  >
                    <span className="flex size-6 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-900">
                      {index + 1}
                    </span>
                    <div className="grid gap-0.5">
                      <span className="font-semibold">{item.medication_name}</span>
                      {description ? (
                        <span className="text-muted-foreground text-xs">{description}</span>
                      ) : null}
                      {posology.length > 0 ? (
                        <span className="text-xs sm:text-[13px]">{posology.join("  ·  ")}</span>
                      ) : null}
                      {item.instructions ? (
                        <span className="text-muted-foreground text-xs">
                          Instructions : {item.instructions}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {prescription.general_instructions ? (
          <section className="grid gap-1">
            <h2 className="text-xs font-bold tracking-wider text-teal-900 uppercase">
              Instructions générales
            </h2>
            <p className="text-sm whitespace-pre-line">{prescription.general_instructions}</p>
          </section>
        ) : null}

        <footer className="grid gap-1 border-t pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <span className="text-muted-foreground text-[11px]">
              Ordonnance n° {prescription.prescription_number} ·{" "}
              {PRESCRIPTION_STATUS_LABEL[prescription.status]}
            </span>
            <div className="grid min-w-56 gap-1 text-right">
              <span className="text-muted-foreground text-[11px]">
                Signature et cachet du médecin
              </span>
              <span className={cn("text-sm font-semibold", prescription.status === "draft" && "text-muted-foreground")}>
                {doctorName}
              </span>
              <span className="h-12" />
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
