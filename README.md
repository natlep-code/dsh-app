# dsh-app

Plugin DeepSeek Harness `dsh-github-repo-picker` et bot GitHub Actions. Aucun Personal Access Token, serveur, webhook ni déploiement n’est nécessaire.

## Configuration initiale

Dans les paramètres de la GitHub App : active **Enable Device Flow**, garde **Webhook / Active** désactivé et récupère le **Client ID** (pas l’App ID). Pour le workflow Actions, l’app doit avoir **Repository permissions → Contents: Read and write**, être installée sur `natlep-code/dsh-app` et les secrets Actions `APP_ID` + `APP_PRIVATE_KEY` doivent être configurés.

## Installer / mettre à jour le plugin

```bash
dsh plugin --profile tui add git+https://github.com/natlep-code/dsh-app.git
```

Remplace `tui` par le profil utilisé (`web`, `headless`, etc.), puis redémarre DSH. L’installation via git doit pointer sur le dépôt racine, pas sur `/tree/main/plugin`.

## Utiliser le plugin

Dans DSH, demande à l’agent : **« Connecte GitHub avec ma GitHub App »**. Le plugin fournit l’outil `github_repo` :

1. Il te demande le **Client ID** de l’app et retourne un code ainsi qu’un lien GitHub. Ouvre le lien, saisis le code et autorise l’app.
2. Demande à l’agent de terminer l’autorisation quand tu as validé le code.
3. Demande **« Liste mes dépôts GitHub »**.
4. Demande **« Clone owner/repo dans /chemin/local »** en donnant un chemin absolu.

L’outil `github_repo` prend les actions `authorize` (phases `start` puis `complete`), `list` (filtre facultatif `query`) et `clone` (`repository` et `destination`). Le clone utilise le jeton OAuth temporairement via Git askpass ; aucun PAT n’est requis ou écrit dans le dépôt. Après le clone, ouvre le dossier indiqué comme workspace DSH si le profil ne l’active pas automatiquement.

Le bot GitHub Actions est distinct du plugin : il met à jour `BOT_STATUS.md` sur les push vers `main` avec l’identité de l’app.
