"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  BarChart3,
  BedDouble,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  FolderOpen,
  HeartPulse,
  History,
  LayoutDashboard,
  MessageSquare,
  Pill,
  ReceiptText,
  ScrollText,
  Search,
  Settings,
  Stethoscope,
  Tags,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";

import type { NavBadges, NavIcon, NavItem } from "@/lib/permissions/navigation";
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
  search: Search,
  "user-plus": UserPlus,
  flask: FlaskConical,
  pill: Pill,
  folder: FolderOpen,
  bed: BedDouble,
};

const SECTION_LABELS: Record<string, string> = {
  Administration: "Administration",
  Réception: "Réception",
  Médecin: "Espace médecin",
};

const SECTION_TAB_LABELS: Record<string, string> = {
  Administration: "Admin",
  Réception: "Réception",
  Médecin: "Médecin",
};

const OPEN_MENUS_STORAGE_KEY = "cm-sidebar-open-menus";
const OPEN_MENUS_CHANGE_EVENT = "cm-sidebar-open-menus-change";

function subscribeOpenMenus(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(OPEN_MENUS_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(OPEN_MENUS_CHANGE_EVENT, callback);
  };
}

function getOpenMenusSnapshot(): string | null {
  try {
    return window.localStorage.getItem(OPEN_MENUS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getOpenMenusServerSnapshot(): string | null {
  return null;
}

function parseOpenMenus(raw: string | null): Record<string, boolean> {
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const result: Record<string, boolean> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === "boolean") {
          result[key] = value;
        }
      }
      return result;
    }
  } catch {
    // Stockage corrompu : on ignore la préférence enregistrée.
  }
  return {};
}

function persistOpenMenus(menus: Record<string, boolean>) {
  try {
    window.localStorage.setItem(OPEN_MENUS_STORAGE_KEY, JSON.stringify(menus));
  } catch {
    // Ignore les erreurs de quota / navigation privée.
  }
  window.dispatchEvent(new Event(OPEN_MENUS_CHANGE_EVENT));
}

function matchesPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function collectHrefs(items: readonly NavItem[]): string[] {
  return items.flatMap((item) => [item.href, ...(item.children ?? []).map((child) => child.href)]);
}

function NavBadge({ value, collapsed }: { value?: number; collapsed: boolean }) {
  if (!value || value <= 0) {
    return null;
  }

  return (
    <span
      className={cn(
        "bg-primary/10 text-primary ml-auto inline-flex min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums",
        collapsed && "md:absolute md:top-1 md:right-1 md:ml-0 md:min-w-4 md:px-1 md:text-[9px]",
      )}
    >
      {value > 99 ? "99+" : value}
    </span>
  );
}

type TooltipState = { label: string; top: number; left: number } | null;

export function SidebarNav({
  items,
  badges = {},
  collapsed = false,
  label = "Navigation",
  onNavigate,
}: {
  items: readonly NavItem[];
  badges?: NavBadges;
  collapsed?: boolean;
  label?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const storedOpenMenus = useSyncExternalStore(
    subscribeOpenMenus,
    getOpenMenusSnapshot,
    getOpenMenusServerSnapshot,
  );
  const [localOpenMenus, setLocalOpenMenus] = useState<Record<string, boolean>>({});
  const openMenus = useMemo(
    () => ({ ...parseOpenMenus(storedOpenMenus), ...localOpenMenus }),
    [storedOpenMenus, localOpenMenus],
  );
  const [tooltip, setTooltip] = useState<TooltipState>(null);
  const [selectedWorkspace, setSelectedWorkspace] = useState<{
    section: string;
    pathname: string;
  } | null>(null);

  const hrefs = collectHrefs(items);
  const activeHref = hrefs.reduce<string | null>((best, href) => {
    if (!matchesPath(pathname, href)) {
      return best;
    }
    return !best || href.length > best.length ? href : best;
  }, null);

  const activeParentHref =
    items.find(
      (item) =>
        item.children &&
        item.children.length > 0 &&
        (matchesPath(pathname, item.href) ||
          item.children.some((child) => matchesPath(pathname, child.href))),
    )?.href ?? null;

  function isMenuOpen(item: NavItem): boolean {
    return openMenus[item.href] ?? activeParentHref === item.href;
  }

  function toggleMenu(href: string, currentlyOpen: boolean) {
    const next = { ...openMenus, [href]: !currentlyOpen };
    setLocalOpenMenus(next);
    persistOpenMenus(next);
  }

  function showTooltip(element: HTMLElement, text: string) {
    if (
      !collapsed ||
      typeof window === "undefined" ||
      !window.matchMedia("(min-width: 768px)").matches
    ) {
      return;
    }
    const rect = element.getBoundingClientRect();
    setTooltip({ label: text, top: rect.top + rect.height / 2, left: rect.right + 12 });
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

  const showWorkspaceTabs = groups.length > 1 && !collapsed;
  const pathnameGroup = groups.find(
    (group) =>
      activeHref !== null &&
      group.items.some(
        (item) =>
          item.href === activeHref ||
          (item.children ?? []).some((child) => child.href === activeHref),
      ),
  );
  const activeSection =
    (selectedWorkspace && selectedWorkspace.pathname === pathname
      ? selectedWorkspace.section
      : undefined) ??
    pathnameGroup?.section ??
    groups.find((group) => group.section)?.section;
  const visibleGroups = showWorkspaceTabs
    ? groups.filter((group) => group.section === activeSection)
    : groups;

  return (
    <>
      <nav aria-label={label} className="flex flex-col gap-0.5">
        {showWorkspaceTabs ? (
          <div className="mb-2 grid gap-1">
            <p className="text-muted-foreground px-1 text-[11px] font-semibold tracking-wider uppercase">
              Espace de travail
            </p>
            <div
              role="tablist"
              aria-label="Choisir un espace de travail"
              className="bg-muted/60 grid grid-cols-3 gap-1 rounded-lg p-1"
            >
              {groups.map((group) =>
                group.section ? (
                  <button
                    key={group.section}
                    type="button"
                    role="tab"
                    aria-selected={activeSection === group.section}
                    title={SECTION_LABELS[group.section] ?? group.section}
                    onClick={() =>
                      setSelectedWorkspace({ section: group.section as string, pathname })
                    }
                    className={cn(
                      "rounded-md px-1.5 py-1.5 text-xs font-medium transition-colors",
                      activeSection === group.section
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {SECTION_TAB_LABELS[group.section] ?? group.section}
                  </button>
                ) : null,
              )}
            </div>
          </div>
        ) : null}
        {visibleGroups.map((group, index) => (
          <div
            key={group.section ?? `group-${index}`}
            className={cn("flex flex-col gap-0.5", index > 0 && "mt-2")}
          >
            {index > 0 ? <div className="bg-border mx-2 mb-1.5 h-px" aria-hidden="true" /> : null}
            {group.section && !showWorkspaceTabs ? (
              <p
                className={cn(
                  "text-muted-foreground px-3 pt-1 pb-1.5 text-[11px] font-semibold tracking-wider uppercase",
                  collapsed && "md:hidden",
                )}
              >
                {SECTION_LABELS[group.section] ?? group.section}
              </p>
            ) : null}
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const hasChildren = Boolean(item.children && item.children.length > 0);
              const childActive =
                item.children?.some(
                  (child) => child.href !== item.href && activeHref === child.href,
                ) ?? false;
              const active = activeHref === item.href || childActive;
              const open = hasChildren && isMenuOpen(item);
              const badgeValue = item.badge ? badges[item.badge] : undefined;

              return (
                <div key={item.href} className="relative">
                  <div className="relative flex items-center gap-0.5">
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={activeHref === item.href ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      onMouseEnter={
                        collapsed
                          ? (event) => showTooltip(event.currentTarget, item.label)
                          : undefined
                      }
                      onMouseLeave={collapsed ? () => setTooltip(null) : undefined}
                      onFocus={
                        collapsed
                          ? (event) => showTooltip(event.currentTarget, item.label)
                          : undefined
                      }
                      onBlur={collapsed ? () => setTooltip(null) : undefined}
                      className={cn(
                        "relative flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                        collapsed &&
                          "md:w-full md:flex-none md:justify-center md:gap-0 md:px-0 md:py-2.5",
                      )}
                    >
                      {active ? (
                        <span
                          className="bg-primary absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full"
                          aria-hidden="true"
                        />
                      ) : null}
                      <Icon className="size-[18px] shrink-0" />
                      <span className={cn("truncate", collapsed && "md:hidden")}>{item.label}</span>
                      <NavBadge value={badgeValue} collapsed={collapsed} />
                    </Link>
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={() => toggleMenu(item.href, open)}
                        aria-expanded={open}
                        aria-label={`${open ? "Replier" : "Déplier"} ${item.label}`}
                        className={cn(
                          "text-muted-foreground hover:bg-accent hover:text-foreground flex size-7 shrink-0 items-center justify-center rounded-md transition-colors",
                          collapsed && "md:hidden",
                        )}
                      >
                        <ChevronDown
                          className={cn("size-4 transition-transform", open && "rotate-180")}
                        />
                      </button>
                    ) : null}
                  </div>

                  {hasChildren && open ? (
                    <div
                      className={cn(
                        "border-border mt-0.5 ml-5 grid gap-0.5 border-l pl-2.5",
                        collapsed && "md:hidden",
                      )}
                    >
                      {item.children?.map((child) => {
                        const childIsActive = child.href !== item.href && activeHref === child.href;
                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            onClick={onNavigate}
                            aria-current={childIsActive ? "page" : undefined}
                            className={cn(
                              "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                              childIsActive
                                ? "bg-primary/10 text-primary font-medium"
                                : "text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                          >
                            <span className="truncate">{child.label}</span>
                            <NavBadge
                              value={child.badge ? badges[child.badge] : undefined}
                              collapsed={false}
                            />
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      {collapsed && tooltip
        ? createPortal(
            <div
              role="tooltip"
              style={{ top: tooltip.top, left: tooltip.left }}
              className="bg-popover text-popover-foreground pointer-events-none fixed z-[70] -translate-y-1/2 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shadow-md"
            >
              {tooltip.label}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
