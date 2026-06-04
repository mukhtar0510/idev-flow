import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, Timestamp, onSnapshot, getDoc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Worker, TimeEntry, Schedule, Manager } from '../types';
import {
  Users, Calendar, Clock, BarChart3, Plus, Trash2, Sliders, ShieldCheck,
  Power, RefreshCw, Key, UserCheck, HelpCircle, LogOut, Check, ChevronRight, Briefcase,
  AlertCircle, CheckCircle2
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area
} from 'recharts';
import { DepartmentPortal } from './DepartmentPortal';

interface ManagerDashboardProps {
  currentManager: Manager;
  onLogout: () => void;
  onUpdateManager: (updated: Manager) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({ currentManager, onLogout, onUpdateManager }) => {
  // Tabs
  const [activeTab, setActiveTab] = useState<'analytics' | 'workers' | 'schedules' | 'departments' | 'audit'>('analytics');

  // Workspace Settings editing state
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [editCompanyName, setEditCompanyName] = useState(currentManager.companyName || '');
  const [editCompanyType, setEditCompanyType] = useState(currentManager.companyType || 'Fully-Fledged Organization');
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Sync edits if manager changes
  useEffect(() => {
    setEditCompanyName(currentManager.companyName || '');
    setEditCompanyType(currentManager.companyType || 'Fully-Fledged Organization');
  }, [currentManager]);

  // Firestore Lists
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);

  // Form Creation States
  // 1. Worker creation
  const [newWorkerName, setNewWorkerName] = useState('');
  const [newWorkerRole, setNewWorkerRole] = useState('');
  const [newWorkerDepartment, setNewWorkerDepartment] = useState<'Engineering' | 'Operations' | 'Security' | 'Marketing' | 'Legal'>('Engineering');
  const [newWorkerUsername, setNewWorkerUsername] = useState('');
  const [newWorkerPin, setNewWorkerPin] = useState('');
  // 2. Schedule creation
  const [targetWorkerId, setTargetWorkerId] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleStart, setScheduleStart] = useState('09:00');
  const [scheduleEnd, setScheduleEnd] = useState('17:00');
  const [scheduleNotes, setScheduleNotes] = useState('');

  // General Status Feedback
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardSuccess, setDashboardSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Dynamic Month Calendar State
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>(null); // 'yyyy-MM-dd' format
  const [currentCalendarMonth, setCurrentCalendarMonth] = useState<Date>(new Date());

  // Load real-time listeners for absolute consistency
  useEffect(() => {
    setLoading(true);
    const mId = currentManager.userId;

    // Real-time Workers
    const wRef = query(collection(db, 'workers'), where('managerId', '==', mId));
    const unsubscribeWorkers = onSnapshot(wRef, (snap) => {
      const items = snap.docs.map(doc => {
        const data = doc.data();
        return { ...data, workerId: doc.id, customId: data.workerId } as Worker;
      });
      setWorkers(items);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'workers_listener');
    });

    // Real-time Schedules
    const sRef = query(collection(db, 'schedules'), where('managerId', '==', mId));
    const unsubscribeSchedules = onSnapshot(sRef, (snap) => {
      const items = snap.docs.map(doc => ({ ...doc.data(), scheduleId: doc.id } as Schedule));
      setSchedules(items);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'schedules_listener');
    });

    // Real-time Time Entries
    const tRef = query(collection(db, 'time_entries'), where('managerId', '==', mId));
    const unsubscribeEntries = onSnapshot(tRef, (snap) => {
      const items = snap.docs.map(doc => ({ ...doc.data(), entryId: doc.id } as TimeEntry));
      setTimeEntries(items);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'time_entries_listener');
    });

    return () => {
      unsubscribeWorkers();
      unsubscribeSchedules();
      unsubscribeEntries();
    };
  }, [currentManager.userId]);

  // Handle Autogenerating secure Credentials
  const triggerAutoCredentialGen = () => {
    if (!newWorkerName.trim()) {
      setDashboardError('Please provide a name first to seed clean handles.');
      return;
    }
    const cleanNick = newWorkerName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
    const randomSuffix = Math.floor(100 + Math.random() * 899).toString();
    const generatedUsername = `${cleanNick}${randomSuffix}`;
    const generatedPIN = Math.floor(1000 + Math.random() * 9000).toString(); // Secure 4 Digit PIN

    setNewWorkerUsername(generatedUsername);
    setNewWorkerPin(generatedPIN);
    setDashboardError(null);
  };

  // Save Workspace Settings
  const handleSaveWorkspaceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCompanyName.trim()) {
      setSettingsError('Company Name is required.');
      return;
    }
    setSettingsError(null);
    setSettingsSuccess(null);
    setSettingsSaving(true);

    try {
      const lowerNewName = editCompanyName.trim().toLowerCase();
      const lowerOldName = (currentManager.companyNameLower || '').trim().toLowerCase();

      // If name actually changed, check uniqueness
      if (lowerNewName !== lowerOldName) {
        const q = query(
          collection(db, 'managers'),
          where('companyNameLower', '==', lowerNewName)
        );
        const qSnap = await getDocs(q).catch((err) => {
          handleFirestoreError(err, OperationType.LIST, 'managers');
          throw err;
        });

        if (!qSnap.empty) {
          setSettingsError(`The company name "${editCompanyName.trim()}" is already registered by another organization.`);
          setSettingsSaving(false);
          return;
        }
      }

      // Update manager record
      const docRef = doc(db, 'managers', currentManager.userId);
      const updatedManager: Manager = {
        ...currentManager,
        companyName: editCompanyName.trim(),
        companyNameLower: lowerNewName,
        companyType: editCompanyType
      };

      await updateDoc(docRef, {
        companyName: editCompanyName.trim(),
        companyNameLower: lowerNewName,
        companyType: editCompanyType
      }).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, `managers/${currentManager.userId}`);
        throw err;
      });

      // Update all workers linked to this manager with the new companyName to keep them from being locked out
      for (const worker of workers) {
        const workerDocRef = doc(db, 'workers', worker.workerId);
        await updateDoc(workerDocRef, {
          companyName: editCompanyName.trim(),
          companyNameLower: lowerNewName
        }).catch((err) => {
          handleFirestoreError(err, OperationType.UPDATE, `workers/${worker.workerId}`);
        });
      }

      setSettingsSuccess('Workspace settings successfully updated! Syncing profiles...');
      onUpdateManager(updatedManager);

      setTimeout(() => {
        setIsSettingsModalOpen(false);
        setSettingsSuccess(null);
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setSettingsError('An error occurred while updating settings. Please try again.');
    } finally {
      setSettingsSaving(false);
    }
  };

  // Create Worker profile
  const handleAddNewWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkerName.trim() || !newWorkerRole.trim() || !newWorkerUsername.trim() || !newWorkerPin) {
      setDashboardError('All employee profile fields are mandatorily required.');
      return;
    }
    setDashboardError(null);
    setDashboardSuccess(null);

    // Validate if login username exists
    const duplicateCheck = workers.find(w => w.username.toLowerCase() === newWorkerUsername.trim().toLowerCase());
    if (duplicateCheck) {
      setDashboardError('Worker username already exists in repository. Select auto-generate.');
      return;
    }

    try {
      const wId = `w_${Date.now()}`;
      const payload: Worker = {
        workerId: wId,
        username: newWorkerUsername.trim().toLowerCase(),
        pin: newWorkerPin,
        name: newWorkerName.trim(),
        role: newWorkerRole.trim(),
        department: newWorkerDepartment,
        managerId: currentManager.userId,
        companyName: currentManager.companyName || '',
        companyNameLower: currentManager.companyNameLower || '',
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await addDoc(collection(db, 'workers'), payload).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `workers/${wId}`);
        throw err;
      });

      setDashboardSuccess(`Staff Profile Registered: ${newWorkerName} can now clock-in!`);
      // Reset
      setNewWorkerName('');
      setNewWorkerRole('');
      setNewWorkerDepartment('Engineering');
      setNewWorkerUsername('');
      setNewWorkerPin('');
    } catch (err) {
      setDashboardError('Profile configuration denied. Check database access.');
    }
  };

  // Toggle staff lock status
  const handleToggleWorkerStatus = async (worker: Worker) => {
    try {
      setDashboardError(null);
      setDashboardSuccess(null);
      const nextStatus = worker.status === 'active' ? 'suspended' : 'active';
      
      const q = query(collection(db, 'workers'), where('workerId', '==', worker.workerId));
      const qSnap = await getDocs(q);
      
      if (!qSnap.empty) {
        const docToUpdate = doc(db, 'workers', qSnap.docs[0].id);
        await updateDoc(docToUpdate, {
          status: nextStatus,
          updatedAt: new Date()
        }).catch(err => {
          handleFirestoreError(err, OperationType.UPDATE, `workers/${worker.workerId}`);
          throw err;
        });
        setDashboardSuccess(`Status updated! ${worker.name} is now ${nextStatus}.`);
      }
    } catch (err) {
      setDashboardError('Operation rejected.');
    }
  };

  // Toggle department head assignment (manager assigns/revokes dept head)
  const handleToggleDeptHead = async (worker: Worker) => {
    try {
      setDashboardError(null);
      setDashboardSuccess(null);
      const nextDeptHead = !worker.isDepartmentHead;

      const q = query(collection(db, 'workers'), where('workerId', '==', worker.workerId));
      const qSnap = await getDocs(q);

      if (!qSnap.empty) {
        const docToUpdate = doc(db, 'workers', qSnap.docs[0].id);
        await updateDoc(docToUpdate, {
          isDepartmentHead: nextDeptHead,
          updatedAt: new Date()
        }).catch(err => {
          handleFirestoreError(err, OperationType.UPDATE, `workers/${worker.workerId}`);
          throw err;
        });
        setDashboardSuccess(`Authority altered! ${worker.name} is ${nextDeptHead ? 'now Head' : 'demoted to standard staff'} for ${worker.department || 'Operations'}.`);
      }
    } catch (err) {
      setDashboardError('Authority configuration failed.');
    }
  };

  // Delete worker profile
  const handleDeleteWorker = async (workerId: string, name: string) => {
    if (!window.confirm(`Are you absolutely sure you want to completely purge ${name}? This action is irreversible.`)) {
      return;
    }
    try {
      setDashboardError(null);
      setDashboardSuccess(null);
      const q = query(collection(db, 'workers'), where('workerId', '==', workerId));
      const qSnap = await getDocs(q);

      if (!qSnap.empty) {
        const docToDelete = doc(db, 'workers', qSnap.docs[0].id);
        await deleteDoc(docToDelete).catch(err => {
          handleFirestoreError(err, OperationType.DELETE, `workers/${workerId}`);
          throw err;
        });
        setDashboardSuccess(`Purged worker document: ${name}`);
      }
    } catch (err) {
      setDashboardError('Document deletion failed.');
    }
  };

  // Add work Schedule
  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetWorkerId || !scheduleDate || !scheduleStart || !scheduleEnd) {
      setDashboardError('Please select a personnel, date, and core start/end hours.');
      return;
    }
    setDashboardError(null);
    setDashboardSuccess(null);

    const matchWorker = workers.find(w => w.workerId === targetWorkerId);
    if (!matchWorker) return;

    try {
      const sId = `s_${Date.now()}`;
      const payload: Schedule = {
        scheduleId: sId,
        workerId: targetWorkerId,
        managerId: currentManager.userId,
        date: scheduleDate,
        startTime: scheduleStart,
        endTime: scheduleEnd,
        notes: scheduleNotes.trim() || 'Standard shift',
        createdAt: new Date()
      };

      await addDoc(collection(db, 'schedules'), payload).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `schedules/${sId}`);
        throw err;
      });

      setDashboardSuccess(`Assigned Schedule shift block successfully!`);
      // Reset
      setTargetWorkerId('');
      setScheduleDate('');
      setScheduleNotes('');
    } catch (err) {
      setDashboardError('Failed to record schedule block.');
    }
  };

  // Delete assigned schedule
  const handleDeleteSchedule = async (scheduleId: string) => {
    try {
      setDashboardError(null);
      setDashboardSuccess(null);
      // scheduleId is actually the Firestore doc ID because of scheduleId: doc.id mapping
      const docToDelete = doc(db, 'schedules', scheduleId);
      await deleteDoc(docToDelete).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `schedules/${scheduleId}`);
        throw err;
      });
      setDashboardSuccess('Purged scheduled segment.');
    } catch (err) {
      setDashboardError('Error removing schedule.');
    }
  };

  // Helpers
  const getWorkerName = (id: string) => {
    const w = workers.find(item => item.workerId === id);
    return w ? w.name : 'Unknown Employee';
  };

  // Format Date times
  const formatTime = (ts: any) => {
    if (!ts) return 'Active Now';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (ts: any) => {
    if (!ts) return '';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Analytics Computations
  const activeHeads = timeEntries.filter(e => e.status === 'active').length;
  const totalWorkedHrs = timeEntries.reduce((acc, curr) => acc + (curr.durationHours || 0), 0);
  const formattedHrs = Math.round(totalWorkedHrs * 10) / 10;

  // Prepare Chart Data
  // Dynamic hours per worker
  const getWorkerHoursData = () => {
    return workers.map(w => {
      const totalHours = timeEntries
        .filter(te => te.workerId === w.workerId)
        .reduce((sum, curr) => sum + (curr.durationHours || 0), 0);
      return {
        name: w.name,
        hours: Math.round(totalHours * 10) / 10,
        shifts: timeEntries.filter(te => te.workerId === w.workerId).length
      };
    }).filter(d => d.shifts > 0);
  };

  // Dynamic hours clocked per day
  const getDailyClockedHrsData = () => {
    const map: { [key: string]: number } = {};
    timeEntries.forEach(entry => {
      if (entry.clockIn) {
        const date = entry.clockIn.toDate ? entry.clockIn.toDate() : new Date(entry.clockIn);
        const dateKey = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
        map[dateKey] = (map[dateKey] || 0) + (entry.durationHours || 0);
      }
    });

    return Object.keys(map).map(k => ({
      date: k,
      hours: Math.round(map[k] * 10) / 10
    })).sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(-7); // Last 7 days
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950 pb-20 md:pb-0">
      
      {/* HEADER BAR */}
      <header className="bg-slate-900/60 border-b border-white/5 backdrop-blur-md px-6 py-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest bg-cyan-950/40 border border-cyan-800/30 px-2.5 py-0.5 rounded-full">
            Workspace Administration Hub
          </span>
          <h1 className="text-xl font-display font-medium text-white tracking-tight mt-1 flex items-center gap-2">
            <span>Corporate OS:</span>
            <span className="font-bold text-cyan-400">{(currentManager.companyName || 'DEMO').toUpperCase()}</span>
          </h1>
          <p className="text-slate-500 text-[10px] font-mono mt-0.5">
            MGR ID: {currentManager.email} • {currentManager.companyType || 'Fully-Fledged Organization'} • Admin: {currentManager.name}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsSettingsModalOpen(true)}
            className="text-xs text-slate-300 hover:text-cyan-400 bg-slate-950 border border-slate-900 hover:border-cyan-900 px-3 py-1.5 rounded-lg cursor-pointer transition flex items-center gap-1.5 font-mono"
            title="Edit Org Settings"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Org Settings</span>
          </button>
          <button
            onClick={onLogout}
            className="text-xs text-slate-400 hover:text-red-400 bg-slate-950 border border-slate-900 px-3 py-1.5 rounded-lg cursor-pointer transition"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* DESKTOP NAV BAR (Under Header) */}
      <div className="hidden md:block bg-slate-900/80 border-b border-white/5 shrink-0 sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 py-3 flex items-center justify-between">
          <nav className="flex items-center gap-1.5 animate-fade-in">
            {[
              { id: 'analytics', label: 'Insights', icon: BarChart3 },
              { id: 'workers', label: 'Directory', icon: Users },
              { id: 'schedules', label: 'Scheduler', icon: Calendar },
              { id: 'departments', label: 'Portal', icon: Briefcase },
              { id: 'audit', label: 'Audit Log', icon: Clock },
            ].map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setDashboardError(null); setDashboardSuccess(null); }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono font-medium uppercase tracking-wider transition-all duration-150 cursor-pointer ${
                    isActive 
                      ? 'text-cyan-400 bg-cyan-400/10 border border-cyan-550/20' 
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
          
          <div className="text-right font-mono text-[10px] text-slate-500">
            ORG: <span className="text-cyan-400 font-bold">{(currentManager.companyName || 'DEMO').toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* MAIN CONTAINER */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-28 md:pb-12">
        {/* FEEDBACK BANNER */}
        {dashboardError && (
          <div className="mb-6 p-4 bg-red-950/40 border border-red-800/50 rounded-2xl text-xs text-red-200 flex items-start gap-2 max-w-lg">
            <ShieldCheck className="w-4.5 h-4.5 text-red-500 shrink-0 mt-0.5" />
            <span>{dashboardError}</span>
          </div>
        )}
        {dashboardSuccess && (
          <div className="mb-6 p-4 bg-cyan-950/45 border border-cyan-800/50 rounded-2xl text-xs text-cyan-350 flex items-start gap-2 max-w-lg">
            <Check className="w-4.5 h-4.5 text-cyan-400 shrink-0 mt-0.5" />
            <span>{dashboardSuccess}</span>
          </div>
        )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-4">
          <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
          <span className="text-xs font-mono tracking-widest text-slate-500 uppercase">Synchronizing Live Streams...</span>
        </div>
      )}

      {!loading && (
        <div>
          {/* TAB 1: ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="space-y-8 animate-fade-in-up">
              {/* Stat Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="glass-panel p-5 rounded-2xl border border-white/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-5">
                    <Users className="w-20 h-20 text-cyan-400" />
                  </div>
                  <span className="text-[11px] font-mono uppercase text-slate-400 tracking-widest">Team Headcount</span>
                  <div className="text-3xl font-display font-bold text-white mt-1">{workers.length}</div>
                  <p className="text-[10px] text-emerald-400 mt-2 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{workers.filter(w => w.status === 'active').length} active records</span>
                  </p>
                </div>

                <div className="glass-panel p-5 rounded-2xl border border-white/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-5">
                    <Power className="w-20 h-20 text-emerald-400" />
                  </div>
                  <span className="text-[11px] font-mono uppercase text-slate-400 tracking-widest">Active Shifts</span>
                  <div className="text-3xl font-display font-bold text-emerald-400 mt-1">{activeHeads}</div>
                  <p className="text-[10px] text-slate-400 mt-2">Currently logged on-duty</p>
                </div>

                <div className="glass-panel p-5 rounded-2xl border border-white/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-5">
                    <Clock className="w-20 h-20 text-cyan-400" />
                  </div>
                  <span className="text-[11px] font-mono uppercase text-slate-400 tracking-widest">Shifts Clocked</span>
                  <div className="text-3xl font-display font-bold text-white mt-1">
                    {timeEntries.filter(e => e.status === 'completed').length}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">Completed digital punch-cards</p>
                </div>

                <div className="glass-panel p-5 rounded-2xl border border-white/5 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-5">
                    <BarChart3 className="w-20 h-20 text-cyan-400" />
                  </div>
                  <span className="text-[11px] font-mono uppercase text-slate-400 tracking-widest">Total Hours Recorded</span>
                  <div className="text-3xl font-display font-bold text-cyan-400 mt-1">{formattedHrs} <span className="text-xs text-slate-500 font-sans">hrs</span></div>
                  <p className="text-[10px] text-slate-400 mt-2">Sum of logged employee sessions</p>
                </div>
              </div>

              {/* Data Visualization Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Chart 1: Daily clocked hours */}
                <div className="glass-panel p-6 rounded-2xl border border-white/5">
                  <h3 className="text-sm font-display font-semibold text-white mb-4 uppercase tracking-widest text-slate-300">
                    Workflow Activity (Logged Hours / Date)
                  </h3>
                  <div className="h-64">
                    {getDailyClockedHrsData().length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-550 select-none">
                        Insufficient cumulative sessions on record.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={getDailyClockedHrsData()}>
                          <defs>
                            <linearGradient id="colorHours" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4}/>
                              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#2a3347" opacity={0.3} />
                          <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} />
                          <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                          <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #1e293b' }} />
                          <Area type="monotone" dataKey="hours" stroke="#06b6d4" fillOpacity={1} fill="url(#colorHours)" strokeWidth={2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* Chart 2: Hours by employee */}
                <div className="glass-panel p-6 rounded-2xl border border-white/5">
                  <h3 className="text-sm font-display font-semibold text-white mb-4 uppercase tracking-widest text-slate-300">
                    Personnel Hours Distribution (Summed)
                  </h3>
                  <div className="h-64">
                    {getWorkerHoursData().length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-550 select-none">
                        No workers with logged shifts yet.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={getWorkerHoursData()}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#2a3347" opacity={0.3} />
                          <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                          <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                          <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #1e293b' }} />
                          <Bar dataKey="hours" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={30} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: STAFF WORKERS DIRECTORY */}
          {activeTab === 'workers' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start animate-fade-in-up">
              {/* Profile creation form */}
              <div className="glass-panel p-6 rounded-2xl border border-white/5 space-y-6">
                <div>
                  <h3 className="text-md font-display font-medium text-white">Generate Worker Profile</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Complete fields below to create a clock-in credentials handshake block.
                  </p>
                </div>

                <form onSubmit={handleAddNewWorker} className="space-y-4">
                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                      Worker Full Name
                    </label>
                    <input
                      id="create-w-name"
                      type="text"
                      placeholder="e.g. Liam Smith"
                      value={newWorkerName}
                      onChange={(e) => setNewWorkerName(e.target.value)}
                      className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4.5 py-3 text-xs text-white focus:outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                      Professional Role / Title
                    </label>
                    <input
                      id="create-w-role"
                      type="text"
                      placeholder="e.g. Lead Engineer"
                      value={newWorkerRole}
                      onChange={(e) => setNewWorkerRole(e.target.value)}
                      className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4.5 py-3 text-xs text-white focus:outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                      Assigned Department
                    </label>
                    <select
                      id="create-w-dept"
                      value={newWorkerDepartment}
                      onChange={(e) => setNewWorkerDepartment(e.target.value as any)}
                      className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4.5 py-3 text-xs text-white focus:outline-none transition"
                    >
                      <option value="Engineering">Engineering</option>
                      <option value="Operations">Operations</option>
                      <option value="Security">Security</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Legal">Legal</option>
                    </select>
                  </div>

                  {/* Seed credentials button help */}
                  <div className="border border-cyan-800/20 bg-cyan-950/15 p-3.5 rounded-xl space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-mono text-cyan-400">Credentials Handshake</span>
                      <button
                        id="btn-seed-creds"
                        type="button"
                        onClick={triggerAutoCredentialGen}
                        className="text-[10px] text-cyan-300 hover:text-white uppercase font-mono bg-cyan-900/40 border border-cyan-700/50 px-2 py-1 rounded"
                      >
                        Auto-Seed Profile
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[10px] text-slate-400 uppercase font-mono tracking-widest mb-1">
                          Login Handle
                        </span>
                        <input
                          id="create-w-username"
                          type="text"
                          placeholder="e.g. smith847"
                          value={newWorkerUsername}
                          onChange={(e) => setNewWorkerUsername(e.target.value)}
                          className="w-full bg-slate-950/90 border border-slate-900 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none font-mono"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400 uppercase font-mono tracking-widest mb-1">
                          Security PIN
                        </span>
                        <input
                          id="create-w-pin"
                          type="text"
                          maxLength={6}
                          placeholder="4-6 Digits"
                          value={newWorkerPin}
                          onChange={(e) => setNewWorkerPin(e.target.value.replace(/\D/g, ''))} // pin is only digits
                          className="w-full bg-slate-950/90 border border-slate-900 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none font-mono text-center tracking-wider"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    id="btn-add-worker-submit"
                    type="submit"
                    className="w-full bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-bold py-3.5 px-4 rounded-xl transition shadow-xl shadow-cyan-950/30 text-xs font-display uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Staff Record</span>
                  </button>
                </form>
              </div>

              {/* staff directory table/list */}
              <div className="glass-panel p-6 rounded-2xl border border-white/5 lg:col-span-2 space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h3 className="font-display font-medium text-white text-md">Team Registry</h3>
                  <span className="text-xs font-mono text-slate-400">{workers.length} records active</span>
                </div>

                {workers.length === 0 ? (
                  <div className="text-center py-16 text-slate-500 text-xs">
                    No workforce members registered. Complete the creator block on the left to assign credentials!
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 font-mono text-[10px] uppercase tracking-widest">
                          <th className="py-3 px-2">Worker / Title</th>
                          <th className="py-3 px-2">Department</th>
                          <th className="py-3 px-2">Login Credentials</th>
                          <th className="py-3 px-2">Status</th>
                          <th className="py-3 px-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-850">
                        {workers.map((worker) => (
                          <tr key={worker.workerId} className="hover:bg-slate-900/15 transition">
                            <td className="py-3.5 px-2">
                              <div className="font-semibold text-white text-sm flex items-center gap-1.5">
                                <span>{worker.name}</span>
                                {worker.isDepartmentHead && (
                                  <span className="bg-amber-500/15 text-amber-400 border border-amber-500/35 text-[9px] uppercase font-mono tracking-wider px-1.5 py-0.5 rounded-md flex items-center gap-0.5" title="Department Head">
                                    ★ Head
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-400 text-[11px] font-sans mt-0.5">{worker.role}</div>
                            </td>
                            <td className="py-3.5 px-2 font-mono text-[10px] space-y-2">
                              <div>
                                <span className="block text-[8px] tracking-wider uppercase text-slate-500 font-bold mb-0.5">Workspace Dept</span>
                                <span className="bg-slate-950 px-2.5 py-1 rounded-md text-cyan-300 border border-slate-800/80">
                                  {worker.department || 'Operations'}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[8px] tracking-wider uppercase text-slate-500 font-bold mb-0.5">Assigned Manager</span>
                                <span className="bg-slate-950 px-2.5 py-1 rounded-md text-violet-300 border border-slate-800/80">
                                  MGR: {currentManager.name.split(' ')[0]}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-2 font-mono text-slate-400 text-[11px]">
                              <div>ID: <span className="text-cyan-400">{worker.username}</span></div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <Key className="w-3 h-3 text-slate-500" />
                                <span>PIN: {worker.pin}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-2">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono tracking-wider uppercase border ${worker.status === 'active' ? 'bg-cyan-950/30 text-cyan-400 border-cyan-800/30' : 'bg-red-950/30 text-red-400 border-red-950/30'}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${worker.status === 'active' ? 'bg-cyan-400' : 'bg-red-400'}`}></span>
                                {worker.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-2 text-right">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  id={`btn-toggle-head-${worker.workerId}`}
                                  onClick={() => handleToggleDeptHead(worker)}
                                  className={`p-1.5 rounded-lg border text-[9px] font-mono uppercase transition cursor-pointer ${worker.isDepartmentHead ? 'border-amber-600/40 text-amber-400 bg-amber-950/10 hover:bg-amber-950/35' : 'border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-850'}`}
                                  title={worker.isDepartmentHead ? 'Revoke department head role' : 'Make department head'}
                                >
                                  {worker.isDepartmentHead ? '★ Head' : '★ Set Head'}
                                </button>
                                <button
                                  id={`btn-toggle-worker-${worker.workerId}`}
                                  onClick={() => handleToggleWorkerStatus(worker)}
                                  className={`p-1.5 rounded-lg border text-[9px] font-mono uppercase transition cursor-pointer ${worker.status === 'active' ? 'border-red-900/40 text-red-400 hover:bg-red-950/20' : 'border-cyan-800/50 text-cyan-400 hover:bg-cyan-950/20'}`}
                                >
                                  {worker.status === 'active' ? 'Freeze' : 'Activate'}
                                </button>
                                <button
                                  id={`btn-del-worker-${worker.workerId}`}
                                  onClick={() => handleDeleteWorker(worker.workerId, worker.name)}
                                  className="p-1.5 border border-slate-800 hover:border-red-900 hover:bg-red-950/10 text-slate-400 hover:text-red-400 rounded-lg transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: WORKER SHIFT SCHEDULER */}
          {activeTab === 'schedules' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start animate-fade-in-up">
              {/* Left Creation block */}
              <div className="glass-panel p-6 rounded-2xl border border-white/5 space-y-6">
                <div>
                  <h3 className="text-md font-display font-medium text-white">Shifts Schedule Builder</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Assign a target workforce block with specific operational notes.
                  </p>
                </div>

                <form onSubmit={handleCreateSchedule} className="space-y-4">
                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                      Select Personnel
                    </label>
                    <select
                      id="schedule-worker-select"
                      value={targetWorkerId}
                      onChange={(e) => setTargetWorkerId(e.target.value)}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-cyan-500 transition"
                    >
                      <option value="">-- Choose Team Member --</option>
                      {workers.filter(w=>w.status==='active').map((w) => (
                        <option key={w.workerId} value={w.workerId}>{w.name} ({w.role})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                      Calendar Date
                    </label>
                    <input
                      id="schedule-date-input"
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4 py-3 text-xs text-white focus:outline-none transition font-sans"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                        Clock-In Time
                      </label>
                      <input
                        id="schedule-start-input"
                        type="time"
                        value={scheduleStart}
                        onChange={(e) => setScheduleStart(e.target.value)}
                        className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4.5 py-3 text-xs text-white focus:outline-none transition font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                        Clock-Out Time
                      </label>
                      <input
                        id="schedule-end-input"
                        type="time"
                        value={scheduleEnd}
                        onChange={(e) => setScheduleEnd(e.target.value)}
                        className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4.5 py-3 text-xs text-white focus:outline-none transition font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase font-mono tracking-wider text-slate-400 mb-1">
                      Remarks / Duty Specifications
                    </label>
                    <textarea
                      id="schedule-notes-input"
                      placeholder="e.g. Server maintenance task or shift routine instructions."
                      value={scheduleNotes}
                      onChange={(e) => setScheduleNotes(e.target.value)}
                      className="w-full h-20 bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-xl px-4.5 py-2.5 text-xs text-white focus:outline-none transition resize-none font-sans"
                    />
                  </div>

                  <button
                    id="btn-schedule-submit"
                    type="submit"
                    className="w-full bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-bold py-3.5 px-4 rounded-xl transition shadow-xl shadow-cyan-950/30 text-xs font-display uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Post Shift Assignment</span>
                  </button>
                </form>
              </div>

              {/* Dynamic Interactive Shift Calendar Ledger */}
              <div className="lg:col-span-2 space-y-6">
                {/* Visual Calendar Panel */}
                <div className="glass-panel p-5 rounded-2xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                    <div>
                      <h3 className="font-display font-medium text-white text-sm">Monthly Shift Planner</h3>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">Click a slot to filter workforce scheduling</p>
                    </div>
                    {/* Controls */}
                    <div className="flex items-center gap-1.5 bg-slate-950 p-1 border border-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentCalendarMonth(new Date(currentCalendarMonth.getFullYear(), currentCalendarMonth.getMonth() - 1, 1));
                        }}
                        className="px-2 py-1 text-slate-400 hover:text-white hover:bg-slate-900 rounded font-mono text-xs cursor-pointer transition"
                      >
                        &lt;
                      </button>
                      <span className="text-[11px] font-mono text-cyan-300 font-bold px-2 uppercase tracking-wide">
                        {currentCalendarMonth.toLocaleString('default', { month: 'short', year: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentCalendarMonth(new Date(currentCalendarMonth.getFullYear(), currentCalendarMonth.getMonth() + 1, 1));
                        }}
                        className="px-2 py-1 text-slate-400 hover:text-white hover:bg-slate-900 rounded font-mono text-xs cursor-pointer transition"
                      >
                        &gt;
                      </button>
                    </div>
                  </div>

                  {/* Calendar Grid rendering */}
                  <div className="grid grid-cols-7 gap-1 text-center font-mono text-[9px] text-slate-500 uppercase tracking-widest border-b border-slate-900 pb-2">
                    <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {/* Offset blanks */}
                    {Array.from({ length: new Date(currentCalendarMonth.getFullYear(), currentCalendarMonth.getMonth(), 1).getDay() }).map((_, idx) => (
                      <div key={`offset-${idx}`} className="h-16 bg-slate-950/5 border border-slate-900/40 rounded-xl opacity-20"></div>
                    ))}

                    {/* Active Month days */}
                    {Array.from({ length: new Date(currentCalendarMonth.getFullYear(), currentCalendarMonth.getMonth() + 1, 0).getDate() }).map((_, dIdx) => {
                      const dayNum = dIdx + 1;
                      const y = currentCalendarMonth.getFullYear();
                      const m = String(currentCalendarMonth.getMonth() + 1).padStart(2, '0');
                      const d = String(dayNum).padStart(2, '0');
                      const dayStr = `${y}-${m}-${d}`;
                      const dayShifts = schedules.filter(sch => sch.date === dayStr);
                      const isSelected = selectedCalendarDay === dayStr;

                      const today = new Date();
                      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                      const isToday = dayStr === todayStr;

                      return (
                        <button
                          key={`day-${dayNum}`}
                          type="button"
                          onClick={() => {
                            setSelectedCalendarDay(isSelected ? null : dayStr);
                          }}
                          className={`h-16 flex flex-col justify-between p-2 rounded-xl border transition-all duration-200 transform hover:scale-[1.03] cursor-pointer text-left ${
                            isSelected 
                            ? 'bg-cyan-500/25 border-cyan-400 text-white shadow-[0_4px_16px_rgba(6,182,212,0.25)]' 
                            : isToday
                            ? 'bg-slate-900 border-cyan-500/50 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.15)] pb-1'
                            : 'bg-slate-950/35 border-slate-900 text-slate-300 hover:bg-slate-900/50 hover:border-slate-800 pb-1'
                          }`}
                        >
                          <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${isToday ? 'bg-cyan-500/20 text-cyan-300 font-extrabold' : 'text-slate-450'}`}>{dayNum}</span>
                          
                          {dayShifts.length > 0 ? (
                            <div className="w-full mt-1">
                              <span className="block px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-800/30 text-cyan-400 font-mono text-[8px] font-bold tracking-tight text-center">
                                {dayShifts.length} {dayShifts.length === 1 ? 'Shift' : 'Shifts'}
                              </span>
                            </div>
                          ) : (
                            <div className="h-3.5"></div> // Maintain height balance
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedCalendarDay && (
                    <div className="p-2.5 bg-cyan-950/25 border border-cyan-900/30 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-[11px] text-cyan-300">
                        <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                        <span>Filtering Ledger Date: <strong>{selectedCalendarDay}</strong> ({schedules.filter(s=>s.date===selectedCalendarDay).length} assigned)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCalendarDay(null)}
                        className="text-[9px] uppercase tracking-wider font-mono bg-cyan-900/40 hover:bg-cyan-900 text-cyan-100 px-2 py-0.5 rounded transition"
                      >
                        Clear Filter
                      </button>
                    </div>
                  )}
                </div>

                {/* Ledger Listing List */}
                <div className="glass-panel p-6 rounded-2xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                    <h3 className="font-display font-medium text-white text-md">
                      {selectedCalendarDay ? `Shifts for ${selectedCalendarDay}` : 'All Assigned Shifts'}
                    </h3>
                    <span className="text-xs font-mono text-slate-400">
                      {selectedCalendarDay 
                        ? schedules.filter(sch => sch.date === selectedCalendarDay).length
                        : schedules.length} entries shown
                    </span>
                  </div>

                  {/* Filter / Listing render */}
                  {(() => {
                    const filtered = selectedCalendarDay 
                      ? schedules.filter(sch => sch.date === selectedCalendarDay)
                      : schedules;

                    if (filtered.length === 0) {
                      return (
                        <div className="text-center py-12 text-slate-500 text-xs italic">
                          {selectedCalendarDay 
                            ? `No personnel scheduled on ${selectedCalendarDay}. Choose a staff on the builder map to post a shift.`
                            : 'No active schedules assigned. Post shifts with the scheduler on the left panel.'}
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                        {filtered.map((sch) => (
                          <div
                            key={sch.scheduleId}
                            className="p-4 bg-slate-900/35 border border-slate-800/80 rounded-xl hover:border-cyan-800/30 transition flex flex-col md:flex-row justify-between items-start md:items-center gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-white text-sm">{getWorkerName(sch.workerId)}</span>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                                <span className="text-xs text-cyan-400 font-mono font-medium">{sch.startTime} - {sch.endTime}</span>
                              </div>
                              <div className="text-slate-400 text-xs">
                                Shift Date: <span className="font-mono text-white">{sch.date}</span>
                              </div>
                              {sch.notes && (
                                <p className="text-[11px] text-slate-500 font-sans italic">
                                  Remarks: {sch.notes}
                                </p>
                              )}
                            </div>

                            <button
                              id={`btn-del-schedule-${sch.scheduleId}`}
                              onClick={() => handleDeleteSchedule(sch.scheduleId)}
                              className="p-2 border border-slate-850 hover:border-red-900/60 hover:bg-red-950/20 text-slate-500 hover:text-red-400 rounded-lg transition self-end md:self-auto cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DEPARTMENT PORTAL */}
          {activeTab === 'departments' && (
            <div className="animate-fade-in-up">
              <DepartmentPortal currentManager={currentManager} workers={workers} />
            </div>
          )}

          {/* TAB 5: AUDIT LEDGER LOGS */}
          {activeTab === 'audit' && (
            <div className="glass-panel p-6 rounded-2xl border border-white/5 space-y-4 animate-fade-in-up">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                <div>
                  <h3 className="font-display font-medium text-white text-md">Personnel Timecard Audit Register</h3>
                  <p className="text-xs text-slate-400 mt-1">Immutable security log verification records.</p>
                </div>
                <span className="text-xs font-mono text-cyan-400 bg-cyan-950/30 px-2 py-0.5 rounded border border-cyan-800/20">
                  {timeEntries.length} total card blocks
                </span>
              </div>

              {timeEntries.length === 0 ? (
                <div className="text-center py-20 text-slate-500 text-xs">
                  No clock-in or clock-out files logged by workforce members yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-mono text-[10px] uppercase tracking-widest">
                        <th className="py-3 px-2">Personnel Name</th>
                        <th className="py-3 px-2">Clock In</th>
                        <th className="py-3 px-2">Clock Out</th>
                        <th className="py-3 px-2">Duration</th>
                        <th className="py-3 px-2">Notes & Context</th>
                        <th className="py-3 px-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-850">
                      {[...timeEntries].sort((a,b) => {
                        const tA = a.clockIn?.seconds || 0;
                        const tB = b.clockIn?.seconds || 0;
                        return tB - tA;
                      }).map((entry) => (
                        <tr key={entry.entryId} className="hover:bg-slate-900/15 transition">
                          <td className="py-3.5 px-2">
                            <span className="font-semibold text-white text-sm">{getWorkerName(entry.workerId)}</span>
                          </td>
                          <td className="py-3.5 px-2 font-mono text-slate-300">
                            <div>{formatTime(entry.clockIn)}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5">{formatDate(entry.clockIn)}</div>
                          </td>
                          <td className="py-3.5 px-2 font-mono text-slate-300">
                            {entry.clockOut ? (
                              <>
                                <div>{formatTime(entry.clockOut)}</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">{formatDate(entry.clockOut)}</div>
                              </>
                            ) : (
                              <span className="text-emerald-400 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                                Active Shift
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-2 font-mono font-semibold text-cyan-400">
                            {entry.durationHours !== null ? `${entry.durationHours} hrs` : '--'}
                          </td>
                          <td className="py-3.5 px-2">
                            <div className="max-w-xs truncate text-[11px] text-slate-400 font-sans italic" title={entry.notes}>
                              {entry.notes || 'No comments'}
                            </div>
                          </td>
                          <td className="py-3.5 px-2">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono tracking-wider uppercase border ${entry.status === 'completed' ? 'bg-slate-900/30 text-slate-400 border-slate-800' : 'bg-cyan-950/30 text-cyan-400 border-cyan-800/30'}`}>
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      </main>

      {/* Styled Centered Bottom Logout Button */}
      <div className="mt-12 pt-6 border-t border-slate-900 flex justify-center pb-20 shrink-0">
        <button
          id="btn-manager-logout-bottom"
          onClick={onLogout}
          className="bg-red-500/10 hover:bg-red-500 border border-red-500/30 text-red-500 hover:text-slate-950 px-8 py-3.5 rounded-2xl transition flex items-center gap-2 text-xs uppercase tracking-wider font-mono font-bold shadow-xl cursor-pointer"
        >
          <LogOut className="w-4.5 h-4.5" />
          <span>Exit Administrative Workspace</span>
        </button>
      </div>

      {/* MANAGER MOBILE NAVIGATION DOCK */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-slate-950/95 backdrop-blur-xl border-t border-white/10 flex justify-around py-3 px-3 pb-5 shadow-[0_-10px_32px_rgba(0,0,0,0.8)]">
        <button
          onClick={() => { setActiveTab('analytics'); setDashboardError(null); setDashboardSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'analytics' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <BarChart3 className={`w-5 h-5 ${activeTab === 'analytics' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Insights</span>
        </button>
        <button
          onClick={() => { setActiveTab('workers'); setDashboardError(null); setDashboardSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'workers' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <Users className={`w-5 h-5 ${activeTab === 'workers' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Staff</span>
        </button>
        <button
          onClick={() => { setActiveTab('schedules'); setDashboardError(null); setDashboardSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'schedules' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <Calendar className={`w-5 h-5 ${activeTab === 'schedules' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Planner</span>
        </button>
        <button
          onClick={() => { setActiveTab('departments'); setDashboardError(null); setDashboardSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'departments' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <Briefcase className={`w-5 h-5 ${activeTab === 'departments' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Portal</span>
        </button>
        <button
          onClick={() => { setActiveTab('audit'); setDashboardError(null); setDashboardSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'audit' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <ShieldCheck className={`w-5 h-5 ${activeTab === 'audit' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Audit</span>
        </button>
      </div>

      {/* WORKSPACE SETTINGS MODAL */}
      {isSettingsModalOpen && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in animate-duration-200">
          <div className="w-full max-w-md glass-panel border border-white/10 rounded-3xl p-6 relative overflow-hidden bg-slate-1050 flex flex-col">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-400 to-sky-500"></div>

            <div className="flex items-center justify-between pb-3 border-b border-slate-900 mb-4 shrink-0">
              <div className="flex items-center gap-2">
                <Sliders className="w-4.5 h-4.5 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white font-mono uppercase tracking-wider">Workspace Settings</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsModalOpen(false);
                  setSettingsError(null);
                  setSettingsSuccess(null);
                }}
                className="text-xs text-slate-400 hover:text-white bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg cursor-pointer transition hover:bg-slate-850"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveWorkspaceSettings} className="space-y-4">
              <div>
                <label className="block text-[9px] uppercase font-mono tracking-widest text-slate-400 mb-1.5 font-bold">
                  Corporate Brand & Company Name (Editable)
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none transition font-sans"
                />
              </div>

              <div>
                <label className="block text-[9px] uppercase font-mono tracking-widest text-slate-400 mb-1.5 font-bold">
                  Corporate Category Type
                </label>
                <select
                  value={editCompanyType}
                  onChange={(e) => setEditCompanyType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition"
                >
                  <option value="Startup">Startup (Scale-Up Venture)</option>
                  <option value="Fully-Fledged Organization">Fully-Fledged Organization (Established)</option>
                  <option value="Enterprise Corp">Enterprise Corp (Multi-Site)</option>
                  <option value="Boutique Studio / Agency">Boutique Studio / Agency (Niche Team)</option>
                </select>
              </div>

              {settingsError && (
                <div className="p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-[10px] text-red-200 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                  <span>{settingsError}</span>
                </div>
              )}

              {settingsSuccess && (
                <div className="p-3 bg-cyan-950/40 border border-cyan-800/50 rounded-xl text-[10px] text-cyan-300 flex items-start gap-1.5 animate-pulse">
                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                  <span>{settingsSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={settingsSaving}
                className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-3 px-4 rounded-xl transition text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-md mt-2"
              >
                {settingsSaving ? (
                  <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save Brand Profile</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
