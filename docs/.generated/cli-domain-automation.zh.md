| 命令 | 摘要 |
| --- | --- |
| `tiktools automation list [--kind event\|action\|all]` | 列出自动化规则 |
| `tiktools automation context [--event-type t]` | 规则可用的模板上下文 |
| `tiktools automation get <id> [--kind event\|action]` | 读取一条规则 |
| `tiktools automation create --record json [--kind event\|action]` | 创建规则 |
| `tiktools automation update <id> --record json [--kind event\|action]` | 更新规则 |
| `tiktools automation delete <id> [--kind event\|action]` | 删除规则 **破坏性** |
| `tiktools automation enable <id> [--kind event\|action]` | 启用规则 |
| `tiktools automation disable <id> [--kind event\|action]` | 禁用规则 |
| `tiktools automation test (--id <id> \| --record json) [--kind event\|action] [--trigger t] [--event json]` | 对示例事件空跑一条规则 |
| `tiktools automation fire --trigger <type> [--event json] [--record json]` | 手动触发触发器 |
| `tiktools automation match (--comment text [--user id] \| --event json)` | 解释哪些事件会匹配，不执行 |
