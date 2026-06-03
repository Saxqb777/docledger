import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { z } from "zod";

const Body = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  orgName: z.string().min(1).max(100),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return err(parsed.error.issues[0].message, 400);
    }
    const { name, email, password, orgName } = parsed.data;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return err("An account with that email already exists.", 409);

    const passwordHash = await hashPassword(password);

    // Create org + user in a transaction
    const { user, org } = await prisma.$transaction(async (tx) => {
      const org = await tx.org.create({
        data: {
          name: orgName,
          slug: orgName.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
        },
      });
      const user = await tx.user.create({
        data: {
          orgId: org.id,
          email,
          passwordHash,
          name,
          role: "admin",
        },
      });
      return { user, org };
    });

    const session = await getSession();
    session.userId = user.id;
    session.orgId = org.id;
    session.email = user.email;
    session.name = user.name ?? user.email;
    await session.save();

    return ok({ userId: user.id, orgId: org.id, email: user.email }, 201);
  } catch (e) {
    console.error("[register]", e);
    return err("Internal server error", 500);
  }
}
