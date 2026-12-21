import Link from 'next/link';
import { getServerSession } from "@/lib/auth-session";
import { redirect } from 'next/navigation';
import { AnalyticsRepository } from '@/lib/repositories/analytics.repository';

export const dynamic = 'force-dynamic';

export default async function AnalyticsPage() {
  const session = await getServerSession();
  if (!session?.user) {
    redirect('/admin');
  }

  if (session.user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <p className="text-xs font-mono uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-2">
            403 Forbidden
          </p>
          <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Administrator access is required to view analytics.
          </p>
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-lg text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
            >
              Admin Hub
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  let metrics;
  try {
    metrics = await AnalyticsRepository.getDashboardMetrics();
  } catch (error) {
    console.error('Failed to fetch dashboard metrics:', error);
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between gap-4 mb-8">
            <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">Analytics Dashboard</h1>
            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-lg text-sm border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Admin Hub
            </Link>
          </div>
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-rose-200 dark:border-rose-900">
            <h2 className="text-lg font-medium text-rose-600 dark:text-rose-400 mb-2">Service Unavailable</h2>
            <p className="text-slate-600 dark:text-slate-400">Database is temporarily unavailable. Please try again later.</p>
          </div>
        </div>
      </div>
    );
  }

  const { scores, totalAttempts, overallAccuracy } = metrics;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-8">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">Analytics Dashboard</h1>
          <Link
            href="/admin"
            className="px-3.5 py-2 rounded-lg text-sm border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Admin Hub
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              Total Quiz Attempts
            </h2>
            <p className="mt-2 text-4xl font-semibold text-slate-900 dark:text-slate-100">
              {totalAttempts}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              Overall Accuracy
            </h2>
            <p className="mt-2 text-4xl font-semibold text-slate-900 dark:text-slate-100">
              {overallAccuracy}%
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-lg font-medium text-slate-900 dark:text-slate-100">Recent Quiz Scores</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-950/60">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Question
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Result
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
                {scores.map((score) => (
                  <tr key={score.id}>
                    <td className="px-6 py-4 text-sm text-slate-900 dark:text-slate-100">
                      {score.question}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {score.isCorrect ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Correct
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          Incorrect
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">
                      {new Date(score.createdAt).toLocaleDateString()} {new Date(score.createdAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
                {scores.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                      No quiz scores found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
