import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SidebarLayout } from './components/SidebarLayout';
import { ToastContainer } from './components/Toast';
import { auth, testConnection } from './lib/firebase';
import {
  checkIsAdmin,
  confirmFinalRecoveryByAdmin,
  confirmMatchClaimAndStartRecovery,
  createFoundItem,
  createLostReport,
  ensureUserProfile,
  fetchMatchesForUser,
  fetchMyFoundItems,
  fetchMyLostReports,
  fetchPublicFoundItems,
  fetchPublicLostReports,
  fetchUserNotifications,
  fetchUserRecoveries,
  markAllNotificationsRead,
  markNotificationRead,
  rejectMatchClaim,
  removeNotification,
  runAiMatchForLostItem,
  submitMatchClaimAnswers,
  subscribeToUserNotifications,
  updateRecoveryProgress,
  updateUserProfiles,
} from './lib/firestoreService';
import { countUnreadNotifications } from './lib/notifications';
import { filterActiveMatches, isFoundItemActive, isLostReportActive } from './lib/recoveryWorkflow';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AiMatchingPage } from './pages/AiMatchingPage';
import { GoogleLoginPage } from './pages/GoogleLoginPage';
import { LandingPage } from './pages/LandingPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { RecoveryTrackingPage } from './pages/RecoveryTrackingPage';
import { ReportFoundPage } from './pages/ReportFoundPage';
import { ReportLostPage } from './pages/ReportLostPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { VerificationPage } from './pages/VerificationPage';
import type {
  ClaimAnswer,
  FoundItem,
  ItemMatch,
  LostReport,
  NotificationItem,
  PageId,
  RecoveryRecord,
  RecoveryStage,
  ToastMessage,
  UserPrivateProfile,
  UserPublicProfile,
} from './types/app';

function DetectiveApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activePage, setActivePage] = useState<PageId>('landing');
  const [isAdmin, setIsAdmin] = useState(false);
  const [publicProfile, setPublicProfile] = useState<UserPublicProfile | null>(null);
  const [privateProfile, setPrivateProfile] = useState<UserPrivateProfile | null>(null);

  const [myLostReports, setMyLostReports] = useState<LostReport[]>([]);
  const [myFoundItems, setMyFoundItems] = useState<FoundItem[]>([]);
  const [publicLostReports, setPublicLostReports] = useState<LostReport[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);
  const [matches, setMatches] = useState<ItemMatch[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      let cleanDesc = description;
      if (cleanDesc) {
        try {
          const parsed = JSON.parse(cleanDesc) as { error?: string };
          if (parsed && parsed.error) cleanDesc = parsed.error;
        } catch {
          // Keep plain string description
        }
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, description: cleanDesc }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadAllWorkspaceData = useCallback(
    async (uid: string) => {
      setLoadingData(true);
      try {
        const [myLost, myFound, pubLost, pubFound, userMatches, userNotes, userRecs] =
          await Promise.all([
            fetchMyLostReports(uid),
            fetchMyFoundItems(uid),
            fetchPublicLostReports(),
            fetchPublicFoundItems(),
            fetchMatchesForUser(uid),
            fetchUserNotifications(uid),
            fetchUserRecoveries(uid),
          ]);
        setMyLostReports(myLost);
        setMyFoundItems(myFound);
        setPublicLostReports(pubLost);
        setFoundItems(pubFound);
        setMatches(userMatches);
        setNotifications(userNotes);
        setRecoveries(userRecs);
      } catch (err) {
        pushToast(
          'error',
          'Could not sync Firestore data',
          err instanceof Error ? err.message : undefined
        );
      } finally {
        setLoadingData(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setPublicProfile(null);
        setPrivateProfile(null);
        setMyLostReports([]);
        setMyFoundItems([]);
        setPublicLostReports([]);
        setFoundItems([]);
        setMatches([]);
        setNotifications([]);
        setRecoveries([]);
        setAuthReady(true);
        setActivePage((prev) => (prev === 'login' ? 'login' : 'landing'));
        return;
      }

      try {
        const [profiles, adminFlag] = await Promise.all([
          ensureUserProfile(nextUser),
          checkIsAdmin(nextUser),
        ]);
        setPublicProfile(profiles.publicProfile);
        setPrivateProfile(profiles.privateProfile);
        setIsAdmin(adminFlag);
        await loadAllWorkspaceData(nextUser.uid);
        setActivePage((prev) => (prev === 'login' || prev === 'landing' ? 'dashboard' : prev));
      } catch (err) {
        pushToast(
          'error',
          'Profile initialization failed',
          err instanceof Error ? err.message : undefined
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [loadAllWorkspaceData, pushToast]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsubscribe = subscribeToUserNotifications(
      user.uid,
      (liveNotifications) => {
        setNotifications(liveNotifications);
      },
      (err) => {
        console.error('Live notifications subscription error:', err);
      }
    );
    return () => unsubscribe();
  }, [user?.uid]);

  const handleNavigate = (page: PageId) => {
    if (!user && page !== 'landing' && page !== 'login') {
      setActivePage('login');
      return;
    }
    setActivePage(page);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActivePage('landing');
    pushToast('info', 'Signed out');
  };

  const handleRunAiMatch = async (lostItem: LostReport) => {
    try {
      const results = await runAiMatchForLostItem(lostItem, foundItems);
      if (user) {
        await loadAllWorkspaceData(user.uid);
      }
      if (results.length > 0) {
        pushToast(
          'success',
          `${results.length} AI ${results.length === 1 ? 'match' : 'matches'} found`,
          'Review match details and verify ownership.'
        );
        setActivePage('ai-matching');
      } else {
        pushToast('info', 'No close matches found yet', 'We will notify you when similar items appear.');
      }
    } catch (err) {
      pushToast('error', 'AI scan failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreateLost = async (input: {
    itemName: string;
    category: string;
    color: string;
    brand?: string;
    description: string;
    location: string;
    lastSeenAt: string;
    imageUrl?: string;
  }) => {
    if (!user) return;
    try {
      const created = await createLostReport({
        ownerId: user.uid,
        ownerName: publicProfile?.displayName || user.displayName || 'Student',
        ...input,
      });

      let matchedCount = 0;
      if (foundItems.length > 0) {
        try {
          const matchesFound = await runAiMatchForLostItem(created, foundItems);
          matchedCount = matchesFound.length;
        } catch {
          // Keep saved lost report even if AI scan has a transient hiccup
        }
      }

      await loadAllWorkspaceData(user.uid);

      if (matchedCount > 0) {
        pushToast(
          'success',
          'Lost report saved with AI matches',
          `Found ${matchedCount} potential ${matchedCount === 1 ? 'match' : 'matches'} on campus.`
        );
        setActivePage('ai-matching');
      } else {
        pushToast('success', 'Lost report published', 'Listed on your Student Dashboard.');
        setActivePage('dashboard');
      }
    } catch (err) {
      pushToast('error', 'Could not submit lost report', err instanceof Error ? err.message : undefined);
    }
  };

  const handleCreateFound = async (input: {
    itemName: string;
    category: string;
    color: string;
    brand?: string;
    description: string;
    location: string;
    keptLocation: string;
    imageUrl?: string;
  }) => {
    if (!user) return;
    try {
      const createdFound = await createFoundItem({
        finderId: user.uid,
        finderName: publicProfile?.displayName || user.displayName || 'Student',
        ...input,
      });

      const candidateLost = publicLostReports
        .filter((r) => isLostReportActive(r) && r.status === 'open' && r.ownerId !== user.uid)
        .sort((a, b) => Number(b.category === createdFound.category) - Number(a.category === createdFound.category))
        .slice(0, 4);

      let matchedOwners = 0;
      for (const lost of candidateLost) {
        try {
          const res = await runAiMatchForLostItem(lost, [createdFound]);
          if (res.length > 0) matchedOwners += res.length;
        } catch {
          // Non-blocking background match check
        }
      }

      await loadAllWorkspaceData(user.uid);
      pushToast(
        'success',
        'Found item published',
        matchedOwners > 0
          ? `Notified ${matchedOwners} potential owner(s) via AI match.`
          : 'Now visible to students searching campus inventory.'
      );
      setActivePage('dashboard');
    } catch (err) {
      pushToast('error', 'Could not publish found item', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSubmitClaimAnswers = async (match: ItemMatch, answers: ClaimAnswer[]) => {
    try {
      await submitMatchClaimAnswers(match, answers);
      if (user) await loadAllWorkspaceData(user.uid);
      pushToast(
        'success',
        'Claim answers submitted',
        'The finder has been notified to review your proof of ownership.'
      );
    } catch (err) {
      pushToast('error', 'Claim submission failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleConfirmClaim = async (match: ItemMatch) => {
    try {
      await confirmMatchClaimAndStartRecovery(match);
      if (user) await loadAllWorkspaceData(user.uid);
      pushToast(
        'success',
        'Ownership confirmed',
        'Match marked Claimed and added to Recovery Tracking.'
      );
      setActivePage('recovery');
    } catch (err) {
      pushToast('error', 'Could not confirm claim', err instanceof Error ? err.message : undefined);
    }
  };

  const handleRejectClaim = async (match: ItemMatch) => {
    try {
      await rejectMatchClaim(match);
      if (user) await loadAllWorkspaceData(user.uid);
      pushToast('info', 'Claim rejected', 'The claimant has been notified.');
    } catch (err) {
      pushToast('error', 'Could not reject claim', err instanceof Error ? err.message : undefined);
    }
  };

  const handleUpdateRecovery = async (
    recovery: RecoveryRecord,
    updates: {
      pickupLocation: string;
      scheduledHandover?: string;
      notes?: string;
      stage: RecoveryStage;
    }
  ) => {
    try {
      await updateRecoveryProgress(recovery, updates);
      if (user) await loadAllWorkspaceData(user.uid);
      pushToast('success', 'Recovery progress saved');
    } catch (err) {
      pushToast('error', 'Could not update recovery', err instanceof Error ? err.message : undefined);
    }
  };

  const handleAdminConfirmRecovery = async (recovery: RecoveryRecord) => {
    try {
      await confirmFinalRecoveryByAdmin({
        matchId: recovery.matchId,
        lostId: recovery.lostId,
        foundId: recovery.foundId,
        ownerId: recovery.ownerId,
        finderId: recovery.finderId,
        itemName: recovery.itemName,
        pickupLocation: recovery.pickupLocation,
        notes: recovery.notes,
      });
      if (user) await loadAllWorkspaceData(user.uid);
      pushToast(
        'success',
        'Recovery finalized (RECOVERED / RETURNED)',
        'Lost report marked RECOVERED, found item marked RETURNED, both removed from active listings, and both users notified.'
      );
    } catch (err) {
      pushToast(
        'error',
        'Could not finalize recovery',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleSaveProfile = async (
    pubUpdate: { displayName: string; campusDepartment?: string; avatarUrl?: string },
    privUpdate: {
      email: string;
      phone?: string;
      studentIdNumber?: string;
      preferredPickupPoint?: string;
      emailNotifications: boolean;
      matchAlerts: boolean;
    }
  ) => {
    if (!user) return;
    try {
      await updateUserProfiles(user.uid, pubUpdate, privUpdate);
      const refreshed = await ensureUserProfile(user);
      setPublicProfile(refreshed.publicProfile);
      setPrivateProfile(refreshed.privateProfile);
      pushToast('success', 'Profile settings saved');
    } catch (err) {
      pushToast('error', 'Could not update profile', err instanceof Error ? err.message : undefined);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#060D1A] text-slate-100 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
          Initializing Lost &amp; Found Detective...
        </div>
      </div>
    );
  }

  const unreadNotifications = countUnreadNotifications(notifications);
  const activeMatches = filterActiveMatches(matches, recoveries, myLostReports, myFoundItems);
  const pendingVerifications = activeMatches.filter(
    (m) => m.status === 'pending' || m.status === 'claim_submitted'
  ).length;

  let content = null;
  if (activePage === 'landing') {
    content = (
      <LandingPage
        isAuthenticated={Boolean(user)}
        openLostCount={myLostReports.filter((r) => isLostReportActive(r)).length}
        availableFoundCount={foundItems.filter((f) => isFoundItemActive(f)).length}
        recoveredCount={recoveries.length}
        onNavigate={handleNavigate}
      />
    );
  } else if (activePage === 'login' || !user) {
    content = (
      <GoogleLoginPage
        onNavigate={handleNavigate}
        onSuccessToast={(t, d) => pushToast('success', t, d)}
      />
    );
  } else {
    let innerPage = null;
    switch (activePage) {
      case 'dashboard':
        innerPage = (
          <StudentDashboardPage
            myLostReports={myLostReports}
            myFoundItems={myFoundItems}
            foundItems={foundItems}
            matches={matches}
            recoveries={recoveries}
            loading={loadingData}
            onRefresh={() => void loadAllWorkspaceData(user.uid)}
            onNavigate={handleNavigate}
            onRunAiMatch={handleRunAiMatch}
          />
        );
        break;
      case 'report-lost':
        innerPage = (
          <ReportLostPage
            onSubmitLost={handleCreateLost}
            onNavigate={handleNavigate}
            onErrorToast={(t, d) => pushToast('error', t, d)}
          />
        );
        break;
      case 'report-found':
        innerPage = (
          <ReportFoundPage
            onSubmitFound={handleCreateFound}
            onNavigate={handleNavigate}
            onErrorToast={(t, d) => pushToast('error', t, d)}
          />
        );
        break;
      case 'ai-matching':
        innerPage = (
          <AiMatchingPage
            currentUserId={user.uid}
            myLostReports={myLostReports}
            myFoundItems={myFoundItems}
            matches={matches}
            recoveries={recoveries}
            onRunAiMatch={handleRunAiMatch}
            onNavigate={handleNavigate}
          />
        );
        break;
      case 'verification':
        innerPage = (
          <VerificationPage
            currentUserId={user.uid}
            matches={matches}
            recoveries={recoveries}
            myLostReports={myLostReports}
            myFoundItems={myFoundItems}
            onSubmitClaimAnswers={handleSubmitClaimAnswers}
            onConfirmClaim={handleConfirmClaim}
            onRejectClaim={handleRejectClaim}
            onNavigate={handleNavigate}
          />
        );
        break;
      case 'notifications':
        innerPage = (
          <NotificationsPage
            notifications={notifications}
            onMarkRead={async (id) => {
              await markNotificationRead(id);
              await loadAllWorkspaceData(user.uid);
            }}
            onMarkAllRead={async () => {
              await markAllNotificationsRead(notifications);
              await loadAllWorkspaceData(user.uid);
              pushToast('success', 'All notifications marked read');
            }}
            onDelete={async (id) => {
              await removeNotification(id);
              await loadAllWorkspaceData(user.uid);
            }}
            onNavigate={handleNavigate}
          />
        );
        break;
      case 'recovery':
        innerPage = (
          <RecoveryTrackingPage
            currentUserId={user.uid}
            isAdmin={isAdmin}
            recoveries={recoveries}
            onUpdateRecovery={handleUpdateRecovery}
            onAdminConfirmRecovery={handleAdminConfirmRecovery}
          />
        );
        break;
      case 'admin':
        innerPage = (
          <AdminDashboardPage
            isAdmin={isAdmin}
            onSuccessToast={(t, d) => pushToast('success', t, d)}
            onErrorToast={(t, d) => pushToast('error', t, d)}
            onGlobalRefresh={() => loadAllWorkspaceData(user.uid)}
          />
        );
        break;
      case 'profile':
        innerPage = (
          <ProfileSettingsPage
            uid={user.uid}
            publicProfile={publicProfile}
            privateProfile={privateProfile}
            userEmail={user.email || ''}
            isAdmin={isAdmin}
            onSaveProfile={handleSaveProfile}
          />
        );
        break;
      default:
        innerPage = null;
    }

    content = (
      <SidebarLayout
        activePage={activePage}
        onNavigate={handleNavigate}
        onSignOut={() => void handleSignOut()}
        userProfile={publicProfile}
        userEmail={user.email || ''}
        isAdmin={isAdmin}
        unreadNotifications={unreadNotifications}
        pendingVerifications={pendingVerifications}
      >
        {innerPage}
      </SidebarLayout>
    );
  }

  return (
    <>
      {content}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DetectiveApp />
    </ErrorBoundary>
  );
}
