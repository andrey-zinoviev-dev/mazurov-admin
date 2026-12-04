"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { isOrderStatusCode, type OrderStatusCode } from "@/lib/order-display";
import { prisma } from "@/lib/prisma";

export type OrderActionState = {
  error?: string;
  ok?: boolean;
};

export type UpdateOrderDatesState = OrderActionState;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoDate(raw: string): Date | null {
  if (!ISO_DATE.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function formatRuDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}.${month}.${year}`;
}

function inclusiveDays(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.floor(ms / (24 * 60 * 60 * 1000)) + 1;
}

export async function updateOrderDates(
  _prev: UpdateOrderDatesState,
  formData: FormData,
): Promise<UpdateOrderDatesState> {
  await requireAuth();

  const orderIdRaw = String(formData.get("orderId") ?? "").trim();
  let orderId: bigint;
  try {
    orderId = BigInt(orderIdRaw);
  } catch {
    return { error: "Некорректный заказ" };
  }

  const startRaw = String(formData.get("startDate") ?? "").trim();
  const endRaw = String(formData.get("endDate") ?? "").trim();

  if (!startRaw || !endRaw) {
    return { error: "Укажите даты начала и окончания" };
  }

  const start = parseIsoDate(startRaw);
  const end = parseIsoDate(endRaw);
  if (!start || !end) {
    return { error: "Некорректная дата" };
  }
  if (end.getTime() < start.getTime()) {
    return { error: "Дата окончания не может быть раньше начала" };
  }

  const days = inclusiveDays(start, end);
  const dates = `${formatRuDate(startRaw)} - ${formatRuDate(endRaw)}`;

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      OR: [{ hidden: false }, { hidden: null }],
    },
    select: {
      id: true,
      items: {
        select: {
          id: true,
          quantity: true,
          pricePerDay: true,
        },
      },
    },
  });

  if (!order) {
    return { error: "Заказ не найден" };
  }

  const itemUpdates = order.items.map((item) => {
    const pricePerDay = Number(item.pricePerDay.toString());
    const totalPrice =
      Math.round(pricePerDay * item.quantity * days * 100) / 100;
    return { id: item.id, totalPrice };
  });

  if (
    itemUpdates.some(
      (item) => !Number.isFinite(item.totalPrice) || item.totalPrice < 0,
    )
  ) {
    return { error: "Не удалось посчитать сумму" };
  }

  const orderTotal = itemUpdates.reduce(
    (sum, item) => sum + item.totalPrice,
    0,
  );

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of itemUpdates) {
        await tx.orderItem.update({
          where: { id: item.id },
          data: { daysCount: days, totalPrice: item.totalPrice },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          dates,
          days,
          total: orderTotal,
          subtotal: orderTotal,
        },
      });
    });
  } catch {
    return { error: "Не удалось изменить даты заказа" };
  }

  revalidatePath("/");
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderIdRaw}`);

  return { ok: true };
}

function parseOrderId(formData: FormData):
  | { ok: true; orderId: bigint; orderIdRaw: string }
  | { ok: false; error: string } {
  const orderIdRaw = String(formData.get("orderId") ?? "").trim();
  try {
    return { ok: true, orderId: BigInt(orderIdRaw), orderIdRaw };
  } catch {
    return { ok: false, error: "Некорректный заказ" };
  }
}

async function setOrderStatus(
  orderId: bigint,
  orderIdRaw: string,
  statusCode: OrderStatusCode,
  historyComment: string,
): Promise<OrderActionState> {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      OR: [{ hidden: false }, { hidden: null }],
    },
    select: { id: true },
  });

  if (!order) {
    return { error: "Заказ не найден" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: statusCode,
          statusCode,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: statusCode,
          comment: historyComment,
        },
      });
    });
  } catch {
    return { error: "Не удалось изменить статус заказа" };
  }

  revalidatePath("/");
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderIdRaw}`);

  return { ok: true };
}

export async function updateOrderStatus(
  _prev: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  await requireAuth();

  const parsed = parseOrderId(formData);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const statusCode = String(formData.get("statusCode") ?? "")
    .trim()
    .toUpperCase();
  if (!isOrderStatusCode(statusCode)) {
    return { error: "Некорректный статус" };
  }

  return setOrderStatus(
    parsed.orderId,
    parsed.orderIdRaw,
    statusCode,
    "Статус изменён в админке",
  );
}

export async function cancelOrder(
  _prev: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  await requireAuth();

  const parsed = parseOrderId(formData);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  return setOrderStatus(
    parsed.orderId,
    parsed.orderIdRaw,
    "CANCELLED",
    "Заказ отменён в админке",
  );
}

export async function addOrderItem(
  _prev: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  await requireAuth();

  const parsed = parseOrderId(formData);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const productIdRaw = String(formData.get("productId") ?? "").trim();
  const productId = Number(productIdRaw);
  if (!Number.isInteger(productId) || productId <= 0) {
    return { error: "Выберите товар" };
  }

  const quantityRaw = String(formData.get("quantity") ?? "1").trim();
  const quantity = Number(quantityRaw);
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { error: "Укажите количество не меньше 1" };
  }

  const order = await prisma.order.findFirst({
    where: {
      id: parsed.orderId,
      OR: [{ hidden: false }, { hidden: null }],
    },
    select: {
      id: true,
      days: true,
      items: {
        select: { totalPrice: true },
      },
    },
  });

  if (!order) {
    return { error: "Заказ не найден" };
  }

  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true },
    select: {
      id: true,
      name: true,
      price: true,
      category: { select: { name: true } },
    },
  });

  if (!product) {
    return { error: "Товар не найден" };
  }

  const days = order.days && order.days > 0 ? order.days : 1;
  const pricePerDay = Number(product.price.toString());
  const totalPrice =
    Math.round(pricePerDay * quantity * days * 100) / 100;

  if (!Number.isFinite(pricePerDay) || pricePerDay < 0 || !Number.isFinite(totalPrice)) {
    return { error: "Не удалось посчитать сумму позиции" };
  }

  const existingTotal = order.items.reduce(
    (sum, item) => sum + Number(item.totalPrice.toString()),
    0,
  );
  const orderTotal = Math.round((existingTotal + totalPrice) * 100) / 100;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.orderItem.create({
        data: {
          orderId: order.id,
          productId: product.id,
          productName: product.name,
          category: product.category.name,
          quantity,
          pricePerDay,
          daysCount: days,
          totalPrice,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          total: orderTotal,
          subtotal: orderTotal,
        },
      });
    });
  } catch {
    return { error: "Не удалось добавить товар в заказ" };
  }

  revalidatePath("/");
  revalidatePath("/orders");
  revalidatePath(`/orders/${parsed.orderIdRaw}`);

  return { ok: true };
}
