(() => {
  const $=id=>document.getElementById(id);
  const client=window.supabase.createClient(window.ARLYX_SUPABASE_URL,window.ARLYX_SUPABASE_ANON_KEY);
  let reviews=[],reports=[],filter="pending";
  const setStatus=(id,message,error=false)=>{const n=$(id);n.textContent=message;n.style.color=error?"#b42318":""};
  const date=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?"":d.toLocaleString("fr-FR")};
  const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  function adminMessage(error){return error?.message||"Une erreur est survenue."}
  async function checkAdmin(session){
    if(!session?.user)return false;
    const {data,error}=await client.from("review_admins").select("user_id").eq("user_id",session.user.id).maybeSingle();
    if(error)throw error;
    return Boolean(data);
  }
  function render(){
    $("pendingCount").textContent=reviews.filter(r=>r.status==="pending").length;
    $("approvedCount").textContent=reviews.filter(r=>r.status==="approved").length;
    $("rejectedCount").textContent=reviews.filter(r=>r.status==="rejected").length;
    $("reportCount").textContent=reports.length;
    const root=$("reviewList");root.replaceChildren();
    let rows=reviews.filter(r=>filter==="all"||r.status===filter||(filter==="reported"&&reports.some(x=>x.review_id===r.id)));
    if(filter==="reported")rows.sort((a,b)=>Number(reports.some(x=>x.review_id===b.id))-Number(reports.some(x=>x.review_id===a.id)));
    if(!rows.length){root.append(node("div","empty","Aucun avis dans cette rubrique."));return}
    rows.forEach(r=>{
      const card=node("article","review-card"),top=node("div","card-top"),left=node("div");
      const product=node("div","meta","Produit : "+r.product_id+" · "+(r.reviewer_name||"Client")+" · "+date(r.created_at));
      const title=node("div","title",r.title||"(Sans titre)");
      const rating=node("div","stars","★".repeat(Number(r.rating)||0)+"☆".repeat(5-(Number(r.rating)||0)));
      left.append(product,title,rating);
      const badge=node("span","badge "+r.status,r.status==="pending"?"En attente":r.status==="approved"?"Approuvé":"Refusé");
      top.append(left,badge);
      const body=node("p","review-body",r.body||"");
      card.append(top,body);
      const rowReports=reports.filter(x=>x.review_id===r.id);
      if(rowReports.length){
        const section=node("div","reports"),heading=node("h4","","Signalements ("+rowReports.length+")");section.append(heading);
        rowReports.forEach(x=>{
          const item=node("div","report"),reasonNames={spam:"Spam",offensive:"Contenu offensant",irrelevant:"Hors sujet",fake:"Faux avis",other:"Autre"};
          item.append(node("strong","",reasonNames[x.reason]||x.reason),document.createTextNode(" — "+(x.details||"Aucun détail")));
          item.append(node("small","",date(x.created_at)+" · ID du signalement : "+x.id));
          section.append(item);
        });
        card.append(section);
      }
      const actions=node("div","actions");
      if(r.status!=="approved"){const approve=node("button","success","✓ Approuver");approve.addEventListener("click",()=>changeStatus(r.id,"approved",approve));actions.append(approve)}
      if(r.status!=="rejected"){const reject=node("button","danger","Refuser");reject.addEventListener("click",()=>changeStatus(r.id,"rejected",reject));actions.append(reject)}
      const remove=node("button","secondary","Supprimer");remove.addEventListener("click",()=>removeReview(r.id,remove));actions.append(remove);
      card.append(actions);root.append(card);
    });
  }
  async function load(){
    setStatus("adminStatus","Chargement des avis et signalements…");
    const [a,b]=await Promise.all([
      client.from("product_reviews").select("id,product_id,reviewer_name,rating,title,body,status,created_at").order("created_at",{ascending:false}).limit(300),
      client.from("product_review_reports").select("id,review_id,reason,details,created_at").order("created_at",{ascending:false}).limit(500)
    ]);
    if(a.error)throw a.error;if(b.error)throw b.error;
    reviews=a.data||[];reports=b.data||[];render();setStatus("adminStatus","Données actualisées · "+date(new Date().toISOString()));
  }
  async function changeStatus(id,status,button){
    if(!confirm(status==="approved"?"Publier cet avis ?":"Refuser cet avis ?"))return;
    button.disabled=true;
    const {data,error}=await client.from("product_reviews").update({status}).eq("id",id).select("id").maybeSingle();
    button.disabled=false;
    if(error||!data){setStatus("adminStatus",adminMessage(error)||"Modification non autorisée.",true);return}
    await load();
  }
  async function removeReview(id,button){
    if(!confirm("Supprimer définitivement cet avis et ses signalements ?"))return;
    button.disabled=true;
    const {data,error}=await client.from("product_reviews").delete().eq("id",id).select("id").maybeSingle();
    button.disabled=false;
    if(error||!data){setStatus("adminStatus",adminMessage(error)||"Suppression non autorisée.",true);return}
    await load();
  }
  async function showDashboard(session){
    const ok=await checkAdmin(session);
    if(!ok){await client.auth.signOut();$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden");setStatus("loginStatus","Ce compte n'est pas autorisé à administrer les avis.",true);return}
    $("loginPanel").classList.add("hidden");$("dashboard").classList.remove("hidden");await load();
  }
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();$("loginButton").disabled=true;setStatus("loginStatus","Connexion…");
    try{
      const {data,error}=await client.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
      if(error)throw error;await showDashboard(data.session);
    }catch(error){setStatus("loginStatus",adminMessage(error),true)}
    finally{$("loginButton").disabled=false}
  });
  $("logoutButton").addEventListener("click",async()=>{await client.auth.signOut();$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden");setStatus("loginStatus","Déconnecté.")});
  $("refreshButton").addEventListener("click",()=>load().catch(e=>setStatus("adminStatus",adminMessage(e),true)));
  $("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;filter=b.dataset.filter;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));render()});
  client.auth.getSession().then(({data})=>{if(data.session)showDashboard(data.session).catch(e=>setStatus("loginStatus",adminMessage(e),true))});
  client.auth.onAuthStateChange((_event,session)=>{if(!session){$("dashboard").classList.add("hidden");$("loginPanel").classList.remove("hidden")}});
})();