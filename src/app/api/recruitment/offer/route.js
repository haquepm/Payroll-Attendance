import { NextResponse } from "next/server";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
const admin = () => {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key) throw new Error("Offer acceptance service is not configured.");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
};
const sha = value => createHash("sha256").update(value).digest("hex");
const valid = token => typeof token==="string" && /^[a-f0-9]{64}$/i.test(token);
async function loadOffer(db,token) {
  if(!valid(token)) return null;
  const {data,error}=await db.from("offer_letters").select("id,offer_number,status,expires_at,current_version,application_id,signing_token_hash,application:recruitment_applications(candidate:recruitment_candidates(full_name,mobile_number,whatsapp_number),opening:recruitment_openings(title))")
    .eq("signing_token_hash",sha(token)).maybeSingle();
  if(error) throw error;
  if(!data || data.status!=="pending_acceptance" || !data.expires_at || new Date(data.expires_at)<=new Date()) return null;
  const {data:version,error:ve}=await db.from("offer_letter_versions").select("id,version_number,approved_terms_snapshot").eq("offer_id",data.id).eq("version_number",data.current_version).single();
  if(ve) throw ve;
  return {...data,version};
}
export async function GET(request) {
  try {
    const token=new URL(request.url).searchParams.get("token"), db=admin(), offer=await loadOffer(db,token);
    if(!offer) return NextResponse.json({error:"This offer link is invalid, expired, or no longer active."},{status:404});
    return NextResponse.json({offer:{offer_number:offer.offer_number,candidate_name:offer.application?.candidate?.full_name,opening_title:offer.application?.opening?.title,expires_at:offer.expires_at,terms:offer.version.approved_terms_snapshot}});
  } catch(e) { return NextResponse.json({error:e.message||"Unable to load offer."},{status:500}); }
}
export async function POST(request) {
  try {
    const body=await request.json(), db=admin(), offer=await loadOffer(db,body.token);
    if(!offer) return NextResponse.json({error:"This offer link is invalid, expired, or no longer active."},{status:404});
    const phone=offer.application?.candidate?.whatsapp_number||offer.application?.candidate?.mobile_number;
    if(!phone) return NextResponse.json({error:"No candidate mobile number is available. Please contact HR."},{status:409});
    if(body.action==="request_otp") {
      const {data:recent,error:re}=await db.from("offer_letter_otp_sessions").select("id,last_sent_at,status").eq("offer_id",offer.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
      if(re) throw re;
      if(recent && Date.now()-new Date(recent.last_sent_at).getTime()<60000) return NextResponse.json({error:"Please wait one minute before requesting another OTP."},{status:429});
      const otp=String(randomInt(0,1000000)).padStart(6,"0"), expires=new Date(Date.now()+5*60*1000).toISOString();
      const {data:session,error:se}=await db.from("offer_letter_otp_sessions").insert({offer_id:offer.id,offer_version_id:offer.version.id,recipient_phone:phone,otp_hash:sha(offer.id+":"+otp),expires_at:expires,status:"sent",attempt_count:0}).select("id").single();
      if(se) throw se;
      const {error:ne}=await db.from("recruitment_notifications").insert({event_type:"offer_acceptance_otp",recipient_type:"candidate",recipient_reference:offer.application_id,recipient_phone:phone,idempotency_key:"offer-otp:"+session.id,payload:{otp,offer_number:offer.offer_number,expires_in_minutes:5}});
      if(ne) { await db.from("offer_letter_otp_sessions").update({status:"failed"}).eq("id",session.id); throw ne; }
      return NextResponse.json({ok:true,message:"OTP request queued for WhatsApp delivery. It is valid for five minutes."});
    }
    if(body.action==="accept") {
      if(typeof body.otp!=="string" || !/^\d{6}$/.test(body.otp) || body.consent!==true)
        return NextResponse.json({error:"Enter the six-digit OTP and confirm acceptance of the offer."},{status:400});
      const {data:s,error:se}=await db.from("offer_letter_otp_sessions").select("*").eq("offer_id",offer.id).eq("offer_version_id",offer.version.id).eq("status","sent").order("created_at",{ascending:false}).limit(1).maybeSingle();
      if(se) throw se;
      if(!s || new Date(s.expires_at)<=new Date() || s.attempt_count>=5) return NextResponse.json({error:"OTP expired or attempt limit reached. Request a new OTP."},{status:409});
      if(s.otp_hash!==sha(offer.id+":"+body.otp)) {
        const attempts=s.attempt_count+1;
        await db.from("offer_letter_otp_sessions").update({attempt_count:attempts,status:attempts>=5?"locked":"sent"}).eq("id",s.id);
        return NextResponse.json({error:attempts>=5?"Too many incorrect attempts. Request a new OTP.":"Incorrect OTP."},{status:400});
      }
      const verifiedAt=new Date().toISOString();
      const {error:ve}=await db.from("offer_letter_otp_sessions").update({status:"verified",verified_at:verifiedAt}).eq("id",s.id).eq("status","sent");
      if(ve) throw ve;
      const acceptanceRef="CC-ACC-"+randomUUID().slice(0,8).toUpperCase();
      const {error:ae}=await db.from("offer_letter_acceptances").insert({offer_id:offer.id,offer_version_id:offer.version.id,verified_mobile:phone,consent_text_version:"crescent-offer-acceptance-v1",consent_timestamp:verifiedAt,accepted_at:verifiedAt,ip_address:request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||null,user_agent:request.headers.get("user-agent")||null,accepted_document_sha256:null,acceptance_reference:acceptanceRef});
      if(ae) throw ae;
      const {error:oe}=await db.from("offer_letters").update({status:"accepted",updated_at:verifiedAt}).eq("id",offer.id).eq("status","pending_acceptance");
      if(oe) throw oe;
      await db.from("recruitment_applications").update({stage:"offer_accepted",updated_at:verifiedAt}).eq("id",offer.application_id);
      return NextResponse.json({ok:true,acceptance_reference:acceptanceRef,message:"Your offer acceptance has been recorded."});
    }
    return NextResponse.json({error:"Unsupported action."},{status:400});
  } catch(e) { return NextResponse.json({error:e.message||"Unable to process offer acceptance."},{status:500}); }
}
