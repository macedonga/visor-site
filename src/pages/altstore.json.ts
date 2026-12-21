// The source AltStore and SideStore read to list Visor for iPhone and offer its updates.
import { BUNDLE_ID, iphoneVersions } from "../lib/iphone";
import { SITE, text } from "../lib/markdown";

const ICON = `${SITE}/iphone-icon.png`;
const SUBTITLE = "Meta glasses, without the Meta AI app.";
const DESCRIPTION =
  "Visor sets up your Meta glasses without the Meta AI app and keeps the link to them. It shows whether they are " +
  "connected, their battery and their case's, their model and their firmware.\n\n" +
  "Visor is an independent project, not affiliated with, endorsed by or sponsored by Meta Platforms or EssilorLuxottica.";

export const GET = async () => {
  const versions = await iphoneVersions();
  const [latest] = versions;
  const app = latest && {
    name: "Visor",
    bundleIdentifier: BUNDLE_ID,
    developerName: "macedonga",
    subtitle: SUBTITLE,
    localizedDescription: DESCRIPTION,
    iconURL: ICON,
    tintColor: "#161617",
    category: "utilities",
    versions: versions.map((v) => ({
      version: v.version,
      buildVersion: v.buildVersion,
      date: v.date,
      localizedDescription: v.notes,
      downloadURL: v.downloadURL,
      size: v.size,
      minOSVersion: v.minOSVersion,
    })),
    // AltStore refuses an IPA whose permissions are not all here, so they come from the build itself.
    appPermissions: { entitlements: latest.entitlements, privacy: latest.privacy },
  };
  const source = {
    name: "Visor",
    subtitle: SUBTITLE,
    website: SITE,
    iconURL: ICON,
    tintColor: "#161617",
    apps: app ? [app] : [],
    news: [],
  };
  return text(`${JSON.stringify(source, null, 2)}\n`, "application/json");
};
