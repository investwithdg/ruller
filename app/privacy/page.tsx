import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy — Rüller OS',
  description: 'How Rüller OS and licensed regional logistics operators handle location, delivery, and account data.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-white text-[#09090B] py-12 px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-2 border-b border-[#F4F4F5] pb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[#71717A]">
            Rüller OS · Legal
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-[#71717A]">Last updated: December 29, 2026</p>
        </div>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">1. Information We Collect</h2>
          <p>
            Rüller OS collects only the operational data required to quote, dispatch, track, and confirm
            same-day deliveries: contact details (name, email, phone number), pickup and dropoff addresses,
            driver GPS coordinates while actively on duty, and Proof of Delivery records (recipient name,
            timestamp, photo, and digital signature).
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">2. Location & Camera Permissions</h2>
          <p>
            Driver location is collected solely while a driver is marked On Duty or actively completing an
            assigned delivery to power live ETAs and dispatch routing. Camera and photo library access are
            used solely to capture Proof of Delivery photos at dropoff. We do not sell location data or
            track users across third-party apps for advertising.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">3. Connected Integrations (HubSpot & Payments)</h2>
          <p>
            When a carrier connects HubSpot via OAuth 2.0, authorization tokens are stored strictly on our
            encrypted server infrastructure and used only to sync customer directories and delivery deal
            statuses for that carrier. Card payments are processed securely via Stripe; full card numbers
            are never stored on our servers.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-[#3F3F46]">
          <h2 className="text-base font-bold text-[#09090B]">4. Account Deletion & Data Rights</h2>
          <p>
            Any user may permanently delete their account and profile directly inside the mobile app under
            <strong> Account → Delete Account</strong>, or by emailing{' '}
            <a href="mailto:support@rulleros.com" className="underline text-[#064AF9]">
              support@rulleros.com
            </a>
            .
          </p>
        </section>

        <div className="pt-6 border-t border-[#F4F4F5] flex items-center justify-between text-xs text-[#71717A]">
          <span>© 2026 Rüller OS · Map data © OpenStreetMap contributors</span>
          <Link href="/terms" className="underline text-[#09090B]">
            Terms of Service →
          </Link>
        </div>
      </div>
    </main>
  );
}
