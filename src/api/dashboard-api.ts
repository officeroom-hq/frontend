/**
 * Real dashboard calls to the Fastify contract (`/api/v1/dashboard*`).
 *
 * Contract shapes:
 *   GET /dashboard -> { data: { pending_approvals, overdue_reports, active_members,
 *       recent_activity: AuditLog[], ai_insights: [{type, message, severity}],
 *       department_metrics: [{department_id, department_name, report_submission_rate,
 *       active_members}] } }
 *   GET /dashboard/activity -> { data: { items: AuditLog[], meta: PaginationMeta } }
 *       query: page, per_page, department_id (admin filter)
 */
import { request } from './client';
import type { AuditLog, DashboardData, PaginationMeta } from './types';

interface ActivityResponse {
  items: AuditLog[];
  meta: PaginationMeta;
}

export async function getDashboard(): Promise<DashboardData> {
  const body = await request<{ data?: DashboardData }>('GET', '/dashboard');
  const data = body.data;
  if (!data) throw new Error('Dashboard response missing data.');
  return data;
}

export async function getDashboardActivity(query: {
  page?: number;
  per_page?: number;
  department_id?: string;
} = {}): Promise<{ items: AuditLog[]; meta: PaginationMeta }> {
  const body = await request<{ data?: ActivityResponse }>('GET', '/dashboard/activity', undefined, {
    page: query.page,
    per_page: query.per_page,
    department_id: query.department_id,
  });
  const data = body.data;
  return {
    items: data?.items ?? [],
    meta: data?.meta ?? { current_page: 1, per_page: 20, total: 0, last_page: 1 },
  };
}
