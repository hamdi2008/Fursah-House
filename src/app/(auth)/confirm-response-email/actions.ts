"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/** Confirms an alternative response address. Works without signing in (the owner may not have an account). */
export async function confirmResponseEmail(form: FormData) {
  const token = String(form.get("token") ?? "");
  const hash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await createSupabasePublicClient().rpc("confirm_response_email", {
    p_token_hash: hash,
  });
  redirect(
    error || !data ? "/confirm-response-email?result=invalid" : "/confirm-response-email?result=ok",
  );
}
