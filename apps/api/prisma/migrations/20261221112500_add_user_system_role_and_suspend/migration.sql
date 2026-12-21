-- CreateEnum
CREATE TYPE "SystemRole" AS ENUM ('USER', 'ADMIN');

-- AlterTable
ALTER TABLE "User"
ADD COLUMN "systemRole" "SystemRole" NOT NULL DEFAULT 'USER',
ADD COLUMN "isSuspended" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "User_systemRole_idx" ON "User"("systemRole");
