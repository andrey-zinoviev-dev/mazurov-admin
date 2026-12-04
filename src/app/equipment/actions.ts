"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type CreateProductState = {
  error?: string;
};

function parsePositiveInt(
  raw: FormDataEntryValue | null,
  label: string,
): number | { error: string } {
  const value = Number(String(raw ?? "").trim());
  if (!Number.isInteger(value) || value <= 0) {
    return { error: `${label} — целое число > 0` };
  }
  return value;
}

function parseNonNegInt(
  raw: FormDataEntryValue | null,
  label: string,
): number | { error: string } {
  const value = Number(String(raw ?? "").trim());
  if (!Number.isInteger(value) || value < 0) {
    return { error: `${label} — целое число ≥ 0` };
  }
  return value;
}

export async function createProduct(
  _prev: CreateProductState,
  formData: FormData,
): Promise<CreateProductState> {
  await requireAuth();

  const id = parsePositiveInt(formData.get("id"), "ID");
  if (typeof id === "object") return id;

  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    return { error: "Укажите название товара" };
  }
  if (name.length > 512) {
    return { error: "Название не длиннее 512 символов" };
  }

  const categoryId = parsePositiveInt(formData.get("categoryId"), "Категория");
  if (typeof categoryId === "object") return categoryId;

  const price = Number(String(formData.get("price") ?? "").trim());
  if (!Number.isFinite(price) || price < 0) {
    return { error: "Цена — число ≥ 0" };
  }

  const stock = parseNonNegInt(formData.get("stock"), "Количество");
  if (typeof stock === "object") return stock;

  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { id: true, parentId: true },
  });
  if (!category || category.parentId == null) {
    return { error: "Выберите подкатегорию товара" };
  }

  const existing = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  });
  if (existing) {
    return { error: `Товар с ID ${id} уже существует` };
  }

  try {
    await prisma.product.create({
      data: {
        id,
        name,
        categoryId,
        price,
        stock,
        isActive: true,
      },
    });
  } catch {
    return { error: "Не удалось создать товар" };
  }

  revalidatePath("/equipment");
  revalidatePath("/equipment/categories");
  redirect(`/equipment/${id}`);
}

export type UpdateProductDetailsState = {
  error?: string;
  ok?: boolean;
};

export async function updateProductDetails(
  _prev: UpdateProductDetailsState,
  formData: FormData,
): Promise<UpdateProductDetailsState> {
  await requireAuth();

  const productId = parsePositiveInt(formData.get("productId"), "Товар");
  if (typeof productId === "object") return productId;
  if (productId > 2_147_483_647) return { error: "Некорректный ID товара" };

  const rawName = formData.get("name");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) return { error: "Укажите название товара" };
  if (name.length > 512) return { error: "Название не длиннее 512 символов" };

  const categoryId = parsePositiveInt(formData.get("categoryId"), "Категория");
  if (typeof categoryId === "object") return categoryId;
  if (categoryId > 4_294_967_295) return { error: "Выберите подкатегорию товара" };

  try {
    const [product, category] = await Promise.all([
      prisma.product.findUnique({
        where: { id: productId },
        select: { id: true },
      }),
      prisma.category.findUnique({
        where: { id: categoryId },
        select: { id: true, parentId: true },
      }),
    ]);
    if (!product) return { error: "Товар не найден" };
    if (!category || category.parentId === null) {
      return { error: "Выберите подкатегорию товара" };
    }

    await prisma.product.update({
      where: { id: productId },
      data: { name, categoryId },
    });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
    if (code === "P2025") return { error: "Товар уже удалён. Обновите страницу" };
    if (code === "P2003") return { error: "Категория уже удалена. Выберите другую подкатегорию" };
    return { error: "Не удалось обновить параметры товара" };
  }

  revalidatePath("/equipment");
  revalidatePath("/equipment/categories");
  revalidatePath(`/equipment/${productId}`);
  revalidatePath("/inventarization");
  revalidatePath("/inventarization/[id]", "page");
  return { ok: true };
}

export type UpdateProductStockState = {
  error?: string;
  ok?: boolean;
};

export async function updateProductStock(
  _prev: UpdateProductStockState,
  formData: FormData,
): Promise<UpdateProductStockState> {
  await requireAuth();

  const productId = parsePositiveInt(formData.get("productId"), "Товар");
  if (typeof productId === "object") return productId;

  const stock = parseNonNegInt(formData.get("stock"), "Количество");
  if (typeof stock === "object") return stock;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });
  if (!product) {
    return { error: "Товар не найден" };
  }

  try {
    await prisma.product.update({
      where: { id: productId },
      data: { stock },
    });
  } catch {
    return { error: "Не удалось обновить количество" };
  }

  revalidatePath("/equipment");
  revalidatePath(`/equipment/${productId}`);
  return { ok: true };
}

export type UpdateProductKitState = {
  error?: string;
  ok?: boolean;
};

export async function updateProductKit(
  _prev: UpdateProductKitState,
  formData: FormData,
): Promise<UpdateProductKitState> {
  await requireAuth();

  const productId = parsePositiveInt(formData.get("productId"), "Товар");
  if (typeof productId === "object") return productId;

  const kitRaw = String(formData.get("kit") ?? "").trim();
  const kit = kitRaw.length > 0 ? kitRaw : null;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });
  if (!product) {
    return { error: "Товар не найден" };
  }

  try {
    await prisma.product.update({
      where: { id: productId },
      data: { kit },
    });
  } catch (error) {
    console.error("updateProductKit failed", error);
    return { error: "Не удалось обновить комплектацию" };
  }

  revalidatePath("/equipment");
  revalidatePath(`/equipment/${productId}`);
  return { ok: true };
}

export type EditableProductValues = {
  name: string;
  categoryId: number;
  price: string;
  stock: number;
  kit: string | null;
};

export type UpdateProductState = {
  error?: string;
  ok?: boolean;
  product?: EditableProductValues;
};

export async function updateProduct(
  _prev: UpdateProductState,
  formData: FormData,
): Promise<UpdateProductState> {
  await requireAuth();

  const productId = parsePositiveInt(formData.get("productId"), "Товар");
  if (typeof productId === "object") return productId;
  if (productId > 2_147_483_647) return { error: "Некорректный ID товара" };

  const rawName = formData.get("name");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) return { error: "Укажите название товара" };
  if (name.length > 512) return { error: "Название не длиннее 512 символов" };

  const categoryId = parsePositiveInt(formData.get("categoryId"), "Категория");
  if (typeof categoryId === "object") return categoryId;
  if (categoryId > 4_294_967_295) return { error: "Выберите подкатегорию товара" };

  const rawPrice = formData.get("price");
  const priceText = typeof rawPrice === "string" ? rawPrice.trim().replace(",", ".") : "";
  if (!/^\d+(?:\.\d{1,2})?$/.test(priceText) || Number(priceText) > 99_999_999.99) {
    return { error: "Цена — число от 0 до 99999999,99, не больше двух знаков после запятой" };
  }
  const price = Number(priceText).toFixed(2);

  const rawStock = formData.get("stock");
  const stockText = typeof rawStock === "string" ? rawStock.trim() : "";
  const stock = Number(stockText);
  if (!/^\d+$/.test(stockText) || !Number.isInteger(stock) || stock > 2_147_483_647) {
    return { error: "Количество — целое число от 0 до 2147483647" };
  }

  const rawKit = formData.get("kit");
  const kitText = typeof rawKit === "string" ? rawKit.trim() : "";
  const kit = kitText || null;

  try {
    const [product, category] = await Promise.all([
      prisma.product.findUnique({ where: { id: productId }, select: { id: true } }),
      prisma.category.findUnique({ where: { id: categoryId }, select: { id: true, parentId: true } }),
    ]);
    if (!product) return { error: "Товар не найден" };
    if (!category || category.parentId === null) return { error: "Выберите подкатегорию товара" };

    await prisma.product.update({
      where: { id: productId },
      data: { name, categoryId, price, stock, kit },
    });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "P2025") return { error: "Товар уже удалён. Обновите страницу" };
    if (code === "P2003") return { error: "Категория уже удалена. Выберите другую подкатегорию" };
    return { error: "Не удалось сохранить товар. Попробуйте ещё раз" };
  }

  revalidatePath("/equipment");
  revalidatePath("/equipment/categories");
  revalidatePath(`/equipment/${productId}`);
  revalidatePath("/inventarization");
  revalidatePath("/inventarization/[id]", "page");
  return { ok: true, product: { name, categoryId, price, stock, kit } };
}
