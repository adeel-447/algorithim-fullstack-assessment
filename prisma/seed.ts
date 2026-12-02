import { PrismaClient, OrderStatus } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.actionLog.deleteMany();
  await prisma.agentToolCall.deleteMany();
  await prisma.agentRun.deleteMany();
  await prisma.escalation.deleteMany();
  await prisma.replacement.deleteMany();
  await prisma.refund.deleteMany();
  await prisma.supportRequest.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();

  const alice = await prisma.customer.create({
    data: {
      email: "alice@example.com",
      name: "Alice Nguyen",
    },
  });

  const bob = await prisma.customer.create({
    data: {
      email: "bob@example.com",
      name: "Bob Martinez",
    },
  });

  const cara = await prisma.customer.create({
    data: {
      email: "cara@example.com",
      name: "Cara Patel",
    },
  });

  await prisma.order.createMany({
    data: [
      {
        orderNumber: 1043,
        customerId: alice.id,
        status: OrderStatus.delivered,
        amountPaidCents: 12999,
        itemSummary: "Wireless headphones",
        shippedAt: new Date("2026-02-10T12:00:00Z"),
      },
      {
        orderNumber: 1044,
        customerId: alice.id,
        status: OrderStatus.pending,
        amountPaidCents: 4599,
        itemSummary: "USB-C hub",
      },
      {
        orderNumber: 1045,
        customerId: bob.id,
        status: OrderStatus.processing,
        amountPaidCents: 8999,
        itemSummary: "Running shoes",
      },
      {
        orderNumber: 1046,
        customerId: bob.id,
        status: OrderStatus.shipped,
        amountPaidCents: 21999,
        itemSummary: "Mechanical keyboard",
        shippedAt: new Date("2026-02-28T09:30:00Z"),
      },
      {
        orderNumber: 1047,
        customerId: cara.id,
        status: OrderStatus.delivered,
        amountPaidCents: 6499,
        itemSummary: "Desk lamp",
        shippedAt: new Date("2026-01-20T15:00:00Z"),
      },
      {
        orderNumber: 1048,
        customerId: cara.id,
        status: OrderStatus.pending,
        amountPaidCents: 15999,
        itemSummary: "Office chair",
      },
    ],
  });

  console.log("Seeded customers and orders (1043–1048).");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
