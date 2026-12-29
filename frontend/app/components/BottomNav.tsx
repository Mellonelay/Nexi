"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { BarChart3, Coins, Home, LineChart, Wallet } from "lucide-react";
import { setDataAttributePresence } from "../lib/data-attribute-presence";
import { useLocale } from "../state/LocaleProvider";
import type { LocaleCode } from "../state/locale";
import { messageFor, type UiMessageKey } from "../state/messages";
import { usePublicNavigation } from "../state/public-navigation";
import { hasAuthSession } from "../lib/auth-session";

const navItems = [
  { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: Home },
  {
    key: "spot",
    label: "Spot/Margin",
    href: "/dashboard/spot",
    icon: LineChart,
  },
  {
    key: "options",
    label: "Options",
    href: "/dashboard/binary",
    icon: BarChart3,
  },
  { key: "wallet", label: "Wallet", href: "/dashboard/wallet", icon: Wallet },
  { key: "earn", label: "Earn", href: "/dashboard/mining", icon: Coins },
];
// Compact visible labels preserve complete localized accessible names.
const compactNavLabels: Record<LocaleCode, Record<"dashboard" | "spot" | "options" | "wallet" | "earn", string>> = {
  en: { dashboard: "Home", spot: "Spot", options: "Options", wallet: "Wallet", earn: "Earn" },
  "zh-CN": { dashboard: "仪表盘", spot: "现货", options: "期权", wallet: "钱包", earn: "赚取" },
  ko: { dashboard: "대시보드", spot: "현물", options: "옵션", wallet: "지갑", earn: "수익" },
  ru: { dashboard: "Обзор", spot: "Спот", options: "Опционы", wallet: "Кошелёк", earn: "Доход" },
  es: { dashboard: "Panel", spot: "Spot", options: "Opciones", wallet: "Billetera", earn: "Ganar" },
  ms: { dashboard: "Utama", spot: "Spot", options: "Opsyen", wallet: "Dompet", earn: "Dapatkan" },
};
const navTargets = navItems.map((item) => item.href);

function measureDockLabels(grid: HTMLElement, dockWidth: number) {
  const style = getComputedStyle(grid);
  const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const available = Math.max(0, grid.clientWidth - padding);
  const budget = available / 5;
  const requiredFor = (selector: string) => Math.max(44, ...Array.from(grid.querySelectorAll<HTMLElement>(selector)).map(label => Math.ceil(label.getBoundingClientRect().width) + 4));
  const fullWidth = requiredFor('[data-dock-full]');
  const compactWidth = requiredFor('[data-dock-compact]');
  const fullFits = dockWidth >= 360 && fullWidth <= budget + 1;
  const required = fullFits ? fullWidth : compactWidth;
  const minimum = required + 'px';
  if (grid.style.getPropertyValue('--nexi-dock-cell-min') !== minimum) grid.style.setProperty('--nexi-dock-cell-min', minimum);
  setDataAttributePresence(grid, 'data-full-labels-fit', fullFits);
  setDataAttributePresence(grid, 'data-label-fallback', required > budget + 1);
  setDataAttributePresence(grid, 'data-label-overflow', required > available + 1);
}

export default function BottomNav() {
  const pathname = usePathname();
  const dockRef = useRef<HTMLElement>(null);
  const authenticated = hasAuthSession();
  const { locale, t } = useLocale();
  const configuredTargets = usePublicNavigation("bottom", navTargets);
  const configuredItems = configuredTargets.flatMap((target) =>
    navItems.filter((item) => item.href === target.target).map((item) => ({ ...item, ...target })),
  );
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    const root = document.documentElement;
    const grid = dock.querySelector<HTMLElement>('.nexi-bottom-nav');
    if (!grid) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const rect = dock.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) return;
      measureDockLabels(grid, dock.clientWidth);
      const height = String(Math.ceil(dock.getBoundingClientRect().height)) + "px";
      if (root.style.getPropertyValue("--nexi-dock-rendered-height") !== height) {
        root.style.setProperty("--nexi-dock-rendered-height", height);
        window.dispatchEvent(new Event('nexi:dock-measured'));
      }
    };
    const scheduleMeasure = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    scheduleMeasure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleMeasure) : null;
    observer?.observe(dock);
    dock.querySelectorAll<HTMLElement>('[data-dock-full],[data-dock-compact]').forEach(label => observer?.observe(label));
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      if (frame) cancelAnimationFrame(frame);
      root.style.removeProperty("--nexi-dock-rendered-height");
    };
  }, [locale, t, configuredTargets]);


  return (
    <nav
      ref={dockRef}
      aria-label={t("primary")}
      className="nexi-mobile-dock-wrap relative z-50 shrink-0 px-3 pb-[calc(4px+env(safe-area-inset-bottom))] pt-1 lg:hidden"
    >
      <div className="nexi-bottom-nav mx-auto grid min-h-[60px] max-w-[420px] grid-cols-5 items-stretch rounded-[18px] border px-1">
        {configuredItems.map((item) => {
          const Icon = item.icon;
          const messageKey = item.key as UiMessageKey;
          const fullLabel = t(messageKey);
          // A server translation override is authoritative, not a string to
          // silently replace with a hardcoded local abbreviation.
          const compactLabel = fullLabel === messageFor(locale, messageKey)
            ? compactNavLabels[locale][item.key as keyof typeof compactNavLabels.en]
            : fullLabel;
          const disabled =
            item.state === "maintenance" ||
            item.state === "hidden" ||
            (item.state === "authenticated" && !authenticated);
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-disabled={disabled || undefined}
              aria-current={active ? "page" : undefined}
              data-haptic="selection"
              aria-label={disabled && item.unavailableMessage ? `${fullLabel} — ${item.unavailableMessage}` : fullLabel}
              title={disabled ? item.unavailableMessage : undefined}
              onClick={(event) => {
                if (disabled) event.preventDefault();
              }}
              className={`nexi-interactive relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[12px] px-0.5 text-[11px] leading-4 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexi-focus)] ${disabled ? "cursor-not-allowed opacity-55" : ""} ${active ? "text-violet-300" : "text-[var(--nexi-text-secondary)] hover:bg-white/[0.03] hover:text-white"}`}
            >
              {active && (
                <span
                  className="absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-[var(--nexi-cal-violet-bright)] shadow-[0_0_12px_rgba(124,58,237,.72)]"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`relative h-[22px] w-[22px] ${active ? "text-violet-300 drop-shadow-[0_0_7px_rgba(115,83,221,.6)]" : ""}`}
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <span data-dock-label aria-hidden="true" className="relative block max-w-full overflow-hidden text-center leading-[14px]">
                <span data-dock-full className="block w-max whitespace-nowrap">{fullLabel}</span>
                <span data-dock-compact className="block w-min whitespace-normal">{compactLabel}</span>
                <span data-dock-compact-label className="block max-w-full whitespace-normal">{compactLabel}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
