-- CreateTable
CREATE TABLE `AuthSession` (
    `id` CHAR(36) NOT NULL,
    `userId` INTEGER NOT NULL,
    `passwordVersion` INTEGER NOT NULL,
    `refreshHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `AuthSession_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PushDevice` (
    `id` CHAR(36) NOT NULL,
    `target` VARCHAR(512) NOT NULL,
    `sessionId` CHAR(36) NOT NULL,

    UNIQUE INDEX `PushDevice_target_key`(`target`),
    INDEX `PushDevice_sessionId_idx`(`sessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BudgetPushAlert` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `budgetId` INTEGER NOT NULL,
    `year` INTEGER NOT NULL,
    `month` INTEGER NOT NULL,
    `threshold` INTEGER NOT NULL,

    UNIQUE INDEX `BudgetPushAlert_budgetId_year_month_threshold_key`(`budgetId`, `year`, `month`, `threshold`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BudgetPushDelivery` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `alertId` INTEGER NOT NULL,
    `deviceId` CHAR(36) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `nextTryAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,

    INDEX `BudgetPushDelivery_completedAt_nextTryAt_idx`(`completedAt`, `nextTryAt`),
    UNIQUE INDEX `BudgetPushDelivery_alertId_deviceId_key`(`alertId`, `deviceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AuthSession` ADD CONSTRAINT `AuthSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PushDevice` ADD CONSTRAINT `PushDevice_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `AuthSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BudgetPushAlert` ADD CONSTRAINT `BudgetPushAlert_budgetId_fkey` FOREIGN KEY (`budgetId`) REFERENCES `Budget`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BudgetPushDelivery` ADD CONSTRAINT `BudgetPushDelivery_alertId_fkey` FOREIGN KEY (`alertId`) REFERENCES `BudgetPushAlert`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BudgetPushDelivery` ADD CONSTRAINT `BudgetPushDelivery_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `PushDevice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

