import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import type {
  AdminRecord,
  ClaimAnswer,
  FoundItem,
  ItemMatch,
  LostReport,
  NotificationItem,
  RecoveryRecord,
  RecoveryStage,
  UserPrivateProfile,
  UserPublicProfile,
} from '../types/app';
import {
  RecoveryValidationError,
  executeRecoveryTransaction,
  filterActiveFoundItems,
  filterActiveLostReports,
  filterMatchableFoundItems,
  isLostReportActive,
} from './recoveryWorkflow';
import {
  buildClaimReviewedNotificationPayload,
  buildClaimSubmittedNotificationPayload,
  buildMatchNotificationPayloads,
  buildRecoveryProgressNotificationPayload,
  dedupeNotifications,
  sendNotificationIdempotent,
  toNotificationDocumentPayload,
  type NotificationCreateInput,
} from './notifications';
import {
  normalizeLegacyClaimDoc,
  normalizeMatchPendingClaim,
  sortClaimsNewestFirst,
  type PendingClaimView,
} from './adminClaims';

const QUERY_LIMIT = 50;

function trimClamp(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

// --- Image Upload via Express Server ---
export async function uploadItemPhoto(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Only image files (JPG, PNG, WebP, GIF) are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image exceeds the 5 MB limit.');
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const response = await fetch('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mimeType: file.type,
      base64Data,
    }),
  });

  const payload = (await response.json()) as { url?: string; error?: string };
  if (!response.ok || !payload.url) {
    throw new Error(payload.error || 'Photo upload failed.');
  }
  return payload.url;
}

// --- User Profile Sync (Split Collection Strategy) ---
export async function ensureUserProfile(user: User): Promise<{
  publicProfile: UserPublicProfile;
  privateProfile: UserPrivateProfile;
}> {
  const uid = user.uid;
  const publicRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'profile');

  try {
    const [pubSnap, privSnap] = await Promise.all([getDoc(publicRef), getDoc(privateRef)]);

    const displayName = trimClamp(user.displayName || user.email?.split('@')[0] || 'Student', 100);
    const avatarUrl = trimClamp(user.photoURL, 500);
    const email = trimClamp(user.email || 'student@campus.edu', 180);

    if (!pubSnap.exists()) {
      const newPublic: Record<string, unknown> = {
        uid,
        displayName,
        ...(avatarUrl ? { avatarUrl } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(publicRef, newPublic);
    }

    if (!privSnap.exists()) {
      const newPrivate: Record<string, unknown> = {
        uid,
        email,
        emailNotifications: true,
        matchAlerts: true,
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, newPrivate);
    }

    const [finalPub, finalPriv] = await Promise.all([getDoc(publicRef), getDoc(privateRef)]);
    return {
      publicProfile: (finalPub.data() as UserPublicProfile) ?? { uid, displayName },
      privateProfile: (finalPriv.data() as UserPrivateProfile) ?? {
        uid,
        email,
        emailNotifications: true,
        matchAlerts: true,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfiles(
  uid: string,
  publicUpdate: { displayName: string; campusDepartment?: string; avatarUrl?: string },
  privateUpdate: {
    email: string;
    phone?: string;
    studentIdNumber?: string;
    preferredPickupPoint?: string;
    emailNotifications: boolean;
    matchAlerts: boolean;
  }
): Promise<void> {
  const publicRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'profile');

  try {
    const pubPayload: Record<string, unknown> = {
      displayName: trimClamp(publicUpdate.displayName, 100) || 'Student',
      updatedAt: serverTimestamp(),
    };
    const dept = trimClamp(publicUpdate.campusDepartment, 100);
    if (dept) pubPayload.campusDepartment = dept;
    const avatar = trimClamp(publicUpdate.avatarUrl, 500);
    if (avatar) pubPayload.avatarUrl = avatar;

    const privPayload: Record<string, unknown> = {
      email: trimClamp(privateUpdate.email, 180),
      emailNotifications: Boolean(privateUpdate.emailNotifications),
      matchAlerts: Boolean(privateUpdate.matchAlerts),
      updatedAt: serverTimestamp(),
    };
    const phone = trimClamp(privateUpdate.phone, 32);
    if (phone) privPayload.phone = phone;
    const sid = trimClamp(privateUpdate.studentIdNumber, 40);
    if (sid) privPayload.studentIdNumber = sid;
    const pickup = trimClamp(privateUpdate.preferredPickupPoint, 160);
    if (pickup) privPayload.preferredPickupPoint = pickup;

    await Promise.all([updateDoc(publicRef, pubPayload), updateDoc(privateRef, privPayload)]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Admin Check ---
export async function checkIsAdmin(user: User): Promise<boolean> {
  if (user.email === 'shaikateek08@gmail.com' && user.emailVerified) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function fetchAdmins(): Promise<AdminRecord[]> {
  try {
    const q = query(collection(db, 'admins'), limit(QUERY_LIMIT));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function grantAdminRole(uid: string, email: string): Promise<void> {
  const cleanUid = trimClamp(uid, 128);
  const cleanEmail = trimClamp(email, 180);
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      grantedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

// --- Lost Reports ---
export async function fetchMyLostReports(uid: string): Promise<LostReport[]> {
  try {
    const q = query(
      collection(db, 'lost_reports'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostReport, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lost_reports');
  }
}

export async function fetchPublicLostReports(): Promise<LostReport[]> {
  try {
    const q = query(
      collection(db, 'lost_reports'),
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostReport, 'id'>) }));
    return filterActiveLostReports(rows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lost_reports');
  }
}

export async function fetchAllLostReportsAdmin(): Promise<LostReport[]> {
  try {
    const q = query(collection(db, 'lost_reports'), orderBy('createdAt', 'desc'), limit(QUERY_LIMIT));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostReport, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lost_reports');
  }
}

export async function createLostReport(input: {
  ownerId: string;
  ownerName: string;
  itemName: string;
  category: string;
  color: string;
  brand?: string;
  description: string;
  location: string;
  lastSeenAt: string;
  imageUrl?: string;
}): Promise<LostReport> {
  try {
    const payload: Record<string, unknown> = {
      ownerId: input.ownerId,
      ownerName: trimClamp(input.ownerName, 100) || 'Student',
      itemName: trimClamp(input.itemName, 120),
      category: input.category,
      color: trimClamp(input.color, 60),
      description: trimClamp(input.description, 1000),
      location: trimClamp(input.location, 160),
      lastSeenAt: trimClamp(input.lastSeenAt, 64),
      status: 'open',
      active: true,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const brand = trimClamp(input.brand, 80);
    if (brand) payload.brand = brand;
    const imageUrl = trimClamp(input.imageUrl, 500);
    if (imageUrl) payload.imageUrl = imageUrl;

    const ref = await addDoc(collection(db, 'lost_reports'), payload);
    return {
      id: ref.id,
      ownerId: input.ownerId,
      ownerName: String(payload.ownerName),
      itemName: String(payload.itemName),
      category: input.category,
      color: String(payload.color),
      ...(brand ? { brand } : {}),
      description: String(payload.description),
      location: String(payload.location),
      lastSeenAt: String(payload.lastSeenAt),
      ...(imageUrl ? { imageUrl } : {}),
      status: 'open',
      active: true,
      isPublic: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'lost_reports');
  }
}

export async function updateLostReportStatus(
  reportId: string,
  status: LostReport['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'lost_reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lost_reports/${reportId}`);
  }
}

export async function deleteLostReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lost_reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lost_reports/${reportId}`);
  }
}

// --- Found Items ---
export async function fetchMyFoundItems(uid: string): Promise<FoundItem[]> {
  try {
    const q = query(
      collection(db, 'found_items'),
      where('finderId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'found_items');
  }
}

export async function fetchPublicFoundItems(): Promise<FoundItem[]> {
  try {
    const q = query(
      collection(db, 'found_items'),
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundItem, 'id'>) }));
    return filterActiveFoundItems(rows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'found_items');
  }
}

export async function fetchAllFoundItemsAdmin(): Promise<FoundItem[]> {
  try {
    const q = query(collection(db, 'found_items'), orderBy('createdAt', 'desc'), limit(QUERY_LIMIT));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'found_items');
  }
}

export async function createFoundItem(input: {
  finderId: string;
  finderName: string;
  itemName: string;
  category: string;
  color: string;
  brand?: string;
  description: string;
  location: string;
  keptLocation: string;
  imageUrl?: string;
}): Promise<FoundItem> {
  try {
    const payload: Record<string, unknown> = {
      finderId: input.finderId,
      finderName: trimClamp(input.finderName, 100) || 'Student',
      itemName: trimClamp(input.itemName, 120),
      category: input.category,
      color: trimClamp(input.color, 60),
      description: trimClamp(input.description, 1000),
      location: trimClamp(input.location, 160),
      keptLocation: trimClamp(input.keptLocation, 160),
      status: 'available',
      active: true,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const brand = trimClamp(input.brand, 80);
    if (brand) payload.brand = brand;
    const imageUrl = trimClamp(input.imageUrl, 500);
    if (imageUrl) payload.imageUrl = imageUrl;

    const ref = await addDoc(collection(db, 'found_items'), payload);
    return {
      id: ref.id,
      finderId: input.finderId,
      finderName: String(payload.finderName),
      itemName: String(payload.itemName),
      category: input.category,
      color: String(payload.color),
      ...(brand ? { brand } : {}),
      description: String(payload.description),
      location: String(payload.location),
      keptLocation: String(payload.keptLocation),
      ...(imageUrl ? { imageUrl } : {}),
      status: 'available',
      active: true,
      isPublic: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'found_items');
  }
}

export async function updateFoundItemStatus(
  itemId: string,
  status: FoundItem['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'found_items', itemId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `found_items/${itemId}`);
  }
}

export async function deleteFoundItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'found_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `found_items/${itemId}`);
  }
}

// --- AI Matching & Matches Collection ---
export async function runAiMatchForLostItem(
  lostItem: LostReport,
  candidateFoundItems: FoundItem[]
): Promise<ItemMatch[]> {
  if (!isLostReportActive(lostItem)) {
    return [];
  }

  const candidates = filterMatchableFoundItems(candidateFoundItems);
  if (candidates.length === 0) return [];

  const response = await fetch('/api/ai/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lostItem: {
        id: lostItem.id,
        itemName: lostItem.itemName,
        category: lostItem.category,
        color: lostItem.color,
        brand: lostItem.brand,
        description: lostItem.description,
        location: lostItem.location,
        status: lostItem.status,
        active: lostItem.active,
      },
      foundItems: candidates.map((f) => ({
        id: f.id,
        itemName: f.itemName,
        category: f.category,
        color: f.color,
        brand: f.brand,
        description: f.description,
        location: f.location,
        keptLocation: f.keptLocation,
        status: f.status,
        active: f.active,
      })),
    }),
  });

  const data = (await response.json()) as {
    matches?: Array<{
      foundId: string;
      score: number;
      reason: string;
      distinguishingQuestions: string[];
    }>;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || 'AI matching failed.');
  }

  const aiMatches = data.matches ?? [];
  const foundById = new Map(candidates.map((f) => [f.id, f]));
  const createdMatches: ItemMatch[] = [];

  for (const m of aiMatches) {
    const found = foundById.get(m.foundId);
    if (!found) continue;

    const docId = `${lostItem.id}_${found.id}`.slice(0, 128);
    const questions = (m.distinguishingQuestions || [])
      .map((q) => trimClamp(q, 300))
      .filter(Boolean)
      .slice(0, 5);
    if (questions.length === 0) {
      questions.push('Describe one unique identifying detail or scratch on this item.');
    }

    const matchRef = doc(db, 'matches', docId);
    try {
      const existingSnap = await getDoc(matchRef);
      if (existingSnap.exists()) {
        createdMatches.push({
          id: existingSnap.id,
          ...(existingSnap.data() as Omit<ItemMatch, 'id'>),
        });
        continue;
      }

      const payload: Record<string, unknown> = {
        lostId: lostItem.id,
        lostOwnerId: lostItem.ownerId,
        lostItemName: trimClamp(lostItem.itemName, 120),
        foundId: found.id,
        finderId: found.finderId,
        foundItemName: trimClamp(found.itemName, 120),
        foundCategory: trimClamp(found.category, 40),
        foundLocation: trimClamp(found.location, 160),
        foundKeptLocation: trimClamp(found.keptLocation, 160),
        ...(found.imageUrl ? { foundImageUrl: trimClamp(found.imageUrl, 500) } : {}),
        score: Math.max(0, Math.min(100, Math.round(m.score))),
        reason: trimClamp(m.reason, 500) || 'Attributes and location align closely.',
        distinguishingQuestions: questions,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(matchRef, payload);

      const createdMatch: ItemMatch = {
        id: docId,
        lostId: lostItem.id,
        lostOwnerId: lostItem.ownerId,
        lostItemName: String(payload.lostItemName),
        foundId: found.id,
        finderId: found.finderId,
        foundItemName: String(payload.foundItemName),
        foundCategory: found.category,
        foundLocation: found.location,
        foundKeptLocation: found.keptLocation,
        ...(found.imageUrl ? { foundImageUrl: found.imageUrl } : {}),
        score: Number(payload.score),
        reason: String(payload.reason),
        distinguishingQuestions: questions,
        status: 'pending',
      };
      createdMatches.push(createdMatch);

      // Notify both lost item owner and found item holder (deduplicated)
      if (auth.currentUser) {
        const matchNotifications = buildMatchNotificationPayloads({
          match: createdMatch,
          actorUid: auth.currentUser.uid,
        });
        for (const notif of matchNotifications) {
          await createNotificationIdempotent(notif);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `matches/${docId}`);
    }
  }

  return createdMatches;
}

export async function fetchMatchesForUser(uid: string): Promise<ItemMatch[]> {
  try {
    const qOwner = query(
      collection(db, 'matches'),
      where('lostOwnerId', '==', uid),
      limit(QUERY_LIMIT)
    );
    const qFinder = query(
      collection(db, 'matches'),
      where('finderId', '==', uid),
      limit(QUERY_LIMIT)
    );

    const [ownerSnap, finderSnap] = await Promise.all([getDocs(qOwner), getDocs(qFinder)]);
    const byId = new Map<string, ItemMatch>();

    for (const d of [...ownerSnap.docs, ...finderSnap.docs]) {
      byId.set(d.id, { id: d.id, ...(d.data() as Omit<ItemMatch, 'id'>) });
    }

    return Array.from(byId.values()).sort((a, b) => b.score - a.score);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function fetchAllMatchesAdmin(): Promise<ItemMatch[]> {
  try {
    const q = query(collection(db, 'matches'), orderBy('createdAt', 'desc'), limit(QUERY_LIMIT));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ItemMatch, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function fetchPendingClaimsAdmin(): Promise<PendingClaimView[]> {
  try {
    const matchClaimsQuery = query(
      collection(db, 'matches'),
      where('status', '==', 'claim_submitted'),
      limit(QUERY_LIMIT)
    );
    const legacyClaimsQuery = query(collection(db, 'claims'), limit(QUERY_LIMIT));

    const [matchSnap, legacySnap] = await Promise.all([
      getDocs(matchClaimsQuery),
      getDocs(legacyClaimsQuery).catch(() => null),
    ]);

    const combined: PendingClaimView[] = [];
    for (const d of matchSnap.docs) {
      const match = { id: d.id, ...(d.data() as Omit<ItemMatch, 'id'>) };
      const normalized = normalizeMatchPendingClaim(match);
      if (normalized) combined.push(normalized);
    }

    if (legacySnap) {
      for (const d of legacySnap.docs) {
        const normalized = normalizeLegacyClaimDoc(
          d.id,
          d.data() as Record<string, unknown>
        );
        if (normalized) combined.push(normalized);
      }
    }

    return sortClaimsNewestFirst(combined);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function submitMatchClaimAnswers(
  match: ItemMatch,
  answers: ClaimAnswer[]
): Promise<void> {
  const sanitized = answers
    .slice(0, 5)
    .map((entry) => ({
      question: trimClamp(entry.question, 300),
      answer: trimClamp(entry.answer, 600),
    }))
    .filter((entry) => entry.question && entry.answer);

  if (sanitized.length === 0) {
    throw new Error('Please answer at least one verification question.');
  }

  try {
    await updateDoc(doc(db, 'matches', match.id), {
      claimAnswers: sanitized,
      status: 'claim_submitted',
      updatedAt: serverTimestamp(),
    });

    if (auth.currentUser && match.status === 'pending') {
      await createNotificationIdempotent(
        buildClaimSubmittedNotificationPayload({
          match,
          actorUid: auth.currentUser.uid,
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `matches/${match.id}`);
  }
}

export async function confirmMatchClaimAndStartRecovery(match: ItemMatch): Promise<string> {
  try {
    const batch = writeBatch(db);
    const matchRef = doc(db, 'matches', match.id);
    batch.update(matchRef, {
      status: 'claimed',
      updatedAt: serverTimestamp(),
    });

    const recoveryId = `rec_${match.id}`.slice(0, 128);
    const recoveryRef = doc(db, 'recoveries', recoveryId);
    batch.set(recoveryRef, {
      matchId: match.id,
      lostId: match.lostId,
      foundId: match.foundId,
      ownerId: match.lostOwnerId,
      finderId: match.finderId,
      itemName: trimClamp(match.foundItemName || match.lostItemName, 120),
      pickupLocation: trimClamp(match.foundKeptLocation || match.foundLocation || 'Campus Lost & Found Desk', 160),
      stage: 'verified',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    if (auth.currentUser) {
      await createNotificationIdempotent(
        buildClaimReviewedNotificationPayload({
          match,
          outcome: 'approved',
          recoveryId,
          actorUid: auth.currentUser.uid,
        })
      );
    }

    return recoveryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `matches/${match.id}`);
  }
}

export async function rejectMatchClaim(match: ItemMatch): Promise<void> {
  try {
    await updateDoc(doc(db, 'matches', match.id), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });

    if (auth.currentUser) {
      await createNotificationIdempotent(
        buildClaimReviewedNotificationPayload({
          match,
          outcome: 'rejected',
          actorUid: auth.currentUser.uid,
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `matches/${match.id}`);
  }
}

// --- Notifications ---
export async function createNotificationIdempotent(
  input: NotificationCreateInput
): Promise<void> {
  try {
    await sendNotificationIdempotent(
      {
        nowTimestamp: () => serverTimestamp(),
        exists: async () => false,
        create: async (notificationId, payload) => {
          await setDoc(doc(db, 'notifications', notificationId), payload);
        },
      },
      input
    );
  } catch (error) {
    // If deterministic notification ID already exists, Firestore rejects update cleanly;
    // ignore duplicate permission-denied on an existing deterministic notification doc,
    // otherwise surface the real Firestore error.
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('already exists')) {
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `notifications/${input.id}`);
  }
}

export async function createNotification(input: {
  userId: string;
  senderId: string;
  title: string;
  message: string;
  type: NotificationItem['type'];
  relatedId?: string;
  dedupeKey?: string;
}): Promise<void> {
  try {
    const cleanId = trimClamp(input.dedupeKey, 128);
    if (cleanId) {
      await createNotificationIdempotent({
        id: cleanId,
        dedupeKey: cleanId,
        userId: input.userId,
        senderId: input.senderId,
        title: input.title,
        message: input.message,
        type: input.type,
        relatedId: input.relatedId,
      });
      return;
    }

    const payload = toNotificationDocumentPayload(
      {
        id: '',
        dedupeKey: '',
        userId: input.userId,
        senderId: input.senderId,
        title: input.title,
        message: input.message,
        type: input.type,
        relatedId: input.relatedId,
      },
      serverTimestamp()
    );
    delete payload.dedupeKey;
    await addDoc(collection(db, 'notifications'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function fetchUserNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<NotificationItem, 'id'>),
    }));
    return dedupeNotifications(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export function subscribeToUserNotifications(
  uid: string,
  onData: (notifications: NotificationItem[]) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<NotificationItem, 'id'>),
      }));
      onData(dedupeNotifications(items));
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.error('Notification listener error:', error);
      }
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notifications: NotificationItem[]): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function removeNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

// --- Recovery Tracking ---
export async function fetchUserRecoveries(uid: string): Promise<RecoveryRecord[]> {
  try {
    const qOwner = query(
      collection(db, 'recoveries'),
      where('ownerId', '==', uid),
      limit(QUERY_LIMIT)
    );
    const qFinder = query(
      collection(db, 'recoveries'),
      where('finderId', '==', uid),
      limit(QUERY_LIMIT)
    );

    const [ownerSnap, finderSnap] = await Promise.all([getDocs(qOwner), getDocs(qFinder)]);
    const byId = new Map<string, RecoveryRecord>();
    for (const d of [...ownerSnap.docs, ...finderSnap.docs]) {
      byId.set(d.id, { id: d.id, ...(d.data() as Omit<RecoveryRecord, 'id'>) });
    }
    return Array.from(byId.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'recoveries');
  }
}

export async function fetchAllRecoveriesAdmin(): Promise<RecoveryRecord[]> {
  try {
    const q = query(collection(db, 'recoveries'), orderBy('createdAt', 'desc'), limit(QUERY_LIMIT));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecoveryRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'recoveries');
  }
}

export async function updateRecoveryProgress(
  recovery: RecoveryRecord,
  updates: {
    pickupLocation: string;
    scheduledHandover?: string;
    notes?: string;
    stage: RecoveryStage;
  }
): Promise<void> {
  if (updates.stage === 'completed') {
    throw new Error('Only authorized administrators can confirm final recovery.');
  }

  try {
    const payload: Record<string, unknown> = {
      pickupLocation: trimClamp(updates.pickupLocation, 160),
      stage: updates.stage,
      updatedAt: serverTimestamp(),
    };
    const sched = trimClamp(updates.scheduledHandover, 80);
    if (sched) payload.scheduledHandover = sched;
    const notes = trimClamp(updates.notes, 500);
    if (notes) payload.notes = notes;

    await updateDoc(doc(db, 'recoveries', recovery.id), payload);

    if (auth.currentUser && updates.stage !== recovery.stage) {
      const recipientId =
        auth.currentUser.uid === recovery.ownerId ? recovery.finderId : recovery.ownerId;
      try {
        await createNotificationIdempotent(
          buildRecoveryProgressNotificationPayload({
            recoveryId: recovery.id,
            recipientId,
            actorUid: auth.currentUser.uid,
            itemName: recovery.itemName,
            stage: updates.stage,
            pickupLocation: String(payload.pickupLocation),
          })
        );
      } catch (notifError) {
        // Stage notification IDs are deterministic per stage; ignore duplicate/non-critical notification errors
        console.warn('Skipped duplicate or non-critical stage notification:', notifError);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `recoveries/${recovery.id}`);
  }
}

/**
 * Atomically confirms final item recovery by an authorized administrator.
 * Updates lost_reports -> status: 'RECOVERED', active: false, isPublic: false, recoveredAt;
 * updates found_items -> status: 'RETURNED', active: false, isPublic: false, recoveredAt;
 * creates/finalizes recovery record in 'recoveries'; prevents duplicates; preserves records;
 * and notifies both owner and finder.
 */
export async function confirmFinalRecoveryByAdmin(input: {
  matchId: string;
  lostId: string;
  foundId: string;
  ownerId: string;
  finderId: string;
  itemName: string;
  pickupLocation?: string;
  notes?: string;
}): Promise<string> {
  const adminUser = auth.currentUser;
  if (!adminUser) {
    throw new RecoveryValidationError('Administrator authentication is required.');
  }

  const recoveryId = `rec_${input.matchId}`.slice(0, 128);
  const lostRef = doc(db, 'lost_reports', input.lostId);
  const foundRef = doc(db, 'found_items', input.foundId);
  const matchRef = doc(db, 'matches', input.matchId);
  const recoveryRef = doc(db, 'recoveries', recoveryId);

  try {
    await runTransaction(db, async (transaction) => {
      await executeRecoveryTransaction(
        {
          adminUser: { uid: adminUser.uid, email: adminUser.email },
          nowTimestamp: () => serverTimestamp(),
          getLost: async () => {
            const snap = await transaction.get(lostRef);
            return {
              exists: snap.exists(),
              data: snap.exists()
                ? (snap.data() as Pick<LostReport, 'status' | 'active'>)
                : undefined,
            };
          },
          getFound: async () => {
            const snap = await transaction.get(foundRef);
            return {
              exists: snap.exists(),
              data: snap.exists()
                ? (snap.data() as Pick<FoundItem, 'status' | 'active'>)
                : undefined,
            };
          },
          getMatch: async () => {
            const snap = await transaction.get(matchRef);
            return {
              exists: snap.exists(),
              data: snap.exists() ? (snap.data() as Pick<ItemMatch, 'status'>) : undefined,
            };
          },
          getRecovery: async () => {
            const snap = await transaction.get(recoveryRef);
            return {
              exists: snap.exists(),
              data: snap.exists()
                ? (snap.data() as Pick<RecoveryRecord, 'stage' | 'pickupLocation'>)
                : undefined,
            };
          },
          updateLost: (_id, patch) => {
            transaction.update(lostRef, patch);
          },
          updateFound: (_id, patch) => {
            transaction.update(foundRef, patch);
          },
          updateMatch: (_id, patch) => {
            transaction.update(matchRef, patch);
          },
          updateRecovery: (_id, patch) => {
            transaction.update(recoveryRef, patch);
          },
          createRecovery: (_id, payload) => {
            transaction.set(recoveryRef, payload);
          },
          createNotification: (notificationId, payload) => {
            const notifRef = doc(db, 'notifications', notificationId);
            transaction.set(notifRef, payload);
          },
        },
        input
      );
    });

    return recoveryId;
  } catch (error) {
    if (error instanceof RecoveryValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `recoveries/${recoveryId}`);
  }
}
