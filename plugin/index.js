import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

// Standalone plugin core. The DSH host should supply `dsh` (workspace and chat UI APIs).
const dataDir = join(homedir(), '.config', 'dsh', 'plugins', 'dsh-github-repo-picker');
const configFile = join(dataDir, 'config.json');
const api = 'https://api.github.com';

async function token() {
  try { return JSON.parse(await readFile(configFile, 'utf8')).token; }
  catch { return undefined; }
}
async function saveToken(value) {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  await writeFile(configFile, JSON.stringify({ token: value }), { mode: 0o600 });
  await chmod(configFile, 0o600);
}
async function request(path) {
  const t = await token();
  if (!t) throw new Error('Connectez GitHub avec un Personal Access Token (scope repo).');
  const res = await fetch(`${api}${path}`, { headers: { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  return res.json();
}
const run = (cmd, args, cwd) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { cwd, stdio: 'inherit' });
  p.on('error', reject); p.on('exit', code => code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`)));
});

export async function activate(dsh) {
  // PAT input is requested by the host; never log or pass the token to the agent.
  const connect = async () => {
    const value = await dsh.ui.promptSecret({ title: 'Connecter GitHub', message: 'Personal Access Token avec accès aux dépôts (scope repo)' });
    if (!value) return;
    await saveToken(value);
    await dsh.ui.notify('GitHub connecté');
  };
  const repos = async () => {
    const items = await request('/user/repos?per_page=100&sort=updated&visibility=all');
    return items.map(r => ({ label: `${r.full_name}${r.private ? ' (privé)' : ''}`, value: r.clone_url, description: r.description ?? '' }));
  };
  const select = async () => {
    if (!await token()) return connect();
    const selected = await dsh.ui.select({ title: 'Dépôt GitHub', searchable: true, options: await repos() });
    if (!selected) return;
    const workspace = await dsh.workspace.chooseDirectory({ suggestedName: selected.value.split('/').pop().replace(/\.git$/, '') });
    if (!workspace) return;
    try { await run('git', ['clone', selected.value, workspace]); }
    catch (e) {
      if (String(e).includes('already exists')) await run('git', ['-C', workspace, 'remote', 'set-url', 'origin', selected.value]);
      else throw e;
    }
    const slug = (await request('/')).login; // Authenticated user identity is the safe default; bot identity can be configured separately.
    await run('git', ['-C', workspace, 'config', 'user.name', `${slug}[bot]`]);
    await run('git', ['-C', workspace, 'config', 'user.email', `${slug}[bot]@users.noreply.github.com`]);
    await dsh.workspace.setActive(workspace);
  };
  // Requires the DSH extension host's chat-input trailing-action API.
  dsh.ui.registerChatInputAction({ id: 'github-repo-picker', label: 'Dépôt', icon: 'github', onClick: select });
  dsh.commands.register('github.connect', connect);
}
export async function deactivate() {}
