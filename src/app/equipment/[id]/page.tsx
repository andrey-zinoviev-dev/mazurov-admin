import { getProductById } from "@/lib/products-query";
import { getLeafCategories } from "@/lib/categories";
import { requireAuth } from "@/lib/auth";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ProductEditForm } from "./ProductEditForm";
import styles from "./page.module.css";

export default async function EquipmentPage({ params }: PageProps<"/equipment/[id]">) {
    await requireAuth();
    const { id } = await params;
    const productId = Number(id);
    if (!/^\d+$/.test(id) || !Number.isInteger(productId) || productId <= 0 || productId > 2_147_483_647) {
        notFound();
    }
    const [product, categories] = await Promise.all([
        getProductById(productId),
        getLeafCategories(),
    ]);
    if (!product) notFound();
    const backHref = product.category.parentId === null
        ? "/equipment"
        : `/equipment?categoryId=${product.category.parentId}`;

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <Link href={backHref} className={styles.backLink}>← оборудование</Link>
                <h1>{product.name}</h1>
                <p className={styles.id}>ID: {product.id}</p>
            </header>
            <div className={styles.content}>
                <div className={styles.photo}>
                    <Image
                        src={`https://storage.yandexcloud.net/mazurovbucket/${product.id}.jpg`}
                        alt={product.name}
                        width={320}
                        height={320}
                        sizes="(max-width: 1024px) 140px, 240px"
                        className={styles.image}
                    />
                </div>
                <ProductEditForm
                    key={product.id}
                    productId={product.id}
                    initialProduct={{
                        name: product.name,
                        categoryId: product.categoryId,
                        price: product.price.toFixed(2),
                        stock: product.stock,
                        kit: product.kit,
                    }}
                    categories={categories}
                />
            </div>
        </div>
    );
}
