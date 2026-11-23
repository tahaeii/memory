import { DEFAULT_BRANDING, DEFAULT_LOGO_URL, NO_BRAND_COLORS, type BrandingDto } from '@contracts/branding';
import { DEFAULT_SITE_SETTINGS, type SiteSettingsDto } from '@contracts/settings';

/**
 * Name, texts, colours, logo and switches of this installation. The super admin edits the branding
 * in Dashboard › Branding and the switches in Dashboard › Settings; until then the SITE_*
 * environment variables and these defaults apply.
 */
export interface SiteConfig extends BrandingDto {
  /** What visitors may do: bulk downloads, sending photos in. Checked again on the server. */
  features: SiteSettingsDto;
}

export const defaultSiteConfig: SiteConfig = {
  ...DEFAULT_BRANDING,
  colors: NO_BRAND_COLORS,
  logoUrl: DEFAULT_LOGO_URL,
  customLogo: false,
  friendsEnabled: true,
  features: DEFAULT_SITE_SETTINGS,
};
