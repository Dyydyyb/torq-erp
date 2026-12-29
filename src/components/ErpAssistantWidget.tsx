import React, { useMemo, useRef, useState } from 'react';
import { Sparkles, X, Send, Bot, User } from 'lucide-react';
import { useErp } from '../store/useErpStore';
import { formatARS, formatDateTime } from '../utils/format';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const STOP_WORDS = new Set([
  'cuando',
  'se',
  'vendio',
  'vendieron',
  'vendi',
  'hay',
  'disponible',
  'disponibles',
  'stock',
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'cuanto',
  'cuesta',
  'sale',
  'precio',
  'tiene',
  'tengo',
  'ultima',
  'ultimo',
  'venta',
  'ventas',
  'producto',
  'productos',
  'ver',
  'buscar',
  'dime',
  'decime',
  'por',
  'favor',
  'en',
  'con',
  'para',
  'al',
  'que',
]);

export const ErpAssistantWidget: React.FC = () => {
  const { products, categories, orders, transactions, stockHistory } = useErp();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [activeEngine, setActiveEngine] = useState<'gemini' | 'local'>('gemini');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: '¡Hola! Soy el asistente IA de TORQ ERP. Podés consultarme si hay stock de un producto, cuándo fue la última venta, ventas de hoy/mes, faltantes o ganancias.',
    },
  ]);
  const listRef = useRef<HTMLDivElement | null>(null);

  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categories]);

  const answerQuery = (raw: string): string => {
    const q = normalize(raw);
    if (!q) return 'Escribí tu consulta sobre productos, stock, ventas o caja.';

    // 1. Ventas de hoy / ayer
    if (q.includes('hoy') && (q.includes('vent') || q.includes('caja') || q.includes('ganancia') || q.includes('cuanto'))) {
      const todayStr = new Date().toISOString().slice(0, 10);
      const todayOrders = orders.filter((o) => {
        const d = new Date(o.date);
        const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const now = new Date();
        const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        return local === todayLocal || o.date.slice(0, 10) === todayStr;
      });
      const total = todayOrders.reduce((s, o) => s + o.total, 0);
      const cost = todayOrders.reduce((s, o) => s + o.totalCost, 0);
      if (todayOrders.length === 0) {
        return 'Hoy todavía no se registraron ventas en el ERP.';
      }
      return `Hoy van ${todayOrders.length} venta(s) por un total de ${formatARS(total)} (ganancia bruta aprox: ${formatARS(total - cost)}).`;
    }

    // 2. Ventas del mes / resumen financiero
    if (
      (q.includes('mes') && (q.includes('vent') || q.includes('ganancia') || q.includes('balance'))) ||
      q === 'resumen de caja' ||
      q.includes('egresos') ||
      q.includes('ingresos')
    ) {
      const now = new Date();
      const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const monthOrders = orders.filter((o) => o.date.slice(0, 7) === ym);
      const monthSales = monthOrders.reduce((s, o) => s + o.total, 0);
      const monthCost = monthOrders.reduce((s, o) => s + o.totalCost, 0);
      const monthEgresos = transactions
        .filter((t) => t.type === 'EGRESO' && t.date.slice(0, 7) === ym)
        .reduce((s, t) => s + t.amount, 0);
      return `Resumen del mes actual:\n• Pedidos: ${monthOrders.length}\n• Ventas: ${formatARS(monthSales)}\n• Costos mercadería: ${formatARS(monthCost)}\n• Egresos: ${formatARS(monthEgresos)}\n• Balance Neto: ${formatARS(monthSales - monthCost - monthEgresos)}`;
    }

    // 3. Stock bajo / sin stock
    if (q.includes('sin stock') || q.includes('stock bajo') || q.includes('faltante') || q.includes('reponer')) {
      const out = products.filter((p) => p.stock <= 0);
      const low = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
      const lines: string[] = [];
      if (out.length > 0) {
        lines.push(
          `Sin stock (${out.length}): ${out
            .slice(0, 8)
            .map((p) => `${p.name} (#${p.code})`)
            .join(', ')}${out.length > 8 ? '…' : ''}`
        );
      } else {
        lines.push('No hay productos con stock en 0.');
      }
      if (low.length > 0) {
        lines.push(
          `Stock bajo (${low.length}): ${low
            .slice(0, 8)
            .map((p) => `${p.name} (${p.stock} u.)`)
            .join(', ')}${low.length > 8 ? '…' : ''}`
        );
      }
      return lines.join('\n\n');
    }

    // 4. Más vendidos
    if (q.includes('mas vendid') || q.includes('top ') || q.includes('ranking')) {
      const counts = new Map<string, { name: string; qty: number; rev: number }>();
      for (const o of orders) {
        for (const it of o.items) {
          const prev = counts.get(it.productId) ?? { name: it.productName, qty: 0, rev: 0 };
          prev.qty += it.quantity;
          prev.rev += it.subtotal;
          counts.set(it.productId, prev);
        }
      }
      const top = Array.from(counts.values())
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 5);
      if (top.length === 0) return 'Todavía no hay ventas registradas para armar el ranking.';
      return `Top 5 productos más vendidos:\n${top
        .map((t, i) => `${i + 1}. ${t.name} — ${t.qty} u. (${formatARS(t.rev)})`)
        .join('\n')}`;
    }

    // 5. Búsqueda de producto específico (disponibilidad, precio, cuándo se vendió)
    const tokens = q
      .replace(/[?¿!¡.,]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 0 && !STOP_WORDS.has(w));

    if (tokens.length > 0) {
      const matchedProducts = products.filter((p) => {
        const hay = normalize(`${p.name} ${p.code} ${p.brand}`);
        return tokens.every((tk) => hay.includes(tk));
      });

      const fallbackProducts =
        matchedProducts.length > 0
          ? matchedProducts
          : products.filter((p) => {
            const hay = normalize(`${p.name} ${p.code} ${p.brand}`);
            return tokens.some((tk) => tk.length >= 2 && hay.includes(tk));
          });

      const matchedOrderSales: {
        orderId: string;
        date: string;
        customer: string;
        productName: string;
        qty: number;
        subtotal: number;
      }[] = [];

      for (const o of orders) {
        for (const it of o.items) {
          const hay = normalize(`${it.productName} ${it.productCode} ${it.brand}`);
          if (tokens.every((tk) => hay.includes(tk))) {
            matchedOrderSales.push({
              orderId: o.id,
              date: o.date,
              customer: o.customerName,
              productName: it.productName,
              qty: it.quantity,
              subtotal: it.subtotal,
            });
          }
        }
      }

      if (fallbackProducts.length === 0 && matchedOrderSales.length === 0) {
        return `No encontré ningún producto ni venta que coincida con "${tokens.join(' ')}". Probá con el nombre o código SKU.`;
      }

      const parts: string[] = [];

      if (fallbackProducts.length > 0) {
        const topProds = fallbackProducts.slice(0, 4);
        parts.push(
          `📦 Productos encontrados (${fallbackProducts.length}):\n` +
          topProds
            .map((p) => {
              const cat = categoryMap.get(p.categoryId) ?? 'Sin categoría';
              const disp = p.stock > 0 ? `✅ Disponible (${p.stock} u.)` : '❌ Sin stock (0 u.)';
              return `• ${p.name} [#${p.code} · ${p.brand}]\n  ${disp} | Compra: ${formatARS(
                p.costPrice
              )} | Venta: ${formatARS(p.retailPrice)} | Cat: ${cat}`;
            })
            .join('\n')
        );
      }

      if (matchedOrderSales.length > 0) {
        const recent = matchedOrderSales
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, 5);
        parts.push(
          `🧾 Últimas ventas (${matchedOrderSales.length} en total):\n` +
          recent
            .map(
              (s) =>
                `• ${formatDateTime(s.date)} — ${s.productName} (${s.qty} u. · ${formatARS(
                  s.subtotal
                )}) · ${s.orderId} (${s.customer})`
            )
            .join('\n')
        );
      } else if (fallbackProducts.length > 0) {
        const firstId = fallbackProducts[0].id;
        const movs = stockHistory.filter((m) => m.productId === firstId).slice(0, 3);
        if (movs.length > 0) {
          parts.push(
            `📋 Últimos movimientos de ${fallbackProducts[0].name}:\n` +
            movs
              .map(
                (m) =>
                  `• ${formatDateTime(m.date)} — ${m.type} (${m.quantity > 0 ? '+' : ''}${m.quantity
                  } u., stock: ${m.resultingStock}) · ${m.reference}`
              )
              .join('\n')
          );
        } else {
          parts.push('No hay ventas registradas todavía para este producto.');
        }
      }

      return parts.join('\n\n');
    }

    return `Tengo acceso a ${products.length} productos, ${orders.length} pedidos y ${categories.length} categorías. Preguntame por ejemplo:\n• "¿Hay disponible cargador 3.4?"\n• "¿Cuándo se vendió JBL?"\n• "Ventas de hoy"\n• "Productos sin stock"`;
  };

  const sendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || isThinking) return;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: query };
    const historySnapshot = messages.slice(-6);
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setIsThinking(true);
    window.setTimeout(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    }, 30);

    let replyText = '';
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: query, history: historySnapshot }),
      });
      if (res.ok) {
        const data = (await res.json()) as { answer?: string };
        if (data.answer) {
          replyText = data.answer;
          setActiveEngine('gemini');
        }
      }
    } catch {
      // Fallback to local query engine
    }

    if (!replyText) {
      setActiveEngine('local');
      replyText = answerQuery(query);
    }

    const botMsg: ChatMessage = { id: `a-${Date.now() + 1}`, role: 'assistant', text: replyText };
    setMessages((prev) => [...prev, botMsg]);
    setIsThinking(false);
    window.setTimeout(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    }, 40);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[calc(100vw-2.5rem)] sm:w-[400px] h-[520px] max-h-[78vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#0b1120] text-white px-4 py-3.5 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <img
                  src="/torq-logo.jpg"
                  alt="TORQ IA"
                  className="w-9 h-9 rounded-full object-cover ring-2 ring-sky-400/60"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0b1120]" />
              </div>
              <div>
                <div className="text-xs font-extrabold tracking-tight flex items-center gap-1.5">
                  Asistente IA TORQ
                  <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <div className="text-[10px] text-slate-400">
                  {activeEngine === 'gemini'
                    ? 'Gemini 3.5 Flash Lite · Base Supabase en vivo'
                    : 'Modo consulta rápida local'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar asistente IA"
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Chips */}
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800 flex gap-1.5 overflow-x-auto">
            {[
              'Ventas de hoy',
              'Resumen del mes',
              'Productos sin stock',
              'Más vendidos',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => sendMessage(chip)}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-sky-400 whitespace-nowrap cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${m.role === 'user'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-400'
                    }`}
                >
                  {m.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                </div>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 whitespace-pre-line leading-relaxed ${m.role === 'user'
                      ? 'bg-sky-600 text-white rounded-tr-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs'
                    }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {isThinking && (
              <div className="flex items-start gap-2">
                <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-400">
                  <Bot className="w-3.5 h-3.5" />
                </div>
                <div className="rounded-2xl rounded-tl-xs px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 italic">
                  Consultando base de datos...
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ej: ¿Cuándo se vendió cargador 3.4?"
              className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              aria-label="Enviar consulta"
              className="p-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Bottom-Right Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Abrir Asistente IA TORQ"
        title="Asistente IA TORQ"
        className="group relative flex items-center gap-2.5 pl-2 pr-4 py-2 rounded-full bg-[#0b1120] hover:bg-slate-900 text-white border border-sky-400/50 shadow-xl shadow-sky-500/20 transition-all hover:scale-105 cursor-pointer"
      >
        <img
          src="/torq-logo.jpg"
          alt="TORQ IA"
          className="w-10 h-10 rounded-full object-cover ring-2 ring-sky-400"
        />
        <div className="text-left">
          <div className="text-xs font-extrabold leading-none flex items-center gap-1">
            IA TORQ
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Consultar ERP</div>
        </div>
      </button>
    </div>
  );
};
