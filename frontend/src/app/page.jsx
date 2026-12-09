"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Clock,
  ListChecks,
  Mail,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { getToken } from "@/lib/api";

const FEATURES = [
  {
    icon: Calendar,
    title: "Smart Calendar Scheduling",
    description:
      "Computes free slots and detects conflicts before proposing events—always requiring your approval.",
  },
  {
    icon: Mail,
    title: "Gmail Context & Drafting",
    description:
      "Summarizes recent email threads and drafts replies with Human-in-the-Loop review before sending.",
  },
  {
    icon: ListChecks,
    title: "Eisenhower Task Prioritization",
    description:
      "Ranks open tasks by impact, urgency, and deadlines into Do First, Schedule, Delegate, and Eliminate.",
  },
  {
    icon: Clock,
    title: "Deadline Slack Monitoring",
    description:
      "Compares task deadlines against real calendar availability and alerts you when slack drops below 2 hours.",
  },
];

export default function HomePage() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSignedIn(Boolean(getToken()));
  }, []);

  return (
    <div className="min-h-screen bg-[#ECECE9] text-neutral-900">
      {/* Top Navbar */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E85D3F] text-white shadow-sm">
            <Zap className="h-4 w-4" />
          </span>
          <span className="text-lg font-bold tracking-tight text-neutral-900">
            GravityAgent
          </span>
        </Link>

        <div className="flex items-center gap-3">
          {signedIn ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#242426] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E85D3F]"
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-full px-4 py-2 text-xs font-semibold text-neutral-700 transition hover:bg-white"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#242426] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E85D3F]"
              >
                Get Started
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-6xl px-6 pb-16 pt-8">
        <div className="rounded-[36px] bg-[#F7F7F5] p-8 shadow-sm ring-1 ring-black/5 sm:p-14">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E85D3F]/10 px-3.5 py-1 text-xs font-semibold text-[#E85D3F]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Human-in-the-Loop AI Productivity Workspace
          </div>

          <h1 className="mt-5 max-w-2xl text-4xl font-bold tracking-tight text-neutral-900 sm:text-5xl">
            GravityAgent coordinates your calendar, inbox, and tasks.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-neutral-600">
            A multi-agent personal productivity assistant that computes your real
            Google Calendar availability, summarizes Gmail threads, prioritizes
            tasks with the Eisenhower Matrix, and waits for your approval before
            any external write action.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={signedIn ? "/dashboard" : "/register"}
              className="inline-flex items-center gap-2 rounded-full bg-[#E85D3F] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#d44d30]"
            >
              {signedIn ? "Go to Dashboard" : "Create Free Account"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            {!signedIn && (
              <Link
                href="/login"
                className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-neutral-800 shadow-sm ring-1 ring-black/5 transition hover:bg-neutral-100"
              >
                Sign In
              </Link>
            )}
          </div>

          {/* 4-Agent Feature Grid */}
          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#242426] text-white">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h2 className="mt-4 text-sm font-semibold text-neutral-900">
                    {feat.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Google User Data Transparency Section (for OAuth Verification) */}
          <div className="mt-8 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
            <h2 className="text-base font-semibold text-neutral-900">
              How GravityAgent Uses Your Google Data
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600">
              Connecting Google is optional and strictly used to power your
              personal productivity workspace inside GravityAgent:
            </p>
            <ul className="mt-3 grid grid-cols-1 gap-2 text-xs text-neutral-600 sm:grid-cols-2">
              <li className="rounded-2xl bg-[#F7F7F5] p-3">
                <strong className="text-neutral-900">Google Calendar:</strong>{" "}
                Reads your events to compute free time slots, check deadline
                slack, and create events only after you click Approve.
              </li>
              <li className="rounded-2xl bg-[#F7F7F5] p-3">
                <strong className="text-neutral-900">Gmail:</strong> Reads
                recent thread previews for summaries and prepares email drafts
                or sends messages only after you click Approve.
              </li>
            </ul>
            <p className="mt-3 text-xs text-neutral-500">
              OAuth tokens are encrypted at rest, never sold or used for ads,
              and can be revoked anytime. Read our full{" "}
              <Link
                href="/privacy"
                className="font-medium text-[#E85D3F] underline"
              >
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link
                href="/terms"
                className="font-medium text-[#E85D3F] underline"
              >
                Terms of Service
              </Link>
              .
            </p>
          </div>
        </div>
      </main>

      {/* Public Footer with Privacy & Terms links for Google OAuth Verification */}
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 pb-8 text-xs text-neutral-500">
        <p>© 2026 GravityAgent. All rights reserved.</p>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-neutral-900 hover:underline">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-neutral-900 hover:underline">
            Terms of Service
          </Link>
        </div>
      </footer>
    </div>
  );
}
