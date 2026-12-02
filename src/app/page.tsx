export default function Home() {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
        Support Operations Console
      </p>
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
        Project scaffold ready
      </h1>
      <p className="max-w-xl text-base leading-7 text-zinc-600">
        Next.js, TypeScript, Prisma, and the AI SDK are installed. Domain schema,
        agent loop, and reviewer UI come next.
      </p>
    </main>
  );
}
