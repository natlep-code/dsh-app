# dsh-app

Contient le plugin `dsh-github-repo-picker` et un workflow GitHub Actions de démonstration utilisant une GitHub App.

## GitHub App (sans serveur)

1. Dans **Settings → Developer settings → GitHub Apps → New GitHub App**, créez l’application. Un serveur et un webhook ne sont pas nécessaires : désactivez **Active** sous Webhook.
2. Accordez au minimum la permission de dépôt **Contents: Read and write** et installez l’application sur ce dépôt (ou sur les dépôts concernés).
3. Notez l’App ID. Générez une clé privée et téléchargez le fichier `.pem`.
4. Dans **Settings → Secrets and variables → Actions**, ajoutez les secrets de dépôt `APP_ID` (valeur numérique) et `APP_PRIVATE_KEY` (contenu complet du fichier PEM).
5. Lancez **Actions → DSH bot status → Run workflow**. Le workflow met à jour `BOT_STATUS.md` et pousse le commit avec l’identité `[bot]`. Pour une attribution par GitHub comme App bot, le token de l’application doit disposer d’un accès au dépôt.

Le workflow s’exécute aussi sur les push vers `main`, sauf lorsque l’acteur est `dsh-agent[bot]`. Le mail demandé dans le cahier des charges est conservé tel quel ; pour une adresse GitHub noreply valide, remplacez `@://github.com` par `@users.noreply.github.com`.

## Plugin DSH

Installation depuis ce dépôt :

```bash
npx @deepseek-ai/dsh plugin add https://github.com/natlep-code/dsh-app/tree/main/plugin
```

Le plugin expose l’action « Dépôt » via le point d’extension `chat-input.trailing`, affiche les dépôts obtenus avec `GET /user/repos`, clone le dépôt sélectionné dans le dossier choisi et active cet espace de travail. Utilisez la commande `github.connect` pour enregistrer un Personal Access Token avec accès aux dépôts. Le fichier est limité aux permissions utilisateur (`0700` pour le dossier, `0600` pour la configuration) ; le jeton ne doit jamais être commité.

> L’API UI et workspace dépend de la version de l’hôte DSH. Le plugin appelle `dsh.ui.registerChatInputAction`, `dsh.ui.select/promptSecret` et `dsh.workspace.*` ; vérifiez la compatibilité de ces points d’extension avec votre version de DSH. Le dépôt ne fournit pas de client OAuth ; le PAT est le flux d’authentification pris en charge ici.
