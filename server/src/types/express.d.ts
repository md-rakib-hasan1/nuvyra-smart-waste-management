import type { getAuth } from "../config/auth.js";

type AuthSessionData = NonNullable<
  Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>>
>;
type AuthenticatedUser = AuthSessionData["user"] & { role?: string };

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      authSession?: AuthSessionData["session"];
    }
  }
}

export {};
