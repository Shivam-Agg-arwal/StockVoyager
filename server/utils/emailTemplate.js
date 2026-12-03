// One simple, branded layout for every email StockVoyager sends.
exports.emailTemplate = (title, bodyHtml) => `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0e1a2e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e3e8f2;border-radius:16px">
<tr><td style="padding:28px 28px 8px"><div style="font-weight:700;color:#006BED;font-size:15px;letter-spacing:.02em">StockVoyager</div>
<h1 style="font-size:20px;margin:16px 0 8px">${title}</h1></td></tr>
<tr><td style="padding:0 28px 28px;font-size:15px;line-height:1.6">${bodyHtml}</td></tr>
</table>
<p style="color:#8a96aa;font-size:12px;margin-top:16px">Practice investing with virtual money at live NSE prices.</p>
</td></tr></table></body></html>`;
