import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BellRing, FileText, Plus, Send } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchAdminNotificationBroadcasts,
  fetchAdminNotificationTemplates,
  saveAdminNotificationTemplate,
  searchAdminPlatformUsers,
  sendAdminNotificationBroadcast,
} from '../../lib/adminPlatformApi';
import type {
  AdminNotificationBroadcastItem,
  AdminNotificationTemplateItem,
  UserProfile,
  UserRole,
} from '../../types/petoo';

export function AdminNotificationsPanel({ onUpdated }: { onUpdated?: () => Promise<void> }) {
  const [templates, setTemplates] = useState<AdminNotificationTemplateItem[]>([]);
  const [broadcasts, setBroadcasts] = useState<AdminNotificationBroadcastItem[]>([]);
  const [usersPool, setUsersPool] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Compose announcement state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('announcement');
  const [actionUrl, setActionUrl] = useState('/dashboard');
  const [targetScope, setTargetScope] = useState<'all' | 'role' | 'users'>('all');
  const [targetRole, setTargetRole] = useState<UserRole>('pet_owner');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userPickerSearch, setUserPickerSearch] = useState('');
  const [sending, setSending] = useState(false);

  // Template editor state
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplTitle, setTplTitle] = useState('');
  const [tplMessage, setTplMessage] = useState('');
  const [tplCategory, setTplCategory] = useState('announcement');
  const [tplScope, setTplScope] = useState<'all' | 'role' | 'users'>('all');
  const [tplRole, setTplRole] = useState<UserRole>('pet_owner');
  const [savingTpl, setSavingTpl] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tplRes, bcastRes, usersRes] = await Promise.all([
        fetchAdminNotificationTemplates(),
        fetchAdminNotificationBroadcasts(),
        searchAdminPlatformUsers({ status: 'active' }),
      ]);
      setTemplates(tplRes.templates);
      setBroadcasts(bcastRes.broadcasts);
      setUsersPool(usersRes.users);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load notification governance data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const applyTemplateToComposer = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const found = templates.find((t) => t.id === tplId);
    if (!found) return;
    setTitle(found.titleTemplate);
    setMessage(found.messageTemplate);
    setCategory(found.category);
    setTargetScope(found.defaultTargetScope);
    if (found.defaultTargetRole) {
      setTargetRole(found.defaultTargetRole);
    }
  };

  const toggleRecipientUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSendBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (targetScope === 'users' && selectedUserIds.length === 0) {
      setError('Select at least one recipient user for a targeted user broadcast.');
      return;
    }

    setSending(true);
    try {
      const res = await sendAdminNotificationBroadcast({
        templateId: selectedTemplateId || null,
        title,
        message,
        category,
        actionUrl: actionUrl.trim() || null,
        targetScope,
        targetRole: targetScope === 'role' ? targetRole : null,
        targetUserIds: targetScope === 'users' ? selectedUserIds : [],
      });
      setTitle('');
      setMessage('');
      setSelectedTemplateId('');
      setSelectedUserIds([]);
      setSuccess(
        `Broadcast "${res.broadcast.title}" delivered to ${res.broadcast.deliveredCount} account(s).`,
      );
      await loadData();
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to send platform broadcast.'));
    } finally {
      setSending(false);
    }
  };

  const handleSaveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingTpl(true);
    try {
      await saveAdminNotificationTemplate({
        id: editingTemplateId ?? undefined,
        name: tplName,
        titleTemplate: tplTitle,
        messageTemplate: tplMessage,
        category: tplCategory,
        defaultTargetScope: tplScope,
        defaultTargetRole: tplScope === 'role' ? tplRole : null,
        isActive: true,
      });
      setEditingTemplateId(null);
      setTplName('');
      setTplTitle('');
      setTplMessage('');
      setSuccess('Saved notification template.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save notification template.'));
    } finally {
      setSavingTpl(false);
    }
  };

  const filteredPool = usersPool.filter((u) => {
    const q = userPickerSearch.trim().toLowerCase();
    if (!q) return true;
    return `${u.fullName} ${u.email} ${u.role}`.toLowerCase().includes(q);
  });

  const recessedInput =
    'w-full px-3 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

  const nestedInput =
    'w-full px-2.5 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-xs text-[#5B683B] dark:text-[#A1AD75] bg-[#788653]/12 dark:bg-[#A1AD75]/15 border border-[#788653]/30 dark:border-[#A1AD75]/30 rounded-2xl px-4 py-3"
        >
          {success}
        </p>
      )}

      {/* Compose Broadcast */}
      <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#A95025] dark:text-[#E9B78F]">
            <BellRing className="w-4 h-4" />
            <span>System Announcements &amp; Targeted Notifications</span>
          </div>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Compose Platform Broadcast
          </h2>
        </div>

        <form onSubmit={handleSendBroadcast} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Load Template (optional)
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => applyTemplateToComposer(e.target.value)}
                className={recessedInput}
              >
                <option value="">Custom Announcement</option>
                {templates
                  .filter((t) => t.isActive)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Audience Scope
              </label>
              <select
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value as 'all' | 'role' | 'users')}
                className={recessedInput}
              >
                <option value="all">All Active Platform Users</option>
                <option value="role">Specific User Role</option>
                <option value="users">Selected User Accounts</option>
              </select>
            </div>

            {targetScope === 'role' && (
              <div>
                <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                  Target Role
                </label>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value as UserRole)}
                  className={recessedInput}
                >
                  <option value="pet_owner">Pet Owners</option>
                  <option value="veterinarian">Veterinarians</option>
                  <option value="business_owner">Pet Businesses</option>
                  <option value="admin">Administrators</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Category
              </label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="announcement / maintenance / care / verification"
                className={recessedInput}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
                Action Path (optional)
              </label>
              <input
                type="text"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="/dashboard"
                className={recessedInput}
              />
            </div>
          </div>

          {targetScope === 'users' && (
            <div className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                  Select Recipients ({selectedUserIds.length} selected)
                </span>
                <input
                  type="search"
                  value={userPickerSearch}
                  onChange={(e) => setUserPickerSearch(e.target.value)}
                  placeholder="Filter accounts..."
                  className="px-3 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                />
              </div>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredPool.map((u) => (
                  <label
                    key={u.id}
                    className="flex items-center gap-2 p-1.5 text-xs rounded-lg hover:bg-[#F0DCC8]/60 dark:hover:bg-[#402B1E]/60 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedUserIds.includes(u.id)}
                      onChange={() => toggleRecipientUser(u.id)}
                      className="accent-[#A95025] dark:accent-[#D77A42]"
                    />
                    <span className="truncate text-[#60351F] dark:text-[#FFF1E3]">
                      {u.fullName} ({u.email})
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Notification Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline shown in user notifications..."
              className="w-full px-3.5 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1">
              Message Body
            </label>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write the announcement or notification message..."
              className="w-full px-3.5 py-2 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Delivering Broadcast...' : 'Send Notification Broadcast'}</span>
          </button>
        </form>
      </div>

      {/* Templates & Broadcast History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="earthy-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Notification Templates
            </h3>
          </div>

          <form
            onSubmit={handleSaveTemplate}
            className="p-4 bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl space-y-2.5"
          >
            <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              {editingTemplateId ? 'Edit Template' : 'Create Reusable Template'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template name"
                className={nestedInput}
              />
              <input
                type="text"
                required
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                placeholder="Category"
                className={nestedInput}
              />
            </div>
            <input
              type="text"
              required
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder="Default title"
              className={nestedInput}
            />
            <textarea
              required
              rows={2}
              value={tplMessage}
              onChange={(e) => setTplMessage(e.target.value)}
              placeholder="Default message..."
              className={nestedInput}
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={tplScope}
                onChange={(e) => setTplScope(e.target.value as 'all' | 'role' | 'users')}
                className="px-2.5 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
              >
                <option value="all">Default: All Users</option>
                <option value="role">Default: Role</option>
                <option value="users">Default: Specific Users</option>
              </select>
              {tplScope === 'role' && (
                <select
                  value={tplRole}
                  onChange={(e) => setTplRole(e.target.value as UserRole)}
                  className="px-2.5 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                >
                  <option value="pet_owner">Pet Owners</option>
                  <option value="veterinarian">Veterinarians</option>
                  <option value="business_owner">Pet Businesses</option>
                  <option value="admin">Administrators</option>
                </select>
              )}
              <button
                type="submit"
                disabled={savingTpl}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] rounded-xl hover:bg-[#8E411C] dark:hover:bg-[#E28B56] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingTpl ? 'Saving...' : editingTemplateId ? 'Update' : 'Save Template'}</span>
              </button>
              {editingTemplateId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTemplateId(null);
                    setTplName('');
                    setTplTitle('');
                    setTplMessage('');
                  }}
                  className="px-2.5 py-1.5 text-xs text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {templates.map((tpl) => (
              <div key={tpl.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">{tpl.name}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyTemplateToComposer(tpl.id)}
                      className="text-[#A95025] dark:text-[#E9B78F] font-semibold hover:underline cursor-pointer"
                    >
                      Use
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplateId(tpl.id);
                        setTplName(tpl.name);
                        setTplTitle(tpl.titleTemplate);
                        setTplMessage(tpl.messageTemplate);
                        setTplCategory(tpl.category);
                        setTplScope(tpl.defaultTargetScope);
                        if (tpl.defaultTargetRole) setTplRole(tpl.defaultTargetRole);
                      }}
                      className="text-[#876A55] dark:text-[#C5A58C] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>
                <p className="text-[#60351F] dark:text-[#FFF1E3]/90">{tpl.titleTemplate}</p>
                <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                  {tpl.category} · Scope: {tpl.defaultTargetScope}
                  {tpl.defaultTargetRole ? ` (${tpl.defaultTargetRole})` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="earthy-card rounded-3xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Broadcast Delivery History
          </h3>
          {loading ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">Loading history...</p>
          ) : broadcasts.length === 0 ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
              No broadcasts sent yet. Sent announcements will log exact recipient counts and
              delivery status here.
            </p>
          ) : (
            <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
              {broadcasts.map((b) => (
                <div key={b.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">{b.title}</p>
                    <span className="font-mono text-[11px] text-[#788653] dark:text-[#A1AD75] shrink-0 tabular-nums">
                      {b.deliveryStatus} · {b.deliveredCount}/{b.recipientCount}
                    </span>
                  </div>
                  <p className="text-[#876A55] dark:text-[#C5A58C]">{b.message}</p>
                  <p className="font-mono text-[11px] text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                    Scope: {b.targetScope}
                    {b.targetRole ? ` (${b.targetRole})` : ''} ·{' '}
                    {new Date(b.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
