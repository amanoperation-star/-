import { Issue } from '../types';
import { showToast } from './toast';

export function exportTicketsToCSV(issues: Issue[], filename?: string) {
  if (issues.length === 0) {
    showToast('لا توجد بيانات لتصديرها!', 'warning');
    return;
  }

  let csvContent = '\uFEFF'; // UTF-8 BOM for Excel Arabic support
  csvContent += 'كود المشكلة,اسم العميل,البريد الإلكتروني,الوسم,نوع المشكلة,الوصف,الخدمة / النظام,الخطوة القادمة,الإدارة المسؤولة (RC Owner),القسم (Department),السبب الجذري (Root Cause),أُغلقت بواسطة (Closed By),الفريق المستلم,المسؤول الحالي,نوع المسؤول,الجهة الخارجية,رقم بلاغ المورد,هاتف المسؤول الخارجي,الأولوية,الحالة,وقت العمل (دقائق),تقييم CSAT,تاريخ الإنشاء,موعد SLA\n';

  issues.forEach((item) => {
    const workMin = Math.round((item.workTime || 0) / 60);
    const ownerType = item.isExternalOwner ? 'طرف خارجي (External)' : 'داخلي (Internal)';
    const extCompany = item.externalOwnerDetails?.company || '';
    const extTicketId = item.externalOwnerDetails?.externalTicketId || '';
    const extPhone = item.externalOwnerDetails?.phone || '';

    const row = [
      `"${item.id}"`,
      `"${(item.client || '').replace(/"/g, '""')}"`,
      `"${(item.clientEmail || '').replace(/"/g, '""')}"`,
      `"${(item.tag || '').replace(/"/g, '""')}"`,
      `"${(item.type || '').replace(/"/g, '""')}"`,
      `"${(item.desc || '').replace(/"/g, '""')}"`,
      `"${(item.serviceSystem || '').replace(/"/g, '""')}"`,
      `"${(item.nextStep || '').replace(/"/g, '""')}"`,
      `"${(item.rcOwner || '').replace(/"/g, '""')}"`,
      `"${(item.rcDepartment || '').replace(/"/g, '""')}"`,
      `"${(item.rootCause || '').replace(/"/g, '""')}"`,
      `"${(item.closedBy || '').replace(/"/g, '""')}"`,
      `"${(item.assigned || '').replace(/"/g, '""')}"`,
      `"${(item.owner || '').replace(/"/g, '""')}"`,
      `"${ownerType}"`,
      `"${extCompany.replace(/"/g, '""')}"`,
      `"${extTicketId.replace(/"/g, '""')}"`,
      `"${extPhone.replace(/"/g, '""')}"`,
      `"${item.priority}"`,
      `"${item.status}"`,
      `"${workMin}"`,
      `"${item.csat || 5}"`,
      `"${item.createdAt}"`,
      `"${item.dueDate}"`,
    ];
    csvContent += row.join(',') + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename || `Enterprise_Tickets_Report_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportCustomObjectsToCSV(data: Record<string, any>[], filename: string) {
  if (data.length === 0) {
    showToast('لا توجد بيانات لتصديرها!', 'warning');
    return;
  }

  const headers = Object.keys(data[0]);
  let csvContent = '\uFEFF'; // UTF-8 BOM
  csvContent += headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(',') + '\n';

  data.forEach((rowObj) => {
    const row = headers.map((h) => {
      const val = rowObj[h] != null ? String(rowObj[h]) : '';
      return `"${val.replace(/"/g, '""')}"`;
    });
    csvContent += row.join(',') + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportTicketsToJSON(issues: Issue[]) {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(issues, null, 2));
  const link = document.createElement('a');
  link.setAttribute('href', dataStr);
  link.setAttribute('download', `Enterprise_Tickets_Backup_${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
