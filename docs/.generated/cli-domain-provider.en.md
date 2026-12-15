| Command | Summary |
| --- | --- |
| `tiktools provider list` | list providers |
| `tiktools provider sessions` | list active provider streams |
| `tiktools provider connect <id> <stream> <channel>` | connect a provider stream **destructive** |
| `tiktools provider disconnect <id> <stream>` | disconnect a provider stream **destructive** |
| `tiktools provider info <id>` | inspect a provider |
| `tiktools provider link <directory>` | link a local provider **destructive** |
| `tiktools provider unlink <id>` | remove a local override **destructive** |
| `tiktools provider install <directory> <key-id> [--first-rollback <sha256&#124;none>]` | install or replace a provider from a signed package directory **destructive** |
| `tiktools provider update <directory> <key-id> [--first-rollback <sha256&#124;none>]` | replace an existing bundled or installed provider with a signed package **destructive** |
| `tiktools provider enable <id>` | enable a provider **destructive** |
| `tiktools provider disable <id>` | disable a provider **destructive** |
| `tiktools provider rollback <id>` | restore the previous installed release or the bundled provider **destructive** |
| `tiktools provider remove <id>` | remove a provider **destructive** |
