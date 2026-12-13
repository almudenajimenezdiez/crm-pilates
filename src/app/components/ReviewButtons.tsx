import { approveReview, rejectReview } from "../actions";

export function ReviewButtons({ reviewId }: { reviewId: number }) {
  return (
    <span className="flex gap-2">
      <form action={approveReview}><input type="hidden" name="review_id" value={reviewId} /><button className="rounded bg-stone-900 px-2 py-0.5 text-xs text-white">Es la misma persona: fusionar</button></form>
      <form action={rejectReview}><input type="hidden" name="review_id" value={reviewId} /><button className="rounded border border-stone-300 px-2 py-0.5 text-xs">Son personas distintas</button></form>
    </span>
  );
}
