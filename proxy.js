import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

// CLOSE-1: ปิดให้บริการชั่วคราว — เปิดกลับ: เปลี่ยนเป็น false แล้ว deploy (แอดมินที่ล็อกอินแล้วเข้าได้ปกติ)
const SITE_CLOSED = true;
// เปิดไว้: ล็อกอิน · หลังบ้าน · งานอัตโนมัติ · ออเดอร์เดิม · โปรไฟล์/ลบบัญชี · หน้านโยบาย
const OPEN_PATHS = ["/login", "/admin", "/api/admin", "/api/cron", "/api/account", "/orders", "/profile", "/privacy", "/terms", "/rules", "/robots.txt", "/manifest.webmanifest", "/manifest.json", "/sw.js"];
function isOpenPath(path) {
  if (path.startsWith("/api/orders/")) return true; // ออเดอร์เดิมเท่านั้น (สร้างใหม่ = /api/orders ถูกปิด)
  return OPEN_PATHS.some(p => path === p || path.startsWith(p + "/"));
}
const CLOSED_HTML = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>ClubAngler ปิดให้บริการชั่วคราว</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;color:#16242a;font-family:'IBM Plex Sans Thai',Prompt,system-ui,sans-serif"><main style="padding:24px;text-align:center;max-width:420px">
<img src="/icon-512.png" alt="ClubAngler" width="84" height="84" style="border-radius:20px"><h1 style="color:#0E7E8C;font-size:24px;margin:20px 0 8px">ปิดให้บริการชั่วคราว</h1>
<p style="font-size:16px;line-height:1.6;margin:0">ClubAngler ยังไม่พร้อมให้บริการ<br>ขณะนี้งดลงขายและสั่งซื้อสินค้า</p></main></body></html>`;
function closedResponse(path) {
  const headers = { "Cache-Control": "no-store", "Retry-After": "86400" };
  if (path.startsWith("/api/"))
    return NextResponse.json({ error: "ClubAngler ปิดให้บริการชั่วคราว" }, { status: 503, headers });
  return new NextResponse(CLOSED_HTML, { status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

export async function proxy(request) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options));
        },
      },
    }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (SITE_CLOSED && !isOpenPath(request.nextUrl.pathname)) {
    let isAdmin = false;
    if (user) {
      const { data: prof } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single();
      isAdmin = !!prof?.is_admin;
    }
    if (!isAdmin) return closedResponse(request.nextUrl.pathname);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
