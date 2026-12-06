import { describe, expect, it } from "vitest";

import { buildReminderContent, escapeHtml, reminderWindow } from "@/lib/notifications/reminders";

describe("reminderWindow", () => {
  it("couvre les 24 heures suivantes", () => {
    const now = new Date("2026-12-03T08:00:00.000Z");
    const { fromIso, toIso } = reminderWindow(now);
    expect(fromIso).toBe(now.toISOString());
    expect(new Date(toIso).getTime() - now.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it("respecte une fenêtre personnalisée", () => {
    const now = new Date("2026-12-03T08:00:00.000Z");
    const { toIso } = reminderWindow(now, 2);
    expect(new Date(toIso).getTime() - now.getTime()).toBe(2 * 60 * 60 * 1000);
  });
});

describe("escapeHtml", () => {
  it("neutralise les caractères HTML", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
  });
});

describe("buildReminderContent", () => {
  it("compose un rappel avec le praticien", () => {
    const content = buildReminderContent({
      patientFirstName: "Awa",
      doctorName: "Dr Diallo",
      startsAt: "2026-12-04T09:30:00.000Z",
    });

    expect(content.title).toBe("Rappel de rendez-vous");
    expect(content.subject).toContain("Rappel");
    expect(content.body).toContain("Dr Diallo");
    expect(content.html).toContain("Dr Diallo");
    expect(content.html).toContain("Bonjour Awa");
  });

  it("échappe les données injectées", () => {
    const content = buildReminderContent({
      patientFirstName: "<b>Awa</b>",
      doctorName: null,
      startsAt: "2026-12-04T09:30:00.000Z",
    });

    expect(content.html).not.toContain("<b>Awa</b>");
    expect(content.html).toContain("&lt;b&gt;Awa&lt;/b&gt;");
  });
});
