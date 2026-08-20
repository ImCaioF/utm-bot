require('dotenv').config();
const { app } = require('./server');

const PORT = process.env.PORT || 3000;

// Inicia o Servidor Web
app.listen(PORT, () => {
  console.log(`[Servidor Web] Rodando na porta ${PORT}`);
  console.log(`[Servidor Web] Dashboard acessível em: http://localhost:${PORT}`);
  console.log(`[Servidor Web] Webhook Wiapy: http://localhost:${PORT}/webhook/wiapy`);
});
