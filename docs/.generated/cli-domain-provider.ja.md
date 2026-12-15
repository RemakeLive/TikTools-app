| コマンド | 概要 |
| --- | --- |
| `tiktools provider list` | プロバイダーを一覧表示 |
| `tiktools provider sessions` | プロバイダーの稼働中のストリームを一覧表示 |
| `tiktools provider connect <id> <stream> <channel>` | プロバイダーのストリームに接続 **破壊的** |
| `tiktools provider disconnect <id> <stream>` | プロバイダーのストリームを切断 **破壊的** |
| `tiktools provider info <id>` | プロバイダーの詳細を表示 |
| `tiktools provider link <directory>` | ローカルのプロバイダーをリンク **破壊的** |
| `tiktools provider unlink <id>` | ローカルのリンクを解除 **破壊的** |
| `tiktools provider install <directory> <key-id> [--first-rollback <sha256&#124;none>]` | 署名済みパッケージからプロバイダーをインストールまたは置換 **破壊的** |
| `tiktools provider update <directory> <key-id> [--first-rollback <sha256&#124;none>]` | 署名済みパッケージで同梱またはインストール済みのプロバイダーを更新 **破壊的** |
| `tiktools provider enable <id>` | プロバイダーを有効にする **破壊的** |
| `tiktools provider disable <id>` | プロバイダーを無効にする **破壊的** |
| `tiktools provider rollback <id>` | 以前インストールしたバージョンまたは同梱版に戻す **破壊的** |
| `tiktools provider remove <id>` | プロバイダーを削除 **破壊的** |
