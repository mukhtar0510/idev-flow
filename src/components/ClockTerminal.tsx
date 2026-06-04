import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, serverTimestamp, getDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Worker, TimeEntry, Schedule } from '../types';
import { LogIn, Clock, Calendar, ShieldAlert, CheckCircle2, AlertCircle, ArrowLeft, Send } from 'lucide-react';

interface ClockTerminalProps {
  onBack: () => void;
  onWorkerAuthenticated?: (worker: Worker) => void;
}

export const ClockTerminal: React.FC<ClockTerminalProps> = ({ onBack, onWorkerAuthenticated }) => {
  // Authentication States
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeWorker, setActiveWorker] = useState<Worker | null>(null);

  // Session States
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [todaySchedules, setTodaySchedules] = useState<Schedule[]>([]);
  const [recentEntries, setRecentEntries] = useState<TimeEntry[]>([]);
  const [notes, setNotes] = useState('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  
  // Clock state
  const [currentTime, setCurrentTime] = useState(new Date());

  // Update ticking seconds clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Format today's YYYY-MM-DD
  const getTodayISOString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Authenticate Worker by username and PIN
  const handleWorkerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !pin || !companyName.trim()) {
      setError('Company Name, Username, and PIN are required.');
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const q = query(
        collection(db, 'workers'),
        where('username', '==', username.trim().toLowerCase()),
        where('pin', '==', pin)
      );
      
      const querySnapshot = await getDocs(q).catch(err => {
        handleFirestoreError(err, OperationType.LIST, 'workers');
        throw err;
      });

      const matchedDoc = querySnapshot.docs.find(docSnap => {
        const data = docSnap.data();
        const inputComp = companyName.trim().toLowerCase().replace(/\s+/g, ' ');
        const workerComp = (data.companyNameLower || data.companyName || '').toLowerCase().replace(/\s+/g, ' ');
        return workerComp === inputComp;
      });

      if (!matchedDoc) {
        setError('Invalid Company Name, Username or PIN combination.');
        setLoading(false);
        return;
      }

      const docData = matchedDoc.data();
      const worker: Worker = { ...docData, workerId: matchedDoc.id, customId: docData.workerId } as Worker;

      if (worker.status === 'suspended') {
        setError('Your profile is suspended. Please contact your manager.');
        setLoading(false);
        return;
      }

      setActiveWorker(worker);
      if (onWorkerAuthenticated) {
        onWorkerAuthenticated(worker);
      }
      
      // Fetch employee schedules and status
      await fetchWorkerSessionData(worker.workerId);
    } catch (err: any) {
      setError('Service error. Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  // Fetch shifts & active timecard status
  const fetchWorkerSessionData = async (workerId: string) => {
    try {
      setError(null);
      // 1. Fetch Today's schedules
      const todayStr = getTodayISOString();
      const sq = query(
        collection(db, 'schedules'),
        where('workerId', '==', workerId),
        where('date', '==', todayStr)
      );
      const sSnapshot = await getDocs(sq).catch(err => {
        handleFirestoreError(err, OperationType.LIST, 'schedules');
        throw err;
      });
      const schedules = sSnapshot.docs.map(d => ({ ...d.data(), scheduleId: d.id } as Schedule));
      setTodaySchedules(schedules);

      // 2. Fetch Active Time Entry
      const tq = query(
        collection(db, 'time_entries'),
        where('workerId', '==', workerId),
        where('status', '==', 'active')
      );
      const tSnapshot = await getDocs(tq).catch(err => {
        handleFirestoreError(err, OperationType.LIST, 'time_entries');
        throw err;
      });
      
      if (!tSnapshot.empty) {
        const ent = { ...tSnapshot.docs[0].data(), entryId: tSnapshot.docs[0].id } as TimeEntry;
        setActiveEntry(ent);
      } else {
        setActiveEntry(null);
      }

      // 3. Fetch past entries (last 5)
      const pastQ = query(
        collection(db, 'time_entries'),
        where('workerId', '==', workerId),
        where('status', '==', 'completed')
      );
      const pastSnapshot = await getDocs(pastQ).catch(err => {
        handleFirestoreError(err, OperationType.LIST, 'time_entries');
        throw err;
      });
      const entries = pastSnapshot.docs
        .map(d => ({ ...d.data(), entryId: d.id } as TimeEntry))
        .sort((a, b) => {
          const tA = a.clockIn?.seconds || 0;
          const tB = b.clockIn?.seconds || 0;
          return tB - tA; // descending
        })
        .slice(0, 5);
      setRecentEntries(entries);

    } catch (err: any) {
      console.error("Session fetch failed", err);
    }
  };

  // Clock In Flow
  const handleClockIn = async () => {
    if (!activeWorker) return;
    setLoading(true);
    setActionSuccess(null);
    setError(null);

    try {
      const newId = `te_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
      const entryObj = {
        entryId: newId,
        workerId: activeWorker.workerId,
        managerId: activeWorker.managerId,
        clockIn: new Date(), // Local fallback or server timestamp representation
        clockOut: null,
        notes: notes.trim() || 'No clock-in notes',
        status: 'active',
        durationHours: null
      };

      // Create doc
      await addDoc(collection(db, 'time_entries'), entryObj).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `time_entries/${newId}`);
        throw err;
      });

      setActionSuccess('Successfully Clocked In!');
      setNotes('');
      await fetchWorkerSessionData(activeWorker.workerId);
    } catch (err: any) {
      setError('Clock-In rejected: Security verification error.');
    } finally {
      setLoading(false);
    }
  };

  // Clock Out Flow
  const handleClockOut = async () => {
    if (!activeWorker || !activeEntry) return;
    setLoading(true);
    setActionSuccess(null);
    setError(null);

    try {
      const clockInDate = activeEntry.clockIn?.toDate ? activeEntry.clockIn.toDate() : new Date(activeEntry.clockIn);
      const clockOutDate = new Date();
      const diffMs = clockOutDate.getTime() - clockInDate.getTime();
      const diffHrs = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100; // 2 decimal places

      // Direct document reference update bypasses query filtering checks
      const docToUpdate = doc(db, 'time_entries', activeEntry.entryId);
      await updateDoc(docToUpdate, {
        clockOut: clockOutDate,
        status: 'completed',
        notes: notes.trim() ? `${activeEntry.notes} | Out: ${notes.trim()}` : activeEntry.notes,
        durationHours: diffHrs > 0 ? diffHrs : 0.01
      }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `time_entries/${activeEntry.entryId}`);
        throw err;
      });

      setActionSuccess(`Successfully Clocked Out! Worked ${diffHrs} hours today.`);
      setNotes('');
      await fetchWorkerSessionData(activeWorker.workerId);
    } catch (err: any) {
      setError('Clock-Out rejected. Security mismatch occurred.');
    } finally {
      setLoading(false);
    }
  };

  // Format dynamic timestamps
  const formatTime = (ts: any) => {
    if (!ts) return '--:--';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const formatDate = (ts: any) => {
    if (!ts) return '';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Calculate session elapsed hours dynamically
  const getElapsedDuration = () => {
    if (!activeEntry) return '00:00:00';
    const start = activeEntry.clockIn?.toDate ? activeEntry.clockIn.toDate() : new Date(activeEntry.clockIn);
    const diff = currentTime.getTime() - start.getTime();
    
    const hrs = String(Math.floor(diff / (1000 * 60 * 60))).padStart(2, '0');
    const mins = String(Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))).padStart(2, '0');
    const secs = String(Math.floor((diff % (1000 * 60)) / 1000)).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  };

  return (
    <div className="min-h-screen text-slate-100 font-sans p-4 md:p-8 max-w-5xl mx-auto flex flex-col justify-center">
      {/* Upper Navigation and Real-Time Clock */}
      <div className="flex flex-col sm:flex-row justify-between items-center mb-8 gap-4">
        <button
          id="btn-clock-back"
          onClick={onBack}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-cyan-400 transition glass-pill px-4 py-2 rounded-lg self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Exit Console</span>
        </button>

        <div className="glass-panel px-6 py-2.5 rounded-2xl flex items-center gap-3 border-cyan-800/30">
          <Clock className="w-5 h-5 text-cyan-400 animate-pulse" />
          <span className="font-mono text-xl tracking-wider text-white select-none">
            {currentTime.toLocaleTimeString()}
          </span>
          <span className="text-slate-400 text-xs font-mono">
            {currentTime.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
        </div>
      </div>

      {/* Screen view content */}
      {!activeWorker ? (
        // EMPLOYEE PIN GATE
        <div className="w-full max-w-md mx-auto glass-panel p-8 rounded-3xl relative overflow-hidden border border-white/10 glow-bg-cyan">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-500 via-transparent to-violet-500"></div>
          
          <div className="text-center mb-6">
            <h2 className="text-2xl font-display font-medium text-white mb-2">Worker Shift Portal</h2>
            <p className="text-slate-400 text-sm">Input your assigned credentials to clock-in/out.</p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-xs text-red-200 flex items-start gap-2 animate-bounce">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleWorkerLogin} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 uppercase font-mono tracking-widest mb-1">
                Company Name
              </label>
              <input
                id="worker-company"
                type="text"
                autoComplete="off"
                placeholder="e.g. Acme Corporation"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full bg-slate-950/85 border border-slate-800 focus:border-cyan-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none transition font-sans"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase font-mono tracking-widest mb-1">
                Username / Handshake ID
              </label>
              <input
                id="worker-username"
                type="text"
                autoComplete="off"
                placeholder="e.g. jdoe88"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-slate-950/85 border border-slate-800 focus:border-cyan-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none transition font-sans"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase font-mono tracking-widest mb-1">
                Passcode PIN
              </label>
              <input
                id="worker-pin"
                type="password"
                maxLength={6}
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} // pin is only digits
                className="w-full bg-slate-950/85 border border-slate-800 focus:border-cyan-500 rounded-xl px-4 py-3 text-center text-xl tracking-[0.25em] text-white focus:outline-none transition font-mono"
              />
            </div>

            <button
              id="btn-worker-sign-in"
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-cyan-600 to-cyan-400 hover:from-cyan-500 hover:to-cyan-300 text-slate-950 font-semibold py-3.5 px-4 rounded-xl transition shadow-lg shadow-cyan-950/40 font-display flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <div id="loader-spin" className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Verify Credentials</span>
                </>
              )}
            </button>
          </form>

          {/* Quick instructions */}
          <div className="mt-6 border-t border-slate-800/50 pt-4 text-center">
            <p className="text-xs text-slate-500">
              Need a PIN? Speak with your workspace manager to create your handshake profile.
            </p>
          </div>
        </div>
      ) : (
        // AUTHENTICATED WORKER WORKSPACE
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start animate-fade-in-up">
          
          {/* LEFT: Core Clock-In / Status Screen */}
          <div className="md:col-span-2 glass-panel p-6 rounded-3xl relative border border-white/5 space-y-6">
            <div className="absolute top-0 right-0 p-4 opacity-5">
              <Clock className="w-48 h-48 text-cyan-400" />
            </div>

            {/* Profile Greeting */}
            <div className="flex items-center justify-between border-b border-slate-800/60 pb-4">
              <div>
                <span className="text-xs text-cyan-400 uppercase font-mono tracking-widest">Active Personnel</span>
                <h3 className="text-2xl font-display font-medium text-white">{activeWorker.name}</h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5">{activeWorker.role}</p>
              </div>
              <button
                id="btn-worker-logout"
                onClick={() => {
                  setActiveWorker(null);
                  setActionSuccess(null);
                  setError(null);
                  setUsername('');
                  setPin('');
                }}
                className="text-xs text-slate-400 hover:text-red-400 transition bg-slate-900/40 border border-slate-800/80 px-3 py-1.5 rounded-lg"
              >
                Switch User
              </button>
            </div>

            {/* Success and Error Feedback */}
            {actionSuccess && (
              <div className="p-3 bg-cyan-950/40 border border-cyan-800/50 rounded-xl text-xs text-cyan-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>{actionSuccess}</span>
              </div>
            )}
            {error && (
              <div className="p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Current Session Dashboard */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Card - Clock State */}
              <div className="p-5 rounded-2xl bg-cyan-950/15 border border-cyan-500/10 flex flex-col justify-between">
                <div>
                  <span className="text-xs text-slate-400 uppercase font-mono tracking-widest">Work Shift Counter</span>
                  <div className="text-3xl font-mono tracking-wider font-semibold text-white mt-1">
                    {activeEntry ? getElapsedDuration() : '00:00:00'}
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${activeEntry ? 'bg-cyan-400 animate-ping' : 'bg-slate-600'}`}></span>
                  <span className="text-xs text-slate-300">
                    Status: {activeEntry ? 'Clocked In' : 'Logged Out'}
                  </span>
                </div>
              </div>

              {/* Card - Record Timestamp Details */}
              <div className="p-5 rounded-2xl bg-slate-900/40 border border-slate-800 flex flex-col justify-between">
                <div>
                  <span className="text-xs text-slate-400 uppercase font-mono tracking-widest">Clock In Registry</span>
                  <div className="text-sm font-sans text-slate-200 mt-2">
                    {activeEntry ? (
                      <div>
                        <div className="text-white font-semibold font-mono">{formatTime(activeEntry.clockIn)}</div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">{formatDate(activeEntry.clockIn)}</div>
                      </div>
                    ) : (
                      <span className="text-slate-500">Waiting for active shift...</span>
                    )}
                  </div>
                </div>
                <div className="text-xs text-slate-400 font-sans truncate">
                  {activeEntry ? `Card Notes: ${activeEntry.notes}` : 'Status indicators ready'}
                </div>
              </div>
            </div>

            {/* Shift Notes Entry Panel */}
            <div className="space-y-2">
              <label className="block text-xs text-slate-400 uppercase font-mono tracking-widest">
                Activity Notes / Shift Remarks
              </label>
              <textarea
                id="shift-notes"
                placeholder={activeEntry ? "Reason for logging off or duties performed..." : "Reason for early arrival or shift goals..."}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full h-20 bg-slate-950/85 border border-slate-800 focus:border-cyan-500 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none transition resize-none font-sans"
              />
            </div>

            {/* Action Triggers */}
            <div className="flex gap-4">
              {!activeEntry ? (
                <button
                  id="btn-clock-in"
                  disabled={loading}
                  onClick={handleClockIn}
                  className="flex-1 bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-bold py-4 rounded-xl transition font-display uppercase tracking-widest shadow-xl shadow-cyan-950/40 text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-5 h-5" />
                  <span>Clock In Now</span>
                </button>
              ) : (
                <button
                  id="btn-clock-out"
                  disabled={loading}
                  onClick={handleClockOut}
                  className="flex-1 bg-gradient-to-r from-red-600 to-rose-500 hover:from-red-500 hover:to-rose-400 text-white font-bold py-4 rounded-xl transition font-display uppercase tracking-widest shadow-xl shadow-red-950/20 text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Clock className="w-5 h-5" />
                  <span>Clock Out Now</span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT: Shift List & Schedule Metrics */}
          <div className="grid grid-cols-1 gap-6">
            
            {/* Box 1: Today's Shift Details */}
            <div className="glass-panel p-5 rounded-3xl border border-white/5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800/60 mb-3.5">
                <Calendar className="w-4 h-4 text-cyan-400" />
                <h4 className="font-display font-semibold text-white text-sm">Today&apos;s Assignment</h4>
              </div>

              {todaySchedules.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs">
                  No assigned schedule logs found for today ({getTodayISOString()}).
                </div>
              ) : (
                <div className="space-y-3">
                  {todaySchedules.map((schedule) => (
                    <div
                      key={schedule.scheduleId}
                      className="p-3 bg-slate-900/55 rounded-xl border border-slate-800 hover:border-cyan-800/30 transition"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-mono text-cyan-400 font-semibold bg-cyan-950/50 px-2 py-0.5 rounded-lg border border-cyan-800/30">
                          {schedule.date}
                        </span>
                        <span className="text-xs font-mono text-white font-medium">
                          {schedule.startTime} - {schedule.endTime}
                        </span>
                      </div>
                      {schedule.notes && (
                        <p className="text-[11px] text-slate-400 mt-2 font-sans italic">
                          Notes: {schedule.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Box 2: Recent History Timecard Log */}
            <div className="glass-panel p-5 rounded-3xl border border-white/5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800/60 mb-3.5">
                <CheckCircle2 className="w-4 h-4 text-violet-400" />
                <h4 className="font-display font-semibold text-white text-sm">Recent Ledger Card</h4>
              </div>

              {recentEntries.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs">
                  No completed work shift logs on record.
                </div>
              ) : (
                <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                  {recentEntries.map((entry) => (
                    <div
                      key={entry.entryId}
                      className="p-2.5 bg-slate-900/35 rounded-xl border border-slate-800/60 text-xs text-slate-300"
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-mono text-white text-[11px]">{formatDate(entry.clockIn)}</span>
                        <span className="font-mono text-cyan-400 font-medium bg-cyan-950/30 border border-cyan-800/20 px-1.5 py-0.5 rounded">
                          {entry.durationHours} hrs
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        In: {formatTime(entry.clockIn)} - Out: {formatTime(entry.clockOut)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      )}
    </div>
  );
};
