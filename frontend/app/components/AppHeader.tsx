"use client";

import { Bell, Languages } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { setDataAttributePresence } from "../lib/data-attribute-presence";
import { useLocale } from "../state/LocaleProvider";
import { localeLabel } from "../state/locale";
import WalletConnectControl from "./WalletConnectControl";
import NavigationDrawer from "./NavigationDrawer";
import AssetIcon from "./AssetIcon";
import { NexiWordmark } from "../dashboard/components/QuotesHubVisuals";
import { NotificationsPanel } from "./NotificationsPanel";

export default function AppHeader() {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const { locale, setLocale, languages, t } = useLocale();
  const brandRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = brandRef.current;
    const mark = host?.querySelector<HTMLElement>(".nexi-adaptive-brand > span");
    const icon = mark?.firstElementChild;
    const label = mark?.lastElementChild;
    if (!host || !mark || !icon || !label) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const gap = parseFloat(getComputedStyle(mark).columnGap) || 0;
      const required = icon.getBoundingClientRect().width + label.getBoundingClientRect().width + gap + 8;
      setDataAttributePresence(host, "data-brand-compact", host.clientWidth + 1 < required);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    observer?.observe(host);
    observer?.observe(label);
    measure();
    window.addEventListener("resize", schedule);
    return () => { observer?.disconnect(); window.removeEventListener("resize", schedule); cancelAnimationFrame(frame); };
  }, []);
  return (
    <header className="nexi-app-header nexi-safe-area-header nexi-topbar relative z-40 flex h-auto min-h-14 w-full max-w-full min-w-0 flex-wrap items-center gap-[8px] border-b border-violet-300/15 md:min-h-16">
      <div ref={brandRef} className="nexi-header-brand min-w-11 flex-1 lg:hidden">
        <NavigationDrawer
          triggerContent={
            <span className="nexi-adaptive-brand">
              <NexiWordmark compact />
            </span>
          }
        />
      </div>
      <div className="hidden min-w-0 flex-1 lg:block" aria-hidden="true" />
      <div className="nexi-header-tools ml-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-[6px] md:gap-2">
        <span
          aria-label="Ethereum network"
          title="Ethereum network"
          className="nexi-header-icon hidden h-[40px] w-[40px] shrink-0 sm:flex"
        >
          <AssetIcon
            item={{
              assetId: "ETH",
              symbol: "ETH",
              displaySymbol: "ETH",
              name: "Ethereum",
            }}
          />
        </span>
        <WalletConnectControl compact />
        <label
          className="nexi-header-icon relative h-[44px] w-[44px] shrink-0 cursor-pointer focus-within:ring-2 focus-within:ring-[#A995FF] focus-within:ring-offset-2 focus-within:ring-offset-[#08060D]"
          title={t("languageSelection")}
        >
          <Languages className="h-6 w-6" aria-hidden="true" />
          <span className="sr-only">{t("languageSelection")}</span>
          <select
            aria-label={t("languageSelection")}
            value={locale}
            onChange={(event) => setLocale(event.target.value as typeof locale)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {languages.map((item) => (
              <option key={item.code} value={item.code}>
                {localeLabel(item.code)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          aria-label={
            unreadCount !== null && unreadCount > 0
              ? t("notifications") + ", " + unreadCount + " unread"
              : t("notifications")
          }
          aria-controls="nexi-notifications-panel"
          aria-expanded={notificationsOpen}
          onClick={() => setNotificationsOpen((open) => !open)}
          className="nexi-header-icon relative h-[44px] w-[44px] shrink-0"
        >
          <Bell className="h-6 w-6" aria-hidden="true" />
          {unreadCount !== null && unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute right-0 top-0 min-w-4 rounded-full bg-[#6d41ff] px-1 text-center text-[10px] font-bold leading-4 text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </div>
      <NotificationsPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        onUnreadCountChange={setUnreadCount}
      />
    </header>
  );
}
