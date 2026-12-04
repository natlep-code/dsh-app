import { mkdir, readFile, writeFile, chmod, mkdtemp, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const dataDir = join(homedir(), '.config', 'dsh', 'plugins', 'dsh-github-repo-picker');
const configFile = join(dataDir, 'config.json');
const api = 'https://api.github.com';
const clientIdFile = join(dataDir, 'client-id');
async function readJson(path) { try { return JSON.parse(await readFile(path, 'utf8')); } catch { return {}; } }
async function saveJson(path, value) {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(value), { mode: 0o600 });
  await chmod(path, 0o600);
}
async function token() { return (await readJson(configFile)).token; }
async function getClientId(dsh) {
  try { return (await readFile(clientIdFile, 'utf8')).trim(); } catch {}
  const id = (await dsh.ui.promptText({ title: 'Configurer GitHub', message: 'Client ID de la GitHub App (pas le numéro App ID)' }))?.trim();
  if (!id) return undefined;
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  await writeFile(clientIdFile, id, { mode: 0o600 });
  return id;
}
async function connect(dsh) {
  const clientId = await getClientId(dsh);
  if (!clientId) return;
  const start = await fetch('https://github.com/login/device/code', {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: new URLSearchParams({ client_id: clientId })
  });
  if (!start.ok) throw new Error(`GitHub Device Flow ${start.status}: ${await start.text()}`);
  const device = await start.json();
  await dsh.ui.showDeviceCode({ url: device.verification_uri, code: device.user_code, message: 'Ouvrez le lien GitHub et saisissez le code pour autoriser cette application.' });
  const expiresAt = Date.now() + device.expires_in * 1000;
  let interval = (device.interval ?? 5) * 1000;
  while (Date.now() < expiresAt) {
    await new Promise(resolve => setTimeout(resolve, interval));
    const poll = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: new URLSearchParams({ client_id: clientId, device_code: device.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' })
    });
    const result = await poll.json();
    if (result.access_token) {
      await saveJson(configFile, { token: result.access_token });
      await dsh.ui.notify('Compte GitHub connecté.');
      return;
    }
    if (result.error === 'authorization_pending') continue;
    if (result.error === 'slow_down') { interval += 5000; continue; }
    throw new Error(`Autorisation GitHub refusée ou invalide : ${result.error ?? poll.status}`);
  }
  throw new Error('Code de connexion expiré. Relancez la connexion GitHub.');
}
async function request(path) {
  const t = await token();
  if (!t) throw new Error('Connectez votre compte GitHub via la commande github.connect.');
  const res = await fetch(`${api}${path}`, { headers: { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  return res.json();
}
const run = (cmd, args, cwd, env = process.env) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { cwd, env, stdio: 'inherit' });
  p.on('error', reject); p.on('exit', code => code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`)));
});
async function cloneAuthenticated(url, target) {
  const t = await token();
  const askpassDir = await mkdtemp(join(tmpdir(), 'dsh-gh-askpass-'));
  const askpass = join(askpassDir, 'askpass');
  try {
    await writeFile(askpass, '#!/bin/sh\ncase "$1" in *Username*) echo x-access-token;; *) cat "$DSH_GITHUB_TOKEN_FILE";; esac\n', { mode: 0o700 });
    const tokenFile = join(askpassDir, 'token');
    await writeFile(tokenFile, t, { mode: 0o600 });
    await run('git', ['clone', url, target], undefined, { ...process.env, GIT_ASKPASS: askpass, GIT_TERMINAL_PROMPT: '0', DSH_GITHUB_TOKEN_FILE: tokenFile });
  } finally { await rm(askpassDir, { recursive: true, force: true }); }
}

export async function activate(dsh) {
  const repos = async () => {
    const items = await request('/user/repos?per_page=100&sort=updated&visibility=all');
    return items.map(r => ({ label: `${r.full_name}${r.private ? ' (privé)' : ''}`, value: r.clone_url, description: r.description ?? '' }));
  };
  const select = async () => {
    if (!await token()) return connect(dsh);
    const selected = await dsh.ui.select({ title: 'Dépôt GitHub', searchable: true, options: await repos() });
    if (!selected) return;
    const workspace = await dsh.workspace.chooseDirectory({ suggestedName: selected.value.split('/').pop().replace(/\.git$/, '') });
    if (!workspace) return;
    try { await cloneAuthenticated(selected.value, workspace); }
    catch (e) {
      if (String(e).includes('already exists')) await run('git', ['-C', workspace, 'remote', 'set-url', 'origin', selected.value]);
      else throw e;
    }
    const user = await request('/user');
    await run('git', ['-C', workspace, 'config', 'user.name', user.login]);
    await run('git', ['-C', workspace, 'config', 'user.email', user.email ?? `${user.id}+${user.login}@users.noreply.github.com`]);
    await dsh.workspace.setActive(workspace);
  };
  dsh.ui.registerChatInputAction({ id: 'github-repo-picker', label: 'Dépôt', icon: 'github', onClick: select });
  dsh.commands.register('github.connect', () => connect(dsh));
}
export async function deactivate() {}
