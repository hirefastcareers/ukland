import MapShell from "@/components/MapShell";

export default function Home() {
  return (
    <main className="h-screen w-screen flex flex-col">
      <header className="border-b-2 border-ink bg-paper px-5 py-3 flex items-center justify-between shrink-0">
        <div>
          <h1 className="font-display text-2xl tracking-tight">UKLAND</h1>
          <p className="font-mono text-[11px] text-ink/60 -mt-1">
            240 countries · 380 UK districts · 1,500 cities — all for sale
          </p>
        </div>
        <div className="font-mono text-xs text-ink/60 hidden sm:block">
          claim a country, a city, or a UK district · outbid to seize it
        </div>
      </header>
      <div className="flex-1 relative">
        <MapShell />
      </div>
    </main>
  );
}
