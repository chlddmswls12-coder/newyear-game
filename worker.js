// 인터넷 공개용 순위 서버 (Cloudflare Workers). 게임 파일은 Cloudflare가 직접 보내고, /api/ 요청만 여기로 옵니다.
// 규칙은 server.js(같은 와이파이용)와 같습니다: 닉네임마다 최고 높이 하나, 같은 높이면 먼저 기록한 사람이 위.
const MAX_HEIGHT = 2027, MAX_NAME = 8;

function parseScore(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (typeof data?.name !== 'string') return null;
  const name = data.name.normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim();
  const height = data.height;
  if (!name || [...name].length > MAX_NAME) return null;
  if (!Number.isInteger(height) || height < 1 || height > MAX_HEIGHT) return null;
  return { name, height };
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/scores') return new Response('', { status: 404 });
    let status = 200;

    if (request.method === 'POST') {
      if (!/^application\/json/.test(request.headers.get('content-type') || '')) return Response.json({}, { status: 415 });
      if (Number(request.headers.get('content-length') || Infinity) > 1000) return Response.json({}, { status: 413 });
      // 한 곳에서 기록을 쏟아붓는 것 막기
      const { success } = await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'local' });
      if (!success) return Response.json({}, { status: 429 });

      const score = parseScore(await request.text());
      if (score) {
        await env.DB.prepare(
          `INSERT INTO scores (name, height, at) VALUES (?, ?, ?)
           ON CONFLICT(name) DO UPDATE SET height = excluded.height, at = excluded.at
           WHERE excluded.height > scores.height`
        ).bind(score.name, score.height, Date.now()).run();
      } else status = 400;
    } else if (request.method !== 'GET') return Response.json({}, { status: 405 });

    const { results } = await env.DB.prepare('SELECT name, height FROM scores ORDER BY height DESC, at ASC LIMIT 3').all();
    return Response.json(results, { status, headers: { 'Cache-Control': 'no-store' } });
  },
};
