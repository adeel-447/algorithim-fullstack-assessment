# Support Operations Console

Full-stack assessment app: AI agent backend + human support dashboard.

## Stack

- TypeScript / Next.js
- PostgreSQL + Prisma
- Gemini via Vercel AI SDK (tool-calling agent loop)

## Setup

1. Copy env file:

```bash
cp .env.example .env
```

2. Set `DATABASE_URL` and `GEMINI_API_KEY`.

3. Install, migrate, and seed:

```bash
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

App runs at [http://localhost:3000](http://localhost:3000).
