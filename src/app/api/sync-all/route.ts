import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  const results: Record<string, unknown> = {};

  const [appleHealth, workouts, recovery] = await Promise.allSettled([
    fetch(`${origin}/api/sync-apple-health`, { method: "POST" }).then((r) => r.json()),
    fetch(`${origin}/api/sync-workouts`, { method: "POST" }).then((r) => r.json()),
    fetch(`${origin}/api/sync-recovery`, { method: "POST" }).then((r) => r.json()),
  ]);

  results.apple_health = appleHealth.status === "fulfilled" ? appleHealth.value : { error: String(appleHealth.reason) };
  results.workouts = workouts.status === "fulfilled" ? workouts.value : { error: String(workouts.reason) };
  results.recovery = recovery.status === "fulfilled" ? recovery.value : { error: String(recovery.reason) };

  return NextResponse.json(results);
}
