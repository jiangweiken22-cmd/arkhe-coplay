import { and, eq } from "drizzle-orm";
import { pointAccounts, pointLedger } from "@db/schema";
import { pointsForSource, type PointSourceKey } from "@contracts/economy";
import { getDb } from "../queries/connection";

function databaseErrno(error: unknown) {
  let current = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth++) {
    const candidate = current as { errno?: unknown; cause?: unknown };
    if (typeof candidate.errno === "number") return candidate.errno;
    current = candidate.cause;
  }
  return undefined;
}

function isRetryablePointConflict(error: unknown) {
  // Duplicate source means another request won the idempotency race. Deadlocks and
  // lock waits can also occur when independent rewards lock the same account.
  return [1062, 1205, 1213].includes(databaseErrno(error) ?? 0);
}

export async function awardPoints(input: {
  userId: number | null | undefined;
  sourceKey: PointSourceKey;
  sourceId: string | number;
  note: string;
}) {
  if (!input.userId) return { awarded: false, balance: 0, points: 0 };
  const points = pointsForSource(input.sourceKey);
  if (points <= 0) return { awarded: false, balance: 0, points: 0 };
  const sourceId = String(input.sourceId);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await getDb().transaction(async tx => {
        await tx.insert(pointAccounts).values({ userId: input.userId!, balance: 0, lifetimeEarned: 0 }).onDuplicateKeyUpdate({ set: { userId: input.userId! } });
        const [account] = await tx.select().from(pointAccounts).where(eq(pointAccounts.userId, input.userId!)).limit(1).for("update");
        if (!account) throw new Error("积分账户初始化失败");
        const [existing] = await tx.select({ id: pointLedger.id }).from(pointLedger).where(and(
          eq(pointLedger.userId, input.userId!),
          eq(pointLedger.sourceKey, input.sourceKey),
          eq(pointLedger.sourceId, sourceId),
        )).limit(1);
        if (existing) return { awarded: false, balance: account.balance, points: 0 };
        const balance = account.balance + points;
        await tx.insert(pointLedger).values({
          userId: input.userId!,
          sourceKey: input.sourceKey,
          sourceId,
          delta: points,
          balanceAfter: balance,
          note: input.note.slice(0, 240),
        });
        await tx.update(pointAccounts).set({ balance, lifetimeEarned: account.lifetimeEarned + points }).where(eq(pointAccounts.userId, input.userId!));
        return { awarded: true, balance, points };
      });
    } catch (error) {
      if (!isRetryablePointConflict(error) || attempt === 4) throw error;
      // The conflicting transaction has rolled back this attempt. Re-read the
      // locked account and unique source in a fresh transaction before answering.
      await new Promise(resolve => setTimeout(resolve, 10 * (attempt + 1)));
    }
  }
  throw new Error("积分入账重试次数已用尽");
}
