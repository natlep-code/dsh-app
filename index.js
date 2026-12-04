import { defineTool } from '@deepseek-ai/dsh-tools';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdir, readFile, writeFile, chmod, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';

export const name = 'dsh-github-repo-picker';
export const inject = ['tools'];
const dir = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'plugins', name);
const stateFile = join(dir, 'state.json');
async function state() { try { return JSON.parse(await readFile(stateFile, 'utf8')); } catch { return {}; } }
async function save(s) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(stateFile, JSON.stringify(s), { mode: 0o600 });
  await chmod(stateFile, 0o600);
}
async function github(path) {
  const { token } = await state();
  if (!token) throw new Error('GitHub non connecté. Appelle github_repo avec action="authorize" et le Client ID de la GitHub App.');
  const r = await fetch(`https://api.github.com${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!r.ok) throw new Error(`GitHub API ${r.status}: ${await r.text()}`);
  return r.json();
}
const exec = (command, args, cwd, env = process.env) => new Promise((ok, no) => {
  const p = spawn(command, args, { cwd, env, stdio: 'ignore' });
  p.on('error', no); p.on('exit', code => code === 0 ? ok() : no(new Error(`${command} exited ${code}`)));
});
async function deviceStart(clientId) {
  if (!clientId) throw new Error('Fournis le Client ID de la GitHub App (pas son App ID). Active Device Flow dans les paramètres de l’app.');
  const r = await fetch('https://github.com/login/device/code', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId }) });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(`Device Flow: ${data.error_description || data.error || r.status}`);
  await save({ ...await state(), clientId, deviceCode: data.device_code, expiresAt: Date.now() + data.expires_in * 1000, interval: data.interval || 5 });
  return { verification_uri: data.verification_uri, user_code: data.user_code, instruction: `Ouvre ${data.verification_uri}, saisis ${data.user_code}, puis rappelle github_repo avec action="authorize" et phase="complete".` };
}
async function devicePoll() {
  const s = await state();
  if (!s.deviceCode || Date.now() > s.expiresAt) throw new Error('Aucun code en attente ou code expiré. Relance action="authorize".');
  const r = await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: s.clientId, device_code: s.deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }) });
  const data = await r.json();
  if (data.access_token) { await save({ clientId: s.clientId, token: data.access_token }); return { connected: true, message: 'GitHub connecté. Tu peux demander la liste ou le clonage de dépôts.' }; }
  if (data.error === 'authorization_pending') return { connected: false, pending: true, retry_after_seconds: s.interval, instruction: 'L’autorisation n’est pas encore terminée. Rappelle github_repo avec action="authorize", phase="complete" dans quelques secondes.' };
  if (data.error === 'slow_down') { await save({ ...s, interval: s.interval + 5 }); return { connected: false, pending: true, retry_after_seconds: s.interval + 5 }; }
  throw new Error(`Device Flow: ${data.error_description || data.error || r.status}`);
}
export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'github_repo',
    description: 'Connecte GitHub via le Device Flow de la GitHub App (aucun PAT), liste les dépôts accessibles ou clone un dépôt dans un chemin local. Utilise cette capacité quand l’utilisateur veut choisir, lister ou préparer un dépôt GitHub.',
    parameters: {
      action: { type: 'string', required: true, enum: ['authorize', 'list', 'clone'], description: 'authorize démarre/termine la connexion; list liste les dépôts; clone clone un dépôt.' },
      phase: { type: 'string', description: 'Pour authorize : omettre ou start pour obtenir un code, complete pour vérifier l’autorisation.' },
      client_id: { type: 'string', description: 'Client ID de la GitHub App (nécessaire au premier authorize, pas son App ID).' },
      query: { type: 'string', description: 'Filtre facultatif du nom complet du dépôt.' },
      repository: { type: 'string', description: 'Nom complet owner/repo à cloner.' },
      destination: { type: 'string', description: 'Chemin local absolu du dossier de destination pour clone.' }
    },
    output: {
      schema: {
        type: 'object', additionalProperties: true,
        properties: {
          connected: { type: 'boolean' }, pending: { type: 'boolean' }, message: { type: 'string' },
          verification_uri: { type: 'string' }, user_code: { type: 'string' }, instruction: { type: 'string' },
          retry_after_seconds: { type: 'number' }, repositories: { type: 'array', items: { type: 'object', additionalProperties: true } },
          cloned: { type: 'string' }, destination: { type: 'string' }, note: { type: 'string' }
        }
      },
      render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }]
    },
    async execute(args) {
      if (args.action === 'authorize') return args.phase === 'complete' ? devicePoll() : deviceStart(args.client_id || (await state()).clientId);
      if (args.action === 'list') {
        const repos = await github('/user/repos?per_page=100&sort=updated&visibility=all');
        const filtered = args.query ? repos.filter(r => r.full_name.toLowerCase().includes(String(args.query).toLowerCase())) : repos;
        return { repositories: filtered.map(r => ({ name: r.full_name, private: r.private, description: r.description, clone_url: r.clone_url, default_branch: r.default_branch })) };
      }
      if (args.action === 'clone') {
        if (!args.repository || !args.destination) throw new Error('Pour clone, indique repository (owner/repo) et destination absolue.');
        const repo = await github(`/repos/${args.repository.split('/').map(encodeURIComponent).join('/')}`);
        const target = resolve(args.destination);
        const { token } = await state();
        const askpassDir = await mkdtemp(join(tmpdir(), 'dsh-gh-'));
        try {
          const script = join(askpassDir, 'askpass');
          const tokenFile = join(askpassDir, 'token');
          await writeFile(script, '#!/bin/sh\ncase "$1" in *Username*) echo x-access-token;; *) cat "$DSH_GITHUB_TOKEN_FILE";; esac\n', { mode: 0o700 });
          await writeFile(tokenFile, token, { mode: 0o600 });
          await exec('git', ['clone', repo.clone_url, target], undefined, { ...process.env, GIT_ASKPASS: script, GIT_TERMINAL_PROMPT: '0', DSH_GITHUB_TOKEN_FILE: tokenFile });
        } finally { await rm(askpassDir, { recursive: true, force: true }); }
        const user = await github('/user');
        await exec('git', ['-C', target, 'config', 'user.name', user.login]);
        await exec('git', ['-C', target, 'config', 'user.email', user.email || `${user.id}+${user.login}@users.noreply.github.com`]);
        return { cloned: repo.full_name, destination: target, note: 'Le clone est prêt. Ouvre/active ce dossier comme workspace dans DSH.' };
      }
      throw new Error('Action non reconnue.');
    }
  }));
}
