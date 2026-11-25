// A local dshp plugin. Runs inside the DSH engine (Node); the dshp app draws
// what package.json "dshp" declares and calls these handlers when tapped.
export const name = 'local-my-plugin'

export function apply(ctx) {
  // Runs only on hosts with the dshp bridge. Write ['dshp'], never ['dshp?'].
  ctx.inject(['dshp'], (ctx) => {
    ctx.dshp.on('paste-quote', (scope, event) => {
      const zh = !String(event.locale).startsWith('en')
      const text = (scope.clipboard ?? '').trim()
      if (text === '') return { toast: zh ? '剪贴板里没有文字' : 'The clipboard is empty' }
      const quoted = text.split('\n').map((line) => `> ${line}`).join('\n')
      return { insert: `${quoted}\n\n`.slice(0, 2000) }
    })
  })
}
