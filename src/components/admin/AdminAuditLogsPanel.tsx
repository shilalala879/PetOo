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
    <div className="earthy-card rounded-3xl overflow-hidden">
      <div className="p-6 sm:p-7 border-b border-[#E8D3BF] dark:border-[#57402F] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
              <ShieldCheck className="w-4 h-4" />
              <span>Immutable Governance Trail</span>
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Platform Audit Logs
            </h2>
            <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
              Chronological audit log of role &amp; suspension changes, veterinarian &amp; business
              verifications, marketplace moderation, species updates, broadcasts, and platform
              settings changes. Sensitive credentials are automatically redacted.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search summary, actor UID, entity ID, or request ID..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
          </div>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Filter by affected entity"
            className="px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
            className="text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F0DCC8]/65 dark:bg-[#402B1E]/65 text-[#876A55] dark:text-[#C5A58C] border-b border-[#E8D3BF] dark:border-[#57402F]">
            <tr>
              <th className="py-3 px-4 font-medium">Timestamp</th>
              <th className="py-3 px-4 font-medium">Action &amp; Summary</th>
              <th className="py-3 px-4 font-medium">Target Entity</th>
              <th className="py-3 px-4 font-medium">Actor</th>
              <th className="py-3 px-4 font-medium">Correlation ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {!loading && logs.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-8 px-4 text-center text-[#876A55] dark:text-[#C5A58C]"
                >
                  No audit entries recorded for the selected filters yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr
                  key={log.id}
                  className="hover:bg-[#F5E6D5]/55 dark:hover:bg-[#21150F]/55 transition-colors"
                >
                  <td className="py-3 px-4 font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3] capitalize">
                      {log.action.replace(/_/g, ' ')}
                    </p>
                    <p className="text-[#876A55] dark:text-[#C5A58C] mt-0.5">{log.summary}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#60351F] dark:text-[#FFF1E3]">
                    {log.affectedEntity}:{log.entityId.slice(0, 18)}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#60351F] dark:text-[#FFF1E3] capitalize">
                      {log.actorRole.replace(/_/g, ' ')}
                    </p>
                    <p className="font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                      {log.actorFirebaseUid.slice(0, 14)}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] whitespace-nowrap tabular-nums">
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
