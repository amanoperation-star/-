import { Issue, AppUser, CabBusinessActivity, ExternalVendor, SlaSettings } from '../types';
import { authFetch, getSessionToken, isRateLimitPaused, getRateLimitRemainingMs } from './authSession';

export type SyncConnectionStatus = 'connected' | 'connecting' | 'disconnected' | 'offline';

export interface ActiveUserPresence {
  name: string;
  role: string;
  department: string;
  location?: string;
  joinedAt: string;
}

export interface RealtimeEventHandlers {
  onTicketCreated: (issue: Issue, author: string, location?: string) => void;
  onTicketUpdated: (issue: Issue, actor: string, changeType?: string, details?: string) => void;
  onTicketCommentAdded: (issueId: string, comment: any, actor: string) => void;
  onTicketDeleted: (issueId: string, actor: string) => void;
  onTicketBulkDeleted?: (issueIds: string[], actor: string) => void;
  onTicketsCleared?: (actor: string) => void;
  onSystemResetProduction?: (actor: string) => void;
  onCabCreated?: (activity: CabBusinessActivity, author: string) => void;
  onCabUpdated?: (activity: CabBusinessActivity, author: string, details?: string) => void;
  onCabDeleted?: (activityId: string, author: string) => void;
  onNotificationsCleared?: (actor: string) => void;
  onNotificationClearedSingle?: (id: string, actor: string) => void;
  onNotificationAdded?: (notification: any, actor?: string) => void;
  onTeamAlertReceived?: (alert: any, actor: string) => void;
  onLatencyUpdated?: (latencyMs: number) => void;
  onLiveEventPacket?: (packet: { type: string; title: string; desc: string; actor: string; timestamp: number }) => void;
  onStateSynced: (fullState: any, senderId?: string) => void;
  onPresenceUpdated: (users: ActiveUserPresence[], totalConnections: number) => void;
  onStatusChanged: (status: SyncConnectionStatus) => void;
  onCollisionsUpdated?: (collisions: any) => void;
  onExternalVendorsUpdated?: (vendors: ExternalVendor[]) => void;
  onSlaSettingsUpdated?: (slaSettings: any) => void;
  onSupabaseConfigUpdated?: (config: any) => void;
  onSupabaseAutoPushing?: (info: {
    startedAt?: string;
    trigger?: 'auto' | 'manual';
    autoSyncEnabled?: boolean;
  }) => void;
  onSupabaseAutoPushed?: (info: {
    status: 'ok' | 'partial' | 'error';
    pushedAt: string;
    lastSync?: string;
    okCount: number;
    totalCount: number;
    trigger?: 'auto' | 'manual';
    autoSyncEnabled?: boolean;
    error?: string;
  }) => void;
  onPersonalTasksUpdated?: (personalTasks: any[]) => void;
}

class RealtimeSyncManager {
  private socket: WebSocket | null = null;
  private status: SyncConnectionStatus = 'connected';
  private handlers: RealtimeEventHandlers | null = null;
  private currentUser: AppUser | null = null;
  private reconnectTimer: any = null;
  private connectTimer: any = null;
  private heartbeatTimer: any = null;
  private stableOpenTimer: any = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private messageQueue: string[] = [];
  private isDestroyed = false;
  private lastPongTime = Date.now();
  private lastPingSentTime = Date.now();
  private latencyMs = 14;

  public init(handlers: RealtimeEventHandlers, currentUser: AppUser | null) {
    this.handlers = handlers;
    this.currentUser = currentUser;
    this.isDestroyed = false;
    this.reconnectAttempts = 0;
    this.setStatus('connected');

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
      }
    }

    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
    }
    this.connectTimer = setTimeout(() => {
      this.connectTimer = null;
      if (!this.isDestroyed) {
        this.connect();
      }
    }, 120);
  }

  public isSocketOpen(): boolean {
    return Boolean(this.socket && this.socket.readyState === WebSocket.OPEN);
  }

  public identifyUserToken(token: string | null) {
    if (!token) {
      this.messageQueue = [];
    }
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: 'auth:identify', token: token || null }));
    }
  }

  public updateCurrentUser(user: AppUser | null) {
    this.currentUser = user;
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      if (user) {
        this.send({
          type: 'presence:join',
          user: {
            id: user.id,
            name: user.name,
            role: user.role,
            department: user.department,
            location: user.department || 'الفرع الرئيسي',
          },
        });
      } else {
        this.send({ type: 'presence:leave' });
      }
    }
  }

  private handleOnline = () => {
    console.log('[RealtimeSync] Network back online');
    this.reconnectAttempts = 0;
    this.setStatus('connected');
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      this.connect();
    }
  };

  private handleOffline = () => {
    console.log('[RealtimeSync] Network offline');
    this.setStatus('offline');
    this.closeSocket();
  };

  private handleVisibilityChange = () => {
    if (this.isDestroyed || typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!this.isSocketOpen() && !this.reconnectTimer && !isRateLimitPaused()) {
      this.reconnectAttempts = Math.min(this.reconnectAttempts, 2);
      this.connect();
    }
  };

  private connect() {
    if (this.isDestroyed || typeof window === 'undefined') return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (isRateLimitPaused()) {
      this.scheduleReconnect();
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.setStatus('offline');
      return;
    }

    this.closeSocket();

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        if (this.isDestroyed) {
          this.closeSocket();
          return;
        }
        console.log('[RealtimeSync] WebSocket connected successfully to', wsUrl);
        if (this.stableOpenTimer) clearTimeout(this.stableOpenTimer);
        this.stableOpenTimer = setTimeout(() => {
          this.reconnectAttempts = 0;
          this.stableOpenTimer = null;
        }, 5000);
        this.setStatus('connected');
        this.lastPongTime = Date.now();

        // 0. Identify WebSocket session token before any presence or queued workspace mutations
        const sessionToken = getSessionToken();
        if (sessionToken) {
          try {
            this.socket?.send(JSON.stringify({ type: 'auth:identify', token: sessionToken }));
          } catch {}

          // 1. Send Presence Join
          if (this.currentUser) {
            this.send({
              type: 'presence:join',
              user: {
                id: this.currentUser.id,
                name: this.currentUser.name,
                role: this.currentUser.role,
                department: this.currentUser.department,
                location: this.currentUser.department || 'الفرع الرئيسي',
              },
            });
          }

          // 2. Flush queued authenticated messages
          while (this.messageQueue.length > 0) {
            const queued = this.messageQueue.shift();
            if (queued) {
              try {
                this.socket?.send(queued);
              } catch (err) {
                console.warn('[RealtimeSync] Error sending queued message:', err);
              }
            }
          }
        } else {
          this.messageQueue = [];
        }

        // 3. Start Heartbeat
        this.startHeartbeat();
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleIncomingMessage(data);
        } catch (err) {
          console.error('[RealtimeSync] Error parsing incoming WS message:', err);
        }
      };

      this.socket.onclose = (_event) => {
        this.stopHeartbeat();
        if (!this.isDestroyed) {
          // If browser is online, keep status as connected via active cloud poller and Supabase
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            this.setStatus('connected');
          } else {
            this.setStatus('offline');
          }
          this.scheduleReconnect();
        }
      };

      this.socket.onerror = (err) => {
        console.warn('[RealtimeSync] WebSocket error (seamless cloud fallback active):', err);
        this.stopHeartbeat();
        if (!this.isDestroyed) {
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            this.setStatus('connected');
          } else {
            this.setStatus('offline');
          }
        }
      };
    } catch (err) {
      console.warn('[RealtimeSync] Failed to instantiate WebSocket (cloud poller active):', err);
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        this.setStatus('connected');
      } else {
        this.setStatus('offline');
      }
      this.scheduleReconnect();
    }
  }

  private handleIncomingMessage(data: any) {
    if (!data || !data.type) return;

    switch (data.type) {
      case 'pong': {
        this.lastPongTime = Date.now();
        const sentTime = data.clientTimestamp || this.lastPingSentTime;
        if (sentTime) {
          this.latencyMs = Math.max(1, Math.min(Date.now() - sentTime, 999));
          this.handlers?.onLatencyUpdated?.(this.latencyMs);
        }
        break;
      }

      case 'auth:challenge': {
        const token = getSessionToken();
        if (token) {
          this.identifyUserToken(token);
        }
        break;
      }

      case 'auth:error':
        console.warn('[RealtimeSync] Server auth notice:', data.code || data.error);
        break;

      case 'init':
        if (Array.isArray(data.activeUsers)) {
          this.handlers?.onPresenceUpdated(data.activeUsers, data.totalConnections || 1);
        }
        if (data.collisions) {
          this.handlers?.onCollisionsUpdated?.(data.collisions);
        }
        if (data.state) {
          this.handlers?.onStateSynced(data.state);
        }
        break;

      case 'presence:update':
      case 'presence:updated':
        if (Array.isArray(data.activeUsers)) {
          this.handlers?.onPresenceUpdated(data.activeUsers, data.totalConnections || 1);
        }
        break;

      case 'ticket:collisions_update':
      case 'collisions:updated':
        if (data.collisions) {
          this.handlers?.onCollisionsUpdated?.(data.collisions);
        }
        break;

      case 'team:alert_received':
        if (data.alert) {
          this.handlers?.onTeamAlertReceived?.(data.alert, data.actor || data.alert.author || 'عضو في الفريق');
        }
        break;

      case 'ticket:created':
        if (data.issue) {
          this.handlers?.onTicketCreated(data.issue, data.author || 'عضو في الفريق', data.location);
          this.handlers?.onLiveEventPacket?.({
            type: 'ticket:create',
            title: `تذكرة جديدة [${data.issue.id}] 🚀`,
            desc: `للعميل: ${data.issue.client || 'عميل'} • الأولوية: ${data.issue.priority}`,
            actor: data.author || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'ticket:updated':
        if (data.issue) {
          this.handlers?.onTicketUpdated(data.issue, data.actor || 'عضو في الفريق', data.changeType, data.details);
          this.handlers?.onLiveEventPacket?.({
            type: 'ticket:update',
            title: `تحديث تذكرة [${data.issue.id}] 🔄`,
            desc: data.details || data.changeType || data.issue.status,
            actor: data.actor || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'ticket:comment_added':
        if (data.issueId && data.comment) {
          this.handlers?.onTicketCommentAdded(data.issueId, data.comment, data.actor || 'عضو في الفريق');
          this.handlers?.onLiveEventPacket?.({
            type: 'ticket:comment',
            title: `تعليق جديد [${data.issueId}] 💬`,
            desc: data.comment.text ? data.comment.text.substring(0, 50) : 'ملاحظة',
            actor: data.actor || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'ticket:deleted':
        if (data.issueId) {
          this.handlers?.onTicketDeleted(data.issueId, data.actor || 'مدير النظام');
          this.handlers?.onLiveEventPacket?.({
            type: 'ticket:delete',
            title: `حذف تذكرة [${data.issueId}] 🗑️`,
            desc: 'تم حذف التذكرة من الخادم',
            actor: data.actor || 'مدير النظام',
            timestamp: Date.now(),
          });
        }
        break;

      case 'ticket:bulk_deleted':
        if (Array.isArray(data.issueIds)) {
          this.handlers?.onTicketBulkDeleted?.(data.issueIds, data.actor || 'مدير النظام');
          this.handlers?.onLiveEventPacket?.({
            type: 'ticket:bulk_delete',
            title: `حذف جماعي [${data.issueIds.length} تذكرة] 🗑️`,
            desc: 'تم حذف التذاكر نهائياً',
            actor: data.actor || 'مدير النظام',
            timestamp: Date.now(),
          });
        }
        break;

      case 'tickets:cleared':
        this.handlers?.onTicketsCleared?.(data.actor || 'مدير النظام');
        this.handlers?.onLiveEventPacket?.({
          type: 'tickets:clear',
          title: 'تفريغ كافة التذاكر 🗑️',
          desc: 'تم مسح جميع التذاكر من المنظومة',
          actor: data.actor || 'مدير النظام',
          timestamp: Date.now(),
        });
        break;

      case 'system:reset_production':
        this.handlers?.onSystemResetProduction?.(data.actor || 'مدير النظام');
        this.handlers?.onLiveEventPacket?.({
          type: 'system:reset',
          title: 'تهيئة الإنتاج الفعلي 🚀',
          desc: 'تمت تهيئة المنظومة لبيانات المصنع',
          actor: data.actor || 'مدير النظام',
          timestamp: Date.now(),
        });
        break;

      case 'cab:created':
        if (data.activity) {
          this.handlers?.onCabCreated?.(data.activity, data.author || 'عضو في الفريق');
          this.handlers?.onLiveEventPacket?.({
            type: 'cab:create',
            title: `نشاط CAB جديد [${data.activity.id}] 📋`,
            desc: data.activity.activityName || 'نشاط تغيير',
            actor: data.author || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'cab:updated':
        if (data.activity) {
          this.handlers?.onCabUpdated?.(data.activity, data.author || 'عضو في الفريق', data.details);
          this.handlers?.onLiveEventPacket?.({
            type: 'cab:update',
            title: `تحديث نشاط CAB [${data.activity.id}] 🔄`,
            desc: data.details || data.activity.status,
            actor: data.author || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'cab:deleted':
        if (data.activityId) {
          this.handlers?.onCabDeleted?.(data.activityId, data.author || 'مدير النظام');
          this.handlers?.onLiveEventPacket?.({
            type: 'cab:delete',
            title: `حذف نشاط CAB [${data.activityId}] 🗑️`,
            desc: 'تم حذف النشاط من المنظومة',
            actor: data.author || 'مدير النظام',
            timestamp: Date.now(),
          });
        }
        break;

      case 'external_vendors:updated':
        if (Array.isArray(data.externalVendors)) {
          this.handlers?.onExternalVendorsUpdated?.(data.externalVendors);
          this.handlers?.onLiveEventPacket?.({
            type: 'vendors:update',
            title: 'تحديث سجل الموردين الخارجيين 🏢',
            desc: 'تم تحديث قائمة الموردين والشركاء',
            actor: data.actor || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'sla_settings:updated':
        if (data.slaSettings) {
          this.handlers?.onSlaSettingsUpdated?.(data.slaSettings);
          this.handlers?.onLiveEventPacket?.({
            type: 'sla:update',
            title: 'تحديث قواعد اتفاقيات SLA ⏱️',
            desc: 'تم تحديث إعدادات اتفاقيات مستوى الخدمة',
            actor: data.actor || 'عضو في الفريق',
            timestamp: Date.now(),
          });
        }
        break;

      case 'notifications:cleared':
        this.handlers?.onNotificationsCleared?.(data.actor || 'عضو في الفريق');
        break;

      case 'notification:cleared_single':
        if (data.id) {
          this.handlers?.onNotificationClearedSingle?.(data.id, data.actor || 'عضو في الفريق');
        }
        break;

      case 'notification:created':
        if (data.notification) {
          this.handlers?.onNotificationAdded?.(data.notification, data.actor);
        }
        break;

      case 'supabase:config_updated':
        if (data.supabaseConfig) {
          this.handlers?.onSupabaseConfigUpdated?.(data.supabaseConfig);
        }
        break;

      case 'supabase:auto_pushing':
        this.handlers?.onSupabaseAutoPushing?.(data);
        break;

      case 'supabase:auto_pushed':
        this.handlers?.onSupabaseAutoPushed?.(data);
        break;

      case 'state:synced':
        if (data.state) {
          this.handlers?.onStateSynced(data.state, data.senderId);
        }
        break;

      default:
        break;
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        // Send Ping with client timestamp for latency tracking
        this.lastPingSentTime = Date.now();
        this.send({ type: 'ping', clientTimestamp: this.lastPingSentTime });
        // Check if pong was missed for more than 75s
        if (Date.now() - this.lastPongTime > 75000) {
          console.warn('[RealtimeSync] Ping timeout, reconnecting...');
          this.connect();
        }
      }
    }, 30000);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.isDestroyed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      return;
    }
    this.reconnectAttempts++;
    const expDelay = Math.min(2000 * Math.pow(2, Math.min(this.reconnectAttempts - 1, 5)), 60000);
    const delay = Math.max(expDelay, getRateLimitRemainingMs());

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isDestroyed) {
        this.connect();
      }
    }, delay);
  }

  private closeSocket() {
    this.stopHeartbeat();
    if (this.stableOpenTimer) {
      clearTimeout(this.stableOpenTimer);
      this.stableOpenTimer = null;
    }
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.onopen = null;
        this.socket.onclose = null;
        this.socket.onerror = null;
        this.socket.onmessage = null;
        this.socket.close();
      } catch {}
      this.socket = null;
    }
  }

  private setStatus(newStatus: SyncConnectionStatus) {
    if (this.status !== newStatus) {
      this.status = newStatus;
      this.handlers?.onStatusChanged(newStatus);
    }
  }

  public getStatus(): SyncConnectionStatus {
    return this.status;
  }

  private send(payload: any) {
    if (payload?.type !== 'ping' && payload?.type !== 'auth:identify' && !getSessionToken()) {
      return;
    }
    const raw = JSON.stringify(payload);
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(raw);
      } catch (err) {
        console.warn('[RealtimeSync] Failed to send message, queuing:', err);
        this.enqueue(raw);
      }
    } else {
      this.enqueue(raw);
    }
  }

  private enqueue(raw: string) {
    if (this.messageQueue.length > 50) {
      this.messageQueue.shift();
    }
    this.messageQueue.push(raw);
  }

  // --- Broadcast methods called by the app ---

  public async broadcastTicketCreate(issue: Issue, author: string, location?: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'ticket:create',
        issue,
        author,
        location,
      });
      return;
    }
    try {
      await authFetch('/api/issues', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issue, author, location }),
      });
    } catch {}
  }

  public async broadcastTicketUpdate(issue: Issue, actor: string, changeType?: string, details?: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'ticket:update',
        issue,
        actor,
        changeType,
        details,
      });
      return;
    }
    try {
      await authFetch(`/api/issues/${encodeURIComponent(issue.id)}`, {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issue, actor, changeType, details }),
      });
    } catch {}
  }

  public async broadcastComment(issueId: string, comment: any, actor: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'ticket:comment',
        issueId,
        comment,
        actor,
      });
      return;
    }
    try {
      await authFetch(`/api/issues/${encodeURIComponent(issueId)}/comments`, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment, actor }),
      });
    } catch {}
  }

  public async broadcastTicketDelete(issueId: string, actor: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'ticket:delete',
        issueId,
        actor,
      });
      return;
    }
    try {
      await authFetch(`/api/issues/${encodeURIComponent(issueId)}?actor=${encodeURIComponent(actor || '')}`, {
        method: 'DELETE',
        keepalive: true,
      });
    } catch {}
  }

  public async broadcastBulkTicketDelete(issueIds: string[], actor: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'ticket:bulk_delete',
        issueIds,
        actor,
      });
      return;
    }
    try {
      const res = await authFetch('/api/issues/bulk', {
        method: 'DELETE',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issueIds, actor }),
      });
      if (res.status === 401 || res.status === 403) {
        const { showToast } = await import('./toast');
        showToast('يلزم تسجيل الدخول مجدداً بحساب مدير النظام لحذف التذاكر الجماعي من الخادم.', 'warning');
      }
    } catch {}
  }

  public async broadcastClearAllTickets(actor: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'tickets:clear',
        actor,
      });
      return;
    }
    try {
      const res = await authFetch('/api/issues/all', {
        method: 'DELETE',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor }),
      });
      if (res.status === 401 || res.status === 403) {
        const { showToast } = await import('./toast');
        showToast('يلزم تسجيل الدخول مجدداً بحساب مدير النظام لتفريغ كافة التذاكر من الخادم.', 'warning');
      }
    } catch {}
  }

  public async broadcastResetProduction(actor: string) {
    this.send({
      type: 'system:reset_production',
      actor,
    });
  }

  public async broadcastCabCreate(activity: CabBusinessActivity, author: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'cab:create',
        activity,
        author,
      });
      return;
    }
    try {
      await authFetch('/api/cab-activities', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activity, author }),
      });
    } catch {}
  }

  public async broadcastCabUpdate(activity: CabBusinessActivity, author: string, details?: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'cab:update',
        activity,
        author,
        details,
      });
      return;
    }
    try {
      await authFetch(`/api/cab-activities/${encodeURIComponent(activity.id)}`, {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activity, author, details }),
      });
    } catch {}
  }

  public async broadcastCabDelete(activityId: string, author: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'cab:delete',
        activityId,
        author,
      });
      return;
    }
    try {
      await authFetch(`/api/cab-activities/${encodeURIComponent(activityId)}?author=${encodeURIComponent(author || '')}`, {
        method: 'DELETE',
        keepalive: true,
      });
    } catch {}
  }

  public async broadcastClearNotifications(actor: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'notifications:clear_all',
        actor,
      });
      return;
    }
    try {
      await authFetch('/api/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor }),
      });
    } catch {}
  }

  public async broadcastClearSingleNotification(id: string, actor: string) {
    if (this.isSocketOpen()) {
      this.send({
        type: 'notification:clear_single',
        id,
        actor,
      });
      return;
    }
    try {
      await authFetch(`/api/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor }),
      });
    } catch {}
  }

  public async broadcastAddNotification(notification: any, actor: string) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.send({
        type: 'notification:add',
        notification,
        actor,
      });
      return;
    }
    if (isRateLimitPaused()) return;
    try {
      await authFetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notification, actor }),
      });
    } catch {}
  }

  public async broadcastTeamAlert(
    alert: {
      id?: string;
      title: string;
      desc: string;
      type?: string;
      ticketId?: string;
      senderId?: string;
      author?: string;
      location?: string;
      timestamp?: number;
    },
    actor: string
  ) {
    const alertPayload = {
      ...alert,
      id: alert.id || `alert-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: alert.timestamp || Date.now(),
    };

    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.send({
        type: 'team:alert',
        alert: alertPayload,
        actor,
      });
      return;
    }

    // Fallback to HTTP POST when WebSocket is not open so the alert still persists & reaches all connected team sockets
    try {
      await authFetch('/api/team-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alert: alertPayload, actor }),
      });
    } catch {}
  }

  public getLatencyMs(): number {
    return this.latencyMs;
  }

  public requestImmediateResync() {
    this.send({ type: 'system:resync_request' });
    this.fetchServerState();
  }

  public async broadcastSupabaseConfig(config: any) {
    this.send({
      type: 'supabase:config_update',
      config,
    });
  }

  public sendTicketFocus(ticketId: string, action: 'viewing' | 'editing' | 'working', user: any) {
    this.send({
      type: 'ticket:focus',
      ticketId,
      action,
      user,
    });
  }

  public sendTicketBlur(ticketId: string) {
    this.send({
      type: 'ticket:blur',
      ticketId,
    });
  }

  public async fetchServerState() {
    if (!getSessionToken() || isRateLimitPaused()) return null;
    try {
      const res = await authFetch('/api/state');
      if (res.ok) {
        const fullState = await res.json();
        if (this.handlers && fullState) {
          this.handlers.onStateSynced(fullState.state || fullState);
        }
        return fullState;
      }
    } catch (err) {
      console.warn('[RealtimeSync] fetchServerState error:', err);
    }
    return null;
  }

  public async seedInitialServerData(data: any) {
    if (isRateLimitPaused()) return;
    try {
      await authFetch('/api/init-seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } catch (err) {
      console.warn('[RealtimeSync] seedInitialServerData error:', err);
    }
  }

  public destroy() {
    this.isDestroyed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
    }
    this.closeSocket();
  }
}

export const realtimeSync = new RealtimeSyncManager();
