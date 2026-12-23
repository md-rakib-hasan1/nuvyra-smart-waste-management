import type { Metadata } from "next";
import { ProfileForm } from "@/components/dashboard/profile-form";
export const metadata: Metadata = {
  title: "Profile",
  description: "View your administrator account details, update your name and contact information, and change your profile photo.",
};
export default function ProfilePage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="mb-2 text-sm font-semibold tracking-[0.14em] text-primary uppercase">
        Your account
      </p>
      <p className="mb-6 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        View your administrator account details, update your name and contact information, and change your profile photo.
      </p>
      <ProfileForm />
    </div>
  );
}
