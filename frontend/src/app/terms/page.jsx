import Link from "next/link";
import { Zap } from "lucide-react";

export const metadata = {
  title: "Terms of Service | GravityAgent",
  description: "Terms of Service for GravityAgent Productivity Assistant.",
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#ECECE9] px-4 py-10 text-neutral-800">
      <div className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm ring-1 ring-black/5 sm:p-10">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-neutral-100 pb-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E85D3F] text-white">
              <Zap className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
                Terms of Service
              </h1>
              <p className="text-xs text-neutral-500">
                Effective Date: December 10, 2026 · GravityAgent Productivity Assistant
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="rounded-full bg-[#242426] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E85D3F]"
          >
            Back to App
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-neutral-700">
          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              1. Acceptance of Terms
            </h2>
            <p className="mt-2">
              By accessing or using GravityAgent (&quot;the Service&quot;), you
              agree to be bound by these Terms of Service and our{" "}
              <Link href="/privacy" className="text-[#E85D3F] underline">
                Privacy Policy
              </Link>
              . If you do not agree, do not use the Service.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              2. Description of Service
            </h2>
            <p className="mt-2">
              GravityAgent is an AI-assisted personal productivity workspace that
              helps you manage tasks, evaluate deadlines, view Google Calendar
              availability, propose calendar events, and draft Gmail messages.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              3. User Responsibilities &amp; Human-in-the-Loop Approval
            </h2>
            <p className="mt-2">
              You are responsible for maintaining the confidentiality of your
              account credentials and for all actions taken under your account.
              AI-generated suggestions, schedules, and email drafts are provided
              for your review—you are solely responsible for reviewing and
              approving any calendar event or email before it is created or
              sent.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              4. Acceptable Use
            </h2>
            <p className="mt-2">
              You agree not to misuse the Service, attempt unauthorized access
              to other users&apos; data, or use the Service to send spam,
              harassing communications, or unlawful content.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              5. Disclaimer &amp; Limitation of Liability
            </h2>
            <p className="mt-2">
              The Service is provided on an &quot;as is&quot; and &quot;as
              available&quot; basis without warranties of any kind. GravityAgent
              is not liable for missed deadlines, scheduling conflicts, or
              service interruptions caused by third-party APIs (including Google
              Workspace or AI inference providers).
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              6. Termination
            </h2>
            <p className="mt-2">
              You may stop using the Service and revoke Google OAuth access at
              any time. We reserve the right to suspend accounts that violate
              these Terms.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
