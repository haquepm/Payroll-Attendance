import { NextResponse } from "next/server";

export const runtime = "nodejs";

function endpoint() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Offer service connection is not configured.");
  return { url: url.replace(/\/+$/, "") + "/functions/v1/recruitment-offer-public", key };
}

export async function GET(request) {
  try {
    const { url, key } = endpoint();
    const token = new URL(request.url).searchParams.get("token") || "";
    const response = await fetch(url + "?token=" + encodeURIComponent(token), {
      headers: { apikey: key, Authorization: "Bearer " + key },
      cache: "no-store",
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Unable to load offer." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { url, key } = endpoint();
    const body = await request.json();
    const response = await fetch(url, {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const result = await response.json();
    return NextResponse.json(result, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Unable to process offer." }, { status: 500 });
  }
}
