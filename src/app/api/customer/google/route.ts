import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Google Sign-In is ready for setup (add GOOGLE_CLIENT_ID in .env.local). Meanwhile, continue with Email below!",
      },
      { status: 501 }
    );
  }

  const origin = new URL(request.url).origin;
  const redirectUri = `${origin}/api/customer/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
