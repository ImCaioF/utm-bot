const express = require('express');
const { PrismaClient } = require('@prisma/client');
const path = require('path');
const crypto = require('crypto');
const prisma = new PrismaClient();
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Serve a pasta public para o Frontend
app.use(express.static(path.join(__dirname, '../public')));

// Rota de Redirecionamento (O "Click")
app.get('/r/:shortId', async (req, res) => {
  const { shortId } = req.params;
  try {
    const link = await prisma.link.findUnique({ where: { shortId } });
    if (!link) return res.status(404).send('Link não encontrado.');

    await prisma.click.create({
      data: {
        linkId: link.id,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    const finalUrl = new URL(link.originalUrl);
    
    // 1. Pega qualquer parâmetro dinâmico passado na URL (ex: macros do Facebook)
    for (const [key, value] of Object.entries(req.query)) {
      finalUrl.searchParams.set(key, value);
    }

    // 2. Aplica as UTMs estáticas do painel (se não tiverem sido sobrescritas pelas dinâmicas)
    if (link.utmSource && !finalUrl.searchParams.has('utm_source')) finalUrl.searchParams.set('utm_source', link.utmSource);
    if (link.utmMedium && !finalUrl.searchParams.has('utm_medium')) finalUrl.searchParams.set('utm_medium', link.utmMedium);
    if (link.utmCampaign && !finalUrl.searchParams.has('utm_campaign')) finalUrl.searchParams.set('utm_campaign', link.utmCampaign);
    
    // 3. ID de rastreamento para a Wiapy devolver no Webhook
    finalUrl.searchParams.set('src', shortId);

    res.redirect(302, finalUrl.toString());
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro interno.');
  }
});

// API para gerar novo link pelo Frontend
app.post('/api/links', async (req, res) => {
  const { originalUrl, utmSource, utmMedium, utmCampaign } = req.body;
  if (!originalUrl) return res.status(400).json({ error: 'URL é obrigatória' });

  const shortId = crypto.randomBytes(3).toString('hex');
  try {
    const link = await prisma.link.create({
      data: {
        originalUrl,
        shortId,
        utmSource: utmSource || null,
        utmMedium: utmMedium || null,
        utmCampaign: utmCampaign || null,
      }
    });
    res.json({ trackingUrl: `${process.env.BASE_URL}/r/${link.shortId}`, shortId });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar link' });
  }
});

// API para carregar métricas da Dashboard
app.get('/api/metrics', async (req, res) => {
  const links = await prisma.link.count();
  const clicks = await prisma.click.count();
  const events = await prisma.event.count();
  res.json({ links, clicks, events });
});

// Webhook da Wiapy (com Notificação pro Discord)
app.post('/webhook/wiapy', async (req, res) => {
  const payload = req.body;
  console.log('[Webhook Wiapy] Recebido:', payload);

  const srcCode = payload?.src || payload?.tracking?.src || payload?.utm_source;

  if (srcCode) {
    const link = await prisma.link.findUnique({ where: { shortId: srcCode } });
    if (link) {
      // Registra a venda
      await prisma.event.create({
        data: {
          linkId: link.id,
          eventType: payload?.status || 'desconhecido',
          value: payload?.value || 0.0,
          payload: JSON.stringify(payload)
        }
      });
      
      // Lógica de Cores e Título baseada no Status
      const status = (payload?.status || 'Aprovado').toLowerCase();
      let embedColor = 5814783; // Verde padrão
      let embedTitle = '💰 Venda Aprovada!';

      if (status.includes('pendent') || status.includes('pix_gerado') || status.includes('boleto')) {
        embedColor = 16753920; // Laranja
        embedTitle = '⏳ Venda Pendente (Boleto/Pix)';
      } else if (status.includes('recusad') || status.includes('cancelad') || status.includes('estornad') || status.includes('chargeback')) {
        embedColor = 16711680; // Vermelho
        embedTitle = '❌ Venda Cancelada ou Estornada';
      }

      // Envia notificação pro Webhook do Discord!
      const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
      if (webhookUrl) {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: null,
            embeds: [
              {
                title: embedTitle,
                color: embedColor,
                fields: [
                  { name: 'Valor', value: `R$ ${payload?.value || '0.00'}`, inline: true },
                  { name: 'Status', value: payload?.status || 'Aprovado', inline: true },
                  { name: 'UTM Source', value: link.utmSource || 'N/A', inline: true },
                  { name: 'UTM Campaign', value: link.utmCampaign || 'N/A', inline: true }
                ]
              }
            ]
          })
        }).catch(err => console.error('[Webhook Discord Erro]', err));
      }
    }
  }

  res.status(200).send('OK');
});

module.exports = { app };
