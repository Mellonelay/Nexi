'use client';

import { useEffect } from 'react';
import { shouldCompactDockForKeyboard, visibleDockClearance } from '../lib/viewport-obstruction';
import { recoverPublicSession } from '../lib/api';
import { hapticFeedback } from '../lib/haptics';

function useVisibleViewportHeight() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let readFrame = 0;
    let focusFrame = 0;
    let normalHeight = 0;
    let normalWidth = 0;
    let lastDockHeight = 0;

    const isTextEntry = (element: Element | null) =>
      element instanceof HTMLTextAreaElement ||
      (element instanceof HTMLInputElement &&
        !['checkbox', 'radio', 'range', 'hidden', 'button', 'submit', 'reset', 'file'].includes(element.type)) ||
      (element instanceof HTMLElement && element.isContentEditable);

    const setDimension = (name: string, value: number) => {
      if (!Number.isFinite(value)) return;
      const next = Math.round(value) + 'px';
      if (root.style.getPropertyValue(name) !== next) root.style.setProperty(name, next);
    };

    const compactHeightClasses = [500, 650, 700] as const;
    const setCompactHeight = (height: number) => {
      for (const limit of compactHeightClasses) root.classList.toggle('nexi-visible-le-' + limit, height <= limit);
    };

    const readViewport = () => {
      readFrame = 0;
      const visibleHeight = viewport?.height ?? window.innerHeight;
      const visibleWidth = viewport?.width ?? window.innerWidth;
      const offsetTop = viewport?.offsetTop ?? 0;
      const offsetLeft = viewport?.offsetLeft ?? 0;
      const scale = viewport?.scale ?? 1;
      if (![visibleHeight, visibleWidth, offsetTop, offsetLeft, scale].every(Number.isFinite) ||
        visibleHeight <= 0 || visibleWidth <= 0) return;

      if (scale > 1.01 || scale < 0.99) {
        setCompactHeight(window.innerHeight);
        root.classList.remove('nexi-keyboard-obstructed', 'nexi-flow-fallback', 'nexi-short-main');
        for (const name of ['--nexi-visible-viewport-height', '--nexi-visible-viewport-width',
          '--nexi-visible-viewport-top', '--nexi-visible-viewport-left', '--nexi-measured-overlay-clearance']) root.style.removeProperty(name);
        return;
      }

      setCompactHeight(visibleHeight);
      const focused = isTextEntry(document.activeElement);
      const layoutWidth = window.innerWidth;
      if (!focused) {
        normalWidth = layoutWidth;
        normalHeight = visibleHeight;
      }
      const knownBaseline = normalWidth === layoutWidth && normalHeight > 0;
      const dock = document.querySelector<HTMLElement>('.nexi-mobile-dock-wrap');
      const mobileDock = layoutWidth < 1024 && dock !== null;
      const measuredDock = dock?.getBoundingClientRect().height ?? 0;
      // Hidden dock measurements are zero; keep the last actual mobile height.
      if (mobileDock && measuredDock > 0) lastDockHeight = measuredDock;
      const obstruction = mobileDock && shouldCompactDockForKeyboard(focused,
        knownBaseline ? normalHeight : visibleHeight, {
          visibleHeight, layoutHeight: window.innerHeight, offsetTop, scale,
          dockHeight: lastDockHeight,
        });
      // A new width while editing can resize both viewports. Without a normal
      // baseline we cannot infer keyboard closure; retain scroll access to the dock.
      const unresolvedGeometry = mobileDock && focused && !knownBaseline && !obstruction;
      root.classList.toggle('nexi-keyboard-obstructed', obstruction);
      const style = getComputedStyle(root);
      const topInset = parseFloat(style.getPropertyValue('--nexi-safe-top')) || 0;
      const safeBottom = parseFloat(style.getPropertyValue('--nexi-safe-bottom')) || 0;
      // The visible dock already includes its safe area. When hidden, the
      // shell owns that inset instead. Keep the scrolled header in normal flow.
      const bottomReservation = !mobileDock ? 0 :
        obstruction ? safeBottom : (lastDockHeight || safeBottom);
      const usableMain = Math.min(visibleHeight, window.innerHeight) - topInset - bottomReservation;
      const task = document.activeElement;
      const taskHeight = focused && task instanceof HTMLElement ? task.getBoundingClientRect().height : 0;
      const nextFlow = unresolvedGeometry || usableMain < 160 || taskHeight > usableMain;
      const previousFlow = root.classList.contains('nexi-flow-fallback');
      const main = document.getElementById('nexi-primary-scroll');
      const previousScroll = previousFlow ? window.scrollY : main?.scrollTop ?? 0;
      root.classList.toggle('nexi-flow-fallback', nextFlow);
      if (previousFlow !== nextFlow && main) {
        if (nextFlow) window.scrollTo({ top: previousScroll, behavior: 'instant' });
        else { main.scrollTop = previousScroll; window.scrollTo({ top: 0, behavior: 'instant' }); }
      }
      root.classList.toggle('nexi-short-main', usableMain < 240);

      setDimension('--nexi-visible-viewport-height', visibleHeight);
      setDimension('--nexi-visible-viewport-width', visibleWidth);
      setDimension('--nexi-visible-viewport-top', offsetTop);
      setDimension('--nexi-visible-viewport-left', offsetLeft);
      setDimension('--nexi-measured-overlay-clearance', visibleDockClearance(
        offsetTop, visibleHeight, safeBottom,
        (obstruction && !nextFlow) || !mobileDock ? null : dock?.getBoundingClientRect(),
      ));
    };

    const scheduleRead = () => {
      if (!readFrame) readFrame = window.requestAnimationFrame(readViewport);
    };
    const onFocusOut = () => {
      if (focusFrame) cancelAnimationFrame(focusFrame);
      // Read the next focused field rather than assuming focusout means keyboard closed.
      focusFrame = window.requestAnimationFrame(() => {
        focusFrame = 0;
        scheduleRead();
      });
    };

    scheduleRead();
    viewport?.addEventListener('resize', scheduleRead);
    viewport?.addEventListener('scroll', scheduleRead);
    window.addEventListener('resize', scheduleRead);
    window.addEventListener('scroll', scheduleRead, { passive: true });
    window.addEventListener('nexi:dock-measured', scheduleRead);
    document.addEventListener('focusin', scheduleRead);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      viewport?.removeEventListener('resize', scheduleRead);
      viewport?.removeEventListener('scroll', scheduleRead);
      window.removeEventListener('resize', scheduleRead);
      window.removeEventListener('scroll', scheduleRead);
      window.removeEventListener('nexi:dock-measured', scheduleRead);
      document.removeEventListener('focusin', scheduleRead);
      document.removeEventListener('focusout', onFocusOut);
      if (readFrame) cancelAnimationFrame(readFrame);
      if (focusFrame) cancelAnimationFrame(focusFrame);
      for (const limit of compactHeightClasses) root.classList.remove('nexi-visible-le-' + limit);
      root.classList.remove('nexi-keyboard-obstructed', 'nexi-flow-fallback', 'nexi-short-main');
      for (const name of ['--nexi-visible-viewport-height', '--nexi-visible-viewport-width',
        '--nexi-visible-viewport-top', '--nexi-visible-viewport-left', '--nexi-measured-overlay-clearance']) root.style.removeProperty(name);
    };
  }, []);
}

function tabIndexesForKey(currentIndex: number, count: number, vertical: boolean) {
  const forwardKey = vertical ? 'ArrowDown' : 'ArrowRight';
  const backwardKey = vertical ? 'ArrowUp' : 'ArrowLeft';
  return new Map<string, number>([
    ['Home', 0],
    ['End', count - 1],
    [forwardKey, (currentIndex + 1) % count],
    [backwardKey, (currentIndex - 1 + count) % count],
  ]);
}

function nextTabIndex(key: string, currentIndex: number, count: number, vertical: boolean) {
  if (count < 2 || currentIndex < 0) return null;
  return tabIndexesForKey(currentIndex, count, vertical).get(key) ?? null;
}

function moveTabOnKey(event: KeyboardEvent, target: HTMLElement) {
  const list = target.closest<HTMLElement>('[role="tablist"]');
  if (!list) return;
  const tabs = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]:not([aria-disabled="true"])'));
  const currentIndex = tabs.indexOf(target);
  const nextIndex = nextTabIndex(event.key, currentIndex, tabs.length, list.getAttribute('aria-orientation') === 'vertical');
  if (nextIndex === null) return;

  event.preventDefault();
  tabs.forEach((tab, index) => { tab.tabIndex = index === nextIndex ? 0 : -1; });
  tabs[nextIndex].focus();
  if (nextIndex !== currentIndex && event.isTrusted) hapticFeedback('selection');
  tabs[nextIndex].click();
}

function useTabKeyboardNavigation() {
  useEffect(() => {
    const onTabKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role="tab"]') : null;
      if (target && !event.defaultPrevented) moveTabOnKey(event, target);
    };
    document.addEventListener('keydown', onTabKeyDown);
    return () => document.removeEventListener('keydown', onTabKeyDown);
  }, []);
}

export default function RootClientRuntime() {
  useVisibleViewportHeight();
  useTabKeyboardNavigation();

  useEffect(() => {
    void recoverPublicSession();
  }, []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!event.isTrusted || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-haptic="selection"],[role="tab"]') : null;
      if (!target || target.matches(':disabled,[aria-disabled="true"],[aria-current="page"],[aria-selected="true"],[aria-pressed="true"]')) return;
      hapticFeedback('selection');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return null;
}
