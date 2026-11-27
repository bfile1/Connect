const themes={sage:'Soft sage',lavender:'Lavender',ocean:'Ocean mist',peach:'Peach glow'};
function applyTheme(theme){if(!themes[theme])theme='sage';document.documentElement.dataset.theme=theme;try{localStorage.setItem('connect-theme',theme)}catch{}const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content={sage:'#395d47',lavender:'#69547f',ocean:'#376877',peach:'#8b5747'}[theme]}
try{applyTheme(localStorage.getItem('connect-theme')||'sage')}catch{applyTheme('sage')}
document.addEventListener('DOMContentLoaded',()=>{
 document.querySelector('#appearance').onclick=()=>{document.querySelector('#themepicker').innerHTML=Object.entries(themes).map(([key,label])=>`<button class="theme-choice ${key===document.documentElement.dataset.theme?'selected':''}" data-theme-choice="${key}" aria-pressed="${key===document.documentElement.dataset.theme}"><span class="theme-swatch ${key}"></span>${label}</button>`).join('');document.querySelector('#appearancesettings').showModal();document.querySelectorAll('[data-theme-choice]').forEach(b=>b.onclick=()=>{applyTheme(b.dataset.themeChoice);document.querySelectorAll('[data-theme-choice]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))})})};
 document.querySelector('#closeappearance').onclick=()=>document.querySelector('#appearancesettings').close();
 document.querySelector('#editprofile').onclick=openProfile;document.querySelector('#closeprofile').onclick=()=>document.querySelector('#profilesettings').close();
});
