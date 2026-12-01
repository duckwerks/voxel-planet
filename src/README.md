# Kepler Reach source modules

These files are the v0.6.95 application split into ordered source fragments.

They are intentionally **not standalone ES modules yet**. The original application depends on one shared IIFE lexical scope. The build concatenates the fragments in the exact order in `build/modules.json`, preserving that scope and original statement order.

Do not add imports, exports, wrapper functions, renamed variables, or behavior changes during this first extraction. The purpose is to create maintainable file boundaries without changing the program.

From the repository root:

```sh
node build/build.mjs --verify
node build/build.mjs --verify-baseline
node build/build.mjs
```

`--verify` parses the concatenated source for JavaScript syntax. `--verify-baseline` is a historical check that passes only while the fragments are byte-identical to the original v0.6.95 file; it is expected to fail after intentional refactors. The build command writes a local candidate under `dist/`; it is not a production release.

See [the architecture map](../docs/MODULARIZATION_v0.6.95.md).
