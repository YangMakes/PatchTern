const strokes = {
  tray: 'M4 4h16l2 11v5H2v-5L4 4Zm-1 10h5l1.5 3h5l1.5-3h5M8 8h8',
  plus: 'M5 12h14M12 5v14',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  shield: 'M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6ZM8 12l3 3 5-6',
  external: 'M14 4h6v6m0-6-9 9m9 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5',
  spark: 'm10 3 2.3 6.7L19 12l-6.7 2.3L10 21l-2.3-6.7L1 12l6.7-2.3L10 3Zm9-1v6m-3-3h6',
  gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Zm-2-6h4l.7 2.5 2 .9 2.5-1 2.1 3.5-2.1 1.7.3 2.4-.3 2.4 2.1 1.7-2.1 3.5-2.5-1-2 .9L14 22h-4l-.7-2.5-2-.9-2.5 1-2.1-3.5 2.1-1.7-.3-2.4.3-2.4-2.1-1.7 2.1-3.5 2.5 1 2-.9Z',
  save: 'M3 15v5h18v-5m-9 1V3m-5 8 5 5 5-5',
  arrow: 'M12 20V4m-7 7 7-7 7 7',
  close: 'm5 5 14 14M19 5 5 19',
  reply:
    'M19 4H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2v4l5-4h7a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2ZM12 8v3m0 3h.01',
  watch: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Zm9-5v6l4 2',
  verify: 'M4 3h12l4 4v5m-5-9v5h5M4 3v18h6M8 8h3m-3 4h3m7 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm2.3 5.3L22 22',
  hold: 'M7 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0 0v10m0 0a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM17 17a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm0 0V9a4 4 0 0 0-4-4h-1m2-2-2 2 2 2',
  closed: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM8 12h8',
}
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'stroke-width': '1.8',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(k, v)
  path.setAttribute('d', strokes[name] || '')
  svg.append(path)
  return svg
}
export function el(tag, style, ...content) {
  const node = document.createElement(tag)
  if (style) node.className = style
  node.append(...content)
  return node
}
export function btn(label, fn, style = 'text-btn') {
  const b = el('button', style, label)
  b.type = 'button'
  b.addEventListener('click', fn)
  return b
}
export function link(href, text, klass, arrow = false) {
  const a = el('a', klass, text)
  a.href = href
  a.target = '_blank'
  a.rel = 'noreferrer noopener'
  if (arrow) a.append(icon('external'))
  return a
}
export const byId = (id) => document.getElementById(id)
export const shortDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
