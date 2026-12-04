import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/client";
import type { InventarizationItemView } from "@/lib/inventarization-display";

export const inventarizationListSelect = {
  id: true,
  date: true,
  updatedAt: true,
  inspector: true,
  status: true,
  comment: true,
} satisfies Prisma.InventarizationSelect;

export type InventarizationListItem = Prisma.InventarizationGetPayload<{
  select: typeof inventarizationListSelect;
}>;

export type InventarizationRootProgress = {
  checked: number;
  total: number;
};

export type InventarizationProgress = {
  checked: number;
  total: number;
  byRoot: Map<number, InventarizationRootProgress>;
};

export const getInventarizations = async () => {
  return prisma.inventarization.findMany({
    select: inventarizationListSelect,
    orderBy: {
      date: "desc",
    },
  });
};

export const getInventarizationById = async (id: bigint) => {
  return prisma.inventarization.findUnique({
    where: { id },
    select: inventarizationListSelect,
  });
};

export const getInventarizationItems = async (
  id: bigint,
  categoryId: number,
  view: InventarizationItemView = "all",
) => {
  return prisma.inventarizationItem.findMany({
    where: {
      inventarizationId: id,
      product: {
        category: {
          parentId: categoryId,
        },
      },
      ...(view === "unchecked" ? { actualQty: null } : {}),
      ...(view === "remarks"
        ? {
            AND: [
              { comment: { not: null } },
              { NOT: { comment: "" } },
            ],
          }
        : {}),
    },
    include: {
      product: {
        include: {
          category: true,
        },
      },
    },
    orderBy: [
      { product: { category: { sortOrder: "asc" } } },
      { product: { category: { name: "asc" } } },
      { product: { itemOrder: "asc" } },
      { product: { name: "asc" } },
    ],
  });
};

export type InventarizationJumpOption = {
  itemId: string;
  productId: number;
  productName: string;
  rootCategoryId: number;
  rootCategoryName: string;
  leafCategoryName: string;
  checked: boolean;
};

/** Лёгкий каталог для Combobox-jump по всей ревизии. */
export const getInventarizationJumpOptions = async (
  id: bigint,
): Promise<InventarizationJumpOption[]> => {
  const items = await prisma.inventarizationItem.findMany({
    where: { inventarizationId: id },
    select: {
      id: true,
      actualQty: true,
      product: {
        select: {
          id: true,
          name: true,
          category: {
            select: {
              name: true,
              parentId: true,
              parent: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [
      { product: { category: { parentId: "asc" } } },
      { product: { name: "asc" } },
    ],
  });

  const options: InventarizationJumpOption[] = [];
  for (const item of items) {
    const parent = item.product.category.parent;
    if (!parent) continue;
    options.push({
      itemId: item.id.toString(),
      productId: item.product.id,
      productName: item.product.name,
      rootCategoryId: parent.id,
      rootCategoryName: parent.name,
      leafCategoryName: item.product.category.name,
      checked: item.actualQty != null,
    });
  }
  return options;
};

export const getInventarizationProgress = async (
  id: bigint,
) => {
  const items = await prisma.inventarizationItem.findMany({
    where: { inventarizationId: id },
    select: {
      actualQty: true,
      product: {
        select: {
          category: {
            select: { parentId: true },
          },
        },
      },
    },
  });

  let checked = 0;
  const byRoot = new Map<number, InventarizationRootProgress>();

  for (const item of items) {
    const parentId = item.product.category.parentId;
    if (parentId == null) continue;

    const bucket = byRoot.get(parentId) ?? { checked: 0, total: 0 };
    bucket.total += 1;
    if (item.actualQty != null) {
      bucket.checked += 1;
      checked += 1;
    }
    byRoot.set(parentId, bucket);
  }

  return {
    checked,
    total: items.length,
    byRoot,
  };
};
