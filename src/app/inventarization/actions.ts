"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type CreateInventarizationState = {
  error?: string;
};

export async function createInventarization(
  _prev: CreateInventarizationState,
  formData: FormData,
): Promise<CreateInventarizationState> {
  await requireAuth();

  const inspector = String(formData.get("inspector") ?? "").trim();
  if (!inspector) {
    return { error: "Укажите проверяющего" };
  }
  if (inspector.length > 255) {
    return { error: "Имя проверяющего не длиннее 255 символов" };
  }

  const dateRaw = String(formData.get("date") ?? "").trim();
  if (!dateRaw) {
    return { error: "Укажите дату проверки" };
  }
  const date = new Date(`${dateRaw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    return { error: "Некорректная дата проверки" };
  }

  const commentRaw = String(formData.get("comment") ?? "").trim();
  const comment = commentRaw.length > 0 ? commentRaw : null;

  const products = await prisma.product.findMany({
    select: { id: true },
    orderBy: { id: "asc" },
  });
  if (products.length === 0) {
    return { error: "В каталоге нет товаров — нечего включать в инвентаризацию" };
  }

  let inventarizationId: bigint;
  try {
    const created = await prisma.$transaction(async (tx) => {
      const inventarization = await tx.inventarization.create({
        data: {
          date,
          inspector,
          comment,
          status: "in_progress",
        },
        select: { id: true },
      });

      await tx.inventarizationItem.createMany({
        data: products.map((product) => ({
          inventarizationId: inventarization.id,
          productId: product.id,
          actualQty: null,
        })),
      });

      return inventarization;
    });
    inventarizationId = created.id;
  } catch {
    return { error: "Не удалось создать инвентаризацию" };
  }

  revalidatePath("/inventarization");
  redirect(`/inventarization/${inventarizationId}`);
}

export type UpdateInventarizationItemState = {
  error?: string;
  ok?: boolean;
};

function parseItemId(raw: FormDataEntryValue | null): bigint | { error: string } {
  const value = String(raw ?? "").trim();
  if (!value) {
    return { error: "Некорректная позиция инвентаризации" };
  }
  try {
    const id = BigInt(value);
    if (id <= BigInt(0)) {
      return { error: "Некорректная позиция инвентаризации" };
    }
    return id;
  } catch {
    return { error: "Некорректная позиция инвентаризации" };
  }
}

function parseNonNegInt(
  raw: FormDataEntryValue | null,
  label: string,
): number | { error: string } {
  const text = typeof raw === "string" ? raw.trim() : "";
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isInteger(value) || value > 2_147_483_647) {
    return { error: `${label} — целое число от 0 до 2147483647` };
  }
  return value;
}

async function getEditableInventarizationItem(itemId: bigint) {
  const item = await prisma.inventarizationItem.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      inventarizationId: true,
      inventarization: {
        select: { status: true },
      },
    },
  });
  if (!item) {
    return { error: "Позиция инвентаризации не найдена" } as const;
  }
  if (item.inventarization.status !== "in_progress") {
    return {
      error: "Инвентаризация уже завершена — менять позиции нельзя",
    } as const;
  }
  return item;
}

export async function updateInventarizationItemQty(
  _prev: UpdateInventarizationItemState,
  formData: FormData,
): Promise<UpdateInventarizationItemState> {
  await requireAuth();

  const itemId = parseItemId(formData.get("itemId"));
  if (typeof itemId === "object") return itemId;

  const actualQty = parseNonNegInt(formData.get("actualQty"), "Количество");
  if (typeof actualQty === "object") return actualQty;

  try {
    const item = await getEditableInventarizationItem(itemId);
    if ("error" in item) return item;

    await prisma.inventarizationItem.update({
      where: { id: itemId },
      data: { actualQty },
    });

    revalidatePath(`/inventarization/${item.inventarizationId}`);
    revalidatePath("/inventarization");
  } catch {
    return { error: "Не удалось сохранить количество" };
  }

  return { ok: true };
}

export async function updateInventarizationItemComment(
  _prev: UpdateInventarizationItemState,
  formData: FormData,
): Promise<UpdateInventarizationItemState> {
  await requireAuth();

  const itemId = parseItemId(formData.get("itemId"));
  if (typeof itemId === "object") return itemId;

  const commentRaw = String(formData.get("comment") ?? "").trim();
  const comment = commentRaw.length > 0 ? commentRaw : null;

  const item = await getEditableInventarizationItem(itemId);
  if ("error" in item) return item;

  try {
    await prisma.inventarizationItem.update({
      where: { id: itemId },
      data: { comment },
    });
  } catch {
    return { error: "Не удалось сохранить комментарий" };
  }

  revalidatePath(`/inventarization/${item.inventarizationId}`);
  revalidatePath("/inventarization");
  return { ok: true };
}

export type ConfirmInventarizationItemState = {
  error?: string;
  ok?: boolean;
  item?: { actualQty: number; comment: string | null };
};

export async function confirmInventarizationItem(
  _prev: ConfirmInventarizationItemState,
  formData: FormData,
): Promise<ConfirmInventarizationItemState> {
  await requireAuth();

  const itemId = parseItemId(formData.get("itemId"));
  if (typeof itemId === "object") return itemId;
  const actualQty = parseNonNegInt(formData.get("actualQty"), "Количество");
  if (typeof actualQty === "object") return actualQty;

  const rawComment = formData.get("comment");
  if (rawComment !== null && typeof rawComment !== "string") {
    return { error: "Комментарий должен быть текстом" };
  }
  const comment = rawComment?.trim() || null;

  let inventarizationId: bigint;
  try {
    const item = await getEditableInventarizationItem(itemId);
    if ("error" in item) return item;
    inventarizationId = item.inventarizationId;

    await prisma.inventarizationItem.update({
      where: { id: itemId, inventarization: { status: "in_progress" } },
      data: { actualQty, comment },
    });
  } catch {
    return { error: "Не удалось подтвердить позицию. Проверьте, что инвентаризация ещё не завершена" };
  }

  revalidatePath(`/inventarization/${inventarizationId}`);
  revalidatePath("/inventarization");
  return { ok: true, item: { actualQty, comment } };
}

export type ConfirmInventarizationState = {
  error?: string;
  ok?: boolean;
};

function parseInventarizationId(
  raw: FormDataEntryValue | null,
): bigint | { error: string } {
  return parseItemId(raw);
}

export async function confirmInventarization(
  _prev: ConfirmInventarizationState,
  formData: FormData,
): Promise<ConfirmInventarizationState> {
  await requireAuth();

  const inventarizationId = parseInventarizationId(
    formData.get("inventarizationId"),
  );
  if (typeof inventarizationId === "object") {
    return { error: "Некорректная инвентаризация" };
  }

  const inventarization = await prisma.inventarization.findUnique({
    where: { id: inventarizationId },
    select: {
      id: true,
      status: true,
      items: {
        select: {
          productId: true,
          actualQty: true,
        },
      },
    },
  });
  if (!inventarization) {
    return { error: "Инвентаризация не найдена" };
  }
  if (inventarization.status !== "in_progress") {
    return { error: "Инвентаризация уже завершена" };
  }
  if (inventarization.items.length === 0) {
    return { error: "В инвентаризации нет позиций" };
  }

  const uncheckedCount = inventarization.items.filter(
    (item) => item.actualQty == null,
  ).length;
  if (uncheckedCount > 0) {
    return {
      error: `Нельзя завершить: осталось непроверенных позиций — ${uncheckedCount}`,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of inventarization.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: item.actualQty as number },
        });
      }

      await tx.inventarization.update({
        where: { id: inventarizationId },
        data: { status: "completed" },
      });
    });
  } catch {
    return { error: "Не удалось завершить инвентаризацию" };
  }

  revalidatePath(`/inventarization/${inventarizationId}`);
  revalidatePath("/inventarization");
  revalidatePath("/equipment");
  return { ok: true };
}
