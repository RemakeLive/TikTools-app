| Comando | Resumen |
| --- | --- |
| `tiktools automation list [--kind event\|action\|all]` | listar las reglas de automatización |
| `tiktools automation context [--event-type t]` | contexto de plantilla disponible para las reglas |
| `tiktools automation get <id> [--kind event\|action]` | leer una regla |
| `tiktools automation create --record json [--kind event\|action]` | crear una regla |
| `tiktools automation update <id> --record json [--kind event\|action]` | actualizar una regla |
| `tiktools automation delete <id> [--kind event\|action]` | eliminar una regla **destructivo** |
| `tiktools automation enable <id> [--kind event\|action]` | activar una regla |
| `tiktools automation disable <id> [--kind event\|action]` | desactivar una regla |
| `tiktools automation test (--id <id> \| --record json) [--kind event\|action] [--trigger t] [--event json]` | probar una regla en seco contra un evento de muestra |
| `tiktools automation fire --trigger <type> [--event json] [--record json]` | disparar un trigger manualmente |
| `tiktools automation match (--comment text [--user id] \| --event json)` | explicar qué eventos coincidirían, sin ejecutar |
