"use client";

import { useQuery } from "@tanstack/react-query";
import { getAdminSiteSettings, getSiteSettings } from "@/lib/api/content";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-settings";

/** Live site settings for client components. The public endpoint omits the
 * notification fields (admin-only) — the storefront never reads those. */
export function useSiteSettings(): SiteSettings {
  const query = useQuery({
    queryKey: ["site-settings"],
    queryFn: getSiteSettings,
  });

  return query.data ? { ...DEFAULT_SITE_SETTINGS, ...query.data } : DEFAULT_SITE_SETTINGS;
}

/** Same data plus `isLoading`, for the admin settings form — uses the admin-only GET so
 * notifyByEmail/notificationEmail/notifyByWhatsapp come back as actually saved instead of
 * silently falling back to DEFAULT_SITE_SETTINGS on every load (the public endpoint omits
 * them entirely, which used to make saved changes to those three fields look like they
 * never stuck). Waits for the real fetch before seeding editable local state — otherwise
 * it'd initialize from the defaults and never pick up the real values once they arrive. */
export function useSiteSettingsQuery() {
  const query = useQuery({
    queryKey: ["admin-site-settings"],
    queryFn: getAdminSiteSettings,
  });

  return {
    ...query,
    settings: query.data ? { ...DEFAULT_SITE_SETTINGS, ...query.data } : DEFAULT_SITE_SETTINGS,
  };
}
