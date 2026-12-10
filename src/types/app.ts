export const ITEM_CATEGORIES = [
  'ID card',
  'phone',
  'laptop',
  'wallet',
  'book',
  'keys',
  'bag',
  'other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export type PageId =
  | 'landing'
  | 'login'
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'ai-matching'
  | 'verification'
  | 'notifications'
  | 'recovery'
  | 'admin'
  | 'profile';

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  campusDepartment?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateProfile {
  uid: string;
  email: string;
  phone?: string;
  studentIdNumber?: string;
  preferredPickupPoint?: string;
  emailNotifications: boolean;
  matchAlerts: boolean;
  updatedAt?: unknown;
}

export interface LostReport {
  id: string;
  ownerId: string;
  ownerName: string;
  itemName: string;
  category: ItemCategory | string;
  color: string;
  brand?: string;
  description: string;
  location: string;
  lastSeenAt: string;
  imageUrl?: string;
  status: 'open' | 'matched' | 'claimed' | 'RECOVERED' | 'recovered' | 'archived';
  active?: boolean;
  isPublic: boolean;
  recoveredAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FoundItem {
  id: string;
  finderId: string;
  finderName: string;
  itemName: string;
  category: ItemCategory | string;
  color: string;
  brand?: string;
  description: string;
  location: string;
  keptLocation: string;
  imageUrl?: string;
  status: 'available' | 'matched' | 'claimed' | 'RETURNED' | 'recovered' | 'archived';
  active?: boolean;
  isPublic: boolean;
  recoveredAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClaimAnswer {
  question: string;
  answer: string;
}

export interface ItemMatch {
  id: string;
  lostId: string;
  lostOwnerId: string;
  lostItemName: string;
  foundId: string;
  finderId: string;
  foundItemName: string;
  foundCategory?: string;
  foundLocation?: string;
  foundKeptLocation?: string;
  foundImageUrl?: string;
  score: number;
  reason: string;
  distinguishingQuestions: string[];
  claimAnswers?: ClaimAnswer[];
  status: 'pending' | 'claim_submitted' | 'claimed' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  senderId: string;
  title: string;
  message: string;
  type: 'match' | 'claim' | 'confirmed' | 'recovery' | 'system';
  relatedId?: string;
  dedupeKey?: string;
  read: boolean;
  createdAt?: unknown;
}

export type RecoveryStage = 'verified' | 'pickup_scheduled' | 'handed_over' | 'completed';

export interface RecoveryRecord {
  id: string;
  matchId: string;
  lostId: string;
  foundId: string;
  ownerId: string;
  finderId: string;
  itemName: string;
  pickupLocation: string;
  scheduledHandover?: string;
  notes?: string;
  stage: RecoveryStage;
  recoveredAt?: unknown;
  confirmedByAdminId?: string;
  confirmedByAdminEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  id: string;
  uid: string;
  email: string;
  grantedAt?: unknown;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
