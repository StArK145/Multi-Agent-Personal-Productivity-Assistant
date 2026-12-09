"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Zap } from "lucide-react";
import { registerUser } from "@/lib/api";

const TIMEZONES = [
  "Asia/Kolkata",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "UTC",
];

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await registerUser({ email, password, timezone });
      router.push("/dashboard");
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#ECECE9] px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm ring-1 ring-black/5">
        <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#E85D3F] text-white">
          <Zap className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          Create account
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          Get started with your AI productivity workspace
        </p>

        {error && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-600">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-2xl border border-neutral-200 bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-2xl border border-neutral-200 bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600">
              Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-neutral-200 bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#242426] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#E85D3F] disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-neutral-500">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[#E85D3F] hover:underline"
          >
            Sign In
          </Link>
        </p>

        <div className="mt-4 flex justify-center gap-4 text-xs text-neutral-400">
          <Link href="/privacy" className="hover:text-neutral-600 hover:underline">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link href="/terms" className="hover:text-neutral-600 hover:underline">
            Terms of Service
          </Link>
        </div>
      </div>
    </main>
  );
}
