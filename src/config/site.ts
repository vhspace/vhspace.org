export const SITE_NAME = "Virtual HackerSpace";
export const SITE_SHORT = "VHS";
export const SITE_URL = "https://vhspace.org";
export const DISCORD_INVITE = "https://discord.gg/RE93FmF6Um";
export const SITE_DESCRIPTION =
  "Virtual HackerSpace (VHS) is an online community of makers, hackers, and engineers. Collaborate on projects, share ideas, and help each other build from anywhere.";

export function absoluteUrl(path: string): string {
  if (!path || path === "/") return SITE_URL;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}
