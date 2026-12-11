"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { BarChart3, Coins, Home, LineChart, Wallet } from "lucide-react";
import { useLocale } from "../state/LocaleProvider";
import type { LocaleCode } from "../state/locale";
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

export default function BottomNav() {
  const pathname = usePathname();
  const dockRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    const root = document.documentElement;
    const measure = () => {
      const rect = dock.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) return;
      const grid = dock.querySelector<HTMLElement>('.nexi-bottom-nav');
      if (grid) {
        const budget = Math.max(0, grid.clientWidth - parseFloat(getComputedStyle(grid).paddingLeft) - parseFloat(getComputedStyle(grid).paddingRight)) / 5;
        const required = Math.max(44, ...Array.from(grid.querySelectorAll<HTMLElement>('[data-dock-label]')).map(label => Math.ceil(label.scrollWidth) + 4));
        grid.style.setProperty('--nexi-dock-cell-min', required + 'px');
        grid.toggleAttribute('data-label-fallback', required > budget + 1);
      }
      const height = String(Math.ceil(dock.getBoundingClientRect().height)) + "px";
      if (root.style.getPropertyValue("--nexi-dock-rendered-height") !== height) {
        root.style.setProperty("--nexi-dock-rendered-height", height);
        window.dispatchEvent(new Event('nexi:dock-measured'));
      }
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(dock);
    dock.querySelectorAll<HTMLElement>('[data-dock-label]').forEach(label => observer?.observe(label));
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      root.style.removeProperty("--nexi-dock-rendered-height");
    };
  }, []);
  const authenticated = hasAuthSession();
  const { locale, t } = useLocale();
  const configuredTargets = usePublicNavigation("bottom", navTargets);
  const configuredItems = configuredTargets.flatMap((target) =>
    navItems.filter((item) => item.href === target.target).map((item) => ({ ...item, ...target })),
  );

  return (
    <nav
      ref={dockRef}
      aria-label={t("primary")}
      className="nexi-mobile-dock-wrap relative z-50 shrink-0 px-3 pb-[calc(4px+env(safe-area-inset-bottom))] pt-1 lg:hidden"
    >
      <div className="nexi-bottom-nav mx-auto grid min-h-[60px] max-w-[420px] grid-cols-5 items-center rounded-[18px] border px-1">
        {configuredItems.map((item) => {
          const Icon = item.icon;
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
              aria-label={disabled ? `${item.label ?? t(item.key as Parameters<typeof t>[0])} — ${item.unavailableMessage}` : item.label ?? t(item.key as Parameters<typeof t>[0])}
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
              <span data-dock-label className="relative w-max max-w-none whitespace-nowrap text-center leading-[14px]">
                {compactNavLabels[locale][item.key as keyof typeof compactNavLabels.en]}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
