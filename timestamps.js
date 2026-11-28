function timestampMarkup(created,updated,{date,label='Added'}={}){
 const time=value=>{
  if(!value)return null;const parsed=new Date(value);if(!Number.isFinite(parsed.getTime()))return null;
  const text=new Intl.DateTimeFormat('en-AU',{dateStyle:'medium',timeStyle:'short'}).format(parsed);
  return `<time datetime="${esc(parsed.toISOString())}" title="Shown in your device’s local time">${esc(text)}</time>`;
 };
 const original=time(created),changed=time(updated);
 let text=original?label+' '+original:date?esc(formatHistoryDay(date))+' · time not recorded':'Original time not recorded';
 if(changed&&(!original||new Date(updated).getTime()!==new Date(created).getTime()))text+=' · Updated '+changed;
 return `<small class="timestamp">${text}</small>`;
}
function loveLog(idea){return idea.votes.length?`<details class="love-log"><summary>Who loved this?</summary><ul>${idea.votes.map(person=>{const vote=idea.voteDetails?.find(v=>v.person===person);return `<li><span>${esc(people[person].emoji)} ${esc(people[person].name)}</span>${timestampMarkup(vote?.created_at,null,{label:'Loved'})}</li>`}).join('')}</ul></details>`:''}
