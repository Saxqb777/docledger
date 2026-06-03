import { ApiError, requireAuth, type AuthSession } from "@/lib/auth/session";

export function ok<T>(data: T, status = 200): Response {
  return Response.json(data, { status });
}

export function err(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export async function withAuth(
  handler: (auth: AuthSession, req: Request) => Promise<Response>,
  req: Request,
): Promise<Response> {
  try {
    const auth = await requireAuth();
    return await handler(auth, req);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    console.error(e);
    return err("Internal server error", 500);
  }
}
