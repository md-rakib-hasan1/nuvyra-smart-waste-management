import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description:
    "Review practical terms for using NUVYRA accounts, collection requests, payments, notifications, and the recycling assistant.",
};

const termsSections = [
  { id: "accounts", title: "Accounts and access" },
  { id: "requests", title: "Collection requests" },
  { id: "payments", title: "Fees and payments" },
  { id: "notifications", title: "Notifications" },
  { id: "assistant", title: "AI assistant and service information" },
  { id: "responsible-use", title: "Responsible use and service changes" },
];

export default function TermsAndConditionsPage() {
  return (
    <main className="flex-1">
      <section className="bg-deep-pine text-cloud">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8 lg:py-20">
          <p className="mb-3 text-sm font-semibold tracking-[0.14em] text-acid-lime uppercase">
            NUVYRA policies
          </p>
          <h1 className="font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
            Terms and Conditions
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-cloud/80 sm:text-lg">
            These terms describe the current NUVYRA account and service
            workflows for customers, collection operators, and administrators.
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
          aria-label="Terms and Conditions sections"
          className="h-fit rounded-xl border border-border bg-card p-5 lg:sticky lg:top-8"
        >
          <h2 className="font-heading text-base font-semibold text-card-foreground">
            On this page
          </h2>
          <ul className="mt-4 grid gap-3">
            {termsSections.map((section) => (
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
          <section id="accounts" aria-labelledby="accounts-heading">
            <h2
              id="accounts-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Accounts and access
            </h2>
            <p className="mt-4 text-muted-foreground">
              NUVYRA provides role-based customer, operator, and administrator
              dashboards. When creating an account, provide accurate
              information and use the account associated with your role.
              Keep your sign-in details private and sign out when you no
              longer need access on a shared device.
            </p>
          </section>

          <section id="requests" aria-labelledby="requests-heading">
            <h2
              id="requests-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Collection requests
            </h2>
            <p className="mt-4 text-muted-foreground">
              Customers can select active waste categories and submit
              descriptions, estimated amounts, a pickup address, a preferred
              date and time slot, and optional instructions. Submit information
              that accurately describes the materials and collection needs.
            </p>
            <p className="mt-3 text-muted-foreground">
              Requests move through review and assignment before collection is
              arranged. An operator records collection details and actual
              amounts; request status, final fee, and recycling information
              may then be shown in the dashboard. A submitted request is not
              itself confirmation of a scheduled pickup. Check the request
              status for its current stage.
            </p>
            <p className="mt-3 text-muted-foreground">
              Active categories and request details shown in the platform
              describe the information currently available in NUVYRA. Check
              the active category list and follow applicable local guidance
              before preparing materials.
            </p>
          </section>

          <section id="payments" aria-labelledby="payments-heading">
            <h2
              id="payments-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Fees and payments
            </h2>
            <p className="mt-4 text-muted-foreground">
              The platform can show an estimated collection fee, a final
              collection fee, and payment status. Payment history may display
              the amount, currency, gateway, method when available, and
              transaction dates. Review the request and payment details
              provided in your account before proceeding with a payment.
            </p>
            <p className="mt-3 text-muted-foreground">
              The available project information does not define refund,
              cancellation, or payment-dispute guarantees. No such guarantee
              is made by this page.
            </p>
          </section>

          <section id="notifications" aria-labelledby="notifications-heading">
            <h2
              id="notifications-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Notifications
            </h2>
            <p className="mt-4 text-muted-foreground">
              The signed-in dashboard displays notifications associated with
              your account, including their message, read state, date, and
              related request details when available. You can mark an
              individual notification or all notifications as read. Review
              the relevant request in your dashboard for its current details.
            </p>
          </section>

          <section id="assistant" aria-labelledby="assistant-heading">
            <h2
              id="assistant-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              AI assistant and service information
            </h2>
            <p className="mt-4 text-muted-foreground">
              The customer assistant provides generated responses to
              questions about active categories, recycling, the collection
              workflow, and waste reduction. It cannot view or change your
              personal requests or payment information. Treat its responses
              as general guidance, check the active categories in NUVYRA, and
              verify local requirements with the relevant local source.
            </p>
          </section>

          <section
            id="responsible-use"
            aria-labelledby="responsible-use-heading"
          >
            <h2
              id="responsible-use-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Responsible use and service changes
            </h2>
            <p className="mt-4 text-muted-foreground">
              Use the platform for its intended account and waste-collection
              workflows. Do not attempt to access another person&apos;s
              account or submit information you are not authorized to
              provide. Service features, active categories, and displayed
              information may change as the platform is maintained.
            </p>
            <p className="mt-3 text-muted-foreground">
              For information about data handled by these features, see the{" "}
              <Link
                href="/privacy-policy"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Privacy Policy
              </Link>
              . Contact details, when configured, are shown in the website
              footer.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
