import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';

export function imageVersion(bytes) {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 16);
}

// Public images keep their filenames for editor uploads and external links.
// Version every local image literal, including images in content JSON and JSX.
export function versionImages() {
  let root;
  const versions = new Map();
  return {
    name: 'version-public-images',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    buildStart() {
      versions.clear();
    },
    transform(code, id) {
      const file = id.split('?')[0];
      if (
        id !== '\0virtual:combo-index' &&
        (!/\.(?:jsx?|json|css)$/.test(file) ||
          !['src', 'content'].some((dir) =>
            file.replaceAll('\\', '/').startsWith(`${root.replaceAll('\\', '/')}/${dir}/`),
          ))
      )
        return null;
      const result = code.replace(
        /(['"])(\/?img\/[^'"\r\n?#]+\.(?:png|jpe?g|webp|svg|gif|avif))\1/gi,
        (match, quote, image) => {
          const source = resolve(root, 'public', image.replace(/^\//, ''));
          if (!source.startsWith(`${resolve(root, 'public')}${sep}`)) return match;
          if (!versions.has(source)) {
            try {
              versions.set(source, imageVersion(readFileSync(source)));
              this.addWatchFile(source);
            } catch (error) {
              if (error.code !== 'ENOENT') throw error;
              // Editor placeholders and missing optional images retain their original URLs.
              versions.set(source, null);
            }
          }
          const version = versions.get(source);
          return version ? `${quote}${image}?v=${version}${quote}` : match;
        },
      );
      return result === code ? null : { code: result, map: null };
    },
  };
}
