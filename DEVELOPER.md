# Developer guide

Instructions for setting up and working on this repository locally.

## Run the project

Install dependencies:

```bash
npm install
```

Run the dev server (Vite):

```bash
npm run dev
```

Then the app should be available at <http://localhost:5173>

## Lint

```bash
npm run lint
```

## Type check

```bash
npm run typecheck
```

`tsc` here is TypeScript 7, the native compiler. TypeScript 7.0 does not ship a
JavaScript compiler API, which linting still needs, so the two compilers are
installed side by side through npm aliases:

- `@typescript/native` → `typescript@^7`, owner of the `tsc` binary
- `typescript` → `@typescript/typescript6`, owner of the compiler API used by
  `typescript-eslint` (also provides `tsc6`)

Keep both aliases until TypeScript 7.1's API is supported by a stable
`typescript-eslint` release.

## Build

```bash
npm run build
```

## Running tests

Validate URLs and image formats using:

```bash
npm test
```
