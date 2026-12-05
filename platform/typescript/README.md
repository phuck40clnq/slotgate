# platform/typescript

The shared compiler configuration of every TypeScript package in Slot Gate. For anyone who changes how TypeScript code is checked.

## Why it exists

Every package extends `tsconfig.base.json`, so the SDK and the demo school are checked with the same strictness. Dependency versions live in the catalog of the root `pnpm-workspace.yaml` instead, because pnpm reads a catalog only there.

## Run

Install every package, then build, typecheck, lint and test them all:

```bash
pnpm install
pnpm run verify
```

## Details

`tsconfig.base.json` turns on `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly` and `verbatimModuleSyntax`, and each package adds its own module settings and libraries. The root `biome.jsonc` lints and formats every package.
