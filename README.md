# dsh-app

Plugin DeepSeek Harness `dsh-github-repo-picker` et bot GitHub Actions. Aucun Personal Access Token, serveur, webhook ni déploiement n’est nécessaire.

## Configuration initiale (une seule fois)

### 1. Créer et installer la GitHub App

Ouvrez **GitHub → Settings → Developer settings → GitHub Apps → New GitHub App** et configurez :

- **GitHub App name** : le nom de votre choix.
- **Homepage URL** : `https://github.com/natlep-code/dsh-app`.
- **Webhook / Active** : désactivé (aucun serveur requis).
- **Enable Device Flow** : activé (dans **General** de l’app, après sa création).
- **Repository permissions → Contents** : **Read and write**.
- **Where can this GitHub App be installed?** : votre choix.

Créez l’app, copiez son **Client ID** (pour la connexion du plugin) et son **App ID** (pour le workflow). Dans **Install App**, installez l’app sur `natlep-code/dsh-app` et les dépôts voulus. Générez une clé privée uniquement pour le workflow Actions et téléchargez le fichier `.pem`.

### 2. Ajouter les secrets du workflow

Dans `natlep-code/dsh-app`, ouvrez **Settings → Secrets and variables → Actions → New repository secret** :

| Nom | Valeur |
|---|---|
| `APP_ID` | L’App ID numérique |
| `APP_PRIVATE_KEY` | Le contenu complet du fichier `.pem`, y compris les lignes `BEGIN` et `END` |

Le bot est prêt : il fonctionne sur les push vers `main` ou peut être lancé via **Actions → DSH bot status → Run workflow**.

## Installer et connecter le plugin (sans PAT)

```bash
npx @deepseek-ai/dsh plugin add https://github.com/natlep-code/dsh-app/tree/main/plugin
```

Au premier clic sur **Dépôt**, le plugin demande le **Client ID** de la GitHub App. Il le mémorise localement. Il ouvre ensuite le Device Flow GitHub : vous saisissez le code affiché sur `github.com/login/device` et autorisez l’application. Le jeton OAuth est enregistré dans la configuration locale du plugin avec des permissions de fichier restreintes ; il n’est jamais commité ni transmis au workflow. La clé privée de l’app ne va pas dans le plugin.

Le plugin liste les dépôts accessibles, clone le dépôt sélectionné et l’active comme espace de travail. L’intégration UI et workspace dépend des points d’extension de la version de DeepSeek Harness installée.
