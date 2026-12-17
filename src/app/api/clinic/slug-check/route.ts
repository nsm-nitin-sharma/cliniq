import { NextRequest, NextResponse } from "next/server";
import { checkClinicSlugFast } from "@/lib/fast-lookup/search-registry";
import { checkRateLimit, getRequestContextMeta } from "@/lib/security";

export async function GET(request: NextRequest) {
  const meta = await getRequestContextMeta();
  const rl = checkRateLimit({
    key: `slug-check:${meta.ipHash ?? "local"}`,
    limit: 90,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const rawName = request.nextUrl.searchParams.get("name") ?? "";
  const slug = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);

  if (slug.length < 2) {
    return NextResponse.json({
      slug,
      available: false,
      source: "validation",
    });
  }

  const res = await checkClinicSlugFast(slug);
  return NextResponse.json(res, {
    headers: { "Cache-Control": "private, max-age=10" },
  });
}
