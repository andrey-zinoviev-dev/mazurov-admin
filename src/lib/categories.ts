import { prisma } from "./prisma";

export async function getRootCategories() {
    return prisma.category.findMany({
        where: {
            parentId: null,
        },
        orderBy: [
            { sortOrder: "asc" },
            { name: "asc" },
            { id: "asc" },
        ],
    });
}

export async function getCategoryTree() {
    return prisma.category.findMany({
        where: { parentId: null },
        include: {
            _count: { select: { products: true, children: true } },
            children: {
                include: {
                    _count: { select: { products: true, children: true } },
                },
                orderBy: [
                    { sortOrder: "asc" },
                    { name: "asc" },
                    { id: "asc" },
                ],
            },
        },
        orderBy: [
            { sortOrder: "asc" },
            { name: "asc" },
            { id: "asc" },
        ],
    });
}

export async function getLeafCategories() {
    return prisma.category.findMany({
        where: {
            parentId: { not: null },
        },
        include: {
            parent: true,
        },
        orderBy: [
            { parentId: "asc" },
            { sortOrder: "asc" },
            { name: "asc" },
        ],
    });
}
