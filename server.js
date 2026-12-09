const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function isDirectUrl(input) {
  const txt = String(input || '').trim();
  if (!txt) return false;
  if (/^https?:\/\//i.test(txt)) return true;
  return /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/?#].*)?$/.test(txt);
}

function toDirectUrl(input) {
  const txt = String(input || '').trim();
  return /^https?:\/\//i.test(txt) ? txt : 'https://' + txt;
}

function proxyLink(rawUrl) {
  return '/open?u=' + encodeURIComponent(rawUrl);
}

app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/open', async (req, res) => {
  const query = String(req.query.q || '').trim();
  const directParam = String(req.query.u || '').trim();

  if (!query && !directParam) {
    return res.redirect('/');
  }

  if (!directParam && isDirectUrl(query)) {
    return res.redirect('/open?u=' + encodeURIComponent(toDirectUrl(query)));
  }

  // وضع البحث الشامل عن أي شيء
  if (!directParam && query) {
    try {
      const searchEndpoint = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query);
      const r = await fetch(searchEndpoint, {
        headers: {
          'user-agent': UA,
          'accept-language': 'ar,en-US;q=0.9,en;q=0.8'
        }
      });
      const rawHtml = await r.text();

      const results = [];
      const blockRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;

      const linksList = [];
      let m;
      while ((m = blockRegex.exec(rawHtml)) !== null) {
        let href = m[1] || '';
        const uddgMatch = href.match(/[?&]uddg=([^&]+)/);
        if (uddgMatch) {
          href = decodeURIComponent(uddgMatch[1]);
        }
        const title = (m[2] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        if (href.startsWith('http') && title) {
          linksList.push({ href, title });
        }
      }

      const snippetsList = [];
      let s;
      while ((s = snippetRegex.exec(rawHtml)) !== null) {
        const snip = (s[1] || s[2] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        snippetsList.push(snip);
      }

      for (let i = 0; i < linksList.length; i++) {
        results.push({
          title: linksList[i].title,
          url: linksList[i].href,
          snippet: snippetsList[i] || ''
        });
      }

      const escapedQ = query.replace(/"/g, '&quot;');
      const itemsHtml = results.length
        ? results.map((item) => `
          <div class="res-card">
            <a class="res-title" href="${proxyLink(item.url)}">${item.title.replace(/</g, '&lt;')}</a>
            <div class="res-url">${item.url.replace(/</g, '&lt;')}</div>
            ${item.snippet ? `<div class="res-snip">${item.snippet.replace(/</g, '&lt;')}</div>` : ''}
          </div>
        `).join('')
        : `<div class="empty-box">لم تظهر نتائج مباشرة للبحث عن "${query.replace(/</g, '&lt;')}"، يمكنك فتحه عبر <a href="${proxyLink('https://duckduckgo.com/?q=' + encodeURIComponent(query))}">صفحة البحث الكاملة</a>.</div>`;

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>نتائج البحث: ${escapedQ}</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #090c14; color: #f1f5f9; padding: 14px; }
    .wrap { max-width: 780px; margin: 0 auto; }
    .bar {
      position: sticky; top: 10px; z-index: 50; display: flex; gap: 8px; align-items: center;
      background: rgba(15, 20, 34, 0.92); backdrop-filter: blur(14px);
      border: 1px solid rgba(255,255,255,0.12); border-radius: 16px; padding: 8px; margin-bottom: 18px;
    }
    .home-link {
      text-decoration: none; color: #38bdf8; background: rgba(56,189,248,0.12);
      padding: 9px 13px; border-radius: 11px; font-size: 13px; font-weight: 800; white-space: nowrap;
    }
    .bar form { display: flex; flex: 1; gap: 6px; margin: 0; }
    .bar input {
      flex: 1; min-width: 0; background: #0a0e18; color: #fff; border: 1px solid rgba(255,255,255,0.14);
      border-radius: 11px; padding: 9px 12px; font-size: 13.5px; outline: none;
    }
    .bar button {
      background: #38bdf8; color: #06101a; border: none; border-radius: 11px;
      padding: 9px 15px; font-weight: 800; font-size: 13px; cursor: pointer;
    }
    .res-card {
      background: #111726; border: 1px solid rgba(255,255,255,0.09);
      border-radius: 16px; padding: 14px 16px; margin-bottom: 12px;
    }
    .res-title {
      display: inline-block; color: #7dd3fc; font-size: 16px; font-weight: 800;
      text-decoration: none; margin-bottom: 5px; line-height: 1.45;
    }
    .res-title:hover { text-decoration: underline; }
    .res-url { font-size: 11.5px; color: #64748b; word-break: break-all; margin-bottom: 7px; }
    .res-snip { font-size: 13.5px; color: #cbd5e1; line-height: 1.65; }
    .empty-box {
      background: #111726; border: 1px solid rgba(255,255,255,0.1);
      border-radius: 16px; padding: 20px; text-align: center; line-height: 1.8;
    }
    .empty-box a { color: #38bdf8; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="bar">
      <a class="home-link" href="/">الرئيسية</a>
      <form action="/open" method="get">
        <input type="text" name="q" value="${escapedQ}" placeholder="ابحث عن أي شيء أو اكتب رابطاً..." required />
        <button type="submit">بحث</button>
      </form>
    </div>
    ${itemsHtml}
  </div>
</body>
</html>`);
    } catch {
      return res.status(502).send('تعذر جلب نتائج البحث الآن.');
    }
  }

  // فتح رابط مباشر عبر البروكسي
  let targetUrl;
  try {
    targetUrl = new URL(directParam);
    if (!['http:', 'https:'].includes(targetUrl.protocol)) {
      return res.status(400).send('رابط غير مدعوم');
    }
  } catch {
    return res.status(400).send('رابط غير صالح');
  }

  try {
    const upstream = await fetch(targetUrl.toString(), {
      headers: {
        'user-agent': req.headers['user-agent'] || UA,
        'accept': req.headers['accept'] || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': req.headers['accept-language'] || 'ar,en-US;q=0.9,en;q=0.8'
      },
      redirect: 'follow'
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.status(upstream.status);
    res.setHeader('content-type', contentType);
    res.removeHeader('x-frame-options');
    res.removeHeader('content-security-policy');

    if (contentType.includes('text/html')) {
      let html = await upstream.text();
      const baseHref = targetUrl.origin + targetUrl.pathname;
      const escapedUrl = targetUrl.toString().replace(/"/g, '&quot;');

      const floatingBar = `
<div style="position:sticky;top:0;z-index:2147483647;background:#0b0f19;color:#f8fafc;padding:8px 10px;display:flex;gap:8px;align-items:center;border-bottom:1px solid rgba(255,255,255,0.12);direction:rtl;font-family:system-ui,sans-serif;">
  <a href="/" style="background:#172033;color:#38bdf8;text-decoration:none;padding:7px 11px;border-radius:10px;font-size:12px;font-weight:800;white-space:nowrap;">الرئيسية</a>
  <form action="/open" method="get" style="display:flex;flex:1;gap:6px;margin:0;min-width:0;">
    <input name="q" value="${escapedUrl}" style="flex:1;min-width:0;padding:7px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.16);background:#121826;color:#fff;font-size:12px;outline:none;" />
    <button type="submit" style="background:#38bdf8;color:#06101a;border:none;padding:7px 12px;border-radius:10px;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap;">انتقال</button>
  </form>
</div>`;

      html = html.replace(/(href|src|action)=["'](?!data:|javascript:|#|\/open\?)([^"']+)["']/gi, (m, attr, val) => {
        try {
          const abs = new URL(val, baseHref).toString();
          return `${attr}="${proxyLink(abs)}"`;
        } catch {
          return m;
        }
      });

      html = html.includes('<body')
        ? html.replace(/<body([^>]*)>/i, `<body$1>${floatingBar}`)
        : floatingBar + html;

      return res.send(html);
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  } catch {
    return res.status(502).send('تعذر تحميل الرابط المطلوب.');
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`New proxy running at http://127.0.0.1:${PORT}`);
});
