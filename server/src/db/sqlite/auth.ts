import type { PinRole, Role } from '@app/shared';
import { MAX_AGE_MS } from '../../auth/sessions';
import type { AuthRepo } from '../types';
import type { Ctx } from './rows';

/** Auth rows are outside the dataset, so they skip write() (no backup, no prune). */
export function createAuth({ get, all, run, transaction }: Ctx): AuthRepo {
  /** Deletes every QR link and the sessions opened from them. */
  const deleteQrLinks = () => {
    run('DELETE FROM sessions WHERE link_id IS NOT NULL');
    run('DELETE FROM qr_links');
  };
  return {
    async pinHashes() {
      const rows = all<{ role: PinRole; hash: string }>('SELECT role, hash FROM pins');
      return Object.fromEntries(rows.map((r) => [r.role, r.hash]));
    },
    async setPinHash(role, hash) {
      run(
        'INSERT INTO pins (role, hash) VALUES (?, ?) ON CONFLICT (role) DO UPDATE SET hash = excluded.hash',
        role,
        hash,
      );
    },
    async createSession(tokenHash, role, linkId, memberId) {
      run(
        'INSERT INTO sessions (token_hash, role, link_id, member_id, created_at) VALUES (?, ?, ?, ?, ?)',
        tokenHash,
        role,
        linkId ?? null,
        memberId ?? null,
        new Date().toISOString(),
      );
    },
    async session(tokenHash) {
      // Too old = gone. The QR link itself has no age limit.
      run(
        'DELETE FROM sessions WHERE token_hash = ? AND created_at < ?',
        tokenHash,
        new Date(Date.now() - MAX_AGE_MS).toISOString(),
      );
      const row = get<{ role: Role; member_id: string | null; name: string | null }>(
        `SELECT s.role, s.member_id, m.name FROM sessions s
         LEFT JOIN team_members m ON m.id = s.member_id AND m.archived = 0
         WHERE s.token_hash = ?`,
        tokenHash,
      );
      if (!row) return null;
      if (row.member_id === null) return { role: row.role };
      if (row.name === null) return null; // the member is archived or gone
      return { role: row.role, member: { id: row.member_id, name: row.name } };
    },
    async deleteSession(tokenHash) {
      run('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
    },
    async deleteSessions(role, keep = '') {
      run(
        `DELETE FROM sessions
         WHERE role = ? AND token_hash != ? AND link_id IS NULL AND member_id IS NULL`,
        role,
        keep,
      );
    },
    async memberPins() {
      return all<{ memberId: string; hash: string; archived: number | null }>(
        `SELECT p.member_id AS memberId, p.hash, m.archived FROM member_pins p
         JOIN team_members m ON m.id = p.member_id`, // a PIN whose member is gone is ignored
      ).map((r) => ({ memberId: r.memberId, hash: r.hash, archived: r.archived !== 0 }));
    },
    async setMemberPinHash(memberId, hash) {
      run(
        `INSERT INTO member_pins (member_id, hash) VALUES (?, ?)
         ON CONFLICT (member_id) DO UPDATE SET hash = excluded.hash`,
        memberId,
        hash,
      );
    },
    async deleteMemberSessions(memberId) {
      run('DELETE FROM sessions WHERE member_id = ?', memberId);
    },
    async deleteMemberAuth(memberId) {
      transaction(() => {
        run('DELETE FROM sessions WHERE member_id = ?', memberId);
        run('DELETE FROM member_pins WHERE member_id = ?', memberId);
      });
    },
    async qrLink() {
      return (
        get<{ id: string; createdAt: string }>(
          'SELECT id, created_at AS createdAt FROM qr_links ORDER BY created_at DESC LIMIT 1',
        ) ?? null
      );
    },
    async setQrLink(id, tokenHash) {
      const createdAt = new Date().toISOString();
      transaction(() => {
        deleteQrLinks();
        run(
          'INSERT INTO qr_links (id, token_hash, created_at) VALUES (?, ?, ?)',
          id,
          tokenHash,
          createdAt,
        );
      });
      return { id, createdAt };
    },
    async deleteQrLink() {
      transaction(deleteQrLinks);
    },
    async qrLinkId(tokenHash) {
      return (
        get<{ id: string }>('SELECT id FROM qr_links WHERE token_hash = ?', tokenHash)?.id ?? null
      );
    },
  };
}
