(() => {
 const $=id=>document.getElementById(id), db=window.supabase.createClient(window.ARLYX_SUPABASE_URL,window.ARLYX_SUPABASE_ANON_KEY);
 let view="products",products=[],profiles=[],buyers=[],orders=[],items=[],sessionUser=null;
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const msg=(id,t,bad=false)=>{const n=$(id);n.textContent=t;n.style.color=bad?"#b42318":""};
 const date=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?"—":d.toLocaleString("fr-FR")};
 const money=(v,c="USD")=>new Intl.NumberFormat("fr-FR",{style:"currency",currency:c}).format(Number(v)||0);
 const err=e=>e?.message||"Une erreur est survenue.";
 async function isAdmin(user){
   const {data,error}=await db.from("marketplace_admins").select("user_id").eq("user_id",user.id).maybeSingle();
   if(error)throw error;return !!data;
 }
 function badge(s){const names={pending:"En attente",approved:"Approuvé",rejected:"Refusé",changes_requested:"Modifications demandées",paid:"Payée",cancelled:"Annulée",refunded:"Remboursée",disputed:"Litige"};return el("span","badge "+(s||""),names[s]||s||"—")}
 function reset(){ $("content").replaceChildren() }
 function renderProducts(){
   reset();$("sectionTitle").textContent="Modération des produits";
   if(!products.length){$("content").append(el("div","empty","Aucun produit enregistré."));return}
   products.forEach(p=>{
     const card=el("article","card"),head=el("div","card-head"),left=el("div");
     left.append(el("h3","",p.title||"Produit sans titre"),el("div","meta",(p.category||"Sans catégorie")+" · "+money(p.price_usd)+" · Créateur : "+p.creator_id),el("div","meta","Créé le "+date(p.created_at)+" · Archive : "+(p.archive_check_status||"non vérifiée")));
     head.append(left,badge(p.moderation_status));card.append(head);
     if(p.description)card.append(el("p","desc",p.description));
     if(p.moderation_note)card.append(el("div","meta","Note précédente : "+p.moderation_note));
     if(p.archive_check_report){
       const report=p.archive_check_report;
       const summary=report.reason||((report.entries!==undefined?"Entrées : "+report.entries+" · Taille décompressée : "+Math.round((report.uncompressed_bytes||0)/1024)+" Ko":"Rapport disponible"));
       card.append(el("div","meta","Contrôle ZIP : "+(p.archive_check_status||"non vérifié")+" · "+summary));
       if(Array.isArray(report.executable_candidates)&&report.executable_candidates.length)card.append(el("div","meta","Fichiers exécutables suspects : "+report.executable_candidates.join(", ")));
     }
     const actions=el("div","actions");
     if(p.archive_check_status!=="passed" || !p.archive_sha256 || !p.archive_checked_at){
       const scan=el("button","soft","↻ Relancer le contrôle ZIP");
       scan.onclick=()=>rescreenArchive(p,scan);
       actions.append(scan);
       actions.append(el("span","meta","L'approbation sera disponible après un contrôle ZIP réussi."));
     }
     if(p.moderation_status!=="approved"){
       if(p.archive_check_status==="passed"&&p.archive_sha256&&p.archive_checked_at){const b=el("button","approve","✓ Approuver et publier");b.onclick=()=>moderate(p,"approved",b);actions.append(b)}
     }
     if(p.moderation_status!=="rejected"){const b=el("button","reject","Refuser");b.onclick=()=>moderate(p,"rejected",b);actions.append(b)}
     if(p.moderation_status!=="changes_requested"){const b=el("button","soft","Demander des modifications");b.onclick=()=>moderate(p,"changes_requested",b);actions.append(b)}
     card.append(actions);$("content").append(card);
   });
 }
 async function rescreenArchive(p,b){
   if(!confirm("Relancer le contrôle de sécurité du fichier ZIP de « "+(p.title||"ce produit")+" » ?"))return;
   b.disabled=true;msg("status","Contrôle ZIP en cours…");
   try{
     const {data,error}=await db.functions.invoke("screen-product-archive",{body:{product_id:p.id}});
     if(error)throw error;
     if(data?.archive_check_status==="passed"){
       await loadProducts();await refreshStats();renderProducts();
       msg("status","Contrôle ZIP réussi. Le bouton « Approuver et publier » est maintenant disponible.");
     }else{
       await loadProducts();await refreshStats();renderProducts();
       msg("status","Contrôle ZIP refusé : "+(data?.report?.reason||"le fichier nécessite une vérification."),true);
     }
   }catch(e){
     msg("status","Échec du contrôle ZIP : "+err(e),true);
     b.disabled=false;
   }
 }
 async function moderate(p,status,b){
   const labels={approved:"approuver et publier",rejected:"refuser",changes_requested:"demander des modifications"};
   const note=prompt("Note de modération (facultative) :",p.moderation_note||"");
   if(note===null)return;
   if(!confirm("Confirmer : "+labels[status]+" ce produit ?"))return;
   b.disabled=true;msg("status","Mise à jour du produit…");
   const {data,error}=await db.rpc("admin_moderate_marketplace_product",{p_product_id:p.id,p_status:status,p_note:note});
   b.disabled=false;
   if(error||!data){msg("status",err(error)||"Action non autorisée.",true);return}
   await loadProducts();msg("status","Produit mis à jour.");
 }
 function renderSellerApplications(){
   reset();$("sectionTitle").textContent="Demandes créateurs";
   const pending=profiles.filter(p=>p.seller_status==="pending");
   if(!pending.length){$("content").append(el("div","empty","Aucune demande créateur en attente."));return}
   pending.forEach(p=>{
     const card=el("article","card"),head=el("div","card-head"),left=el("div");
     left.append(el("h3","",p.display_name||"Créateur sans nom"),el("div","meta","Compte : "+p.id),el("div","meta","Demande créée : "+date(p.created_at)));
     if(p.bio)left.append(el("p","desc",p.bio));
     if(p.contact_email)left.append(el("div","meta","Contact : "+p.contact_email));
     head.append(left,badge(p.seller_status));card.append(head);
     const actions=el("div","actions");
     const yes=el("button","approve","✓ Approuver le créateur");
     yes.onclick=()=>reviewSeller(p,"approved",yes);
     const no=el("button","reject","Refuser la demande");
     no.onclick=()=>reviewSeller(p,"rejected",no);
     actions.append(yes,no);card.append(actions);$("content").append(card);
   });
 }
 async function reviewSeller(p,status,b){
   const label=status==="approved"?"approuver":"refuser";
   if(!confirm("Confirmer : "+label+" la demande de "+(p.display_name||"ce créateur")+" ?"))return;
   b.disabled=true;msg("status","Mise à jour du statut vendeur…");
   const {data,error}=await db.rpc("admin_review_seller_application",{p_user_id:p.id,p_status:status});
   b.disabled=false;
   if(error||data!==true){msg("status",err(error)||"Action non autorisée.",true);return}
   await loadCustomers();await refreshStats();renderSellerApplications();msg("status","Demande créateur mise à jour.");
 }
 function renderCustomers(){
   reset();$("sectionTitle").textContent="Utilisateurs";
   const rows=[
     ...profiles.map(p=>({name:p.display_name||"Créateur sans nom",kind:"Créateur",state:p.seller_status||"—",country:"",id:p.id,created:p.created_at})),
     ...buyers.map(p=>({name:p.display_name||"Acheteur sans nom",kind:"Acheteur",state:"Profil acheteur",country:p.country||"",id:p.user_id,created:p.created_at}))
   ].sort((a,b)=>new Date(b.created)-new Date(a.created));
   if(!rows.length){$("content").append(el("div","empty","Aucun profil utilisateur enregistré."));return}
   rows.forEach(p=>{const card=el("article","card"),h=el("div","card-head"),left=el("div");left.append(el("h3","",p.name),el("div","meta",p.kind+" · "+p.id),el("div","meta","Inscription du profil : "+date(p.created)+(p.country?" · "+p.country:"")));h.append(left,badge(p.state));card.append(h);$("content").append(card)});
 }
 function renderOrders(){
   reset();$("sectionTitle").textContent="Ventes & commandes";
   if(!orders.length){$("content").append(el("div","empty","Aucune commande enregistrée pour le moment."));return}
   orders.forEach(o=>{
     const card=el("article","card"),head=el("div","card-head"),left=el("div");
     left.append(el("h3","",o.order_number||o.id),el("div","meta","Client : "+(o.user_id||"Invité")+" · "+date(o.created_at)),el("div","meta","Paiement : "+(o.payment_provider||"non défini")+" · "+(o.paid_at?"Payé le "+date(o.paid_at):"Aucune date de paiement confirmée")));
     head.append(left,badge(o.status));card.append(head);
     const lines=items.filter(i=>i.order_id===o.id);
     lines.forEach(i=>card.append(el("p","desc",(i.product_title||"Produit")+" · "+money(i.unit_price_usd)+" · Licence : "+(i.license_type||"—"))));
     const totals=el("strong","", "Sous-total : "+money(o.subtotal_usd)+" · Frais : "+money(o.fees_usd)+" · Total : "+money(o.total_usd));
     card.append(totals);$("content").append(card);
   });
 }
 async function loadProducts(){
   const {data,error}=await db.from("marketplace_products").select("id,creator_id,title,category,price_usd,description,moderation_status,moderation_note,moderation_reviewed_at,moderation_reviewed_by,archive_check_status,archive_check_report,archive_sha256,archive_checked_at,created_at").order("created_at",{ascending:false}).limit(500);
   if(error)throw error;products=data||[];
 }
 async function loadCustomers(){
   const [a,b]=await Promise.all([
     db.from("profiles").select("id,display_name,seller_status,bio,contact_email,created_at").order("created_at",{ascending:false}).limit(500),
     db.from("buyer_profiles").select("user_id,display_name,country,created_at").order("created_at",{ascending:false}).limit(500)
   ]);
   if(a.error)throw a.error;if(b.error)throw b.error;profiles=a.data||[];buyers=b.data||[];
 }
 async function loadOrders(){
   const {data,error}=await db.from("marketplace_orders").select("id,user_id,order_number,status,currency,subtotal_usd,fees_usd,total_usd,payment_provider,created_at,paid_at").order("created_at",{ascending:false}).limit(500);
   if(error)throw error;orders=data||[];
   if(!orders.length){items=[];return}
   const ids=orders.map(o=>o.id);
   const r=await db.from("marketplace_order_items").select("id,order_id,product_title,unit_price_usd,license_type").in("order_id",ids);
   if(r.error)throw r.error;items=r.data||[];
 }
 async function refreshStats(){
   $("productTotal").textContent=products.length;
   $("pendingTotal").textContent=products.filter(p=>p.moderation_status==="pending").length;
   $("customerTotal").textContent=profiles.length+buyers.length;
   $("orderTotal").textContent=orders.length;
 }


 async function renderTraffic(){
   reset();$("sectionTitle").textContent="Audience du site";
   const wrap=el("div","grid");
   const summary=el("div","stats");
   const addStat=(label,value)=>{const box=el("div","stat");box.append(el("b","",String(value??0)),el("span","",label));summary.append(box)};
   wrap.append(summary);
   const daily=el("article","card");daily.append(el("h3","","Visites des 7 derniers jours"));
   const dailyList=el("div","grid");daily.append(dailyList);wrap.append(daily);
   const sources=el("article","card");sources.append(el("h3","","Origine des visiteurs (30 jours)"));
   const sourceList=el("div","grid");sources.append(sourceList);wrap.append(sources);
   const privacy=el("p","meta","Mesure anonyme : aucun nom, e-mail ni adresse IP n'est enregistré. Un identifiant aléatoire permet d'estimer les visiteurs uniques sur leur navigateur.");
   wrap.append(privacy);$("content").append(wrap);
   msg("status","Chargement des statistiques de fréquentation…");
   const {data,error}=await db.rpc("admin_get_site_traffic");
   if(error)throw error;
   const d=data||{};
   addStat("Visiteurs uniques (total)",d.unique_visitors||0);
   addStat("Pages vues (total)",d.total_pageviews||0);
   addStat("Visiteurs aujourd'hui",d.today_visitors||0);
   addStat("Pages vues aujourd'hui",d.today_pageviews||0);
   addStat("Visiteurs sur 7 jours",d.week_visitors||0);
   addStat("Pages vues sur 7 jours",d.week_pageviews||0);
   const days=Array.isArray(d.daily)?d.daily:[];
   if(!days.length)dailyList.append(el("div","empty","Aucune visite enregistrée pour le moment. Les premières statistiques apparaîtront après les prochaines visites."));
   else days.forEach(x=>{const row=el("div","card-head");row.append(el("strong","",new Date(x.day+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"short",day:"2-digit",month:"short"})),el("span","meta",String(x.visitors)+" visiteurs · "+String(x.visits)+" pages vues"));dailyList.append(row)});
   const src=Array.isArray(d.sources)?d.sources:[];
   if(!src.length)sourceList.append(el("div","empty","Les sources de trafic apparaîtront dès que des visiteurs arriveront depuis d'autres sites."));
   else src.forEach(x=>{const row=el("div","card-head");row.append(el("strong","",x.source),el("span","meta",String(x.visits)+" visites"));sourceList.append(row)});
   msg("status","Statistiques actualisées · "+date(new Date().toISOString()));
 }

 async function renderFinances(){
   reset();$("sectionTitle").textContent="Finances";
   const wrap=el("div","grid");
   const settingsCard=el("article","card");
   settingsCard.append(el("h3","","Paramètres de commission"));
   const settingRow=el("div","actions");
   const rateInput=el("input");rateInput.type="number";rateInput.min="0";rateInput.max="50";rateInput.step="0.25";rateInput.value="8";rateInput.style.maxWidth="140px";
   const saveRate=el("button","primary","Enregistrer le taux");
   settingRow.append(rateInput,el("span","meta","% de chaque vente confirmée"),saveRate);
   settingsCard.append(settingRow,el("p","meta","Le taux s'applique aux prochaines commandes uniquement. Aucun paiement n'est déclenché ici."));
   wrap.append(settingsCard);
   const summary=el("div","stats");
   const addStat=(label,value)=>{const box=el("div","stat");box.append(el("b","",value),el("span","",label));summary.append(box)};
   wrap.append(summary);
   const ledgerCard=el("article","card");ledgerCard.append(el("h3","","Registre financier"));
   const ledgerTable=el("div","grid");ledgerCard.append(ledgerTable);wrap.append(ledgerCard);
   const withdrawCard=el("article","card");withdrawCard.append(el("h3","","Demandes de retrait"));
   const withdrawList=el("div","grid");withdrawCard.append(withdrawList);wrap.append(withdrawCard);
   $("content").append(wrap);
   msg("status","Chargement des données financières…");
   const [sr,lr,wr,or]=await Promise.all([
     db.from("marketplace_financial_settings").select("id,commission_rate,currency,updated_at").eq("id",1).maybeSingle(),
     db.from("marketplace_creator_ledger").select("id,creator_id,order_id,order_item_id,entry_type,amount_usd,commission_rate,description,created_at").order("created_at",{ascending:false}).limit(500),
     db.from("marketplace_withdrawal_requests").select("id,creator_id,amount_usd,payout_method,status,creator_note,admin_note,requested_at,reviewed_at,paid_at,payment_reference").order("requested_at",{ascending:false}).limit(300),
     db.from("marketplace_orders").select("id,status,total_usd,subtotal_usd,paid_at").not("paid_at","is",null).limit(1000)
   ]);
   for(const x of [sr,lr,wr,or])if(x.error)throw x.error;
   const rate=Number(sr.data?.commission_rate??8);rateInput.value=String(rate);
   saveRate.onclick=async()=>{
     const next=Number(rateInput.value);
     if(!Number.isFinite(next)||next<0||next>50){msg("status","Le taux doit être compris entre 0 et 50 %.",true);return}
     if(!confirm("Confirmer le nouveau taux de commission : "+next+" % ?"))return;
     saveRate.disabled=true;
     const {error}=await db.from("marketplace_financial_settings").update({commission_rate:next,updated_at:new Date().toISOString(),updated_by:sessionUser.id}).eq("id",1);
     saveRate.disabled=false;
     if(error){msg("status",err(error),true);return}
     msg("status","Taux de commission enregistré : "+next+" %.");renderFinances().catch(e=>msg("status",err(e),true));
   };
   const ledger=lr.data||[],withdrawals=wr.data||[],paidOrders=or.data||[];
   const platform=ledger.filter(x=>x.entry_type==="platform_commission"||x.entry_type==="commission").reduce((s,x)=>s+Number(x.amount_usd||0),0);
   const creatorNet=ledger.filter(x=>x.entry_type==="creator_earning"||x.entry_type==="sale_credit").reduce((s,x)=>s+Number(x.amount_usd||0),0);
   const pending=withdrawals.filter(x=>x.status==="pending").length;
   addStat("Commandes avec paiement daté",String(paidOrders.length));
   addStat("Ventes confirmées (total)",money(paidOrders.reduce((s,x)=>s+Number(x.total_usd||0),0)));
   addStat("Commissions inscrites au registre",money(platform));
   addStat("Gains créateurs inscrits",money(creatorNet));
   addStat("Retraits en attente",String(pending));
   if(!ledger.length)ledgerTable.append(el("div","empty","Aucune écriture financière. Les écritures apparaîtront après l'intégration sécurisée du paiement."));
   else ledger.forEach(x=>{
     const row=el("div","card"),head=el("div","card-head"),left=el("div");
     left.append(el("strong","",x.description||x.entry_type||"Écriture"),el("div","meta","Créateur : "+x.creator_id),el("div","meta",date(x.created_at)+" · Type : "+x.entry_type+" · Commission : "+(x.commission_rate??"—")+" %"));
     head.append(left,el("strong","",money(x.amount_usd)));row.append(head);ledgerTable.append(row);
   });
   if(!withdrawals.length)withdrawList.append(el("div","empty","Aucune demande de retrait."));
   else withdrawals.forEach(x=>{
     const row=el("div","card"),head=el("div","card-head"),left=el("div");
     left.append(el("strong","",money(x.amount_usd)),el("div","meta","Créateur : "+x.creator_id+" · Méthode : "+(x.payout_method||"non précisée")),el("div","meta","Demandé le "+date(x.requested_at)));
     if(x.creator_note)left.append(el("p","desc",x.creator_note));
     if(x.admin_note)left.append(el("p","meta","Note admin : "+x.admin_note));
     head.append(left,badge(x.status));row.append(head);
     if(x.payment_reference)row.append(el("div","meta","Référence : "+x.payment_reference));
     if(x.paid_at)row.append(el("div","meta","Payé le "+date(x.paid_at)));
     withdrawList.append(row);
   });
   msg("status","Données financières actualisées. Les demandes sont en lecture seule jusqu'à la mise en place du processus de paiement sécurisé.");
 }
 async function load(){
   msg("status","Chargement des données…");
   await Promise.all([loadProducts(),loadCustomers(),loadOrders()]);
   await refreshStats();
   await ({products:renderProducts,customers:renderCustomers,sellers:renderSellerApplications,orders:renderOrders,finances:renderFinances,traffic:renderTraffic}[view])();
   msg("status","Données actualisées · "+date(new Date().toISOString()));
 }
 async function openDashboard(session){
   sessionUser=session.user;
   if(!await isAdmin(session.user)){await db.auth.signOut();$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden");msg("loginStatus","Ce compte n'est pas autorisé à accéder à l'administration générale.",true);return}
   $("loginPanel").classList.add("hidden");$("dashboard").classList.remove("hidden");
   try{await load()}catch(e){msg("status",err(e),true)}
 }
 $("loginForm").addEventListener("submit",async e=>{
   e.preventDefault();$("loginButton").disabled=true;msg("loginStatus","Connexion…");
   try{const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)throw error;await openDashboard(data.session)}
   catch(e){msg("loginStatus",err(e),true)}finally{$("loginButton").disabled=false}
 });
 $("logout").onclick=async()=>{await db.auth.signOut();sessionUser=null;$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden");msg("loginStatus","Déconnecté.")};
 $("refresh").onclick=()=>load().catch(e=>msg("status",err(e),true));
 $("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(!b)return;view=b.dataset.view;document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===b));({products:renderProducts,customers:renderCustomers,sellers:renderSellerApplications,orders:renderOrders,finances:renderFinances,traffic:renderTraffic}[view])().catch(e=>msg("status",err(e),true));$("sectionTitle").textContent=({products:"Modération des produits",customers:"Utilisateurs",sellers:"Demandes créateurs",orders:"Ventes & commandes",finances:"Finances",traffic:"Audience du site"})[view]});
 db.auth.getSession().then(({data})=>{if(data.session)openDashboard(data.session)});
 db.auth.onAuthStateChange((_event,session)=>{if(!session){sessionUser=null;$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden")}});
})();