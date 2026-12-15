| Comando | Resumo |
| --- | --- |
| `tiktools provider list` | listar os provedores |
| `tiktools provider sessions` | listar as transmissões ativas dos provedores |
| `tiktools provider connect <id> <stream> <channel>` | conectar uma transmissão do provedor **destrutivo** |
| `tiktools provider disconnect <id> <stream>` | desconectar uma transmissão do provedor **destrutivo** |
| `tiktools provider info <id>` | consultar os detalhes de um provedor |
| `tiktools provider link <directory>` | vincular um provedor local **destrutivo** |
| `tiktools provider unlink <id>` | remover um vínculo local **destrutivo** |
| `tiktools provider install <directory> <key-id> [--first-rollback <sha256&#124;none>]` | instalar ou substituir um provedor a partir de um pacote assinado **destrutivo** |
| `tiktools provider update <directory> <key-id> [--first-rollback <sha256&#124;none>]` | atualizar um provedor incluído ou instalado com um pacote assinado **destrutivo** |
| `tiktools provider enable <id>` | ativar um provedor **destrutivo** |
| `tiktools provider disable <id>` | desativar um provedor **destrutivo** |
| `tiktools provider rollback <id>` | restaurar a versão instalada anterior ou a cópia incluída **destrutivo** |
| `tiktools provider remove <id>` | remover um provedor **destrutivo** |
