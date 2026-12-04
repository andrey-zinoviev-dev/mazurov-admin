"use client";

import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./drawer.module.css";

type DrawerProps = {
  children: ReactNode;
  open: boolean;
  close: () => void;
  title: string;
  mobileFullScreen?: boolean;
  closeDisabled?: boolean;
};

export default function Drawer({
  children, open, close, title, mobileFullScreen = false, closeDisabled = false,
}: DrawerProps) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dismiss = useEffectEvent(() => {
    if (!closeDisabled) close();
  });

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
      if (event.key === "Tab") {
        const controls = panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        );
        if (!controls?.length) {
          event.preventDefault();
          panelRef.current?.focus();
          return;
        }
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    if (!panelRef.current?.contains(document.activeElement)) {
      const firstField = panelRef.current?.querySelector<HTMLElement>(
        'input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled)',
      );
      const initialFocus = firstField ?? panelRef.current?.querySelector<HTMLElement>("button:not(:disabled)");
      initialFocus?.focus({ preventScroll: true });
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || !mobileFullScreen) return;
    const viewport = window.visualViewport;

    function updateViewport() {
      rootRef.current?.style.setProperty("--drawer-viewport-height", `${viewport?.height ?? window.innerHeight}px`);
      rootRef.current?.style.setProperty("--drawer-viewport-top", `${viewport?.offsetTop ?? 0}px`);
      if (bodyRef.current && bodyRef.current.contains(document.activeElement)) {
        bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
      }
    }

    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    return () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
    };
  }, [open, mobileFullScreen]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div ref={rootRef} className={`${styles.root}${mobileFullScreen ? ` ${styles.mobileFullScreen}` : ""}`}>
      <button
        type="button"
        className={styles.backdrop}
        aria-label="Закрыть"
        tabIndex={-1}
        disabled={closeDisabled}
        onClick={close}
      />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} disabled={closeDisabled} onClick={close}>
            Закрыть
          </button>
        </div>
        <div ref={bodyRef} className={styles.body}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
