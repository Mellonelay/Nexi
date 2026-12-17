import type { KycReview, KycStatus } from "../types";

export function canDecideKycStatus(status: KycStatus): boolean {
  return status === "pending";
}

export function findPendingKycReview(
  reviews: readonly KycReview[],
  reviewId: string,
): KycReview | null {
  const current = reviews.find((review) => review.id === reviewId);
  return current && canDecideKycStatus(current.status) ? current : null;
}
