import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const hash = (v) => createHash("sha256").update(v).digest("hex");
const fail = (message,status=400) => NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});

export async function GET(req) {
  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!/^[a-f0-9]{64}$/i.test(token)) return fail("Evaluation link is invalid.",400);
    const {data,error}=await db().rpc("get_external_interviewer_evaluation", { p_token_hash: hash(token) });
    if(error) {
      console.error("Evaluation lookup RPC failed:", error.message);
      return fail("Unable to load evaluation form. Please contact HR.",500);
    }
    if(!data) return fail("Evaluation link is invalid, expired, or already submitted.",404);
    return NextResponse.json(data,{headers:{"Cache-Control":"no-store"}});
  } catch (error) {
    console.error("Evaluation GET failed:", error);
    return fail("Unable to load evaluation form.",500);
  }
}

export async function POST(req) {
  try {
    const body=await req.json();
    const token=String(body.token||"");
    if(!/^[a-f0-9]{64}$/i.test(token))return fail("Evaluation link is invalid.",400);
    const fields=["technical_rating","experience_rating","communication_rating","problem_solving_rating","leadership_teamwork_rating","attitude_suitability_rating"];
    const evaluation={};
    for(const field of fields){const n=Number(body[field]);if(!Number.isInteger(n)||n<1||n>5)return fail("All ratings must be between 1 and 5.");evaluation[field]=n;}
    for(const field of ["strengths","concerns","remarks"])evaluation[field]=String(body[field]||"").trim().slice(0,4000);
    evaluation.recommendation=String(body.recommendation||"").trim();
    if(!["recommended","hold","not_recommended","re_interview"].includes(evaluation.recommendation))return fail("Choose a valid recommendation.");
    if(!evaluation.remarks)return fail("Please enter your interview remarks.");\n    evaluation.technical_test_required = body.technical_test_required === "required" ? "required" : "not_required";\n    evaluation.technical_test_score = body.technical_test_score === "" || body.technical_test_score == null ? null : Number(body.technical_test_score);\n    evaluation.technical_test_total = body.technical_test_total === "" || body.technical_test_total == null ? null : Number(body.technical_test_total);\n    if (evaluation.technical_test_required === "required" && (!Number.isFinite(evaluation.technical_test_score) || !Number.isFinite(evaluation.technical_test_total) || evaluation.technical_test_score < 0 || evaluation.technical_test_total <= 0 || evaluation.technical_test_score > evaluation.technical_test_total)) return fail("Enter a valid technical test score and maximum marks.");\n    evaluation.technical_test_remarks = String(body.technical_test_remarks || "").trim().slice(0,4000);\n    evaluation.total_score = fields.reduce((sum, field) => sum + evaluation[field], 0);
    const {data,error}=await db().rpc("submit_external_interviewer_evaluation", {p_token_hash:hash(token),p_evaluation:evaluation});
    if(error) {
      console.error("Evaluation submission RPC failed:", error.message);
      return fail("Unable to submit evaluation. Please contact HR.",500);
    }
    if(data?.status==="expired")return fail("This evaluation link has expired.",410);
    if(data?.status==="submitted")return fail("This evaluation was already submitted.",409);
    if(data?.status!=="success")return fail("Evaluation link is invalid or unavailable.",404);
    return NextResponse.json({success:true,message:"Your evaluation has been submitted to Crescent Contractors HR."},{headers:{"Cache-Control":"no-store"}});
  } catch (error) {
    console.error("Evaluation POST failed:", error);
    return fail("Unable to submit evaluation.",500);
  }
}
