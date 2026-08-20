document.addEventListener('DOMContentLoaded', () => {
  loadMetrics();

  const form = document.getElementById('link-form');
  const resultBox = document.getElementById('result-box');
  const trackingUrlInput = document.getElementById('trackingUrl');
  const copyBtn = document.getElementById('copy-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const originalUrl = document.getElementById('originalUrl').value;
    const utmSource = document.getElementById('utmSource').value;
    const utmMedium = document.getElementById('utmMedium').value;
    const utmCampaign = document.getElementById('utmCampaign').value;

    try {
      const response = await fetch('/api/links', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ originalUrl, utmSource, utmMedium, utmCampaign })
      });

      const data = await response.json();
      
      if (data.trackingUrl) {
        trackingUrlInput.value = data.trackingUrl;
        
        // Gera o link do FB adicionando as macros
        const fbUrl = `${data.trackingUrl}?utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}`;
        document.getElementById('fbTrackingUrl').value = fbUrl;

        resultBox.classList.remove('hidden');
        loadMetrics(); // Atualiza contador de links
      } else {
        alert('Erro ao gerar link.');
      }
    } catch (err) {
      console.error(err);
      alert('Erro na requisição.');
    }
  });

  copyBtn.addEventListener('click', () => {
    trackingUrlInput.select();
    document.execCommand('copy');
    copyBtn.textContent = 'Copiado!';
    copyBtn.style.background = '#2ea043';
    setTimeout(() => {
      copyBtn.textContent = 'Copiar Padrão';
      copyBtn.style.background = '';
    }, 2000);
  });

  const copyFbBtn = document.getElementById('copy-fb-btn');
  const fbTrackingUrlInput = document.getElementById('fbTrackingUrl');
  
  copyFbBtn.addEventListener('click', () => {
    fbTrackingUrlInput.select();
    document.execCommand('copy');
    copyFbBtn.textContent = 'Copiado!';
    copyFbBtn.style.background = '#2ea043';
    setTimeout(() => {
      copyFbBtn.textContent = 'Copiar p/ Ads';
      copyFbBtn.style.background = '';
    }, 2000);
  });
});

async function loadMetrics() {
  try {
    const res = await fetch('/api/metrics');
    const data = await res.json();
    
    document.getElementById('metric-links').textContent = data.links || 0;
    document.getElementById('metric-clicks').textContent = data.clicks || 0;
    document.getElementById('metric-events').textContent = data.events || 0;
  } catch (err) {
    console.error('Erro ao carregar métricas', err);
  }
}
