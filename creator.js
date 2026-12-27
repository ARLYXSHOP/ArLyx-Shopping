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
   $("displayName").value=profile.display_name||"";$("bio").value=profile.bio||"";$("contactEmail").value=profile.contact_email||"";$("contactPublic").checked=!!profile.contact_public;
   $("productSection").classList.toggle("hidden",profile.seller_status!=="approved");
 }
 async function loadProducts(){
   const {data,error}=await db.from("marketplace_products").select("id,title,category,price_usd,moderation_status,created_at,moderation_note").eq("creator_id",user.id).order("created_at",{ascending:false}).limit(100);
   if(error)throw error;const root=$("myProducts");root.replaceChildren();
   if(!data?.length){root.textContent="Aucun produit soumis pour le moment.";return}
   data.forEach(p=>{const card=document.createElement("div");card.style.cssText="border-top:1px solid #e5ebf3;padding:12px 0";
     const title=document.createElement("strong");title.textContent=p.title;const meta=document.createElement("div");meta.className="muted";meta.textContent=p.category+" · "+Number(p.price_usd).toFixed(2)+" USD · "+p.moderation_status;
     card.append(title,meta);if(p.moderation_note){const note=document.createElement("div");note.className="muted";note.textContent="Note : "+p.moderation_note;card.append(note)}root.append(card)});
 }
 async function open(session){
   user=session.user;$("authPanel").classList.add("hidden");$("app").classList.remove("hidden");$("signedEmail").textContent=user.email||"";
   try{await loadProfile();await loadProducts()}catch(e){say("profileStatus",fail(e),"error")}
 }
 $("authForm").addEventListener("submit",async e=>{e.preventDefault();$("loginBtn").disabled=true;say("authStatus","Connexion…");try{const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)throw error;await open(data.session)}catch(e){say("authStatus",fail(e),"error")}finally{$("loginBtn").disabled=false}});
 $("signupBtn").onclick=async()=>{say("authStatus","Création du compte…");$("signupBtn").disabled=true;try{const {data,error}=await db.auth.signUp({email:$("email").value.trim(),password:$("password").value});if(error)throw error;if(data.session)await open(data.session);else say("authStatus","Compte créé. Vérifie ton e-mail pour confirmer l'inscription, puis connecte-toi.")}catch(e){say("authStatus",fail(e),"error")}finally{$("signupBtn").disabled=false}};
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
 const uploaded=[];
 try{
   const upload=async(bucket,file)=>{const objectPath=path(file);const {error}=await db.storage.from(bucket).upload(objectPath,file,{contentType:file.type||"application/zip",upsert:false});if(error)throw error;uploaded.push({bucket,path:objectPath});return objectPath};
   const zipPath=await upload("marketplace-private",zip);
   const iconPath=await upload("marketplace-assets",icon);
   const previewPaths=[];for(const f of previews)previewPaths.push(await upload("marketplace-assets",f));
   const row={creator_id:user.id,title,category,subtitle:$("subtitle").value.trim(),price_usd:price,description,features:$("features").value.trim(),demo_url:$("demo").value.trim(),icon_path:iconPath,preview_paths:previewPaths,zip_path:zipPath,assets_inventory:inventory,license_type:$("license").value,third_party_resources:third,moderation_status:"pending"};
   const {error}=await db.from("marketplace_products").insert(row);if(error)throw error;
   $("productForm").reset();await loadProducts();say("productStatus","Produit envoyé en modération. Les fichiers sont stockés dans les espaces sécurisés.","ok");
 }catch(e){
   await Promise.all(uploaded.map(f=>db.storage.from(f.bucket).remove([f.path])));
   say("productStatus",fail(e),"error");
 }finally{$("submitProduct").disabled=false}
 });
 db.auth.getSession().then(({data})=>{if(data.session)open(data.session)});
 db.auth.onAuthStateChange((_event,session)=>{if(!session&&user){user=null;$("app").classList.add("hidden");$("authPanel").classList.remove("hidden")}});
})();