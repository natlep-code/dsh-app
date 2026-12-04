export const name = 'dsh-github-repo-picker';

// DSH loads plugins through Cordis `apply(ctx)`. The UI extension API is not
// available as the invented `dsh.ui` global used in earlier prototype code.
export function apply(ctx) {
  console.log('[dsh-github-repo-picker] bundle loaded', Boolean(ctx));
}
