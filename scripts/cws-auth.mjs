// Gives release.yml its Chrome Web Store credentials, without ever printing them.
//   node scripts/cws-auth.mjs [path/to/client_secret_*.json]
// 1. Waits for the OAuth client JSON (Google Auth Platform > Clients > Download JSON) in Downloads.
// 2. Opens Google's consent page. Sign in with the account that owns the developer dashboard.
// 3. Checks that the new token can really read Sifter's store item.
// 4. Stores the client ID, client secret and refresh token as GitHub Actions secrets.
// Nothing is stored unless step 3 passes. Setup and context: docs/RELEASING.md.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPO = 'danieljpuusitalo/sifter';
const PUBLISHER = 'd386c06c-0082-42d9-ba22-512e153c86db';
const ITEM = 'bjmipjakmbcipmioiiboacddkjmbjfck';
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const WAIT_MS = 30 * 60 * 1000;

const fail = (message) => {
  console.error(`FAILED: ${message}`);
  process.exit(1);
};
const timer = setTimeout(() => fail('nothing happened for 30 minutes. Run it again.'), WAIT_MS);

/** The client in a Desktop app JSON, or null while it is missing, half written or another type. */
function readClient(path) {
  try {
    const { installed } = JSON.parse(readFileSync(path, 'utf8'));
    return installed?.client_id && installed?.client_secret ? installed : null;
  } catch {
    return null;
  }
}

function newestClient(dir) {
  const files = readdirSync(dir)
    .filter((name) => /^client_secret.*\.json$/.test(name))
    .map((name) => join(dir, name))
    .map((path) => ({ path, at: statSync(path).mtimeMs }))
    .sort((a, b) => b.at - a.at);
  for (const { path } of files) {
    const client = readClient(path);
    // Other projects' clients can sit in the same folder.
    if (client?.project_id === 'sifter-publish') return { path, client };
  }
  return null;
}

async function getClient() {
  const given = process.argv[2];
  if (given) return { path: given, client: readClient(given) ?? fail('not a Desktop app client JSON.') };
  const dir = join(homedir(), 'Downloads');
  console.log('Waiting for the sifter-publish client JSON in Downloads...');
  for (;;) {
    const found = newestClient(dir);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const { path, client } = await getClient();
console.log('Client JSON found.');

const state = randomBytes(24).toString('base64url');
const verifier = randomBytes(48).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');

const { code, redirect } = await new Promise((done) => {
  const server = createServer((req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const url = new URL(req.url, base);
    if (url.pathname === '/start') {
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: base,
        response_type: 'code',
        scope: SCOPE,
        access_type: 'offline',
        prompt: 'select_account consent',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      }).toString();
      res.writeHead(302, { location: auth.href }).end();
      return;
    }
    if (url.pathname !== '/' || url.searchParams.get('state') !== state) {
      res.writeHead(404).end();
      return;
    }
    const answer = url.searchParams.get('code');
    res.writeHead(200, { 'content-type': 'text/plain', connection: 'close' });
    res.end(answer ? 'Approved. You can close this tab.' : 'Not approved. You can close this tab.');
    server.close();
    if (!answer) fail('access was not approved in the browser.');
    done({ code: answer, redirect: base });
  });
  server.listen(0, '127.0.0.1', () => {
    const start = `http://127.0.0.1:${server.address().port}/start`;
    console.log(`Approve access in the browser. If no tab opened: ${start}`);
    const [cmd, args] =
      process.platform === 'win32'
        ? ['rundll32', ['url.dll,FileProtocolHandler', start]]
        : [process.platform === 'darwin' ? 'open' : 'xdg-open', [start]];
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  });
});

const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  body: new URLSearchParams({
    client_id: client.client_id,
    client_secret: client.client_secret,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirect,
  }),
});
const token = await tokenResponse.json();
if (!token.refresh_token) fail(`Google gave no refresh token (${tokenResponse.status} ${token.error ?? ''}).`);

const status = await fetch(
  `https://chromewebstore.googleapis.com/v2/publishers/${PUBLISHER}/items/${ITEM}:fetchStatus`,
  { headers: { authorization: `Bearer ${token.access_token}` } },
);
const item = await status.json().catch(() => ({}));
if (!status.ok) {
  fail(`the token can't read Sifter's store item (${status.status} ${item.error?.status ?? ''}). Wrong Google account?`);
}
const describe = (revision) =>
  revision
    ? `${revision.state} ${(revision.distributionChannels ?? []).map((c) => c.crxVersion).join(', ')}`.trim()
    : 'none';
console.log(`Store access works. Published: ${describe(item.publishedItemRevisionStatus)}.`);
console.log(`Submitted: ${describe(item.submittedItemRevisionStatus)}.`);

for (const [name, value] of [
  ['CWS_CLIENT_ID', client.client_id],
  ['CWS_CLIENT_SECRET', client.client_secret],
  ['CWS_REFRESH_TOKEN', token.refresh_token],
  ['CWS_PUBLISHER_ID', PUBLISHER],
  ['CWS_EXTENSION_ID', ITEM],
]) {
  // Through stdin, so no value appears in a process list.
  const set = spawnSync('gh', ['secret', 'set', name, '--repo', REPO], { input: value, encoding: 'utf8' });
  if (set.status !== 0) fail(`gh could not set ${name}: ${set.error?.message ?? set.stderr}`);
  console.log(`Set ${name}.`);
}
clearTimeout(timer);
console.log(`DONE. Delete the client JSON now, it holds the secret: ${path}`);
