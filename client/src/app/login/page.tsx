import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Login",
  description:
    "Sign in to NUVYRA to send collection requests and follow your pickups.",
};

export default function LoginPage() {
  return (
    <main className="flex-1">
      <section className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="mb-8">
          <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
            Welcome back
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Sign in to NUVYRA.
          </h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            Sign in to send collection requests and follow your pickups.
          </p>
        </div>

        <LoginForm />

        <p className="mt-6 text-center text-sm text-muted-foreground">
          New to NUVYRA?{" "}
          <Link
            href="/register"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </section>
    </main>
  );
}
