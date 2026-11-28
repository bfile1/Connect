import {Capacitor,registerPlugin} from '@capacitor/core';
import {Browser} from '@capacitor/browser';
import {App} from '@capacitor/app';
import {Camera,CameraSource,CameraResultType} from '@capacitor/camera';
import {PushNotifications} from '@capacitor/push-notifications';
import {Filesystem,Directory,Encoding} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {Haptics,NotificationType} from '@capacitor/haptics';
const Vault=registerPlugin('SecureSession');
const native=Capacitor.isNativePlatform();
let currentToken=null,registration=null,pendingURL=null;
function acceptURL(url){try{const parsed=new URL(url),site=new URL(window.CONNECT_CONFIG?.siteURL||'https://connect-7t0.pages.dev');const custom=!window.CONNECT_CONFIG?.useUniversalLinks&&parsed.protocol==='familyconnect:'&&['auth','invite'].includes(parsed.hostname);if(custom||(parsed.origin===site.origin&&['/','/auth-callback'].includes(parsed.pathname))){const code=parsed.searchParams.get('code');window.dispatchEvent(new CustomEvent('connect:deep-link',{detail:code?'#auth_code='+encodeURIComponent(code):parsed.hash}))}}catch{}}
window.ConnectNative={
 isNative:native,
 consumeLaunchURL(){if(pendingURL){const url=pendingURL;pendingURL=null;acceptURL(url)}},
 async openExternal(url){const parsed=new URL(url);if(parsed.protocol!=='https:')throw new Error('Use a secure web address.');await Browser.open({url})},
 async readVerifier(){const {value}=await Vault.read({key:'pkce'});return value||null},
 async writeVerifier(value){if(value)await Vault.write({key:'pkce',value});else await Vault.clear({key:'pkce'})},
 async readSession(){const {value}=await Vault.read();return value?JSON.parse(value):null},
 async writeSession(value){if(value)await Vault.write({value:JSON.stringify(value)});else await Vault.clear()},
 async pickSnapshot(){const image=await Camera.getPhoto({source:CameraSource.Prompt,resultType:CameraResultType.Uri,quality:85,correctOrientation:true});if(!image.webPath)return null;const blob=await(await fetch(image.webPath)).blob();if(image.path)try{await Filesystem.deleteFile({path:image.path})}catch{}return new File([blob],'snapshot.'+image.format,{type:blob.type||'image/jpeg'})},
 async exportData(blob){const file=await Filesystem.writeFile({path:'connect-export.json',data:await blob.text(),directory:Directory.Cache,encoding:Encoding.UTF8});try{await Share.share({title:'Your Connect data export',url:file.uri})}finally{await Filesystem.deleteFile({path:'connect-export.json',directory:Directory.Cache})}},
 async share(url){await Share.share({title:'Connect family invitation',text:'Open your private Connect invitation',url})},
 async success(){try{await Haptics.notification({type:NotificationType.Success})}catch{}},
 async registerPush(){
  let permission=await PushNotifications.checkPermissions();if(permission.receive==='prompt')permission=await PushNotifications.requestPermissions();if(permission.receive!=='granted')throw new Error('Allow notifications for Connect in iOS Settings.');
  if(registration)return registration;
  registration=new Promise(async(resolve,reject)=>{
   let success,error,timer;
   const cleanup=async()=>{clearTimeout(timer);await success?.remove();await error?.remove();registration=null};
   try{success=await PushNotifications.addListener('registration',async token=>{currentToken=token.value;await Vault.write({key:'push',value:token.value});await cleanup();resolve(token.value)});error=await PushNotifications.addListener('registrationError',async()=>{await cleanup();reject(new Error('Apple could not register notifications. Please try again.'))});timer=setTimeout(async()=>{await cleanup();reject(new Error('Notification registration timed out. Try again with an internet connection.'))},20000);await PushNotifications.register()}catch(e){await cleanup();reject(e)}
  });return registration;
 },
 async registeredToken(){if(currentToken)return currentToken;const {value}=await Vault.read({key:'push'});return value||null},
 async disablePush(){try{await PushNotifications.unregister();await PushNotifications.removeAllDeliveredNotifications()}finally{currentToken=null;await Vault.clear({key:'push'})}},
 get token(){return currentToken}
};
if(native){
 App.addListener('appUrlOpen',event=>{if(window.ConnectNative.uiReady)acceptURL(event.url);else pendingURL=event.url});
 App.addListener('appStateChange',state=>{if(state.isActive)window.dispatchEvent(new Event('connect:resume'))});
 PushNotifications.addListener('pushNotificationActionPerformed',()=>window.dispatchEvent(new Event('connect:resume')));
 App.getLaunchUrl().then(result=>{if(result?.url){pendingURL=result.url;if(window.ConnectNative.uiReady)window.ConnectNative.consumeLaunchURL()}});
}

if(native)document.addEventListener('click',event=>{const link=event.target.closest?.('a');if(link&&['/privacy.html','/terms.html','/support.html'].includes(new URL(link.href).pathname)){event.preventDefault();window.ConnectNative.openExternal(new URL(new URL(link.href).pathname,window.CONNECT_CONFIG.siteURL||'https://connect-7t0.pages.dev').href)}});
