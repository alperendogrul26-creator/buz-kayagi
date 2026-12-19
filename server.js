// Buz Kayağı Yarışı - isteğe bağlı yerel sunucu.
// Normalde oyun internetteki bir linkten açılır ve bilgisayar gerekmez.
// Bu dosya, interneti olmayan bir yerde bilgisayardan dağıtmak ve geliştirme/test için.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const express = require('express');
const { ExpressPeerServer } = require('peer');

const HTTPS_PORT = Number(process.env.PORT || 8443);
const HTTP_PORT = Number(process.env.HTTP_PORT || 8080);
const USE_HTTPS = process.env.NO_HTTPS ? false : true;

// ---------- Ağ adresleri ----------
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return out;
}

// ---------- Kendinden imzalı sertifika (telefonun eğim sensörü için HTTPS gerekli) ----------
function getCert() {
  const dir = path.join(__dirname, 'cert');
  const keyFile = path.join(dir, 'key.pem');
  const certFile = path.join(dir, 'cert.pem');
  if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
  }
  const selfsigned = require('selfsigned');
  const altNames = [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }]
    .concat(lanAddresses().map((ip) => ({ type: 7, ip })));
  const pems = selfsigned.generate([{ name: 'commonName', value: 'buz-kayagi.local' }], {
    days: 3650,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [{ name: 'subjectAltName', altNames }],
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(keyFile, pems.private);
  fs.writeFileSync(certFile, pems.cert);
  return { key: pems.private, cert: pems.cert };
}

// ---------- Web sunucusu ----------
const app = express();
app.use(express.static(path.join(__dirname, 'public')));

let mainServer;
if (USE_HTTPS) {
  mainServer = https.createServer(getCert(), app);
  // Düz HTTP ile gelenleri HTTPS'e yönlendir
  http.createServer((req, res) => {
    const host = (req.headers.host || 'localhost').split(':')[0];
    res.writeHead(302, { Location: `https://${host}:${HTTPS_PORT}${req.url}` });
    res.end();
  }).listen(HTTP_PORT, '0.0.0.0');
} else {
  mainServer = http.createServer(app);
}
// Yerel ağ modu için eşleştirme servisi (internet olmadan da çalışsın diye).
// Oyunun kendisi telefonlar arasında doğrudan çalışır; oda mantığı odayı kuran telefondadır.
app.use('/peerjs', ExpressPeerServer(mainServer, { path: '/', allow_discovery: false }));

mainServer.listen(HTTPS_PORT, '0.0.0.0', () => {
  const proto = USE_HTTPS ? 'https' : 'http';
  console.log('\n  ❄️  Buz Kayağı Yarışı sunucusu çalışıyor!\n');
  console.log('  Telefonlardan (aynı Wi-Fi) şu adresi açın:');
  for (const ip of lanAddresses()) console.log(`     ${proto}://${ip}:${HTTPS_PORT}`);
  console.log(`     (bu bilgisayardan: ${proto}://localhost:${HTTPS_PORT})`);
  if (USE_HTTPS) console.log('\n  "Güvenli değil" uyarısı çıkarsa: Ayrıntılar > Yine de siteye git.\n');
});
