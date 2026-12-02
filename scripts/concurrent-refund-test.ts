/**
 * Fires two refunds at the same time against one order.
 * Expected: exactly one success; one safe failure; one row in Refund.
 *
 * Usage:
 *   DATABASE_URL=... npx tsx scripts/concurrent-refund-test.ts [orderNumber]
 */
import { prisma } from "../src/lib/db";
import { createRefundAtomic } from "../src/server/actions/refunds";

async function main() {
  const orderNumber = Number(process.argv[2] ?? 1047);

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { refunds: true },
  });

  if (!order) {
    throw new Error(`Order ${orderNumber} not found. Seed the database first.`);
  }

  if (order.refunds.length > 0) {
    await prisma.refund.delete({ where: { orderId: order.id } });
    console.log(`Cleared existing refund for order ${orderNumber}.`);
  }

  const [a, b] = await Promise.all([
    createRefundAtomic({
      orderId: order.id,
      amountCents: order.amountPaidCents,
      reason: "Concurrent test A",
    }),
    createRefundAtomic({
      orderId: order.id,
      amountCents: order.amountPaidCents,
      reason: "Concurrent test B",
    }),
  ]);

  const refunds = await prisma.refund.findMany({
    where: { orderId: order.id },
  });

  console.log("Result A:", a);
  console.log("Result B:", b);
  console.log("Refund rows:", refunds.length);

  const successes = [a, b].filter((r) => r.ok).length;
  if (successes !== 1 || refunds.length !== 1) {
    process.exitCode = 1;
    console.error("FAILED: expected exactly one successful refund.");
  } else {
    console.log("PASSED: exactly one refund succeeded.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
