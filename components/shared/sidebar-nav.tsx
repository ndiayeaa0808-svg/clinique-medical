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

  return (
    <nav
      aria-label={label}
      className={cn(
        "flex gap-1",
        orientation === "vertical" ? "flex-col" : "flex-row overflow-x-auto",
      )}
    >
      {items.map((item) => {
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
      })}
    </nav>
  );
}
