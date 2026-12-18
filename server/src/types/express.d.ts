import type { getAuth } from "../config/auth.js";

type AuthSessionData = NonNullable<
  Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>>
>;

declare global {
  namespace Express {
    interface Request {
      user?: AuthSessionData["user"];
      authSession?: AuthSessionData["session"];
    }
  }
}

export {};
