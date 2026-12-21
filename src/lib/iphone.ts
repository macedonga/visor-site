// Visor for iPhone's releases, read from GitHub when the site builds. Visor's release workflow publishes each as
// ios-vX.Y.Z: the unsigned IPA, and a .ipa.json that says what AltStore checks the IPA against.
import { SITE } from "./markdown";

const RELEASES = "https://api.github.com/repos/macedonga/visor/releases";
export const BUNDLE_ID = "com.macedonga.visor";
/** The source's address. People add it to AltStore once, so it never moves. */
export const SOURCE = `${SITE}/altstore.json`;

interface Asset { name: string; browser_download_url: string }
interface Release { tag_name: string; draft: boolean; prerelease: boolean; published_at: string; body: string | null; assets: Asset[] }
/** The .ipa.json of a release. */
interface Built { version: string; buildVersion: string; minOSVersion: string; size: number; entitlements: string[]; privacy: Record<string, string> }

export interface IphoneVersion extends Built {
  /** When it came out, ISO 8601. */
  date: string;
  /** The release's notes as plain text. */
  notes: string;
  downloadURL: string;
}

// GitHub lets a build without a token ask 60 times an hour; the deploy sends its own.
const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function json<T>(url: string): Promise<T> {
  const reply = await fetch(url, { headers });
  if (!reply.ok) throw new Error(`${url} answered ${reply.status}`);
  return (await reply.json()) as T;
}

/** GitHub's Markdown as the plain text AltStore shows. */
function plain(markdown: string): string {
  return markdown
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("**Full Changelog**"))
    .map((line) => line.replace(/^#+\s*/, "").replace(/^\s*[-*]\s+/, "• ").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function load(): Promise<IphoneVersion[]> {
  const releases: Release[] = [];
  for (let page = 1; ; page++) {
    const batch = await json<Release[]>(`${RELEASES}?per_page=100&page=${page}`);
    releases.push(...batch);
    if (batch.length < 100) break;
  }
  const versions = await Promise.all(
    releases
      .filter((r) => r.tag_name.startsWith("ios-v") && !r.draft && !r.prerelease)
      .map(async (r) => {
        const ipa = r.assets.find((a) => a.name.endsWith(".ipa"));
        const built = r.assets.find((a) => a.name.endsWith(".ipa.json"));
        if (!ipa || !built) throw new Error(`${r.tag_name} has no IPA or no .ipa.json`);
        return { ...(await json<Built>(built.browser_download_url)), date: r.published_at, notes: plain(r.body ?? ""), downloadURL: ipa.browser_download_url };
      }),
  );
  // Newest first: AltStore takes the first as the latest.
  return versions.sort((a, b) => b.date.localeCompare(a.date));
}

let loaded: Promise<IphoneVersion[]> | undefined;

/** Every released version, newest first. A deploy fails when GitHub does not answer; a build at home goes on without them. */
export function iphoneVersions(): Promise<IphoneVersion[]> {
  loaded ??= load().catch((error) => {
    if (process.env.CI) throw error;
    console.warn(`iPhone releases not read: ${error.message}`);
    return [];
  });
  return loaded;
}
