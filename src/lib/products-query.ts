import { prisma } from "./prisma";

export const SEARCH_PRODUCTS_LIMIT = 12;

export async function getProductsByCategoryId(categoryId: number) {
    return prisma.product.findMany({
        where: {
            category: {
                parentId: categoryId,
            },
        },
        include: {
            category: {
                include: {
                    parent: true,
                },
            },
        },
        orderBy: [
            { category: { sortOrder: "asc" } },
            { category: { name: "asc" } },
            { itemOrder: "asc" },
            { name: "asc" },
        ],
    });
}

export async function getProductById(id: number) {
    return prisma.product.findUnique({
        where: {
            id,
        },
        include: {
            category: {
                include: {
                    parent: true,
                },
            },
        },
    });
}

/** Поиск активных товаров по названию (для combobox). */
export async function searchProductsByQuery(query: string) {
    const needle = query.trim();
    if (!needle) return [];

    return prisma.product.findMany({
        where: {
            isActive: true,
            name: { contains: needle },
        },
        select: {
            id: true,
            name: true,
            price: true,
            category: { select: { name: true } },
        },
        orderBy: [{ itemOrder: "asc" }, { name: "asc" }],
        take: SEARCH_PRODUCTS_LIMIT,
    });
}
