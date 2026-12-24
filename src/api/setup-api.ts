/**
 * Real setup-wizard calls to the Fastify contract (`/api/v1/setup/*`).
 *
 * Wire shape (contract exact):
 *   POST /setup/generate  body { description } -> { data: { departments, roles, templates_suggested } }
 *   POST /setup/confirm   body { departments: [{name, permissions}], roles: string[], apply_templates?: string[] } -> { data: { organization } }
 *   GET  /setup/status    -> { data: { setup_complete, steps_completed, steps_remaining } }
 *
 * The WorkspacePlan UI type does not model the contract-required `roles` and
 * per-department `permissions`, so the raw AI proposal is carried between
 * generate and accept so the confirm payload stays contract-exact.
 */
import { request } from './client';
import type { SetupInput, WorkspacePlan } from './types';

interface SetupProposalRaw {
  departments?: unknown[];
  roles?: unknown[];
  templates_suggested?: unknown[];
}

interface CarriedProposal {
  departments: Array<{ name: string; permissions: string[] }>;
  roles: string[];
  templates_suggested: string[];
}

interface ConfirmResult {
  organization?: { id?: string; name?: string } | null;
}

interface StatusResult {
  setup_complete?: boolean;
  steps_completed?: unknown[];
  steps_remaining?: unknown[];
}

function buildDescription(input: SetupInput): string {
  const { business, teamSize, departments, goals } = input;
  return [
    `Business: ${business.name} (${business.sector}) in ${business.city}, ${business.state}.`,
    `Company size: ${business.size}.`,
    `Team size: ${teamSize} people.`,
    `Departments: ${departments.join(', ')}.`,
    `Goals: ${goals.join(', ')}.`,
  ].join(' ');
}

/**
 * Maps AI-generated role names to the contract's 7 valid roles.
 * The contract only accepts: hq_super_admin, hq_admin, branch_manager,
 * department_manager, branch_it_admin, staff, guest.
 */
function mapRoleToContract(role: string): string | null {
  const r = role.toLowerCase().trim();
  const mapping: Record<string, string> = {
    'ceo': 'hq_super_admin',
    'founder': 'hq_super_admin',
    'owner': 'hq_super_admin',
    'hq_super_admin': 'hq_super_admin',
    'admin': 'hq_admin',
    'administrator': 'hq_admin',
    'hq_admin': 'hq_admin',
    'manager': 'branch_manager',
    'branch manager': 'branch_manager',
    'branch_manager': 'branch_manager',
    'department manager': 'department_manager',
    'department_manager': 'department_manager',
    'dept manager': 'department_manager',
    'it admin': 'branch_it_admin',
    'it administrator': 'branch_it_admin',
    'branch it admin': 'branch_it_admin',
    'branch_it_admin': 'branch_it_admin',
    'it': 'branch_it_admin',
    'staff': 'staff',
    'employee': 'staff',
    'worker': 'staff',
    'member': 'staff',
    'guest': 'guest',
    'visitor': 'guest',
  };
  return mapping[r] ?? null;
}

/** The raw AI proposal, carried between generate and accept. */
let lastProposal: CarriedProposal | null = null;

export async function generateWorkspacePlan(input: SetupInput): Promise<WorkspacePlan> {
  const description = buildDescription(input);
  const body = await request<{ data?: SetupProposalRaw | null }>('POST', '/setup/generate', { description });
  const data = body.data;
  if (!data || !Array.isArray(data.departments)) {
    throw new Error('Setup generation returned no departments.');
  }
  const proposal: CarriedProposal = {
    departments: data.departments.map((d) => ({
      name: String((d as { name?: unknown })?.name ?? ''),
      permissions: Array.isArray((d as { suggested_permissions?: unknown })?.suggested_permissions)
        ? (d as { suggested_permissions: unknown[] }).suggested_permissions.filter((p): p is string => typeof p === 'string')
        : [],
    })),
    roles: Array.isArray(data.roles)
      ? data.roles.filter((r): r is string => typeof r === 'string')
      : [],
    templates_suggested: Array.isArray(data.templates_suggested)
      ? data.templates_suggested.filter((t): t is string => typeof t === 'string')
      : [],
  };
  lastProposal = proposal;
  return toWorkspacePlan(input, proposal);
}

function toWorkspacePlan(input: SetupInput, proposal: CarriedProposal): WorkspacePlan {
  return {
    departments: proposal.departments.map((d) => ({
      name: d.name,
      lead: '',
      purpose: `Runs ${d.name.toLowerCase()} workflows and keeps the shared files for the team.`,
      folders: ['Working files', 'Reports', 'Archive'],
    })),
    goals: input.goals.length ? input.goals : proposal.templates_suggested,
    rationale: `Proposed structure for ${input.business.name}, a ${input.business.size} team in ${input.business.city}.`,
  };
}

export async function acceptWorkspacePlan(plan: WorkspacePlan): Promise<{ workspaceId: string }> {
  const proposal = lastProposal;
  if (!proposal) {
    throw new Error('No setup proposal to accept. Generate a plan first.');
  }

  // Map AI-generated role names to valid contract roles
  const contractRoles = proposal.roles
    .map((role) => mapRoleToContract(role))
    .filter((role): role is string => role !== null);

  // Ensure at least one valid role exists
  const finalRoles = contractRoles.length > 0 ? contractRoles : ['staff'];

  const body = {
    departments: plan.departments.map((d) => ({
      name: d.name,
      permissions: proposal.departments.find((p) => p.name === d.name)?.permissions ?? [],
    })),
    roles: finalRoles,
    apply_templates: proposal.templates_suggested,
  };
  const res = await request<{ data?: ConfirmResult | null }>('POST', '/setup/confirm', body);
  lastProposal = null;
  return { workspaceId: res.data?.organization?.id ?? '' };
}

export async function getSetupStatus(): Promise<{
  setup_complete: boolean;
  steps_completed: string[];
  steps_remaining: string[];
}> {
  const body = await request<{ data?: StatusResult | null }>('GET', '/setup/status');
  const data = body.data ?? {};
  return {
    setup_complete: data.setup_complete ?? false,
    steps_completed: Array.isArray(data.steps_completed)
      ? data.steps_completed.filter((s): s is string => typeof s === 'string')
      : [],
    steps_remaining: Array.isArray(data.steps_remaining)
      ? data.steps_remaining.filter((s): s is string => typeof s === 'string')
      : [],
  };
}
