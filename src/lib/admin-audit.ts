import prisma from '@/lib/db';
import { createLogger } from '@/lib/logger';
import { Prisma } from '../../generated/prisma/client';

const log = createLogger('admin:audit');

export type AdminAuditLogInput = {
  actorId: string;
  action: string;
  targetType?: string;
  // String so cuid user ids and int media/annotation ids both fit.
  targetId?: string;
  // Plain JSON-serializable values only (primitives/arrays/plain objects);
  // the helper round-trips through JSON so the stored value is always plain.
  metadata?: Record<string, unknown>;
};

/**
 * Write an admin audit row. Never throws to the caller: audit failures
 * (including the table not being applied yet) are logged and swallowed so
 * the audited mutation's response is unaffected.
 */
export async function logAdminAction(input: AdminAuditLogInput): Promise<void> {
  try {
    const metadata = input.metadata
      ? (JSON.parse(JSON.stringify(input.metadata)) as Prisma.InputJsonValue)
      : Prisma.DbNull;
    await prisma.adminAuditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata,
      },
    });
  } catch (error) {
    log.error('Failed to write admin audit log', error);
  }
}
