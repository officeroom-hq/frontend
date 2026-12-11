/**
 * Real admin control-panel calls to the Fastify contract (`/api/v1/admin*`).
 *
 * Contract shapes:
 *   GET    /admin/users            -> { data: { users: User[], meta: PaginationMeta } }
 *       query: page, per_page, department_id, role, is_active
 *   GET    /admin/users/:id        -> { data: { user } }
 *   PUT    /admin/users/:id        -> { data: { user } }  body { name?, department_id? }
 *   POST   /admin/users/:id/deactivate -> { status, message }
 *   POST   /admin/users/:id/reactivate -> { data: { user } }
 *   GET    /admin/storage          -> { data: StorageStats }
 *   PUT    /admin/organization     -> { data: { organization } }  body { name?, industry?, logo_url? }  (HQ Super Admin only)
 *
 * inviteMember already lives in departments-api.ts (POST /admin/users).
 */
import { request } from './client';
import type { StorageStats, User } from './types';
import { ContractUser, initials, mapContractRole, toneFor } from './departments-api';

interface ContractStorageStats {
  total_bytes_used: number;
  total_files: number;
  by_department: Array<{
    department_id: string | null;
    department_name: string;
    bytes_used: number;
    file_count: number;
  }>;
}

interface ContractOrganization {
  id: string;
  name: string;
  industry?: string | null;
  description?: string | null;
  logo_url?: string | null;
  setup_complete?: boolean;
  created_at?: string;
}

export interface AdminUserQuery {
  page?: number;
  per_page?: number;
  department_id?: string;
  role?: string;
  is_active?: boolean;
}

interface PaginatedUsers {
  users: ContractUser[];
  meta: { current_page: number; per_page: number; total: number; last_page: number };
}

function toUser(u: ContractUser): User {
  return {
    id: u.id,
    fullName: u.name,
    email: u.email,
    initials: initials(u.name),
    tone: toneFor(u.id),
    role: mapContractRole(u.role),
    departmentId: u.department_id ?? undefined,
    location: '',
  };
}

export async function getAdminUsers(query: AdminUserQuery = {}): Promise<{ users: User[]; meta: PaginatedUsers['meta'] }> {
  const body = await request<{ data?: PaginatedUsers }>('GET', '/admin/users', undefined, {
    page: query.page,
    per_page: query.per_page,
    department_id: query.department_id,
    role: query.role,
    is_active: query.is_active,
  });
  const data = body.data;
  return {
    users: (data?.users ?? []).map(toUser),
    meta: data?.meta ?? { current_page: 1, per_page: 20, total: 0, last_page: 1 },
  };
}

export async function getAdminUser(userId: string): Promise<User> {
  const body = await request<{ data?: { user?: ContractUser } }>('GET', `/admin/users/${userId}`);
  const user = body.data?.user;
  if (!user) throw new Error('Admin user response missing user.');
  return toUser(user);
}

export async function updateAdminUser(userId: string, input: { name?: string; department_id?: string | null }): Promise<User> {
  const body = await request<{ data?: { user?: ContractUser } }>('PUT', `/admin/users/${userId}`, input);
  const user = body.data?.user;
  if (!user) throw new Error('Admin user update response missing user.');
  return toUser(user);
}

export async function deactivateAdminUser(userId: string): Promise<void> {
  await request<{ data?: unknown }>('POST', `/admin/users/${userId}/deactivate`);
}

export async function reactivateAdminUser(userId: string): Promise<User> {
  const body = await request<{ data?: { user?: ContractUser } }>('POST', `/admin/users/${userId}/reactivate`);
  const user = body.data?.user;
  if (!user) throw new Error('Admin user reactivate response missing user.');
  return toUser(user);
}

export async function getStorageStats(): Promise<StorageStats> {
  const body = await request<{ data?: ContractStorageStats }>('GET', '/admin/storage');
  const data = body.data;
  if (!data) throw new Error('Storage stats response missing data.');
  return {
    total_bytes_used: data.total_bytes_used,
    total_files: data.total_files,
    by_department: data.by_department.map((d) => ({
      department_id: d.department_id,
      department_name: d.department_name,
      bytes_used: d.bytes_used,
      file_count: d.file_count,
    })),
  };
}

export async function updateOrganization(input: {
  name?: string;
  industry?: string;
  logo_url?: string | null;
}): Promise<ContractOrganization> {
  const body = await request<{ data?: { organization?: ContractOrganization } }>('PUT', '/admin/organization', input);
  const organization = body.data?.organization;
  if (!organization) throw new Error('Organization update response missing organization.');
  return organization;
}
