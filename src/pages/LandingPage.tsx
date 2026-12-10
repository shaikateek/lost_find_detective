import {
  ArrowRight,
  BellRing,
  CheckSquare,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { PageId } from '../types/app';

interface LandingPageProps {
  isAuthenticated: boolean;
  openLostCount: number;
  availableFoundCount: number;
  recoveredCount: number;
  onNavigate: (page: PageId) => void;
}

export function LandingPage({
  isAuthenticated,
  openLostCount,
  availableFoundCount,
  recoveredCount,
  onNavigate,
}: LandingPageProps) {
  const workflowSteps = [
    {
      icon: Sparkles,
      title: '1. Report & AI Scan',
      description:
        'Log lost or found belongings with location, category, and photos. Gemini AI compares attributes and generates confidence scores.',
    },
    {
      icon: UserCheck,
      title: '2. Ownership Verification',
      description:
        'Owners answer AI-generated distinguishing questions—serial clues, stickers, or marks—before the finder confirms the claim.',
    },
    {
      icon: PackageCheck,
      title: '3. Tracked Handover',
      description:
        'Coordinate safe campus pickup locations across four tracked stages from verification through completed return.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#060D1A] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060D1A]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <CheckSquare className="w-5 h-5 text-cyan-400" />
            </div>
            <span className="font-display font-bold text-base tracking-tight text-slate-100">
              Lost & Found Detective
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            <a href="#how-it-works" className="hover:text-slate-100 transition-colors">
              How It Works
            </a>
            <a href="#campus-trust" className="hover:text-slate-100 transition-colors">
              Verification
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-4 transition-colors"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-4 transition-colors"
              >
                Sign In with Google
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="lg:col-span-6 space-y-6"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
                Campus Recovery Intelligence
              </p>
              <h1
                className="font-display font-bold text-4xl sm:text-5xl text-slate-50 leading-[1.08] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Recover lost campus gear with AI verification.
              </h1>
              <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-xl">
                Report misplaced laptops, ID cards, keys, or bags in seconds. Our Detective engine
                matches descriptions, poses private proof-of-ownership questions, and tracks safe
                handover.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate(isAuthenticated ? 'report-lost' : 'login')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-6 transition-colors"
                >
                  {isAuthenticated ? 'Report a Lost Item' : 'Get Started with Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(isAuthenticated ? 'report-found' : 'login')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#0B1528] hover:border-cyan-500/40 hover:bg-[#111E36] text-slate-100 font-semibold text-sm px-6 transition-colors"
                >
                  I Found an Item
                </button>
              </div>

              {isAuthenticated && (
                <div className="pt-4 grid grid-cols-3 gap-4 border-t border-slate-800/90 max-w-md">
                  <div>
                    <p className="text-2xl font-display font-bold text-slate-100 tabular-nums">
                      {openLostCount}
                    </p>
                    <p className="text-xs text-slate-400">Active Lost Reports</p>
                  </div>
                  <div>
                    <p className="text-2xl font-display font-bold text-cyan-400 tabular-nums">
                      {availableFoundCount}
                    </p>
                    <p className="text-xs text-slate-400">Found Items Listed</p>
                  </div>
                  <div>
                    <p className="text-2xl font-display font-bold text-emerald-400 tabular-nums">
                      {recoveredCount}
                    </p>
                    <p className="text-xs text-slate-400">Tracked Recoveries</p>
                  </div>
                </div>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.05 }}
              className="lg:col-span-6"
            >
              <div className="rounded-2xl border border-slate-800 bg-[#0B1528] overflow-hidden shadow-2xl shadow-cyan-950/20">
                <img
                  src="/src/assets/images/hero_lost_found_1796906192782.jpg"
                  alt="Lost and Found Detective AI verification desk"
                  referrerPolicy="no-referrer"
                  className="w-full aspect-video object-cover"
                />
                <div className="p-5 border-t border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-100">
                      Distinguishing Question Gate
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Zero false claims — finders confirm ownership answers before pickup
                    </p>
                  </div>
                  <ShieldCheck className="w-6 h-6 text-cyan-400 shrink-0" />
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-slate-800/80 bg-[#081020] py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
                Three-Stage Pipeline
              </p>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-slate-100">
                Built for speed, privacy, and verifiable handovers.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {workflowSteps.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="rounded-2xl border border-slate-800 bg-[#0B1528] p-6 space-y-3"
                  >
                    <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-cyan-400" />
                    </div>
                    <h3 className="font-display font-semibold text-lg text-slate-100">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">{step.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Trust & Campus Ready */}
        <section id="campus-trust" className="py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold uppercase tracking-wider">
                  <BellRing className="w-4 h-4" />
                  Real-Time Firebase Persistence
                </div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-100">
                  Ready to check the campus board or file a report?
                </h2>
                <p className="text-sm sm:text-base text-slate-400">
                  Sign in with your verified Google account to access your Student Dashboard, AI
                  matches, ownership verification, and live recovery tracking.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
                className="min-h-[48px] shrink-0 inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-6 transition-colors"
              >
                {isAuthenticated ? 'Go to Student Dashboard' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        Lost & Found Detective · Verified Campus Recovery System
      </footer>
    </div>
  );
}
