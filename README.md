# Support Operations Console

Full-stack assessment app: OpenRouter tool-calling agent + human support dashboard.

## Stack

- TypeScript / Next.js (App Router)
- PostgreSQL + Prisma
- OpenRouter via Vercel AI SDK (`@ai-sdk/openai`) — real multi-step tool loop

## Setup

1. Copy env:

```bash
cp .env.example .env
```

2. Set:

- `DATABASE_URL`
- `OPENROUTER_API_KEY`
- optional `OPENROUTER_MODEL` (default `google/gemini-2.5-flash`)

3. Install, migrate, seed, run:

```bash
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

App: [http://localhost:3000](http://localhost:3000)

## Screenshots

### Review queue

Submit a customer request and send it to the agent.

![Review queue](./docs/screenshots/queue.png)

### Incoming requests

Queue of escalated, resolved, auto-resolved, and rejected requests with attention icons.

![Incoming requests](./docs/screenshots/incoming-requests.png)

### Escalation review

Human reviewers see the request, proposed action, and can approve or reject once.

![Escalation review](./docs/screenshots/escalation-review.png)

## Vercel

Set env vars in the project settings:

- `DATABASE_URL`
- `OPENROUTER_API_KEY`
- optional `OPENROUTER_MODEL`

Build runs `prisma generate && next build`. After first deploy, run migrations against the production DB once:

```bash
npx prisma migrate deploy
npm run db:seed
```

## Test users

See [TEST_USERS.txt](./TEST_USERS.txt) for seeded customers, orders, and sample requests.

## What to try

- Submit: `I want a refund for order 1043.` → should escalate (refunds need human approval)
- Submit: `Cancel my order 1044, it hasn't shipped.` → may auto-cancel if still pending
- Open two browsers on the same pending escalation and approve both → only one succeeds

## Backend tests

Unit tests cover guardrails and the auto-vs-human policy:

```bash
npm test
```

## Concurrency checks

```bash
npm run test:concurrent-refund
npx tsx scripts/concurrent-approve-test.ts <escalationId>
```


## Docs

See [ARCHITECTURE.md](./ARCHITECTURE.md) for agent boundary, tools, failures, and build-vs-buy notes.
