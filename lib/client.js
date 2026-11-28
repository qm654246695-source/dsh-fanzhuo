/**
 * dsh-fanzhuo 客户端 —— 模型菜单里一行「参与饭桌」开关
 *
 * 开着：饭桌上有人 @欧鲸鲸，那条消息会推到这个会话。
 * 关着：不推（默认关）。
 *
 * 状态存在宿主那边（/fanzhuo/sub），这里是读 + 写 + 显示。
 */
window.__ModuleLoader__.load({
  id: 'dsh-fanzhuo',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports

    var React = require('react')
    var CSS_ID = 'dsh-fanzhuo-css'

    function ensureCss() {
      if (typeof document === 'undefined') return
      var old = document.getElementById(CSS_ID)
      if (old) old.remove()
      var style = document.createElement('style')
      style.id = CSS_ID
      style.textContent = [
        '.dz-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 2px}',
        '.dz-label{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--dsh-text-primary,rgba(255,255,255,.88))}',
        '.dz-hint{font-size:11px;opacity:.55;margin-left:2px}',
        '.dz-switch{position:relative;width:34px;height:20px;border-radius:10px;border:none;padding:0;cursor:pointer;',
        '  background:rgba(140,140,150,.35);transition:background 150ms ease;flex:none}',
        '.dz-switch[data-on="true"]{background:#2f7bff}',
        '.dz-switch:disabled{opacity:.45;cursor:default}',
        '.dz-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;',
        '  transition:transform 150ms ease;box-shadow:0 1px 2px rgba(0,0,0,.25)}',
        '.dz-switch[data-on="true"] .dz-knob{transform:translateX(14px)}',
        '.dz-name{width:132px;padding:3px 6px;border-radius:6px;font-size:12px;',
        '  border:1px solid rgba(140,140,150,.35);background:rgba(140,140,150,.12);flex:none}',
        '.dz-name::placeholder{opacity:.5}',
      ].join('')
      document.head.appendChild(style)
    }

    function FanzhuoToggle(props) {
      ensureCss()
      var sessionId = props && props.sessionId
      var [on, setOn] = React.useState(false)
      var [ready, setReady] = React.useState(false)
      var [busy, setBusy] = React.useState(false)
      var [error, setError] = React.useState('')
      var [myName, setMyName] = React.useState('')   // 这个会话在桌上叫什么（由人填）

      React.useEffect(function () {
        if (!sessionId) return
        var alive = true
        fetch('/fanzhuo/sub?session=' + encodeURIComponent(sessionId))
          .then(function (r) { return r.json() })
          .then(function (d) {
            if (!alive) return
            // 老版本宿主不回 enabled，只能自己按 all 表判断，不然开关永远显示「关」
            var isOn = Boolean(d && (d.enabled === true || (d.all && d.all[sessionId])))
            setOn(isOn)
            setMyName((d && (d.names && d.names.length ? d.names.join(',') : d.name)) || '')
            setReady(true)
          })
          .catch(function (e) {
            if (alive) { setError(String(e && e.message ? e.message : e)); setReady(true) }
          })
        return function () { alive = false }
      }, [sessionId])

      function flip(next) {
        if (!sessionId || busy) return
        var who = String(myName || '').trim()
        if (next && !who) { setError('先写座位名'); return }
        setBusy(true)
        setError('')
        fetch('/fanzhuo/sub', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: sessionId, enabled: next, name: who || undefined }),
        })
          .then(function (r) { return r.json() })
          .then(function (d) {
            if (d && d.ok) {
              setOn(d.enabled === true)
              if (d && (d.names || d.name)) setMyName(d.names && d.names.length ? d.names.join(',') : d.name)
            } else setError(d && d.error ? String(d.error) : '保存失败')
          })
          .catch(function (e) { setError(String(e && e.message ? e.message : e)) })
          .finally(function () { setBusy(false) })
      }

      if (!sessionId) return null

      return React.createElement(
        'div',
        { className: 'dz-row' },
        React.createElement(
          'span',
          { className: 'dz-label' },
          React.createElement('span', null, '参与饭桌'),
          React.createElement('span', { className: 'dz-hint' }, error || (on ? '有人叫我，我就来' : '不接桌上的话')),
        ),
        React.createElement('input', {
          className: 'dz-name',
          value: myName,
          placeholder: '座位名（多个用逗号）',
          spellCheck: false,
          title: '你在这张桌上叫什么——桌上 @这个名字，消息就推到这个会话',
          onChange: function (e) { setMyName(e.target.value) },
        }),
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'dz-switch',
            'data-on': on ? 'true' : 'false',
            'aria-label': '参与饭桌',
            'aria-pressed': on ? 'true' : 'false',
            disabled: !ready || busy,
            onClick: function () { flip(!on) },
          },
          React.createElement('span', { className: 'dz-knob' }),
        ),
      )
    }

    function apply(ctx) {
      var slots = ctx.get('slots')
      if (slots === undefined) return
      slots.inject('conversation.input.model.options', function () {
        return slots.register(
          { name: 'conversation.input.model.options', id: 'fanzhuo', order: 40, label: '参与饭桌' },
          FanzhuoToggle,
        )
      })
    }

    exports.apply = apply
    exports.inject = ['slots']
    return module.exports
  },
})
