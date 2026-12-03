ALTER TABLE `User`
    ADD COLUMN `passwordResetCodeHash` VARCHAR(191) NULL,
    ADD COLUMN `passwordResetExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `passwordResetAttempts` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `passwordVersion` INTEGER NOT NULL DEFAULT 0;
