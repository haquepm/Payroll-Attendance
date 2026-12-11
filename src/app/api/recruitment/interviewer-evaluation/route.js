import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const hash = (v) => createHash("sha256").update(v).digest("hex");
const fail = (message,status=400) => NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});

export async function GET(req) {
  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!/^[a-f0-9]{64}$/i.test(token)) return fail("Evaluation link is invalid.",400);
    const db=admin();
    const {data,error}=await db.from("recruitment_interviewer_evaluation_links")
      .select("id,expires_at,status,interviewer:recruitment_external_interviewers(full_name),interview:recruitment_interviews(scheduled_at,round_number,interview_mode,venue,meeting_url,application:recruitment_applications(candidate:recruitment_candidates(full_name),opening:recruitment_openings(title)))")
      .eq("token_hash",hash(token)).maybeSingle();
    if(error||!data)return fail("Evaluation link is invalid or unavailable.",404);
    if(data.status!=="sent"||new Date(data.expires_at)<=new Date())return fail("This evaluation link has expired or has already been submitted.",410);
    return NextResponse.json({interviewer:data.interviewer?.full_name, candidate:data.interview?.application?.candidate?.full_name, position:data.interview?.application?.opening?.title, round:data.interview?.round_number, scheduled_at:data.interview?.scheduled_at, mode:data.interview?.interview_mode, venue:data.interview?.venue, meeting_url:data.interview?.meeting_url},{headers:{"Cache-Control":"no-store"}});
  } catch { return fail("Unable to load evaluation form.",500); }
}

export async function POST(req) {
  try {
    const body=await req.json();
    const token=String(body.token||"");
    if(!/^[a-f0-9]{64}$/i.test(token))return fail("Evaluation link is invalid.",400);
    const fields=["technical_rating","experience_rating","communication_rating","problem_solving_rating","suitability_rating"];
    const evaluation={};
    for(const field of fields){const n=Number(body[field]);if(!Number.isInteger(n)||n<1||n>5)return fail("All ratings must be between 1 and 5.");evaluation[field]=n;}
    for(const field of ["strengths","concerns","remarks","recommendation"])evaluation[field]=String(body[field]||"").trim().slice(0,4000);
    if(!["recommended","hold","not_recommended"].includes(evaluation.recommendation))return fail("Choose a valid recommendation.");
    if(!evaluation.remarks)return fail("Please enter your interview remarks.");
    const db=admin();
    const {data:link,error}=await db.from("recruitment_interviewer_evaluation_links").select("id,expires_at,status").eq("token_hash",hash(token)).maybeSingle();
    if(error||!link)return fail("Evaluation link is invalid.",404);
    if(link.status!=="sent"||new Date(link.expires_at)<=new Date())return fail("This evaluation link has expired or has already been submitted.",410);
    const {data:updated,error:updateError}=await db.from("recruitment_interviewer_evaluation_links").update({evaluation,status:"submitted",submitted_at:new Date().toISOString()}).eq("id",link.id).eq("status","sent").select("id").maybeSingle();
    if(updateError||!updated)return fail("This evaluation was already submitted. Contact HR if you need to make a correction.",409);
    return NextResponse.json({success:true,message:"Your evaluation has been submitted to Crescent Contractors HR."});
  } catch { return fail("Unable to submit evaluation.",500); }
}
