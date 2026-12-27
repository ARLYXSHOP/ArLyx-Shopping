(() => {
 const $=id=>document.getElementById(id), db=window.supabase.createClient(window.ARLYX_SUPABASE_URL,window.ARLYX_SUPABASE_ANON_KEY);
 let user=null,profile=null;
 const say=(id,msg,type="")=>{const n=$(id);n.textContent=msg;n.className="status "+type};
 const fail=e=>e?.message||"Une erreur est survenue.";
 const ext=f=>(f.name.split(".").pop()||"").toLowerCase();
 const allowedImage=f=>["image/png","image/jpeg","image/webp"].includes(f.type);
 const safeName=f=>f.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").replace(/^-+|-+$/g,"").slice(-100)||"file";
 const path=(f)=>user.id+"/"+crypto.randomUUID()+"-"+safeName(f);
 async function loadProfile(){
   const {data,error}=await db.from("profiles").select("id,display_name,seller_status,bio,contact_email,contact_public").eq("id",user.id).maybeSingle();
   if(error)throw error;profile=data;
   if(!profile){$("sellerStatus").textContent="Profil non créé";$("sellerStatus").className="badge";$("displayName").value=user.email?.split("@")[0]||"";return}
   $("sellerStatus").textContent="Statut vendeur : "+profile.seller_status;$("sellerStatus").className="badge "+profile.seller_status;
   const approvalNotice=$("sellerApprovalNotice");
   if(approvalNotice){
     const messages={
       pending:"Ta demande de compte vendeur est en attente. Tu dois attendre la confirmation de l’administration. La création et l’envoi de produits seront accessibles après approbation.",
       approved:"Ton compte vendeur est approuvé. Tu peux maintenant créer et soumettre des produits. Chaque produit sera ensuite vérifié par l’administration avant publication.",
       rejected:"Ta demande de compte vendeur n’a pas été approuvée. Consulte le message de l’administration ou contacte l’assistance pour connaître la suite."
     };
     approvalNotice.textContent=messages[profile.seller_status]||"Ton statut vendeur est en cours de vérification. Attends la confirmation de l’administration avant de pouvoir soumettre des produits.";
   }
   $("displayName").value=profile.display_name||"";$("bio").value=profile.bio||"";$("contactEmail").value=profile.contact_email||"";$("contactPublic").checked=!!profile.contact_public;
   $("productSection").classList.toggle("hidden",profile.seller_status!=="approved");
 }
 async function loadProducts(){
   const {data,error}=await db.from("marketplace_products").select("id,title,category,subtitle,price_usd,description,features,demo_url,icon_path,preview_paths,zip_path,assets_inventory,license_type,third_party_resources,moderation_status,moderation_note,moderation_reviewed_at,creator_visible,withdrawn_at,archive_check_status,created_at").eq("creator_id",user.id).order("created_at",{ascending:false}).limit(100);
   if(error)throw error;
   const perfIds=["perfProducts","perfPublished","perfPending","perfSales","perfRevenue"];
   try{
     const {data:ledger,error:ledgerError}=await db.from("marketplace_creator_ledger").select("entry_type,amount_usd").eq("creator_id",user.id);
     if(ledgerError)throw ledgerError;
     const entries=ledger||[],sales=entries.filter(x=>x.entry_type==="sale_credit");
     const revenue=sales.reduce((sum,x)=>sum+Number(x.amount_usd||0),0);
     const approved=(data||[]).filter(x=>x.moderation_status==="approved"&&x.creator_visible&&!x.withdrawn_at).length;
     const pending=(data||[]).filter(x=>["pending","changes_requested"].includes(x.moderation_status)).length;
     $( "perfProducts").textContent=String(data?.length||0);
     $("perfPublished").textContent=String(approved);
     $("perfPending").textContent=String(pending);
     $("perfSales").textContent=String(sales.length);
     $("perfRevenue").textContent=revenue.toFixed(2)+" USD";
     $("performanceNote").textContent=sales.length?"Revenus calculés depuis le registre financier sécurisé. Les visites et clics ne sont pas encore suivis.":"Aucune vente confirmée enregistrée. Les paiements de la boutique ne sont pas encore activés.";
   }catch(statsError){
     perfIds.forEach(id=>$(id).textContent=id==="perfProducts"?String(data?.length||0):"—");
     $("performanceNote").textContent="Les statistiques de ventes sont indisponibles pour le moment. Les données non accessibles ne sont pas estimées.";
   }
   const notificationRoot=$("creatorModerationNotifications");
   if(notificationRoot){
     notificationRoot.replaceChildren();
     const decisions=(data||[]).filter(p=>["approved","rejected","changes_requested"].includes(p.moderation_status)&&p.moderation_reviewed_at)
       .sort((a,b)=>new Date(b.moderation_reviewed_at)-new Date(a.moderation_reviewed_at)).slice(0,20);
     if(!decisions.length){
       const empty=document.createElement("p");empty.className="muted";empty.textContent="Aucune décision de modération à afficher pour le moment.";notificationRoot.append(empty);
     }else decisions.forEach(p=>{
       const item=document.createElement("article");item.className="note";item.style.cssText="margin:10px 0;padding:12px";
       const title=document.createElement("strong");
       const labels={approved:"Produit approuvé",rejected:"Produit refusé",changes_requested:"Modifications demandées"};
       title.textContent=labels[p.moderation_status]+" : "+p.title;
       const date=document.createElement("div");date.className="muted";
       const stamp=new Date(p.moderation_reviewed_at);date.textContent=Number.isNaN(stamp.getTime())?"Date indisponible":stamp.toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short"});
       item.append(title,date);
       if(p.moderation_note){const note=document.createElement("p");note.style.margin="8px 0 0";note.textContent=p.moderation_note;item.append(note);}
       notificationRoot.append(item);
     });
   }
   const root=$("myProducts");root.replaceChildren();
   if(!data?.length){root.textContent="Aucun produit soumis pour le moment.";return}
   const toolbar=document.createElement("div");toolbar.className="row my-products-toolbar";
   const search=document.createElement("input");search.type="search";search.placeholder="Rechercher un produit ou une catégorie";search.setAttribute("aria-label","Rechercher dans mes produits");search.style.cssText="flex:1;min-width:180px";
   const filter=document.createElement("select");filter.setAttribute("aria-label","Filtrer mes produits par statut");filter.style.cssText="min-width:165px";
   [["all","Tous les produits"],["pending","En attente"],["approved","Publiés"],["changes_requested","Modifications demandées"],["rejected","Refusés"],["hidden","Masqués"],["withdrawn","Retirés définitivement"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;filter.append(option)});
   const count=document.createElement("span");count.className="muted my-products-count";
   toolbar.append(search,filter,count);root.append(toolbar);
   const list=document.createElement("div");list.className="my-products-list";root.append(list);
   const render=()=>{
     const q=search.value.trim().toLocaleLowerCase();
     const selected=filter.value;
     const visible=(data||[]).filter(p=>{
       const matchesText=(p.title+" "+p.category).toLocaleLowerCase().includes(q);
       const matchesStatus=selected==="all"||
         (selected==="withdrawn"?!!p.withdrawn_at:
          selected==="hidden"?!p.withdrawn_at&&p.moderation_status==="approved"&&!p.creator_visible:
          p.moderation_status===selected);
       return matchesText&&matchesStatus;
     });
     count.textContent=visible.length+" / "+data.length;
     list.replaceChildren();
     if(!visible.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="Aucun produit ne correspond à cette recherche.";list.append(empty);return}
     visible.forEach(p=>{
     const card=document.createElement("article");card.className="my-product-card";
     const title=document.createElement("strong");title.textContent=p.title;
     const meta=document.createElement("div");meta.className="muted";
     meta.textContent=p.category+" · "+Number(p.price_usd).toFixed(2)+" USD · "+p.moderation_status+" · "+(p.creator_visible?"Visible":"Masqué")+(p.withdrawn_at?" · Retiré définitivement":"");
     card.append(title,meta);
     const archive=document.createElement("div");archive.className="muted";archive.textContent="Contrôle ZIP : "+(p.archive_check_status||"en attente");card.append(archive);
     if(p.moderation_note){const note=document.createElement("div");note.className="muted";note.textContent="Note : "+p.moderation_note;card.append(note)}
     const actions=document.createElement("div");actions.className="row my-product-actions";
     if(!p.withdrawn_at){
       const edit=document.createElement("button");edit.type="button";edit.className="soft";edit.textContent="Modifier";edit.onclick=()=>showProductEditor(p,card);actions.append(edit);
       const visibility=document.createElement("button");visibility.type="button";visibility.className="soft";visibility.textContent=p.creator_visible?"Masquer":"Rendre visible";
       visibility.disabled=p.moderation_status!=="approved"&&!p.creator_visible;
       visibility.onclick=async()=>{visibility.disabled=true;try{const {error}=await db.from("marketplace_products").update({creator_visible:!p.creator_visible}).eq("id",p.id).eq("creator_id",user.id);if(error)throw error;await loadProducts()}catch(e){say("productStatus",fail(e),"error");visibility.disabled=false}};
       actions.append(visibility);
       const withdraw=document.createElement("button");withdraw.type="button";withdraw.className="danger";withdraw.textContent="Retirer définitivement";
       withdraw.onclick=async()=>{if(!confirm("Retirer définitivement ce produit ? Il ne pourra pas être republié par ton compte. Les droits de téléchargement des acheteurs existants seront conservés."))return;withdraw.disabled=true;try{const {error}=await db.from("marketplace_products").update({withdrawn_at:new Date().toISOString(),creator_visible:false}).eq("id",p.id).eq("creator_id",user.id);if(error)throw error;await loadProducts();say("productStatus","Produit retiré définitivement. Les fichiers historiques sont conservés pour les acheteurs existants.","ok")}catch(e){say("productStatus",fail(e),"error");withdraw.disabled=false}};
       actions.append(withdraw);
     }
     card.append(actions);list.append(card);
     });
   };
   search.addEventListener("input",render);filter.addEventListener("change",render);render();
 }

 function addEditorField(form,labelText,key,value,type="text"){
   const wrap=document.createElement("div");wrap.className="field";
   const label=document.createElement("label");label.textContent=labelText;
   let input;
   if(type==="textarea"){input=document.createElement("textarea");input.value=value||""}
   else {input=document.createElement("input");input.type=type;input.value=value??""}
   input.name=key;input.required=["title","category","description","assets_inventory","third_party_resources","price_usd","license_type"].includes(key);
   if(key==="price_usd"){input.min="0";input.max="1000000";input.step="0.01"}
   if(key==="title")input.maxLength=120;if(key==="category")input.maxLength=80;
   if(key==="subtitle")input.maxLength=180;if(key==="description")input.maxLength=10000;
   label.append(input);wrap.append(label);form.append(wrap);return input;
 }
 function addEditorFile(form,labelText,key,multiple=false,accept=""){
   const wrap=document.createElement("div");wrap.className="field";
   const label=document.createElement("label");label.textContent=labelText;
   const input=document.createElement("input");input.type="file";input.name=key;input.multiple=multiple;input.accept=accept;
   label.append(input);wrap.append(label);form.append(wrap);return input;
 }
 function showProductEditor(p,card){
   const existing=card.querySelector(".product-editor");if(existing){existing.remove();return}
   const form=document.createElement("form");form.className="product-editor";form.style.cssText="margin-top:14px;padding:14px;background:#f4f7fc;border-radius:12px";
   const heading=document.createElement("h3");heading.textContent="Modifier le produit";form.append(heading);
   addEditorField(form,"Titre","title",p.title);
   addEditorField(form,"Catégorie","category",p.category);
   addEditorField(form,"Sous-titre","subtitle",p.subtitle);
   addEditorField(form,"Prix USD","price_usd",p.price_usd,"number");
   addEditorField(form,"Description","description",p.description,"textarea");
   addEditorField(form,"Fonctionnalités","features",p.features,"textarea");
   addEditorField(form,"Lien de démonstration","demo_url",p.demo_url,"url");
   addEditorField(form,"Contenu du ZIP","assets_inventory",p.assets_inventory,"textarea");
   addEditorField(form,"Ressources tierces / crédits","third_party_resources",p.third_party_resources,"textarea");
   const licenseWrap=document.createElement("div");licenseWrap.className="field";const licenseLabel=document.createElement("label");licenseLabel.textContent="Licence";
   const license=document.createElement("select");license.name="license_type";license.required=true;
   [["personal","Usage personnel"],["commercial","Usage commercial"],["extended","Licence étendue"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;license.append(o)});
   license.value=p.license_type||"personal";licenseLabel.append(license);licenseWrap.append(licenseLabel);form.append(licenseWrap);
   const zip=addEditorFile(form,"Remplacer l'archive ZIP (facultatif, 100 Mo max.)","zip",false,".zip,application/zip");
   const icon=addEditorFile(form,"Remplacer l'icône (facultatif)","icon",false,"image/png,image/jpeg,image/webp");
   const previews=addEditorFile(form,"Remplacer les images de présentation (facultatif, 1 à 3)","previews",true,"image/png,image/jpeg,image/webp");
   const help=document.createElement("p");help.className="muted";help.textContent="Toute modification repasse en modération et déclenche un nouveau contrôle ZIP. Les anciennes archives sont conservées pour protéger les téléchargements déjà achetés.";form.append(help);
   const actions=document.createElement("div");actions.className="row";
   const save=document.createElement("button");save.type="submit";save.className="primary";save.textContent="Enregistrer et contrôler";
   const cancel=document.createElement("button");cancel.type="button";cancel.className="soft";cancel.textContent="Annuler";cancel.onclick=()=>form.remove();
   actions.append(save,cancel);form.append(actions);
   form.addEventListener("submit",async e=>{
     e.preventDefault();if(p.withdrawn_at){say("productStatus","Ce produit a été retiré définitivement.","error");return}
     const z=zip.files[0],ic=icon.files[0],pr=[...previews.files];
     if(z&&(ext(z)!=="zip"||z.size>100*1024*1024)){say("productStatus","Archive ZIP invalide ou supérieure à 100 Mo.","error");return}
     if(ic&&(!allowedImage(ic)||ic.size>5*1024*1024)){say("productStatus","Icône invalide ou supérieure à 5 Mo.","error");return}
     if(pr.length>0&&(pr.length>3||pr.some(x=>!allowedImage(x)||x.size>5*1024*1024))){say("productStatus","Choisis de 1 à 3 images valides de 5 Mo maximum chacune.","error");return}
     save.disabled=true;say("productStatus","Enregistrement des modifications…");
     const uploaded=[];
     try{
       const upload=async(bucket,file)=>{const objectPath=path(file);const {error}=await db.storage.from(bucket).upload(objectPath,file,{contentType:file.type||"application/octet-stream",upsert:false});if(error)throw error;uploaded.push({bucket,path:objectPath});return objectPath};
       const patch={
         title:form.elements.title.value.trim(),category:form.elements.category.value.trim(),subtitle:form.elements.subtitle.value.trim(),
         price_usd:Number(form.elements.price_usd.value),description:form.elements.description.value.trim(),features:form.elements.features.value.trim(),
         demo_url:form.elements.demo_url.value.trim(),assets_inventory:form.elements.assets_inventory.value.trim(),
         third_party_resources:form.elements.third_party_resources.value.trim(),license_type:license.value
       };
       if(!patch.title||!patch.category||!patch.description||!patch.assets_inventory||!patch.third_party_resources||!Number.isFinite(patch.price_usd)||patch.price_usd<0)throw new Error("Vérifie les champs obligatoires.");
       if(z)patch.zip_path=await upload("marketplace-private",z);
       if(ic)patch.icon_path=await upload("marketplace-assets",ic);
       if(pr.length){const paths=[];for(const file of pr)paths.push(await upload("marketplace-assets",file));patch.preview_paths=paths}
       const {error}=await db.from("marketplace_products").update(patch).eq("id",p.id).eq("creator_id",user.id).select("id").single();if(error)throw error;
       form.remove();await loadProducts();
       const {data:screening,error:screenError}=await db.functions.invoke("screen-product-archive",{body:{product_id:p.id}});
       if(screenError)throw new Error("Modifications enregistrées, mais contrôle ZIP impossible. Le produit reste en attente de modération. "+fail(screenError));
       if(screening?.archive_check_status==="passed")say("productStatus","Modifications enregistrées. Contrôle structurel réussi ; antivirus non effectué. Le produit attend une nouvelle modération.","ok");
       else say("productStatus","Modifications enregistrées, mais l'archive a échoué au contrôle ZIP. Produit bloqué en attente de vérification.","error");
       await loadProducts();
     }catch(err){if(!form.isConnected){/* DB may already be updated; retain uploaded files. */}else await Promise.all(uploaded.map(f=>db.storage.from(f.bucket).remove([f.path])));say("productStatus",fail(err),"error");save.disabled=false}
   });
   card.append(form);
 }

 async function loadFinances(){
   const root=$("creatorFinanceHistory"), withdrawals=$("creatorWithdrawals");
   root.textContent="Chargement des mouvements…";withdrawals.textContent="Chargement des retraits…";
   try{
     const [settings,ledger,requests]=await Promise.all([
       db.from("marketplace_financial_settings").select("commission_rate,currency").eq("id",1).maybeSingle(),
       db.from("marketplace_creator_ledger").select("entry_type,amount_usd,commission_rate,description,created_at").eq("creator_id",user.id).order("created_at",{ascending:false}).limit(100),
       db.from("marketplace_withdrawal_requests").select("amount_usd,payout_method,status,creator_note,admin_note,requested_at,reviewed_at,paid_at,payment_reference").eq("creator_id",user.id).order("requested_at",{ascending:false}).limit(50)
     ]);
     if(settings.error)throw settings.error;if(ledger.error)throw ledger.error;if(requests.error)throw requests.error;
     const rate=Number(settings.data?.commission_rate??8),currency=settings.data?.currency||"USD";
     $("creatorCommission").textContent=rate.toFixed(2)+" %";
     $("creatorShare").textContent=(100-rate).toFixed(2)+" %";
     const formatDate=value=>{if(!value)return "—";const date=new Date(value);return Number.isNaN(date.getTime())?"—":date.toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short"})};
     const entryLabels={sale_credit:"Vente confirmée",sale_refund:"Remboursement",withdrawal:"Retrait",withdrawal_paid:"Retrait payé",adjustment:"Ajustement",commission:"Commission"};
     root.replaceChildren();
     if(!ledger.data?.length){const empty=document.createElement("p");empty.className="muted finance-empty";empty.textContent="Aucun mouvement financier enregistré pour le moment. Les mouvements apparaîtront ici lorsqu'ils seront réellement inscrits dans le registre.";root.append(empty);}
     else ledger.data.forEach(item=>{
       const row=document.createElement("article");row.className="finance-row";
       const info=document.createElement("div"),title=document.createElement("strong"),desc=document.createElement("div"),date=document.createElement("div");
       title.textContent=item.description||entryLabels[item.entry_type]||item.entry_type||"Mouvement";
       desc.className="muted";desc.textContent=(entryLabels[item.entry_type]||item.entry_type||"Mouvement")+(item.commission_rate!=null?" · Commission appliquée : "+Number(item.commission_rate).toFixed(2)+" %":"");
       date.className="muted";date.textContent="Enregistré le "+formatDate(item.created_at);
       const amount=document.createElement("strong");amount.className="finance-amount";amount.textContent=Number(item.amount_usd||0).toFixed(2)+" "+currency;
       info.append(title,desc,date);row.append(info,amount);root.append(row);
     });
     withdrawals.replaceChildren();
     const withdrawalLabels={pending:"En attente",approved:"Approuvée",rejected:"Refusée",processing:"En cours de traitement",paid:"Payée",cancelled:"Annulée"};
     if(!requests.data?.length){const empty=document.createElement("p");empty.className="muted finance-empty";empty.textContent="Aucune demande de retrait enregistrée.";withdrawals.append(empty);}
     else requests.data.forEach(item=>{
       const row=document.createElement("article");row.className="withdrawal-row";
       const head=document.createElement("div");head.className="withdrawal-head";
       const title=document.createElement("strong");title.textContent=Number(item.amount_usd||0).toFixed(2)+" "+currency;
       const badge=document.createElement("span");badge.className="finance-status";badge.textContent=withdrawalLabels[item.status]||item.status||"Statut inconnu";
       head.append(title,badge);row.append(head);
       const meta=document.createElement("div");meta.className="muted";meta.textContent="Méthode : "+(item.payout_method||"Non précisée")+" · Demande : "+formatDate(item.requested_at);row.append(meta);
       if(item.reviewed_at){const reviewed=document.createElement("div");reviewed.className="muted";reviewed.textContent="Examinée le : "+formatDate(item.reviewed_at);row.append(reviewed)}
       if(item.paid_at){const paid=document.createElement("div");paid.className="muted";paid.textContent="Paiement enregistré le : "+formatDate(item.paid_at);row.append(paid)}
       if(item.creator_note){const note=document.createElement("div");note.className="muted finance-note";note.textContent="Ton message : "+item.creator_note;row.append(note)}
       if(item.admin_note){const note=document.createElement("div");note.className="muted finance-note";note.textContent="Note de l'administration : "+item.admin_note;row.append(note)}
       if(item.payment_reference){const ref=document.createElement("div");ref.className="muted";ref.textContent="Référence de paiement : "+item.payment_reference;row.append(ref)}
       withdrawals.append(row);
     });
   }catch(e){root.textContent="Impossible de charger les finances : "+fail(e);withdrawals.textContent="Historique des retraits indisponible."}
 }

 async function open(session){
   user=session.user;$("authPanel").classList.add("hidden");$("app").classList.remove("hidden");$("signedEmail").textContent=user.email||"";
   try{await loadProfile();await loadProducts();await loadFinances()}catch(e){say("profileStatus",fail(e),"error")}
 }
 $("forgotPasswordForm").addEventListener("submit",async e=>{e.preventDefault();const email=$("recoveryEmail").value.trim();$("sendRecoveryBtn").disabled=true;say("recoveryStatus","Envoi de la demande…");try{const redirectTo=new URL("./reset-password.html",window.location.href).toString();const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo});if(error)throw error;say("recoveryStatus","Si un compte correspond à cette adresse, un e-mail de récupération va être envoyé. Vérifie aussi les courriers indésirables.","ok")}catch(err){say("recoveryStatus","Impossible d'envoyer la demande : "+fail(err),"error")}finally{$("sendRecoveryBtn").disabled=false}});
 $("authForm").addEventListener("submit",async e=>{e.preventDefault();$("loginBtn").disabled=true;say("authStatus","Connexion…");try{const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)throw error;await open(data.session)}catch(e){say("authStatus",fail(e),"error")}finally{$("loginBtn").disabled=false}});
 $("logout").onclick=async()=>{await db.auth.signOut();user=null;$("app").classList.add("hidden");$("authPanel").classList.remove("hidden")};
 $("profileForm").addEventListener("submit",async e=>{e.preventDefault();$("saveProfile").disabled=true;say("profileStatus","Enregistrement…");try{
   const payload={id:user.id,display_name:$("displayName").value.trim(),bio:$("bio").value.trim(),contact_email:$("contactEmail").value.trim(),contact_public:$("contactPublic").checked};
   if(!payload.display_name)throw new Error("Le nom public est obligatoire.");
   const {error}=await db.from("profiles").upsert(payload,{onConflict:"id"});if(error)throw error;
   await loadProfile();say("profileStatus",profile?"Profil enregistré.":"Profil enregistré.","ok");
 }catch(e){say("profileStatus",fail(e),"error")}finally{$("saveProfile").disabled=false}});
 $("productForm").addEventListener("submit",async e=>{e.preventDefault();if(!profile||profile.seller_status!=="approved"){say("productStatus","Ton profil vendeur doit être approuvé avant de soumettre un produit.","error");return}
 const zip=$("zip").files[0],icon=$("icon").files[0],previews=[...$("previews").files];
 if(!zip||ext(zip)!=="zip"||zip.size>100*1024*1024){say("productStatus","Choisis une archive ZIP valide de 100 Mo maximum.","error");return}
 if(!icon||!allowedImage(icon)||icon.size>5*1024*1024){say("productStatus","L'icône doit être PNG, JPEG ou WebP et ne pas dépasser 5 Mo.","error");return}
 if(previews.length<1||previews.length>3||previews.some(f=>!allowedImage(f)||f.size>5*1024*1024)){say("productStatus","Choisis de 1 à 3 images PNG, JPEG ou WebP de 5 Mo maximum chacune.","error");return}
 const title=$("title").value.trim(),category=$("category").value.trim(),description=$("description").value.trim(),inventory=$("inventory").value.trim(),third=$("thirdParty").value.trim(),price=Number($("price").value);
 if(!title||!category||!description||!inventory||!third||!Number.isFinite(price)||price<0){say("productStatus","Vérifie les champs obligatoires et le prix.","error");return}
 $("submitProduct").disabled=true;say("productStatus","Envoi sécurisé des fichiers…");
 const uploaded=[];let createdProduct=null;
 try{
   const upload=async(bucket,file)=>{const objectPath=path(file);const {error}=await db.storage.from(bucket).upload(objectPath,file,{contentType:file.type||"application/zip",upsert:false});if(error)throw error;uploaded.push({bucket,path:objectPath});return objectPath};
   const zipPath=await upload("marketplace-private",zip);
   const iconPath=await upload("marketplace-assets",icon);
   const previewPaths=[];for(const f of previews)previewPaths.push(await upload("marketplace-assets",f));
   const row={creator_id:user.id,title,category,subtitle:$("subtitle").value.trim(),price_usd:price,description,features:$("features").value.trim(),demo_url:$("demo").value.trim(),icon_path:iconPath,preview_paths:previewPaths,zip_path:zipPath,assets_inventory:inventory,license_type:$("license").value,third_party_resources:third,moderation_status:"pending"};
   const {data:insertedProduct,error}=await db.from("marketplace_products").insert(row).select("id").single();if(error)throw error;createdProduct=insertedProduct;
   const {data:screening,error:screenError}=await db.functions.invoke("screen-product-archive",{body:{product_id:createdProduct.id}});
   if(screenError)throw new Error("Produit enregistré, mais le contrôle ZIP n'a pas pu se terminer. Il reste en attente de modération. "+fail(screenError));
   $("productForm").reset();try{localStorage.removeItem("arlyx_creator_product_draft_"+user.id)}catch(_){}await loadProducts();
   if(screening?.archive_check_status==="passed")say("productStatus","Produit envoyé. Contrôle structurel ZIP réussi ; contrôle antivirus non effectué. En attente de modération.","ok");
   else say("productStatus","Produit enregistré, mais l'archive a échoué au contrôle structurel. Il reste bloqué en attente de vérification.","error");
 }catch(e){
   if(!createdProduct)await Promise.all(uploaded.map(f=>db.storage.from(f.bucket).remove([f.path])));
   say("productStatus",fail(e),"error");
 }finally{$("submitProduct").disabled=false}
 });
 db.auth.getSession().then(({data})=>{if(data.session)open(data.session)});
 db.auth.onAuthStateChange((_event,session)=>{if(!session&&user){user=null;$("app").classList.add("hidden");$("authPanel").classList.remove("hidden")}});
})();