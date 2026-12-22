-- CreateTable
CREATE TABLE `organization_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `organizationName` VARCHAR(150) NOT NULL DEFAULT 'LAZISMU',
    `shortName` VARCHAR(60) NOT NULL DEFAULT 'LAZISMU SAD',
    `tagline` VARCHAR(200) NULL DEFAULT 'Memberi Untuk Negeri',
    `address` VARCHAR(300) NULL,
    `phone` VARCHAR(60) NULL,
    `fax` VARCHAR(60) NULL,
    `email` VARCHAR(120) NULL,
    `website` VARCHAR(150) NULL,
    `logoUrl` VARCHAR(300) NULL,
    `legalDecree` VARCHAR(250) NULL,
    `receiptDisclaimerText` TEXT NULL,
    `reportPrayerText` TEXT NULL,
    `reportPrayerSource` VARCHAR(150) NULL,
    `reportThankYouText` TEXT NULL,
    `reportCsNote` VARCHAR(300) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `branches` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `address` VARCHAR(300) NULL,
    `city` VARCHAR(100) NULL,
    `province` VARCHAR(100) NULL,
    `phone` VARCHAR(50) NULL,
    `email` VARCHAR(100) NULL,
    `headName` VARCHAR(100) NULL,
    `headTitle` VARCHAR(100) NULL,
    `signatureUrl` VARCHAR(300) NULL,
    `areaCode` VARCHAR(30) NULL,
    `legacyId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `branches_code_key`(`code`),
    UNIQUE INDEX `branches_legacyId_key`(`legacyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `counters` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `branchId` INTEGER NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `counterType` ENUM('OFFICE', 'MALL_BOOTH', 'HOSPITAL', 'MOSQUE', 'MOBILE_PICKUP', 'EVENT', 'OTHER') NOT NULL DEFAULT 'OFFICE',
    `address` VARCHAR(300) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `radiusMeters` INTEGER NOT NULL DEFAULT 100,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `counters_code_key`(`code`),
    INDEX `counters_branchId_idx`(`branchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `directorates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `directorates_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `departments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `departments_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `positions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `positions_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employees` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nip` VARCHAR(30) NOT NULL,
    `fullName` VARCHAR(120) NOT NULL,
    `currentBranchId` INTEGER NOT NULL,
    `currentCounterId` INTEGER NULL,
    `directorateId` INTEGER NULL,
    `departmentId` INTEGER NULL,
    `positionId` INTEGER NULL,
    `managerId` INTEGER NULL,
    `phone` VARCHAR(40) NULL,
    `email` VARCHAR(120) NULL,
    `joinDate` DATE NULL,
    `endDate` DATE NULL,
    `employmentStatus` ENUM('ACTIVE', 'CONTRACT', 'PROBATION', 'INACTIVE', 'RESIGNED') NOT NULL DEFAULT 'ACTIVE',
    `photoUrl` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `employees_nip_key`(`nip`),
    INDEX `employees_currentBranchId_idx`(`currentBranchId`),
    INDEX `employees_currentCounterId_idx`(`currentCounterId`),
    INDEX `employees_directorateId_idx`(`directorateId`),
    INDEX `employees_managerId_idx`(`managerId`),
    INDEX `employees_employmentStatus_idx`(`employmentStatus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employeeId` INTEGER NULL,
    `username` VARCHAR(50) NOT NULL,
    `fullName` VARCHAR(120) NULL,
    `email` VARCHAR(120) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `currentBranchId` INTEGER NULL,
    `currentCounterId` INTEGER NULL,
    `activeFrom` DATE NULL,
    `activeUntil` DATE NULL,
    `photoUrl` VARCHAR(300) NULL,
    `signatureUrl` VARCHAR(300) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `legacyId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_employeeId_key`(`employeeId`),
    UNIQUE INDEX `users_username_key`(`username`),
    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `users_legacyId_key`(`legacyId`),
    INDEX `users_currentBranchId_idx`(`currentBranchId`),
    INDEX `users_currentCounterId_idx`(`currentCounterId`),
    INDEX `users_activeFrom_activeUntil_idx`(`activeFrom`, `activeUntil`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_placements` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `branchId` INTEGER NOT NULL,
    `counterId` INTEGER NULL,
    `startDate` DATE NOT NULL,
    `endDate` DATE NULL,
    `isCurrent` BOOLEAN NOT NULL DEFAULT true,
    `notes` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_placements_userId_isCurrent_idx`(`userId`, `isCurrent`),
    INDEX `user_placements_branchId_counterId_idx`(`branchId`, `counterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `description` VARCHAR(250) NULL,
    `scopeLevel` ENUM('NATIONAL', 'BRANCH', 'COUNTER') NOT NULL DEFAULT 'BRANCH',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(80) NOT NULL,
    `module` VARCHAR(50) NOT NULL,
    `description` VARCHAR(200) NULL,

    UNIQUE INDEX `permissions_code_key`(`code`),
    INDEX `permissions_module_idx`(`module`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_permissions` (
    `roleId` INTEGER NOT NULL,
    `permissionId` INTEGER NOT NULL,

    PRIMARY KEY (`roleId`, `permissionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_roles` (
    `userId` INTEGER NOT NULL,
    `roleId` INTEGER NOT NULL,

    PRIMARY KEY (`userId`, `roleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `data_sources` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `legacyId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `data_sources_name_key`(`name`),
    UNIQUE INDEX `data_sources_legacyId_key`(`legacyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `priorities` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `priorities_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `occupations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,
    `legacyId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `occupations_name_key`(`name`),
    UNIQUE INDEX `occupations_legacyId_key`(`legacyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `educations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,
    `legacyId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `educations_name_key`(`name`),
    UNIQUE INDEX `educations_legacyId_key`(`legacyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fund_types` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `category` VARCHAR(40) NOT NULL,
    `description` VARCHAR(250) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `fund_types_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaigns` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `fundTypeId` INTEGER NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `targetAmount` DECIMAL(18, 2) NULL,
    `startDate` DATE NULL,
    `endDate` DATE NULL,
    `legacyId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `campaigns_code_key`(`code`),
    UNIQUE INDEX `campaigns_legacyId_key`(`legacyId`),
    INDEX `campaigns_fundTypeId_idx`(`fundTypeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_channels` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `group` ENUM('CASH', 'BANK', 'DIGITAL', 'CROWDFUNDING', 'PAYROLL') NOT NULL DEFAULT 'BANK',
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `payment_channels_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `branchId` INTEGER NOT NULL,
    `bankName` VARCHAR(80) NOT NULL,
    `accountNumber` VARCHAR(60) NOT NULL,
    `accountHolder` VARCHAR(150) NOT NULL DEFAULT 'LAZISMU',
    `currency` VARCHAR(10) NOT NULL DEFAULT 'IDR',
    `defaultFundTypeId` INTEGER NULL,
    `legacyViaIds` VARCHAR(120) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bank_accounts_accountNumber_key`(`accountNumber`),
    INDEX `bank_accounts_branchId_idx`(`branchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `prospects` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `branchId` INTEGER NOT NULL,
    `counterId` INTEGER NULL,
    `dataSourceId` INTEGER NULL,
    `assignedEmployeeId` INTEGER NULL,
    `name` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(50) NULL,
    `phoneNormalized` VARCHAR(30) NULL,
    `telephone` VARCHAR(50) NULL,
    `email` VARCHAR(150) NULL,
    `address` VARCHAR(400) NULL,
    `city` VARCHAR(100) NULL,
    `postalCode` VARCHAR(15) NULL,
    `status` ENUM('NEW', 'CONTACTED', 'INTERESTED', 'CONVERTED', 'INVALID') NOT NULL DEFAULT 'NEW',
    `notes` VARCHAR(300) NULL,
    `legacyId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `prospects_legacyId_key`(`legacyId`),
    INDEX `prospects_branchId_status_idx`(`branchId`, `status`),
    INDEX `prospects_phoneNormalized_idx`(`phoneNormalized`),
    INDEX `prospects_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donor_code_sequences` (
    `year` INTEGER NOT NULL,
    `lastNumber` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`year`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donors` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `donorCode` VARCHAR(30) NOT NULL,
    `prospectId` INTEGER NULL,
    `branchId` INTEGER NOT NULL,
    `dataSourceId` INTEGER NULL,
    `priorityId` INTEGER NULL,
    `occupationId` INTEGER NULL,
    `educationId` INTEGER NULL,
    `donorType` ENUM('INDIVIDUAL', 'CORPORATE') NOT NULL DEFAULT 'INDIVIDUAL',
    `name` VARCHAR(150) NOT NULL,
    `publicationName` VARCHAR(150) NULL,
    `gender` VARCHAR(10) NULL,
    `birthPlace` VARCHAR(80) NULL,
    `birthDate` DATE NULL,
    `phone` VARCHAR(50) NULL,
    `phoneNormalized` VARCHAR(30) NULL,
    `secondaryPhone` VARCHAR(50) NULL,
    `email` VARCHAR(200) NULL,
    `homeAddress` VARCHAR(400) NULL,
    `homeCity` VARCHAR(100) NULL,
    `homeProvince` VARCHAR(100) NULL,
    `homePostalCode` VARCHAR(15) NULL,
    `country` VARCHAR(100) NOT NULL DEFAULT 'Indonesia',
    `officeAddress` VARCHAR(400) NULL,
    `officeCity` VARCHAR(100) NULL,
    `officeProvince` VARCHAR(100) NULL,
    `npwz` VARCHAR(60) NULL,
    `npwp` VARCHAR(60) NULL,
    `bankName` VARCHAR(80) NULL,
    `bankAccountNumber` VARCHAR(100) NULL,
    `bankTagging` VARCHAR(300) NULL,
    `reportViaEmail` BOOLEAN NOT NULL DEFAULT false,
    `reportViaPrint` BOOLEAN NOT NULL DEFAULT true,
    `emailOptOut` BOOLEAN NOT NULL DEFAULT false,
    `legacyKdCc` VARCHAR(30) NULL,
    `legacyId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `donors_donorCode_key`(`donorCode`),
    UNIQUE INDEX `donors_prospectId_key`(`prospectId`),
    UNIQUE INDEX `donors_legacyId_key`(`legacyId`),
    INDEX `donors_branchId_idx`(`branchId`),
    INDEX `donors_phoneNormalized_idx`(`phoneNormalized`),
    INDEX `donors_name_idx`(`name`),
    INDEX `donors_legacyKdCc_idx`(`legacyKdCc`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `interaction_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `prospectId` INTEGER NULL,
    `donorId` INTEGER NULL,
    `employeeId` INTEGER NULL,
    `counterId` INTEGER NULL,
    `channel` ENUM('PHONE', 'WHATSAPP', 'VISIT', 'EMAIL', 'EVENT') NOT NULL DEFAULT 'PHONE',
    `interactionAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `activity` VARCHAR(300) NULL,
    `result` VARCHAR(300) NULL,
    `callStatus` VARCHAR(50) NULL,
    `followUpStatus` ENUM('OPEN', 'FOLLOW_UP', 'CLOSED') NOT NULL DEFAULT 'FOLLOW_UP',
    `nextFollowUpAt` DATETIME(3) NULL,
    `legacyOfficer` VARCHAR(60) NULL,
    `legacyId` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `interaction_logs_prospectId_interactionAt_idx`(`prospectId`, `interactionAt`),
    INDEX `interaction_logs_donorId_interactionAt_idx`(`donorId`, `interactionAt`),
    INDEX `interaction_logs_employeeId_idx`(`employeeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donor_commitments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `donorId` INTEGER NOT NULL,
    `fundTypeId` INTEGER NOT NULL,
    `campaignId` INTEGER NULL,
    `amount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `billingDay` INTEGER NOT NULL DEFAULT 1,
    `frequency` VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    `notes` VARCHAR(250) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `donor_commitments_donorId_idx`(`donorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `receiptNumber` VARCHAR(40) NOT NULL,
    `branchId` INTEGER NOT NULL,
    `counterId` INTEGER NULL,
    `fundraiserId` INTEGER NULL,
    `donorId` INTEGER NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `donationDate` DATETIME(3) NOT NULL,
    `totalAmount` DECIMAL(18, 2) NOT NULL,
    `uniqueCode` INTEGER NULL,
    `paymentChannelId` INTEGER NOT NULL,
    `bankAccountId` INTEGER NULL,
    `proofNumber` VARCHAR(120) NULL,
    `voucherNumber` VARCHAR(60) NULL,
    `notes` VARCHAR(300) NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('NEW', 'REQUEST_VOID', 'VOID', 'REQUEST_SETTLE', 'SETTLE', 'REQUEST_RECLASSIFY') NOT NULL DEFAULT 'NEW',
    `createdById` INTEGER NULL,
    `voidReason` VARCHAR(300) NULL,
    `voidRequestedById` INTEGER NULL,
    `voidRequestedAt` DATETIME(3) NULL,
    `voidApprovedById` INTEGER NULL,
    `voidApprovedAt` DATETIME(3) NULL,
    `settledById` INTEGER NULL,
    `settledAt` DATETIME(3) NULL,
    `claimedAt` DATETIME(3) NULL,
    `claimedById` INTEGER NULL,
    `claimNotes` VARCHAR(300) NULL,
    `legacyTrxCode` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `donations_receiptNumber_key`(`receiptNumber`),
    INDEX `donations_branchId_donationDate_idx`(`branchId`, `donationDate`),
    INDEX `donations_counterId_donationDate_idx`(`counterId`, `donationDate`),
    INDEX `donations_donorId_donationDate_idx`(`donorId`, `donationDate`),
    INDEX `donations_fundraiserId_idx`(`fundraiserId`),
    INDEX `donations_isAnonymous_idx`(`isAnonymous`),
    INDEX `donations_status_idx`(`status`),
    INDEX `donations_donationDate_idx`(`donationDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donation_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `donationId` INTEGER NOT NULL,
    `fundTypeId` INTEGER NOT NULL,
    `campaignId` INTEGER NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `notes` VARCHAR(250) NULL,

    INDEX `donation_items_donationId_idx`(`donationId`),
    INDEX `donation_items_fundTypeId_idx`(`fundTypeId`),
    INDEX `donation_items_campaignId_idx`(`campaignId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bank_mutations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `bankAccountId` INTEGER NOT NULL,
    `mutationDate` DATETIME(3) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `allocatedAmount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `description` VARCHAR(400) NOT NULL,
    `referenceNo` VARCHAR(100) NULL,
    `batchCode` VARCHAR(50) NULL,
    `classification` ENUM('UNCLASSIFIED', 'DONATION', 'CASH_DEPOSIT', 'INTERNAL_TRANSFER', 'OTHER_INCOME') NOT NULL DEFAULT 'UNCLASSIFIED',
    `reconciliationStatus` ENUM('UNMATCHED', 'PARTIAL', 'MATCHED', 'IGNORED') NOT NULL DEFAULT 'UNMATCHED',
    `notes` VARCHAR(300) NULL,
    `importedById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `bank_mutations_bankAccountId_mutationDate_idx`(`bankAccountId`, `mutationDate`),
    INDEX `bank_mutations_reconciliationStatus_idx`(`reconciliationStatus`),
    INDEX `bank_mutations_classification_idx`(`classification`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donation_mutation_allocations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `bankMutationId` INTEGER NOT NULL,
    `donationId` INTEGER NOT NULL,
    `allocatedAmount` DECIMAL(18, 2) NOT NULL,
    `matchedById` INTEGER NULL,
    `matchedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `notes` VARCHAR(250) NULL,

    INDEX `donation_mutation_allocations_donationId_idx`(`donationId`),
    UNIQUE INDEX `donation_mutation_allocations_bankMutationId_donationId_key`(`bankMutationId`, `donationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_deposits` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `depositNumber` VARCHAR(40) NOT NULL,
    `branchId` INTEGER NOT NULL,
    `counterId` INTEGER NULL,
    `depositedById` INTEGER NULL,
    `bankAccountId` INTEGER NOT NULL,
    `bankMutationId` INTEGER NULL,
    `depositDate` DATETIME(3) NOT NULL,
    `totalAmount` DECIMAL(18, 2) NOT NULL,
    `slipFileUrl` VARCHAR(300) NULL,
    `status` ENUM('SUBMITTED', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'SUBMITTED',
    `verifiedById` INTEGER NULL,
    `verifiedAt` DATETIME(3) NULL,
    `rejectionReason` VARCHAR(300) NULL,
    `notes` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cash_deposits_depositNumber_key`(`depositNumber`),
    UNIQUE INDEX `cash_deposits_bankMutationId_key`(`bankMutationId`),
    INDEX `cash_deposits_branchId_depositDate_idx`(`branchId`, `depositDate`),
    INDEX `cash_deposits_counterId_idx`(`counterId`),
    INDEX `cash_deposits_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_deposit_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cashDepositId` INTEGER NOT NULL,
    `donationId` INTEGER NOT NULL,

    UNIQUE INDEX `cash_deposit_items_donationId_key`(`donationId`),
    INDEX `cash_deposit_items_cashDepositId_idx`(`cashDepositId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `donation_confirmations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `confirmationCode` VARCHAR(40) NOT NULL,
    `branchId` INTEGER NOT NULL,
    `donorId` INTEGER NULL,
    `donorName` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(40) NULL,
    `email` VARCHAR(120) NULL,
    `transferDate` DATETIME(3) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `fundTypeId` INTEGER NULL,
    `bankAccountId` INTEGER NULL,
    `proofFileUrl` VARCHAR(300) NULL,
    `notes` VARCHAR(300) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `linkedDonationId` INTEGER NULL,
    `reviewedById` INTEGER NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `donation_confirmations_confirmationCode_key`(`confirmationCode`),
    UNIQUE INDEX `donation_confirmations_linkedDonationId_key`(`linkedDonationId`),
    INDEX `donation_confirmations_branchId_status_idx`(`branchId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NULL,
    `action` VARCHAR(60) NOT NULL,
    `entityType` VARCHAR(60) NOT NULL,
    `entityId` VARCHAR(60) NULL,
    `summary` VARCHAR(300) NOT NULL,
    `oldValues` JSON NULL,
    `newValues` JSON NULL,
    `ipAddress` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `smtpHost` VARCHAR(150) NULL,
    `smtpPort` INTEGER NOT NULL DEFAULT 587,
    `smtpSecure` BOOLEAN NOT NULL DEFAULT false,
    `smtpUser` VARCHAR(150) NULL,
    `smtpPass` VARCHAR(255) NULL,
    `fromName` VARCHAR(120) NOT NULL DEFAULT 'LAZISMU',
    `fromEmail` VARCHAR(150) NULL,
    `replyTo` VARCHAR(150) NULL,
    `delayMs` INTEGER NOT NULL DEFAULT 1000,
    `defaultSubject` VARCHAR(250) NOT NULL DEFAULT 'Laporan Donasi Periode {periode} - {nama_organisasi}',
    `defaultBody` TEXT NULL,
    `receiptSubject` VARCHAR(250) NOT NULL DEFAULT 'Kuitansi Donasi #{no_kuitansi} - {nama_organisasi}',
    `receiptBody` TEXT NULL,
    `publicBaseUrl` VARCHAR(300) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_batches` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `type` ENUM('REPORT', 'CAMPAIGN') NOT NULL DEFAULT 'REPORT',
    `dateFrom` DATE NULL,
    `dateTo` DATE NULL,
    `fundTypeIdsJson` TEXT NULL,
    `campaignIdsJson` TEXT NULL,
    `fundTypeSummary` VARCHAR(300) NULL,
    `branchId` INTEGER NULL,
    `subjectTemplate` VARCHAR(250) NOT NULL,
    `bodyTemplate` TEXT NOT NULL,
    `bannerUrl` VARCHAR(500) NULL,
    `attachmentsJson` TEXT NULL,
    `status` ENUM('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `totalRecipients` INTEGER NOT NULL DEFAULT 0,
    `sentCount` INTEGER NOT NULL DEFAULT 0,
    `failedCount` INTEGER NOT NULL DEFAULT 0,
    `createdById` INTEGER NULL,
    `startedAt` DATETIME(3) NULL,
    `finishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `email_batches_status_idx`(`status`),
    INDEX `email_batches_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_batch_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `batchId` INTEGER NOT NULL,
    `donorId` INTEGER NOT NULL,
    `donorCode` VARCHAR(30) NOT NULL,
    `donorName` VARCHAR(150) NOT NULL,
    `recipientEmail` VARCHAR(200) NOT NULL,
    `donationCount` INTEGER NOT NULL DEFAULT 0,
    `totalAmount` DECIMAL(18, 2) NOT NULL DEFAULT 0,
    `status` ENUM('PENDING', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `errorMessage` VARCHAR(500) NULL,
    `messageId` VARCHAR(200) NULL,
    `sentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `email_batch_items_batchId_status_idx`(`batchId`, `status`),
    INDEX `email_batch_items_donorId_idx`(`donorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `counters` ADD CONSTRAINT `counters_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_currentBranchId_fkey` FOREIGN KEY (`currentBranchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_currentCounterId_fkey` FOREIGN KEY (`currentCounterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_directorateId_fkey` FOREIGN KEY (`directorateId`) REFERENCES `directorates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_positionId_fkey` FOREIGN KEY (`positionId`) REFERENCES `positions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_managerId_fkey` FOREIGN KEY (`managerId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_currentBranchId_fkey` FOREIGN KEY (`currentBranchId`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_currentCounterId_fkey` FOREIGN KEY (`currentCounterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_placements` ADD CONSTRAINT `user_placements_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_placements` ADD CONSTRAINT `user_placements_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_placements` ADD CONSTRAINT `user_placements_counterId_fkey` FOREIGN KEY (`counterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permissionId_fkey` FOREIGN KEY (`permissionId`) REFERENCES `permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaigns` ADD CONSTRAINT `campaigns_fundTypeId_fkey` FOREIGN KEY (`fundTypeId`) REFERENCES `fund_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bank_accounts` ADD CONSTRAINT `bank_accounts_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bank_accounts` ADD CONSTRAINT `bank_accounts_defaultFundTypeId_fkey` FOREIGN KEY (`defaultFundTypeId`) REFERENCES `fund_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `prospects` ADD CONSTRAINT `prospects_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `prospects` ADD CONSTRAINT `prospects_counterId_fkey` FOREIGN KEY (`counterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `prospects` ADD CONSTRAINT `prospects_dataSourceId_fkey` FOREIGN KEY (`dataSourceId`) REFERENCES `data_sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `prospects` ADD CONSTRAINT `prospects_assignedEmployeeId_fkey` FOREIGN KEY (`assignedEmployeeId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donors` ADD CONSTRAINT `donors_prospectId_fkey` FOREIGN KEY (`prospectId`) REFERENCES `prospects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donors` ADD CONSTRAINT `donors_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donors` ADD CONSTRAINT `donors_dataSourceId_fkey` FOREIGN KEY (`dataSourceId`) REFERENCES `data_sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donors` ADD CONSTRAINT `donors_priorityId_fkey` FOREIGN KEY (`priorityId`) REFERENCES `priorities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donors` ADD CONSTRAINT `donors_occupationId_fkey` FOREIGN KEY (`occupationId`) REFERENCES `occupations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donors` ADD CONSTRAINT `donors_educationId_fkey` FOREIGN KEY (`educationId`) REFERENCES `educations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interaction_logs` ADD CONSTRAINT `interaction_logs_prospectId_fkey` FOREIGN KEY (`prospectId`) REFERENCES `prospects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interaction_logs` ADD CONSTRAINT `interaction_logs_donorId_fkey` FOREIGN KEY (`donorId`) REFERENCES `donors`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interaction_logs` ADD CONSTRAINT `interaction_logs_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `interaction_logs` ADD CONSTRAINT `interaction_logs_counterId_fkey` FOREIGN KEY (`counterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donor_commitments` ADD CONSTRAINT `donor_commitments_donorId_fkey` FOREIGN KEY (`donorId`) REFERENCES `donors`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donor_commitments` ADD CONSTRAINT `donor_commitments_fundTypeId_fkey` FOREIGN KEY (`fundTypeId`) REFERENCES `fund_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donor_commitments` ADD CONSTRAINT `donor_commitments_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_counterId_fkey` FOREIGN KEY (`counterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_fundraiserId_fkey` FOREIGN KEY (`fundraiserId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_donorId_fkey` FOREIGN KEY (`donorId`) REFERENCES `donors`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_paymentChannelId_fkey` FOREIGN KEY (`paymentChannelId`) REFERENCES `payment_channels`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_bankAccountId_fkey` FOREIGN KEY (`bankAccountId`) REFERENCES `bank_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_claimedById_fkey` FOREIGN KEY (`claimedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_voidRequestedById_fkey` FOREIGN KEY (`voidRequestedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_voidApprovedById_fkey` FOREIGN KEY (`voidApprovedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donations` ADD CONSTRAINT `donations_settledById_fkey` FOREIGN KEY (`settledById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_items` ADD CONSTRAINT `donation_items_donationId_fkey` FOREIGN KEY (`donationId`) REFERENCES `donations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_items` ADD CONSTRAINT `donation_items_fundTypeId_fkey` FOREIGN KEY (`fundTypeId`) REFERENCES `fund_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_items` ADD CONSTRAINT `donation_items_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bank_mutations` ADD CONSTRAINT `bank_mutations_bankAccountId_fkey` FOREIGN KEY (`bankAccountId`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bank_mutations` ADD CONSTRAINT `bank_mutations_importedById_fkey` FOREIGN KEY (`importedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_mutation_allocations` ADD CONSTRAINT `donation_mutation_allocations_bankMutationId_fkey` FOREIGN KEY (`bankMutationId`) REFERENCES `bank_mutations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_mutation_allocations` ADD CONSTRAINT `donation_mutation_allocations_donationId_fkey` FOREIGN KEY (`donationId`) REFERENCES `donations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_mutation_allocations` ADD CONSTRAINT `donation_mutation_allocations_matchedById_fkey` FOREIGN KEY (`matchedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposits` ADD CONSTRAINT `cash_deposits_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposits` ADD CONSTRAINT `cash_deposits_counterId_fkey` FOREIGN KEY (`counterId`) REFERENCES `counters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposits` ADD CONSTRAINT `cash_deposits_depositedById_fkey` FOREIGN KEY (`depositedById`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposits` ADD CONSTRAINT `cash_deposits_bankAccountId_fkey` FOREIGN KEY (`bankAccountId`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposits` ADD CONSTRAINT `cash_deposits_bankMutationId_fkey` FOREIGN KEY (`bankMutationId`) REFERENCES `bank_mutations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposits` ADD CONSTRAINT `cash_deposits_verifiedById_fkey` FOREIGN KEY (`verifiedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposit_items` ADD CONSTRAINT `cash_deposit_items_cashDepositId_fkey` FOREIGN KEY (`cashDepositId`) REFERENCES `cash_deposits`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_deposit_items` ADD CONSTRAINT `cash_deposit_items_donationId_fkey` FOREIGN KEY (`donationId`) REFERENCES `donations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_confirmations` ADD CONSTRAINT `donation_confirmations_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_confirmations` ADD CONSTRAINT `donation_confirmations_donorId_fkey` FOREIGN KEY (`donorId`) REFERENCES `donors`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_confirmations` ADD CONSTRAINT `donation_confirmations_fundTypeId_fkey` FOREIGN KEY (`fundTypeId`) REFERENCES `fund_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_confirmations` ADD CONSTRAINT `donation_confirmations_bankAccountId_fkey` FOREIGN KEY (`bankAccountId`) REFERENCES `bank_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_confirmations` ADD CONSTRAINT `donation_confirmations_linkedDonationId_fkey` FOREIGN KEY (`linkedDonationId`) REFERENCES `donations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `donation_confirmations` ADD CONSTRAINT `donation_confirmations_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `email_batches` ADD CONSTRAINT `email_batches_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `email_batch_items` ADD CONSTRAINT `email_batch_items_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `email_batches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `email_batch_items` ADD CONSTRAINT `email_batch_items_donorId_fkey` FOREIGN KEY (`donorId`) REFERENCES `donors`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- CreateTable
CREATE TABLE `email_segments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `mode` VARCHAR(20) NOT NULL DEFAULT 'REPORT',
    `criteriaJson` TEXT NOT NULL,
    `createdById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
