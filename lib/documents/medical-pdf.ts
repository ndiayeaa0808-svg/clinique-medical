import "server-only";

import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "pdf-lib";

import type {
  ClinicSettingsRow,
  LabExam,
  LabRequestRow,
  PatientRow,
  PrescriptionItemRow,
  PrescriptionRow,
} from "@/types/database";
import { formatDate, formatDateTime } from "@/lib/utils/format";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_Y = 28;

const COLOR_TEXT = rgb(0.1, 0.12, 0.15);
const COLOR_MUTED = rgb(0.4, 0.43, 0.48);
const COLOR_LINE = rgb(0.82, 0.84, 0.87);
const COLOR_ACCENT = rgb(0.08, 0.36, 0.42);
const COLOR_DANGER = rgb(0.72, 0.15, 0.15);

type PdfClinic = Pick<
  ClinicSettingsRow,
  "name" | "legal_name" | "address" | "city" | "country" | "phone" | "email" | "logo_url"
>;

type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
};

type TextOptions = {
  font?: PDFFont;
  size?: number;
  color?: RGB;
  lineHeight?: number;
  x?: number;
  width?: number;
  gap?: number;
};

export function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/[\u00A0\u202F\u2007]/g, " ")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u0153/g, "oe")
    .replace(/\u0152/g, "OE")
    .replace(/[\t\r]/g, " ")
    .replace(/\u20AC/g, "EUR")
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, "");
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const sanitized = sanitizePdfText(text);
  const result: string[] = [];

  for (const rawLine of sanitized.split("\n")) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const candidate = current.length > 0 ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current.length > 0) {
        result.push(current);
        current = "";
      }
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        continue;
      }
      let chunk = "";
      for (const char of word) {
        const next = chunk + char;
        if (font.widthOfTextAtSize(next, size) > maxWidth && chunk.length > 0) {
          result.push(chunk);
          chunk = char;
        } else {
          chunk = next;
        }
      }
      current = chunk;
    }
    if (current.length > 0) {
      result.push(current);
    }
  }

  return result;
}

async function embedLogo(doc: PDFDocument, logoUrl: string | null): Promise<PDFImage | null> {
  if (!logoUrl || !/^https?:\/\//i.test(logoUrl)) {
    return null;
  }
  try {
    const response = await fetch(logoUrl, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    try {
      return await doc.embedPng(bytes);
    } catch {
      try {
        return await doc.embedJpg(bytes);
      } catch {
        return null;
      }
    }
  } catch {
    return null;
  }
}

class MedicalPdfLayout {
  readonly doc: PDFDocument;
  readonly fonts: Fonts;
  readonly pdfClinic: PdfClinic;
  readonly title: string;
  readonly docNumber: string;
  readonly dateLabel: string;
  readonly logo: PDFImage | null;
  readonly pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;
  watermark: string | null = null;

  private constructor(
    doc: PDFDocument,
    fonts: Fonts,
    clinic: PdfClinic,
    title: string,
    docNumber: string,
    dateLabel: string,
    logo: PDFImage | null,
  ) {
    this.doc = doc;
    this.fonts = fonts;
    this.pdfClinic = clinic;
    this.title = title;
    this.docNumber = docNumber;
    this.dateLabel = dateLabel;
    this.logo = logo;
  }

  static async create(
    clinic: PdfClinic,
    title: string,
    docNumber: string,
    dateLabel: string,
  ): Promise<MedicalPdfLayout> {
    const doc = await PDFDocument.create();
    doc.setTitle(`${title} ${docNumber}`);
    doc.setAuthor(clinic.name);
    doc.setCreator("Clinique Médicale");
    const [regular, bold, logo] = await Promise.all([
      doc.embedFont(StandardFonts.Helvetica),
      doc.embedFont(StandardFonts.HelveticaBold),
      embedLogo(doc, clinic.logo_url),
    ]);
    const layout = new MedicalPdfLayout(
      doc,
      { regular, bold },
      clinic,
      title,
      docNumber,
      dateLabel,
      logo,
    );
    layout.newPage();
    return layout;
  }

  newPage() {
    const page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.pages.push(page);
    this.page = page;
    this.drawHeader();
    this.y = PAGE_HEIGHT - MARGIN - 76;
  }

  private drawHeader() {
    const top = PAGE_HEIGHT - MARGIN;
    let textX = MARGIN;
    if (this.logo) {
      const scale = Math.min(110 / this.logo.width, 42 / this.logo.height, 1);
      const width = this.logo.width * scale;
      const height = this.logo.height * scale;
      this.page.drawImage(this.logo, {
        x: MARGIN,
        y: top - height,
        width,
        height,
      });
      textX = MARGIN + Math.min(width, 110) + 14;
    }

    let lineY = top - 11;
    this.page.drawText(sanitizePdfText(this.pdfClinic.name), {
      x: textX,
      y: lineY,
      size: 13,
      font: this.fonts.bold,
      color: COLOR_ACCENT,
      maxWidth: 300,
    });
    const detailLines = [
      this.pdfClinic.legal_name && this.pdfClinic.legal_name !== this.pdfClinic.name
        ? this.pdfClinic.legal_name
        : null,
      this.pdfClinic.address,
      [this.pdfClinic.city, this.pdfClinic.country].filter(Boolean).join(", ") || null,
      [
        this.pdfClinic.phone ? `Tél. : ${this.pdfClinic.phone}` : null,
        this.pdfClinic.email,
      ]
        .filter(Boolean)
        .join(" · ") || null,
    ].filter((value): value is string => Boolean(value));

    for (const detail of detailLines) {
      lineY -= 10;
      this.page.drawText(sanitizePdfText(detail), {
        x: textX,
        y: lineY,
        size: 8,
        font: this.fonts.regular,
        color: COLOR_MUTED,
        maxWidth: 300,
      });
    }

    const titleWidth = this.fonts.bold.widthOfTextAtSize(sanitizePdfText(this.title), 14);
    this.page.drawText(sanitizePdfText(this.title), {
      x: PAGE_WIDTH - MARGIN - titleWidth,
      y: top - 12,
      size: 14,
      font: this.fonts.bold,
      color: COLOR_TEXT,
    });
    const numberWidth = this.fonts.regular.widthOfTextAtSize(sanitizePdfText(this.docNumber), 9);
    this.page.drawText(sanitizePdfText(this.docNumber), {
      x: PAGE_WIDTH - MARGIN - numberWidth,
      y: top - 28,
      size: 9,
      font: this.fonts.regular,
      color: COLOR_TEXT,
    });
    const dateWidth = this.fonts.regular.widthOfTextAtSize(sanitizePdfText(this.dateLabel), 8.5);
    this.page.drawText(sanitizePdfText(this.dateLabel), {
      x: PAGE_WIDTH - MARGIN - dateWidth,
      y: top - 41,
      size: 8.5,
      font: this.fonts.regular,
      color: COLOR_MUTED,
    });

    const dividerY = top - 62;
    this.page.drawLine({
      start: { x: MARGIN, y: dividerY },
      end: { x: PAGE_WIDTH - MARGIN, y: dividerY },
      thickness: 1,
      color: COLOR_LINE,
    });
  }

  ensure(height: number) {
    if (this.y - height < MARGIN + 22) {
      this.newPage();
    }
  }

  gap(height: number) {
    this.y -= height;
  }

  measure(text: string, options: TextOptions = {}): number {
    const font = options.font ?? this.fonts.regular;
    const size = options.size ?? 10;
    const lineHeight = options.lineHeight ?? size * 1.4;
    const width = options.width ?? CONTENT_WIDTH;
    const lines = wrapText(text, font, size, width);
    return lines.length * lineHeight + (options.gap ?? 0);
  }

  paragraph(text: string | null | undefined, options: TextOptions = {}) {
    if (!text) return;
    const font = options.font ?? this.fonts.regular;
    const size = options.size ?? 10;
    const lineHeight = options.lineHeight ?? size * 1.4;
    const x = options.x ?? MARGIN;
    const width = options.width ?? CONTENT_WIDTH;
    const gap = options.gap ?? 0;
    const color = options.color ?? COLOR_TEXT;
    const lines = wrapText(text, font, size, width);

    for (const line of lines) {
      this.ensure(lineHeight);
      if (line.length > 0) {
        this.page.drawText(line, {
          x,
          y: this.y - size,
          size,
          font,
          color,
        });
      }
      this.y -= lineHeight;
    }
    this.y -= gap;
  }

  sectionTitle(text: string) {
    this.ensure(30);
    this.y -= 6;
    this.paragraph(text.toUpperCase(), {
      font: this.fonts.bold,
      size: 9.5,
      color: COLOR_ACCENT,
      lineHeight: 13,
      gap: 4,
    });
  }

  divider() {
    this.ensure(12);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_WIDTH - MARGIN, y: this.y },
      thickness: 0.6,
      color: COLOR_LINE,
    });
    this.y -= 12;
  }

  labelValue(label: string, value: string | null | undefined) {
    if (!value) return;
    this.ensure(15);
    this.page.drawText(sanitizePdfText(label), {
      x: MARGIN,
      y: this.y - 9,
      size: 8.5,
      font: this.fonts.regular,
      color: COLOR_MUTED,
    });
    this.y -= 12;
    this.paragraph(value, { size: 10, lineHeight: 14, gap: 3 });
  }

  patientBlock(patient: PatientRow | null) {
    this.sectionTitle("Patient");
    if (!patient) {
      this.paragraph("Patient non renseigné", { size: 10 });
      return;
    }
    this.paragraph(`${patient.first_name} ${patient.last_name}`, {
      font: this.fonts.bold,
      size: 11,
      lineHeight: 15,
    });
    const details = [
      `N° dossier : ${patient.patient_number}`,
      patient.date_of_birth
        ? `Né(e) le ${formatDate(patient.date_of_birth)}`
        : null,
      patient.sex === "M" ? "Homme" : patient.sex === "F" ? "Femme" : null,
      patient.phone ? `Tél. : ${patient.phone}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    this.paragraph(details, { size: 8.5, color: COLOR_MUTED, lineHeight: 12, gap: 4 });
  }

  setWatermark(text: string | null) {
    this.watermark = text;
  }

  async save(): Promise<Uint8Array> {
    const total = this.pages.length;
    this.pages.forEach((page, index) => {
      if (this.watermark) {
        const size = 58;
        const text = sanitizePdfText(this.watermark);
        const width = this.fonts.bold.widthOfTextAtSize(text, size);
        page.drawText(text, {
          x: (PAGE_WIDTH - width * 0.84) / 2 - 38,
          y: PAGE_HEIGHT / 2 - 54,
          size,
          font: this.fonts.bold,
          color: COLOR_DANGER,
          opacity: 0.13,
          rotate: degrees(32),
        });
      }
      page.drawLine({
        start: { x: MARGIN, y: FOOTER_Y + 12 },
        end: { x: PAGE_WIDTH - MARGIN, y: FOOTER_Y + 12 },
        thickness: 0.5,
        color: COLOR_LINE,
      });
      page.drawText(sanitizePdfText(`${this.docNumber} · Document généré le ${formatDateTime(new Date())}`), {
        x: MARGIN,
        y: FOOTER_Y,
        size: 8,
        font: this.fonts.regular,
        color: COLOR_MUTED,
      });
      const pageText = `Page ${index + 1} / ${total}`;
      const pageWidth = this.fonts.regular.widthOfTextAtSize(pageText, 8);
      page.drawText(pageText, {
        x: PAGE_WIDTH - MARGIN - pageWidth,
        y: FOOTER_Y,
        size: 8,
        font: this.fonts.regular,
        color: COLOR_MUTED,
      });
    });

    return this.doc.save();
  }
}

export type PrescriptionPdfInput = {
  clinic: PdfClinic;
  doctorName: string;
  prescription: PrescriptionRow;
  items: PrescriptionItemRow[];
  patient: PatientRow | null;
};

export async function buildPrescriptionPdf(input: PrescriptionPdfInput): Promise<Uint8Array> {
  const { clinic, doctorName, prescription, items, patient } = input;
  const pdf = await MedicalPdfLayout.create(
    clinic,
    "ORDONNANCE MÉDICALE",
    `N° ${prescription.prescription_number}`,
    formatDate(prescription.issued_at),
  );

  if (prescription.status === "draft") pdf.setWatermark("BROUILLON");
  if (prescription.status === "cancelled") pdf.setWatermark("ORDONNANCE ANNULÉE");

  pdf.patientBlock(patient);
  pdf.labelValue("Médecin prescripteur", `Dr ${doctorName}`);

  if (prescription.status === "cancelled") {
    pdf.labelValue(
      "Ordonnance annulée",
      prescription.cancel_reason
        ? `${formatDate(prescription.cancelled_at ?? prescription.updated_at)} — ${prescription.cancel_reason}`
        : formatDate(prescription.cancelled_at ?? prescription.updated_at),
    );
  }

  pdf.sectionTitle("Prescription");
  if (items.length === 0) {
    pdf.paragraph("Aucun médicament renseigné.", { color: COLOR_MUTED });
  }

  items.forEach((item, index) => {
    pdf.ensure(46);
    const title = `${index + 1}. ${item.medication_name}`;
    pdf.paragraph(title, { font: pdf.fonts.bold, size: 11, lineHeight: 15 });
    const description = [
      item.presentation,
      item.form ? `Forme : ${item.form}` : null,
      item.route ? `Voie : ${item.route}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    if (description) {
      pdf.paragraph(description, { size: 9, color: COLOR_MUTED, lineHeight: 12.5, x: MARGIN + 12, width: CONTENT_WIDTH - 12 });
    }

    const posologyLines = [
      item.dosage ? `Dosage : ${item.dosage}` : null,
      item.frequency ? `Fréquence : ${item.frequency}` : null,
      item.duration ? `Durée : ${item.duration}` : null,
      item.quantity ? `Quantité : ${item.quantity}` : null,
    ].filter(Boolean);
    if (posologyLines.length > 0) {
      pdf.paragraph(posologyLines.join("  ·  "), {
        size: 10,
        lineHeight: 14,
        x: MARGIN + 12,
        width: CONTENT_WIDTH - 12,
      });
    }
    if (item.instructions) {
      pdf.paragraph(`Instructions : ${item.instructions}`, {
        size: 9.5,
        lineHeight: 13.5,
        x: MARGIN + 12,
        width: CONTENT_WIDTH - 12,
        color: COLOR_MUTED,
      });
    }
    pdf.gap(6);
  });

  if (prescription.general_instructions) {
    pdf.sectionTitle("Instructions générales");
    pdf.paragraph(prescription.general_instructions, { size: 10, lineHeight: 14.5, gap: 4 });
  }

  pdf.ensure(92);
  pdf.gap(8);
  pdf.divider();
  pdf.paragraph(`Signature et cachet du médecin`, { size: 8.5, color: COLOR_MUTED });
  pdf.paragraph(`Dr ${doctorName}`, { size: 10, font: pdf.fonts.bold, gap: 2 });
  pdf.gap(28);

  return pdf.save();
}

export type LabRequestPdfInput = {
  clinic: PdfClinic;
  doctorName: string;
  request: LabRequestRow;
  patient: PatientRow | null;
  exams: LabExam[];
};

export async function buildLabRequestPdf(input: LabRequestPdfInput): Promise<Uint8Array> {
  const { clinic, doctorName, request, patient, exams } = input;
  const pdf = await MedicalPdfLayout.create(
    clinic,
    "DEMANDE D'ANALYSES",
    `N° ${request.request_number}`,
    formatDate(request.requested_at),
  );

  if (request.status === "draft") pdf.setWatermark("BROUILLON");
  if (request.status === "cancelled") pdf.setWatermark("DEMANDE ANNULÉE");

  pdf.patientBlock(patient);
  pdf.labelValue("Médecin prescripteur", `Dr ${doctorName}`);
  pdf.labelValue(
    "Priorité",
    request.priority === "urgent" ? "URGENTE" : "Normale",
  );

  if (request.clinical_notes) {
    pdf.sectionTitle("Renseignements cliniques");
    pdf.paragraph(request.clinical_notes, { size: 10, lineHeight: 14.5, gap: 4 });
  }

  pdf.sectionTitle("Examens demandés");
  if (exams.length === 0) {
    pdf.paragraph("Aucun examen renseigné.", { color: COLOR_MUTED });
  }

  exams.forEach((exam, index) => {
    pdf.ensure(32);
    pdf.paragraph(`${index + 1}. ${exam.name}`, {
      font: pdf.fonts.bold,
      size: 10.5,
      lineHeight: 14,
    });
    if (exam.notes) {
      pdf.paragraph(`Précisions : ${exam.notes}`, {
        size: 9,
        color: COLOR_MUTED,
        lineHeight: 12.5,
        x: MARGIN + 14,
        width: CONTENT_WIDTH - 14,
      });
    }
    pdf.gap(5);
    pdf.page.drawLine({
      start: { x: MARGIN, y: pdf.y },
      end: { x: PAGE_WIDTH - MARGIN, y: pdf.y },
      thickness: 0.4,
      color: COLOR_LINE,
    });
    pdf.gap(8);
  });

  if (request.sample_instructions) {
    pdf.sectionTitle("Instructions de prélèvement");
    pdf.paragraph(request.sample_instructions, { size: 10, lineHeight: 14.5, gap: 4 });
  }

  if (request.status === "cancelled" && request.cancel_reason) {
    pdf.sectionTitle("Annulation");
    pdf.paragraph(request.cancel_reason, { size: 9.5, color: COLOR_DANGER, lineHeight: 13.5 });
  }

  pdf.ensure(92);
  pdf.gap(8);
  pdf.divider();
  pdf.paragraph("Signature et cachet du médecin", { size: 8.5, color: COLOR_MUTED });
  pdf.paragraph(`Dr ${doctorName}`, { size: 10, font: pdf.fonts.bold, gap: 2 });
  pdf.gap(28);

  return pdf.save();
}
