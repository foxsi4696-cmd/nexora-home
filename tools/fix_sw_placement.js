const fs = require('fs');

let s = fs.readFileSync('index.html', 'utf8');

// Fix the iframe issue:
const brokenIframe = `iDoc.write(iframeHead + albumHTML + '
  <!-- PWA Service Worker Registration -->
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => {
          console.warn('ServiceWorker registration failed:', err);
        });
      });
    }
  </script>
</body></html>');`;

const cleanIframe = `iDoc.write(iframeHead + albumHTML + '</body></html>');`;

s = s.replace(brokenIframe.replace(/\n/g, '\r\n'), cleanIframe);
s = s.replace(brokenIframe, cleanIframe);

// Remove any duplicate SW registration
s = s.replace(/<!-- PWA Service Worker Registration -->[\s\S]*?<\/script>\s*(?=<\/body>\s*<\/html>)/g, '');

// Append SW registration right before final </body>
const lastBodyIdx = s.lastIndexOf('</body>');
if (lastBodyIdx !== -1) {
  const swCode = `
  <!-- PWA Service Worker Registration -->
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => {
          console.warn('ServiceWorker registration failed:', err);
        });
      });
    }
  </script>
`;
  s = s.slice(0, lastBodyIdx) + swCode + s.slice(lastBodyIdx);
}

fs.writeFileSync('index.html', s, 'utf8');
console.log('Fixed iframe string and properly inserted SW registration');
