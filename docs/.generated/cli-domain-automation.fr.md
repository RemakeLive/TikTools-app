| Commande | Résumé |
| --- | --- |
| `tiktools automation list [--kind event\|action\|all]` | lister les règles d'automatisation |
| `tiktools automation context [--event-type t]` | contexte de modèle disponible pour les règles |
| `tiktools automation get <id> [--kind event\|action]` | lire une règle |
| `tiktools automation create --record json [--kind event\|action]` | créer une règle |
| `tiktools automation update <id> --record json [--kind event\|action]` | mettre à jour une règle |
| `tiktools automation delete <id> [--kind event\|action]` | supprimer une règle **destructif** |
| `tiktools automation enable <id> [--kind event\|action]` | activer une règle |
| `tiktools automation disable <id> [--kind event\|action]` | désactiver une règle |
| `tiktools automation test (--id <id> \| --record json) [--kind event\|action] [--trigger t] [--event json]` | tester une règle à blanc contre un événement d'exemple |
| `tiktools automation fire --trigger <type> [--event json] [--record json]` | déclencher un déclencheur manuellement |
| `tiktools automation match (--comment text [--user id] \| --event json)` | expliquer quels événements correspondraient, sans exécuter |
