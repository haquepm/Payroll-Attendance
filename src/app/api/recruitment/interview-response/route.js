import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

// Candidate invitation links are public, but access is limited to the
// token-scoped database RPCs. Never expose or require the service-role key here.
const publicDb = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Recruitment response service is not configured. Please contact HR.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
};
const digest = token => createHash("sha256").update(token).digest("hex");
const validToken = token => typeof token === "string" && /^[a-f0-9]{64}$/i.test(token);

export async function GET(request) {
  try {
    const token = new URL(request.url).searchParams.get("token");
    if (!validToken(token)) return NextResponse.json({ error: "This invitation link is invalid." }, { status: 400 });
    const { data, error } = await publicDb().rpc("get_recruitment_interview_invitation", {
      p_token_hash: digest(token)
    });
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "This invitation has expired or is no longer valid." }, { status: 404 });
    return NextResponse.json({ invitation: data });
  } catch (e) {
    return NextResponse.json({ error: e.message || "Unable to load invitation." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    if (!validToken(body.token) || !["accepted", "declined", "reschedule_requested"].includes(body.response)) {
      return NextResponse.json({ error: "Invalid invitation response." }, { status: 400 });
    }
    const { data, error } = await publicDb().rpc("record_recruitment_interview_response", {
      p_token_hash: digest(body.token),
      p_response: body.response
    });
    if (error) throw error;
    if (!data) return NextResponse.json({
      error: "This invitation has expired or a response has already been recorded."
    }, { status: 409 });
    return NextResponse.json({ ok: true, message: "Your response has been recorded." });
  } catch (e) {
    return NextResponse.json({ error: e.message || "Unable to save response." }, { status: 500 });
  }
}
