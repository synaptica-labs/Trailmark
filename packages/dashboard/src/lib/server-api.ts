import "server-only";
import { connection } from "next/server";

/** Read at request time so Docker/runtime API_URL is not baked in at build. */
export function backendUrl(): string {
  return process.env.API_URL ?? "http://127.0.0.1:4173";
}

export function backendToken(): string {
  const token = process.env.API_TOKEN ?? "";
  if (!token && process.env.NODE_ENV === "production") {
    throw new Error("API_TOKEN is required when NODE_ENV=production");
  }
  return token;
}

export async function serverFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  await connection();
  const baseUrl = backendUrl();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...options,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-jobintel-token": backendToken(),
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      `Backend unreachable at ${baseUrl}. Is it running? Try: npm run dev:backend`,
    );
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      typeof body.error === "string" ? body.error : `Request failed (${res.status})`,
    );
  }

  return res.json();
}
