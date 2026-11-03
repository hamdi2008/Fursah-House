import "server-only";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

const BUCKETS = ["drafts", "public-media"] as const;

/** Removes every stored image in an account's folder in both buckets. */
async function removeImages(founderId: string) {
  const storage = createSupabaseServiceClient().storage;
  for (const bucket of BUCKETS) {
    for (;;) {
      const { data, error } = await storage.from(bucket).list(founderId, { limit: 100 });
      if (error) throw new Error(`Listing ${bucket} failed: ${error.message}`);
      if (!data?.length) break;
      const { error: rmErr } = await storage
        .from(bucket)
        .remove(data.map((f) => `${founderId}/${f.name}`));
      if (rmErr) throw new Error(`Removing from ${bucket} failed: ${rmErr.message}`);
    }
  }
}

/**
 * Permanently deletes accounts whose deletion grace period has passed: images first, then the
 * account and everything it owns (purge_founder, one transaction). A failure leaves the account
 * for the next run; nothing is half-deleted in the database.
 */
export async function purgeDueAccounts(): Promise<{ deleted: number; failed: number }> {
  const service = createSupabaseServiceClient();
  const { data, error } = await service.rpc("deletions_due");
  if (error) throw new Error(`Deletions lookup failed: ${error.message}`);
  let deleted = 0;
  let failed = 0;
  for (const id of (data ?? []) as string[]) {
    try {
      await removeImages(id);
      const { data: ok, error: purgeErr } = await service.rpc("purge_founder", { p_founder: id });
      if (purgeErr || !ok) throw new Error(purgeErr?.message ?? "not purged");
      deleted++;
    } catch (e) {
      failed++;
      console.error("Account deletion deferred:", e instanceof Error ? e.message : e);
    }
  }
  return { deleted, failed };
}

export async function runRetention() {
  const service = createSupabaseServiceClient();
  const { data, error } = await service.rpc("run_retention");
  if (error) throw new Error(`Retention failed: ${error.message}`);
  const invitations = await service.rpc("purge_old_invitations");
  if (invitations.error) throw new Error(`Retention failed: ${invitations.error.message}`);
  const visitors = await service.rpc("purge_page_visitors");
  if (visitors.error) throw new Error(`Retention failed: ${visitors.error.message}`);
  return {
    ...(data as Record<string, unknown>),
    invitations: invitations.data,
    pageVisitors: visitors.data,
  };
}
