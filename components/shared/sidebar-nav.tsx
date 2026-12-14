"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  BarChart3,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ClipboardList,
  Clock,
  FileText,
  HeartPulse,
  History,
  LayoutDashboard,
  MessageSquare,
  ReceiptText,
  ScrollText,
  Settings,
  Stethoscope,
  Tags,
  UserRound,
  Users,
} from "lucide-react";

import type { NavIcon, NavItem } from "@/lib/permissions/navigation";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  calendar: CalendarDays,
  "calendar-plus": CalendarPlus,
  "calendar-off": CalendarOff,
  file: FileText,
  receipt: ReceiptText,
  history: History,
  user: UserRound,
  users: Users,
  clock: Clock,
  chart: BarChart3,
  stethoscope: Stethoscope,
  clipboard: ClipboardList,
  heart: HeartPulse,
  tags: Tags,
  banknote: Banknote,
  message: MessageSquare,
  scroll: ScrollText,
  settings: Settings,
};

export function SidebarNav({
  items,
  orientation = "vertical",
  label = "Navigation",
}: {
  items: readonly NavItem[];
  orientation?: "vertical" | "horizontal";
  label?: string;
}) {
  const pathname = usePathname();

  const activeHref = items.reduce<string | null>((best, item) => {
    const matches = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (!matches) return best;
    return !best || item.href.length > best.length ? item.href : best;
  }, null);

  const renderLink = (item: NavItem) => {
    const active = activeHref === item.href;
    const Icon = ICONS[item.icon];

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          active
            ? "bg-primary/10 text-primary"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="whitespace-nowrap">{item.label}</span>
      </Link>
    );
  };

  if (orientation === "horizontal") {
    return (
      <nav aria-label={label} className="flex flex-row gap-1 overflow-x-auto">
        {items.map(renderLink)}
      </nav>
    );
  }

  const groups: { section?: string; items: NavItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.section === item.section) {
      last.items.push(item);
    } else {
      groups.push({ section: item.section, items: [item] });
    }
  }

  return (
    <nav aria-label={label} className="flex flex-col gap-1">
      {groups.map((group, index) => (
        <div
          key={group.section ?? `group-${index}`}
          className={cn("flex flex-col gap-1", index > 0 && "mt-2")}
        >
          {group.section ? (
            <p className="text-muted-foreground px-3 pt-1 pb-1 text-[11px] font-semibold tracking-wide uppercase">
              {group.section}
            </p>
          ) : null}
          {group.items.map(renderLink)}
        </div>
      ))}
    </nav>
  );
}
