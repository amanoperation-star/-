export type IssueMgmtStatus = 
  | 'Open' 
  | 'In Progress' 
  | 'Pending' 
  | 'Waiting for External Party' 
  | 'Escalated' 
  | 'Resolved' 
  | 'Closed';

export interface IssueMgmtHistoryItem {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  status: IssueMgmtStatus;
  notes?: string;
}

export interface ManagedIssue {
  id: string;
  serviceName: string; // Issue Service / System
  description: string; // Issue Description
  lastAction: string; // Last Action
  lastTimeUpdate: string; // Last Time Update
  lastHandler: string; // Last Handler
  status: IssueMgmtStatus; // Status
  nextStep: string; // Next Step
  history: IssueMgmtHistoryItem[];
  createdAt: string;
}
