import { getInventarizationItems } from "@/lib/inventarizations-query";
import type { InventarizationItemView } from "@/lib/inventarization-display";
import { groupByLeafCategory } from "@/helpers/group-by-leaf";
import {
  LeafCategorySection,
  LeafCategorySections,
} from "../LeafCategorySections/LeafCategorySections";
import InventarizationFocus from "./InventarizationFocus";
import InventarizationItemEditor from "./InventarizationItemEditor";
import styles from "./inventarization-items-list.module.css";

interface InventarizationItemsListProps {
  inventarizationId: bigint;
  categoryId: number;
  view?: InventarizationItemView;
  focusItemId?: string;
  canEdit?: boolean;
}

export default async function InventarizationItemsList({
  inventarizationId,
  categoryId,
  view = "all",
  focusItemId,
  canEdit = true,
}: InventarizationItemsListProps) {
  const items = await getInventarizationItems(
    inventarizationId,
    categoryId,
    view,
  );
  const editorKey = `${inventarizationId}:${categoryId}:${view}`;

  if (items.length === 0) {
    return (
      <p className={styles.empty} tabIndex={-1} data-inventarization-empty>
        {view === "unchecked"
          ? "нет непроверенных позиций в этой категории"
          : view === "remarks"
            ? "нет позиций с замечаниями в этой категории"
            : "в этой категории нет позиций"}
      </p>
    );
  }

  const groups = groupByLeafCategory(items, (item) => item.product.category);

  return (
    <LeafCategorySections key={editorKey}>
      <InventarizationFocus focusItemId={focusItemId} />

      {groups.map((group) => {
        const checked = group.items.filter(
          (item) => item.actualQty != null,
        ).length;
        const total = group.items.length;
        const percentValue = total > 0 ? Math.round((checked / total) * 100) : 0;

        return (
          <LeafCategorySection
            key={group.id}
            title={group.name}
            progressPercent={percentValue}
            meta={
              <p className={styles.sectionProgress}>
                <span className={styles.sectionCount}>
                  {checked}/{total}
                </span>
              </p>
            }
          >
            <ul className={styles.list}>
              {group.items.map((item) => (
                <li
                  key={item.id.toString()}
                  id={`inv-item-${item.id.toString()}`}
                  className={styles.item}
                >
                  <InventarizationItemEditor
                    itemId={item.id.toString()}
                    productId={item.product.id}
                    productName={item.product.name}
                    expectedStock={item.product.stock}
                    actualQty={item.actualQty}
                    comment={item.comment}
                    canEdit={canEdit}
                  />
                </li>
              ))}
            </ul>
          </LeafCategorySection>
        );
      })}
    </LeafCategorySections>
  );
}
