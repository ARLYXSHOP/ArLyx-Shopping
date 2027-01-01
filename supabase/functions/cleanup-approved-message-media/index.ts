import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "https://arlyxshop.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method_not_allowed" }), { status: 405, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return new Response(JSON.stringify({ error: "server_not_configured" }), { status: 500, headers: cors });

  // Supabase gateway JWT verification is enabled. Additionally require a service-role JWT:
  // only a trusted scheduler/operator can invoke destructive Storage cleanup.
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token || token !== serviceKey) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: cors });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: jobs, error } = await supabase
    .from("arlyx_media_cleanup_queue")
    .select("id,media_id,storage_path,attempts")
    .is("processed_at", null)
    .order("queued_at", { ascending: true })
    .limit(100);

  if (error) return new Response(JSON.stringify({ error: "queue_read_failed" }), { status: 500, headers: cors });

  let deleted = 0;
  let failed = 0;
  for (const job of jobs ?? []) {
    const { error: removeError } = await supabase.storage.from("arlyx-message-media").remove([job.storage_path]);
    if (removeError) {
      failed++;
      await supabase.from("arlyx_media_cleanup_queue").update({ attempts: (job.attempts ?? 0) + 1 }).eq("id", job.id);
      continue;
    }
    const now = new Date().toISOString();
    const { error: markError } = await supabase.from("arlyx_project_message_media")
      .update({ deleted_at: now }).eq("id", job.media_id);
    if (markError) {
      failed++;
      await supabase.from("arlyx_media_cleanup_queue").update({ attempts: (job.attempts ?? 0) + 1 }).eq("id", job.id);
      continue;
    }
    await supabase.from("arlyx_media_cleanup_queue").update({ processed_at: now }).eq("id", job.id);
    deleted++;
  }

  return new Response(JSON.stringify({ ok: failed === 0, processed: jobs?.length ?? 0, deleted, failed }), {
    status: failed ? 207 : 200, headers: cors,
  });
});
