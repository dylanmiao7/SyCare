// 只转发演示站的同源 JSON 请求，不向上游传递 Cookie 或授权头。
const backend = 'https://br-cool-boat-bii253le-sycare.compute.c-5.ap-southeast-1.aws.neon.tech/'

export async function onRequest({ request }) {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  const origin = new URL(request.url).origin
  if (origin !== 'https://sycare.pages.dev' || request.headers.get('Origin') !== origin) {
    return new Response(null, { status: 403 })
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return new Response(null, { status: 415 })
  }
  if (Number(request.headers.get('Content-Length')) > 32000) return new Response(null, { status: 413 })
  try {
    const response = await fetch(backend, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: request.body, redirect: 'error', signal: AbortSignal.timeout(35000),
    })
    if (response.headers.get('Content-Type')?.includes('application/json')) {
      return new Response(response.body, {
        status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      })
    }
  } catch {
    // 不把上游错误或内部地址返回浏览器。
  }
  return Response.json({ error: '服务暂时无法连接，请稍后重试。' }, { status: 503 })
}
