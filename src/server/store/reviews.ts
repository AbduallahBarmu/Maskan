import type { Review } from '@/types/review';
import { getDb } from '../db/client';
import { databaseReviewStore } from './reviews-db';

/** Reviews. A service reads one, changes it and saves it whole. */
export interface ReviewStore {
  /** Every review, deleted and removed ones too, oldest first. */
  all(): Promise<Review[]>;
  get(id: string): Promise<Review | undefined>;
  insert(review: Review): Promise<void>;
  save(review: Review): Promise<void>;
}

let current: ReviewStore | undefined;

export function reviewStore(): ReviewStore {
  current ??= databaseReviewStore(getDb);
  return current;
}

/** Chooses the store: the database in the app, memory in unit tests. */
export function setReviewStore(store: ReviewStore): void {
  current = store;
}

/** Reviews in memory: the unit tests' store, and the shape both agree on. */
export function memoryReviewStore(list: Review[]): ReviewStore {
  return {
    async all() {
      return list;
    },
    async get(id) {
      return list.find((r) => r.id === id);
    },
    async insert(review) {
      list.push(review);
    },
    async save(review) {
      const i = list.findIndex((r) => r.id === review.id);
      if (i >= 0) list[i] = review;
    },
  };
}
