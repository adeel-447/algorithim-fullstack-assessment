/**
 * Simulates two reviewers approving the same escalation at once.
 * Expected: exactly one success; second gets ALREADY_RESOLVED.
 *
 * Usage:
 *   DATABASE_URL=... npx tsx scripts/concurrent-approve-test.ts <escalationId>
 */
import { approveEscalation } from "../src/server/support/reviewEscalation";
import { prisma } from "../src/lib/db";

async function main() {
  const escalationId = process.argv[2];
  if (!escalationId) {
    throw new Error("Pass an escalation id that is currently pending.");
  }

  const [a, b] = await Promise.all([
    approveEscalation({ escalationId, reviewNote: "Reviewer A" }),
    approveEscalation({ escalationId, reviewNote: "Reviewer B" }),
  ]);

  console.log("Result A:", a);
  console.log("Result B:", b);

  const successes = [a, b].filter((r) => r.ok).length;
  if (successes !== 1) {
    process.exitCode = 1;
    console.error("FAILED: expected exactly one successful approval.");
  } else {
    console.log("PASSED: exactly one approval succeeded.");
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
