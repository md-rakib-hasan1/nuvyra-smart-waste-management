import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Learn what information is involved when using NUVYRA accounts, collection requests, payments, notifications, and the recycling assistant.",
};

const policySections = [
  { id: "information", title: "Information used by NUVYRA" },
  { id: "service-use", title: "How the information supports the service" },
  { id: "assistant", title: "AI assistant questions" },
  { id: "storage", title: "Browser storage and service providers" },
  { id: "choices", title: "Your choices and information not specified" },
];

export default function PrivacyPolicyPage() {
  return (
    <main className="flex-1">
      <section className="bg-deep-pine text-cloud">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8 lg:py-20">
          <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-acid-lime uppercase">
            NUVYRA policies
          </p>
          <h1 className="font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
            Privacy Policy
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-cloud/80 sm:text-lg">
            A practical overview of information involved in NUVYRA&apos;s
            account, collection, payment, notification, and assistant features.
          </p>
          <Link
            href="/"
            className="mt-7 inline-flex rounded-md font-medium text-acid-lime underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-acid-lime"
          >
            Back to the NUVYRA website
          </Link>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16 lg:px-8">
        <nav
          aria-label="Privacy Policy sections"
          className="h-fit rounded-xl border border-border bg-card p-5 lg:sticky lg:top-8"
        >
          <h2 className="font-heading text-base font-semibold text-card-foreground">
            On this page
          </h2>
          <ul className="mt-4 grid gap-3">
            {policySections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="text-sm leading-6 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <article className="min-w-0 space-y-10 text-base leading-7 text-foreground">
          <section id="information" aria-labelledby="information-heading">
            <h2
              id="information-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Information used by NUVYRA
            </h2>
            <p className="mt-4 text-muted-foreground">
              The information involved depends on the features you use. The
              current website includes account, collection request, payment,
              notification, and AI assistant functionality.
            </p>
            <ul className="mt-4 list-disc space-y-3 pl-6 marker:text-primary">
              <li>
                <strong>Account and profile:</strong> registration asks for
                your name, email address, phone number, and password. The
                customer profile also supports updating contact information
                and a profile photo.
              </li>
              <li>
                <strong>Collection requests:</strong> a request can include
                selected waste categories, item descriptions, estimated
                weights, pickup address, preferred date and time slot,
                additional instructions, and image references. Request
                progress can include collection details, recorded amounts,
                and a final fee.
              </li>
              <li>
                <strong>Payment records:</strong> the customer dashboard can
                display a request number, amount and currency, payment status,
                gateway, method when available, and payment or transaction
                dates.
              </li>
              <li>
                <strong>Notifications:</strong> the dashboard displays
                notification titles and messages, their read state, dates,
                and a related request number when one is available.
              </li>
            </ul>
          </section>

          <section id="service-use" aria-labelledby="service-use-heading">
            <h2
              id="service-use-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              How the information supports the service
            </h2>
            <p className="mt-4 text-muted-foreground">
              NUVYRA uses the information entered in its current workflows to
              support sign-in and profiles, submit and manage collection
              requests, record collection and payment details, and show
              account notifications. The website sends authenticated feature
              requests to NUVYRA&apos;s backend services.
            </p>
          </section>

          <section id="assistant" aria-labelledby="assistant-heading">
            <h2
              id="assistant-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              AI assistant questions
            </h2>
            <p className="mt-4 text-muted-foreground">
              The customer assistant accepts questions about active waste
              categories, recycling, the collection workflow, and reducing
              waste. Your question is submitted to the assistant service to
              generate a response. The assistant interface states that it
              cannot view or change your personal requests or payment
              information.
            </p>
            <p className="mt-3 text-muted-foreground">
              The project materials do not specify how long assistant
              questions or responses may be retained by backend or connected
              services, or the terms that apply to those services.
            </p>
          </section>

          <section id="storage" aria-labelledby="storage-heading">
            <h2
              id="storage-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Browser storage and service providers
            </h2>
            <p className="mt-4 text-muted-foreground">
              The website stores an authentication token in browser local
              storage so a sign-in can persist between page loads. The
              available project information does not fully describe
              server-side storage, every external service that may process
              feature data, or the terms governing those services.
            </p>
          </section>

          <section id="choices" aria-labelledby="choices-heading">
            <h2
              id="choices-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Your choices and information not specified
            </h2>
            <p className="mt-4 text-muted-foreground">
              You can review or update available profile information using
              the customer profile page and sign out of your account. The
              project does not establish a self-service account deletion
              process in the current interface.
            </p>
            <p className="mt-3 text-muted-foreground">
              No specific server-side retention or deletion periods, backup
              deletion guarantees, encryption details, or legal compliance
              claims are stated here because they are not established by the
              available project information. Contact details, when configured,
              are shown in the website footer.
            </p>
          </section>

          <p className="border-t border-border pt-6 text-sm text-muted-foreground">
            Read the related{" "}
            <Link
              href="/terms-and-conditions"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Terms and Conditions
            </Link>
            .
          </p>
        </article>
      </div>
    </main>
  );
}
