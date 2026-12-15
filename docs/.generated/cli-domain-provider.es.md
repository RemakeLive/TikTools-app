| Comando | Resumen |
| --- | --- |
| `tiktools provider list` | listar los proveedores |
| `tiktools provider sessions` | listar las transmisiones activas de proveedores |
| `tiktools provider connect <id> <stream> <channel>` | conectar una transmisión del proveedor **destructivo** |
| `tiktools provider disconnect <id> <stream>` | desconectar una transmisión del proveedor **destructivo** |
| `tiktools provider info <id>` | consultar los detalles de un proveedor |
| `tiktools provider link <directory>` | enlazar un proveedor local **destructivo** |
| `tiktools provider unlink <id>` | quitar un enlace local **destructivo** |
| `tiktools provider install <directory> <key-id> [--first-rollback <sha256&#124;none>]` | instalar o reemplazar un proveedor desde un paquete firmado **destructivo** |
| `tiktools provider update <directory> <key-id> [--first-rollback <sha256&#124;none>]` | actualizar un proveedor incluido o instalado desde un paquete firmado **destructivo** |
| `tiktools provider enable <id>` | activar un proveedor **destructivo** |
| `tiktools provider disable <id>` | desactivar un proveedor **destructivo** |
| `tiktools provider rollback <id>` | restaurar la versión instalada anterior o la copia incluida **destructivo** |
| `tiktools provider remove <id>` | eliminar un proveedor **destructivo** |
