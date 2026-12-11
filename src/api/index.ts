import type { Api } from './types';
import { mockApi } from './mocks';
import { officeMockApi } from './mocks.office';
import { signIn as realSignIn, register as realRegister, requestPasswordReset as realRequestPasswordReset } from './auth-api';
import {
  generateWorkspacePlan as realGenerateWorkspacePlan,
  acceptWorkspacePlan as realAcceptWorkspacePlan,
  getSetupStatus as realGetSetupStatus,
} from './setup-api';

/**
 * The single place components get data from.
 * Auth and setup-wizard methods call the real Fastify backend; everything else
 * stays mocked until its feature phase is wired. Components do not change.
 */
export const api: Api = {
  ...mockApi,
  ...officeMockApi,
  signIn: realSignIn,
  register: realRegister,
  requestPasswordReset: realRequestPasswordReset,
  generateWorkspacePlan: realGenerateWorkspacePlan,
  acceptWorkspacePlan: realAcceptWorkspacePlan,
  getSetupStatus: realGetSetupStatus,
};

export type * from './types';
