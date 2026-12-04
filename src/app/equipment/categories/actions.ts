"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/client";
import type { ActionFormState } from "@/components/Form";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function parseId(value: FormDataEntryValue | null): number | undefined {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return;
  const id = Number(value);
  if (Number.isInteger(id) && id > 0 && id <= 4_294_967_295) return id;
}

function readCategory(formData: FormData) {
  const rawName = formData.get("name");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name) return { error: "Укажите название категории" } as const;
  if (name.length > 255) {
    return { error: "Название не длиннее 255 символов" } as const;
  }

  const rawParentId = formData.get("parentId");
  const parentId = rawParentId === "" || rawParentId === null
    ? null
    : parseId(rawParentId);
  if (parentId === undefined) {
    return { error: "Выберите существующий раздел" } as const;
  }
  return { name, parentId };
}

function makeSlug(name: string) {
  const cyrillic: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo",
    ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
    н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u",
    ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
    ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  };
  return name.toLowerCase()
    .replace(/[а-яё]/g, (letter) => cyrillic[letter])
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "category";
}

function uniqueSlug(base: string, siblings: { slug: string }[]) {
  const used = new Set(siblings.map((category) => category.slug.toLowerCase()));
  const stem = base.slice(0, 64).replace(/-+$/g, "");
  let slug = stem;
  for (let suffix = 2; used.has(slug.toLowerCase()); suffix++) {
    const tail = `-${suffix}`;
    slug = `${stem.slice(0, 64 - tail.length)}${tail}`;
  }
  return slug;
}

function hasName(siblings: { name: string }[], name: string) {
  return siblings.some((category) =>
    category.name.localeCompare(name, "ru", { sensitivity: "base" }) === 0,
  );
}

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;
}

async function mutateCategory(
  operation: (tx: Prisma.TransactionClient) => Promise<ActionFormState>,
): Promise<ActionFormState> {
  for (let attempt = 0; attempt < 3; attempt++) {
    let result: ActionFormState;
    try {
      result = await prisma.$transaction(operation, {
        isolationLevel: "Serializable",
      });
    } catch (error) {
      const code = errorCode(error);
      if (code === "P2034") continue;
      if (code === "P2002") {
        return { error: "Такая категория уже существует в этом разделе" };
      }
      if (code === "P2003") {
        return { error: "Категория связана с товарами или подкатегориями. Обновите страницу" };
      }
      if (code === "P2025") {
        return { error: "Категория уже удалена. Обновите страницу" };
      }
      return { error: "Не удалось сохранить изменения. Попробуйте ещё раз" };
    }

    if (result.ok) {
      revalidatePath("/equipment");
      revalidatePath("/equipment/categories");
      revalidatePath("/equipment/categories/new");
      revalidatePath("/equipment/new");
      revalidatePath("/equipment/[id]", "page");
      revalidatePath("/inventarization");
      revalidatePath("/inventarization/[id]", "page");
    }
    return result;
  }
  return { error: "Категории сейчас изменяются другим запросом. Попробуйте ещё раз" };
}

async function isRootCategory(tx: Prisma.TransactionClient, id: number) {
  const category = await tx.category.findUnique({
    where: { id },
    select: { parentId: true },
  });
  return category != null && category.parentId === null;
}

async function insertCategory(
  input: { name: string; parentId: number | null },
): Promise<ActionFormState> {
  return mutateCategory(async (tx) => {
    if (input.parentId !== null && !(await isRootCategory(tx, input.parentId))) {
      return { error: "Подкатегорию можно добавить только в существующий раздел" };
    }

    const siblings = await tx.category.findMany({ where: { parentId: input.parentId } });
    if (hasName(siblings, input.name)) {
      return { error: "Категория с таким названием уже есть в этом разделе" };
    }
    await tx.category.create({
      data: {
        ...input,
        slug: uniqueSlug(makeSlug(input.name), siblings),
        sortOrder: siblings.reduce((max, category) => Math.max(max, category.sortOrder), -1) + 1,
      },
    });
    return { ok: true };
  });
}

export async function createCategory(
  _prev: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  await requireAuth();
  const input = readCategory(formData);
  if ("error" in input) return input;

  const result = await insertCategory(input);

  if (result.error) return result;
  redirect("/equipment/categories");
}

export async function createSubcategory(
  _prev: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  await requireAuth();
  const input = readCategory(formData);
  if ("error" in input) return input;
  if (input.parentId === null) {
    return { error: "Выберите раздел для подкатегории" };
  }

  return insertCategory(input);
}

export async function updateCategory(
  _prev: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  await requireAuth();
  const id = parseId(formData.get("id"));
  if (id === undefined) return { error: "Некорректная категория" };
  const input = readCategory(formData);
  if ("error" in input) return input;

  return mutateCategory(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id },
      include: { _count: { select: { children: true } } },
    });
    if (!category) return { error: "Категория не найдена" };
    if (category.parentId === null && input.parentId !== null) {
      return { error: "Раздел нельзя превратить в подкатегорию" };
    }
    if (category.parentId !== null && input.parentId === null) {
      return { error: "Выберите раздел для подкатегории" };
    }
    if (input.parentId !== null && (input.parentId === id || !(await isRootCategory(tx, input.parentId)))) {
      return { error: "Выберите существующий раздел верхнего уровня" };
    }
    const moving = input.parentId !== category.parentId;
    if (moving && category._count.children > 0) {
      return { error: "Нельзя перенести категорию с вложенными подкатегориями" };
    }

    const siblings = await tx.category.findMany({
      where: { parentId: input.parentId, id: { not: id } },
    });
    if (hasName(siblings, input.name)) {
      return { error: "Категория с таким названием уже есть в этом разделе" };
    }
    await tx.category.update({
      where: { id },
      data: {
        ...input,
        ...(moving ? {
          slug: uniqueSlug(category.slug, siblings),
          sortOrder: siblings.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1,
        } : {}),
      },
    });
    return { ok: true };
  });
}

export async function deleteCategory(
  _prev: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  await requireAuth();
  const id = parseId(formData.get("id"));
  if (id === undefined) return { error: "Некорректная категория" };

  return mutateCategory(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true, children: true } } },
    });
    if (!category) return { error: "Категория не найдена" };
    if (category._count.products > 0) {
      return { error: "Сначала перенесите товары в другую подкатегорию" };
    }
    if (category._count.children > 0) {
      return { error: "Сначала удалите или перенесите подкатегории этого раздела" };
    }
    await tx.category.delete({ where: { id } });
    return { ok: true };
  });
}
