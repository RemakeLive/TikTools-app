| コマンド | 概要 |
| --- | --- |
| `tiktools automation list [--kind event\|action\|all]` | 自動化ルールを一覧表示 |
| `tiktools automation context [--event-type t]` | ルールで利用可能なテンプレートコンテキスト |
| `tiktools automation get <id> [--kind event\|action]` | ルールを1つ読み取る |
| `tiktools automation create --record json [--kind event\|action]` | ルールを作成 |
| `tiktools automation update <id> --record json [--kind event\|action]` | ルールを更新 |
| `tiktools automation delete <id> [--kind event\|action]` | ルールを削除 **破壊的** |
| `tiktools automation enable <id> [--kind event\|action]` | ルールを有効化 |
| `tiktools automation disable <id> [--kind event\|action]` | ルールを無効化 |
| `tiktools automation test (--id <id> \| --record json) [--kind event\|action] [--trigger t] [--event json]` | サンプルイベントに対してルールをドライラン |
| `tiktools automation fire --trigger <type> [--event json] [--record json]` | トリガーを手動で発火 |
| `tiktools automation match (--comment text [--user id] \| --event json)` | 実行せずに、どのイベントが一致するか説明 |
