export type ShiftCode =
  | 'Am'
  | 'PM'
  | 'Over'
  | '11-7PM'
  | '12-8PM'
  | 'OFF'
  | 'OFF/OnCall'
  | string;

export type ShiftTeamGroup = 'green' | 'sky' | 'blue';

export interface ShiftRosterMember {
  id: string;
  name: string;
  group: ShiftTeamGroup;
  /** Exactly 7 shift codes aligned with dayHeaders (Sun → Sat) */
  shifts: ShiftCode[];
  phone?: string;
}

export interface ShiftRosterWeek {
  id: string;
  label: string;
  /** ISO date string (YYYY-MM-DD) for Sunday (day index 0) */
  startDate: string;
  /** 7 column headers matching image order: Sun 27, Mon 28, ... */
  dayHeaders: string[];
  members: ShiftRosterMember[];
  updatedAt: string;
  updatedBy?: string;
}

export interface ShiftRosterStore {
  activeWeekId: string;
  weeks: ShiftRosterWeek[];
}

export interface HandoverCriticalTicket {
  id: string;
  client: string;
  priority: string;
  status: string;
  breached?: boolean;
  owner?: string;
}

export interface HandoverSnapshot {
  total: number;
  open: number;
  openedToday: number;
  closedToday: number;
  breachedSla: number;
  activeCrisis: number;
  upcomingCab: number;
  openEpayJira: number;
  openManagedIssues: number;
  criticalTickets: HandoverCriticalTicket[];
}

export interface WhatsAppGroupSummary {
  id: string;
  name: string;
  participantsCount?: number;
}

export interface HandoverWhatsAppConfig {
  selectedRecipientIds: string[];
  selectedGroupJids: string[];
  savedGroups: WhatsAppGroupSummary[];
  extraPhones: string[];
}

export interface HandoverLogRecord {
  id: string;
  createdAt: string;
  createdBy: string;
  shiftType: ShiftCode;
  fromName: string;
  toName: string;
  notes: string;
  actionItems: string;
  snapshot: HandoverSnapshot;
  status: 'pending' | 'acknowledged';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  whatsappSent?: boolean;
  whatsappSentAt?: string;
  whatsappRecipientsCount?: number;
  whatsappPhonesCount?: number;
  whatsappGroupsCount?: number;
  whatsappTargetLabels?: string[];
  whatsappError?: string;
  formattedMessage?: string;
}
