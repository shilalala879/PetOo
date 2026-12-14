import { useCallback, useEffect, useState } from 'react';
import { MessageSquareReply, Star } from 'lucide-react';
import { fetchVetReviews, respondToVetReviewApi } from '../../lib/vetPortalApi';
import { extractErrorMessage } from '../../lib/firebase';
import type { VetReviewItem } from '../../types/petoo';

export function VetReviewsSection() {
  const [reviews, setReviews] = useState<VetReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVetReviews();
      setReviews(res.reviews);
      setAverageRating(res.averageRating);
      setReviewCount(res.reviewCount);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load reviews.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleReplySubmit = async (reviewId: string) => {
    if (!replyText.trim()) return;
    setSubmittingId(reviewId);
    setError(null);
    try {
      await respondToVetReviewApi(reviewId, replyText.trim());
      setReplyingId(null);
      setReplyText('');
      await loadReviews();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to post review response.'));
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Client Ratings &amp; Reviews
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verified post-consultation reviews submitted by pet owners. You can post a professional response to any review.
          </p>
        </div>
        <div className="flex items-center gap-4 px-4 py-3 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl shrink-0">
          <Star className="w-6 h-6 text-amber-500 fill-amber-400" />
          <div>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {averageRating !== null ? averageRating.toFixed(1) : '—'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading client feedback...</p>
        ) : reviews.length === 0 ? (
          <div className="p-8 bg-[#FAFBF9] dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
            <Star className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">No reviews received yet</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Reviews become available to pet owners once an appointment is marked completed.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {rev.ownerName}
                      {rev.petName ? (
                        <span className="text-slate-500 dark:text-slate-400 font-normal"> · Pet: {rev.petName}</span>
                      ) : null}
                    </p>
                    <p className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${
                          i < rev.rating ? 'text-amber-500 fill-amber-400' : 'text-slate-200 dark:text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {rev.reviewText && (
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{rev.reviewText}</p>
                )}

                {rev.vetResponse && replyingId !== rev.id && (
                  <div className="p-3.5 bg-[#FAFBF9] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl">
                    <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">Your Clinic Response</p>
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{rev.vetResponse}</p>
                  </div>
                )}

                {replyingId === rev.id ? (
                  <div className="space-y-2.5 pt-1">
                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a courteous, helpful clinic response..."
                      className="w-full px-3.5 py-2 text-sm bg-[#FAFBF9] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-700"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingId === rev.id || !replyText.trim()}
                        onClick={() => handleReplySubmit(rev.id)}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {submittingId === rev.id ? 'Saving...' : 'Save Response'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingId(null);
                          setReplyText('');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingId(rev.id);
                      setReplyText(rev.vetResponse ?? '');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:text-teal-900 dark:hover:text-teal-200 cursor-pointer"
                  >
                    <MessageSquareReply className="w-3.5 h-3.5" />
                    {rev.vetResponse ? 'Update Response' : 'Reply to Review'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
