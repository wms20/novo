const fetch = require('node-fetch');

// Esta função atua como um handler serverless (para Vercel/Netlify).
module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // Plataformas como Vercel/Netlify parseiam o corpo JSON automaticamente.
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({ error: 'Código de autorização não fornecido.' });
  }

  // As credenciais são lidas das variáveis de ambiente do servidor.
  // Você DEVE configurar isso no painel da sua plataforma de hospedagem (ex: Vercel).
  const APP_ID = process.env.MERCADO_LIVRE_APP_ID;
  const CLIENT_SECRET = process.env.MERCADO_LIVRE_SECRET;
  const REDIRECT_URI = process.env.MERCADO_LIVRE_REDIRECT_URI;

  if (!APP_ID || !CLIENT_SECRET || !REDIRECT_URI) {
      console.error('As variáveis de ambiente do Mercado Livre não estão configuradas no servidor.');
      return res.status(500).json({ error: 'Configuração do servidor incompleta.' });
  }

  try {
    const response = await fetch('https://api.mercadolibre.com/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: APP_ID,
        client_secret: CLIENT_SECRET,
        code: code,
        redirect_uri: REDIRECT_URI
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Erro da API do ML:', data);
      throw new Error(data.message || 'Falha ao obter token do Mercado Livre.');
    }

    // Sucesso! Armazena o access_token em um cookie seguro (httpOnly).
    res.setHeader('Set-Cookie', `access_token=${data.access_token}; HttpOnly; Path=/; Max-Age=${data.expires_in}; SameSite=Lax; ${process.env.NODE_ENV === 'production' ? 'Secure' : ''}`);
    
    res.status(200).json({ message: 'Autenticação bem-sucedida!' });

  } catch (error) {
    console.error('Erro na autenticação:', error.message);
    res.status(500).json({ error: 'Erro interno do servidor ao autenticar.' });
  }
};
