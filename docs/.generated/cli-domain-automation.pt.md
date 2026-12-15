| Comando | Resumo |
| --- | --- |
| `tiktools automation list [--kind event\|action\|all]` | listar as regras de automação |
| `tiktools automation context [--event-type t]` | contexto de modelo disponível para as regras |
| `tiktools automation get <id> [--kind event\|action]` | ler uma regra |
| `tiktools automation create --record json [--kind event\|action]` | criar uma regra |
| `tiktools automation update <id> --record json [--kind event\|action]` | atualizar uma regra |
| `tiktools automation delete <id> [--kind event\|action]` | excluir uma regra **destrutivo** |
| `tiktools automation enable <id> [--kind event\|action]` | ativar uma regra |
| `tiktools automation disable <id> [--kind event\|action]` | desativar uma regra |
| `tiktools automation test (--id <id> \| --record json) [--kind event\|action] [--trigger t] [--event json]` | testar uma regra em seco contra um evento de amostra |
| `tiktools automation fire --trigger <type> [--event json] [--record json]` | disparar um gatilho manualmente |
| `tiktools automation match (--comment text [--user id] \| --event json)` | explicar quais eventos corresponderiam, sem executar |
