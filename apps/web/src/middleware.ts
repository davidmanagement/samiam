import { NextResponse, type NextRequest } from "next/server";

// Fast gate only: the real session check happens on the server in requireContext().
export function middleware(request: NextRequest) {
  if (!request.cookies.get("samiam_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/settings/:path*", "/characters/:path*", "/chat/:path*"],
};
