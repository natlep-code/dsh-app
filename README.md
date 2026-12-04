# dsh-app

Plugin DeepSeek Harness `dsh-github-repo-picker` et bot GitHub Actions. Après la configuration initiale ci-dessous, le bot fonctionne automatiquement ; aucun serveur, webhook ni déploiement n’est nécessaire.

## Configuration initiale (une seule fois)

### 1. Créer et installer la GitHub App

Ouvrez **GitHub → Settings → Developer settings → GitHub Apps → New GitHub App** et configurez :

- **GitHub App name** : le nom de votre choix.
- **Homepage URL** : `https://github.com/natlep-code/dsh-app`.
- **Webhook / Active** : désactivé (aucun serveur requis).
- **Repository permissions → Contents** : **Read and write**.
- **Where can this GitHub App be installed?** : votre choix (compte personnel ou organisation).

Créez l’app, puis dans sa page **General**, copiez son **App ID** et cliquez **Generate a private key**. Téléchargez le fichier `.pem`.

Ensuite, dans **Install App**, installez l’app sur `natlep-code/dsh-app` (et sur les dépôts que vous voulez qu’elle puisse modifier).

### 2. Ajouter les deux secrets

Dans le dépôt `natlep-code/dsh-app`, ouvrez **Settings → Secrets and variables → Actions → New repository secret** et créez :

| Nom | Valeur |
|---|---|
| `APP_ID` | L’App ID numérique affiché dans les paramètres de l’app |
| `APP_PRIVATE_KEY` | Le contenu complet du fichier `.pem`, y compris les lignes `BEGIN` et `END` |

C’est terminé : aucun autre secret, serveur ou webhook n’est requis. Le workflow s’exécute sur les push vers `main` et peut également être lancé manuellement depuis **Actions → DSH bot status → Run workflow**. Il actualise `BOT_STATUS.md` avec un commit attribué à l’app.

## Installer le plugin DSH

```bash
npx @deepseek-ai/dsh plugin add https://github.com/natlep-code/dsh-app/tree/main/plugin
```

Le plugin ajoute l’action « Dépôt », récupère les dépôts GitHub avec `GET /user/repos`, clone le dépôt sélectionné et l’active comme espace de travail. **L’authentification du plugin est distincte du bot Actions** : dans la version actuelle, connectez le compte depuis DSH avec un Personal Access Token autorisé à accéder aux dépôts. Le jeton est conservé localement avec des permissions de fichier restreintes ; il n’est pas envoyé au workflow ni stocké dans ce dépôt.

> L’intégration UI et workspace dépend des points d’extension fournis par la version de DeepSeek Harness installée. OAuth Device Flow n’est pas encore implémenté par le plugin.
