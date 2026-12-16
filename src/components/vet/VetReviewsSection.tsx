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
      <div className="earthy-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
            Clinic Reputation
          </p>
          <h2 className="mt-0.5 font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Client Ratings &amp; Reviews
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Verified post-consultation reviews submitted by pet owners. You can post a
            professional response to any review.
          </p>
        </div>
        <div className="flex items-center gap-4 px-5 py-3.5 bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl shrink-0">
          <Star className="w-6 h-6 text-[#A95025] dark:text-[#E9B78F] fill-current" />
          <div>
            <p className="font-mono text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {averageRating !== null ? averageRating.toFixed(1) : '—'}
            </p>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
              {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}

      <div className="earthy-card rounded-3xl p-6 sm:p-8">
        {loading ? (
          <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">Loading client feedback...</p>
        ) : reviews.length === 0 ? (
          <div className="p-8 bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl text-center">
            <Star className="w-8 h-8 text-[#A95025]/45 dark:text-[#E9B78F]/45 mx-auto" />
            <p className="mt-2 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
              No reviews received yet
            </p>
            <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
              Reviews become available to pet owners once an appointment is marked completed.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                      {rev.ownerName}
                      {rev.petName ? (
                        <span className="text-[#876A55] dark:text-[#C5A58C] font-normal">
                          {' '}
                          · Pet: {rev.petName}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${
                          i < rev.rating
                            ? 'text-[#A95025] dark:text-[#E9B78F] fill-current'
                            : 'text-[#E8D3BF] dark:text-[#57402F]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {rev.reviewText && (
                  <p className="text-sm text-[#60351F] dark:text-[#FFF1E3] leading-relaxed">
                    {rev.reviewText}
                  </p>
                )}

                {rev.vetResponse && replyingId !== rev.id && (
                  <div className="p-4 bg-[#F0DCC8]/65 dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl">
                    <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                      Your Clinic Response
                    </p>
                    <p className="mt-1 text-sm text-[#60351F] dark:text-[#FFF1E3]">
                      {rev.vetResponse}
                    </p>
                  </div>
                )}

                {replyingId === rev.id ? (
                  <div className="space-y-2.5 pt-1">
                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a courteous, helpful clinic response..."
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingId === rev.id || !replyText.trim()}
                        onClick={() => handleReplySubmit(rev.id)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-50 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        {submittingId === rev.id ? 'Saving...' : 'Save Response'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingId(null);
                          setReplyText('');
                        }}
                        className="px-3 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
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
