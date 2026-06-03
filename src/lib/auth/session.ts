import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

export interface SessionData {
  userId?: string;
  orgId?: string;
  email?: string;
  name?: string;
}

const SESSION_OPTIONS = {
  password: env.SESSION_SECRET,
  cookieName: "dl_session",
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 7,
  },
} as const;

export async function getSession() {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, SESSION_OPTIONS);
}

export interface AuthSession {
  userId: string;
  orgId: string;
  email: string;
  name: string;
}

export async function requireAuth(): Promise<AuthSession> {
  const session = await getSession();
  if (!session.userId || !session.orgId || !session.email) {
    throw new ApiError("Unauthorized", 401);
  }
  return {
    userId: session.userId,
    orgId: session.orgId,
    email: session.email,
    name: session.name ?? session.email,
  };
}

export class ApiError extends Error {
  constructor(
    public override message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
