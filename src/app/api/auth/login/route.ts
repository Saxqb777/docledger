import { prisma } from "@/lib/db/client";
import { verifyPassword } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { z } from "zod";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = Body.safeParse(json);
    if (!parsed.success) return err("Invalid email or password.", 400);
    const { email, password } = parsed.data;

    const user = await prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
    if (!user) return err("Invalid email or password.", 401);

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) return err("Invalid email or password.", 401);

    const session = await getSession();
    session.userId = user.id;
    session.orgId = user.orgId;
    session.email = user.email;
    session.name = user.name ?? user.email;
    await session.save();

    return ok({ userId: user.id, orgId: user.orgId, email: user.email });
  } catch (e) {
    console.error("[login]", e);
    return err("Internal server error", 500);
  }
}
