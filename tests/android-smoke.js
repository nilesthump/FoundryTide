// This function is evaluated only in the CI copy of MainActivity. It uses
// application controls to change the game, never writes directly to storage.
(function (phase) {
  try {
    const el = id => document.getElementById(id)
    const check = (value, msg) => { if (!value) throw new Error(msg) }
    if (location.href !== 'file:///android_asset/index.html' ||
        document.readyState !== 'complete' || !el('loading') || !el('loading').hidden) return 'WAIT'
    const canvas = el('view')
    const mode = canvas.dataset.render
    check(canvas.width && canvas.height && ['cpu', 'webgl'].includes(mode), 'renderer')
    check(typeof window.ftBack === 'function' && el('orderTitle').textContent, 'startup')
    check(el('saveAlert').hidden, 'storage disabled')
    const saved = () => JSON.parse(localStorage.getItem('foundrytide.v1')).state
    if (phase === 'edit') {
      check(saved().machines.length === 19 && !saved().paused, 'dirty boot')
      if (!el('embark')) el('fleet').click()
      check(el('embark') && el('embark').offsetWidth, 'fleet dialog')
      if (el('embark').disabled) return 'WAIT'
      el('embark').click()
      el('sail').click()
      el('close').click()
      check(el('pin').offsetWidth > 0, 'missing starter hint')
      el('pin').click()
      el('pause').click()
      el('exchange').click()
      el('quote0').click()
      el('sign').click()
      el('menu').click()
      check(!el('veil').hidden && el('save'), 'cannot open menu')
    }
    if (phase === 'back' && !el('veil').hidden) return 'WAIT'
    const s = saved()
    check(s.paused && s.machines.length === 20 && el('saveAlert').hidden, 'save missing')
    check(s.machines.some(m => m.x === 12 && m.z === 9 && m.type === 'belt'), 'new belt missing')
    check(s.fleet.orders.length === 1 && s.fleet.orders[0].id === 0 &&
      s.fleet.spent.ore === 8 && s.fleet.orders[0].end > s.tick, 'voyage missing')
    check(s.commerce.active && s.commerce.active.id && s.commerce.active.start === s.tick,
      'signed job missing or pause failed')
    if (phase !== 'edit') check(el('veil').hidden && el('pause').title === '继续生产', 'paused UI')
    return phase.toUpperCase() + '_OK ' + mode + ' state=' +
      [s.tick, s.micros, s.coins, s.machines.length, s.commerce.active.id, s.fleet.orders[0].end].join('/')
  } catch (error) {
    return 'FAIL ' + phase + ' ' + String(error)
  }
})
