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
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8">
          <p className="text-xs font-mono uppercase tracking-widest text-rose-400 mb-2">
            403 Forbidden
          </p>
          <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
          <p className="text-sm text-slate-400 mb-6">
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
              className="px-4 py-2 rounded-lg text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 transition-colors"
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
      <div className="p-8">
        <h1 className="text-3xl font-bold mb-8 text-gray-900">Analytics Dashboard</h1>
        <div className="bg-white p-6 rounded-lg shadow border border-red-200">
          <h2 className="text-lg font-medium text-red-600 mb-2">Service Unavailable</h2>
          <p className="text-gray-600">Database is temporarily unavailable. Please try again later.</p>
        </div>
      </div>
    );
  }

  const { scores, totalAttempts, overallAccuracy } = metrics;

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold mb-8 text-gray-900">Analytics Dashboard</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow border border-gray-100">
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Total Quiz Attempts</h2>
          <p className="mt-2 text-4xl font-semibold text-gray-900">{totalAttempts}</p>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow border border-gray-100">
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Overall Accuracy</h2>
          <p className="mt-2 text-4xl font-semibold text-gray-900">{overallAccuracy}%</p>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-medium text-gray-900">Recent Quiz Scores</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Question
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Result
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {scores.map((score) => (
                <tr key={score.id}>
                  <td className="px-6 py-4 text-sm text-gray-900">
                    {score.question}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {score.isCorrect ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Correct
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                        Incorrect
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(score.createdAt).toLocaleDateString()} {new Date(score.createdAt).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
              {scores.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-6 py-4 text-center text-sm text-gray-500">
                    No quiz scores found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
