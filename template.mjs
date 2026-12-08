export const bootScript = "document.documentElement.classList.add('portal-booting');setTimeout(()=>document.documentElement.classList.remove('portal-booting'),10000);";

export default `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#6419de"><!--HEAD--><link rel="stylesheet" href="/style.css"><script>${bootScript}</script><script type="module" src="/app.js"></script></head>
<body><!--LOADER--><div id="app"><!--CONTENT--></div><dialog id="modal"></dialog></body></html>`;
