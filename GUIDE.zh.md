# PatchTern 中文指南

[打开收件箱](https://yangmakes.github.io/PatchTern/) · [查看第二次核查会用到的字段](https://yangmakes.github.io/PatchTern/clearing/)

你刚提交了补丁，另一个活动的评论又刷了几百条。这个工具把要处理的反馈排到前面，也会标出已有补丁的悬赏，减少重复开发。

## 用示例体验

1. 在 **Ask PatchTern** 输入“我应该先处理什么？” 点结果中的仓库编号，再点 **Open review**，就能打开具体代码行的评审。请在源页面确认它是否已解决。
2. 输入“我的投稿在哪里？” 选择活动后点 **Open comment** 可直达参赛留言。显示投稿记录仅说明已找到这条留言。
3. 输入“哪些有重复的 PR？” 可查看相关补丁。要判断范围是否相同，还需阅读补丁和维护者意见。
4. 输入“有多少钱到账？” 工具会分别列出项目标价、浮动金额、共享奖池和未经项目方确认的报价。它无法核实到账。

点 **Scan a thread** 后粘贴公开 GitHub 网址或 `组织/仓库#编号`，再填你的公开 GitHub 用户名。第一次实时扫描会替换示例。换用户名会新开一组记录，刷新页面会清空本次数据。需要保留时用 **Reports → Export JSON** 导出。

扫描只读取公开信息，不发言、不认领、不改变订阅。界面内折叠评论对原站邮件设置没有影响。导出的标题、网址和评论编号可能关联到具体用户，分享前请检查。

## 从命令行核对

在项目根目录执行以下命令。需要 Node.js 22.15 以上版本。

```sh
node sprite/desk.mjs --demo --ask "奖金池都有哪些？"
node sprite/desk.mjs --demo --out example.local.json
node sprite/desk.mjs --from example.local.json --ask "过滤了多少条？"
```

将下面的 `HANDLE` 换成你的 GitHub 用户名。使用 `--gh` 需要已登录的 GitHub CLI，使用 `--public` 只发送匿名请求。

```sh
node sprite/desk.mjs --gh --as HANDLE --find labels --days 30 --limit 3 --follow 2
node sprite/desk.mjs --public --as HANDLE --state mine.local.json 'parse-community/parse-server#9086'
node sprite/desk.mjs --public --as HANDLE --state mine.local.json --changes 'parse-community/parse-server#9086'
```

- `--find` 每次读取一页，最多 100 个搜索结果。默认只选 4 条线索，鼓励逐条看原始条件。
- `--follow` 追加核查同仓库关联补丁，最多 8 个。每项先分到一次核查机会。
- `--state` 保存你的用户名和最近的快照，请放在私人目录。重复运行时加上 `--changes`，就只展示新线索和需处理的变化。缺页时保留上次完整记录。
- `--out` 生成网页可导入的报告。现有文件不会被覆盖。`--json` 将本次简报写到标准输出，适合进一步处理。
- 在已授权 GitHub 连接器的 Fly.io Sprite 里可用 `--sprite`。配置见 [英文说明](README.md)。不会定时执行或自动切换授权方式。

## 可选模型

使用本地问答时不需要密钥。点 **Local** 切换为模型建议后，模型服务会收到问题和公开信息摘要，可能按多次调用计费。贴密钥只用设置框，切勿把凭证、个人资料或机密填入问题。

在 **See evidence → Get a second opinion** 中，只有六项分类与所选记录完全一致，才允许弹出复核确认。点拒绝后仍可读取本地证据。详情见 [核查说明](CHECKS.md)。
