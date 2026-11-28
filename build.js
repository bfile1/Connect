const fs = require('node:fs');
const path = require('node:path');
const output = path.join(__dirname, 'dist');
fs.mkdirSync(output, { recursive: true });
for (const file of ['index.html', 'style.css', 'app.js', 'features.js', 'families.js', 'timestamps.js', 'appearance.js', 'cloud.js', 'history.js', 'config.js', 'push.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'family-icon.png', 'icon-192.png', 'icon-512.png', 'push-setup.html']) {
 fs.copyFileSync(path.join(__dirname, file), path.join(output, file));
}
console.log('Built static website in dist/');

const previewUrl = process.env.CONNECT_SUPABASE_URL;
const previewKey = process.env.CONNECT_SUPABASE_PUBLISHABLE_KEY;
if (process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'connect-cloudflare' && !previewUrl) throw new Error('Preview deployments require a separate test Supabase project. Set CONNECT_SUPABASE_URL and CONNECT_SUPABASE_PUBLISHABLE_KEY in Cloudflare Preview variables.');
if (Boolean(previewUrl) !== Boolean(previewKey)) throw new Error('Set both CONNECT_SUPABASE_URL and CONNECT_SUPABASE_PUBLISHABLE_KEY for a test project.');
if (previewUrl && previewKey) {
 const url = new URL(previewUrl);
 if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS Supabase project URL.');
 if (!(previewKey.startsWith('sb_publishable_') || (previewKey.startsWith('eyJ') && JSON.parse(Buffer.from(previewKey.split('.')[1], 'base64url')).role === 'anon'))) throw new Error('Only a public publishable or anon key may be included in the website.');
 fs.writeFileSync(path.join(output, 'config.js'), 'window.CONNECT_CONFIG = '+JSON.stringify({url:url.origin,publishableKey:previewKey,manualAccounts:true})+';\n');
}
