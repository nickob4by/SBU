import {
  CollectionEfficiencyData,
  ExecutiveSummary,
  FinancialReport,
  InstitutionalDoc,
  CommitteeMember,
  SbuCoordinator,
  McoAccount,
  Project,
  ServiceMemo,
  TravelSchedule,
  BarangayVisit,
} from './types';
import { API_BASE as BASE_HOST } from './config/apiConfig';

const API_BASE = `${BASE_HOST}/api`;

export const api = {
  async getDashboardStats(): Promise<ExecutiveSummary> {
    const res = await fetch(`${API_BASE}/dashboard/stats`);
    if (!res.ok) throw new Error('Failed to fetch dashboard stats');
    return res.json();
  },

  async getTechnicalSummary() {
    const res = await fetch(`${API_BASE}/technical/summary`);
    if (!res.ok) throw new Error('Failed to fetch technical summary');
    return res.json();
  },

  async getServiceMemos(): Promise<ServiceMemo[]> {
    const res = await fetch(`${API_BASE}/technical/memos`);
    if (!res.ok) throw new Error('Failed to fetch service memos');
    return res.json();
  },

  async createServiceMemo(data: {
    memo_number: string;
    title: string;
    incident_description: string;
    location: string;
    reported_by: string;
    severity: string;
    assigned_technician: string;
  }): Promise<ServiceMemo> {
    const res = await fetch(`${API_BASE}/technical/memos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to create service memo');
    return res.json();
  },

  async updateMemoStatus(id: string, status: string, resolution_notes?: string): Promise<ServiceMemo> {
    const res = await fetch(`${API_BASE}/technical/memos/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, resolution_notes }),
    });
    if (!res.ok) throw new Error('Failed to update memo status');
    return res.json();
  },

  async getTravelSchedules(): Promise<TravelSchedule[]> {
    const res = await fetch(`${API_BASE}/technical/travels`);
    if (!res.ok) throw new Error('Failed to fetch travel schedules');
    return res.json();
  },

  async createTravelSchedule(data: {
    title: string;
    destination: string;
    barangay: string;
    departure_date: string;
    return_date: string;
    team_members: string[];
    purpose: string;
  }): Promise<TravelSchedule> {
    const res = await fetch(`${API_BASE}/technical/travels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to create travel schedule');
    return res.json();
  },

  async getBarangayVisits(): Promise<BarangayVisit[]> {
    const res = await fetch(`${API_BASE}/technical/barangay-visits`);
    if (!res.ok) throw new Error('Failed to fetch barangay visits');
    return res.json();
  },

  async createBarangayVisit(data: {
    barangay: string;
    municipality: string;
    coordinator: string;
    purpose: string;
    mco_count_visited: number;
    key_findings: string;
  }): Promise<BarangayVisit> {
    const res = await fetch(`${API_BASE}/technical/barangay-visits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to create barangay visit');
    return res.json();
  },

  async getMcoAccounts(): Promise<McoAccount[]> {
    const res = await fetch(`${API_BASE}/technical/accounts`);
    if (!res.ok) throw new Error('Failed to fetch MCO accounts');
    return res.json();
  },

  async toggleAccountTag(id: string, status: 'Active' | 'Dormant'): Promise<McoAccount> {
    const res = await fetch(`${API_BASE}/technical/accounts/${id}/tag`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error('Failed to update account tag');
    return res.json();
  },

  async getFinancialReports(): Promise<FinancialReport> {
    const res = await fetch(`${API_BASE}/financial/reports`);
    if (!res.ok) throw new Error('Failed to fetch financial reports');
    return res.json();
  },

  async getCollectionEfficiency(): Promise<CollectionEfficiencyData> {
    const res = await fetch(`${API_BASE}/financial/collection-efficiency`);
    if (!res.ok) throw new Error('Failed to fetch collection efficiency');
    return res.json();
  },

  async getInstitutionalAll(): Promise<{
    committee_members: CommitteeMember[];
    coordinators: SbuCoordinator[];
    documents: InstitutionalDoc[];
  }> {
    const res = await fetch(`${API_BASE}/institutional/all`);
    if (!res.ok) throw new Error('Failed to fetch institutional data');
    return res.json();
  },

  async getProjects(): Promise<Project[]> {
    const res = await fetch(`${API_BASE}/general/projects`);
    if (!res.ok) throw new Error('Failed to fetch projects');
    return res.json();
  },

  async createProject(data: {
    name: string;
    location: string;
    capacity_kwp: number;
    date_implemented: string;
    batch: string;
    status: string;
  }): Promise<Project> {
    const res = await fetch(`${API_BASE}/general/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to create project');
    return res.json();
  },
};
