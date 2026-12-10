import { useState } from 'react';
import { ArrowLeft, CheckSquare, Loader2, ShieldCheck } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { motion } from 'motion/react';
import { auth, googleProvider } from '../lib/firebase';
import type { PageId } from '../types/app';

interface GoogleLoginPageProps {
  onNavigate: (page: PageId) => void;
  onSuccessToast: (title: string, description?: string) => void;
}

export function GoogleLoginPage({ onNavigate, onSuccessToast }: GoogleLoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      onSuccessToast(
        'Signed in successfully',
        `Welcome back, ${result.user.displayName || result.user.email || 'Student'}.`
      );
      onNavigate('dashboard');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060D1A] text-slate-100 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100 transition-colors min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Landing Page
        </button>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="rounded-2xl border border-slate-800 bg-[#0B1528] p-7 sm:p-8 shadow-2xl"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <CheckSquare className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h1 className="font-display font-bold text-xl text-slate-100">
                Lost & Found Detective
              </h1>
              <p className="text-xs text-cyan-400 font-medium">Verified Campus Access</p>
            </div>
          </div>

          <div className="space-y-2 mb-6">
            <h2 className="font-display font-semibold text-2xl text-slate-50">
              Sign in with Google
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Use your verified Google account to report lost or found belongings, answer AI
              verification checks, and track item handovers.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full min-h-[48px] flex items-center justify-center gap-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-5 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Connecting to Google...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                Continue with Google
              </>
            )}
          </button>

          <div className="mt-6 pt-5 border-t border-slate-800/80 flex items-start gap-2.5 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              Your contact details remain private in Firestore and are never displayed publicly on
              lost or found listings.
            </span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
