const json = (body: { cents: number } | { error: string }, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

export async function quote(request: Request): Promise<Response> {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  const name = new URL(request.url).searchParams.get('name')?.trim();
  if (!name || name.length > 250) return json({ error: 'Nome inválido' }, 400);
  const steam = new URL('https://steamcommunity.com/market/priceoverview/');
  steam.search = new URLSearchParams({ appid: '730', country: 'BR', currency: '7', market_hash_name: name }).toString();
  try {
    const response = await fetch(steam, {
      headers: { Accept: 'application/json', 'Accept-Language': 'pt-BR' },
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 429) return json({ error: 'Limite da Steam' }, 429);
    if (!response.ok) return json({ error: 'Steam indisponível' }, 502);
    const data = await response.json();
    const price = /^R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+)),(\d{2})$/u.exec(data.lowest_price?.trim() ?? '');
    if (!data.success || !price) return json({ error: 'Sem anúncio em BRL' }, 404);
    const cents = Number(price[1].replaceAll('.', '') + price[2]);
    if (!Number.isSafeInteger(cents)) return json({ error: 'Cotação inválida' }, 502);
    return json({ cents });
  } catch (error) {
    console.warn('Steam price request failed', error);
    return json({ error: 'Steam indisponível' }, 502);
  }
}
