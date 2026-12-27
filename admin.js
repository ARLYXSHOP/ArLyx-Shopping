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
     const actions=el("div","actions");
     if(p.moderation_status!=="approved"){const b=el("button","approve","✓ Approuver");b.onclick=()=>moderate(p,"approved",b);actions.append(b)}
     if(p.moderation_status!=="rejected"){const b=el("button","reject","Refuser");b.onclick=()=>moderate(p,"rejected",b);actions.append(b)}
     if(p.moderation_status!=="changes_requested"){const b=el("button","soft","Demander des modifications");b.onclick=()=>moderate(p,"changes_requested",b);actions.append(b)}
     card.append(actions);$("content").append(card);
   });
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
   const {data,error}=await db.from("marketplace_products").select("id,creator_id,title,category,price_usd,description,moderation_status,moderation_note,moderation_reviewed_at,moderation_reviewed_by,archive_check_status,created_at").order("created_at",{ascending:false}).limit(500);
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
 async function load(){
   msg("status","Chargement des données…");
   await Promise.all([loadProducts(),loadCustomers(),loadOrders()]);
   await refreshStats();
   ({products:renderProducts,customers:renderCustomers,sellers:renderSellerApplications,orders:renderOrders}[view])();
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
 $("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(!b)return;view=b.dataset.view;document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===b));({products:renderProducts,customers:renderCustomers,sellers:renderSellerApplications,orders:renderOrders}[view])();$("sectionTitle").textContent=({products:"Modération des produits",customers:"Utilisateurs",sellers:"Demandes créateurs",orders:"Ventes & commandes"})[view]});
 db.auth.getSession().then(({data})=>{if(data.session)openDashboard(data.session)});
 db.auth.onAuthStateChange((_event,session)=>{if(!session){sessionUser=null;$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden")}});
})();