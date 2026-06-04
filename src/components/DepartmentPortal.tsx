import React, { useState, useEffect, useRef } from 'react';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, onSnapshot, serverTimestamp, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Worker, ChatMessage, DepartmentFile, Task, Manager } from '../types';
import { 
  MessageSquare, Upload, FileText, Send, CheckSquare, Eye, Briefcase, 
  Trash2, Plus, Paperclip, ChevronRight, CheckCircle2, AlertCircle, Clock,
  FileSpreadsheet, Presentation, Download
} from 'lucide-react';

interface DepartmentPortalProps {
  currentManager: Manager;
  workers: Worker[];
}

const DEPARTMENTS = ['Engineering', 'Operations', 'Security', 'Marketing', 'Legal'] as const;

export const DepartmentPortal: React.FC<DepartmentPortalProps> = ({ currentManager, workers }) => {
  const [selectedDept, setSelectedDept] = useState<typeof DEPARTMENTS[number]>('Engineering');
  const [deptTab, setDeptTab] = useState<'chat' | 'files' | 'tasks'>('chat');

  // Firestore collections states
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [files, setFiles] = useState<DepartmentFile[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  // Messages form states
  const [chatInput, setChatInput] = useState('');
  const [chatFile, setChatFile] = useState<{ name: string; content: string; size: string } | null>(null);

  // Files form states
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [activeFileView, setActiveFileView] = useState<DepartmentFile | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  // Tasks form states
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');

  // Status banners
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalSuccess, setPortalSuccess] = useState<string | null>(null);

  // Auto scroll for chat box
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Sync department-specific realtime data on selection or manager state change
  useEffect(() => {
    const mId = currentManager.userId;

    // 1. Real-time Chats for selected department & manager workspace
    const chatRef = query(
      collection(db, 'department_chats'),
      where('managerId', '==', mId),
      where('department', '==', selectedDept)
    );
    const unsubscribeChats = onSnapshot(chatRef, (snap) => {
      const msgs = snap.docs
        .map(d => ({ ...d.data(), messageId: d.id } as ChatMessage))
        .sort((a, b) => {
          const tA = a.createdAt?.seconds || 0;
          const tB = b.createdAt?.seconds || 0;
          return tA - tB; // oldest to newest
        });
      setChats(msgs);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'chats_listener');
    });

    // 2. Real-time Files for department
    const filesRef = query(
      collection(db, 'department_files'),
      where('managerId', '==', mId),
      where('department', '==', selectedDept)
    );
    const unsubscribeFiles = onSnapshot(filesRef, (snap) => {
      const docs = snap.docs
        .map(d => ({ ...d.data(), fileId: d.id } as DepartmentFile))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); // newest first
      setFiles(docs);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'files_listener');
    });

    // 3. Real-time Tasks for department
    const tasksRef = query(
      collection(db, 'tasks'),
      where('managerId', '==', mId),
      where('department', '==', selectedDept)
    );
    const unsubscribeTasks = onSnapshot(tasksRef, (snap) => {
      const items = snap.docs
        .map(d => ({ ...d.data(), taskId: d.id } as Task))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); // newest first
      setTasks(items);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'tasks_listener');
    });

    return () => {
      unsubscribeChats();
      unsubscribeFiles();
      unsubscribeTasks();
    };
  }, [currentManager.userId, selectedDept]);

  // Handle department chat send
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() && !chatFile) return;

    setPortalError(null);
    try {
      const mId = `mchat_${Date.now()}`;
      const payload: ChatMessage = {
        messageId: mId,
        managerId: currentManager.userId,
        department: selectedDept,
        senderId: 'manager',
        senderName: currentManager.name,
        senderRole: 'Department Head',
        content: chatInput.trim() || `Sent an attachment: ${chatFile?.name}`,
        createdAt: new Date(),
        fileAttached: !!chatFile,
        fileName: chatFile?.name || '',
        fileContent: chatFile?.content || '',
        fileSize: chatFile?.size || ''
      };

      await addDoc(collection(db, 'department_chats'), payload).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `department_chats/${mId}`);
        throw err;
      });

      setChatInput('');
      setChatFile(null);
    } catch (err) {
      setPortalError('Failed to post message to department.');
    }
  };

  // Chat File Reader Handler (Allows attaching docs, slides, sheets, and text files directly inside messages)
  const handleChatFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 800 * 1024) {
      setPortalError('Attached file exceeds database size budget of 800 KB. Please upload smaller documents.');
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const fileType = ext === 'txt' || ext === 'md' ? 'text' :
                     ['xlsx', 'xls', 'csv'].includes(ext) ? 'sheet' :
                     ['pptx', 'ppt'].includes(ext) ? 'slides' : 'doc';

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setChatFile({
        name: file.name,
        size: (file.size < 1024) ? `${file.size} B` : `${Math.round(file.size / 1024)} KB`,
        content: content || '',
        // store extra tag directly
        ...({ fileType } as any)
      });
    };
    reader.readAsDataURL(file);
  };

  // General Direct Upload of txt, docs, slides, and sheets to the Department repo
  const handleDirectFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 800 * 1024) {
      setPortalError('Uploaded file exceeds database size budget of 800 KB. Please upload smaller documents.');
      return;
    }

    setPortalError(null);
    setPortalSuccess(null);
    setUploadProgress('Compressing data...');

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const fileType = ext === 'txt' || ext === 'md' ? 'text' :
                     ['xlsx', 'xls', 'csv'].includes(ext) ? 'sheet' :
                     ['pptx', 'ppt'].includes(ext) ? 'slides' : 'doc';

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const dataUrlStr = event.target?.result as string;
        const fileId = `df_${Date.now()}`;
        const sizeString = (file.size < 1024) ? `${file.size} B` : `${Math.round(file.size / 1024)} KB`;

        const payload: DepartmentFile = {
          fileId,
          managerId: currentManager.userId,
          department: selectedDept,
          uploadedBy: 'Manager',
          fileName: file.name,
          content: dataUrlStr || '',
          fileSize: sizeString,
          fileType,
          createdAt: new Date()
        };

        await addDoc(collection(db, 'department_files'), payload).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, `department_files/${fileId}`);
          throw err;
         });

        setPortalSuccess(`Document file "${file.name}" uploaded to ${selectedDept} repository!`);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } catch (err) {
        setPortalError('Database upload denied.');
      } finally {
        setUploadProgress(null);
      }
    };
    reader.readAsDataURL(file);
  };

  // Task creation handler
  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskDesc.trim() || !taskDueDate) {
      setPortalError('Task title, instructions description, and target due date are required.');
      return;
    }

    setPortalError(null);
    setPortalSuccess(null);

    try {
      const taskId = `task_${Date.now()}`;
      const payload: Task = {
        taskId,
        managerId: currentManager.userId,
        department: selectedDept,
        workerId: taskAssigneeId || undefined, // can be empty for department-wide assignment
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        status: 'pending',
        dueDate: taskDueDate,
        createdAt: new Date()
      };

      await addDoc(collection(db, 'tasks'), payload).catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `tasks/${taskId}`);
        throw err;
      });

      setPortalSuccess(`Assigned new task: "${taskTitle}"`);
      setTaskTitle('');
      setTaskDesc('');
      setTaskAssigneeId('');
      setTaskDueDate('');
    } catch (err) {
      setPortalError('Task configurations upload failed.');
    }
  };

  // Delete Task helper
  const handleDeleteTask = async (id: string, name: string) => {
    try {
      setPortalError(null);
      setPortalSuccess(null);
      // id is actually the Firestore doc ID because of taskId: d.id mapping
      await deleteDoc(doc(db, 'tasks', id)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `tasks/${id}`);
        throw err;
      });
      setPortalSuccess(`Removed task: ${name}`);
    } catch (err) {
      setPortalError('Task removal failed.');
    }
  };

  // Task inline status update by manager
  const handleUpdateTaskStatus = async (id: string, nextStatus: 'pending' | 'in_progress' | 'completed') => {
    try {
      setPortalError(null);
      // id is actually the Firestore doc ID because of taskId: d.id mapping
      await updateDoc(doc(db, 'tasks', id), {
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? new Date() : null
      }).catch(err => {
        handleFirestoreError(err, OperationType.UPDATE, `tasks/${id}`);
        throw err;
      });
    } catch (err) {
      setPortalError('Status correction failed.');
    }
  };

  // Delete uploaded file helper
  const handleDeleteFile = async (id: string, name: string) => {
    if (!window.confirm(`Purge text file "${name}" from this department repository?`)) return;
    try {
      setPortalError(null);
      setPortalSuccess(null);
      // id is actually the Firestore doc ID because of fileId: d.id mapping
      await deleteDoc(doc(db, 'department_files', id)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `department_files/${id}`);
        throw err;
      });
      setPortalSuccess(`Purged file document "${name}"`);
    } catch (err) {
      setPortalError('File purge failed.');
    }
  };

  const handleDeleteFileDirectly = async (id: string, name: string) => {
    try {
      setPortalError(null);
      setPortalSuccess(null);
      await deleteDoc(doc(db, 'department_files', id)).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `department_files/${id}`);
        throw err;
      });
      setPortalSuccess(`Purged file document "${name}"`);
    } catch (err) {
      setPortalError('File purge failed.');
    }
  };

  // Download uploaded file stream helper
  const handleDownloadFile = (fileName: string, content: string) => {
    try {
      if (!content) return;
      const link = document.createElement('a');
      link.href = content;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setPortalSuccess(`Started download of "${fileName}"!`);
    } catch (e) {
      setPortalError('Failed to trigger download file stream.');
    }
  };

  // Format Dates
  const formatTime = (ts: any) => {
    if (!ts) return '';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (ts: any) => {
    if (!ts) return '';
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getSingleWorkerName = (id?: string) => {
    if (!id) return 'All Department Workers';
    const worker = workers.find(w => w.workerId === id);
    return worker ? worker.name : 'Unknown Worker';
  };

  return (
    <div className="space-y-6">
      {/* Department Selector Pills row */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-900 pb-4">
        <div>
          <h2 className="text-xl font-display font-medium text-white">Department Workflow Hub</h2>
          <p className="text-xs text-slate-400 mt-1">Cross-communication, textual file management, and task directives.</p>
        </div>

        <div className="flex overflow-x-auto gap-2 p-1 bg-slate-900 border border-slate-800 rounded-xl max-w-full">
          {DEPARTMENTS.map(dept => (
            <button
              key={dept}
              onClick={() => {
                setSelectedDept(dept);
                setPortalError(null);
                setPortalSuccess(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${selectedDept === dept ? 'bg-cyan-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {portalError && (
        <div className="p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-xs text-red-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{portalError}</span>
        </div>
      )}
      {portalSuccess && (
        <div className="p-3 bg-cyan-950/40 border border-cyan-800/50 rounded-xl text-xs text-cyan-300 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>{portalSuccess}</span>
        </div>
      )}

      {/* Portal Tab controls */}
      <div className="flex gap-4 border-b border-slate-800">
        <button
          onClick={() => setDeptTab('chat')}
          className={`pb-3 text-sm font-semibold tracking-wider uppercase border-b-2 flex items-center gap-2 transition ${deptTab === 'chat' ? 'border-cyan-500 text-cyan-400 font-bold' : 'border-transparent text-slate-400 hover:text-white'}`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Department Chat</span>
        </button>
        <button
          onClick={() => setDeptTab('files')}
          className={`pb-3 text-sm font-semibold tracking-wider uppercase border-b-2 flex items-center gap-2 transition ${deptTab === 'files' ? 'border-cyan-500 text-cyan-400 font-bold' : 'border-transparent text-slate-400 hover:text-white'}`}
        >
          <FileText className="w-4 h-4" />
          <span>File Repository</span>
        </button>
        <button
          onClick={() => setDeptTab('tasks')}
          className={`pb-3 text-sm font-semibold tracking-wider uppercase border-b-2 flex items-center gap-2 transition ${deptTab === 'tasks' ? 'border-cyan-500 text-cyan-400 font-bold' : 'border-transparent text-slate-400 hover:text-white'}`}
        >
          <CheckSquare className="w-4 h-4" />
          <span>Task Directive Board</span>
        </button>
      </div>

      {/* PORTAL MAIN AREA */}
      <div>
        {/* VIEW 1: DEPARTMENT CHAT */}
        {deptTab === 'chat' && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
            {/* Chats messages timeline */}
            <div className="lg:col-span-3 glass-panel p-4 rounded-2xl border border-white/5 flex flex-col h-[520px]">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/50 mb-4">
                <span className="text-xs font-mono text-cyan-400 uppercase tracking-widest">{selectedDept} Secure Channel</span>
                <span className="text-[10px] text-slate-500">{chats.length} logs synced</span>
              </div>

              {/* Chat Thread */}
              <div className="flex-1 overflow-y-auto space-y-3.5 pr-2 pb-4 scrollbar-thin">
                {chats.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs text-center py-20">
                    <MessageSquare className="w-8 h-8 text-slate-700 mb-2" />
                    <p>No chat history in {selectedDept} communication portal yet.</p>
                    <p className="text-[10px] mt-1 text-slate-600">Post a handshake memo below.</p>
                  </div>
                ) : (
                  chats.map((chat) => (
                    <div
                      key={chat.messageId}
                      className={`flex flex-col ${chat.senderId === 'manager' ? 'items-end' : 'items-start'}`}
                    >
                      {/* Message Body bubble */}
                      <div className={`max-w-[75%] p-3.5 rounded-2xl border ${chat.senderId === 'manager' ? 'bg-cyan-950/20 text-cyan-50 border-cyan-800/40 rounded-tr-none' : 'bg-slate-900 border-slate-800 rounded-tl-none'}`}>
                        <div className="flex justify-between items-center gap-6 mb-1">
                          <span className={`text-[10px] font-mono font-bold ${chat.senderId === 'manager' ? 'text-cyan-400' : 'text-violet-400'}`}>
                            {chat.senderName} ({chat.senderRole})
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono">
                            {formatTime(chat.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-100 whitespace-pre-wrap leading-relaxed">{chat.content}</p>

                        {/* File attachment preview in chat */}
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
                                const tempObj: DepartmentFile = {
                                  fileId: chat.messageId,
                                  managerId: chat.managerId,
                                  department: chat.department,
                                  uploadedBy: chat.senderName,
                                  fileName: chat.fileName || 'Attachment.txt',
                                  content: chat.fileContent || 'No contents loaded',
                                  fileSize: chat.fileSize || '0 B',
                                  createdAt: chat.createdAt
                                };
                                setActiveFileView(tempObj);
                              }}
                              className="text-[9px] font-mono uppercase bg-cyan-900/30 text-cyan-300 hover:text-white px-2 py-1 rounded border border-cyan-800/30 font-semibold"
                            >
                              Open
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
                <div ref={chatEndRef}></div>
              </div>

              {/* Chat Send Form */}
              <form onSubmit={handleSendChatMessage} className="border-t border-slate-800/80 pt-3">
                {chatFile && (
                  <div className="mb-2 p-2 bg-cyan-950/20 border border-cyan-900/50 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Paperclip className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="text-xs text-slate-300 font-mono text-ellipsis overflow-hidden max-w-sm">
                        File attached: {chatFile.name} ({chatFile.size})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChatFile(null)}
                      className="text-[10px] text-red-400 font-semibold hover:text-red-200"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => chatFileInputRef.current?.click()}
                    className="p-3 bg-slate-900 border border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-cyan-400 rounded-xl transition cursor-pointer"
                    title="Type text file attachment to send"
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                  <input
                    type="file"
                    ref={chatFileInputRef}
                    onChange={handleChatFileSelected}
                    accept=".txt,.md,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx"
                    className="hidden"
                  />

                  <input
                    id="manager-chat-input"
                    type="text"
                    placeholder={`Write memo to ${selectedDept} Department head stream...`}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 focus:border-cyan-550 rounded-xl px-4 py-3 text-xs text-white focus:outline-none transition"
                  />
                  <button
                    id="btn-manager-send-chat"
                    type="submit"
                    className="p-3 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-xl transition font-bold cursor-pointer"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </div>
              </form>
            </div>

            {/* Department headcount members reference list */}
            <div className="glass-panel p-4 rounded-2xl border border-white/5 space-y-3.5">
              <div className="border-b border-slate-800 pb-2">
                <h4 className="font-display font-medium text-xs text-white uppercase tracking-wider">Active Staff ({selectedDept})</h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Assigned profile registers.</p>
              </div>

              {workers.filter(w=>w.department === selectedDept).length === 0 ? (
                <p className="text-[10px] text-slate-500 italic py-4 text-center">
                  No workers assigned to {selectedDept} department. Edit/assign workers in Directory.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {workers.filter(w=>w.department === selectedDept).map(worker => (
                    <div
                      key={worker.workerId}
                      className="p-2.5 bg-slate-950/40 border border-slate-900 hover:border-cyan-800/30 rounded-xl transition flex items-center justify-between gap-1"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-white font-semibold truncate">{worker.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{worker.role}</div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${worker.status === 'active' ? 'bg-cyan-400' : 'bg-red-500'}`} title={worker.status}></span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2: FILE REPOSITORY */}
        {deptTab === 'files' && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
            {/* Plain text & document uploads explorer */}
            <div className="lg:col-span-3 space-y-6">
              {/* Drag n drop styled file receiver upload box */}
              <div className="border border-dashed border-slate-800 hover:border-cyan-700/60 bg-slate-950/20 p-8 rounded-2xl text-center transition flex flex-col items-center justify-center relative overflow-hidden group">
                <input
                  type="file"
                  id="direct-file-input"
                  ref={fileInputRef}
                  onChange={handleDirectFileUpload}
                  accept=".txt,.md,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx"
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                />
                
                <div className="p-4 bg-cyan-950/25 border border-cyan-800/20 rounded-full text-cyan-400 mb-3 group-hover:scale-105 transition duration-300">
                  <Upload className="w-6 h-6 animate-pulse" />
                </div>
                
                <h3 className="text-sm font-semibold text-white">Upload Guideline, Sheet or Slidedeck</h3>
                <p className="text-xs text-slate-400 mt-1.5 max-w-sm">
                  Drag and drop local <strong className="text-cyan-400">docs, slides, sheets, and text (.txt, .docx, .xlsx, .pptx, .pdf)</strong> here (up to 800 KB). File structures auto-store for workforce download handshakes.
                </p>

                {uploadProgress && (
                  <span className="text-[10px] text-cyan-300 font-mono uppercase bg-cyan-950 px-2 py-0.5 mt-3 rounded">
                    {uploadProgress}
                  </span>
                )}
              </div>

              {/* Uploaded Files grid list */}
              <div className="glass-panel p-5 rounded-2xl border border-white/5">
                <h3 className="text-xs font-mono uppercase text-cyan-400 tracking-wider mb-4">
                  Shared Department Documents ({files.length})
                </h3>

                {files.length === 0 ? (
                  <div className="text-center py-16 text-slate-500 text-xs italic">
                    No files uploaded yet to {selectedDept} department. File repository streams allow workers to download detailed instructions.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {files.map((file) => (
                      <div
                        key={file.fileId}
                        className="p-4 bg-slate-900/40 border border-slate-800/80 rounded-xl hover:border-cyan-800/30 transition flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-2.5 bg-slate-950 border border-slate-800 text-cyan-400 rounded-lg shrink-0">
                            {file.fileType === 'sheet' && <FileSpreadsheet className="w-5 h-5 text-emerald-400" />}
                            {file.fileType === 'slides' && <Presentation className="w-5 h-5 text-amber-400" />}
                            {file.fileType !== 'sheet' && file.fileType !== 'slides' && <FileText className="w-5 h-5 text-cyan-400" />}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white text-xs truncate" title={file.fileName}>
                              {file.fileName}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1 font-mono text-[9px] text-slate-500">
                              <span className="uppercase text-[8px] bg-slate-900 px-1 py-0.5 rounded text-slate-400 border border-slate-850">
                                {file.fileType || 'doc'}
                              </span>
                              <span>{file.fileSize}</span>
                              <span>•</span>
                              <span>{formatDate(file.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-1 shrink-0 items-center">
                          {deletingFileId === file.fileId ? (
                            <div className="flex items-center gap-1.5 bg-red-950/40 border border-red-900/40 p-1.5 rounded-lg">
                              <span className="text-[10px] text-red-200 font-mono font-bold px-1 animate-pulse">Purge?</span>
                              <button
                                onClick={() => {
                                  setDeletingFileId(null);
                                  handleDeleteFileDirectly(file.fileId, file.fileName);
                                }}
                                className="text-[10px] font-bold text-red-400 hover:text-red-300 px-2 py-0.5 bg-red-900/30 rounded cursor-pointer"
                              >
                                Yes
                              </button>
                              <button
                                onClick={() => setDeletingFileId(null)}
                                className="text-[10px] font-bold text-slate-400 hover:text-white px-2 py-0.5 bg-slate-900 border border-slate-800 rounded cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => setActiveFileView(file)}
                                className="p-1.5 bg-slate-950 border border-slate-850 text-slate-300 hover:text-cyan-400 rounded-lg cursor-pointer"
                                title="Read File Contents"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDownloadFile(file.fileName, file.content)}
                                className="p-1.5 bg-slate-950 border border-slate-850 text-slate-300 hover:text-emerald-400 rounded-lg cursor-pointer"
                                title="Download File"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => setDeletingFileId(file.fileId)}
                                className="p-1.5 bg-slate-950 border border-slate-850 text-slate-400 hover:text-red-400 rounded-lg cursor-pointer"
                                title="Purge Document"
                              >
                                <Trash2 className="w-4 h-4" />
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

            {/* Quick documentation guidance panel */}
            <div className="glass-panel p-4 rounded-2xl border border-white/5 space-y-4">
              <h4 className="font-display font-medium text-xs text-cyan-400 uppercase tracking-wider">Repository Specs</h4>
              <div className="text-[11px] text-slate-300 space-y-3 leading-relaxed font-sans">
                <p>
                  - Direct <strong className="text-white font-semibold">text-extraction</strong> maps .txt outputs instantly to Firestore document records.
                </p>
                <p>
                  - Personnel can load and read files securely inside their terminal windows without complex FTP integrations.
                </p>
                <p>
                  - File logs are partitioned securely by company manager and selected department, eliminating cross-tenant visibility.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: TASK DIRECTIVE BOARD */}
        {deptTab === 'tasks' && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start animate-fade-in-up">
            {/* Assign Task section Form */}
            <div className="glass-panel p-5 rounded-2xl border border-white/5 space-y-5">
              <div>
                <h3 className="text-sm font-display font-medium text-white">Issue Task Directive</h3>
                <p className="text-[11px] text-slate-400 mt-1">Assign task instructions to specific personnel or the department.</p>
              </div>

              <form onSubmit={handleAssignTask} className="space-y-4">
                <div>
                  <label className="block text-[10px] uppercase font-mono tracking-widest text-slate-400 mb-1">
                    Task Title
                  </label>
                  <input
                    id="task-title"
                    type="text"
                    placeholder="e.g. Clean main security logs"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-mono tracking-widest text-slate-400 mb-1">
                    Instructions & Guidelines
                  </label>
                  <textarea
                    id="task-desc"
                    placeholder="Provide step-by-step procedural guidelines..."
                    value={taskDesc}
                    onChange={(e) => setTaskDesc(e.target.value)}
                    className="w-full h-24 bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none transition resize-none font-sans"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-mono tracking-widest text-slate-400 mb-1">
                    Assignee (Optional)
                  </label>
                  <select
                    id="task-assignee"
                    value={taskAssigneeId}
                    onChange={(e) => setTaskAssigneeId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500 transition"
                  >
                    <option value="">-- All Department Workers --</option>
                    {workers.filter(w=>w.department === selectedDept && w.status === 'active').map(worker => (
                      <option key={worker.workerId} value={worker.workerId}>
                        {worker.name} ({worker.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-mono tracking-widest text-slate-400 mb-1">
                    Due Date
                  </label>
                  <input
                    id="task-due-date"
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none transition font-sans"
                  />
                </div>

                <button
                  id="btn-assign-task-submit"
                  type="submit"
                  className="w-full bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-bold py-3 px-4 rounded-xl transition shadow-lg text-xs uppercase font-mono tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Deploy Directive</span>
                </button>
              </form>
            </div>

            {/* Tasks directives queue */}
            <div className="lg:col-span-3 glass-panel p-5 rounded-2xl border border-white/5 space-y-4">
              <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                <h3 className="font-display font-medium text-white text-xs uppercase tracking-wider">Active Directives Queue ({tasks.length})</h3>
                <span className="text-[10px] text-slate-400 font-mono">Real-time synchronization status</span>
              </div>

              {tasks.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs italic">
                  No operational task alerts registered. Issue a procedure card on the left to assign target instructions.
                </div>
              ) : (
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                  {tasks.map((task) => (
                    <div
                      key={task.taskId}
                      className="p-4 bg-slate-900/35 border border-slate-800 hover:border-cyan-800/30 rounded-xl transition flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                    >
                      <div className="space-y-2 max-w-[80%]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-wide border ${task.status === 'completed' ? 'bg-emerald-950/35 text-emerald-400 border-emerald-800/30' : task.status === 'in_progress' ? 'bg-amber-950/35 text-amber-400 border-amber-800/30' : 'bg-slate-950/40 text-slate-400 border-slate-800'}`}>
                            {task.status}
                          </span>
                          <span className="text-sm font-semibold text-white">{task.title}</span>
                        </div>

                        <p className="text-xs text-slate-400 leading-relaxed max-w-xl whitespace-pre-wrap">{task.description}</p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] text-slate-500 font-mono">
                          <div className="flex items-center gap-1">
                            <Briefcase className="w-3.5 h-3.5 text-slate-600" />
                            <span>Assignee: <strong className="text-slate-300">{getSingleWorkerName(task.workerId)}</strong></span>
                          </div>
                          <span>•</span>
                          <div className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-600" />
                            <span>Due Segment: <strong className="text-red-400">{task.dueDate}</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* Task admin controls */}
                      <div className="flex md:flex-col items-center gap-2 self-end md:self-auto shrink-0">
                        <select
                          value={task.status}
                          onChange={(e) => handleUpdateTaskStatus(task.taskId, e.target.value as any)}
                          className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[10px] font-mono text-slate-400 focus:outline-none"
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>

                        <button
                          onClick={() => handleDeleteTask(task.taskId, task.title)}
                          className="p-1.5 border border-slate-800 hover:border-red-900/60 hover:bg-red-950/15 text-slate-500 hover:text-red-400 rounded-lg transition"
                          title="Purge Directive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* OVERLAY MODAL FOR PLAIN TEXT DOCUMENT VIEWER */}
      {activeFileView && (() => {
        const isBase64Text = activeFileView.fileName.endsWith('.txt') || activeFileView.fileName.endsWith('.md');
        let textToShow = activeFileView.content;
        let isBinary = false;

        if (textToShow.startsWith('data:')) {
          if (isBase64Text) {
            try {
              const base64Data = textToShow.split(',')[1];
              textToShow = decodeURIComponent(escape(window.atob(base64Data)));
            } catch (e) {
              textToShow = "Decoding text file error. Download below to read.";
            }
          } else {
            isBinary = true;
            textToShow = `BINARY DOCUMENT PREVIEW PORT:\n\nThis document (${activeFileView.fileName}) is saved as a secure binary stream (${activeFileView.fileType || 'Document'}).\n\nClick the "Download Document" button below to extract and open it locally.`;
          }
        }

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in animate-duration-200">
            <div className="w-full max-w-2xl glass-panel border border-white/10 rounded-3xl p-6 relative overflow-hidden flex flex-col max-h-[80vh] bg-slate-1050">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-cyan-400 to-emerald-500"></div>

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

              {/* Document contents block */}
              <div className="flex-1 overflow-y-auto bg-slate-900/50 border border-slate-800 rounded-xl p-4 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed select-text select-all">
                {textToShow}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center text-[10px] text-slate-500 font-mono shrink-0">
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDownloadFile(activeFileView.fileName, activeFileView.content)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-emerald-500/10 border border-emerald-800/30 text-emerald-400 rounded-lg hover:bg-emerald-500 hover:text-slate-950 transition text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Document</span>
                  </button>
                </div>
                <div className="text-right">
                  <div>Dept: {activeFileView.department}</div>
                  <div className="text-[9px] text-slate-600 mt-0.5">{formatDate(activeFileView.createdAt)}</div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
