import Link from "next/link";
import { getRootCategories } from "@/lib/categories";
import EquipmentList from "@/components/EquipmentList/EquipmentList";
import RootCategoryNav from "@/components/RootCategoryNav/RootCategoryNav";
import { parseCategoryId } from "@/helpers/equipment";
import styles from "./page.module.css";

export default async function EquipmentPage({ searchParams }: PageProps<"/equipment">) {
    const parentCategories = await getRootCategories();
    const params = await searchParams;
    const requestedCategoryId = parseCategoryId(params.categoryId, parentCategories[0]?.id ?? 0);
    const categoryId = parentCategories.some((category) => category.id === requestedCategoryId)
        ? requestedCategoryId
        : parentCategories[0]?.id;

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <div className={styles.heading}>
                    <h1>Учет оборудования</h1>
                    <nav className={styles.viewNav} aria-label="Режим учета оборудования">
                        <Link
                            href="/equipment"
                            className={styles.viewLink}
                            aria-current="page"
                        >
                            товары
                        </Link>
                        <Link href="/equipment/categories" className={styles.viewLink}>
                            категории
                        </Link>
                    </nav>
                </div>
                <Link
                    href={categoryId === undefined ? "/equipment/categories/new" : "/equipment/new"}
                    className={styles.createLink}
                >
                    {categoryId === undefined ? "добавить раздел" : "добавить товар"}
                </Link>
            </div>
            {categoryId === undefined ? (
                <p className={styles.empty}>
                    Оборудования пока нет. Добавьте раздел и подкатегорию, затем создайте товар.
                </p>
            ) : (
                <>
                    <RootCategoryNav
                        categories={parentCategories}
                        activeCategoryId={categoryId}
                        hrefForCategory={(id) => `/equipment?categoryId=${id}`}
                    />
                    <EquipmentList categoryId={categoryId} />
                </>
            )}
        </div>
    );
}
