import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableCell, TableHead } from '@/components/ui/table';
import { categoryFor, formatCount, formatMoney, formatPercent, formatTime, getQuote, loadInventory, storageKey, tone } from '@/lib/inventory';
import type { Item, Quote, Theme } from '@/lib/inventory';

const marketLabel = 'Mercado da Comunidade Steam';
const container = 'mx-auto w-[calc(100%-2rem)] max-w-6xl sm:w-[calc(100%-4rem)]';

function Stat({ icon, label, value, detail, color = '' }: {
  icon: string; label: string; value: ReactNode; detail: string; color?: string;
}) {
  return <Card className="min-w-0 p-3 sm:p-5">
    <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
      <span aria-hidden className="hidden size-7 place-items-center rounded-md bg-accent text-base text-accent-foreground sm:grid">{icon}</span>{label}
    </div>
    <p className={'mt-2 text-lg font-bold tracking-tight break-words sm:text-3xl ' + color}>{value}</p>
    <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
  </Card>;
}

export function App() {
  const [inventory, setInventory] = useState(loadInventory);
  const [drop, setDrop] = useState(false);
  const [purchase, setPurchase] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [errors, setErrors] = useState<Map<string, string>>(() => new Map());
  const [marketStatus, setMarketStatus] = useState(marketLabel);
  const [actionStatus, setActionStatus] = useState('');
  const [storageError, setStorageError] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);
  const quoteQueue = useRef(new Set<string>());
  const inFlight = useRef(new Set<string>());
  const running = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(inventory));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [inventory]);

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => document.documentElement.classList.toggle(
      'dark', inventory.theme === 'dark' || (inventory.theme === 'system' && system.matches),
    );
    applyTheme();
    system.addEventListener('change', applyTheme);
    return () => system.removeEventListener('change', applyTheme);
  }, [inventory.theme]);

  async function requestQuotes(names: string[]) {
    for (const name of names) {
      if (!inFlight.current.has(name)) quoteQueue.current.add(name);
    }
    if (running.current || quoteQueue.current.size === 0) return;
    running.current = true;
    setBusy(true);
    setMarketStatus('Buscando cotações em reais.');
    let updated = 0;
    let failed = 0;
    let limited = false;
    try {
      while (quoteQueue.current.size) {
        const batch = [...quoteQueue.current];
        quoteQueue.current.clear();
        inFlight.current = new Set(batch);
        setPending(new Set(batch));
        for (const name of batch) {
          try {
            if (limited) throw new Error('Limite da Steam');
            const response = await fetch('/api/quote?' + new URLSearchParams({ name }), { signal: AbortSignal.timeout(15000) });
            if (response.status === 429) limited = true;
            const payload: { cents?: number; error?: string } = await response.json();
            if (!response.ok || typeof payload.cents !== 'number' || !Number.isSafeInteger(payload.cents) || payload.cents < 0) {
              throw new Error(payload.error || 'Falha na consulta');
            }
            const quote: Quote = { cents: payload.cents, at: Date.now() };
            setInventory((current) => current.items.some((item) => item.name === name)
              ? { ...current, quotes: { ...current.quotes, [name]: quote } }
              : current);
            setErrors((current) => {
              const next = new Map(current);
              next.delete(name);
              return next;
            });
            updated += 1;
          } catch (error) {
            const reason = limited ? 'Limite da Steam'
              : error instanceof Error && error.message === 'Sem anúncio em BRL' ? error.message : 'Falha na consulta';
            setErrors((current) => new Map(current).set(name, reason));
            failed += 1;
          } finally {
            inFlight.current.delete(name);
            setPending(new Set(inFlight.current));
          }
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
      setMarketStatus(failed
        ? updated + ' com cotação atualizada · ' + failed + ' sem atualização'
        : 'Atualizado em ' + formatTime(Date.now()));
    }
  }

  function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();
    if (!name) {
      nameField.current?.setCustomValidity('Informe o nome do item.');
      nameField.current?.reportValidity();
      return;
    }
    const item: Item = {
      id: crypto.randomUUID(), name, quantity: Number(data.get('quantity')),
      purchase: drop ? 0 : Math.round(Number(purchase.replace(',', '.')) * 100),
    };
    setInventory((current) => ({ ...current, items: [...current.items, item] }));
    setActionStatus(name + ' adicionado.');
    form.reset();
    setPurchase('');
    setDrop(false);
    nameField.current?.focus();
    if (!getQuote(inventory, name)) void requestQuotes([name]);
  }

  function removeItem(item: Item) {
    setInventory((current) => {
      const items = current.items.filter(({ id }) => id !== item.id);
      if (items.some(({ name }) => name === item.name)) return { ...current, items };
      const quotes = { ...current.quotes };
      delete quotes[item.name];
      return { ...current, items, quotes };
    });
    setActionStatus(item.name + ' removido.');
    nameField.current?.focus();
  }

  const rows = inventory.items.map((item) => {
    const quote = getQuote(inventory, item.name);
    const cost = item.purchase * item.quantity;
    const value = quote ? quote.cents * item.quantity : null;
    return { item, quote, cost, value, profit: value === null ? null : value - cost };
  });
  const totals = rows.reduce((total, row) => {
    total.cost += row.cost;
    total.units += row.item.quantity;
    if (row.value !== null) {
      total.quoted += 1;
      total.quotedCost += row.cost;
      total.value += row.value;
    }
    return total;
  }, { cost: 0, units: 0, quoted: 0, quotedCost: 0, value: 0 });
  const profit = totals.value - totals.quotedCost;

  return <>
    <header className="border-b border-border bg-card">
      <div className={container + ' flex min-h-16 items-center justify-between gap-4'}>
        <div className="flex items-center gap-2 font-bold tracking-tight"><span aria-hidden className="grid size-8 place-items-center rounded-md bg-accent text-accent-foreground">▣</span> CS Inventory Tracker</div>
        <select aria-label="Tema" className="rounded-md border border-border bg-muted px-2 py-1 text-sm" value={inventory.theme}
          onChange={(event) => {
            const theme = event.target.value as Theme;
            setInventory((current) => ({ ...current, theme }));
          }}>
          <option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option>
        </select>
      </div>
    </header>
    <main className={container + ' space-y-4 pt-8 sm:pt-10'}>
      <div className="flex flex-col justify-between gap-4 pb-2 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 text-xs font-bold tracking-[.14em] text-accent-foreground">COUNTER-STRIKE 2</p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Meu inventário</h1>
          <p className="mt-2 text-sm text-muted-foreground">Acompanhe o valor e o desempenho dos seus itens.</p>
        </div>
        <div className="sm:text-right">
          <Button variant="outline" type="button" disabled={busy || !rows.length} aria-busy={busy}
            onClick={() => void requestQuotes(rows.map(({ item }) => item.name))}>
            <span aria-hidden className={'text-lg text-accent-foreground ' + (busy ? 'motion-safe:animate-spin' : '')}>⟳</span>
            {busy ? 'Consultando Steam…' : 'Atualizar preços'}
          </Button>
          <p className="mt-1 text-xs text-muted-foreground" role="status">{marketStatus}</p>
        </div>
      </div>

      <section aria-label="Resumo financeiro" className="grid grid-cols-3 gap-2 sm:gap-4">
        <Stat icon="↙" label="Total investido" value={formatMoney(totals.cost)} detail={formatCount(totals.units) + (totals.units === 1 ? ' unidade no inventário' : ' unidades no inventário')} />
        <Stat icon="▤" label="Valor de mercado" value={totals.quoted ? formatMoney(totals.value) : '—'} detail={totals.quoted + ' de ' + rows.length + ' registros com cotação'} />
        <Stat icon="↗" label="Lucro / prejuízo" value={totals.quoted ? formatMoney(profit) : '—'} color={tone(profit)}
          detail={totals.quotedCost ? formatPercent(profit / totals.quotedCost) + ' sobre o custo cotado' : 'Variação sobre o custo cotado'} />
      </section>

      <Card aria-labelledby="add-heading" className="p-4 sm:p-5">
        <CardTitle id="add-heading">Adicionar item</CardTitle>
        <form onSubmit={addItem} className="mt-4">
          <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-[minmax(12rem,2fr)_minmax(6rem,.55fr)_minmax(8rem,.75fr)_auto]">
            <label className="col-span-2 grid gap-1 text-sm font-medium md:col-span-1">Nome na Steam
              <Input name="name" ref={nameField} required maxLength={250} autoComplete="off" placeholder="Ex.: AK-47 | Redline (Field-Tested)"
                onInput={(event) => event.currentTarget.setCustomValidity('')} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Quantidade
              <Input name="quantity" type="number" min={1} max={1000000} step={1} required defaultValue={1} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Preço unitário (R$)
              <Input name="purchase" inputMode="decimal" required={!drop} disabled={drop} pattern="[0-9]+([,.][0-9]{1,2})?" maxLength={12}
                placeholder="0,00" title="Use até duas casas decimais." value={drop ? '0,00' : purchase} onChange={(event) => setPurchase(event.target.value)} />
            </label>
            <Button type="submit" className="col-span-2 md:col-span-1">＋ Adicionar</Button>
          </div>
          <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-primary" checked={drop} onChange={(event) => setDrop(event.target.checked)} />
            Drop <span className="text-xs font-normal text-muted-foreground">· custo zero</span>
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Use o nome exato do anúncio, incluindo o desgaste quando houver.</p>
        </form>
        <p role="status" className="sr-only">{actionStatus}</p>
        {storageError && <p role="alert" className="mt-2 text-sm text-negative">O navegador não permitiu salvar as alterações.</p>}
      </Card>

      <Card aria-labelledby="inventory-heading" className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <CardTitle id="inventory-heading" className="flex items-center gap-2">Itens cadastrados <Badge>{formatCount(rows.length)}</Badge></CardTitle>
          <Badge>BRL</Badge>
        </div>
        <div className="overflow-x-auto" role="region" aria-label="Tabela do inventário" tabIndex={0}>
          <Table>
            <thead><tr>
              {['Item', 'Categoria', 'Qtd.', 'Custo total', 'Valor atual', 'Lucro / prejuízo', 'Variação'].map((title, index) =>
                <TableHead key={title} className={index < 2 ? 'text-left' : ''}>{title}</TableHead>)}
              <TableHead><span className="sr-only">Ações</span></TableHead>
            </tr></thead>
            <tbody>
              {rows.map(({ item, quote, cost, value, profit }) => {
                const error = errors.get(item.name);
                let quoteDetail = quote ? formatMoney(quote.cents) + ' / un.' : 'Sem cotação';
                if (error) quoteDetail = quote ? 'Cotação anterior · ' + error : error;
                if (pending.has(item.name)) quoteDetail = 'Consultando…';
                return <tr key={item.id}>
                  <TableCell className="min-w-44 max-w-80 text-left whitespace-normal break-words">{item.name}</TableCell>
                  <TableCell className="text-left"><Badge>{categoryFor(item.name)}</Badge></TableCell>
                  <TableCell>{formatCount(item.quantity)}</TableCell>
                  <TableCell>{formatMoney(cost)}</TableCell>
                  <TableCell title={quote ? 'Última cotação válida: ' + formatTime(quote.at) : undefined}>
                    {value === null ? '—' : formatMoney(value)}<small className="block text-xs text-muted-foreground">{quoteDetail}</small>
                  </TableCell>
                  <TableCell className={tone(profit ?? 0)}>{profit === null ? '—' : formatMoney(profit)}</TableCell>
                  <TableCell className={cost ? tone(profit ?? 0) : ''}>{profit !== null && cost > 0 ? formatPercent(profit / cost) : '—'}</TableCell>
                  <TableCell><Button variant="ghost" className="h-8" type="button" aria-label={'Remover ' + item.name} onClick={() => removeItem(item)}>×</Button></TableCell>
                </tr>;
              })}
            </tbody>
          </Table>
        </div>
        {!rows.length && <div className="p-7 text-center"><p className="font-semibold">Seu inventário está vazio</p>
          <p className="mt-1 text-sm text-muted-foreground">Adicione um item acima para acompanhar sua cotação.</p></div>}
      </Card>
      <footer className="flex flex-wrap justify-between gap-2 pb-6 text-xs text-muted-foreground">
        <span>Dados salvos neste navegador</span><span>Cotações em reais · Antes das taxas da Steam</span>
      </footer>
    </main>
  </>;
}
