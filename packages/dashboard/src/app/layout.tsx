import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Job Intel",
  description: "Local-first job application intelligence",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-gray-950 text-gray-100 min-h-screen" suppressHydrationWarning>
        <nav className="border-b border-gray-800 bg-gray-900">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center gap-6">
            <a href="/" className="text-lg font-bold text-blue-400">
              Job Intel
            </a>
            <a href="/resumes" className="text-sm text-gray-400 hover:text-white">
              Resumes
            </a>
            <a href="/jobs" className="text-sm text-gray-400 hover:text-white">
              Jobs
            </a>
            <a href="/score" className="text-sm text-gray-400 hover:text-white">
              Score job
            </a>
            <a
              href="/applications"
              className="text-sm text-gray-400 hover:text-white"
            >
              Applications
            </a>
            <a
              href="/companies"
              className="text-sm text-gray-400 hover:text-white"
            >
              Companies
            </a>
          </div>
        </nav>
        <main className="max-w-5xl mx-auto px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
