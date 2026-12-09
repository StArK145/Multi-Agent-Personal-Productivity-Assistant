import Link from "next/link";
import { Zap } from "lucide-react";

export const metadata = {
  title: "Privacy Policy | GravityAgent",
  description:
    "Privacy Policy and Google API Services User Data Policy disclosure for GravityAgent.",
};

export default function PrivacyPolicyPage() {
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
                Privacy Policy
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
              1. Information We Collect
            </h2>
            <p className="mt-2">
              When you create an account on GravityAgent, we collect your email
              address, timezone preference, and a securely hashed password
              (using Argon2). If you choose to connect your Google account, we
              request OAuth 2.0 access to:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <strong>Google Calendar</strong> (
                <code>https://www.googleapis.com/auth/calendar</code>): to read
                your upcoming events, compute free time slots, detect
                scheduling conflicts, and create calendar events only after your
                explicit approval.
              </li>
              <li>
                <strong>Gmail</strong> (
                <code>https://www.googleapis.com/auth/gmail.readonly</code> and{" "}
                <code>https://www.googleapis.com/auth/gmail.compose</code>): to
                read recent email thread context for summarization/reply
                drafting and to create drafts or send emails only after your
                explicit approval.
              </li>
              <li>
                <strong>Basic Profile</strong> (<code>openid</code>,{" "}
                <code>userinfo.email</code>): to identify your connected Google
                account.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              2. How We Use Your Data
            </h2>
            <p className="mt-2">
              Your tasks, calendar availability, and email previews are used
              exclusively to provide productivity assistance inside GravityAgent:
              prioritizing tasks, calculating deadline slack, proposing
              calendar blocks, and drafting email replies. All external write
              actions (creating calendar events, creating Gmail drafts, or
              sending emails) require your explicit Human-in-the-Loop approval
              before execution.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              3. Google API Services User Data Policy (Limited Use)
            </h2>
            <p className="mt-2">
              GravityAgent&apos;s use and transfer to any other app of information
              received from Google APIs will adhere to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#E85D3F] underline"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements. Specifically:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                We do not sell your Google data or use it for advertising,
                marketing, or data-brokerage purposes.
              </li>
              <li>
                We do not use Google Workspace data to train generalized
                artificial intelligence or machine learning models.
              </li>
              <li>
                Minimal, truncated context is transmitted to our configured LLM
                inference provider (Groq) strictly to fulfill your active
                request.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              4. Data Storage &amp; Security
            </h2>
            <p className="mt-2">
              Your data is stored in PostgreSQL over encrypted TLS connections.
              Google OAuth <code>access_token</code> and{" "}
              <code>refresh_token</code> values are encrypted at rest using
              Fernet symmetric encryption before being stored in the database.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-neutral-900">
              5. Data Retention &amp; Revoking Access
            </h2>
            <p className="mt-2">
              You may revoke GravityAgent&apos;s access to your Google account at
              any time from your{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#E85D3F] underline"
              >
                Google Account Permissions
              </a>{" "}
              page. You can also delete your tasks directly from the dashboard.
            </p>
          </section>

          <section className="border-t border-neutral-100 pt-4 text-xs text-neutral-500">
            <p>
              Also see our{" "}
              <Link href="/terms" className="text-[#E85D3F] hover:underline">
                Terms of Service
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
