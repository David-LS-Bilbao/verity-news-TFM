import type { ListUsersResult, UserRecord } from 'firebase-admin/auth';
import type { AdminDirectory, DirectoryUser } from '../../application/admin/admin-dashboard.types';
import { AdminReadError } from '../../application/admin/admin-dashboard.types';

export interface FirebaseDirectoryClient { listUsers(limit: number, pageToken?: string): Promise<ListUsersResult>; getUser(uid: string): Promise<UserRecord> }
function selected(user: UserRecord): DirectoryUser {
  if (!user || typeof user.uid !== 'string' || typeof user.emailVerified !== 'boolean' || typeof user.disabled !== 'boolean' || !Array.isArray(user.providerData)) throw new AdminReadError(503, 'IDENTITY_UNAVAILABLE');
  return { uid: user.uid, email: typeof user.email === 'string' ? user.email : null,
    displayName: typeof user.displayName === 'string' ? user.displayName : null,
    providers: [...new Set(user.providerData.map(provider => provider.providerId).filter(id => typeof id === 'string' && id.length <= 80))],
    emailVerified: user.emailVerified, disabled: user.disabled, admin: user.customClaims?.admin === true };
}
export class FirebaseAdminReader implements AdminDirectory {
  constructor(private readonly client: FirebaseDirectoryClient) {}
  async list(limit: number, pageToken?: string) {
    try { const page = await this.client.listUsers(limit, pageToken); return { users: page.users.map(selected), ...(page.pageToken ? { pageToken: page.pageToken } : {}) }; }
    catch (error) { if (typeof error === 'object' && error && 'code' in error && error.code === 'auth/invalid-page-token') throw new AdminReadError(400, 'VALIDATION_ERROR'); throw new AdminReadError(503, 'IDENTITY_UNAVAILABLE'); }
  }
  async get(uid: string) {
    try { return selected(await this.client.getUser(uid)); }
    catch (error) { if (typeof error === 'object' && error && 'code' in error && error.code === 'auth/user-not-found') throw new AdminReadError(404, 'NOT_FOUND'); throw new AdminReadError(503, 'IDENTITY_UNAVAILABLE'); }
  }
}
