| 命令 | 摘要 |
| --- | --- |
| `tiktools provider list` | 列出直播提供方 |
| `tiktools provider sessions` | 列出提供方的活跃直播流 |
| `tiktools provider connect <id> <stream> <channel>` | 连接提供方的直播流 **破坏性** |
| `tiktools provider disconnect <id> <stream>` | 断开提供方的直播流 **破坏性** |
| `tiktools provider info <id>` | 查看提供方详情 |
| `tiktools provider link <directory>` | 链接本地提供方 **破坏性** |
| `tiktools provider unlink <id>` | 取消本地链接 **破坏性** |
| `tiktools provider install <directory> <key-id> [--first-rollback <sha256&#124;none>]` | 从签名软件包安装或替换提供方 **破坏性** |
| `tiktools provider update <directory> <key-id> [--first-rollback <sha256&#124;none>]` | 使用签名软件包更新随应用附带或已安装的提供方 **破坏性** |
| `tiktools provider enable <id>` | 启用提供方 **破坏性** |
| `tiktools provider disable <id>` | 停用提供方 **破坏性** |
| `tiktools provider rollback <id>` | 还原到之前安装的版本或随应用附带的版本 **破坏性** |
| `tiktools provider remove <id>` | 移除提供方 **破坏性** |
