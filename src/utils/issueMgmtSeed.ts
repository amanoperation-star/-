import { ManagedIssue } from '../types/issueMgmt';

export const INITIAL_MANAGED_ISSUES: ManagedIssue[] = [
  {
    id: 'IM-1001',
    serviceName: 'Core Banking API Gateway',
    description: 'Intermittent timeout errors when connecting to third-party payment gateway under high concurrency load.',
    lastAction: 'Analyzed thread dump and increased connection pool timeout threshold to 30s.',
    lastTimeUpdate: '2026-12-06 14:30',
    lastHandler: 'محمد الراعي',
    status: 'In Progress',
    nextStep: 'Monitor error rate during peak traffic window and verify load balancer health checks.',
    createdAt: '2026-12-04 09:00',
    history: [
      {
        id: 'H-1',
        timestamp: '2026-12-04 09:00',
        actor: 'أحمد العتيبي',
        action: 'Created issue from gateway error logs.',
        status: 'Open',
        notes: 'Initial ticket intake.'
      },
      {
        id: 'H-2',
        timestamp: '2026-12-05 11:15',
        actor: 'محمد الراعي',
        action: 'Assigned to DevOps team and started investigation.',
        status: 'In Progress',
        notes: 'Found connection exhaustion in upstream pool.'
      },
      {
        id: 'H-3',
        timestamp: '2026-12-06 14:30',
        actor: 'محمد الراعي',
        action: 'Analyzed thread dump and increased connection pool timeout threshold to 30s.',
        status: 'In Progress',
        notes: 'Applied configuration patch on staging environment.'
      }
    ]
  },
  {
    id: 'IM-1002',
    serviceName: 'Customer Portal Auth Service',
    description: 'OAuth2 token refresh failing for mobile clients after recent security certificate rotation.',
    lastAction: 'Waiting for SSL certificate chain verification from AWS Certificate Manager team.',
    lastTimeUpdate: '2026-12-07 08:45',
    lastHandler: 'سارة خالد',
    status: 'Waiting for External Party',
    nextStep: 'Follow up with AWS infrastructure support upon certificate bundle re-issuance.',
    createdAt: '2026-12-03 16:20',
    history: [
      {
        id: 'H-201',
        timestamp: '2026-12-03 16:20',
        actor: 'سارة خالد',
        action: 'Logged authentication failure alerts.',
        status: 'Open',
      },
      {
        id: 'H-202',
        timestamp: '2026-12-05 10:00',
        actor: 'سارة خالد',
        action: 'Escalated to external cloud provider.',
        status: 'Waiting for External Party',
        notes: 'Requested intermediate CA bundle update.'
      }
    ]
  },
  {
    id: 'IM-1003',
    serviceName: 'Automated Billing & Invoicing Engine',
    description: 'Monthly recurring invoices batch job aborted due to currency conversion rate decimal rounding mismatch.',
    lastAction: 'Patched rounding logic in currency conversion service and re-ran batch successfully.',
    lastTimeUpdate: '2026-12-06 18:00',
    lastHandler: 'خالد عبد الله',
    status: 'Resolved',
    nextStep: 'Confirm invoice generation logs with finance department.',
    createdAt: '2026-12-02 08:30',
    history: [
      {
        id: 'H-301',
        timestamp: '2026-12-02 08:30',
        actor: 'خالد عبد الله',
        action: 'Identified batch job crash.',
        status: 'Open',
      },
      {
        id: 'H-302',
        timestamp: '2026-12-06 18:00',
        actor: 'خالد عبد الله',
        action: 'Patched rounding logic in currency conversion service and re-ran batch successfully.',
        status: 'Resolved',
        notes: 'All 1,420 invoices successfully generated.'
      }
    ]
  },
  {
    id: 'IM-1004',
    serviceName: 'Enterprise ERP Data Sync Connector',
    description: 'Warehouse inventory stock levels lagging by 4 hours during peak operational shifts.',
    lastAction: 'Scheduled sync worker job frequency from hourly to every 15 minutes.',
    lastTimeUpdate: '2026-12-07 07:15',
    lastHandler: 'عمر فاروق',
    status: 'In Progress',
    nextStep: 'Monitor database IOPS and memory consumption under increased sync frequency.',
    createdAt: '2026-12-06 11:00',
    history: [
      {
        id: 'H-401',
        timestamp: '2026-12-06 11:00',
        actor: 'عمر فاروق',
        action: 'Received warehouse manager report on stock lag.',
        status: 'Open',
      },
      {
        id: 'H-402',
        timestamp: '2026-12-07 07:15',
        actor: 'عمر فاروق',
        action: 'Scheduled sync worker job frequency from hourly to every 15 minutes.',
        status: 'In Progress',
      }
    ]
  },
  {
    id: 'IM-1005',
    serviceName: 'SMS Notification Dispatcher',
    description: 'Failed delivery notifications for international numbers due to SMPP carrier gateway rate limit.',
    lastAction: 'Configured secondary failover SMS provider (Twilio).',
    lastTimeUpdate: '2026-12-05 19:30',
    lastHandler: 'محمد الراعي',
    status: 'Closed',
    nextStep: 'Archive ticket and verify carrier billing reconciliation.',
    createdAt: '2026-11-28 14:10',
    history: [
      {
        id: 'H-501',
        timestamp: '2026-11-28 14:10',
        actor: 'محمد الراعي',
        action: 'Noticed carrier drop spikes.',
        status: 'Open',
      },
      {
        id: 'H-502',
        timestamp: '2026-12-05 19:30',
        actor: 'محمد الراعي',
        action: 'Configured secondary failover SMS provider and closed issue.',
        status: 'Closed',
      }
    ]
  }
];
