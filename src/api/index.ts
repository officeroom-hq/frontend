import type { Api } from './types';
import { mockApi } from './mocks';
import { officeMockApi } from './mocks.office';
import {
  signIn as realSignIn,
  register as realRegister,
  requestPasswordReset as realRequestPasswordReset,
  getCurrentUser as realGetCurrentUser,
  logout as realLogout,
} from './auth-api';
import {
  generateWorkspacePlan as realGenerateWorkspacePlan,
  acceptWorkspacePlan as realAcceptWorkspacePlan,
  getSetupStatus as realGetSetupStatus,
} from './setup-api';
import {
  getDashboard as realGetDashboard,
  getDashboardActivity as realGetDashboardActivity,
} from './dashboard-api';
import {
  listDepartments as realListDepartments,
  listMembers as realListMembers,
  inviteMember as realInviteMember,
} from './departments-api';
import {
  getAdminUsers as realGetAdminUsers,
  getAdminUser as realGetAdminUser,
  updateAdminUser as realUpdateAdminUser,
  deactivateAdminUser as realDeactivateAdminUser,
  reactivateAdminUser as realReactivateAdminUser,
  getStorageStats as realGetStorageStats,
  updateOrganization as realUpdateOrganization,
} from './admin-api';
import {
  listChannels as realListChannels,
  createConversation as realCreateConversation,
  listMessages as realListMessages,
  sendMessage as realSendMessage,
  markConversationRead as realMarkConversationRead,
} from './messaging-api';
import { getPermissionMatrix as realGetPermissionMatrix } from './roles-api';

/**
 * The single place components get data from.
 * Auth, setup-wizard, departments, and roles/permissions methods call the real
 * Fastify backend; everything else stays mocked until its feature phase is wired.
 * Components do not change.
 */
export const api: Api = {
  ...mockApi,
  ...officeMockApi,
  signIn: realSignIn,
  register: realRegister,
  requestPasswordReset: realRequestPasswordReset,
  getCurrentUser: realGetCurrentUser,
  logout: realLogout,
  generateWorkspacePlan: realGenerateWorkspacePlan,
  acceptWorkspacePlan: realAcceptWorkspacePlan,
  getSetupStatus: realGetSetupStatus,
  listDepartments: realListDepartments,
  listMembers: realListMembers,
  inviteMember: realInviteMember,
  getPermissionMatrix: realGetPermissionMatrix,
  getAdminUsers: realGetAdminUsers,
  getAdminUser: realGetAdminUser,
  updateAdminUser: realUpdateAdminUser,
  deactivateAdminUser: realDeactivateAdminUser,
  reactivateAdminUser: realReactivateAdminUser,
  getStorageStats: realGetStorageStats,
  updateOrganization: realUpdateOrganization,
  getDashboard: realGetDashboard,
  getDashboardActivity: realGetDashboardActivity,
  listChannels: realListChannels,
  createConversation: realCreateConversation,
  listMessages: realListMessages,
  sendMessage: realSendMessage,
  markConversationRead: realMarkConversationRead,
};

export type * from './types';
