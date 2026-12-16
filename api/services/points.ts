import { and, eq } from "drizzle-orm";
import { pointAccounts, pointLedger } from "@db/schema";
import { pointsForSource, type PointSourceKey } from "@contracts/economy";
import { getDb } from "../queries/connection";

function databaseErrorCode(error: unknown): string | undefined {
  let current = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === "string") return candidate.code;
    current = candidate.cause;
  }
  return undefined;
}

function isRetryablePointConflict(error: unknown) {
  const code = databaseErrorCode(error) ?? "";
  return (
    code === "SQLITE_BUSY" ||
    code === "SQLITE_LOCKED" ||
    code.startsWith("SQLITE_CONSTRAINT")
  );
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
      return getDb().transaction((tx) => {
        tx.insert(pointAccounts)
          .values({ userId: input.userId!, balance: 0, lifetimeEarned: 0 })
          .onConflictDoNothing({ target: pointAccounts.userId })
          .run();
        const account = tx
          .select()
          .from(pointAccounts)
          .where(eq(pointAccounts.userId, input.userId!))
          .limit(1)
          .get();
        if (!account) throw new Error("积分账户初始化失败");
        const existing = tx
          .select({ id: pointLedger.id })
          .from(pointLedger)
          .where(
            and(
              eq(pointLedger.userId, input.userId!),
              eq(pointLedger.sourceKey, input.sourceKey),
              eq(pointLedger.sourceId, sourceId),
            ),
          )
          .limit(1)
          .get();
        if (existing) return { awarded: false, balance: account.balance, points: 0 };
        const balance = account.balance + points;
        tx.insert(pointLedger)
          .values({
            userId: input.userId!,
            sourceKey: input.sourceKey,
            sourceId,
            delta: points,
            balanceAfter: balance,
            note: input.note.slice(0, 240),
          })
          .run();
        tx.update(pointAccounts)
          .set({
            balance,
            lifetimeEarned: account.lifetimeEarned + points,
            updatedAt: new Date(),
          })
          .where(eq(pointAccounts.userId, input.userId!))
          .run();
        return { awarded: true, balance, points };
      });
    } catch (error) {
      if (!isRetryablePointConflict(error) || attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
    }
  }
  throw new Error("积分入账重试次数已用尽");
}
