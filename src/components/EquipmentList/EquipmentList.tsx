import { getProductsByCategoryId } from "@/lib/products-query";
import { getLeafCategories } from "@/lib/categories";
import { formatPrice } from "@/lib/products-display";
import { groupByLeafCategory } from "@/helpers/group-by-leaf";
import {
  LeafCategorySection,
  LeafCategorySections,
} from "../LeafCategorySections/LeafCategorySections";
import { EntityRow } from "../EntityRow/EntityRow";
import { EntityRowMedia } from "../EntityRow/EntityRowMedia";
import { EquipmentRowActions } from "./EquipmentRowActions";
import { ProductKitValue } from "./ProductKitValue";
import styles from "./equipment-list.module.css";

interface EquipmentListProps {
  categoryId: number;
}

export default async function EquipmentList({ categoryId }: EquipmentListProps) {
  const [products, categories] = await Promise.all([
    getProductsByCategoryId(categoryId),
    getLeafCategories(),
  ]);

  if (products.length === 0) {
    return <p className={styles.empty}>в этой категории нет товаров</p>;
  }

  const groups = groupByLeafCategory(products, (product) => product.category);
  const categoryOptions = categories.map((category) => ({
    id: category.id,
    name: category.name,
    parentName: category.parent?.name ?? null,
  }));

  return (
    <LeafCategorySections>
      {groups.map((group) => (
        <LeafCategorySection key={group.id} title={group.name}>
          <ul className={styles.list}>
            {group.items.map((product) => {
              const price = formatPrice(product.price);
              return (
                <li key={product.id}>
                  <EntityRow
                    href={`/equipment/${product.id}`}
                    cells={[
                      {
                        label: "Товар",
                        value: (
                          <EntityRowMedia
                            imageUrl={`https://storage.yandexcloud.net/mazurovbucket/${product.id}.jpg`}
                            title={product.name}
                            badge={`S/N: ${product.id}`}
                          />
                        ),
                      },
                      {
                        label: "Комплектация",
                        value: <ProductKitValue kit={product.kit} />,
                      },
                      { label: "Цена", value: price },
                      { label: "Количество в наличии", value: product.stock },
                    ]}
                    actions={
                      <EquipmentRowActions
                        productId={product.id}
                        productName={product.name}
                        categoryId={product.categoryId}
                        categories={categoryOptions}
                        kit={product.kit}
                        stock={product.stock}
                      />
                    }
                  />
                </li>
              );
            })}
          </ul>
        </LeafCategorySection>
      ))}
    </LeafCategorySections>
  );
}
