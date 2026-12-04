import { formatProductKit } from "@/lib/product-kit";
import styles from "./equipment-list.module.css";

type ProductKitValueProps = {
  kit: string | null;
};

export function ProductKitValue({ kit }: ProductKitValueProps) {
  const items = formatProductKit(kit);
  if (items.length === 0) {
    return <>—</>;
  }

  return (
    <ul className={styles.kitList}>
      {items.map((item, index) => (
        <li key={`${item}-${index}`}>{item}</li>
      ))}
    </ul>
  );
}
