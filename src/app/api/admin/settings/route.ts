import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getSiteSettings, setReferralEnabled } from "@/lib/site-settings";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const settings = await getSiteSettings({ bypassCache: true });
  return NextResponse.json(
    { settings },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { referralEnabled?: unknown };
  try {
    body = (await request.json()) as { referralEnabled?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body.referralEnabled !== "boolean") {
    return NextResponse.json(
      { error: "referralEnabled must be a boolean." },
      { status: 400 }
    );
  }

  try {
    const settings = await setReferralEnabled(body.referralEnabled);
    return NextResponse.json({ ok: true, settings });
  } catch {
    return NextResponse.json(
      { error: "Could not update site settings." },
      { status: 500 }
    );
  }
}
