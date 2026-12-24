# 项目操作

下文 `H` 代表用 Bun 执行技能目录下的 `scripts/main.ts`，不是必须安装的全局命令。PROJECT 和文件名替换为实际路径。命令输出 JSON。退出 0 表示所请求的命令成功，1 表示决策、引用或验证问题，2 表示调用、输入或执行错误。

| 命令 | 作用 |
| --- | --- |
| `H catalog --check` | 检查默认、全选及单部件模板布局，输出 ID、默认选择、来源、目标和正文摘要 |
| `H status PROJECT` | 查看已采用部件、状态、本地例外与退役项 |
| `H status PROJECT --id independent-review --detail` | 查看上次正本 previous、上次实际采用 installed、当前 current、新版正本 next 及决策摘要 |
| `H fingerprint PROJECT CONTRIBUTING.md` | 获取已有目标整文件摘要，目标缺失返回 null |
| `H plan init PROJECT --diff` | 初始化默认部件，预览逐文件变化 |
| `H plan adopt PROJECT --id independent-review --decisions FILE` | 接入指定部件并采用给定的语义判断 |
| `H plan upgrade PROJECT` | 检查已启用部件是否有更新；可用 --id 限定 |
| `H plan add PROJECT --id tasks`、`H plan remove PROJECT --id tasks` | 启用或停用一个部件，可重复传 --id |
| `H apply ACTION PROJECT ...` | 使用与 plan 相同的参数重新核对并写入 |
| `H verify PROJECT` | 核对安装正文、实际导航、受管链接与未确认改动 |

## 如何判断已有内容

以独立审阅为例，阅读目标项目的贡献指南、角色约定及团队例外，并与包内对应正文逐项比较。看到“所有改动需要 review”时，继续核对谁评审、是否使用全新上下文、如何传共同证据、修复后谁复核。完整覆盖可选择 reference。已有部分内容时，以 append 把缺失的标准段落合并到实际文件；提供 body 时把本地链接写成相对最终路径。全新独立文件一般直接采用正本。多个部件可选择同一份 Markdown 文档，团队原文始终在托管边界之外。

需填写项目事实时，从项目已有资料提取，并在 append 决策里提供含标准条款的实际正文，包括新文件的首版。已有根 README 可引用团队说明；明确缺少协作入口时，追加相应段落。检查 `project.yml` 是否以真实命令与资源为准。若已有不同格式的配置，核对等价来源后引用，或选择独立位置维护新设置，避免重复键和覆盖。已核实缺少命令的空项目可保留空映射或待补事实，并记录尚待首个业务任务验证。

## 决策文件

写入本地临时 JSON 数组。每项指定 key、mode、reason 及三个 SHA-256。key 为 catalog 中“部件 ID/片段 ID”。expected 是最终目标文件在本轮操作前的全文摘要，base 是上次已采用正本的摘要，incoming 是本轮分发正文的摘要。目标文件不存在或没有旧版时，用 JSON null。直接从 plan 的 issues、status、fingerprint 和 catalog 取值，实际文本要同时阅读。映射到其他文件时重新取该目标的 expected。

```json
[
  {
    "key": "independent-review/independent-review",
    "mode": "append",
    "path": "CONTRIBUTING.md",
    "reason": "团队在本页维护审核人资格。追加独立上下文、证据与修复后复核规则。",
    "expected": "<来自 fingerprint 的目标文件摘要>",
    "base": null,
    "incoming": "<来自 catalog 的该片段摘要>"
  }
]
```

- **append** 用于首次接入。省略 body 时复制完整正文并重定向可解析的模板链接。需要局部适配时提供最终片段 body，保留标准中的触发条件、行动和验收。Markdown 和 .gitignore 可与团队原文共存。
- **reference** 用于已有且已读的等价文件，写明覆盖依据；正文归项目所有。其内容变化后重新核实等价性。记录会保存标准基线和项目文档摘要。
- **merge** 用于升级时显式提供合并后的 body。比较 previous、installed、current、next；有证据的本地例外继续保留。**keep** 采用当前有效正文作为本地决定，写明为何足以覆盖或为何需要例外。
- **detach** 停止管理并保留现有正文，供仍需保留的本地规则使用。**drop** 用于已核实可删除的受管适配内容。两者都须与当前文件及正本匹配。移除 reference 只撤去采用记录和导航关系。默认部件停用后按项目选择保留，显式 add 可重新启用。
- 重复接入已采用项时，先核对 status，再不带已消费的首次决策文件运行 plan。初次计划中绑定的是改动前摘要。更新正本使用 upgrade。
- Markdown 链接指向已删除的文档或锚点时，计划列出引用来源，实际写入前更新它的归属文档或保留稳定目标。脚本检查托管文档及项目普通 Markdown 文件对改动目标的反向引用，跳过隐藏目录、依赖和构建产物。受管文本上限 4 MiB；单份反向引用来源可达 32 MiB。不可读或超限的普通 Markdown 列在 unverifiedReferences，交付时说明，按实际需要独立复核。外部 Issue、Wiki 与动态生成链接按项目实际使用情况另行核对。

## 更换已有引用

项目将独立审阅规则从默认文档迁到团队指南时，核对新文件是否覆盖原有条款和本地例外。运行 `H status PROJECT --id independent-review --detail` 取得原路径、采用基线和正本摘要。用 `H fingerprint PROJECT PATH` 分别读取新旧文件摘要。旧文件已移走时，核实原位置后将 `fromExpected` 填为 JSON null。

```json
[
  {
    "key": "independent-review/independent-review",
    "mode": "reference",
    "reason": "团队指南已覆盖独立审阅规则及本地复核要求。",
    "from": "docs/independent-review.md",
    "fromExpected": "<旧文件当前全文摘要>",
    "fromBaseline": "<status 的 fromBaseline>",
    "path": "CONTRIBUTING.md",
    "expected": "<新文件当前全文摘要>",
    "base": "<status 的 base>",
    "incoming": "<status 的 incoming>"
  }
]
```

替换占位值后运行 `H plan upgrade PROJECT --id independent-review --decisions FILE --diff`。检查根导航、受管链接和指向旧文件或锚点的反向链接。旧版仍在时，定制片段中的历史引用可用 `keep` 保留，需要区分新旧链接时用 `merge` 提交完整片段。先修复失效引用，再重新预览。

换源保留团队原文和受管边界外的内容。旧模板中未改动的标准片段会撤去，定制或改写的片段保留为项目正文。工具创建的文件清空后才会删除。

确认差异后以相同参数执行 `H apply upgrade PROJECT --id independent-review --decisions FILE`，再运行 `H verify PROJECT`。现场未变化时重复同一计划应为零变更。接入时也可将上述命令中的 `upgrade` 换为 `adopt`。

文件或目录仅调整大小写时，`from` 仍采用上次记录的拼写，`path` 填目录中实际的新拼写。旧拼写消失后 `fromExpected` 为 null，`expected` 取新文件的完整摘要。写入时会再次核对新位置和原文。

## 处理退役部件

`H status PROJECT` 的 `orphans` 列出项目仍在使用、当前目录已不再分发的部件。升级会保留这些记录，导航可能以 ID 显示。

退役部件的受管正文有未确认的本地修改时，全量升级返回 `needs_decision`，本次不写入任何变更。核对后用 `keep` 接受当前正文，或用 `merge` 提交调整后的正文。决策中的 `incoming` 为 null。也可用 `H plan upgrade PROJECT --id ID --diff` 只升级其他部件，未确认的修改仍会在全项目核验时报告。

仅在项目决定停用时，用实际 ID 运行 `H plan remove PROJECT --id ID --diff`。

核对受管范围和反向链接。引用的团队原文和受管边界外的内容保留，未改动的标准片段撤去。适配或改写过的片段需要决策，保留正文时选 `detach`。工具创建且已清空的文件会删除。以相同参数运行 `H apply remove PROJECT --id ID`，如有决策文件，在预览和写入时都传入 `--decisions FILE`。最后运行 `H verify PROJECT` 并回读保留的内容。

## 中断与恢复

项目写入先核对所有读写前提、锁定目录，再记录可用于回滚的本地日志。发现未完成的 `.kane-harness-pending.json` 会停止写入。保留现场，核对日志中的 before、after、当前文件与后续团队改动，只恢复仍属于该次操作的差异。确认树与采用记录一致后将日志移至私有位置，再运行 verify 和新的 plan。日志可含本次变更的完整文档，避免提交。
