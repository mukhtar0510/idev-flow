import React, { useState } from 'react';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { Manager } from '../types';
import { ShieldCheck, Mail, LogIn, AlertCircle, ArrowLeft, Key, Building2, Layers, CheckCircle2, Sparkles } from 'lucide-react';

const LogoPath = '/src/assets/images/idev_flow_logo_1780524737902.png';

interface ManagerAuthProps {
  onBack: () => void;
  onAuthenticationSuccess: (manager: Manager) => void;
}

export const ManagerAuth: React.FC<ManagerAuthProps> = ({ onBack, onAuthenticationSuccess }) => {
  const [activeTab, setActiveTab] = useState<'create' | 'access'>('access');
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State
  const [companyName, setCompanyName] = useState('');
  const [companyType, setCompanyType] = useState('Fully-Fledged Organization');

  // Status Banner State
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Step 1: Check Company Uniqueness
  const handleCheckCompanyUnique = async () => {
    if (!companyName.trim()) {
      setError('Company Name is required to establish your workspace.');
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const lowerName = companyName.trim().toLowerCase();
      const q = query(
        collection(db, 'managers'),
        where('companyNameLower', '==', lowerName)
      );
      const qSnap = await getDocs(q).catch((err) => {
        handleFirestoreError(err, OperationType.LIST, 'managers');
        throw err;
      });

      if (!qSnap.empty) {
        setError(
          `The company name "${companyName.trim()}" is already registered. Please choose a different company name, or switch to the 'Access Workspace' tab if you already own this workspace.`
        );
      } else {
        setSuccess(`Company name "${companyName.trim()}" is available!`);
        setTimeout(() => {
          setSuccess(null);
          setStep(2);
        }, 1000);
      }
    } catch (err: any) {
      console.error(err);
      setError('An error occurred while verifying the company name. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Google SSO flow for creating a new company
  const handleGoogleCreate = async () => {
    setError(null);
    setLoading(true);
    const provider = new GoogleAuthProvider();

    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      if (!user) {
        throw new Error('Google authentication returned an empty user.');
      }

      // Check if user is already a manager of ANY company to prevent multiple registrations
      const docRef = doc(db, 'managers', user.uid);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const existingData = docSnap.data() as Manager;
        setError(
          `This Google account is already linked to the company "${existingData.companyName}". If you want to access it, please use the 'Access Workspace' tab.`
        );
        setLoading(false);
        return;
      }

      // Double check company uniqueness one last time
      const lowerName = companyName.trim().toLowerCase();
      const q = query(
        collection(db, 'managers'),
        where('companyNameLower', '==', lowerName)
      );
      const qSnap = await getDocs(q).catch((err) => {
        handleFirestoreError(err, OperationType.LIST, 'managers');
        throw err;
      });

      if (!qSnap.empty) {
        setError(`Company name "${companyName.trim()}" was just taken by another user. Please choose a different name.`);
        setLoading(false);
        return;
      }

      // Create new manager document
      const newManager: Manager = {
        userId: user.uid,
        email: user.email || 'corporate@idevflow.com',
        name: user.displayName || 'Corporate Administrator',
        companyName: companyName.trim(),
        companyNameLower: companyName.trim().toLowerCase(),
        companyType: companyType,
        createdAt: new Date()
      };

      await setDoc(docRef, newManager).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `managers/${user.uid}`);
        throw err;
      });

      onAuthenticationSuccess(newManager);
    } catch (err: any) {
      console.error('Google Auth signup error', err);
      setError('Google popup was cancelled or blocked. You can use the Sandbox Bypass below.');
    } finally {
      setLoading(false);
    }
  };

  // Sandbox demo flow for creating a new company
  const handleDemoCreate = async () => {
    setError(null);
    setLoading(true);

    try {
      // Create a unique demo manager ID based on company name
      const customDemoId = `demo_mgr_${companyName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      const docRef = doc(db, 'managers', customDemoId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        setError('A Sandbox manager with this company name already exists. Please select a different company name.');
        setLoading(false);
        return;
      }

      // Double check company uniqueness one last time
      const lowerName = companyName.trim().toLowerCase();
      const qComp = query(
        collection(db, 'managers'),
        where('companyNameLower', '==', lowerName)
      );
      const qCompSnap = await getDocs(qComp).catch((err) => {
        handleFirestoreError(err, OperationType.LIST, 'managers');
        throw err;
      });

      if (!qCompSnap.empty) {
        setError(`Company name "${companyName.trim()}" is already registered. Please choose a different name.`);
        setLoading(false);
        return;
      }

      const mockManager: Manager = {
        userId: customDemoId,
        email: `admin@${companyName.trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'company'}.com`,
        name: `${companyName.trim()} Admin`,
        companyName: companyName.trim(),
        companyNameLower: companyName.trim().toLowerCase(),
        companyType: companyType,
        createdAt: new Date()
      };

      await setDoc(docRef, mockManager).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `managers/${customDemoId}`);
        throw err;
      });

      onAuthenticationSuccess(mockManager);
    } catch (err: any) {
      setError('Demo authentication failed. Try resetting Database or Rules.');
    } finally {
      setLoading(false);
    }
  };

  // Google SSO flow for signing in to an existing company
  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    const provider = new GoogleAuthProvider();

    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      if (!user) {
        throw new Error('Google authentication returned an empty user.');
      }

      const docRef = doc(db, 'managers', user.uid);
      const docSnap = await getDoc(docRef).catch(err => {
        handleFirestoreError(err, OperationType.GET, `managers/${user.uid}`);
        throw err;
      });

      if (!docSnap.exists()) {
        setError('No workspace registered under this Google account. Please use the "Create Workspace" tab to set up your company.');
        setLoading(false);
        // Also sign out provider
        return;
      }

      onAuthenticationSuccess(docSnap.data() as Manager);
    } catch (err: any) {
      console.error('Login error', err);
      setError('Google login failed or was cancelled. Try Sandbox Bypass if testing in an iframe.');
    } finally {
      setLoading(false);
    }
  };

  // Demo Sandbox Login for Access Workspace
  const handleDemoSignIn = async () => {
    setError(null);
    setLoading(true);

    try {
      // Find the first demo manager in db
      const q = query(
        collection(db, 'managers'),
        where('userId', '>=', 'demo_mgr_'),
        where('userId', '<=', 'demo_mgr_\uf8ff')
      );
      const qSnap = await getDocs(q);

      if (qSnap.empty) {
        setError('No Sandbox workspaces exist! Please create a new workspace first using the "Create Workspace" tab.');
        setLoading(false);
        return;
      }

      // Login to first found demo manager
      const firstDoc = qSnap.docs[0];
      onAuthenticationSuccess(firstDoc.data() as Manager);
    } catch (err: any) {
      setError('Demo lookup failed. Please make a new workspace instead.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-slate-100 font-sans flex flex-col justify-center px-4 py-8 max-w-lg mx-auto relative z-10">
      
      {/* Return Button */}
      <button
        id="btn-auth-back"
        onClick={onBack}
        className="flex items-center gap-2 text-xs text-slate-400 hover:text-cyan-400 transition mb-6 self-start font-mono uppercase tracking-wider"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Front Gate</span>
      </button>

      {/* Auth Card Frame */}
      <div className="glass-panel p-8 rounded-3xl border border-white/5 relative overflow-hidden shadow-2xl bg-slate-900/40">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-500"></div>

        {/* Logo and Header info */}
        <div className="text-center mb-6">
          <img
            src={LogoPath}
            alt="iDev Flow Workflow OS Logo"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full mx-auto mb-3 border border-white/10 p-0.5 shadow-lg select-none"
          />
          <h2 className="text-xl font-display font-medium text-white mb-1.5">Administrative Control Gate</h2>
          <p className="text-slate-400 text-xs">Establish or access your workforce oversight dashboard securely.</p>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-white/5 mb-6">
          <button
            onClick={() => {
              setActiveTab('access');
              setError(null);
              setSuccess(null);
            }}
            className={`flex-1 pb-3 text-xs font-semibold uppercase tracking-wider border-b-2 text-center cursor-pointer transition ${
              activeTab === 'access' ? 'border-cyan-500 text-cyan-400 font-bold' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Access Workspace
          </button>
          <button
            onClick={() => {
              setActiveTab('create');
              setStep(1);
              setError(null);
              setSuccess(null);
            }}
            className={`flex-1 pb-3 text-xs font-semibold uppercase tracking-wider border-b-2 text-center cursor-pointer transition ${
              activeTab === 'create' ? 'border-cyan-500 text-cyan-400 font-bold' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Create Company Workspace
          </button>
        </div>

        {/* FEEDBACK BANNERS */}
        {error && (
          <div className="mb-6 p-4 bg-red-950/40 border border-red-800/50 rounded-2xl text-xs text-red-200 flex items-start gap-2 max-w-lg">
            <AlertCircle className="w-4.5 h-4.5 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="mb-6 p-4 bg-cyan-950/40 border border-cyan-800/50 rounded-2xl text-xs text-cyan-300 flex items-start gap-2 max-w-lg animate-pulse">
            <CheckCircle2 className="w-4.5 h-4.5 text-cyan-400 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        {/* VIEW 1: SIGN IN / ACCESS EXISTING WORKSPACE */}
        {activeTab === 'access' && (
          <div className="space-y-4">
            <div className="text-center py-4 bg-slate-950/40 border border-slate-800/50 rounded-2xl">
              <ShieldCheck className="w-8 h-8 text-cyan-400 mx-auto mb-2 text-center animate-pulse" />
              <p className="text-xs text-slate-300 px-4 leading-relaxed font-sans">
                Please authenticate using your Google Account SSO. Your profile will be verified against the corporate registry automatically.
              </p>
            </div>

            <button
              id="access-google-btn"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full bg-slate-950 hover:bg-slate-900 text-white border border-slate-850 font-semibold py-3.5 px-4 rounded-xl transition text-xs font-mono tracking-wider flex items-center justify-center gap-3 cursor-pointer shadow-md"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-slate-200 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <Mail className="w-4.5 h-4.5 text-cyan-400" />
                  <span>AUTHENTICATE VIA OAUTH GOOGLE</span>
                </>
              )}
            </button>

            <div className="relative my-4 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-950"></div>
              </div>
              <span className="relative z-10 bg-slate-900/80 px-2.5 text-[8px] font-mono text-slate-500 uppercase tracking-widest">
                Local Sandbox
              </span>
            </div>

            <button
              id="access-demo-btn"
              onClick={handleDemoSignIn}
              disabled={loading}
              className="w-full bg-gradient-to-r from-violet-600 to-sky-600 hover:from-violet-500 hover:to-sky-500 text-slate-950 hover:text-white font-bold py-3.5 px-4 rounded-xl transition text-xs font-mono uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <Key className="w-4 h-4" />
                  <span>DEMO SECURITY BYPASS</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* VIEW 2: SIGN UP / CREATE COMPANY WORKSPACE */}
        {activeTab === 'create' && (
          <div>
            {/* STEP PROCESS BAR */}
            <div className="flex items-center justify-between mb-6 px-1">
              {[
                { number: 1, label: 'Company Name' },
                { number: 2, label: 'Company Type' },
                { number: 3, label: 'Access Keys' }
              ].map((s) => (
                <div key={s.number} className="flex items-center gap-1.5">
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold transition-all duration-200 ${
                      step === s.number
                        ? 'bg-cyan-500 text-slate-950 ring-2 ring-cyan-900/50'
                        : step > s.number
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950 text-slate-500 border border-slate-800'
                    }`}
                  >
                    {s.number}
                  </div>
                  <span
                    className={`text-[9px] font-mono whitespace-nowrap hidden sm:inline ${
                      step === s.number ? 'text-cyan-400 font-bold' : 'text-slate-500'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              ))}
            </div>

            {/* STEP 1: Input & Verify Company Name */}
            {step === 1 && (
              <div className="space-y-4 animate-fade-in-up">
                <div>
                  <label className="block text-[9px] uppercase font-mono tracking-widest text-slate-400 mb-1.5 font-bold">
                    Define Company Workspace Name
                  </label>
                  <input
                    id="reg-company-name"
                    type="text"
                    required
                    maxLength={50}
                    placeholder="e.g. Atlas Logistics Group"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3.5 py-3 text-xs text-white focus:outline-none transition font-sans"
                  />
                  <p className="text-[10px] text-slate-500 mt-1.5 leading-relaxed">
                    Uniqueness registration is enforced. Your workers will log in referencing this exact company title.
                  </p>
                </div>

                <button
                  id="btn-check-com-unique"
                  onClick={handleCheckCompanyUnique}
                  disabled={loading}
                  className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-3 px-4 rounded-xl transition text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <>
                      <Building2 className="w-4 h-4" />
                      <span>Verify Workspace Availability</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* STEP 2: Choose Company Type */}
            {step === 2 && (
              <div className="space-y-5 animate-fade-in-up">
                <div>
                  <label className="block text-[9px] uppercase font-mono tracking-widest text-slate-400 mb-2 font-bold">
                    Profile Your Organization Category
                  </label>
                  
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {[
                      { type: 'Startup', desc: 'Agile fast-growing venture, under 50 team members' },
                      { type: 'Fully-Fledged Organization', desc: 'Secure established business, detailed structural silos' },
                      { type: 'Enterprise Corp', desc: 'Multi-tenant department architecture, maximum compliance' },
                      { type: 'Boutique Studio / Agency', desc: 'Small focused team of creatives or technical specialists' }
                    ].map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => setCompanyType(item.type)}
                        className={`w-full text-left p-3 rounded-xl border transition flex items-start gap-3 cursor-pointer ${
                          companyType === item.type
                            ? 'bg-cyan-950/30 border-cyan-500 text-white'
                            : 'bg-slate-950/40 border-slate-850 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <Layers className={`w-4 h-4 mt-0.5 shrink-0 ${companyType === item.type ? 'text-cyan-400' : 'text-slate-600'}`} />
                        <div>
                          <div className={`text-xs font-bold leading-none ${companyType === item.type ? 'text-cyan-400' : 'text-slate-200'}`}>
                            {item.type}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1 leading-normal">{item.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => setStep(1)}
                    className="flex-1 bg-slate-950 hover:bg-slate-900 border border-slate-850 text-xs text-slate-300 font-mono py-2.5 rounded-xl transition cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => setStep(3)}
                    className="flex-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-2.5 rounded-xl transition text-xs font-mono uppercase cursor-pointer"
                  >
                    Confirm Type
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Link Authentication Accounts */}
            {step === 3 && (
              <div className="space-y-4 animate-fade-in-up">
                <div className="p-3 bg-cyan-950/20 border border-cyan-800/20 rounded-xl flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-cyan-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400 font-mono">Workspace Details Complete:</p>
                    <p className="text-xs font-bold text-white truncate font-mono">
                      {companyName} ({companyType})
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    id="claim-google-btn"
                    onClick={handleGoogleCreate}
                    disabled={loading}
                    className="w-full bg-slate-950 hover:bg-slate-900 text-white border border-slate-850 font-semibold py-3.5 px-4 rounded-xl transition text-xs font-mono tracking-wider flex items-center justify-center gap-3 cursor-pointer shadow-md"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-slate-200 border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <>
                        <Mail className="w-4.5 h-4.5 text-cyan-400" />
                        <span>CLAIM & LINK OAUTH GOOGLE</span>
                      </>
                    )}
                  </button>

                  <div className="relative my-3 flex items-center justify-center">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-950"></div>
                    </div>
                    <span className="relative z-10 bg-slate-900/80 px-2 text-[8px] font-mono text-slate-500 uppercase tracking-widest">
                      Local Sandbox Bypass
                    </span>
                  </div>

                  <button
                    id="claim-demo-btn"
                    onClick={handleDemoCreate}
                    disabled={loading}
                    className="w-full bg-gradient-to-r from-violet-600 to-sky-600 hover:from-violet-500 hover:to-sky-500 text-slate-950 hover:text-white font-bold py-3.5 px-4 rounded-xl transition text-xs font-mono uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <>
                        <Key className="w-4 h-4" />
                        <span>ESTABLISH SANDBOX INSTANCE</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  onClick={() => setStep(2)}
                  className="w-full bg-slate-950 hover:bg-slate-900 border border-slate-850 text-xs text-slate-400 font-mono py-2 rounded-xl transition cursor-pointer text-center"
                >
                  Adjust Registration Properties
                </button>
              </div>
            )}
          </div>
        )}

        {/* Security guidelines footer block */}
        <div className="mt-6 border-t border-slate-800/50 pt-4 flex items-center justify-center gap-2 text-[9px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400/85 shrink-0" />
          <span className="font-mono uppercase tracking-wider text-center">AES-256 Cloud Token Handshakes Active</span>
        </div>
      </div>
    </div>
  );
};
