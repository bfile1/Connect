// A separate, directly uploadable Cloudflare Pages build for Connect Test.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const testURL = 'https://xypmgaljzhoiaselfali.supabase.co';
const testKey = 'sb_publishable_BvVTejb1KMoAidDuDtvpiA_IBFLyrTk';
const output = path.join(root, 'downloads/connect-test');
// Do not inherit native release or live backend configuration.
execFileSync(process.execPath, ['build.js'], { cwd: root, stdio: 'inherit', env: {
 PATH: process.env.PATH, HOME: process.env.HOME,
 CONNECT_SUPABASE_URL: testURL, CONNECT_SUPABASE_PUBLISHABLE_KEY: testKey
} });
fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(path.join(root, 'dist'), output, { recursive: true });
fs.rmSync(path.join(output, 'push-setup.html'), { force: true });
fs.writeFileSync(path.join(output, 'config.js'), 'window.CONNECT_CONFIG = ' + JSON.stringify({
 url: testURL, publishableKey: testKey, manualAccounts: true, requirePKCE: true,
 operatorName: 'Billy Filewood', supportEmail: 'billyfilewood@hotmail.com',
 dataRegion: 'Oceania (Sydney), Australia', betaPolicyConfigured: true,
 backupPolicy: 'For this beta, the operator relies on Supabase provider backup facilities and does not keep separate manual database or photo backups. Backup availability and retention depend on the Supabase project plan; a fixed retention period has not been verified. Supabase database backups do not include uploaded photo files. Deleted records may remain in provider-managed backups until those copies expire under the provider’s applicable policies. Recovery of beta entries or photos is not guaranteed. Contact support for current backup and deletion information.'
}) + ';\n');
const index = path.join(output, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8')
 .replace('<title>Connect · Our family space</title>', '<title>Connect Test · Family beta</title>')
 .replace('<body>', '<body><p style="margin:0;padding:8px;text-align:center;background:#efe6d9;color:#544438;font:14px system-ui">Connect Test · beta family space</p>'));
const manifestFile = path.join(output, 'manifest.webmanifest');
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
manifest.name = 'Connect Test · Family beta'; manifest.short_name = 'Connect Test';
fs.writeFileSync(manifestFile, JSON.stringify(manifest) + '\n');
fs.writeFileSync(path.join(output, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n/config.js\n  Cache-Control: no-store\n/index.html\n  Cache-Control: no-cache\n');
console.log('Upload downloads/connect-test to a NEW Cloudflare Pages project. No live services were changed.');
