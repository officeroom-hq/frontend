/**
 * Real roles/permissions calls to the Fastify contract (`/api/v1/roles`).
 *
 * Contract shape:
 *   GET /roles -> { data: { roles: Role[] } }
 *     Role = { id, name, display_name, permissions: string[] }
 *
 * The permission matrix is built from role grants (authenticated, no admin gate), so every
 * role that can view the departments page can see the matrix. The contract's separate
 * /permissions catalog (admin-only) is not required to render a role x permission grid.
 */
import { request } from './client';
import type { PermissionRow } from './types';

interface ContractRole {
  id: string;
  name: string;
  display_name: string;
  permissions: string[];
}

function mapContractRole(role: string): 'Owner' | 'Admin' | 'Manager' | 'Member' {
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

export async function getPermissionMatrix(): Promise<PermissionRow[]> {
  const body = await request<{ data?: { roles?: ContractRole[] } }>('GET', '/roles');
  const roles = body.data?.roles ?? [];

  // Invert role -> permissions into permission -> set of frontend roles that grant it.
  const granted = new Map<string, Set<'Owner' | 'Admin' | 'Manager' | 'Member'>>();
  for (const role of roles) {
    const feRole = mapContractRole(role.name);
    for (const perm of role.permissions ?? []) {
      let set = granted.get(perm);
      if (!set) {
        set = new Set();
        granted.set(perm, set);
      }
      set.add(feRole);
    }
  }

  return Array.from(granted.entries()).map(([name, has]) => ({
    id: name,
    label: name,
    grants: {
      Owner: has.has('Owner'),
      Admin: has.has('Admin'),
      Manager: has.has('Manager'),
      Member: has.has('Member'),
    },
  }));
}
