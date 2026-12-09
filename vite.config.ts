import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite-plus';

const ENTRIES = {
    'background/script': 'background/script.ts',
    'discord/script': 'discord/script.ts',
    'spwn/script': 'sources/spwn/script.ts',
    'youtube/script': 'sources/youtube/script.ts',
    popup: 'popup/index.html',
} as const;

type EntryName = keyof typeof ENTRIES;

function isEntryName(value: string): value is EntryName {
    return value in ENTRIES;
}

function singleChunkBuild(): Plugin {
    return {
        name: 'single-chunk-build-guard',
        generateBundle(_options, bundle) {
            const chunkCount = Object.values(bundle).filter(
                (output) => output.type === 'chunk',
            ).length;

            if (chunkCount > 1) {
                throw new Error(
                    `${chunkCount} entries were built at once, so rolldown ` +
                        'emitted a shared chunk that the classic content ' +
                        'scripts cannot import. Run "npm run build", which ' +
                        'builds one entry per pass.',
                );
            }
        },
    };
}

export default defineConfig(() => {
    // Set by each `build:<entry>` script. Every tool that only reads this
    // config (editors, `vp check`) leaves it unset and must not be made to
    // fail: it falls back to listing every entry, which `singleChunkBuild`
    // then refuses to actually build.
    const requested = process.env.BUILD_ENTRY;
    const entry =
        requested !== undefined && isEntryName(requested) ? requested : null;

    return {
        root: 'src',
        base: '/',
        publicDir: entry === 'popup' ? '../public' : false,
        plugins: [react(), tailwindcss(), singleChunkBuild()],
        lint: {
            rules: {
                'typescript/no-floating-promises': 'off',
                'typescript/no-non-null-assertion': 'error',
                'typescript/no-unnecessary-type-assertion': 'error',
                'eslint/no-unused-vars': ['error', { args: 'after-used' }],
                'eslint/max-depth': ['error', 4],
                // `typescript/no-unnecessary-condition` stays off.
                // `noUncheckedIndexedAccess` cut its findings from 28 to 8, but
                // the rest are still conditionals that are correct at runtime:
                // `badges.ts` reads a module-scope flag that another call sets
                // while it awaits, and `document.querySelector` is modelled as
                // non-null. Acting on them would delete working guards, and
                // suppressing each site would add more noise than signal.
                //
                // `import/no-duplicates` resolves as a rule name but never
                // fires under this setup, so it would be dead configuration.
            },
            options: {
                typeAware: true,
                typeCheck: true,
            },
        },
        fmt: {
            printWidth: 80,
            tabWidth: 4,
            singleQuote: true,
            trailingComma: 'all',
        },
        build: {
            outDir: '../dist',
            emptyOutDir: false,
            assetsDir: 'popup/assets',
            rolldownOptions: {
                input:
                    entry === null
                        ? { ...ENTRIES }
                        : { [entry]: ENTRIES[entry] },
                output: {
                    format: 'es',
                    entryFileNames: (chunk) => {
                        const facadeModuleId = chunk.facadeModuleId;

                        // Source scripts live in `sources/<source>/script.ts`
                        // and build to `<source>/script.js`.
                        const sourceDirectory = facadeModuleId?.match(
                            /\/sources\/([^/]+)\/script\.ts$/,
                        )?.[1];

                        if (sourceDirectory) {
                            return `${sourceDirectory}/script.js`;
                        }

                        const isScriptDirectory = [
                            'background',
                            'discord',
                        ].find((directory) =>
                            facadeModuleId?.endsWith(`/${directory}/script.ts`),
                        );

                        return isScriptDirectory
                            ? `${isScriptDirectory}/script.js`
                            : 'popup/assets/[name]-[hash].js';
                    },
                    assetFileNames: 'popup/assets/[name]-[hash][extname]',
                },
            },
        },
    };
});
