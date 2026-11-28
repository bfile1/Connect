document.addEventListener('DOMContentLoaded',()=>{
 const config=window.CONNECT_CONFIG||{};
 for(const node of document.querySelectorAll('[data-operator]'))node.textContent=config.operatorName||'Operator details pending review';
 for(const node of document.querySelectorAll('[data-support]')){node.textContent=config.supportEmail||'Support address pending review';if(config.supportEmail)node.href='mailto:'+encodeURIComponent(config.supportEmail)}
 for(const node of document.querySelectorAll('[data-region]'))node.textContent=config.dataRegion||'Region pending operator confirmation';
 for(const node of document.querySelectorAll('[data-retention]'))node.textContent=config.backupRetentionDays?config.backupRetentionDays+' days':'Retention period pending review';
 for(const node of document.querySelectorAll('[data-draft]'))node.hidden=Boolean(config.privacyReviewed);
});
