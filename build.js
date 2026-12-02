const fs = require('node:fs');
const path = require('node:path');
const output = path.join(__dirname, 'dist');
fs.mkdirSync(output, { recursive: true });
for (const file of ['index.html', 'style.css', 'app.js', 'features.js', 'families.js', 'timestamps.js', 'appearance.js', 'cloud.js', 'auth-store.js', 'account.js', 'legal.js', 'privacy.html', 'terms.html', 'support.html', 'history.js', 'config.js', 'push.js', 'polish.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'family-icon.png', 'icon-192.png', 'icon-512.png', 'push-setup.html']) {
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

// Public association metadata contains only the registered Apple team/app identifiers.
if(process.env.CONNECT_APPLE_TEAM_ID&&process.env.CONNECT_APP_ID){
 if(!/^[A-Z0-9]{10}$/.test(process.env.CONNECT_APPLE_TEAM_ID)||!/^[A-Za-z][A-Za-z0-9.-]+$/.test(process.env.CONNECT_APP_ID))throw new Error('Invalid Apple association identifiers.');
 const folder=path.join(output,'.well-known');fs.mkdirSync(folder,{recursive:true});
 fs.writeFileSync(path.join(folder,'apple-app-site-association'),JSON.stringify({applinks:{details:[{appIDs:[process.env.CONNECT_APPLE_TEAM_ID+'.'+process.env.CONNECT_APP_ID],components:[{'/':'/'},{'/':'/auth-callback'}]}]}}));
 fs.writeFileSync(path.join(output,'_headers'),'/.well-known/apple-app-site-association\n  Content-Type: application/json\n');
}

if(process.env.CONNECT_OPERATOR_NAME||process.env.CONNECT_SUPPORT_EMAIL){
 const vm=require('node:vm'),scope={window:{}};vm.runInNewContext(fs.readFileSync(path.join(output,'config.js'),'utf8'),scope);
 const config=scope.window.CONNECT_CONFIG;Object.assign(config,{operatorName:process.env.CONNECT_OPERATOR_NAME||'',supportEmail:process.env.CONNECT_SUPPORT_EMAIL||'',dataRegion:process.env.CONNECT_DATA_REGION||'',backupRetentionDays:Number(process.env.CONNECT_BACKUP_RETENTION_DAYS)||null,privacyReviewed:process.env.CONNECT_PRIVACY_REVIEWED==='true'});
 if(config.privacyReviewed&&(!config.operatorName||!config.supportEmail||!config.dataRegion||!Number.isInteger(config.backupRetentionDays)||config.backupRetentionDays<1))throw new Error('Reviewed privacy pages require verified operator, support, region and retention settings.');
 if(process.env.CONNECT_MANUAL_ACCOUNTS==='false')config.manualAccounts=false;
 if(process.env.CONNECT_SELF_SERVICE_FAMILIES==='true')config.selfServiceFamilies=true;
 config.requirePKCE=true;fs.writeFileSync(path.join(output,'config.js'),'window.CONNECT_CONFIG = '+JSON.stringify(config)+';\n');
}
