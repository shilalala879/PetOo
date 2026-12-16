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
      <div className="earthy-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#60351F] dark:text-[#FFF1E3]">
            Verified Customer Reviews
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Reviews are submitted exclusively by pet owners after completed bookings.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">Average Rating</p>
          <p className="font-mono text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
            {avg ? `${avg} / 5` : 'No ratings yet'}
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#788653] dark:text-[#A1AD75] bg-[#F5E6D5]/80 dark:bg-[#402B1E] border border-[#788653]/35 dark:border-[#A1AD75]/35 rounded-2xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {loading ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          Loading reviews...
        </div>
      ) : reviews.length === 0 ? (
        <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
          No customer reviews yet. Once a booking is marked completed, the pet parent can rate your
          service.
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div key={rev.id} className="earthy-card rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                    <Star className="w-4 h-4 fill-current" />
                    {rev.rating}.0
                  </span>
                  <span className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                    {rev.authorName}
                  </span>
                  {rev.serviceName && (
                    <span className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      · {rev.serviceName}
                    </span>
                  )}
                  {rev.moderationStatus !== 'published' && (
                    <span className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] capitalize">
                      · {rev.moderationStatus}
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                  {new Date(rev.createdAt).toLocaleDateString()}
                </span>
              </div>

              {rev.comment && (
                <p className="text-sm text-[#60351F]/90 dark:text-[#FFF1E3]/90">{rev.comment}</p>
              )}

              {rev.businessResponse && (
                <div className="p-3.5 bg-[#F0DCC8]/65 dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-xs">
                  <p className="font-semibold text-[#60351F] dark:text-[#FFF1E3]">Your Response</p>
                  <p className="mt-1 text-[#60351F]/90 dark:text-[#FFF1E3]/90">
                    {rev.businessResponse}
                  </p>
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
                      placeholder={
                        rev.businessResponse
                          ? 'Update your reply...'
                          : 'Write a polite public response...'
                      }
                      className="flex-1 px-3.5 py-2 text-xs bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                    />
                    <button
                      type="button"
                      disabled={busyId === rev.id}
                      onClick={() => handleReply(rev.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8] dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report</span>
                  </button>
                )}
              </div>

              {reportingId === rev.id && (
                <div className="p-3 bg-[#FDF3E3] dark:bg-[#3A2818] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Explain why this review violates PetOo community guidelines..."
                    className="flex-1 px-3 py-1.5 text-xs bg-[#FFF9F2] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3]"
                  />
                  <button
                    type="button"
                    onClick={() => handleReport(rev.id)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#FFF9F2] dark:text-[#21150F] bg-[#A95025] dark:bg-[#D77A42] hover:bg-[#8E411C] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
