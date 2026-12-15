| Commande | Résumé |
| --- | --- |
| `tiktools provider list` | lister les fournisseurs |
| `tiktools provider sessions` | lister les flux actifs des fournisseurs |
| `tiktools provider connect <id> <stream> <channel>` | connecter un flux du fournisseur **destructif** |
| `tiktools provider disconnect <id> <stream>` | déconnecter un flux du fournisseur **destructif** |
| `tiktools provider info <id>` | consulter les détails d’un fournisseur |
| `tiktools provider link <directory>` | lier un fournisseur local **destructif** |
| `tiktools provider unlink <id>` | supprimer un lien local **destructif** |
| `tiktools provider install <directory> <key-id> [--first-rollback <sha256&#124;none>]` | installer ou remplacer un fournisseur depuis un paquet signé **destructif** |
| `tiktools provider update <directory> <key-id> [--first-rollback <sha256&#124;none>]` | mettre à jour un fournisseur inclus ou installé avec un paquet signé **destructif** |
| `tiktools provider enable <id>` | activer un fournisseur **destructif** |
| `tiktools provider disable <id>` | désactiver un fournisseur **destructif** |
| `tiktools provider rollback <id>` | rétablir la version installée précédente ou la copie incluse **destructif** |
| `tiktools provider remove <id>` | supprimer un fournisseur **destructif** |
