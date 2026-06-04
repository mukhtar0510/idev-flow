import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { ActiveView, Manager, Worker } from './types';
import { LandingHero } from './components/LandingHero';
import { ManagerAuth } from './components/ManagerAuth';
import { ManagerDashboard } from './components/ManagerDashboard';
import { ClockTerminal } from './components/ClockTerminal';
import { WorkerDashboard } from './components/WorkerDashboard';
import { TermsAndPrivacy } from './components/TermsAndPrivacy';
import { ShieldCheck, HelpCircle } from 'lucide-react';

export default function App() {
  // Theme Overrides Setup
  const [isDarkMode, setIsDarkMode] = useState(true);

  // Current View Route
  const [currentView, setCurrentView] = useState<ActiveView>(ActiveView.LANDING);

  // Authenticated State Holder
  const [authenticatedManager, setAuthenticatedManager] = useState<Manager | null>(null);
  const [authenticatedWorker, setAuthenticatedWorker] = useState<Worker | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  // Sync Google Auth State on Boot
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          // Look up corresponding manager doc
          const docRef = doc(db, 'managers', firebaseUser.uid);
          const docSnap = await getDoc(docRef);

          if (docSnap.exists()) {
            const mData = docSnap.data() as Manager;
            setAuthenticatedManager(mData);
            setCurrentView(ActiveView.MANAGER_DASHBOARD);
          } else {
            // Document missing, let's verify if they used Demo Mode or sign them out
            if (firebaseUser.uid === 'demo_manager_99') {
              // Preserve sandboxed session
              return;
            }
            // Else, fallback sign-out
            setAuthenticatedManager(null);
          }
        } else {
          // If no active Auth user, check if we has local sandboxed session cached instead
          const sandbox = sessionStorage.getItem('idev_flow_sandbox');
          if (sandbox) {
            setAuthenticatedManager(JSON.parse(sandbox));
            setCurrentView(ActiveView.MANAGER_DASHBOARD);
          } else {
            setAuthenticatedManager(null);
          }
        }
      } catch (err) {
        console.error('Boot Auth verification failed', err);
      } finally {
        setAuthChecking(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Handle Manager Auth Actions
  const handleManagerAuthSuccess = (manager: Manager) => {
    setAuthenticatedManager(manager);
    
    // If it is a sandboxed manager session, save to sessionStorage for persistence
    if (manager.userId === 'demo_manager_99') {
      sessionStorage.setItem('idev_flow_sandbox', JSON.stringify(manager));
    }
    
    setCurrentView(ActiveView.MANAGER_DASHBOARD);
  };

  // Perform Manager Logout
  const handleManagerLogout = async () => {
    try {
      setAuthChecking(true);
      sessionStorage.removeItem('idev_flow_sandbox');
      await signOut(auth);
      setAuthenticatedManager(null);
      setCurrentView(ActiveView.LANDING);
    } catch (err) {
      console.error('Logout error', err);
    } finally {
      setAuthChecking(false);
    }
  };

  return (
    <div className={`relative min-h-screen transition-colors duration-200 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'light-mode text-slate-900 bg-slate-50'} overflow-x-hidden`}>
      {/* Decorative ambient background grid canvas */}
      <div 
        className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:4rem_4rem] select-none pointer-events-none"
        style={{ maskImage: 'radial-gradient(ellipse 60% 50% at 50% 10%, #000 70%, transparent 100%)', WebkitMaskImage: 'radial-gradient(ellipse 60% 50% at 50% 10%, #000 70%, transparent 100%)' }}
      ></div>

      {/* Modern Floating Theme override Switcher */}
      <button
        type="button"
        onClick={() => setIsDarkMode(!isDarkMode)}
        className="fixed top-4 right-4 z-50 p-2.5 rounded-full bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white backdrop-blur-md shadow-lg transition duration-200 cursor-pointer flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest"
        title="Toggle Light or Twilight Themes"
      >
        {isDarkMode ? '☀️ LIGHT' : '🌙 DARK'}
      </button>

      {/* Primary View Router */}
      <main className="relative z-10 w-full min-h-screen">
        {authChecking ? (
          <div className="flex flex-col items-center justify-center min-h-screen gap-3">
            <div className="w-10 h-10 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-xs font-mono text-slate-500 uppercase tracking-widest mt-2 animate-pulse">
              Authenticating Flow Session...
            </span>
          </div>
        ) : (
          <>
            {currentView === ActiveView.LANDING && (
              <LandingHero onNavigate={(view) => setCurrentView(view)} />
            )}

            {currentView === ActiveView.MANAGER_AUTH && (
              <ManagerAuth 
                onBack={() => setCurrentView(ActiveView.LANDING)}
                onAuthenticationSuccess={handleManagerAuthSuccess} 
              />
            )}

            {currentView === ActiveView.MANAGER_DASHBOARD && authenticatedManager && (
              <ManagerDashboard 
                currentManager={authenticatedManager} 
                onLogout={handleManagerLogout} 
                onUpdateManager={(updated: Manager) => {
                  setAuthenticatedManager(updated);
                  if (updated.userId.startsWith('demo_mgr_') || updated.userId === 'demo_manager_99') {
                    sessionStorage.setItem('idev_flow_sandbox', JSON.stringify(updated));
                  }
                }}
              />
            )}

            {currentView === ActiveView.WORKER_LOGIN && (
              <ClockTerminal 
                onBack={() => setCurrentView(ActiveView.LANDING)}
                onWorkerAuthenticated={(worker) => {
                  setAuthenticatedWorker(worker);
                  setCurrentView(ActiveView.WORKER_DASHBOARD);
                }}
              />
            )}

            {currentView === ActiveView.WORKER_DASHBOARD && authenticatedWorker && (
              <WorkerDashboard
                activeWorker={authenticatedWorker}
                onLogout={() => {
                  setAuthenticatedWorker(null);
                  setCurrentView(ActiveView.LANDING);
                }}
              />
            )}

            {currentView === ActiveView.TERMS_PRIVACY && (
              <TermsAndPrivacy 
                onBack={() => setCurrentView(ActiveView.LANDING)} 
              />
            )}
          </>
        )}
      </main>

      {/* Sticky Global Enterprise Footer bar */}
      <footer className="relative top-0 w-full py-4 text-center text-[10px] font-mono text-slate-600 border-t border-slate-900 z-20">
        <div>
          iDev Flow v2.4.0 • Enterprise Cloud Workforce Platform • 2026-06-03 UTC
        </div>
      </footer>
    </div>
  );
}
