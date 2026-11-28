// Transport is injected in tests. Hosted delivery requires an HTTP/2-capable Deno runtime.
export function createAPNsSender({env,fetcher,cryptoImpl=crypto,now=()=>Date.now()}){
 let cached=null;
 const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const encode=value=>b64(new TextEncoder().encode(JSON.stringify(value)));
 return async function send(subscription,payload){
  const team=env.get('APNS_TEAM_ID'),keyId=env.get('APNS_KEY_ID'),pem=env.get('APNS_PRIVATE_KEY'),topic=env.get('APNS_TOPIC');
  if(!team||!keyId||!pem||!topic)throw new Error('Apple notifications have not been configured.');
  const timestamp=Math.floor(now()/1000);
  if(!cached||timestamp-cached.issued>3000){
   const raw=Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g,'').replace(/\s/g,'')),c=>c.charCodeAt(0));
   const key=await cryptoImpl.subtle.importKey('pkcs8',raw,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
   const value=encode({alg:'ES256',kid:keyId})+'.'+encode({iss:team,iat:timestamp});
   const signature=await cryptoImpl.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(value));
   cached={issued:timestamp,token:value+'.'+b64(signature)};
  }
  if(!/^[a-fA-F0-9]{64,200}$/.test(subscription.token)||subscription.token.length%2)throw new Error('Invalid Apple device token.');
  const host=subscription.environment==='development'?'api.sandbox.push.apple.com':'api.push.apple.com';
  const response=await fetcher('https://'+host+'/3/device/'+subscription.token,{method:'POST',headers:{authorization:'bearer '+cached.token,'apns-topic':topic,'apns-push-type':'alert','apns-priority':'10','apns-expiration':String(timestamp+86400),'apns-collapse-id':payload.tag.slice(0,64)},body:JSON.stringify({aps:{alert:{title:payload.title,body:payload.body},sound:'default'},url:payload.url})});
  if(!response.ok){const error=new Error('Apple did not accept the notification.');error.statusCode=response.status;throw error}
 };
}
