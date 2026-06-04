/**
 * iDev Flow Shared Types
 */

export interface Manager {
  userId: string;
  email: string;
  name: string;
  companyName?: string;
  companyNameLower?: string;
  companyType?: string;
  createdAt: any; // Firestore Timestamp
}

export interface Worker {
  workerId: string;
  customId?: string;
  username: string;
  pin: string;
  name: string;
  role: string;
  department?: string; // e.g. Engineering, Operations, Security, Marketing, Legal
  managerId: string;
  companyName?: string;
  companyNameLower?: string;
  status: 'active' | 'suspended';
  isDepartmentHead?: boolean;
  avatarUrl?: string;
  createdAt: any; // Firestore Timestamp
  updatedAt: any; // Firestore Timestamp
}

export interface Schedule {
  scheduleId: string;
  workerId: string;
  managerId: string;
  date: string; // ISO format (YYYY-MM-DD)
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  notes: string;
  createdAt: any; // Firestore Timestamp
}

export interface TimeEntry {
  entryId: string;
  workerId: string;
  managerId: string;
  clockIn: any; // Firestore Timestamp
  clockOut: any | null; // Firestore Timestamp or null
  notes: string;
  status: 'active' | 'completed';
  durationHours: number | null;
}

export interface ChatMessage {
  messageId: string;
  managerId: string;
  department: string;
  senderId: string; // 'manager' or workerId
  senderName: string;
  senderRole: string; // 'Manager' or worker's role
  content: string;
  createdAt: any; // Firestore Timestamp
  fileAttached?: boolean;
  fileName?: string;
  fileContent?: string; // base64 or raw txt
  fileSize?: string;
  fileType?: string; // 'doc' | 'slides' | 'sheet' | 'text' | 'other'
}

export interface DepartmentFile {
  fileId: string;
  managerId: string;
  department: string;
  uploadedBy: string; // 'Manager'
  fileName: string;
  content: string; // txt content or base64
  fileSize: string;
  fileType?: string; // 'doc' | 'slides' | 'sheet' | 'text' | 'other'
  createdAt: any; // Firestore Timestamp
}

export interface Task {
  taskId: string;
  managerId: string;
  department: string;
  workerId?: string; // assigned to specific worker (optional)
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed';
  dueDate: string; // YYYY-MM-DD
  createdAt: any; // Firestore Timestamp
  completedAt?: any; // Firestore Timestamp
}

export interface PersonalLog {
  logId: string;
  workerId: string;
  managerId: string;
  title: string;
  content: string;
  date: string; // YYYY-MM-DD
  createdAt: any; // Firestore Timestamp
}

export enum ActiveView {
  LANDING = 'landing',
  MANAGER_AUTH = 'manager_auth',
  MANAGER_DASHBOARD = 'manager_dashboard',
  WORKER_LOGIN = 'worker_login',
  WORKER_DASHBOARD = 'worker_dashboard',
  TERMS_PRIVACY = 'terms_privacy'
}
