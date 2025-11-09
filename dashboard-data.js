const fetch = require('node-fetch');

// Função auxiliar para parsear cookies do header da requisição.
const parseCookies = (cookieHeader) => {
  const list = {};
  if (!cookieHeader) return list;

  cookieHeader.split(';').forEach(cookie => {
    let [name, ...rest] = cookie.split('=');
    name = name?.trim();
    if (!name) return;
    const value = rest.join('=').trim();
    if (!value) return;
    list[name] = decodeURIComponent(value);
  });

  return list;
};

// Esta função atua como um handler serverless.
module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const cookies = parseCookies(req.headers.cookie);
  const { access_token } = cookies;
  
  if (!access_token) {
    return res.status(401).json({ error: 'Não autorizado. Faça login novamente.' });
  }

  try {
    // Passo 1: Obter o ID do vendedor
    const userResponse = await fetch('https://api.mercadolibre.com/users/me', {
      headers: { 'Authorization': `Bearer ${access_token}` }
    });

    if (!userResponse.ok) {
        if (userResponse.status === 401 || userResponse.status === 403) {
            return res.status(401).json({ error: 'Token inválido ou expirado. Faça login novamente.' });
        }
        throw new Error('Falha ao buscar dados do usuário no Mercado Livre.');
    }
    
    const userData = await userResponse.json();
    const sellerId = userData.id;

    // Passo 2: Buscar os pedidos do vendedor (a API retorna os últimos 30 dias por padrão)
    const ordersResponse = await fetch(`https://api.mercadolibre.com/orders/search?seller=${sellerId}&sort=date_desc`, {
      headers: { 'Authorization': `Bearer ${access_token}` }
    });
    
    if (!ordersResponse.ok) {
        throw new Error('Falha ao buscar pedidos no Mercado Livre.');
    }
    
    const ordersData = await ordersResponse.json();
    const orders = ordersData.results || [];

    // Passo 3: Processar os dados para o formato esperado pelo frontend.
    let totalSales = 0;
    let totalProfit = 0; // O cálculo de lucro é complexo, aqui estimamos 20% para demonstração.
    const totalOrders = orders.length;
    const recentOrders = [];
    const salesOverTime = {}; // Agrupar por mês

    orders.forEach(order => {
        totalSales += order.total_amount;
        
        const orderDate = new Date(order.date_created);
        const month = orderDate.toLocaleString('pt-BR', { month: 'short' });
        
        if (!salesOverTime[month]) {
            salesOverTime[month] = { name: month, vendas: 0, lucro: 0 };
        }
        
        const saleAmount = order.total_amount;
        const profitAmount = saleAmount * 0.20; // ESTIMATIVA de 20% de lucro

        salesOverTime[month].vendas += saleAmount;
        salesOverTime[month].lucro += profitAmount;
        totalProfit += profitAmount;
        
        if (recentOrders.length < 5) {
            recentOrders.push({
                id: order.id,
                date: orderDate.toLocaleDateString('pt-BR'),
                customer: order.buyer.nickname,
                total: order.total_amount,
                status: order.status === 'paid' ? 'entregue' : (order.status === 'cancelled' ? 'cancelado' : 'pendente'),
                profit: profitAmount,
                items: order.order_items.map(item => ({ name: item.item.title, quantity: item.quantity }))
            });
        }
    });

    const dashboardData = {
       totalSales,
       totalProfit,
       totalOrders,
       avgOrderValue: totalOrders > 0 ? totalSales / totalOrders : 0,
       salesOverTime: Object.values(salesOverTime).reverse(),
       recentOrders,
    };
    
    res.status(200).json(dashboardData);

  } catch (error) {
    console.error('Erro ao buscar dados do ML:', error.message);
    res.status(500).json({ error: 'Erro ao buscar dados do Mercado Livre.' });
  }
};
