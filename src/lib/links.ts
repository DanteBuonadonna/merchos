import { env } from "@/lib/env";

type Studio = { custom_domain?: string | null; domain_verified?: boolean | null; logo_path?: string | null };

/** Where a studio's public pages live: its own domain once verified, otherwise the app. */
export function publicBase(a: Studio) {
  return a.custom_domain && a.domain_verified ? `https://${a.custom_domain}` : env.appUrl;
}

export function proposalUrl(a: Studio, token: string) {
  return `${publicBase(a)}/p/${token}`;
}

export function logoUrl(a: Studio) {
  return a.logo_path ? `${env.supabaseUrl}/storage/v1/object/public/assets/${a.logo_path}` : null;
}
