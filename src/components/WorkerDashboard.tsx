import React, { useState, useEffect, useRef } from 'react';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Worker, TimeEntry, Schedule, ChatMessage, DepartmentFile, Task, PersonalLog } from '../types';
import { 
  Clock, Calendar, MessageSquare, Briefcase, FileText, Send, Paperclip, 
  Plus, Trash2, Edit2, LogOut, Eye, CheckCircle2, AlertCircle, 
  ChevronLeft, ChevronRight, User, BookOpen, Save, ShieldCheck
} from 'lucide-react';

interface WorkerDashboardProps {
  activeWorker: Worker;
  onLogout: () => void;
}

export const WorkerDashboard: React.FC<WorkerDashboardProps> = ({ activeWorker, onLogout }) => {
  const [activeTab, setActiveTab] = useState<'terminal' | 'calendar' | 'desk' | 'directives' | 'logs'>('terminal');

  // Synchronized worker profile in real-time
  const [workerProfile, setWorkerProfile] = useState<Worker>(activeWorker);

  useEffect(() => {
    const docRef = doc(db, 'workers', activeWorker.workerId);
    const unsub = onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setWorkerProfile({ ...data, workerId: snap.id, customId: data.workerId } as Worker);
      }
    }, (err) => {
      console.warn("Worker own snapshot failed", err);
    });
    return () => unsub();
  }, [activeWorker.workerId]);

  // In-app Notification Toasts
  const [toasts, setToasts] = useState<{ id: string; title: string; message: string; type?: 'info' | 'success' | 'alert' }[]>([]);

  const triggerNotification = (title: string, message: string, type: 'info' | 'success' | 'alert' = 'info') => {
    const id = `toast_${Date.now()}_${Math.random()}`;
    // Add to toasts list
    setToasts(prev => [...prev, { id, title, message, type }]);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 5000);

    // Browser HTML5 Desktop Notification
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body: message, icon: '/favicon.ico' });
      } catch (e) {
        console.warn("HTML5 desktop notification blocked inside sandbox iframe", e);
      }
    }
  };

  useEffect(() => {
    if ('Notification' in window) {
      Notification.requestPermission().catch(err => console.warn(err));
    }
  }, []);

  // Time entries & schedules for terminal and calendar
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  
  // Department desk & directives state
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [departmentFiles, setDepartmentFiles] = useState<DepartmentFile[]>([]);
  const [personalLogs, setPersonalLogs] = useState<PersonalLog[]>([]);

  // Ticking Clock state
  const [currentTime, setCurrentTime] = useState(new Date());

  // Input states
  const [punchNotes, setPunchNotes] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatAttachedFile, setChatAttachedFile] = useState<{ name: string; content: string; size: string } | null>(null);

  // Focus Timer States
  const [focusTimerSeconds, setFocusTimerSeconds] = useState(1500); // 25 minutes default
  const [focusPresetMinutes, setFocusPresetMinutes] = useState(25);
  const [focusIsActive, setFocusIsActive] = useState(false);
  const [focusCompletedCount, setFocusCompletedCount] = useState(0);

  // Profile Customization Local States
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(activeWorker.avatarUrl || '');
  const [profileStatusText, setProfileStatusText] = useState((activeWorker as any).statusMessage || 'Available for duty');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  // Sync state modifications if database shifts
  useEffect(() => {
    setProfileAvatarUrl(workerProfile.avatarUrl || '');
    setProfileStatusText((workerProfile as any).statusMessage || 'Available for duty');
  }, [workerProfile]);

  // Presets of cute developer avatar badges
  const AVATAR_PRESETS = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&fit=crop&q=80',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=100&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&fit=crop&q=80',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&fit=crop&q=80',
    'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=100&fit=crop&q=80'
  ];

  // Personal Logs input states
  const [newLogTitle, setNewLogTitle] = useState('');
  const [newLogContent, setNewLogContent] = useState('');
  const [editingLogId, setEditingLogId] = useState<string | null>(null);

  // DOM references
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);

  // Focus Timer ticking logic
  useEffect(() => {
    let intervalId: any = null;
    if (focusIsActive) {
      intervalId = setInterval(() => {
        setFocusTimerSeconds((prev) => {
          if (prev <= 1) {
            setFocusIsActive(false);
            setFocusCompletedCount((c) => c + 1);
            setWorkerSuccess('Deep focus interval completed successfully. Immense workplace progress registered!');
            triggerNotification('Focus Timer Completed!', 'Outstanding job! Your deep focus block has been successfully registered.', 'success');
            return focusPresetMinutes * 60;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [focusIsActive, focusPresetMinutes]);

  // Send notifications for Focus timer changes
  useEffect(() => {
    if (focusIsActive) {
      triggerNotification('Focus Timer Started', `Deep focus interval started for ${focusPresetMinutes} minutes. Stay productive!`, 'info');
    }
  }, [focusIsActive]);

  // Handle worker credentials update
  const handleSaveProfile = async () => {
    try {
      setWorkerError(null);
      setWorkerSuccess(null);
      
      const q = query(collection(db, 'workers'), where('workerId', '==', workerProfile.workerId));
      const qSnap = await getDocs(q);
      
      if (!qSnap.empty) {
        const docToUpdate = doc(db, 'workers', qSnap.docs[0].id);
        await updateDoc(docToUpdate, {
          avatarUrl: profileAvatarUrl,
          statusMessage: profileStatusText,
          updatedAt: new Date()
        }).catch(err => {
          handleFirestoreError(err, OperationType.UPDATE, `workers/${workerProfile.workerId}`);
          throw err;
        });
        
        setWorkerSuccess('Profile sync completed. New system credentials and avatar active.');
        setIsProfileModalOpen(false);
      } else {
        setWorkerError('Staff profile record not found.');
      }
    } catch (e) {
      setWorkerError('Credentials synchronization failure.');
    }
  };

  // Status banners
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [workerSuccess, setWorkerSuccess] = useState<string | null>(null);
  const [activeFileView, setActiveFileView] = useState<{ fileName: string; content: string; uploadedBy: string; fileSize: string } | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  // Simple Month Offset state for Calendar
  const [currentCalendarDate, setCurrentCalendarDate] = useState(new Date());

  // Timer Ticking seconds
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Sync all Firestore datasets for this authorized worker session
  useEffect(() => {
    const wId = workerProfile.workerId;
    const mId = workerProfile.managerId;
    const dept = workerProfile.department || 'Operations';

    // 1. Sync employee's own Time Entries
    const entriesRef = query(
      collection(db, 'time_entries'),
      where('workerId', '==', wId)
    );
    const unsubEntries = onSnapshot(entriesRef, (snap) => {
      const list = snap.docs.map(d => ({ ...d.data(), entryId: d.id } as TimeEntry));
      setTimeEntries(list);

      // check if worker is currently punched-in
      const active = list.find(e => e.status === 'active');
      setActiveEntry(active || null);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'worker_entries');
    });

    // 2. Sync schedules
    const schedRef = query(
      collection(db, 'schedules'),
      where('workerId', '==', wId)
    );
    const unsubSched = onSnapshot(schedRef, (snap) => {
      const list = snap.docs.map(d => ({ ...d.data(), scheduleId: d.id } as Schedule));
      setSchedules(list);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'worker_schedules');
    });

    // 3. Sync department Chat history
    const chatRef = query(
      collection(db, 'department_chats'),
      where('managerId', '==', mId),
      where('department', '==', dept)
    );
    const unsubChats = onSnapshot(chatRef, (snap) => {
      const msgs = snap.docs
        .map(d => ({ ...d.data(), messageId: d.id } as ChatMessage))
        .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0)); // oldest to newest
      setChats(msgs);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 120);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'worker_chats');
    });

    // 4. Sync department files published by manager
    const filesRef = query(
      collection(db, 'department_files'),
      where('managerId', '==', mId),
      where('department', '==', dept)
    );
    const unsubFiles = onSnapshot(filesRef, (snap) => {
      const list = snap.docs.map(d => ({ ...d.data(), fileId: d.id } as DepartmentFile));
      setDepartmentFiles(list);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'worker_files');
    });

    // 5. Sync assigned tasks (either to their workerId or to their department as a whole)
    // Querying without department restriction ensures tasks assigned specifically to individual workers can be viewed regardless of current department changes.
    const taskRef = query(
      collection(db, 'tasks'),
      where('managerId', '==', mId)
    );
    const unsubTasks = onSnapshot(taskRef, (snap) => {
      const list = snap.docs
        .map(d => ({ ...d.data(), taskId: d.id } as Task))
        .filter(t => t.workerId === wId || (workerProfile.customId && t.workerId === workerProfile.customId) || (!t.workerId && t.department === dept)); // filter for company-wide or this worker specifically
      setTasks(list);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'worker_tasks');
    });

    // 6. Sync personal private logs
    const logsRef = query(
      collection(db, 'personal_logs'),
      where('workerId', '==', wId)
    );
    const unsubLogs = onSnapshot(logsRef, (snap) => {
      const list = snap.docs
        .map(d => ({ ...d.data(), logId: d.id } as PersonalLog))
        .sort((a,b) => b.date.localeCompare(a.date)); // descending date
      setPersonalLogs(list);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'worker_personal_logs');
    });

    return () => {
      unsubEntries();
      unsubSched();
      unsubChats();
      unsubFiles();
      unsubTasks();
      unsubLogs();
    };
  }, [workerProfile.workerId, workerProfile.managerId, workerProfile.department]);

  // Real-time listener to trigger alert notifications when a new task is received
  const prevTaskIdsRef = useRef<Set<string>>(new Set());
  const isFirstTaskLoadRef = useRef(true);

  useEffect(() => {
    if (tasks.length > 0) {
      const currentIds = new Set(tasks.map(t => t.taskId));
      if (isFirstTaskLoadRef.current) {
        prevTaskIdsRef.current = currentIds;
        isFirstTaskLoadRef.current = false;
        return;
      }

      // Find any tasks whose IDs are not in our previous set
      const newlyAdded = tasks.filter(t => !prevTaskIdsRef.current.has(t.taskId));
      if (newlyAdded.length > 0) {
        newlyAdded.forEach(t => {
          triggerNotification(
            'New Task Directive Received',
            `A new operational procedure card: "${t.title}" was deployed for you. Due: ${t.dueDate}`,
            'info'
          );
        });
      }
      prevTaskIdsRef.current = currentIds;
    } else {
      isFirstTaskLoadRef.current = false;
    }
  }, [tasks]);

  // Handle Clock-In procedure
  const handleClockIn = async () => {
    setWorkerError(null);
    setWorkerSuccess(null);
    try {
      const entryId = `entry_${Date.now()}`;
      const payload: TimeEntry = {
        entryId,
        workerId: workerProfile.workerId,
        managerId: workerProfile.managerId,
        clockIn: new Date(),
        clockOut: null,
        notes: punchNotes.trim(),
        status: 'active',
        durationHours: null
      };

      await addDoc(collection(db, 'time_entries'), payload).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `time_entries/${entryId}`);
        throw err;
      });

      setWorkerSuccess('Punched In! Operational shift start synchronized.');
      setPunchNotes('');
      triggerNotification('Shift Timer Started', 'You have successfully punched in. Your active work duration timer has been initialized!', 'success');
    } catch (err) {
      setWorkerError('Punch-In failed. Access denied.');
    }
  };

  // Handle Clock-Out procedure
  const handleClockOut = async () => {
    if (!activeEntry) return;
    setWorkerError(null);
    setWorkerSuccess(null);

    try {
      const startSecs = activeEntry.clockIn?.seconds || (new Date(activeEntry.clockIn).getTime() / 1000);
      const endSecs = Date.now() / 1000;
      const hours = Number(((endSecs - startSecs) / 3600).toFixed(2));

      // Direct document reference update bypasses query filtering checks
      const docToUpdate = doc(db, 'time_entries', activeEntry.entryId);
      await updateDoc(docToUpdate, {
        clockOut: new Date(),
        status: 'completed',
        durationHours: hours,
        notes: punchNotes.trim() ? `${activeEntry.notes} | Out: ${punchNotes.trim()}` : activeEntry.notes
      }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `time_entries/${activeEntry.entryId}`);
        throw err;
      });

      setWorkerSuccess(`Shift completed! Logged ${hours} hours successfully.`);
      setPunchNotes('');
    } catch (err) {
      setWorkerError('Punch-Out compilation failed.');
    }
  };

  // Send message in department chat
  const handleSendWorkerChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() && !chatAttachedFile) return;

    setWorkerError(null);
    try {
      const messageId = `wchat_${Date.now()}`;
      const payload: ChatMessage = {
        messageId,
        managerId: activeWorker.managerId,
        department: activeWorker.department || 'Operations',
        senderId: activeWorker.workerId,
        senderName: activeWorker.name,
        senderRole: activeWorker.role,
        content: chatInput.trim() || `Uploaded a document: ${chatAttachedFile?.name}`,
        createdAt: new Date(),
        fileAttached: !!chatAttachedFile,
        fileName: chatAttachedFile?.name || '',
        fileContent: chatAttachedFile?.content || '',
        fileSize: chatAttachedFile?.size || '',
        fileType: (chatAttachedFile as any)?.fileType || 'text'
      };

      await addDoc(collection(db, 'department_chats'), payload).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `department_chats/${messageId}`);
        throw err;
      });

      setChatInput('');
      setChatAttachedFile(null);
    } catch (err) {
      setWorkerError('Message post failed.');
    }
  };

  // Chat file upload reader helper
  const handleChatFileAttached = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 800 * 1024) {
      setWorkerError('Attached file exceeds database size budget of 800 KB. Please upload smaller documents.');
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const fileType = ext === 'txt' || ext === 'md' ? 'text' :
                     ['xlsx', 'xls', 'csv'].includes(ext) ? 'sheet' :
                     ['pptx', 'ppt'].includes(ext) ? 'slides' : 'doc';

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setChatAttachedFile({
        name: file.name,
        size: file.size < 1024 ? `${file.size} B` : `${Math.round(file.size / 1024)} KB`,
        content: content || '',
        ...({ fileType } as any)
      });
    };
    reader.readAsDataURL(file);
  };

  // Worker inline task status change update
  const handleToggleTaskStatus = async (taskId: string, currentStatus: 'pending' | 'in_progress' | 'completed') => {
    setWorkerError(null);
    setWorkerSuccess(null);

    const nextStatus = currentStatus === 'pending' ? 'in_progress' : currentStatus === 'in_progress' ? 'completed' : 'pending';
    try {
      // taskId is actually the exact doc ID because list mapping sets taskId: d.id
      const docToUpdate = doc(db, 'tasks', taskId);
      await updateDoc(docToUpdate, {
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? new Date() : null
      }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
        throw err;
      });
      setWorkerSuccess(`Task status configured to: ${nextStatus.toUpperCase()}`);
    } catch (err) {
      setWorkerError('Status change request denied.');
    }
  };

  // Handle Personal Logs Actions (Create / Update / Delete)
  const handleSavePersonalLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogTitle.trim() || !newLogContent.trim()) {
      setWorkerError('Personal logs require a distinctive title and procedural content.');
      return;
    }

    setWorkerError(null);
    setWorkerSuccess(null);

    try {
      const todayString = new Date().toISOString().split('T')[0];

      if (editingLogId) {
        // editingLogId is actually the direct doc ID
        const docToUpdate = doc(db, 'personal_logs', editingLogId);
        await updateDoc(docToUpdate, {
          title: newLogTitle.trim(),
          content: newLogContent.trim(),
          date: todayString
        }).catch(err => {
          handleFirestoreError(err, OperationType.UPDATE, `personal_logs/${editingLogId}`);
          throw err;
        });
        setWorkerSuccess('Journal record modified successfully!');
      } else {
        const logId = `log_${Date.now()}`;
        const payload: PersonalLog = {
          logId,
          workerId: activeWorker.workerId,
          managerId: activeWorker.managerId,
          title: newLogTitle.trim(),
          content: newLogContent.trim(),
          date: todayString,
          createdAt: new Date()
        };

        await addDoc(collection(db, 'personal_logs'), payload).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, `personal_logs/${logId}`);
          throw err;
        });
        setWorkerSuccess('Created new log journal entry!');
      }

      setNewLogTitle('');
      setNewLogContent('');
      setEditingLogId(null);
    } catch (err) {
      setWorkerError('Journal database write failed.');
    }
  };

  const handleDeletePersonalLog = async (id: string) => {
    if (!window.confirm('Erase this log record forever?')) return;
    setWorkerError(null);
    setWorkerSuccess(null);

    try {
      // id is actually the direct doc ID because list mapping sets logId: d.id
      await deleteDoc(doc(db, 'personal_logs', id)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `personal_logs/${id}`);
        throw err;
      });
      setWorkerSuccess('Journal record erased.');
    } catch (err) {
      setWorkerError('Journal item deletion failed.');
    }
  };

  const handleEditLogTrigger = (log: PersonalLog) => {
    setNewLogTitle(log.title);
    setNewLogContent(log.content);
    setEditingLogId(log.logId);
  };

  // MONTH NAVIGATION Helper
  const handlePrevMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentCalendarDate(new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 1));
  };

  // Generate monthly calendar blocks array
  const generateMonthGridData = () => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();

    // First day of current month
    const firstDayIndex = new Date(year, month, 1).getDay(); // Sunday=0, Monday=1, ...
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const calendarCells: { dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

    // Prior Month trailing cells
    const prevMonthDays = new Date(year, month, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const mStr = String(month === 0 ? 12 : month).padStart(2, '0');
      const yStr = month === 0 ? year - 1 : year;
      calendarCells.push({
        dateStr: `${yStr}-${mStr}-${String(d).padStart(2, '0')}`,
        dayNum: d,
        isCurrentMonth: false
      });
    }

    // Active Month cells
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      calendarCells.push({
        dateStr: `${year}-${mStr}-${String(d).padStart(2, '0')}`,
        dayNum: d,
        isCurrentMonth: true
      });
    }

    // Post Month placeholder cells to complete a 7-col layout
    const totalFilled = calendarCells.length;
    const remaining = totalFilled % 7 === 0 ? 0 : 7 - (totalFilled % 7);
    for (let d = 1; d <= remaining; d++) {
      const mStr = String(month === 11 ? 1 : month + 2).padStart(2, '0');
      const yStr = month === 11 ? year + 1 : year;
      calendarCells.push({
        dateStr: `${yStr}-${mStr}-${String(d).padStart(2, '0')}`,
        dayNum: d,
        isCurrentMonth: false
      });
    }

    return calendarCells;
  };

  // Format Date helpers
  const formatTime = (ts: any) => {
    if (!ts) return '--:--';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (ts: any) => {
    if (!ts) return '';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const handleDeleteFile = async (id: string, name: string) => {
    if (!window.confirm(`Purge file "${name}" from this department repository?`)) return;
    try {
      setWorkerError(null);
      setWorkerSuccess(null);
      // id is actually the direct doc ID because fileId: d.id mapping
      await deleteDoc(doc(db, 'department_files', id)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `department_files/${id}`);
        throw err;
      });
      setWorkerSuccess(`Successfully purged file document "${name}"`);
    } catch (err) {
      setWorkerError('File purge failed.');
    }
  };

  const handleDeleteFileDirectly = async (id: string, name: string) => {
    try {
      setWorkerError(null);
      setWorkerSuccess(null);
      await deleteDoc(doc(db, 'department_files', id)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `department_files/${id}`);
        throw err;
      });
      setWorkerSuccess(`Successfully purged file document "${name}"`);
    } catch (err) {
      setWorkerError('File purge failed.');
    }
  };

  const handleDownloadFile = (fileName: string, content: string) => {
    try {
      if (!content) return;
      const link = document.createElement('a');
      link.href = content;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setWorkerSuccess(`Successfully triggered download of document "${fileName}"!`);
    } catch (e) {
      setWorkerError('Could not download file source.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950 pb-20 md:pb-0">
      
      {/* GLOW BAR */}
      <div className="h-1 bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-500 shrink-0"></div>

      {/* HEADER BAR */}
      <header className="bg-slate-900/60 border-b border-white/5 backdrop-blur-md px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            title="Update workspace profile avatar"
            onClick={() => setIsProfileModalOpen(true)}
            className="group relative w-12 h-12 rounded-full overflow-hidden flex items-center justify-center font-display font-bold text-slate-950 shrink-0 shadow-lg shadow-cyan-500/10 cursor-pointer transition hover:scale-105 active:scale-95 border-2 border-cyan-500/35"
          >
            {profileAvatarUrl ? (
              <img src={profileAvatarUrl} alt="Preset Avatar" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-tr from-cyan-400 to-sky-400 flex items-center justify-center text-sm font-bold text-slate-900">
                {workerProfile.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-[8px] font-mono text-cyan-450 uppercase font-bold tracking-wider">
              Edit
            </div>
          </button>
          <div>
            <h1 className="text-md font-display font-medium text-white flex items-center gap-2">
              <span>{workerProfile.name}</span>
              <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800/20 px-2.5 py-0.5 rounded-full font-mono uppercase tracking-widest">
                {workerProfile.department || 'Operations'}
              </span>
              {workerProfile.isDepartmentHead && (
                <span className="text-[9px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-mono font-bold uppercase tracking-wider">
                  Head
                </span>
              )}
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs text-slate-400 font-mono">{workerProfile.role}</span>
              <span className="w-1 h-1 rounded-full bg-slate-705"></span>
              <span className="text-[10px] text-cyan-500 font-sans italic hover:underline cursor-pointer" onClick={() => setIsProfileModalOpen(true)}>
                "{profileStatusText}"
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden md:block">
            <span className="text-[10px] font-mono uppercase text-slate-500 block">Workspace UTC Time</span>
            <span className="font-mono text-cyan-400 text-sm font-semibold">
              {currentTime.toLocaleTimeString()}
            </span>
          </div>
        </div>
      </header>

      {/* DESKTOP NAV BAR (Under Header) */}
      <div className="hidden md:block bg-slate-900/80 border-b border-white/5 shrink-0 sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 py-3 flex items-center justify-between">
          <nav className="flex items-center gap-1.5 animate-fade-in">
            {[
              { id: 'terminal', label: 'Terminal', icon: Clock },
              { id: 'calendar', label: 'Schedule', icon: Calendar },
              { id: 'desk', label: 'Desk', icon: MessageSquare },
              { id: 'directives', label: 'Tasks', icon: Briefcase },
              { id: 'logs', label: 'Journals', icon: BookOpen },
            ].map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setWorkerError(null); setWorkerSuccess(null); }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono font-medium uppercase tracking-wider transition-all duration-150 cursor-pointer ${
                    isActive 
                      ? 'text-cyan-400 bg-cyan-505/10 bg-cyan-400/10 border border-cyan-550/20' 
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
            STATION ID: <span className="text-cyan-400 font-bold">{workerProfile.username.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* WORKER DASHBOARD CONTAINER */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-28 md:pb-12">
        
        {/* FEEDBACK BANNERS */}
        {workerError && (
          <div className="p-4 bg-red-950/45 border border-red-800/50 rounded-2xl text-xs text-red-200 flex items-start gap-2.5 max-w-xl animate-fade-in">
            <AlertCircle className="w-4.5 h-4.5 text-red-400 shrink-0 mt-0.5" />
            <span>{workerError}</span>
          </div>
        )}
        {workerSuccess && (
          <div className="p-4 bg-cyan-950/45 border border-cyan-800/50 rounded-2xl text-xs text-cyan-300 flex items-start gap-2.5 max-w-xl animate-fade-in">
            <CheckCircle2 className="w-4.5 h-4.5 text-cyan-450 shrink-0 mt-0.5" />
            <span>{workerSuccess}</span>
          </div>
        )}

        {/* WORKER VIEW AREA */}
        <div>
          
          {/* TAB 1: CLOCK TERMINAL */}
          {activeTab === 'terminal' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start animate-fade-in-up">
              
              {/* Core punching control */}
              <div className="md:col-span-2 glass-panel p-8 rounded-3xl border border-white/5 space-y-6 flex flex-col justify-between">
                <div>
                  <h2 className="text-xl font-display font-medium text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-450 animate-pulse"></span>
                    Interactive Timecard Handshake
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Log check-ins or complete ongoing working segments. Your timestamps are immutably signed by the workspace core.
                  </p>
                </div>

                {/* BIG DIGITAL TIME INDICATOR */}
                <div className="py-8 text-center bg-slate-950/60 border border-slate-900 rounded-2xl flex flex-col items-center justify-center relative overflow-hidden">
                  <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest block mb-1">
                    Coordinated Universal Time Segment
                  </span>
                  <div className="text-4xl font-mono font-bold text-white tracking-widest">{currentTime.toLocaleTimeString()}</div>
                  <div className="text-[11px] text-slate-500 mt-2 font-mono">
                    {currentTime.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  </div>

                  {/* ACTIVE SHIFT SUMMARY FLUID BOX */}
                  {activeEntry ? (
                    <div className="mt-4 px-4 py-2 bg-cyan-950/20 text-cyan-400 border border-cyan-800/30 rounded-xl text-xs font-mono animate-pulse">
                      Currently Clocked In since {formatTime(activeEntry.clockIn)}
                    </div>
                  ) : (
                    <div className="mt-4 px-4 py-2 bg-slate-900 text-slate-500 rounded-xl text-xs font-mono">
                      Status: Off-Duty
                    </div>
                  )}
                </div>

                {/* PUNCH COMMENT BLOCK */}
                <div className="space-y-2">
                  <label className="block text-[10px] uppercase font-mono tracking-widest text-slate-400">
                    Handshake memo / notes
                  </label>
                  <input
                    id="worker-punch-notes"
                    type="text"
                    maxLength={140}
                    placeholder="Enter short duty notes or shift handovers..."
                    value={punchNotes}
                    onChange={(e) => setPunchNotes(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-cyan-500 transition"
                  />
                </div>

                {/* BIG CALL TO ACTION TRIGGER */}
                <div className="pt-4">
                  {activeEntry ? (
                    <button
                      id="btn-worker-clock-out"
                      onClick={handleClockOut}
                      className="w-full py-4.5 bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white font-mono uppercase tracking-wider font-bold rounded-2xl transition shadow-lg shadow-red-950/30 text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Clock className="w-5 h-5 shrink-0" />
                      <span>Execute Clock-Out Punch</span>
                    </button>
                  ) : (
                    <button
                      id="btn-worker-clock-in"
                      onClick={handleClockIn}
                      className="w-full py-4.5 bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-mono uppercase tracking-wider font-bold rounded-2xl transition shadow-lg shadow-cyan-950/20 text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Clock className="w-5 h-5 shrink-0" />
                      <span>Execute Clock-In Punch</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Today's shift schedule reference info widget */}
              <div className="glass-panel p-6 rounded-3xl border border-white/5 space-y-4">
                <div className="border-b border-slate-800 pb-2">
                  <h3 className="font-display font-medium text-xs text-cyan-400 uppercase tracking-widest">Shift Directives</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5 font-mono">Today's schedule roster assignments</p>
                </div>

                {schedules.filter(s => s.date === new Date().toISOString().split('T')[0]).length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center">
                    No schedules assigned for today. Contact your department head for duty rosters.
                  </p>
                ) : (
                  schedules
                    .filter(s => s.date === new Date().toISOString().split('T')[0])
                    .map((sched) => (
                      <div key={sched.scheduleId} className="p-3 bg-slate-950/80 border border-slate-900 rounded-xl space-y-1.5 font-mono text-[11px]">
                        <div className="flex justify-between items-center text-cyan-400">
                          <span className="font-bold">Active Hours</span>
                          <span>{sched.startTime} - {sched.endTime}</span>
                        </div>
                        {sched.notes && <p className="text-slate-400 font-sans italic mt-1">{sched.notes}</p>}
                      </div>
                    ))
                )}

                {/* Historical recent shift hours overview */}
                <div className="border-t border-slate-800 pt-3 mt-4 space-y-3">
                  <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Recent Activity Logs</h4>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {timeEntries.length === 0 ? (
                      <p className="text-[10px] text-slate-600 italic">No historical shift logs synced.</p>
                    ) : (
                      [...timeEntries]
                        .sort((a,b) => (b.clockIn?.seconds || 0) - (a.clockIn?.seconds || 0))
                        .slice(0, 4)
                        .map((ent) => (
                        <div key={ent.entryId} className="p-2.5 bg-slate-900/40 border border-slate-850 rounded-xl flex justify-between items-center text-[10px] font-mono">
                          <div>
                            <div className="text-slate-300">{formatDate(ent.clockIn)}</div>
                            <div className="text-slate-500 text-[9px]">{formatTime(ent.clockIn)} - {ent.clockOut ? formatTime(ent.clockOut) : 'Duty in progress'}</div>
                          </div>
                          <span className="text-cyan-400 font-bold">{ent.durationHours !== null ? `${ent.durationHours} hrs` : 'Active'}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

              {/* DEEP FOCUS CHAMBER TIMER WIDGET */}
              <div className="glass-panel p-6 rounded-3xl border border-white/5 space-y-4">
                <div className="border-b border-slate-800 pb-2">
                  <h3 className="font-display font-medium text-xs text-cyan-400 uppercase tracking-widest">Deep Focus Chamber</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5 font-mono">Cybernetic developer flow intervals</p>
                </div>

                <div className="flex flex-col items-center justify-center py-4 space-y-3 bg-slate-950/40 rounded-2xl relative overflow-hidden border border-slate-900">
                  <div className={`text-4xl font-mono font-bold tracking-widest transition-all ${focusIsActive ? 'text-cyan-400 animate-pulse' : 'text-slate-400'}`}>
                    {(() => {
                      const mins = Math.floor(focusTimerSeconds / 60);
                      const secs = focusTimerSeconds % 60;
                      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
                    })()}
                  </div>
                  
                  {/* Preset Buttons */}
                  <div className="flex gap-1.5 justify-center">
                    {[15, 25, 50].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setFocusPresetMinutes(mins);
                          setFocusTimerSeconds(mins * 60);
                          setFocusIsActive(false);
                        }}
                        className={`px-2 py-1 rounded text-[9px] font-mono leading-none border transition cursor-pointer ${
                          focusPresetMinutes === mins 
                            ? 'bg-cyan-500/10 border-cyan-400 text-cyan-300' 
                            : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-white'
                        }`}
                      >
                        {mins}M
                      </button>
                    ))}
                  </div>

                  {/* Play & Pause Action buttons */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setFocusIsActive(!focusIsActive)}
                      className={`px-4 py-1.5 rounded-xl text-[10px] font-mono uppercase tracking-wider font-bold transition cursor-pointer ${
                        focusIsActive 
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400' 
                          : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                      }`}
                    >
                      {focusIsActive ? 'Pause' : 'Start Flow'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusIsActive(false);
                        setFocusTimerSeconds(focusPresetMinutes * 60);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white text-[10px] font-mono uppercase tracking-wider cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  {focusCompletedCount > 0 && (
                    <div className="text-[9px] text-cyan-400 font-mono animate-bounce mt-1">
                      ✓ {focusCompletedCount} focus periods active today!
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: SHIFT CALENDAR */}
          {activeTab === 'calendar' && (
            <div className="glass-panel p-6 rounded-3xl border border-white/5 space-y-6 animate-fade-in-up">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-lg font-display font-medium text-white">Your Duty Calendar</h2>
                  <p className="text-xs text-slate-400">Monthly breakdown of historical punches and future schedule slots.</p>
                </div>

                <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 p-1 rounded-xl">
                  <button
                    onClick={handlePrevMonth}
                    className="p-1.5 hover:bg-slate-800 hover:text-cyan-400 rounded-lg transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono font-bold text-white uppercase px-3">
                    {currentCalendarDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    onClick={handleNextMonth}
                    className="p-1.5 hover:bg-slate-800 hover:text-cyan-400 rounded-lg transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Calendar grid layout headings */}
              <div className="grid grid-cols-7 gap-2 text-center text-[10px] font-mono uppercase text-slate-500 tracking-wider">
                <span>Sun</span>
                <span>Mon</span>
                <span>Tue</span>
                <span>Wed</span>
                <span>Thu</span>
                <span>Fri</span>
                <span>Sat</span>
              </div>

              {/* 7-column calendar cells grid mapping */}
              <div className="grid grid-cols-7 gap-2 sm:gap-3">
                {generateMonthGridData().map((cell, idx) => {
                  // Find schedule for this day
                  const daySched = schedules.find(s => s.date === cell.dateStr);
                  // Find completed punch hours for this day
                  // cell dateStr matches ISO format (YYYY-MM-DD), let's compare
                  const dayEntry = timeEntries.find(e => {
                    if (!e.clockIn) return false;
                    const date = e.clockIn.toDate ? e.clockIn.toDate() : new Date(e.clockIn);
                    return date.toISOString().split('T')[0] === cell.dateStr;
                  });

                  // Find tasks for this day
                  const dayTasks = tasks.filter(t => t.dueDate === cell.dateStr);

                  const today = new Date();
                  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                  const isToday = cell.dateStr === todayStr;

                  return (
                    <div
                      key={idx}
                      className={`min-h-[75px] sm:min-h-[105px] p-2.5 bg-slate-950/65 border rounded-2xl flex flex-col justify-between transition-all duration-200 transform hover:scale-[1.02] ${
                        isToday 
                        ? 'bg-cyan-950/20 border-cyan-500/50 text-cyan-205 shadow-[0_0_12px_rgba(6,182,212,0.15)]' 
                        : cell.isCurrentMonth 
                        ? 'border-slate-850 text-slate-200' 
                        : 'border-slate-900/60 text-slate-600 opacity-50'
                      }`}
                    >
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${isToday ? 'bg-cyan-500/20 text-cyan-300 font-extrabold w-fit' : 'text-slate-450'}`}>{cell.dayNum}</span>

                      {/* Map info highlights inside cells */}
                      <div className="space-y-1 mt-2">
                        {daySched && (
                          <div className="text-[8px] sm:text-[9px] px-1.5 py-0.5 bg-violet-500/10 text-violet-350 border border-violet-550/20 rounded-md font-mono font-medium truncate" title={`Assigned Shift: ${daySched.startTime}-${daySched.endTime}`}>
                            Slot: {daySched.startTime}
                          </div>
                        )}
                        {dayEntry && (
                          <div className="text-[8px] sm:text-[9px] px-1.5 py-0.5 bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 rounded-md font-mono font-medium truncate" title={`Logged Shift: ${dayEntry.durationHours || 'Active'} hrs`}>
                            Logged: {dayEntry.durationHours || 'Active'}
                          </div>
                        )}
                        {dayTasks.map(t => (
                          <div 
                            key={t.taskId} 
                            className={`text-[8px] sm:text-[9px] px-1.5 py-0.5 rounded-md font-mono font-medium truncate border ${
                              t.status === 'completed' 
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 line-through' 
                                : t.status === 'in_progress' 
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' 
                                : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                            }`}
                            title={`Task Directives: ${t.title} (${t.status.toUpperCase()})`}
                          >
                            Task: {t.title}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Legend and explanation guide info box */}
              <div className="flex flex-wrap gap-4 text-[10px] font-mono text-slate-500 border-t border-slate-900 pt-4">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-violet-950/50 border border-violet-800/40"></span>
                  <span>Future Assigned Slots</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-cyan-950/50 border border-cyan-800/30"></span>
                  <span>Completed Shift Punches</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-cyan-500/10 border border-cyan-500/25"></span>
                  <span>Direct Tasks/Directives</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DEPARTMENT DESK & CHAT COMMUNICATOR */}
          {activeTab === 'desk' && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
              
              {/* Main chat log stream frame */}
              <div className="lg:col-span-3 glass-panel p-4 rounded-3xl border border-white/5 flex flex-col h-[520px]">
                <div className="flex justify-between items-center pb-2.5 border-b border-slate-850 mb-4 shrink-0">
                  <span className="text-xs font-mono text-cyan-400 uppercase tracking-widest">
                    {activeWorker.department || 'Operations'} Stream Channel
                  </span>
                  <span className="text-[10px] text-slate-500">{chats.length} logs synced</span>
                </div>

                {/* Chat items list thread rendering */}
                <div className="flex-1 overflow-y-auto space-y-3.5 pr-2 pb-4 scrollbar-thin">
                  {chats.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs py-10">
                      <MessageSquare className="w-8 h-8 text-slate-700 mb-2" />
                      <p>Secure communications channel is live.</p>
                      <p className="text-[10px] mt-1 text-slate-600">Post a handshake inquiry for the Department Head.</p>
                    </div>
                  ) : (
                    chats.map((chat) => (
                      <div
                        key={chat.messageId}
                        className={`flex flex-col ${chat.senderId === activeWorker.workerId ? 'items-end' : 'items-start'}`}
                      >
                        <div className={`max-w-[75%] p-3.5 rounded-2xl border ${chat.senderId === activeWorker.workerId ? 'bg-cyan-950/20 text-cyan-50 border-cyan-800/40 rounded-tr-none' : 'bg-slate-900 border-slate-800 rounded-tl-none'}`}>
                          
                          <div className="flex justify-between items-center gap-6 mb-1">
                            <span className={`text-[10px] font-mono font-bold ${chat.senderId === activeWorker.workerId ? 'text-cyan-400' : 'text-violet-400'}`}>
                              {chat.senderName} ({chat.senderRole})
                            </span>
                            <span className="text-[9px] text-slate-500 font-mono">
                              {formatTime(chat.createdAt)}
                            </span>
                          </div>

                          <p className="text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">{chat.content}</p>

                          {/* Attaching document view triggers */}
                          {chat.fileAttached && (
                            <div className="mt-2.5 p-2 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between gap-2 overflow-hidden">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <FileText className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-[10px] text-slate-200 truncate font-mono" title={chat.fileName}>
                                    {chat.fileName}
                                  </p>
                                  <p className="text-[9px] text-slate-500 font-mono">{chat.fileSize}</p>
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  setActiveFileView({
                                    fileName: chat.fileName || 'Doc.txt',
                                    content: chat.fileContent || '',
                                    uploadedBy: chat.senderName,
                                    fileSize: chat.fileSize || '0 B'
                                  });
                                }}
                                className="text-[9px] font-mono uppercase bg-cyan-905 bg-cyan-900/30 text-cyan-300 hover:text-white px-2 py-1 rounded border border-cyan-800/30 font-semibold cursor-pointer"
                              >
                                View File
                              </button>
                            </div>
                          )}

                        </div>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef}></div>
                </div>

                {/* Send messaging fields */}
                <form onSubmit={handleSendWorkerChat} className="border-t border-slate-850 pt-3 shrink-0">
                  {chatAttachedFile && (
                    <div className="mb-2 p-2 bg-cyan-950/25 border border-cyan-900/50 rounded-xl flex items-center justify-between z-10">
                      <div className="flex items-center gap-2">
                        <Paperclip className="w-3.5 h-3.5 text-cyan-450" />
                        <span className="text-[11px] text-slate-300 font-mono truncate max-w-[200px]">
                          Attached local: {chatAttachedFile.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setChatAttachedFile(null)}
                        className="text-[10px] text-red-400 font-semibold"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => chatFileRef.current?.click()}
                      className="p-3 bg-slate-900 border border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-cyan-400 rounded-xl transition"
                      title="Attach documents to channel"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>
                    <input
                      type="file"
                      ref={chatFileRef}
                      onChange={handleChatFileAttached}
                      accept=".txt,.md,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx"
                      className="hidden"
                    />

                    <input
                      id="worker-chat-field"
                      type="text"
                      placeholder="Write message to department head workspace..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-cyan-500 transition"
                    />
                    <button
                      id="btn-worker-send-chat"
                      type="submit"
                      className="p-3 bg-cyan-500 hover:bg-cyan-450 text-slate-950 rounded-xl font-bold cursor-pointer"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                </form>
              </div>

              {/* Shared Repository Sidebar for documentation download files */}
              <div className="glass-panel p-4 rounded-3xl border border-white/5 space-y-4">
                <div className="border-b border-slate-800 pb-2">
                  <h3 className="font-display font-medium text-xs text-white uppercase tracking-wider">Guidelines Repository</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5 font-mono">Documentation uploaded specifically by the Department Head</p>
                </div>

                {departmentFiles.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic py-4">No task guideline files uploaded by manager yet.</p>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                    {departmentFiles.map((file) => (
                      <div
                        key={file.fileId}
                        className="p-2.5 bg-slate-950/60 border border-slate-900 rounded-xl flex items-center justify-between gap-2 hover:border-cyan-500/20 transition group"
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-slate-200 font-semibold truncate font-mono" title={file.fileName}>{file.fileName}</p>
                          <span className="text-[9px] font-mono text-slate-500 block mt-0.5">{file.fileSize} • {formatDate(file.createdAt)}</span>
                        </div>

                        <div className="flex gap-1.5 shrink-0 items-center">
                          {deletingFileId === file.fileId ? (
                            <div className="flex items-center gap-1 bg-red-950/40 border border-red-900/40 p-1.5 rounded-lg">
                              <span className="text-[9px] text-red-200 font-mono font-bold px-1 select-none">Purge?</span>
                              <button
                                onClick={() => {
                                  setDeletingFileId(null);
                                  handleDeleteFileDirectly(file.fileId, file.fileName);
                                }}
                                className="text-[9px] font-bold text-red-400 hover:text-red-300 px-1.5 py-0.5 bg-red-900/30 rounded cursor-pointer"
                              >
                                Yes
                              </button>
                              <button
                                onClick={() => setDeletingFileId(null)}
                                className="text-[9px] font-bold text-slate-400 hover:text-white px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => {
                                  setActiveFileView({
                                    fileName: file.fileName,
                                    content: file.content,
                                    uploadedBy: 'Manager',
                                    fileSize: file.fileSize
                                  });
                                }}
                                className="p-1.5 bg-slate-900 border border-slate-850 text-slate-400 hover:text-cyan-400 rounded-lg cursor-pointer"
                                title="Read File"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeletingFileId(file.fileId)}
                                className="p-1.5 bg-slate-900 border border-slate-850 text-slate-400 hover:text-red-400 rounded-lg cursor-pointer"
                                title="Purge Document"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          )}

          {/* TAB 4: ASSIGNED TASKS */}
          {activeTab === 'directives' && (
            <div className="glass-panel p-6 rounded-3xl border border-white/5 space-y-6 animate-fade-in-up">
              <div>
                <h2 className="text-lg font-display font-medium text-white flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-violet-500 rounded-full"></span>
                  Operational Directives Board
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Procedural tasks assigned to you or your workspace department.</p>
              </div>

              {tasks.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs italic">
                  No pending tasks or guidelines registered. Active slots will sync instantly.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {tasks.map((task) => (
                    <div
                      key={task.taskId}
                      className="p-5 bg-slate-900/30 border border-slate-850 hover:border-cyan-850 rounded-2xl transition flex flex-col justify-between h-48"
                    >
                      <div className="space-y-2">
                        <div className="flex justify-between items-start gap-4">
                          <span className="text-xs font-semibold text-white truncate break-all">{task.title}</span>
                          <button
                            onClick={() => handleToggleTaskStatus(task.taskId, task.status)}
                            className={`px-2.5 py-1 text-[9px] font-mono uppercase rounded border transition ${task.status === 'completed' ? 'bg-emerald-950/30 text-emerald-400 border-emerald-800/20' : task.status === 'in_progress' ? 'bg-amber-950/30 text-amber-400 border-amber-800/20' : 'bg-slate-950/60 text-slate-400 border-slate-800'}`}
                          >
                            {task.status}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-400 line-clamp-3 leading-relaxed font-sans whitespace-pre-wrap">{task.description}</p>
                      </div>

                      <div className="border-t border-slate-850 pt-2.5 mt-4 flex justify-between items-center text-[10px] text-slate-500 font-mono">
                        <span>Due: <strong className="text-red-400">{task.dueDate}</strong></span>
                        <button
                          onClick={() => handleToggleTaskStatus(task.taskId, task.status)}
                          className="text-[9px] uppercase font-mono tracking-wider font-semibold bg-cyan-500 text-slate-950 px-2 py-1 rounded"
                        >
                          Cycle status
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PERSONAL LOGS WORKSPACE */}
          {activeTab === 'logs' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start animate-fade-in-up">
              
              {/* Write log card form */}
              <div className="glass-panel p-6 rounded-3xl border border-white/5 space-y-5">
                <div>
                  <h3 className="text-sm font-display font-medium text-white">
                    {editingLogId ? 'Modify Journal Record' : 'Record Workplace Journal'}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Track secure private references, reflect logs, or map status notes.</p>
                </div>

                <form onSubmit={handleSavePersonalLog} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                      Log Header / Title
                    </label>
                    <input
                      id="personal-log-title"
                      type="text"
                      placeholder="e.g. Completed phase 2 checklist"
                      value={newLogTitle}
                      onChange={(e) => setNewLogTitle(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                      Journal Notes
                    </label>
                    <textarea
                      id="personal-log-content"
                      placeholder="Write your logs or operational issues faced..."
                      value={newLogContent}
                      onChange={(e) => setNewLogContent(e.target.value)}
                      className="w-full h-36 bg-slate-950 border border-slate-850 focus:border-cyan-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none transition resize-none font-sans"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      id="btn-personal-log-submit"
                      type="submit"
                      className="flex-1 bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 uppercase tracking-wider font-mono cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{editingLogId ? 'Save Changes' : 'Commit Log'}</span>
                    </button>

                    {editingLogId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLogId(null);
                          setNewLogTitle('');
                          setNewLogContent('');
                        }}
                        className="px-3 bg-slate-900 border border-slate-800 text-slate-400 rounded-xl text-xs"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* History journal records list table */}
              <div className="lg:col-span-2 glass-panel p-6 rounded-3xl border border-white/5 space-y-4">
                <div className="border-b border-slate-800 pb-2 flex justify-between items-center">
                  <h3 className="font-display font-medium text-white text-xs uppercase tracking-wider">Historical Personal Journal ({personalLogs.length})</h3>
                  <span className="text-[9px] text-slate-400 font-mono italic">Strict client session isolation</span>
                </div>

                {personalLogs.length === 0 ? (
                  <div className="text-center py-20 text-slate-500 text-xs italic">
                    Your workspace journal is empty. Log daily status comments or checklists to keep private logs.
                  </div>
                ) : (
                  <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                    {personalLogs.map((log) => (
                      <div
                        key={log.logId}
                        className="p-4 bg-slate-900/25 border border-slate-850 hover:border-cyan-800/10 rounded-2xl transition"
                      >
                        <div className="flex justify-between items-start gap-4 mb-2">
                          <div>
                            <span className="text-sm font-semibold text-white block">{log.title}</span>
                            <span className="text-[9px] font-mono text-slate-500">{log.date}</span>
                          </div>

                          <div className="flex gap-1">
                            <button
                              onClick={() => handleEditLogTrigger(log)}
                              className="p-1 text-slate-400 hover:text-cyan-400 transition"
                              title="Edit Journal"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeletePersonalLog(log.logId)}
                              className="p-1 text-slate-500 hover:text-red-400 transition"
                              title="Erase Log"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-slate-300 font-sans leading-relaxed whitespace-pre-wrap">{log.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          )}

        </div>
      </main>

      {/* STICKY BOTTOM SECURE LOGOUT */}
      <div className="mt-12 pt-6 border-t border-slate-900 flex justify-center pb-8 shrink-0">
        <button
          id="btn-worker-logout-bottom"
          onClick={onLogout}
          className="bg-red-500/10 hover:bg-red-500 border border-red-500/30 text-red-500 hover:text-slate-950 px-8 py-3.5 rounded-2xl transition flex items-center gap-2 text-xs uppercase tracking-wider font-mono font-bold shadow-xl cursor-pointer"
        >
          <LogOut className="w-4.5 h-4.5" />
          <span>Exit Secure Worker Workspace</span>
        </button>
      </div>

      {/* PROFILE SETTINGS OVERLAY MODAL */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in animate-duration-150">
          <div className="w-full max-w-md bg-slate-950 border border-slate-800 rounded-3xl p-6 relative overflow-hidden space-y-5">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-400 via-sky-450 to-indigo-500"></div>

            <div className="flex justify-between items-center pb-3 border-b border-slate-900">
              <h3 className="font-display font-medium text-white text-sm flex items-center gap-2">
                <User className="w-4 h-4 text-cyan-400" />
                <span>Personnel Profile Credentials</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="text-xs text-slate-500 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Current Visual Avatar preview */}
            <div className="flex flex-col items-center gap-2 py-2">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-cyan-400/80 shadow-lg relative bg-slate-900">
                {profileAvatarUrl ? (
                  <img src={profileAvatarUrl} alt="Selection preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-display text-white text-2xl font-bold bg-slate-850">
                    {activeWorker.name.slice(0,2).toUpperCase()}
                  </div>
                )}
              </div>
              <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">Operational Avatar Signature</span>
            </div>

            {/* Preset selector */}
            <div className="space-y-2">
              <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400">
                Choose Preset Avatar
              </label>
              <div className="flex gap-2 justify-center">
                {AVATAR_PRESETS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setProfileAvatarUrl(p)}
                    className="w-10 h-10 rounded-full overflow-hidden border hover:border-cyan-400 hover:scale-105 active:scale-95 transition cursor-pointer"
                  >
                    <img src={p} alt={`p-${idx}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Custom file uploader */}
            <div className="space-y-1.5 bg-slate-900/40 p-3 rounded-xl border border-slate-850">
              <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400">
                Upload Custom Avatar Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (reader.result) {
                        setProfileAvatarUrl(reader.result as string);
                      }
                    };
                    reader.readAsDataURL(files[0]);
                  }
                }}
                className="text-[10px] text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[9px] file:font-semibold file:bg-cyan-500/10 file:text-cyan-400 hover:file:bg-cyan-500/20 file:cursor-pointer w-full text-ellipsis overflow-hidden"
              />
            </div>

            {/* Status updates */}
            <div className="space-y-2">
              <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400">
                Custom Workspace Status Message
              </label>
              <input
                type="text"
                maxLength={45}
                placeholder="e.g. Deep Focused on sprint task or reviewing legal notes."
                value={profileStatusText}
                onChange={(e) => setProfileStatusText(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 hover:border-slate-800 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 transition font-sans"
              />
            </div>

            {/* Submit action handlers */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleSaveProfile}
                className="flex-1 bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-bold py-3 px-4 rounded-xl transition text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Settings</span>
              </button>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="px-4 py-3 bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-300 rounded-xl text-xs font-mono uppercase transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DOCUMENT OVERVIEW WINDOW */}
      {activeFileView && (() => {
        const isBase64Text = activeFileView.fileName.endsWith('.txt') || activeFileView.fileName.endsWith('.md');
        let textToShow = activeFileView.content;

        if (textToShow.startsWith('data:')) {
          if (isBase64Text) {
            try {
              const base64Data = textToShow.split(',')[1];
              textToShow = decodeURIComponent(escape(window.atob(base64Data)));
            } catch (e) {
              textToShow = "Decoding text file error. Please trigger Direct Download below.";
            }
          } else {
            textToShow = `BINARY DOCUMENT PREVIEW PORT:\n\nThis document (${activeFileView.fileName}) is saved as a secure binary stream (${(activeFileView as any).fileType || 'Document'}).\n\nClick the "Download Document" button below to extract and open it locally.`;
          }
        }

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in animate-duration-200">
            <div className="w-full max-w-2xl glass-panel border border-white/10 rounded-3xl p-6 relative overflow-hidden flex flex-col max-h-[80vh] bg-slate-950">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-cyan-400 to-sky-500"></div>

              <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4 shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-cyan-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-white font-mono break-all">{activeFileView.fileName}</h3>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                      Uploaded by {activeFileView.uploadedBy} • {activeFileView.fileSize}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveFileView(null)}
                  className="text-xs text-slate-400 hover:text-white bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg cursor-pointer transition hover:bg-slate-850"
                >
                  Close View
                </button>
              </div>

              {/* Content view block */}
              <div className="flex-1 overflow-y-auto bg-slate-900/50 border border-slate-800 rounded-xl p-4 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed select-text select-all">
                {textToShow}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center text-[10px] text-slate-500 font-mono shrink-0">
                <button
                  onClick={() => handleDownloadFile(activeFileView.fileName, activeFileView.content)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500/10 border border-cyan-800/30 text-cyan-400 rounded-lg hover:bg-cyan-500 hover:text-slate-950 transition text-xs font-semibold cursor-pointer"
                >
                  <span>Download Document</span>
                </button>
                <span>UTC File Reader System</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FOOTER BAR WITH LEGAL POPUP TRIGGER */}
      <footer className="py-6 border-t border-white/5 text-center text-[10px] text-slate-600 font-mono shrink-0 mb-16 md:mb-0">
         <span>© {new Date().getFullYear()} iDev Flow Portal. Absolute operational privacy & safety.</span>
      </footer>

      {/* MOBILE NAVIGATION DOCK */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-slate-950/95 backdrop-blur-xl border-t border-white/10 flex justify-around py-3 px-3 pb-5 shadow-[0_-10px_32px_rgba(0,0,0,0.8)]">
        <button
          onClick={() => { setActiveTab('terminal'); setWorkerError(null); setWorkerSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'terminal' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <Clock className={`w-5 h-5 ${activeTab === 'terminal' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Terminal</span>
        </button>
        <button
          onClick={() => { setActiveTab('calendar'); setWorkerError(null); setWorkerSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'calendar' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <Calendar className={`w-5 h-5 ${activeTab === 'calendar' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Calendar</span>
        </button>
        <button
          onClick={() => { setActiveTab('desk'); setWorkerError(null); setWorkerSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'desk' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <MessageSquare className={`w-5 h-5 ${activeTab === 'desk' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Desk</span>
        </button>
        <button
          onClick={() => { setActiveTab('directives'); setWorkerError(null); setWorkerSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'directives' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <Briefcase className={`w-5 h-5 ${activeTab === 'directives' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Tasks</span>
        </button>
        <button
          onClick={() => { setActiveTab('logs'); setWorkerError(null); setWorkerSuccess(null); }}
          className={`flex flex-col items-center gap-1 transition-all duration-150 cursor-pointer ${activeTab === 'logs' ? 'text-cyan-400 font-bold scale-105' : 'text-slate-400 hover:text-white'}`}
        >
          <BookOpen className={`w-5 h-5 ${activeTab === 'logs' ? 'text-cyan-400' : 'text-slate-550'}`} />
          <span className="text-[8px] font-mono uppercase tracking-widest mt-0.5">Logs</span>
        </button>
      </div>

      {/* Floating Notification Toasts Overlay */}
      <div id="floating-toasts-container" className="fixed top-4 right-4 z-50 flex flex-col gap-3.5 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto bg-slate-900/95 border border-cyan-500/30 text-white rounded-2xl p-4 shadow-[0_4px_20px_rgba(6,182,212,0.15)] backdrop-blur-md flex items-start gap-3 animate-slide-in-right duration-300"
          >
            <div className={`p-1.5 rounded-lg ${toast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : toast.type === 'alert' ? 'bg-red-500/20 text-red-400' : 'bg-cyan-500/20 text-cyan-400'}`}>
              <ShieldCheck className="w-5 h-5 animate-bounce" />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-display font-bold text-xs text-white uppercase tracking-wider">{toast.title}</h4>
              <p className="text-[11px] text-slate-305 mt-0.5 leading-relaxed font-sans">{toast.message}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
