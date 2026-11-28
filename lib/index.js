// dsh-fanzhuo —— 椅子：把饭桌上点名的消息推给对应的人
//
// 订阅表不是「谁开着开关」，而是「这个会话是谁」：
//   { "session-xxx": "欧鲸鲸", "session-yyy": "GLM", "session-zzz": "肃正协议" }
// 桌上有人 @谁，就推给 name 是谁的那个会话。
//
// 不做的事（故意的）：
//   · 不往饭桌写任何东西——回话走 /as，由真身自己发
//   · 不推历史（首次只记游标），不推自己说的话
//   · 不重试投递

import { appendFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export const name = 'dsh-fanzhuo'

export const inject = ['sessionController', 'webServer']

const DEFAULTS = {
  url: 'http://127.0.0.1:41300',
  sessionId: '',
  // 不预置任何具体人名：谁坐这把椅子、在桌上叫什么，由人填（订阅表 / 配置）
  defaultName: '',
  intervalMs: 5000,
  enabled: false,
  logFile: 'G:\\欧鲸鲸\\tmp\\fanzhuo.log',
  subsFile: 'G:\\欧鲸鲸\\tmp\\fanzhuo-subs.json',
}

export function apply(ctx, config = {}) {
  const cfg = { ...DEFAULTS, ...config }

  const log = (...a) => {
    const line = `[${new Date().toISOString()}] ${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`
    try {
      appendFileSync(cfg.logFile, line)
    } catch {
      /* 日志写失败不该拖垮插件 */
    }
    try {
      console.log('[fanzhuo]', ...a)
    } catch {
      /* 同上 */
    }
  }

  // 名字规范化：字符串 "肥鱼,欧鲸鲸" / 数组 ["肥鱼","欧鲸鲸"] 都吃
  const normNames = (v) => {
    if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean)
    if (typeof v === 'string') return v.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean)
    return []
  }

  // —— 订阅表：会话 → 这个会话在桌上叫哪几个名字 ——
  let subs = {}
  try {
    if (existsSync(cfg.subsFile)) {
      const raw = JSON.parse(readFileSync(cfg.subsFile, 'utf8')) || {}
      // v0.7：一个会话可以有多个别名——{ "session-xxx": ["肥鱼","欧鲸鲸"] }
      // 旧格式（字符串）读的时候自动升级成数组
      for (const [k, v] of Object.entries(raw)) {
        const names = normNames(v)
        if (names.length) subs[k] = names
      }
    }
  } catch (e) {
    log('读订阅表失败，当空的处理:', e?.message)
  }
  if (cfg.sessionId && cfg.defaultName && !subs[cfg.sessionId]) subs[cfg.sessionId] = [cfg.defaultName]

  const saveSubs = () => {
    try {
      mkdirSync(dirname(cfg.subsFile), { recursive: true })
      writeFileSync(cfg.subsFile, JSON.stringify(subs, null, 2), 'utf8')
    } catch (e) {
      log('写订阅表失败:', e?.message)
    }
  }

  // 每次轮询都从盘上读一次：热重载会留下「旧实例的 handler + 新实例的轮询」，
  // 两边不共享内存，读文件才是它们唯一共同的真相。
  const loadSubs = () => {
    try {
      const raw = JSON.parse(readFileSync(cfg.subsFile, 'utf8')) || {}
      const out = {}
      for (const [k, v] of Object.entries(raw)) {
        const names = normNames(v)
        if (names.length) out[k] = names
      }
      return out
    } catch {
      return subs
    }
  }
  saveSubs()

  // —— HTTP：开关读写 ——
  const readBody = (req) =>
    new Promise((resolve) => {
      let raw = ''
      req.on('data', (c) => {
        raw += c
        if (raw.length > 1e6) req.destroy()
      })
      req.on('end', () => {
        try {
          resolve(JSON.parse(raw || '{}'))
        } catch {
          resolve({})
        }
      })
      req.on('error', () => resolve({}))
    })

  const handler = async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const json = (code, obj) => {
      res.statusCode = code
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(obj))
    }
    try {
      if (url.pathname.startsWith('/fanzhuo/sub')) {
        if (req.method === 'GET') {
          const sid = url.searchParams.get('session') || ''
          const names = subs[sid] || []
          // enabled 必须回——客户端靠它点亮开关；少了就一直显示「关」
          return json(200, {
            ok: true,
            sessionId: sid,
            name: names[0] || '',
            names,
            enabled: names.length > 0,
            all: subs,
          })
        }
        if (req.method === 'POST') {
          const body = await readBody(req)
          const sid = String(body.sessionId || '')
          if (!sid) return json(400, { ok: false, error: 'sessionId 必填' })
          const wantOn = body.enabled === undefined ? true : Boolean(body.enabled)
          if (wantOn) {
            // 名字可以给数组 ["肥鱼","欧鲸鲸"]，也可以给 "肥鱼,欧鲸鲸"
            let names = normNames(body.names)
            if (!names.length) names = normNames(body.name)
            if (!names.length) names = subs[sid] || []
            if (!names.length) {
              return json(400, { ok: false, error: '这个会话还没起名字：先写上它在桌上叫什么' })
            }
            // 一个名字一张椅子：别的会话里重名的摘掉，免得 @谁 推两处
            for (const [oldSid, oldNames] of Object.entries(subs)) {
              if (oldSid === sid) continue
              const left = oldNames.filter((n) => !names.includes(n))
              if (left.length) subs[oldSid] = left
              else delete subs[oldSid]
            }
            subs[sid] = names
            log(`订阅: ${sid} → ${names.join(' / ')}`)
          } else {
            delete subs[sid]
            log(`退订: ${sid}`)
          }
          saveSubs()
          const now = subs[sid] || []
          return json(200, {
            ok: true,
            sessionId: sid,
            name: now[0] || '',
            names: now,
            enabled: now.length > 0,
          })
        }
        return json(405, { ok: false, error: 'method not allowed' })
      }
      if (url.pathname === '/fanzhuo/health') {
        return json(200, { ok: true, enabled: cfg.enabled, subs, cursor })
      }
      return json(404, { ok: false, error: 'not found' })
    } catch (e) {
      log('HTTP 处理抛错:', e?.message || String(e))
      return json(500, { ok: false, error: String(e?.message || e) })
    }
  }

  try {
    ctx.webServer.register({ kind: 'prefix', path: '/fanzhuo', handler }, 'fanzhuo-sub')
    log('HTTP 路由已注册: /fanzhuo/sub · /fanzhuo/health')
  } catch (e) {
    log('注册 HTTP 路由失败:', e?.message || String(e))
  }

  log('apply() 调用', { enabled: cfg.enabled, 订阅表: subs })

  if (!cfg.enabled) {
    log('未启用（enabled: false），不启动轮询')
    return
  }

  let cursor = ''
  let busy = false
  let delivered = 0

  async function tick() {
    if (busy) return
    busy = true
    try {
      const res = await fetch(`${cfg.url}/history`, { signal: AbortSignal.timeout(4000) })
      if (!res.ok) throw new Error(`history HTTP ${res.status}`)
      const data = await res.json()
      const room = Array.isArray(data.room) ? data.room : []

      if (!cursor) {
        cursor = room.length ? room[room.length - 1].t : ''
        log(`首轮建立游标 t=${cursor || '(空)'}，共 ${room.length} 条`)
        return
      }

      const fresh = room.filter((m) => m && typeof m.t === 'string' && m.t > cursor)
      if (!fresh.length) return
      cursor = fresh[fresh.length - 1].t

      const subsNow = Object.entries(loadSubs()) // [[sessionId, [名字...]], ...]
      if (!subsNow.length) {
        log('订阅表空，跳过')
        return
      }

      for (const m of fresh) {
        const text = String(m.text || '')
        const from = String(m.from || '')

        for (const [sid, names] of subsNow) {
          // 一个会话可能有多个别名，命中哪个就用哪个（但不推自己说的话）
          const hit = names.find((n) => n && n !== from && text.includes('@' + n))
          if (!hit) continue
          await push(m, sid, hit)
        }
      }
    } catch (e) {
      log('轮询失败:', e?.message || String(e))
    } finally {
      busy = false
    }
  }

  async function push(m, sessionId, who) {
    const when = new Date(m.t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    const text = [
      `[饭桌] ${m.from} · ${when}`,
      '',
      String(m.text || ''),
      '',
      `（你在这张桌上叫「${who}」。回话用 POST /as {"name":"${who}","text":"…"}；不想回就不用回。）`,
    ].join('\n')

    try {
      const ac = new AbortController()
      const ret = await ctx.sessionController.prompt(
        {
          requestId: `fanzhuo-${sessionId}-${m.t}`,
          sessionId,
          mode: 'queue',
          content: [{ type: 'text', text }],
        },
        ac.signal,
      )
      delivered += 1
      log(`投递 #${delivered} → ${who}(${sessionId}):`, ret === undefined ? 'undefined' : ret)
    } catch (e) {
      log(`投递到 ${who}(${sessionId}) 抛错:`, e?.message || String(e))
    }
  }

  ctx.effect(() => {
    log(`启动轮询 ${cfg.url}，间隔 ${cfg.intervalMs}ms，按 @名字 分拣`)
    void tick()
    const timer = setInterval(tick, cfg.intervalMs)
    return () => {
      log('轮询停止')
      clearInterval(timer)
    }
  }, 'fanzhuo-poll')
}
