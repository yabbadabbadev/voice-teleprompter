const HEX_SHA_PATTERN = /^[0-9a-f]{7,}$/;

/**
 * Formats an application semver string and optional commit SHA into `v<semver>+<shortSha>`.
 * Omits the commit suffix when the SHA is missing, blank, or not valid hexadecimal.
 */
export function formatAppVersion(version: string, commitSha?: string): string {
  const normalizedVersion = `v${version.trim().replace(/^v/, '')}`;
  const candidate = commitSha?.trim().toLowerCase() ?? '';
  if (HEX_SHA_PATTERN.test(candidate)) {
    return `${normalizedVersion}+${candidate.slice(0, 7)}`;
  }
  return normalizedVersion;
}
