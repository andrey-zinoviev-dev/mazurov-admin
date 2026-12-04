import type { InventarizationStatus } from "@/generated/client";
import type { StatusView } from "@/lib/status";

export type InventarizationStatusView = StatusView & {
  actionLabel: string;
};

export function getInventarizationStatusView(
  status: InventarizationStatus,
): InventarizationStatusView {
  if (status === "completed") {
    return {
      label: "Завершена",
      tone: "done",
      actionLabel: "Открыть →",
    };
  }

  return {
    label: "В процессе",
    tone: "pending",
    actionLabel: "Продолжить →",
  };
}

/** «25 ноября 2026» — дата проверки без сдвига часового пояса. */
export function formatInventarizationDate(
  date: Date | null | undefined,
): string {
  if (!date) return "—";
  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** «014» для подписи «инвентаризация № 014». */
export function formatInventarizationNumber(
  id: { toString(): string } | number | bigint,
): string {
  return id.toString().padStart(3, "0");
}

export function formatInventarizationProgressPercent(
  checked: number,
  total: number,
): string {
  if (total <= 0) return "0%";
  return `${Math.round((checked / total) * 100)}%`;
}

export function formatInventarizationQty(
  actualQty: number | null | undefined,
): string {
  if (actualQty == null) return "—";
  return String(actualQty);
}

/** Фильтр позиций внутри текущего root. */
export type InventarizationItemView = "all" | "unchecked" | "remarks";

export const INVENTARIZATION_ITEM_VIEWS: {
  id: InventarizationItemView;
  label: string;
}[] = [
  { id: "all", label: "Все" },
  { id: "unchecked", label: "Непроверенные" },
  { id: "remarks", label: "С замечаниями" },
];

export function parseInventarizationItemView(
  raw: string | string[] | undefined,
): InventarizationItemView {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "unchecked" || value === "remarks") return value;
  return "all";
}

export function getInventarizationItemViewLabel(
  view: InventarizationItemView,
): string {
  return (
    INVENTARIZATION_ITEM_VIEWS.find((item) => item.id === view)?.label ?? "Все"
  );
}
