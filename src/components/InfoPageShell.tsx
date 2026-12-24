import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface InfoPageShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function InfoPageShell({ title, subtitle, children }: InfoPageShellProps) {
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center">
            <Image
              src="/chaskbox-logo.png"
              alt="Chaskbox"
              width={150}
              height={47}
              className="h-9 w-auto object-contain sm:h-10"
            />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm text-zinc-600">{subtitle}</p>
        </div>

        <div className="space-y-6">{children}</div>
      </main>

      <footer className="mt-12 border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-zinc-500">
          <span>Chaskbox — Dil Se, Ghar Tak</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/about" className="hover:text-[#E4002B]">
              About
            </Link>
            <Link href="/contact" className="hover:text-[#E4002B]">
              Contact
            </Link>
            <Link href="/faq" className="hover:text-[#E4002B]">
              FAQ
            </Link>
            <Link href="/privacy-policy" className="hover:text-[#E4002B]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#E4002B]">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
