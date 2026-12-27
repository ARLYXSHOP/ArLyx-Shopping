(()=>{ 
  const config=window.ARLYX_SUPABASE_URL&&window.ARLYX_SUPABASE_ANON_KEY;
  if(!config||!window.supabase||!location.hostname.includes('arlyxshop.github.io'))return;
  try{
    const path=location.pathname+location.search.replace(/([?&])(utm_[^=]+|fbclid|gclid)=[^&]*/gi,'').replace(/[?&]$/,'');
    const visitorKey='arlyx-visitor-id';
    let visitor=localStorage.getItem(visitorKey);
    if(!visitor){visitor=crypto.randomUUID();localStorage.setItem(visitorKey,visitor);}
    const visitKey='arlyx-visit-'+path;
    if(sessionStorage.getItem(visitKey))return;
    sessionStorage.setItem(visitKey,'1');
    const referrer=(()=>{try{return document.referrer?new URL(document.referrer).hostname:''}catch{return ''}})();
    const client=window.supabase.createClient(window.ARLYX_SUPABASE_URL,window.ARLYX_SUPABASE_ANON_KEY);
    client.from('site_visits').insert({event_key:crypto.randomUUID(),visitor_key:visitor,page_path:path.slice(0,300),referrer_host:referrer.slice(0,200)}).then(({error})=>{if(error)console.warn('ARLYX analytics:',error.message)});
  }catch(e){console.warn('ARLYX analytics unavailable',e)}
})();