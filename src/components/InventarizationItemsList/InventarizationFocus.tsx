"use client";

import { useEffect } from "react";
import styles from "./inventarization-items-list.module.css";

type InventarizationFocusProps = {
  focusItemId?: string;
};

export default function InventarizationFocus({
  focusItemId,
}: InventarizationFocusProps) {
  useEffect(() => {
    if (!focusItemId) return;

    const element = document.getElementById(`inv-item-${focusItemId}`);
    if (!element) return;

    element.scrollIntoView({ behavior: "smooth", block: "center" });
    element.classList.add(styles.focused);

    const url = new URL(window.location.href);
    url.searchParams.delete("focus");
    const next = `${url.pathname}${url.search}`;
    window.history.replaceState(null, "", next);

    const timer = window.setTimeout(() => {
      element.classList.remove(styles.focused);
    }, 2200);

    return () => {
      window.clearTimeout(timer);
      element.classList.remove(styles.focused);
    };
  }, [focusItemId]);

  return null;
}
