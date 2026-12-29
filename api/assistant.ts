export const config = {
  runtime: 'edge',
};

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!geminiKey) {
    return new Response(
      JSON.stringify({ error: 'Falta configurar GEMINI_API_KEY en las variables de entorno.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (!supabaseUrl || !supabaseKey) {
    return new Response(
      JSON.stringify({ error: 'Falta configurar SUPABASE_URL / SUPABASE_ANON_KEY.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = (await req.json()) as { question?: string; history?: ChatMsg[] };
    const question = (body.question || '').trim();
    if (!question) {
      return new Response(JSON.stringify({ error: 'Pregunta vacía' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sbHeaders = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    };

    const [catRes, prodRes, ordRes, itemRes, movRes, txRes] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/categories?select=id,name`, { headers: sbHeaders }),
      fetch(
        `${supabaseUrl}/rest/v1/products?select=id,code,name,brand,category_id,cost_price,retail_price,wholesale_price,stock,min_stock&order=name.asc`,
        { headers: sbHeaders }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/orders?select=id,date,customer_name,customer_phone,payment_method,total,total_cost,status&order=date.desc&limit=250`,
        { headers: sbHeaders }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/order_items?select=order_id,product_id,product_code,product_name,quantity,unit_price,subtotal&order=id.desc&limit=500`,
        { headers: sbHeaders }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/stock_movements?select=date,product_code,product_name,type,quantity,resulting_stock,reference&order=date.desc&limit=150`,
        { headers: sbHeaders }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/finance_transactions?select=date,type,description,category,amount,order_id&order=date.desc&limit=150`,
        { headers: sbHeaders }
      ),
    ]);

    const [categories, products, orders, orderItems, movements, transactions] = await Promise.all([
      catRes.json(),
      prodRes.json(),
      ordRes.json(),
      itemRes.json(),
      movRes.json(),
      txRes.json(),
    ]);

    const dbSnapshot = JSON.stringify({
      fechaActualARG: new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }),
      categories,
      products,
      orders,
      orderItems,
      recentMovements: movements,
      recentTransactions: transactions,
    });

    const historyTurns = (body.history ?? []).slice(-6).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }],
    }));

    const systemInstruction = `Sos ReJu, el asistente IA oficial de TORQ ERP (tienda de tecnología y accesorios en Florencio Varela, Argentina).
Reglas:
1. Respondé siempre en español rioplatense, de forma clara, directa y concisa.
2. Usá ÚNICAMENTE los datos reales de la base de datos de Supabase adjunta abajo. Nunca inventes stock, precios, fechas ni ventas.
3. Formateá los montos en pesos argentinos (ej: $16.000) y las fechas en hora de Argentina.
4. Si preguntan por un producto (disponibilidad, precio, cuándo se vendió), buscá en products, orderItems, orders y recentMovements.
5. Si no existe un dato en la base, decilo claramente.

BASE DE DATOS EN VIVO:
${dbSnapshot}`;

    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
        geminiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [...historyTurns, { role: 'user', parts: [{ text: question }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 900,
          },
        }),
      }
    );

    if (!geminiResp.ok) {
      const errText = await geminiResp.text();
      return new Response(JSON.stringify({ error: `Error Gemini: ${errText}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const geminiJson = (await geminiResp.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const answer =
      geminiJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'No pude generar una respuesta en este momento.';

    return new Response(JSON.stringify({ answer, model: 'gemini-3.5-flash-lite' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
