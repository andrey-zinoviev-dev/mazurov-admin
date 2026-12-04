export type LeafCategoryRef = {
  id: number;
  name: string;
};

export type LeafGroup<T> = {
  id: number;
  name: string;
  items: T[];
};

/** Groups items by leaf category, preserving first-seen order. */
export function groupByLeafCategory<T>(
  items: T[],
  getCategory: (item: T) => LeafCategoryRef,
): LeafGroup<T>[] {
  const groups: LeafGroup<T>[] = [];
  const indexById = new Map<number, number>();

  for (const item of items) {
    const category = getCategory(item);
    let index = indexById.get(category.id);
    if (index == null) {
      index = groups.length;
      indexById.set(category.id, index);
      groups.push({
        id: category.id,
        name: category.name,
        items: [],
      });
    }
    groups[index].items.push(item);
  }

  return groups;
}
