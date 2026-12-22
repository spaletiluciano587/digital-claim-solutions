import { sql } from "@/lib/db";

const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

const state = globalThis as unknown as {
  lastMaintenanceAt?: number;
  maintenanceRunning?: Promise<void>;
};

export function scheduleMaintenance(): void {
  const now = Date.now();
  if (
    state.maintenanceRunning ||
    (state.lastMaintenanceAt && now - state.lastMaintenanceAt < CLEANUP_INTERVAL_MS)
  ) {
    return;
  }

  state.lastMaintenanceAt = now;
  state.maintenanceRunning = runMaintenance()
    .catch(() => undefined)
    .finally(() => {
      state.maintenanceRunning = undefined;
    });
}

async function runMaintenance(): Promise<void> {
  await sql(
    `delete from auth_attempts
     where created_at < now() - interval '2 days'`,
  );
  await sql(
    `delete from client_sessions
     where expires_at < now()`,
  );
}
