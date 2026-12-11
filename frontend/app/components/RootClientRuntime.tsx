'use client';

import { useEffect } from 'react';
import { shouldCompactDockForKeyboard } from '../lib/viewport-obstruction';
import { recoverPublicSession } from '../lib/api';
import { hapticFeedback } from '../lib/haptics';

function useVisibleViewportHeight() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let readFrame = 0;
    let focusFrame = 0;
    let normalHeight = viewport?.height ?? window.innerHeight;
    let lastWidth = window.innerWidth;

    const isTextEntry = (element: Element | null) =>
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement ||
      (element instanceof HTMLInputElement &&
        !['checkbox', 'radio', 'range', 'hidden', 'button', 'submit', 'reset', 'file'].includes(element.type)) ||
      (element instanceof HTMLElement && element.isContentEditable);

    const setDimension = (name: string, value: number) => {
      if (!Number.isFinite(value)) return;
      const next = Math.round(value) + 'px';
      if (root.style.getPropertyValue(name) !== next) root.style.setProperty(name, next);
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
        root.classList.remove('nexi-keyboard-obstructed');
        for (const name of ['--nexi-visible-viewport-height', '--nexi-visible-viewport-width',
          '--nexi-visible-viewport-top', '--nexi-visible-viewport-left']) root.style.removeProperty(name);
        return;
      }

      const focused = isTextEntry(document.activeElement);
      if (window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth;
        normalHeight = visibleHeight;
      }
      const obstruction = shouldCompactDockForKeyboard(focused, normalHeight, {
        visibleHeight, layoutHeight: window.innerHeight, offsetTop, scale,
      });
      root.classList.toggle('nexi-keyboard-obstructed', obstruction);
      if (!focused) normalHeight = visibleHeight;

      setDimension('--nexi-visible-viewport-height', visibleHeight);
      setDimension('--nexi-visible-viewport-width', visibleWidth);
      setDimension('--nexi-visible-viewport-top', offsetTop);
      setDimension('--nexi-visible-viewport-left', offsetLeft);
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
    document.addEventListener('focusin', scheduleRead);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      viewport?.removeEventListener('resize', scheduleRead);
      viewport?.removeEventListener('scroll', scheduleRead);
      window.removeEventListener('resize', scheduleRead);
      document.removeEventListener('focusin', scheduleRead);
      document.removeEventListener('focusout', onFocusOut);
      if (readFrame) cancelAnimationFrame(readFrame);
      if (focusFrame) cancelAnimationFrame(focusFrame);
      root.classList.remove('nexi-keyboard-obstructed');
      for (const name of ['--nexi-visible-viewport-height', '--nexi-visible-viewport-width',
        '--nexi-visible-viewport-top', '--nexi-visible-viewport-left']) root.style.removeProperty(name);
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
  tabs[nextIndex].click();
}

function useTabKeyboardNavigation() {
  useEffect(() => {
    const onTabKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role="tab"]') : null;
      if (target) moveTabOnKey(event, target);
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
      const selector = 'button:not(:disabled),a[href],[role="tab"],[role="button"],.nexi-interactive';
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;
      if (!target || target.matches('[aria-disabled="true"]')) return;
      hapticFeedback('selection');
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return null;
}
