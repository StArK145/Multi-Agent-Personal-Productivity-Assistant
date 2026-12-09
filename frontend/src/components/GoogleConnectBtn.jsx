"use client";

import { useState } from "react";
import { CheckCircle2, Link2 } from "lucide-react";
import { getGoogleAuthUrl } from "@/lib/api";

export default function GoogleConnectBtn({ connected }) {
  const [loading, setLoading] = useState(false);

  async function handleConnect() {
    setLoading(true);
    try {
      const { authorization_url } = await getGoogleAuthUrl();
      window.location.href = authorization_url;
    } catch (err) {
      alert(err.message || "Failed to initiate Google OAuth");
      setLoading(false);
    }
  }

  if (connected) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Google Connected
      </span>
    );
  }

  return (
    <button
      onClick={handleConnect}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-full bg-[#242426] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E85D3F] disabled:opacity-50"
    >
      <Link2 className="h-3.5 w-3.5" />
      {loading ? "Redirecting..." : "Connect Google"}
    </button>
  );
}
