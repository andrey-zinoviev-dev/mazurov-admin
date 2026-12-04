"use server";

import { requireAuth } from "@/lib/auth";
import { searchProductsByQuery } from "@/lib/products-query";

export type ProductSearchHit = {
  id: number;
  name: string;
  price: string;
  category: string;
};

export async function searchProductsAction(
  query: string,
): Promise<ProductSearchHit[]> {
  await requireAuth();

  const products = await searchProductsByQuery(query);

  return products.map((product) => ({
    id: product.id,
    name: product.name,
    price: product.price.toString(),
    category: product.category.name,
  }));
}
