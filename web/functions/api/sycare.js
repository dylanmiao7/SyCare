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
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 35000)
  try {
    const response = await fetch(backend, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: request.headers.has('Content-Length') ? await request.arrayBuffer() : request.body,
      redirect: 'manual', signal: controller.signal,
    })
    if (response.headers.get('Content-Type')?.includes('application/json')) {
      return new Response(response.body, {
        status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      })
    }
    return Response.json({ error: '暂时无法读取记录。' }, {
      status: 502, headers: { 'X-Upstream-Status': String(response.status) },
    })
  } catch (error) {
    console.error('SyCare upstream fetch failed', error.name)
  } finally {
    clearTimeout(timeout)
  }
  return Response.json({ error: '服务暂时无法连接，请稍后重试。' }, { status: 503 })
}
