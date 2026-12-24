/**
 * Real department + membership calls to the Fastify contract (`/api/v1/departments*`).
 *
 * Contract shapes:
 *   GET    /departments              -> { data: { departments: Department[] } }
 *   POST   /departments              -> { data: { department } }
 *   GET    /departments/:id          -> { data: { department, members: User[] } }
 *   PUT    /departments/:id          -> { data: { department } }
 *   DELETE /departments/:id          -> { status, message }   (200 / 409)
 *   POST   /departments/:id/members  -> { status, message }   body { user_id }
 *   DELETE /departments/:id/members  -> { status, message }   body { user_id }
 *   POST   /admin/users              -> { data: { user } }    body { name, email, role, department_id }
 *
 * Note on org-wide member listing: the contract has no org-wide "list members" endpoint for
 * non-admin callers. GET /departments/:id returns that department's members (F03). When no
 * departmentId is supplied we reuse GET /admin/users (an implemented backend endpoint,
 * categorized under F05) because the existing DepartmentsPage lists all members; it requires
 * admin, so non-admin callers receive a 403. This crossover is documented in the phase report.
 */
import { request } from './client';
import type { Department, InviteInput, Member } from './types';

export const TONES: ('blue' | 'green' | 'purple' | 'orange' | 'amber' | 'teal' | 'indigo')[] = [
  'blue', 'green', 'purple', 'orange', 'amber', 'teal', 'indigo',
];

export function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part.charAt(0))
    .filter(Boolean)
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';
}

export function toneFor(id: string): (typeof TONES)[number] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  return TONES[Math.abs(hash) % TONES.length];
}

export function mapContractRole(role: string): Member['role'] {
  switch (role) {
    case 'hq_super_admin':
      return 'Owner';
    case 'hq_admin':
      return 'Admin';
    case 'branch_manager':
    case 'department_manager':
    case 'branch_it_admin':
      return 'Manager';
    default:
      return 'Member';
  }
}

export interface ContractDepartment {
  id: string;
  name: string;
  head_user_id: string | null;
  description: string | null;
  member_count: number;
  created_at: string;
}

export interface ContractUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department_id?: string | null;
  avatar_url?: string | null;
  is_active?: boolean;
}

export function toDepartment(d: ContractDepartment): Department {
  // NOTE: the contract list view does not include the head user's name, so head is ''.
  // activeWorkflows / activity are frontend-only fields not present in the contract.
  return {
    id: d.id,
    name: d.name,
    head: '',
    description: d.description ?? '',
    memberCount: d.member_count,
    activeWorkflows: 0,
    activity: 0,
    tone: toneFor(d.id),
  };
}

export function toMember(u: ContractUser): Member {
  return {
    id: u.id,
    fullName: u.name,
    email: u.email,
    initials: initials(u.name),
    tone: toneFor(u.id),
    role: mapContractRole(u.role),
    departmentId: u.department_id ?? '',
    departmentName: '',
    status: u.is_active === false ? 'Suspended' : 'Active',
    lastActive: '',
  };
}

export async function listDepartments(): Promise<Department[]> {
  const body = await request<{ data?: { departments?: ContractDepartment[] } }>(
    'GET',
    '/departments'
  );
  return (body.data?.departments ?? []).map(toDepartment);
}

export async function listMembers(departmentId?: string): Promise<Member[]> {
  if (departmentId) {
    const body = await request<{ data?: { members?: ContractUser[] } }>(
      'GET',
      `/departments/${departmentId}`
    );
    return (body.data?.members ?? []).map(toMember);
  }
  // Org-wide member listing via GET /admin/users (requires admin).
  const body = await request<{ data?: { users?: ContractUser[] } }>('GET', '/admin/users');
  return (body.data?.users ?? []).map(toMember);
}

export async function inviteMember(input: InviteInput): Promise<Member> {
  const roleMap: Record<Member['role'], string> = {
    Owner: 'hq_admin',
    Admin: 'hq_admin',
    Manager: 'department_manager',
    Member: 'staff',
  };
  const body = await request<{ data?: { user?: ContractUser } }>('POST', '/admin/users', {
    name: input.fullName,
    email: input.email,
    role: roleMap[input.role],
    department_id: input.departmentId,
  });
  const user = body.data?.user;
  if (!user) throw new Error('Invite response missing user.');
  return toMember(user);
}
