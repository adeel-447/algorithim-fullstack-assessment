-- CreateTable
CREATE TABLE "Replacement" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'approved',
    "escalationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Replacement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Replacement_orderId_idx" ON "Replacement"("orderId");

-- CreateIndex
CREATE INDEX "Replacement_escalationId_idx" ON "Replacement"("escalationId");

-- AddForeignKey
ALTER TABLE "Replacement" ADD CONSTRAINT "Replacement_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
