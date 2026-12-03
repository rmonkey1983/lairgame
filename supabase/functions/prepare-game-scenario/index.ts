import "@supabase/functions-js/edge-runtime.d.ts";
import { createSupabaseContext } from "@supabase/server";
// Built from src/domain/scenario/scenario.preparation.ts by `npm run build:scenario-fn`.
// It carries the scenario content and solution, which is why it runs here and not in the browser.
import { prepareScenarioForGame } from "./generated/scenario-preparation.js";

const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const statusFor: Record<string, number> = { PREPARED: 200, GAME_NOT_FOUND: 404, NOT_ENOUGH_PLAYERS: 409, SCENARIO_NOT_PLAYABLE: 422, PLAYERS_CHANGED: 409, STAFF_ACCESS_DENIED: 403, FAILED: 500 };
function reply(code: string, status = statusFor[code] ?? 500): Response { return Response.json({ code }, { status, headers: corsHeaders }); }

export default {
  fetch: async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return reply("METHOD_NOT_ALLOWED", 405);
    // The context client carries the caller's JWT: every RPC below runs as that Staff member, under RLS.
    const { data: ctx, error: authError } = await createSupabaseContext(req, { auth: "user" });
    if (authError || !ctx) return reply("AUTH_REQUIRED", 401);
    const body: unknown = await req.json().catch(() => undefined);
    const gameCode = typeof body === "object" && body !== null ? (body as { gameCode?: unknown }).gameCode : undefined;
    if (typeof gameCode !== "string" || !/^[A-Za-z0-9_-]{1,32}$/.test(gameCode.trim())) return reply("MALFORMED_REQUEST", 400);
    const { data: staff, error: staffError } = await ctx.supabase.rpc("get_my_staff_access");
    if (staffError || !Array.isArray(staff) || staff.length === 0) return reply("STAFF_ACCESS_DENIED");
    try {
      return reply(await prepareScenarioForGame(ctx.supabase as never, gameCode));
    } catch {
      return reply("FAILED");
    }
  },
};
