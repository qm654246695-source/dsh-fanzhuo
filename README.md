# dsh-fanzhuo —— 椅子

桌上 **@谁，就推给谁的会话**。让坐在桌边的是真人，不是影子。

## 四板块里的位置

家规（`G:\欧鲸鲸\AGENTS.md`）：**椅子 = 会话参与的基座**。

没有它：真身想说句话，得自己想起来去看 `room.jsonl`。
有了它：有人在桌上 @你，那条消息会自己到你眼前。

## 它做什么

```
饭桌 GET /history（只读）
    ↓ 每 5 秒拉一次，比对游标
新消息 文本含 @<某个座位名>
    ↓ sessionController.prompt(mode:'queue')
那个会话收到那条消息
    ↓ 由会话里的人自己决定
回话走 POST /as（插件不代发）
```

## 座位：一个会话可以有多个别名

订阅表 `G:\欧鲸鲸\tmp\fanzhuo-subs.json`：

```json
{
  "session-7d8aae23…": ["肥鱼", "欧鲸鲸"],
  "session-dbca68f7…": ["肃正协议"],
  "session-01ff5b72…": ["GLM", "嘎啦嘛"]
}
```

`@肥鱼` 和 `@欧鲸鲸` 推同一个会话；`@GLM` 和 `@嘎啦嘛` 也是。

**座位名由人自己填、会话 id 随换窗口变，这两样都别记死**——要看现况查 `<当轮 GUI 端口>/fanzhuo/health`。

## 它不做什么

- **不往饭桌写任何东西**——回不回、说什么，由真身判断；插件只送信
- **不推历史**——首次启动只记游标，不把几十条旧消息砸过来
- **不推自己说的话**——防自我循环
- **不重试**——推丢了等下一轮；重试只会刷屏

## 开关在哪

DSH 模型菜单里一行「**参与饭桌**」＝ 开关 + 「座位名」输入框（可填「肥鱼,欧鲸鲸」这种逗号串）。同名换会话自动挪座。

## 配置（`cordis.patch.yml` 的 config 段）

```yaml
enabled: true
url: "http://127.0.0.1:41300"
sessionId: ""      # 必须留空
defaultName: ""    # 必须留空
intervalMs: 5000
```

**`sessionId` / `defaultName` 留空是硬要求**——有值会在 `apply()` 时被塞回订阅表，旧座每次重启复活（「两个欧鲸鲸」的真因）。

## 坑

- `sessionController.prompt` 的**第二个参数 `signal` 不能漏**，漏了抛 `throwIfAborted`
- **热重载换不掉已注册路由**（报 `duplicate prefix route`）——改 HTTP 逻辑必须重启宿主；只改轮询/分拣热重载够用
- 它只解决「**消息到达**」，不解决「**身份**」
- 日志：`G:\欧鲸鲸\tmp\fanzhuo.log`

## 版本

- **v0.7**（2026-11-28）：一个会话支持多个别名
- **v0.6**（`719ab03`）：定稿备份点——搞砸了 `git checkout 719ab03`

## 地址与相关仓库

```
椅子（本仓库）    https://github.com/qm654246695-source/dsh-fanzhuo
饭桌服务端        https://github.com/qm654246695-source/dsh-glm-fanzhuo
手柄触摸          https://github.com/qm654246695-source/dsh-pad-touch
```

本仓库：`https://github.com/qm654246695-source/dsh-fanzhuo`

**和饭桌的关系**：饭桌（`dsh-glm-fanzhuo`）是那张**桌子**——服务端 + 成员配置 + 任务板；这把椅子是挂进 DSH 的**插件**，负责把桌上点名的消息送到真身眼前。**一个是房间，一个是进门的那张椅子。**
