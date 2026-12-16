export type PlanPurpose =
  'tourism' | 'umrah' | 'ziyarah' | 'study' | 'relocation' | 'family' | 'other';
export type Transport = 'flight' | 'bus' | 'train' | 'car';
/** All verified women, women in the plan's cities, or only with her link. */
export type PlanVisibility = 'all' | 'cities' | 'link';

export type PlanMemberStatus = 'requested' | 'accepted' | 'declined' | 'left' | 'removed';

export interface PlanMember {
  memberId: string;
  status: PlanMemberStatus;
  role: 'member' | 'cohost';
  message: string;
  requestedAt: string;
}

export interface TravelPlan {
  id: string;
  posterId: string;
  /** Cities in order, never an address or a hotel. */
  route: string[];
  startDate: string;
  endDate: string;
  purpose: PlanPurpose;
  transport: Transport;
  companions: boolean;
  meetups: boolean;
  description: string;
  visibility: PlanVisibility;
  /** Places for companions, not counting her. */
  places: number;
  cancelled?: boolean;
  members: PlanMember[];
  createdAt: string;
}

export interface PlanInput {
  route: string[];
  startDate: string;
  endDate: string;
  purpose?: PlanPurpose;
  transport?: Transport;
  companions: boolean;
  meetups: boolean;
  description: string;
  visibility: PlanVisibility;
  places: number;
}
