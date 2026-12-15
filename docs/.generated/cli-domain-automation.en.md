| Command | Summary |
| --- | --- |
| `tiktools automation list [--kind event\|action\|all]` | list automation rules |
| `tiktools automation context [--event-type t]` | template context available to rules |
| `tiktools automation get <id> [--kind event\|action]` | read one rule |
| `tiktools automation create --record json [--kind event\|action]` | create a rule |
| `tiktools automation update <id> --record json [--kind event\|action]` | update a rule |
| `tiktools automation delete <id> [--kind event\|action]` | delete a rule **destructive** |
| `tiktools automation enable <id> [--kind event\|action]` | enable a rule |
| `tiktools automation disable <id> [--kind event\|action]` | disable a rule |
| `tiktools automation test (--id <id> \| --record json) [--kind event\|action] [--trigger t] [--event json]` | dry-run a rule against a sample event |
| `tiktools automation fire --trigger <type> [--event json] [--record json]` | fire a trigger manually |
| `tiktools automation match (--comment text [--user id] \| --event json)` | explain which events would match, without executing |
