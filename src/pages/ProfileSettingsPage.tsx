import { useState, type FormEvent } from 'react';
import { Loader2, Save, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import type { UserPrivateProfile, UserPublicProfile } from '../types/app';

interface ProfileSettingsPageProps {
  uid: string;
  publicProfile: UserPublicProfile | null;
  privateProfile: UserPrivateProfile | null;
  userEmail: string;
  isAdmin: boolean;
  onSaveProfile: (
    publicUpdate: { displayName: string; campusDepartment?: string; avatarUrl?: string },
    privateUpdate: {
      email: string;
      phone?: string;
      studentIdNumber?: string;
      preferredPickupPoint?: string;
      emailNotifications: boolean;
      matchAlerts: boolean;
    }
  ) => Promise<void>;
}

export function ProfileSettingsPage({
  uid,
  publicProfile,
  privateProfile,
  userEmail,
  isAdmin,
  onSaveProfile,
}: ProfileSettingsPageProps) {
  const [displayName, setDisplayName] = useState(publicProfile?.displayName ?? '');
  const [campusDepartment, setCampusDepartment] = useState(
    publicProfile?.campusDepartment ?? ''
  );
  const [phone, setPhone] = useState(privateProfile?.phone ?? '');
  const [studentIdNumber, setStudentIdNumber] = useState(
    privateProfile?.studentIdNumber ?? ''
  );
  const [preferredPickupPoint, setPreferredPickupPoint] = useState(
    privateProfile?.preferredPickupPoint ?? ''
  );
  const [emailNotifications, setEmailNotifications] = useState(
    privateProfile?.emailNotifications ?? true
  );
  const [matchAlerts, setMatchAlerts] = useState(privateProfile?.matchAlerts ?? true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile(
        {
          displayName: displayName.trim() || 'Student',
          campusDepartment: campusDepartment.trim() || undefined,
          avatarUrl: publicProfile?.avatarUrl,
        },
        {
          email: privateProfile?.email || userEmail,
          phone: phone.trim() || undefined,
          studentIdNumber: studentIdNumber.trim() || undefined,
          preferredPickupPoint: preferredPickupPoint.trim() || undefined,
          emailNotifications,
          matchAlerts,
        }
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="max-w-3xl mx-auto space-y-6"
    >
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-50">
          Profile Settings
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage your campus identity, private contact fields, and real-time match alert
          preferences.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 sm:p-7 space-y-6"
      >
        <div className="flex items-center gap-4 pb-5 border-b border-slate-800">
          {publicProfile?.avatarUrl ? (
            <img
              src={publicProfile.avatarUrl}
              alt={displayName || 'User'}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover border border-slate-700"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-lg font-bold text-cyan-300">
              {(displayName || userEmail).slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display font-semibold text-lg text-slate-100 truncate">
              {displayName || 'Student'}
            </p>
            <p className="text-xs text-slate-400 truncate">{userEmail}</p>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
              UID: {uid} {isAdmin ? '· Admin' : ''}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-sm font-medium text-slate-200">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-dept" className="block text-sm font-medium text-slate-200">
              Campus Department / Major
            </label>
            <input
              id="prof-dept"
              type="text"
              maxLength={100}
              value={campusDepartment}
              onChange={(e) => setCampusDepartment(e.target.value)}
              placeholder="e.g. Computer Science"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-phone" className="block text-sm font-medium text-slate-200">
              Private Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              maxLength={32}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Only visible to you"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-sid" className="block text-sm font-medium text-slate-200">
              Student ID Reference
            </label>
            <input
              id="prof-sid"
              type="text"
              maxLength={40}
              value={studentIdNumber}
              onChange={(e) => setStudentIdNumber(e.target.value)}
              placeholder="Private ID reference"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-pickup" className="block text-sm font-medium text-slate-200">
            Preferred Campus Handover Spot
          </label>
          <input
            id="prof-pickup"
            type="text"
            maxLength={160}
            value={preferredPickupPoint}
            onChange={(e) => setPreferredPickupPoint(e.target.value)}
            placeholder="e.g. Main Library Security Desk"
            className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#060D1A] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            Alert Preferences
          </div>
          <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
            <span className="text-sm text-slate-200">
              Instant AI Match Alerts in Notifications
            </span>
            <input
              type="checkbox"
              checked={matchAlerts}
              onChange={(e) => setMatchAlerts(e.target.checked)}
              className="w-4 h-4 accent-cyan-500"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer min-h-[40px]">
            <span className="text-sm text-slate-200">
              Handover & Verification Digest Preference
            </span>
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
              className="w-4 h-4 accent-cyan-500"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-6 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Profile Settings
          </button>
        </div>
      </form>
    </motion.div>
  );
}
