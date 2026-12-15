import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Flag, MessageSquareReply, Star } from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchBusinessOwnReviews,
  replyBusinessReviewApi,
  reportMarketplaceReviewApi,
} from '../../lib/marketplaceApi';
import type { BusinessReviewItem, BusinessStaffRole } from '../../types/petoo';

export function BusinessReviewsSection({
  memberRole,
  onRefreshDashboard,
}: {
  memberRole?: BusinessStaffRole;
  onRefreshDashboard: () => Promise<void>;
}) {
  const canReply = memberRole !== 'service_staff';
  const [reviews, setReviews] = useState<BusinessReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchBusinessOwnReviews();
      setReviews(res.reviews);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load customer reviews.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleReply = async (reviewId: string) => {
    const text = (replyDrafts[reviewId] ?? '').trim();
    if (text.length < 2) {
      setError('Reply must be at least 2 characters.');
      return;
    }
    setError(null);
    setSuccess(null);
    setBusyId(reviewId);
    try {
      await replyBusinessReviewApi(reviewId, text);
      await Promise.all([loadReviews(), onRefreshDashboard()]);
      setSuccess('Reply published.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to publish reply.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReport = async (reviewId: string) => {
    if (reportReason.trim().length < 5) {
      setError('Please enter at least 5 characters explaining why this review should be moderated.');
      return;
    }
    setError(null);
    setSuccess(null);
    setBusyId(reviewId);
    try {
      await reportMarketplaceReviewApi(reviewId, reportReason.trim());
      setReportingId(null);
      setReportReason('');
      await loadReviews();
      setSuccess('Review flagged for administrator moderation.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not report review.'));
    } finally {
      setBusyId(null);
    }
  };

  const publishedCount = reviews.filter((r) => r.moderationStatus !== 'hidden').length;
  const avg =
    publishedCount > 0
      ? (
          reviews
            .filter((r) => r.moderationStatus !== 'hidden')
            .reduce((sum, r) => sum + r.rating, 0) / publishedCount
        ).toFixed(1)
      : null;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Verified Customer Reviews
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reviews are submitted exclusively by pet owners after completed bookings.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">Average Rating</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {avg ? `${avg} / 5` : 'No ratings yet'}
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
          Loading reviews...
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No customer reviews yet. Once a booking is marked completed, the pet parent can rate your service.
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    <Star className="w-4 h-4 fill-current" />
                    {rev.rating}.0
                  </span>
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {rev.authorName}
                  </span>
                  {rev.serviceName && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      · {rev.serviceName}
                    </span>
                  )}
                  {rev.moderationStatus !== 'published' && (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 capitalize">
                      · {rev.moderationStatus}
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {new Date(rev.createdAt).toLocaleDateString()}
                </span>
              </div>

              {rev.comment && (
                <p className="text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
              )}

              {rev.businessResponse && (
                <div className="p-3.5 bg-[#FAF8FF] dark:bg-[#17132B] border border-violet-200/60 dark:border-violet-900/50 rounded-xl text-xs">
                  <p className="font-semibold text-violet-900 dark:text-violet-200">
                    Your Response
                  </p>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">{rev.businessResponse}</p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                {canReply && (
                  <>
                    <input
                      type="text"
                      value={replyDrafts[rev.id] ?? rev.businessResponse ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                      }
                      placeholder={rev.businessResponse ? 'Update your reply...' : 'Write a polite public response...'}
                      className="flex-1 px-3 py-1.5 text-xs bg-[#FAFBF9] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busyId === rev.id}
                      onClick={() => handleReply(rev.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg cursor-pointer"
                    >
                      <MessageSquareReply className="w-3.5 h-3.5" />
                      <span>{rev.businessResponse ? 'Update Reply' : 'Post Reply'}</span>
                    </button>
                  </>
                )}
                {rev.moderationStatus === 'published' && (
                  <button
                    type="button"
                    onClick={() => {
                      setReportingId(reportingId === rev.id ? null : rev.id);
                      setReportReason('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report</span>
                  </button>
                )}
              </div>

              {reportingId === rev.id && (
                <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Explain why this review violates PetOo community guidelines..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-amber-200 dark:border-amber-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleReport(rev.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer"
                  >
                    Submit Report
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
