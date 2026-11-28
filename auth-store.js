function normaliseAuthSession(value,fresh=false){
 if(!value)return null;
 if(!Number.isFinite(Number(value.expires_at))){
  let expires=0;try{const part=value.access_token?.split('.')[1];if(part)expires=Number(JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/'))).exp)||0}catch{}
  value.expires_at=expires||(fresh&&Number(value.expires_in)>0?Math.floor(Date.now()/1000)+Number(value.expires_in):0);
 }
 return value;
}
async function readAuthSession(){
 if(window.ConnectNative?.isNative){localStorage.removeItem('connect-session');if(localStorage.getItem('connect-signed-out')==='true')return null;return normaliseAuthSession(await window.ConnectNative.readSession())}
 try{return normaliseAuthSession(JSON.parse(localStorage.getItem('connect-session')))}catch{return null}
}
async function saveAuthSession(value){
 value=normaliseAuthSession(value,true);
 if(window.ConnectNative?.isNative){localStorage.removeItem('connect-session');if(!value)localStorage.setItem('connect-signed-out','true');await window.ConnectNative.writeSession(value);if(value)localStorage.removeItem('connect-signed-out');return}
 if(value)localStorage.setItem('connect-session',JSON.stringify(value));else localStorage.removeItem('connect-session');
}
function authRedirect(){return window.ConnectNative?.isNative?(CONNECT_CONFIG.useUniversalLinks?publicSiteURL()+'/auth-callback':'familyconnect://auth'):location.origin+'/'}

function publicSiteURL(){return window.ConnectNative?.isNative?(CONNECT_CONFIG.siteURL||'https://connect-7t0.pages.dev'):location.origin}
async function saveRecoveryVerifier(value){
 if(window.ConnectNative?.isNative)return window.ConnectNative.writeVerifier(value);
 if(value)sessionStorage.setItem('connect-recovery-verifier',value);else sessionStorage.removeItem('connect-recovery-verifier');
}
async function readRecoveryVerifier(){return window.ConnectNative?.isNative?window.ConnectNative.readVerifier():sessionStorage.getItem('connect-recovery-verifier')}
async function recoveryChallenge(){
 const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
 const verifier=encode(crypto.getRandomValues(new Uint8Array(32)));await saveRecoveryVerifier(verifier);
 return {code_challenge:encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))),code_challenge_method:'s256'};
}
