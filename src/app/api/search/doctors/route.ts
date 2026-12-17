import { NextRequest, NextResponse } from "next/server";
import { searchDoctorsFast } from "@/lib/fast-lookup/search-registry";
import { checkRateLimit, getRequestContextMeta } from "@/lib/security";

export async function GET(request: NextRequest) {
  const meta = await getRequestContextMeta();
  const rl = checkRateLimit({
    key: `search:${meta.ipHash ?? "local"}`,
    limit: 90,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const t0 = performance.now();
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const { results, tier } = await searchDoctorsFast(q);
  const elapsedMs = (performance.now() - t0).toFixed(2);

  return NextResponse.json(
    { results },
    {
      headers: {
        "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
        "X-Cliniq-Lookup-Tier": tier,
        "Server-Timing": `lookup;dur=${elapsedMs}`,
      },
    }
  );
}
