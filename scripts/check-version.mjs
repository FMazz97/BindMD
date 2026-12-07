// Release check: the tag (argument, or GITHUB_REF_NAME in GitHub Actions) must be "v" + the version of
// packages/app/package.json, which the installer, latest.yml and electron-updater use.
// Usage: node scripts/check-version.mjs [vX.Y.Z]
import { readFileSync } from 'node:fs';

const tag = process.argv[2] ?? process.env.GITHUB_REF_NAME;
const version = JSON.parse(readFileSync(new URL('../packages/app/package.json', import.meta.url), 'utf8')).version;
if (!tag) {
  console.error('No tag: pass it as argument (node scripts/check-version.mjs v1.2.3)');
  process.exit(1);
}
if (tag !== `v${version}`) {
  console.error(`The tag ${tag} does not match the app version ${version}: change "version" in packages/app/package.json or the tag`);
  process.exit(1);
}
console.log(`Tag ${tag} matches the app version`);
