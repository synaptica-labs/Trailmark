import Link from "next/link";

export default function HomePage() {
  return (
    <div>
      <h1 className="text-3xl font-bold mb-4">Job Intel Dashboard</h1>
      <p className="text-gray-400 mb-8">
        Local-first job application intelligence. All data stays on your machine.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link
          href="/resumes"
          className="block p-6 bg-gray-900 rounded-lg border border-gray-800 hover:border-blue-500 transition"
        >
          <h2 className="text-lg font-semibold mb-2">Resumes</h2>
          <p className="text-sm text-gray-400">
            Upload and manage your resumes
          </p>
        </Link>
        <Link
          href="/score"
          className="block p-6 bg-gray-900 rounded-lg border border-gray-800 hover:border-blue-500 transition"
        >
          <h2 className="text-lg font-semibold mb-2">Score a job</h2>
          <p className="text-sm text-gray-400">
            Paste a job description and score it against your resumes
          </p>
        </Link>
        <Link
          href="/jobs"
          className="block p-6 bg-gray-900 rounded-lg border border-gray-800 hover:border-blue-500 transition"
        >
          <h2 className="text-lg font-semibold mb-2">Jobs</h2>
          <p className="text-sm text-gray-400">
            View scored job history
          </p>
        </Link>
        <Link
          href="/applications"
          className="block p-6 bg-gray-900 rounded-lg border border-gray-800 hover:border-blue-500 transition"
        >
          <h2 className="text-lg font-semibold mb-2">Applications</h2>
          <p className="text-sm text-gray-400">
            Track your job applications
          </p>
        </Link>
        <Link
          href="/companies"
          className="block p-6 bg-gray-900 rounded-lg border border-gray-800 hover:border-blue-500 transition"
        >
          <h2 className="text-lg font-semibold mb-2">Companies</h2>
          <p className="text-sm text-gray-400">
            Flag fraud, scams, and notes about employers
          </p>
        </Link>
      </div>
    </div>
  );
}
