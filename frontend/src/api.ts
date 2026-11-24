import { ExecutiveSummary } from './types';
import {
  ExtractMonthlyReportResponse,
  MonthlyReport,
} from './types/monthlyReport';
import {
  LoadCollectionPayload,
  LoadCollectionRecord,
} from './types/loadCollection';
import {
  CalendarEvent,
  CalendarEventPayload,
  CalendarEventStatus,
} from './types/calendar';
import {
  AssignedTask,
  CreateAssignedTaskPayload,
  UpdateAssignedTaskPayload,
  UpdateAssignedTaskStatusPayload,
} from './types/assignedTask';
import {
  AccountStatusDeleteResponse,
  AccountStatusImportPayload,
  AccountStatusImportResponse,
  AccountStatusParsePreview,
  AccountStatusStoreResponse,
  UpdateAccountStatusPayload,
  UpdateAccountStatusResponse,
} from './types/accountStatus';
import {
  InstitutionalPdfCategory,
  InstitutionalPdfDocument,
} from './types/institutionalPdf';
import { API_BASE as BASE_HOST } from './config/apiConfig';
import { authFetch } from './utils/authToken';

const API_BASE = `${BASE_HOST}/api`;

export const api = {
  async getDashboardStats(signal?: AbortSignal): Promise<ExecutiveSummary> {
    const res = await authFetch(`${API_BASE}/dashboard/stats`, { signal });
    if (!res.ok) throw new Error('Failed to fetch dashboard stats');
    return res.json();
  },

  async getMonthlyReports(): Promise<MonthlyReport[]> {
    const res = await authFetch(`${API_BASE}/monthly-reports`);
    if (!res.ok) throw new Error('Failed to fetch monthly reports');
    return res.json();
  },

  async extractMonthlyReport(file: File): Promise<ExtractMonthlyReportResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    const res = await authFetch(`${API_BASE}/monthly-reports/extract`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || 'Failed to parse Excel workbook (.xlsx)');
    }
    return res.json();
  },

  async saveMonthlyReport(
    report: MonthlyReport,
    saveMode: 'overwrite' | 'version' = 'overwrite'
  ): Promise<{ report: MonthlyReport }> {
    const res = await authFetch(`${API_BASE}/monthly-reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ report, save_mode: saveMode }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || 'Failed to save monthly report');
    }
    return res.json();
  },

  async deleteMonthlyReport(id: string, adminPassword: string): Promise<void> {
    const res = await authFetch(`${API_BASE}/monthly-reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Password': adminPassword,
      },
      body: JSON.stringify({ password: adminPassword }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || 'Failed to delete monthly report');
    }
  },

  async getLoadCollections(_actorUsername?: string): Promise<LoadCollectionRecord[]> {
    const res = await authFetch(`${API_BASE}/financial/load-collections`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to fetch load collections');
    }
    return res.json();
  },

  async createLoadCollection(
    payload: LoadCollectionPayload,
    _actorUsername?: string
  ): Promise<LoadCollectionRecord> {
    const res = await authFetch(`${API_BASE}/financial/load-collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to record load collection');
    }
    return res.json();
  },

  async updateLoadCollection(
    id: string,
    payload: LoadCollectionPayload,
    _actorUsername?: string
  ): Promise<LoadCollectionRecord> {
    const res = await authFetch(`${API_BASE}/financial/load-collections/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to update load collection');
    }
    return res.json();
  },

  async deleteLoadCollection(
    id: string,
    adminPassword: string,
    _actorUsername?: string
  ): Promise<void> {
    const res = await authFetch(`${API_BASE}/financial/load-collections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Password': adminPassword,
      },
      body: JSON.stringify({ password: adminPassword }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to delete load collection');
    }
  },

  async getInstitutionalPdfDocuments(
    category: InstitutionalPdfCategory,
    signal?: AbortSignal
  ): Promise<InstitutionalPdfDocument[]> {
    const res = await authFetch(
      `${API_BASE}/institutional/${encodeURIComponent(category)}/documents`,
      { signal }
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to fetch archived PDFs');
    }
    return res.json();
  },

  async uploadInstitutionalPdfDocument(
    category: InstitutionalPdfCategory,
    payload: {
      title: string;
      reference_no?: string;
      date_issued: string;
      file: File;
    }
  ): Promise<InstitutionalPdfDocument> {
    const formData = new FormData();
    formData.append('title', payload.title.trim());
    if (payload.reference_no && payload.reference_no.trim()) {
      formData.append('reference_no', payload.reference_no.trim());
    }
    formData.append('date', payload.date_issued.trim());
    formData.append('file', payload.file, payload.file.name);

    const res = await authFetch(
      `${API_BASE}/institutional/${encodeURIComponent(category)}/documents`,
      {
        method: 'POST',
        body: formData,
      }
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to upload PDF document');
    }
    return res.json();
  },

  async fetchInstitutionalPdfBlob(
    category: InstitutionalPdfCategory,
    id: string,
    download = false,
    signal?: AbortSignal
  ): Promise<Blob> {
    const qs = download ? '?download=1' : '';
    const res = await authFetch(
      `${API_BASE}/institutional/${encodeURIComponent(category)}/documents/${encodeURIComponent(id)}/file${qs}`,
      { signal }
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to load PDF document');
    }
    return res.blob();
  },

  async deleteInstitutionalPdfDocument(
    category: InstitutionalPdfCategory,
    id: string,
    adminPassword: string
  ): Promise<void> {
    const res = await authFetch(
      `${API_BASE}/institutional/${encodeURIComponent(category)}/documents/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Password': adminPassword,
        },
        body: JSON.stringify({ password: adminPassword }),
      }
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to delete archived PDF');
    }
  },

  async getCalendarEvents(_actorUsername?: string): Promise<CalendarEvent[]> {
    const res = await authFetch(`${API_BASE}/general/deliverables`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to fetch calendar events');
    }
    return res.json();
  },

  async createCalendarEvent(
    payload: CalendarEventPayload,
    _actorUsername?: string
  ): Promise<CalendarEvent> {
    const res = await authFetch(`${API_BASE}/general/deliverables`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to create event');
    }
    return res.json();
  },

  async updateCalendarEvent(
    id: string,
    payload: CalendarEventPayload,
    _actorUsername?: string
  ): Promise<CalendarEvent> {
    const res = await authFetch(`${API_BASE}/general/deliverables/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to update event');
    }
    return res.json();
  },

  async updateCalendarEventStatus(
    id: string,
    status: CalendarEventStatus,
    occurrenceDate?: string,
    _actorUsername?: string
  ): Promise<CalendarEvent> {
    const res = await authFetch(`${API_BASE}/general/deliverables/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        occurrence_date: occurrenceDate || null,
      }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to update event status');
    }
    return res.json();
  },

  async deleteCalendarEvent(
    id: string,
    scope: 'single' | 'series' = 'series',
    date?: string,
    _actorUsername?: string
  ): Promise<void> {
    const params = new URLSearchParams({ scope });
    if (scope === 'single' && date) params.set('date', date);
    const res = await authFetch(
      `${API_BASE}/general/deliverables/${encodeURIComponent(id)}?${params.toString()}`,
      {
        method: 'DELETE',
      }
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to delete event');
    }
  },

  async getAssignedTasks(): Promise<AssignedTask[]> {
    const res = await authFetch(`${API_BASE}/general/tasks`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to fetch assigned tasks');
    }
    return res.json();
  },

  async getMyAssignedTasks(): Promise<AssignedTask[]> {
    const res = await authFetch(`${API_BASE}/general/tasks/mine`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to fetch my assigned tasks');
    }
    return res.json();
  },

  async createAssignedTask(payload: CreateAssignedTaskPayload): Promise<AssignedTask> {
    const res = await authFetch(`${API_BASE}/general/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to assign task');
    }
    return res.json();
  },

  async updateAssignedTask(id: string, payload: UpdateAssignedTaskPayload): Promise<AssignedTask> {
    const res = await authFetch(`${API_BASE}/general/tasks/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to update task');
    }
    return res.json();
  },

  async updateAssignedTaskStatus(
    id: string,
    payload: UpdateAssignedTaskStatusPayload
  ): Promise<AssignedTask> {
    const res = await authFetch(`${API_BASE}/general/tasks/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to update task status');
    }
    return res.json();
  },

  async updateAssignedTaskRemarks(id: string, personnel_remarks: string): Promise<AssignedTask> {
    const res = await authFetch(`${API_BASE}/general/tasks/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ personnel_remarks }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to save remarks');
    }
    return res.json();
  },

  async deleteAssignedTask(id: string): Promise<void> {
    const res = await authFetch(`${API_BASE}/general/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to delete task');
    }
  },

  async getAccountStatus(
    period?: string | null,
    _actorUsername?: string
  ): Promise<AccountStatusStoreResponse> {
    const qs = period ? `?period=${encodeURIComponent(period)}` : '';
    const res = await authFetch(`${API_BASE}/account-status${qs}`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to fetch account status records');
    }
    return res.json();
  },

  async parseAccountStatusWorkbook(
    file: File,
    _actorUsername?: string
  ): Promise<AccountStatusParsePreview> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    const res = await authFetch(`${API_BASE}/account-status/parse`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to parse Excel workbook');
    }
    return res.json();
  },

  async importAccountStatusRows(
    payload: AccountStatusImportPayload,
    _actorUsername?: string
  ): Promise<AccountStatusImportResponse> {
    const res = await authFetch(`${API_BASE}/account-status/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to import account status rows');
    }
    return res.json();
  },

  async updateAccountStatus(
    period: string,
    userCode: string,
    payload: UpdateAccountStatusPayload,
    _actorUsername?: string
  ): Promise<UpdateAccountStatusResponse> {
    const res = await authFetch(
      `${API_BASE}/account-status/${encodeURIComponent(period)}/${encodeURIComponent(userCode)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to update account status');
    }
    return res.json();
  },

  async deleteAccountStatusSnapshot(
    period: string,
    _actorUsername?: string,
    adminPassword?: string
  ): Promise<AccountStatusDeleteResponse> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminPassword) headers['X-Admin-Password'] = adminPassword;
    const res = await authFetch(`${API_BASE}/account-status/${encodeURIComponent(period)}`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({ password: adminPassword ?? '' }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || errBody.error || 'Failed to delete monthly snapshot');
    }
    return res.json();
  },

  async exportAccountStatusExcel(payload: {
    period: string;
    statusFilter: string;
    movementFilter: string;
    locationFilterLabel?: string;
    searchQuery: string;
    rows: Array<[string, string, string, string]>;
  }): Promise<{ blob: Blob; filename: string | null }> {
    const res = await authFetch(`${API_BASE}/account-status/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody.message || errBody.error || 'Failed to export account status Excel';
      throw new Error(`${res.status}:${msg}`);
    }
    const cd = res.headers.get('Content-Disposition') || '';
    const match = /filename="?([^";]+)"?/i.exec(cd);
    return {
      blob: await res.blob(),
      filename: match ? match[1] : null,
    };
  },
};
