import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import { fetchAdminPlatformAuditLogs } from '../../lib/adminPlatformApi';
import type { AdminPlatformAuditLogItem } from '../../types/petoo';

export function AdminAuditLogsPanel() {
  const [logs, setLogs] = useState<AdminPlatformAuditLogItem[]>([]);
  const [entityFilter, setEntityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminPlatformAuditLogs({
        entity: entityFilter,
        search: searchQuery,
        limit: 150,
      });
      setLogs(res.logs);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load platform audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [entityFilter, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Immutable Governance Trail</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Platform Audit Logs
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Chronological audit log of role &amp; suspension changes, veterinarian &amp; business
              verifications, marketplace moderation, species updates, broadcasts, and platform
              settings changes. Sensitive credentials are automatically redacted.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search summary, actor UID, entity ID, or request ID..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Filter by affected entity"
            className="px-3 py-2 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="all">All Entities</option>
            <option value="user">Users</option>
            <option value="veterinarian">Veterinarians</option>
            <option value="business">Businesses</option>
            <option value="service">Services</option>
            <option value="review">Reviews</option>
            <option value="species">Platform Species</option>
            <option value="pet_species">Pet Species Catalog</option>
            <option value="notification_broadcast">Broadcasts</option>
            <option value="notification_template">Notification Templates</option>
            <option value="platform_setting">Platform Settings</option>
          </select>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-3 px-4 font-medium">Timestamp</th>
              <th className="py-3 px-4 font-medium">Action &amp; Summary</th>
              <th className="py-3 px-4 font-medium">Target Entity</th>
              <th className="py-3 px-4 font-medium">Actor</th>
              <th className="py-3 px-4 font-medium">Correlation ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {!loading && logs.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-8 px-4 text-center text-slate-500 dark:text-slate-400"
                >
                  No audit entries recorded for the selected filters yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {log.action.replace(/_/g, ' ')}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{log.summary}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                    {log.affectedEntity}:{log.entityId.slice(0, 18)}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-800 dark:text-slate-200 capitalize">
                      {log.actorRole.replace(/_/g, ' ')}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                      {log.actorFirebaseUid.slice(0, 14)}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    {log.requestId ? log.requestId.slice(0, 12) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
