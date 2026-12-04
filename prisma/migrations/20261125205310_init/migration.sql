-- CreateTable
CREATE TABLE `inventarizations` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `date` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `inspector` VARCHAR(255) NOT NULL,
    `status` ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `comment` TEXT NULL,

    INDEX `inventarizations_status_idx`(`status`),
    INDEX `inventarizations_date_idx`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventarization_items` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `inventarization_id` BIGINT NOT NULL,
    `product_id` INTEGER NOT NULL,
    `actual_qty` INTEGER NULL,
    `comment` TEXT NULL,

    INDEX `inventarization_items_product_id_idx`(`product_id`),
    UNIQUE INDEX `inventarization_items_inventarization_id_product_id_key`(`inventarization_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `inventarization_items` ADD CONSTRAINT `inventarization_items_inventarization_id_fkey` FOREIGN KEY (`inventarization_id`) REFERENCES `inventarizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventarization_items` ADD CONSTRAINT `inventarization_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
