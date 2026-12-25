import type { Adapter } from './schema';
import facebook from './facebook.json';
import google from './google.json';
import instagram from './instagram.json';
import linkedin from './linkedin.json';
import reddit from './reddit.json';
import threads from './threads.json';
import x from './x.json';
import { type RawAdapter, withDefaults } from './defaults';

// The adapters are validated by AdapterSchema in the unit tests (which also assert
// that `withDefaults` below agrees with the schema for every shipped adapter), so
// the content script does not carry zod or pay for a parse at every page load.

export { withDefaults } from './defaults';
export type { RawAdapter } from './defaults';

// A cast, not an annotation: TypeScript reads a JSON string as `string`, never as the
// schema's 'sponsored' | 'suggested'. The adapters test parses every file for real.
export const RAW_ADAPTERS = [linkedin, reddit, google, x, instagram, facebook, threads] as RawAdapter[];
export const ADAPTERS: Adapter[] = RAW_ADAPTERS.map(withDefaults);

function hostMatches(hostname: string, host: string): boolean {
  const h = hostname.toLowerCase();
  return h === host || h.endsWith(`.${host}`);
}

export function adapterFor(hostname: string): Adapter | null {
  return ADAPTERS.find((a) => a.hosts.some((host) => hostMatches(hostname, host))) ?? null;
}
