import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "./auth.config";
import { CUDDLE_BUILDER_WEBP } from "./lib/mascot/cuddle";

// ── Maintenance mode ────────────────────────────────────────────────────────
// ON by default. To bring the site back, set MAINTENANCE_MODE=off in Vercel
// (Production) and redeploy — no code change needed.
const MAINTENANCE = process.env.MAINTENANCE_MODE !== "off";

const { auth } = NextAuth(authConfig);

const AUTH_COOKIE = /^(__Secure-|__Host-)?(authjs|next-auth)\./;

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>KubeForge — being rebuilt</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;
       background:#0a0a0a;color:#e8e8e8;padding:24px;
       font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
  main{max-width:560px}
  .tag{display:inline-block;color:#2dd4bf;border:1px solid #134e4a;border-radius:999px;
       padding:4px 12px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:24px}
  h1{font-size:28px;line-height:1.3;margin-bottom:16px}
  p{color:#9ca3af;line-height:1.7;margin-bottom:12px}
  code{color:#2dd4bf}
  .mascot{display:flex;align-items:flex-end;gap:14px;margin-bottom:28px}
  .mascot img{flex:none;width:150px;height:auto;
          animation:bob 3.2s ease-in-out infinite}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
  @media (prefers-reduced-motion:reduce){.mascot img{animation:none}}
  .bubble{position:relative;background:#161b22;border:1px solid #2d333b;border-radius:14px;
          padding:12px 14px;font-size:13px;line-height:1.55;color:#e8e8e8;margin-bottom:64px;max-width:260px}
  .bubble:before{content:"";position:absolute;left:-7px;bottom:16px;width:12px;height:12px;
          background:#161b22;border-left:1px solid #2d333b;border-bottom:1px solid #2d333b;transform:rotate(45deg)}
  .bubble b{color:#2dd4bf}
  @media (max-width:420px){.mascot img{width:112px}.bubble{font-size:12px;margin-bottom:48px}}
</style>
</head>
<body>
<main>
  <div class="mascot">
    <img src="${CUDDLE_BUILDER_WEBP}" width="150" height="219" alt="Cuddle, the KubeForge mascot: a brown tabby cat in a yellow hard hat, holding a wrench and waving">
    <div class="bubble">Hi, I'm <b>Cuddle</b>! I'm rebuilding the labs right now. When KubeForge is back, I'll help you find your way around.</div>
  </div>
  <span class="tag">Work in progress</span>
  <h1>KubeForge is being rebuilt.</h1>
  <p>The site is offline for now while the labs and the learning experience are reworked.</p>
  <p>If you signed up already, thank you. Your account and progress are saved and will be there when KubeForge comes back.</p>
  <p><code>$ kubectl rollout status deploy/kubeforge</code><br>Waiting for rollout to finish…</p>
</main>
</body>
</html>`;

function maintenance(req: NextRequest) {
  const res = new NextResponse(PAGE, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "retry-after": "86400",
      "cache-control": "no-store",
    },
  });
  // Log out anyone signed in with GitHub: expire every Auth.js cookie.
  for (const { name } of req.cookies.getAll()) {
    if (AUTH_COOKIE.test(name)) {
      res.cookies.set(name, "", {
        path: "/",
        maxAge: 0,
        secure: name.startsWith("__"),
      });
    }
  }
  return res;
}

const PROTECTED = /^\/(lesson(\/.*)?|curriculum|progress|settings)$/;

// When maintenance is off, behave exactly like the old middleware: run Auth.js
// only on the routes the old matcher covered, pass everything else through.
const authMiddleware = auth as unknown as (
  req: NextRequest,
  ev: NextFetchEvent,
) => ReturnType<typeof maintenance> | Promise<Response | undefined>;

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  if (MAINTENANCE) return maintenance(req);
  if (PROTECTED.test(req.nextUrl.pathname)) return authMiddleware(req, ev);
  return NextResponse.next();
}

export const config = {
  // Everything except Next.js build assets and the favicon.
  matcher: ["/((?!_next/static|_next/image|icon|favicon.ico).*)"],
};
