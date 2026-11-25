export const name = 'broken-demo'
export const inject = ['dshp']
export function apply(ctx) {
  ctx.inject(['dshp?'], (ctx) => {
    ctx.dshp.on('a', () => ({ insert: 'x' }))
  })
}
