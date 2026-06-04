import React from 'react';
import { ActiveView } from '../types';
import { Users, Sliders, ShieldCheck, Scale, FileText, ChevronRight, Clock } from 'lucide-react';

const LogoPath = '/src/assets/images/idev_flow_logo_1780524737902.png';

interface LandingHeroProps {
  onNavigate: (view: ActiveView) => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({ onNavigate }) => {
  return (
    <div id="landing-hero-container" className="min-h-screen text-slate-100 font-sans flex flex-col justify-center px-4 py-12 relative overflow-hidden bg-slate-950">
      {/* Absolute Decorative Glow Elements */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-cyan-500/10 blur-[130px] -translate-x-1/2 -translate-y-1/2 select-none pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-violet-500/10 blur-[130px] translate-x-1/2 translate-y-1/2 select-none pointer-events-none"></div>

      <div className="max-w-4xl mx-auto w-full text-center space-y-12 relative z-10 animate-fade-in-up">
        {/* LOGO & BRANDING ACCENTS */}
        <div className="flex flex-col items-center gap-4">
          <div className="relative group">
            <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 opacity-25 blur-md group-hover:opacity-45 transition duration-500"></div>
            <img
              src={LogoPath}
              alt="iDev Flow Workflow OS Logo"
              referrerPolicy="no-referrer"
              className="w-24 h-24 rounded-full relative z-10 p-0.5 bg-slate-950 border border-white/10 select-none shadow-2xl transition duration-500 transform hover:scale-105"
            />
          </div>
          <div className="text-sm font-mono tracking-widest text-cyan-400 uppercase font-medium mt-2">
            Workspace Security Dashboard
          </div>
        </div>

        {/* TYPOGRAPHY HEADLIGHTS */}
        <div className="space-y-4">
          <h1 className="text-4xl md:text-6xl font-display font-medium tracking-tight text-white leading-none">
            IDEV <span className="bg-gradient-to-r from-cyan-400 via-teal-300 to-violet-400 bg-clip-text text-transparent font-semibold uppercase">FLOW</span>
          </h1>
          <p className="text-slate-400 text-sm md:text-lg max-w-xl mx-auto leading-relaxed font-sans">
            Adaptive glassmorphic terminal for workforce schedule orchestration, real-time secure PIN clock-ins, and cryptographic manager oversight.
          </p>
        </div>

        {/* ACTIONS GATEWAY */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto mt-8">
          {/* Card action 1 - Employee Gate */}
          <button
            id="gate-employee-console"
            onClick={() => onNavigate(ActiveView.WORKER_LOGIN)}
            className="glass-panel p-6 text-left rounded-2xl hover:border-cyan-500/30 transition group text-slate-350 self-stretch hover:text-white flex flex-col justify-between cursor-pointer"
          >
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2.5 bg-cyan-950/50 rounded-lg text-cyan-400 border border-cyan-800/40 group-hover:bg-cyan-900/30 transition">
                  <Clock className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-display font-semibold text-white">Personnel Clock In</h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                For workforce. Authenticate securely via login ID and generated PIN to submit clock entries and view schedules.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-1.5 text-xs font-mono text-cyan-400 uppercase tracking-widest">
              <span>Access Terminal</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
            </div>
          </button>

          {/* Card action 2 - Manager Dashboard Gate */}
          <button
            id="gate-manager-suite"
            onClick={() => onNavigate(ActiveView.MANAGER_AUTH)}
            className="glass-panel p-6 text-left rounded-2xl hover:border-violet-500/30 transition group text-slate-350 self-stretch hover:text-white flex flex-col justify-between cursor-pointer"
          >
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2.5 bg-violet-950/50 rounded-lg text-violet-400 border border-violet-800/40 group-hover:bg-violet-900/30 transition">
                  <Sliders className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-display font-semibold text-white">Manager Suite</h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Host panel oversight. Sync authorized business profile, register personnel accounts, build roster schedules, and trace ledger logs.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-1.5 text-xs font-mono text-violet-400 uppercase tracking-widest">
              <span>Admin Console</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
            </div>
          </button>
        </div>

        {/* BOTTOM METRIC RAIL */}
        <div className="flex items-center justify-center gap-8 text-[11px] font-mono text-slate-500 border-t border-slate-900/80 pt-8 max-w-md mx-auto">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-cyan-400/75" />
            <span>Zero-Trust DB Layer</span>
          </span>
          <span className="text-slate-800">•</span>
          <button
            id="btn-nav-terms-hero"
            onClick={() => onNavigate(ActiveView.TERMS_PRIVACY)}
            className="hover:text-cyan-400 transition underline cursor-pointer"
          >
            Compliance & Policies
          </button>
        </div>
      </div>
    </div>
  );
};
