import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const hash = value => createHash("sha256").update(value).digest("hex");
const fail = (message, status = 400) => NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req) {
  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!/^[a-f0-9]{64}$/i.test(token)) return fail("Evaluation link is invalid.", 400);
    const { data, error } = await db().rpc("get_external_interviewer_evaluation", { p_token_hash: hash(token) });
    if (error) {
      console.error("Evaluation lookup RPC failed:", error.message);
      return fail("Unable to load evaluation form. Please contact HR.", 500);
    }
    if (!data) return fail("Evaluation link is invalid, expired, or already submitted.", 404);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Evaluation GET failed:", error);
    return fail("Unable to load evaluation form.", 500);
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const token = String(body.token || "");
    if (!/^[a-f0-9]{64}$/i.test(token)) return fail("Evaluation link is invalid.", 400);

    const fields = ["technical_rating", "experience_rating", "communication_rating", "problem_solving_rating", "leadership_teamwork_rating", "attitude_suitability_rating"];
    const evaluation = {};
    for (const field of fields) {
      const rating = Number(body[field]);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Please rate all six interview criteria from 1 to 5.");
      evaluation[field] = rating;
    }
    for (const field of ["strengths", "concerns", "remarks"]) evaluation[field] = String(body[field] || "").trim().slice(0, 4000);
    if (evaluation.remarks.length < 5) return fail("Please provide your overall interview comments.");
    evaluation.recommendation = String(body.recommendation || "").trim();
    if (!["recommended", "hold", "not_recommended", "re_interview"].includes(evaluation.recommendation)) return fail("Choose a valid recommendation.");

    // This is only a request flag. Technical marks are entered by the separate technical interviewer.
    evaluation.technical_interview_required = body.technical_interview_required === true;
    evaluation.approved_post = String(body.approved_post || "").trim().slice(0, 200);
    evaluation.site_project = String(body.site_project || "").trim().slice(0, 200);
    const salary = body.monthly_gross_salary === "" || body.monthly_gross_salary == null ? null : Number(body.monthly_gross_salary);
    if (salary !== null && (!Number.isFinite(salary) || salary < 0)) return fail("Enter a valid monthly gross salary.");
    evaluation.monthly_gross_salary = salary;
    evaluation.pf_applicability = ["applicable", "na"].includes(body.pf_applicability) ? body.pf_applicability : "";
    evaluation.esi_applicability = ["applicable", "na"].includes(body.esi_applicability) ? body.esi_applicability : "";
    evaluation.date_of_joining = /^\\d{4}-\\d{2}-\\d{2}$/.test(String(body.date_of_joining || "")) ? body.date_of_joining : null;
    evaluation.special_conditions = String(body.special_conditions || "").trim().slice(0, 4000);

    evaluation.total_score = fields.reduce((sum, field) => sum + evaluation[field], 0);

    const { data, error } = await db().rpc("submit_external_interviewer_evaluation", { p_token_hash: hash(token), p_evaluation: evaluation });
    if (error) {
      console.error("Evaluation submission RPC failed:", error.message);
      return fail("Unable to submit evaluation. Please contact HR.", 500);
    }
    if (data?.status === "expired") return fail("This evaluation link has expired.", 410);
    if (data?.status === "submitted") return fail("This evaluation was already submitted.", 409);
    if (data?.status !== "success") return fail("Evaluation link is invalid or unavailable.", 404);
    return NextResponse.json({ success: true, message: "Your evaluation has been submitted to Crescent Contractors HR." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Evaluation POST failed:", error);
    return fail("Unable to submit evaluation.", 500);
  }
}
