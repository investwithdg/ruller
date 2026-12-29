import Link from 'next/link';

export const metadata = {
  title: 'Terms of Service — Rüller OS',
  description: 'Terms governing use of the Rüller OS dispatch, tracking, and courier platform.',
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-white text-[#09090B] py-12 px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-2 border-b border-[#F4F4F5] pb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[#71717A]">
            Rüller OS · Legal
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
          <p className="text-sm text-[#71717A]">Last updated: December 29, 2026</p>
        </div>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">1. Platform Scope</h2>
          <p>
            Rüller OS provides dispatch software, upfront route quoting, live GPS tracking, CRM sync, and
            electronic Proof of Delivery tools for independent commercial courier and regional logistics
            operators. Physical transportation services are fulfilled directly by the licensed carrier
            displayed on your booking portal.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">2. Accounts & Driver Safety</h2>
          <p>
            Drivers and dispatchers are responsible for keeping credentials secure and operating vehicles
            in compliance with all local traffic laws. Never interact with the mobile interface while
            actively driving; use turn-by-turn voice navigation and confirm stops only when safely parked.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">3. Quotes, Billing & Proof of Delivery</h2>
          <p>
            Delivery quotes reflect calculated route mileage, vehicle class, and selected service level.
            Completed deliveries are verified by timestamped electronic signature and/or photographic Proof
            of Delivery.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">4. Contact</h2>
          <p>
            Questions regarding these Terms may be directed to{' '}
            <a href="mailto:support@rulleros.com" className="underline text-[#064AF9]">
              support@rulleros.com
            </a>
            .
          </p>
        </section>

        <div className="pt-6 border-t border-[#F4F4F5] flex items-center justify-between text-xs text-[#71717A]">
          <span>© 2026 Rüller OS</span>
          <Link href="/privacy" className="underline text-[#09090B]">
            ← Privacy Policy
          </Link>
        </div>
      </div>
    </main>
  );
}
