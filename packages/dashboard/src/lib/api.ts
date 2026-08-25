// Client-side calls go through the Next proxy route, which injects the API
// token server-side. No token is present in the browser bundle.
export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const proxied = path.replace(/^\/api\//, "/api/backend/");

  const res = await fetch(proxied, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      typeof body.error === "string" ? body.error : `Request failed (${res.status})`,
    );
  }

  return res.json();
}

export async function uploadFile<T>(
  path: string,
  form: FormData,
  method: "POST" | "PUT" = "POST",
): Promise<T> {
  const proxied = path.replace(/^\/api\//, "/api/backend/");

  const res = await fetch(proxied, { method, body: form });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      typeof body.error === "string" ? body.error : `Upload failed (${res.status})`,
    );
  }

  return res.json();
}
