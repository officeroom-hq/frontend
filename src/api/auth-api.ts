/**
 * Real auth calls to the Fastify contract (`/api/v1/auth/*`).
 * Returns parsed contract envelope data; the caller (session) owns token storage.
 */
import { request } from './client';
import type { User } from './types';

export interface AuthResult {
  token: string;
  user: User;
  organization: { id: string; name: string; industry?: string | null; setup_complete?: boolean };
}

function mapContractRole(role: string): User['role'] {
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

function initials(fullName: string): string {
  return fullName
    .split(' ')
    .map((part) => part.charAt(0))
    .filter(Boolean)
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';
}

const TONES: User['tone'][] = ['blue', 'green', 'purple', 'orange', 'amber', 'teal', 'indigo'];
function toneFor(id: string): User['tone'] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  return TONES[Math.abs(hash) % TONES.length];
}

function mapContractUser(contract: {
  id: string;
  name: string;
  email: string;
  role: string;
  department_id?: string | null;
  avatar_url?: string | null;
}): User {
  return {
    id: contract.id,
    fullName: contract.name,
    email: contract.email,
    initials: initials(contract.name),
    role: mapContractRole(contract.role),
    tone: toneFor(contract.id),
    departmentId: contract.department_id ?? undefined,
    location: '',
  };
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const body = await request<{ data?: { token?: string; user?: unknown; organization?: unknown } }>(
    'POST',
    '/auth/login',
    { email, password }
  );
  const data = body.data;
  if (!data?.token || !data.user) {
    throw new Error('Login response missing token or user.');
  }
  return {
    token: data.token,
    user: mapContractUser(data.user as { id: string; name: string; email: string; role: string; department_id?: string | null; avatar_url?: string | null }),
    organization: (data.organization as { id: string; name: string; industry?: string | null; setup_complete?: boolean }) ?? { id: '', name: '' },
  };
}

export async function register(input: {
  fullName: string;
  email: string;
  password: string;
  confirm: string;
  businessName: string;
  industry: string;
}): Promise<AuthResult> {
  const body = await request<{ data?: { token?: string; user?: unknown; organization?: unknown } }>(
    'POST',
    '/auth/register',
    {
      organization_name: input.businessName,
      industry: input.industry,
      name: input.fullName,
      email: input.email,
      password: input.password,
      password_confirmation: input.confirm,
    }
  );
  const data = body.data;
  if (!data?.token || !data.user) {
    throw new Error('Registration response missing token or user.');
  }
  return {
    token: data.token,
    user: mapContractUser(data.user as { id: string; name: string; email: string; role: string; department_id?: string | null; avatar_url?: string | null }),
    organization: (data.organization as { id: string; name: string; industry?: string | null; setup_complete?: boolean }) ?? { id: '', name: '' },
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  await request<{ data?: unknown }>('POST', '/auth/password/forgot', { email });
}

/**
 * GET /auth/me — verifies the bearer token against the backend and returns the
 * current user profile. Used on app mount to rehydrate the session from the
 * real backend rather than trusting localStorage alone.
 */
export async function getCurrentUser(): Promise<User> {
  const body = await request<{ data?: { user?: unknown } }>('GET', '/auth/me');
  const data = body.data;
  if (!data?.user) {
    throw new Error('Current user response missing user.');
  }
  return mapContractUser(data.user as { id: string; name: string; email: string; role: string; department_id?: string | null; avatar_url?: string | null });
}

export async function logout(): Promise<void> {
  try {
    await request<{ data?: unknown }>('POST', '/auth/logout');
  } finally {
    // token cleared by the session layer
  }
}
