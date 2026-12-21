import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from "@/lib/auth-session";
import { Download } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminResumePage() {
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
            Administrator access is required to view resume download leads.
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

  interface ResumeLeadRecord {
    id: string;
    name: string;
    company: string;
    email: string | null;
    downloadedAt: Date | string;
  }
  const leads: ResumeLeadRecord[] = [];

  return (
    <div className="min-h-screen bg-[#09090b] text-white p-8 font-sans">
      <div className="max-w-5xl mx-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
            <Download className="text-white/70" />
            Resume Download Analytics
          </h1>
          <p className="text-white/50">Track who is viewing and downloading your professional portfolio.</p>
        </header>

        <div className="bg-[#111317] border border-white/10 rounded-xl overflow-hidden shadow-2xl">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/5 border-b border-white/10 text-white/50 uppercase tracking-wider text-xs">
              <tr>
                <th className="px-6 py-4 font-medium">Name</th>
                <th className="px-6 py-4 font-medium">Company</th>
                <th className="px-6 py-4 font-medium">Email</th>
                <th className="px-6 py-4 font-medium">Downloaded At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {leads.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-white/40">
                    No leads collected yet.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 font-medium text-white/90">{lead.name}</td>
                    <td className="px-6 py-4 text-white/70">{lead.company}</td>
                    <td className="px-6 py-4 text-white/70">{lead.email || '-'}</td>
                    <td className="px-6 py-4 text-white/50">
                      {new Date(lead.downloadedAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
