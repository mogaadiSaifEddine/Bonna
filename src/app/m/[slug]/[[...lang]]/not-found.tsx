export default function MenuNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-xl font-semibold">Menu introuvable</h1>
      <p className="text-stone-600">Ce menu n&apos;existe pas ou a été déplacé.</p>
    </main>
  );
}
