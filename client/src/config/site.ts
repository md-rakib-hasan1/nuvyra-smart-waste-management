export interface SocialLink {
  label: string;
  href: string;
}

export const siteConfig = {
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null,
  contactPhone: process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() || null,
  socialLinks: [] as SocialLink[],
};
