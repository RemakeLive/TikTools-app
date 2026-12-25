# Plugin UI development lab

The regular frontend browser suite checks isolated iframe fallback. The
optional local lab previews the application-bundled integrated fixture;
it does not load installed packages into the main document.

```sh
bun scripts/task.ts plugin-ui-lab --mode=both --headed
```

Use `--mode=iframe` or `--mode=integrated` to select one case. It runs
on loopback using mock host data. It does not change package verification.
