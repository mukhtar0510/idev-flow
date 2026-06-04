import React from 'react';
import { ArrowLeft, ShieldCheck, Scale, FileText } from 'lucide-react';

interface TermsAndPrivacyProps {
  onBack: () => void;
}

export const TermsAndPrivacy: React.FC<TermsAndPrivacyProps> = ({ onBack }) => {
  return (
    <div className="min-h-screen text-slate-100 font-sans px-4 py-8 max-w-4xl mx-auto animate-fade-in-up">
      {/* Header back navigation */}
      <button
        id="btn-back-terms"
        onClick={onBack}
        className="flex items-center gap-2 mb-8 text-sm text-slate-400 hover:text-cyan-400 transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Return to Application</span>
      </button>

      {/* Decorative Brand Header */}
      <div className="mb-10 text-center md:text-left">
        <h1 className="text-3xl md:text-4xl font-display font-medium tracking-tight text-white mb-2">
          Legal Compliance Directory
        </h1>
        <p className="text-slate-400 text-sm md:text-base">
          iDev Flow platform terms of service and security policy statements.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* PRIVACY POLICY */}
        <div id="privacy-policy-section" className="glass-panel p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <ShieldCheck className="w-24 h-24 text-cyan-400" />
          </div>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-cyan-950/50 rounded-lg text-cyan-400 border border-cyan-800/50">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-display font-semibold text-white">Privacy Policy</h2>
          </div>
          <div className="text-xs text-slate-400 mb-2">Effective Date: June 2026</div>
          <div className="text-slate-300 text-sm space-y-4 leading-relaxed max-h-[400px] overflow-y-auto pr-2">
            <p>
              At <strong>iDev Flow</strong>, we prioritize the secure handling of corporate workflows and workforce personnel details. This policy explains how we gather, protect, and track data.
            </p>
            <h3 className="font-semibold text-white mt-4">1. Data We Collect</h3>
            <p>
              - <strong>Manager Credentials:</strong> Email, Auth UID, and profile information through Firebase secure login.
              - <strong>Employee Profiles:</strong> Worker names, roles, assigned shifts, and authentication PINs generated strictly by corporate administrators.
              - <strong>Clock Records:</strong> Timestamps (clock-in/clock-out events), operational notes, and system IP or geolocations for shift dispute verification.
            </p>
            <h3 className="font-semibold text-white mt-4">2. Zero-Trust Security Standard</h3>
            <p>
              Your database documents are secured via <strong>Attribute-Based Access Control (ABAC)</strong>. Client access is strictly validated against back-end schema invariants on Google Cloud Firestore, prohibiting credential spoofing, cross-tenant leaks, or terminal state bypass attacks.
            </p>
            <h3 className="font-semibold text-white mt-4">3. Data Retention & Hosting</h3>
            <p>
              All database streams operate on Firestore Enterprise Sandbox instances deployed across secure North America/EU regional nodes. Records are kept in perpetuity unless specifically purged by authorized company managers.
            </p>
            <h3 className="font-semibold text-white mt-4">4. Under-Age Access</h3>
            <p>
              Our workplace organizer has been designed for enterprise managers and active business personnel. No direct marketing or profile compilation for minors under 16 occurs on the platform.
            </p>
          </div>
        </div>

        {/* TERMS OF SERVICE */}
        <div id="terms-of-service-section" className="glass-panel p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Scale className="w-24 h-24 text-violet-400" />
          </div>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-violet-950/50 rounded-lg text-violet-400 border border-violet-800/50">
              <Scale className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-display font-semibold text-white">Terms of Service</h2>
          </div>
          <div className="text-xs text-slate-400 mb-2">Last Updated: June 2026</div>
          <div className="text-slate-300 text-sm space-y-4 leading-relaxed max-h-[400px] overflow-y-auto pr-2">
            <p>
              Welcome to <strong>iDev Flow</strong>. By provisioning or clocking into this application, you agree to comply with our Terms of Service.
            </p>
            <h3 className="font-semibold text-white mt-4">1. Acceptable Enterprise Use</h3>
            <p>
              iDev Flow provides collaborative manager portals and workers scheduling infrastructure. Users agree not to inject hostile scripts, reverse-engineer database tokens, or generate false geolocations for shift disputes.
            </p>
            <h3 className="font-semibold text-white mt-4">2. Administrative Privilege</h3>
            <p>
              Managers have primary ownership over personnel registration. Any abuse of administrative functions (such as arbitrary suspension of active workers or retroactive ledger falsification) is the sole responsibility of the account holder.
            </p>
            <h3 className="font-semibold text-white mt-4">3. High-Contrast UI License</h3>
            <p>
              The dark glassmorphic design layout, WorkflowOS dashboard architecture, assets, and branding codes are properties of iDev Flow. Sharing of localized stylesheets is permitted for personal layout configuration.
            </p>
            <h3 className="font-semibold text-white mt-4">4. Limitation of Liability</h3>
            <p>
              We provide this workforce platform "as-is". Under no circumstances will iDev Flow be held liable for payroll discrepancies, lost hourly shift metrics, or standard communication delays caused by cloud outages.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 text-center bg-slate-900/30 border border-slate-800/50 p-4 rounded-xl">
        <p className="text-xs text-slate-500">
          Have security questions? Review the <span className="text-cyan-400 uppercase font-mono">Zero-Trust Rules Spec</span> at our core system boundaries.
        </p>
      </div>
    </div>
  );
};
