import Link from "next/link";

export const metadata = { title: "Open-source credits | NEXI" };

export default function OpenSourceCredits() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-white sm:px-6">
      <Link href="/dashboard" className="inline-flex min-h-11 items-center text-sm text-violet-200 underline underline-offset-4">Back to NEXI</Link>
      <h1 className="mt-4 text-2xl font-semibold">Open-source credits</h1>
      <section className="mt-5 space-y-2 text-sm leading-6 text-[#C3BBD0]">
        <h2 className="font-semibold text-white">TradingView Lightweight Charts™</h2>
        <p>Copyright (с) 2025 TradingView, Inc.</p>
        <a className="inline-flex min-h-11 items-center text-violet-200 underline underline-offset-4" href="https://www.tradingview.com/">TradingView</a>
        <p><a className="inline-flex min-h-11 items-center text-violet-200 underline underline-offset-4" href="https://github.com/tradingview/lightweight-charts/blob/v5.3.0/NOTICE">NOTICE</a> · <a className="inline-flex min-h-11 items-center text-violet-200 underline underline-offset-4" href="https://github.com/tradingview/lightweight-charts/blob/v5.3.0/LICENSE">Apache 2.0 license</a></p>
      </section>
    </main>
  );
}
