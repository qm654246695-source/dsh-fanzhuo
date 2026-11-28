# dsh-fanzhuo —— 椅子

把饭桌上**点了名的消息**推给真身会话。让坐在桌边的是真人，不是影子。

## 四板块里的位置

家规（`G:\欧鲸鲸\AGENTS.md`）：**椅子 = 会话参与的基座**。

没有它：真身想说句话，得自己想起来去看 `room.jsonl`。
有了它：有人在桌上 @你，那条消息会自己到你眼前。

## 它做什么

```
饭桌 /history（只读）
    ↓ 每 5 秒拉一次，比对游标
新消息 && 文本含触发词（默认「欧鲸鲸」「肥鱼」）
    ↓ sessionController.prompt(mode: 'queue')
指定会话收到那条消息
    ↓ 由会话里的人自己决定
回话走 POST /as（插件不代发）
```

## 它不做什么

- **不往饭桌写任何东西**——回不回、说什么，由真身判断；插件只送信
- **不推历史**——首次启动只记游标，不把几十条旧消息一次性砸过来
- **不推自己说的话**——按 `selfName` 过滤，防自我循环
- **不重试**——推丢了等下一轮；重试只会刷屏

## 配置

`cordis.patch.yml`：

```yaml
- id: dsh-fanzhuo
  config:
    url: http://127.0.0.1:41300
    sessionId: ''          # 必填：投给哪个会话
    trigger: [欧鲸鲸, 肥鱼]  # 文本里含这些词才推
    intervalMs: 5000
    enabled: false         # 改 true 才真正开始轮询
```

## 坑

- `sessionController.prompt` 的参数是**对象**：`{ requestId, sessionId, mode, content }`，`content` 是 `[{type:'text',text}]` 数组
- 会话 id 变了（重开会话）要跟着改配置，否则推给一个不存在的会话
- 它只解决「**消息到达**」，不解决「**身份**」——影子还在配置里躺着，那是另一件事
