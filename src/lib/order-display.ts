import type { StatusView } from "@/lib/status";

export type OrderStatusView = StatusView;

export const ORDER_STATUSES = {
  PENDING: { label: "Ожидает оплаты", tone: "pending" },
  CONFIRMED: { label: "Подтвержден", tone: "pending" },
  IN_PROGRESS: { label: "Выдан", tone: "pending" },
  COMPLETED: { label: "Выполнен", tone: "done" },
  CANCELLED: { label: "Отменен", tone: "cancelled" },
} as const satisfies Record<string, StatusView>;

export type OrderStatusCode = keyof typeof ORDER_STATUSES;

/** Канонические статусы заказа для select / записи. */
export const ORDER_STATUS_OPTIONS = (
  Object.keys(ORDER_STATUSES) as OrderStatusCode[]
).map((code) => ({
  code,
  label: ORDER_STATUSES[code].label,
}));

const ORDER_STATUS_CODES = new Set<string>(Object.keys(ORDER_STATUSES));

const STATUS_ALIASES: Record<string, OrderStatusCode> = {
  CANCELED: "CANCELLED",
  REJECTED: "CANCELLED",
};

/** Код для select / записи: алиасы отмены → `CANCELLED`, неизвестное → `PENDING`. */
export function resolveOrderStatusCode(
  statusCode: string | null | undefined,
): OrderStatusCode {
  const code = (statusCode ?? "").trim().toUpperCase();
  if (ORDER_STATUS_CODES.has(code)) {
    return code as OrderStatusCode;
  }
  return STATUS_ALIASES[code] ?? "PENDING";
}

export function isOrderStatusCode(value: string): value is OrderStatusCode {
  return ORDER_STATUS_CODES.has(value);
}

/** UI-статус по `status_code`. */
export function getOrderStatusView(
  statusCode: string | null | undefined,
): OrderStatusView {
  return ORDER_STATUSES[resolveOrderStatusCode(statusCode)];
}

type ListPreview<T> = {
  visible: T[];
  hiddenCount: number;
  total: number;
};

export function formatOrderDate(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatMoney(
  value: { toString(): string } | number | string,
): string {
  const num = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 0,
  }).format(num);
}

/** 1 день / 2 дня / 5 дней */
export function formatDayCount(days: number | null | undefined): string {
  const n = days ?? 1;
  const mod10 = n % 10;
  const mod100 = n % 100;
  let word = "дней";
  if (mod100 < 11 || mod100 > 14) {
    if (mod10 === 1) word = "день";
    else if (mod10 >= 2 && mod10 <= 4) word = "дня";
  }
  return `${n} ${word}`;
}

export function formatRentalPeriod(
  days: number | null | undefined,
  dates: string | null | undefined,
): string {
  const period = formatDayCount(days);
  const range = (dates ?? "").trim();
  if (!range) return period;
  return `${period} (${range})`;
}

/** `01.04.2026 - 03.04.2026` → `{ start: "2026-04-01", end: "2026-04-03" }` */
export function parseOrderDatesField(
  dates: string | null | undefined,
): { start: string; end: string } | null {
  if (!dates) return null;
  const match = dates
    .trim()
    .match(/^(\d{2})\.(\d{2})\.(\d{4})\s*-\s*(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;
  const [, sd, sm, sy, ed, em, ey] = match;
  return { start: `${sy}-${sm}-${sd}`, end: `${ey}-${em}-${ed}` };
}

export function formatItemsInOrderPreview<T>(
  items: T[],
  limit = 3,
): ListPreview<T> {
  const visibleItems = items.slice(0, limit);
  const hiddenCount = Math.max(0, items.length - visibleItems.length);
  return {
    visible: visibleItems,
    hiddenCount: hiddenCount,
    total: items.length,
  };
}
