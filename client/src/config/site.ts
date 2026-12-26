export interface SocialLink {
  label: string;
  href: string;
}

export const siteConfig = {
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null,
  contactPhone: process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() || null,
  socialLinks: [
    {
      label: "Facebook",
      href: "https://web.facebook.com/rakib.hasan.540182",
    },
    {
      label: "LinkedIn",
      href: "https://www.linkedin.com/in/md-rakib-hasan1/",
    },
    {
      label: "Instagram",
      href: "https://www.instagram.com/rakib_hasan_00/",
    },
  ] as SocialLink[],
};
