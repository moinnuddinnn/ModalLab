import "./globals.css";

export const metadata = {
  title: "Modal Logic Research Lab",
  description: "Interactive platform for modal logic, Kripke structures, and neural-guided proof search",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground">
        <header className="border-b p-4">
          <h1 className="text-xl font-bold">Modal Logic Research Lab</h1>
        </header>
        <nav className="flex gap-4 p-4 border-b">
          <a href="/" className="hover:underline">Prover</a>
          <a href="/model-builder" className="hover:underline">Model Builder</a>
          <a href="/library" className="hover:underline">Library</a>
          <a href="/training" className="hover:underline">Training</a>
        </nav>
        <main className="p-4">
          {children}
        </main>
        <footer className="border-t p-4 text-center text-sm text-muted-foreground">
          Modal Logic Research Lab - Neural-Symbolic Proof Search
        </footer>
      </body>
    </html>
  );
}