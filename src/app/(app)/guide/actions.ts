"use server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { guideProgress } from "@/db/schema";
import { userWithAccessOrNull } from "@/lib/auth/session";

export type GuideProgressState = {
  startedAt: string[];
  completedAt: string[];
  ignoredAt: string[];
  lastGuide: string | null;
  lastStep: number;
};

const empty: GuideProgressState = {
  startedAt: [],
  completedAt: [],
  ignoredAt: [],
  lastGuide: null,
  lastStep: 0,
};

export async function loadGuideProgressAction(): Promise<GuideProgressState | null> {
  const me = await userWithAccessOrNull();
  if (!me) return null;
  const [row] = await db.select().from(guideProgress).where(eq(guideProgress.userId, me.user.id));
  if (!row) return empty;
  return {
    startedAt: Array.isArray(row.startedAt) ? (row.startedAt as string[]) : [],
    completedAt: Array.isArray(row.completedAt) ? (row.completedAt as string[]) : [],
    ignoredAt: Array.isArray(row.ignoredAt) ? (row.ignoredAt as string[]) : [],
    lastGuide: row.lastGuide ?? null,
    lastStep: Number(row.lastStep) || 0,
  };
}

export async function saveGuideProgressAction(input: {
  guideId: string;
  step: number;
  action: "start" | "step" | "complete" | "ignore";
}): Promise<{ ok: boolean }> {
  const me = await userWithAccessOrNull();
  if (!me) return { ok: false };
  const guideId = String(input.guideId || "").slice(0, 80);
  if (!guideId) return { ok: false };
  const step = Math.max(0, Math.min(200, Math.round(Number(input.step) || 0)));

  const [existing] = await db.select().from(guideProgress).where(eq(guideProgress.userId, me.user.id));
  const started = new Set(Array.isArray(existing?.startedAt) ? (existing!.startedAt as string[]) : []);
  const completed = new Set(Array.isArray(existing?.completedAt) ? (existing!.completedAt as string[]) : []);
  const ignored = new Set(Array.isArray(existing?.ignoredAt) ? (existing!.ignoredAt as string[]) : []);

  if (input.action === "start") started.add(guideId);
  if (input.action === "complete") {
    completed.add(guideId);
    started.add(guideId);
    ignored.delete(guideId);
  }
  if (input.action === "ignore") {
    ignored.add(guideId);
    started.add(guideId);
  }

  await db
    .insert(guideProgress)
    .values({
      userId: me.user.id,
      startedAt: Array.from(started),
      completedAt: Array.from(completed),
      ignoredAt: Array.from(ignored),
      lastGuide: guideId,
      lastStep: step,
      updatedAt: sql`now()`,
    })
    .onConflictDoUpdate({
      target: guideProgress.userId,
      set: {
        startedAt: Array.from(started),
        completedAt: Array.from(completed),
        ignoredAt: Array.from(ignored),
        lastGuide: guideId,
        lastStep: step,
        updatedAt: sql`now()`,
      },
    });
  return { ok: true };
}
