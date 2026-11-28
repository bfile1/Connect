const fs=require('node:fs'),path=require('node:path'),xcode=require('xcode');
const root=path.resolve(__dirname,'..'),file=path.join(root,'ios/App/App.xcodeproj/project.pbxproj'),project=xcode.project(file);project.parseSync();
const target=project.getFirstTarget().uuid,group=project.findPBXGroupKey({name:'App'})||project.findPBXGroupKey({path:'App'});
for(const name of ['SecureSessionPlugin.swift','ConnectViewController.swift'])if(!project.hasFile(name))project.addSourceFile(name,{target},group);
if(!project.hasFile('PrivacyInfo.xcprivacy'))project.addResourceFile('PrivacyInfo.xcprivacy',{target},group);
const config=JSON.parse(fs.readFileSync(path.join(root,'capacitor.config.json')));
for(const entry of Object.values(project.pbxXCBuildConfigurationSection())){
 if(!entry||!entry.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER)continue;
 entry.buildSettings.PRODUCT_BUNDLE_IDENTIFIER=config.appId;
 entry.buildSettings.CODE_SIGN_ENTITLEMENTS='App/App.entitlements';
 entry.buildSettings.APS_ENVIRONMENT=entry.name==='Debug'?'development':'production';
 if(process.env.CONNECT_BUILD_NUMBER&&!/^[1-9][0-9]{0,8}$/.test(process.env.CONNECT_BUILD_NUMBER))throw new Error('Use a positive integer build number.');
 entry.buildSettings.MARKETING_VERSION='0.2.0';entry.buildSettings.CURRENT_PROJECT_VERSION=process.env.CONNECT_BUILD_NUMBER||'1';
 if(process.env.CONNECT_APPLE_TEAM_ID){if(!/^[A-Z0-9]{10}$/.test(process.env.CONNECT_APPLE_TEAM_ID))throw new Error('Invalid Apple team ID.');entry.buildSettings.DEVELOPMENT_TEAM=process.env.CONNECT_APPLE_TEAM_ID}
}
fs.writeFileSync(file,project.writeSync());

if(process.env.CONNECT_PUBLIC_SITE_URL&&process.env.CONNECT_APPLE_TEAM_ID){const plist=require('plist'),file=path.join(root,'ios/App/App/App.entitlements');const value=plist.parse(fs.readFileSync(file,'utf8'));value['com.apple.developer.associated-domains']=['applinks:'+new URL(process.env.CONNECT_PUBLIC_SITE_URL).hostname];fs.writeFileSync(file,plist.build(value));}
