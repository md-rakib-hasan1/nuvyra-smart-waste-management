import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Register",
  description:
    "Create a NUVYRA account to browse accepted waste categories and request waste collection for your home or business.",
};

export default function RegisterPage() {
  return (
    <main className="flex-1">
      <section className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="mb-8">
          <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
            Join NUVYRA
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Create your account.
          </h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            Register to browse accepted waste categories and request a
            collection for your home or business.
          </p>
        </div>

        <RegisterForm />

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
