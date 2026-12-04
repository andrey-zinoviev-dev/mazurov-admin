"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import {
  isOrderStatusCode,
  parseOrderDatesField,
  resolveOrderStatusCode,
  type OrderStatusCode,
} from "@/lib/order-display";
import {
  formatOrderDatesInput,
  getOrderRentalDays,
  parseOrderDateInput,
  type EditableOrderValues,
} from "@/lib/order-editor";
import { prisma } from "@/lib/prisma";

export type SaveOrderState = {
  error?: string;
  ok?: boolean;
  order?: EditableOrderValues;
};

type ParsedOrderDetails = {
  clientName?: string | null;
  phone?: string | null;
  email?: string | null;
  deliveryMethod?: "pickup" | "delivery";
  createdDate?: Date | null;
  dates?: string | null;
  days?: number;
  total?: number;
  statusCode?: OrderStatusCode;
};

function parseOrderDetails(raw: string):
  | { details: ParsedOrderDetails; error?: never }
  | { error: string; details?: never } {
  let input: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { error: "Некорректные параметры заказа" };
    }
    input = parsed as Record<string, unknown>;
  } catch {
    return { error: "Некорректные параметры заказа" };
  }

  const details: ParsedOrderDetails = {};
  for (const [field, label, maxLength] of [
    ["clientName", "Имя заказчика", 255],
    ["phone", "Телефон", 50],
    ["email", "Email", 255],
  ] as const) {
    if (!(field in input)) continue;
    const raw = input[field];
    if (typeof raw !== "string") return { error: `Некорректное поле «${label}»` };
    const value = raw.trim();
    if (value.length > maxLength) return { error: `${label}: не больше ${maxLength} символов` };
    if (field === "phone" && value && !/^\+?[\d\s().-]*\d[\d\s().-]*$/.test(value)) {
      return { error: "Укажите корректный телефон: цифры, пробелы, скобки, дефис и + в начале" };
    }
    if (field === "email" && value && !/^[^\s@]+@[^\s@]+$/.test(value)) {
      return { error: "Укажите корректный email" };
    }
    details[field] = value || null;
  }
  if ("deliveryMethod" in input) {
    if (input.deliveryMethod !== "pickup" && input.deliveryMethod !== "delivery") {
      return { error: "Выберите способ доставки: самовывоз или доставка" };
    }
    details.deliveryMethod = input.deliveryMethod;
  }
  if ("createdDate" in input) {
    if (typeof input.createdDate !== "string") return { error: "Некорректная дата заказа" };
    const date = input.createdDate === "" ? null : parseOrderDateInput(input.createdDate);
    if (input.createdDate !== "" && !date) return { error: "Некорректная дата заказа" };
    details.createdDate = date;
  }
  if ("days" in input) {
    if (typeof input.days !== "number" || !Number.isInteger(input.days) || input.days < 1 || input.days > 2_147_483_647) {
      return { error: "Укажите целое количество дней не меньше 1" };
    }
    details.days = input.days;
  }
  if ("startDate" in input || "endDate" in input) {
    if (typeof input.startDate !== "string" || typeof input.endDate !== "string") {
      return { error: "Укажите даты начала и окончания аренды" };
    }
    if (input.startDate === "" && input.endDate === "") {
      details.dates = null;
    } else {
      const days = getOrderRentalDays(input.startDate, input.endDate);
      if (days === null) return { error: "Укажите корректные даты: окончание не раньше начала" };
      details.dates = formatOrderDatesInput(input.startDate, input.endDate);
      details.days = days;
    }
  }
  if ("statusCode" in input) {
    if (typeof input.statusCode !== "string" || !isOrderStatusCode(input.statusCode)) {
      return { error: "Некорректный статус заказа" };
    }
    details.statusCode = input.statusCode;
  }
  if ("total" in input) {
    if (typeof input.total !== "string" || !/^\d{1,8}([.,]\d{1,2})?$/.test(input.total.trim())) {
      return { error: "Укажите сумму от 0 до 99 999 999,99 ₽, до двух знаков после запятой" };
    }
    details.total = Number(input.total.trim().replace(",", "."));
  }
  return { details };
}

function isValidAmount(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 99_999_999.99;
}

type PendingItemInput = {
  productId: number;
  quantity: number;
};

type UpdatedItemInput = {
  itemId: string;
  quantity: number;
};

function isItemId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}

function parseUpdatedItems(raw: string): UpdatedItemInput[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;

    const items: UpdatedItemInput[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") return null;
      const { itemId, quantity } = entry;
      if (!isItemId(itemId)) return null;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
      items.push({ itemId, quantity });
    }
    return items;
  } catch {
    return null;
  }
}

function parseRemovedItemIds(raw: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(isItemId) ? parsed : null;
  } catch {
    return null;
  }
}

function parsePendingItems(raw: string): PendingItemInput[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;

    const items: PendingItemInput[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") return null;
      const productId = Number((entry as { productId?: unknown }).productId);
      const quantity = Number((entry as { quantity?: unknown }).quantity);
      if (!Number.isInteger(productId) || productId <= 0) return null;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
      items.push({ productId, quantity });
    }
    return items;
  } catch {
    return null;
  }
}

async function saveOrderBlock(
  block: "details" | "items",
  formData: FormData,
): Promise<SaveOrderState> {
  await requireAuth();

  const orderIdRaw = String(formData.get("orderId") ?? "").trim();

  if (!isItemId(orderIdRaw)) return { error: "Некорректный заказ" };
  const orderId = BigInt(orderIdRaw);

  const parsedDetails = parseOrderDetails(block === "details"
    ? String(formData.get("orderDetails") ?? "{}")
    : "{}");
  if (!parsedDetails.details) return { error: parsedDetails.error };
  const details = parsedDetails.details;

  const pending = block === "items" ? parsePendingItems(String(formData.get("pendingItems") ?? "[]")) : [];
  const updated = block === "items" ? parseUpdatedItems(String(formData.get("updatedItems") ?? "[]")) : [];
  const removed = block === "items" ? parseRemovedItemIds(String(formData.get("removedItemIds") ?? "[]")) : [];
  if (!pending || !updated || !removed) {
    return { error: "Некорректный список изменений" };
  }
  const changedItemIds = [...updated.map((item) => item.itemId), ...removed];
  if (new Set(changedItemIds).size !== changedItemIds.length) {
    return { error: "Некорректный список изменений" };
  }
  if (pending.length === 0 && changedItemIds.length === 0 && Object.keys(details).length === 0) {
    return { error: "Нет изменений для сохранения" };
  }

  let result: SaveOrderState;
  try {
    result = await prisma.$transaction(async (tx): Promise<SaveOrderState> => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          OR: [{ hidden: false }, { hidden: null }],
        },
        select: {
          id: true,
          clientName: true,
          phone: true,
          email: true,
          deliveryMethod: true,
          days: true,
          dates: true,
          createdAt: true,
          statusCode: true,
          total: true,
          subtotal: true,
          items: {
            select: {
              id: true,
              quantity: true,
              pricePerDay: true,
              daysCount: true,
              totalPrice: true,
            },
          },
        },
      });

      if (!order) return { error: "Заказ не найден" };

      const currentDates = parseOrderDatesField(order.dates);
      if (details.days !== undefined && details.dates === undefined && currentDates &&
        getOrderRentalDays(currentDates.start, currentDates.end) !== null &&
        details.days !== getOrderRentalDays(currentDates.start, currentDates.end)) {
        return { error: "Измените даты аренды, чтобы изменить количество дней" };
      }

      const itemById = new Map(order.items.map((item) => [item.id.toString(), item]));
      if (changedItemIds.some((id) => !itemById.has(id))) {
        return { error: "Одна из позиций не найдена в заказе. Обновите страницу" };
      }

      const productIds = [...new Set(pending.map((item) => item.productId))];
      const products = productIds.length === 0 ? [] : await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
        select: {
          id: true,
          name: true,
          price: true,
          category: { select: { name: true } },
        },
      });

      if (products.length !== productIds.length) {
        return { error: "Один из товаров недоступен" };
      }

      const productById = new Map(products.map((product) => [product.id, product]));
      const daysCount = details.days ?? order.days ?? 1;
      const daysChanged = daysCount !== (order.days ?? 1);
      const rows = pending.map((item) => {
        const product = productById.get(item.productId)!;
        const pricePerDay = Number(product.price.toString());
        const totalPrice =
          Math.round(pricePerDay * item.quantity * daysCount * 100) / 100;

        return {
          orderId: order.id,
          productId: product.id,
          productName: product.name,
          category: product.category.name,
          quantity: item.quantity,
          pricePerDay: product.price,
          daysCount,
          totalPrice,
        };
      });
      const quantities = new Map(updated.map((input) => [input.itemId, input.quantity]));
      const removedIds = new Set(removed);
      const updates = order.items.filter((item) =>
        !removedIds.has(item.id.toString()) && (daysChanged || quantities.has(item.id.toString())),
      ).map((item) => {
        const quantity = quantities.get(item.id.toString()) ?? item.quantity;
        const itemDays = daysChanged ? daysCount : item.daysCount ?? daysCount;
        const totalPrice = Math.round(
          Number(item.pricePerDay.toString()) * quantity * itemDays * 100,
        ) / 100;
        return { id: item.id, quantity, daysCount: itemDays, totalPrice };
      });

      if ([...rows, ...updates].some((row) => !isValidAmount(row.totalPrice))) {
        return { error: "Не удалось посчитать сумму" };
      }

      const totalDelta =
        rows.reduce((sum, row) => sum + row.totalPrice, 0) +
        updates.reduce((sum, row) => sum + row.totalPrice - Number(itemById.get(row.id.toString())!.totalPrice.toString()), 0) -
        removed.reduce((sum, id) => sum + Number(itemById.get(id)!.totalPrice.toString()), 0);
      const amountsChanged = rows.length > 0 || updates.length > 0 || removed.length > 0;
      const subtotal = Math.round((order.items.reduce((sum, item) => sum + Number(item.totalPrice.toString()), 0) + totalDelta) * 100) / 100;
      const total = details.total ?? (amountsChanged
        ? Math.max(0, Math.round((Number(order.total.toString()) + totalDelta) * 100) / 100)
        : Number(order.total.toString()));
      if (!isValidAmount(total) || (amountsChanged && !isValidAmount(subtotal))) {
        return { error: "Сумма заказа не должна превышать 99 999 999,99 ₽" };
      }

      const createdAt = details.createdDate === undefined ? order.createdAt : details.createdDate;
      if (createdAt && details.createdDate && order.createdAt) {
        createdAt.setUTCHours(order.createdAt.getUTCHours(), order.createdAt.getUTCMinutes(), order.createdAt.getUTCSeconds());
      }

      if (rows.length > 0) {
        await tx.orderItem.createMany({ data: rows });
      }
      for (const item of updates) {
        await tx.orderItem.update({
          where: { id: item.id, orderId: order.id },
          data: { quantity: item.quantity, daysCount: item.daysCount, totalPrice: item.totalPrice },
        });
      }
      if (removed.length > 0) {
        await tx.orderItem.deleteMany({
          where: { orderId: order.id, id: { in: removed.map((id) => BigInt(id)) } },
        });
      }
      await tx.order.update({
        where: { id: order.id },
        data: {
          ...(details.clientName !== undefined ? { clientName: details.clientName } : {}),
          ...(details.phone !== undefined ? { phone: details.phone } : {}),
          ...(details.email !== undefined ? { email: details.email } : {}),
          ...(details.deliveryMethod !== undefined ? { deliveryMethod: details.deliveryMethod } : {}),
          ...(details.createdDate !== undefined ? { createdAt } : {}),
          ...(details.dates !== undefined ? { dates: details.dates } : {}),
          ...(details.days !== undefined ? { days: daysCount } : {}),
          ...(details.statusCode ? { status: details.statusCode, statusCode: details.statusCode } : {}),
          total,
          ...(amountsChanged ? { subtotal } : {}),
        },
      });

      if (details.statusCode && details.statusCode !== resolveOrderStatusCode(order.statusCode)) {
        await tx.orderStatusHistory.create({
          data: { orderId: order.id, status: details.statusCode, comment: "Статус изменён в админке" },
        });
      }

      return {
        ok: true,
        order: {
          clientName: details.clientName === undefined ? order.clientName : details.clientName,
          phone: details.phone === undefined ? order.phone : details.phone,
          email: details.email === undefined ? order.email : details.email,
          deliveryMethod: details.deliveryMethod === undefined ? order.deliveryMethod : details.deliveryMethod,
          createdDate: createdAt?.toISOString().slice(0, 10) ?? "",
          dates: details.dates === undefined ? order.dates : details.dates,
          days: daysCount,
          total: total.toFixed(2),
          statusCode: details.statusCode ?? resolveOrderStatusCode(order.statusCode),
        },
      };
    }, { isolationLevel: "Serializable" });

    if (!result.ok) return result;
  } catch {
    return { error: block === "details"
      ? "Не удалось сохранить параметры заказа. Попробуйте ещё раз"
      : "Не удалось сохранить состав заказа. Попробуйте ещё раз" };
  }

  revalidatePath(`/orders/${orderIdRaw}`);
  revalidatePath("/");
  revalidatePath("/orders");

  return result;
}

export async function saveOrderDetails(
  _prev: SaveOrderState,
  formData: FormData,
): Promise<SaveOrderState> {
  return saveOrderBlock("details", formData);
}

export async function saveOrderItems(
  _prev: SaveOrderState,
  formData: FormData,
): Promise<SaveOrderState> {
  return saveOrderBlock("items", formData);
}
