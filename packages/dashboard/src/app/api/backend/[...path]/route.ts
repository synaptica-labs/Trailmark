import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { backendToken, backendUrl } from "@/lib/server-api";

// Proxies browser requests to the local backend so the API token is injected
// server-side and never reaches the client bundle.
async function proxy(request: NextRequest, path: string[]) {
  await connection();
  const baseUrl = backendUrl();

  // Traversal would let a caller escape the /api/ prefix and reach backend
  // routes that sit outside it. Substrings are checked rather than whole
  // segments because an encoded slash ("..%2fhealth") arrives as one segment.
  const traversal = path.some(
    (segment) =>
      segment.includes("..") ||
      segment.includes("/") ||
      segment.includes("\\"),
  );
  if (traversal) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const search = request.nextUrl.search;
  const target = `${baseUrl}/api/${path.join("/")}${search}`;

  const headers = new Headers();
  headers.set("x-jobintel-token", backendToken());

  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  const hasBody = request.method !== "GET" && request.method !== "DELETE";

  let res: Response;
  try {
    res = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      {
        error: `Backend unreachable at ${baseUrl}. Is it running? Try: npm run dev:backend`,
      },
      { status: 503 },
    );
  }

  const body = await res.arrayBuffer();
  return new NextResponse(body, {
    status: res.status,
    headers: {
      "content-type": res.headers.get("content-type") ?? "application/json",
    },
  });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, ctx: Ctx) {
  return proxy(request, (await ctx.params).path);
}

export async function POST(request: NextRequest, ctx: Ctx) {
  return proxy(request, (await ctx.params).path);
}

export async function PATCH(request: NextRequest, ctx: Ctx) {
  return proxy(request, (await ctx.params).path);
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  return proxy(request, (await ctx.params).path);
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  return proxy(request, (await ctx.params).path);
}
