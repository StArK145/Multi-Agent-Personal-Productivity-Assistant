import "./globals.css";

export const metadata = {
  title: "GravityAgent — Personal Productivity Assistant",
  description:
    "AI productivity assistant for calendar scheduling, email drafting, task prioritization, and deadline monitoring.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#ECECE9] text-neutral-900 antialiased">
        {children}
      </body>
    </html>
  );
}
