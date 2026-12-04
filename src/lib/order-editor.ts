import { parseOrderDatesField, type OrderStatusCode } from "@/lib/order-display";

export const ORDER_DELIVERY_OPTIONS = [
  { code: "pickup", label: "Самовывоз" },
  { code: "delivery", label: "Доставка" },
] as const;

function toOrderDeliveryDraft(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  const key = raw.toLowerCase();
  if (["pickup", "self", "самовывоз"].includes(key)) return "pickup";
  if (["delivery", "доставка"].includes(key)) return "delivery";
  return raw;
}

export type EditableOrderValues = {
  clientName: string | null;
  phone: string | null;
  email: string | null;
  deliveryMethod: string | null;
  createdDate: string;
  dates: string | null;
  days: number;
  total: string;
  statusCode: OrderStatusCode;
};

export type OrderDetailsPatch = {
  clientName?: string;
  phone?: string;
  email?: string;
  deliveryMethod?: string;
  createdDate?: string;
  startDate?: string;
  endDate?: string;
  days?: number;
  total?: string;
  statusCode?: OrderStatusCode;
};

export type OrderDetailsDraft = {
  clientName: string;
  phone: string;
  email: string;
  deliveryMethod: string;
  createdDate: string;
  startDate: string;
  endDate: string;
  days: string;
  statusCode: OrderStatusCode;
};

export function toOrderDetailsDraft(order: EditableOrderValues): OrderDetailsDraft {
  const parsed = parseOrderDatesField(order.dates);
  const dates = parsed && getOrderRentalDays(parsed.start, parsed.end) !== null ? parsed : null;
  return {
    clientName: order.clientName ?? "",
    phone: order.phone ?? "",
    email: order.email ?? "",
    deliveryMethod: toOrderDeliveryDraft(order.deliveryMethod),
    createdDate: order.createdDate,
    startDate: dates?.start ?? "",
    endDate: dates?.end ?? "",
    days: String(order.days),
    statusCode: order.statusCode,
  };
}

export function rebaseOrderDetailsDraft(
  previous: EditableOrderValues,
  draft: OrderDetailsDraft,
  saved: EditableOrderValues,
): OrderDetailsDraft {
  const before = toOrderDetailsDraft(previous);
  const next = toOrderDetailsDraft(saved);
  const startDate = draft.startDate !== before.startDate ? draft.startDate : next.startDate;
  const endDate = draft.endDate !== before.endDate ? draft.endDate : next.endDate;
  const datesChanged = draft.startDate !== before.startDate || draft.endDate !== before.endDate;
  const rentalDays = datesChanged ? getOrderRentalDays(startDate, endDate) : null;
  return {
    clientName: draft.clientName !== before.clientName ? draft.clientName : next.clientName,
    phone: draft.phone !== before.phone ? draft.phone : next.phone,
    email: draft.email !== before.email ? draft.email : next.email,
    deliveryMethod: draft.deliveryMethod !== before.deliveryMethod ? draft.deliveryMethod : next.deliveryMethod,
    createdDate: draft.createdDate !== before.createdDate ? draft.createdDate : next.createdDate,
    startDate,
    endDate,
    days: rentalDays !== null ? String(rentalDays) : draft.days !== before.days ? draft.days : next.days,
    statusCode: draft.statusCode !== before.statusCode ? draft.statusCode : next.statusCode,
  };
}

export function parseOrderDateInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date
    : null;
}

export function getOrderRentalDays(startDate: string, endDate: string): number | null {
  const start = parseOrderDateInput(startDate);
  const end = parseOrderDateInput(endDate);
  if (!start || !end || end < start) return null;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function formatOrderDatesInput(startDate: string, endDate: string): string {
  const format = (value: string) => value.split("-").reverse().join(".");
  return `${format(startDate)} - ${format(endDate)}`;
}
