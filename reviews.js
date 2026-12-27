(() => {
  const configReady = () => Boolean(
    window.ARLYX_SUPABASE_URL &&
    window.ARLYX_SUPABASE_ANON_KEY &&
    window.supabase?.createClient
  );
  let client = null;
  let activeProductId = null;
  let selectedRating = 0;
  let loadSequence = 0;
  let reviewOpenedAt = Date.now();
  const reviewCooldownKey = "arlyx-review-last-submit-v1";
  const $ = id => document.getElementById(id);
  const copy = {
    en:{loading:"Loading reviews…",setup:"Reviews are being set up. Shared ratings will appear once the database is connected.",notConfigured:"Database connection is not configured yet.",loadError:"Could not load reviews. Please try again later.",shared:"Reviews are shared with all visitors.",none:"No reviews yet. Be the first to share your experience.",review:"review",reviews:"reviews",shopper:"Shopper",choose:"Please choose a star rating.",invalid:"Add a title and a comment of at least 10 characters.",sending:"Submitting your review…",duplicate:"You have already reviewed this product from this browser.",submitError:"Your review could not be submitted. Please try again.",thanks:"Thank you! Your review has been published.",stars:"stars",spam:"Review could not be submitted. Please check the form.",wait:"Please take a moment to complete your review before submitting.",cooldown:"Please wait a little before submitting another review.",links:"Please remove links from your review text.",pending:"Thanks. Your review has been sent for moderation and will appear after approval.",report:"Report review",reportReason:"Report reason: 1 spam, 2 offensive, 3 irrelevant, 4 fake, 5 other. Enter a number:",reportDetails:"Optional details (max 500 characters):",reported:"Thank you. The review has been reported.",reportDuplicate:"You have already reported this review from this browser.",reportError:"Could not send the report. Please try again."},
    fr:{loading:"Chargement des avis…",setup:"Les avis sont en préparation. Les notes partagées apparaîtront lorsque la base de données sera connectée.",notConfigured:"La connexion à la base de données n’est pas configurée.",loadError:"Impossible de charger les avis. Réessaie plus tard.",shared:"Les avis sont partagés avec tous les visiteurs.",none:"Aucun avis pour le moment. Sois le premier à partager ton expérience.",review:"avis",reviews:"avis",shopper:"Client",choose:"Choisis une note en étoiles.",invalid:"Ajoute un titre et un commentaire d’au moins 10 caractères.",sending:"Envoi de ton avis…",duplicate:"Tu as déjà évalué ce produit depuis ce navigateur.",submitError:"Ton avis n’a pas pu être envoyé. Réessaie.",thanks:"Merci ! Ton avis a été publié.",stars:"étoiles",spam:"Impossible d’envoyer cet avis. Vérifie le formulaire.",wait:"Prends un instant pour rédiger ton avis avant de l’envoyer.",cooldown:"Attends un peu avant d’envoyer un autre avis.",links:"Retire les liens du texte de ton avis.",pending:"Merci. Ton avis a été envoyé pour modération et sera visible après approbation.",report:"Signaler cet avis",reportReason:"Motif : 1 spam, 2 contenu offensant, 3 hors sujet, 4 faux avis, 5 autre. Saisis un numéro :",reportDetails:"Précisions facultatives (500 caractères max.) :",reported:"Merci. Cet avis a été signalé.",reportDuplicate:"Tu as déjà signalé cet avis depuis ce navigateur.",reportError:"Impossible d’envoyer le signalement. Réessaie."},
    es:{loading:"Cargando reseñas…",setup:"Las reseñas están en preparación. Las valoraciones compartidas aparecerán cuando se conecte la base de datos.",notConfigured:"La conexión con la base de datos aún no está configurada.",loadError:"No se pudieron cargar las reseñas. Inténtalo más tarde.",shared:"Las reseñas se comparten con todos los visitantes.",none:"Aún no hay reseñas. Sé el primero en compartir tu experiencia.",review:"reseña",reviews:"reseñas",shopper:"Cliente",choose:"Selecciona una valoración con estrellas.",invalid:"Añade un título y un comentario de al menos 10 caracteres.",sending:"Enviando tu reseña…",duplicate:"Ya has valorado este producto desde este navegador.",submitError:"No se pudo enviar tu reseña. Inténtalo de nuevo.",thanks:"¡Gracias! Tu reseña se ha publicado.",stars:"estrellas",spam:"No se pudo enviar la reseña. Revisa el formulario.",wait:"Espera un momento y completa tu reseña antes de enviarla.",cooldown:"Espera un poco antes de enviar otra reseña.",links:"Elimina los enlaces del texto de la reseña.",pending:"Gracias. Tu reseña se ha enviado para moderación y aparecerá tras su aprobación.",report:"Denunciar reseña",reportReason:"Motivo: 1 spam, 2 ofensivo, 3 irrelevante, 4 falso, 5 otro. Introduce un número:",reportDetails:"Detalles opcionales (máx. 500 caracteres):",reported:"Gracias. La reseña ha sido denunciada.",reportDuplicate:"Ya has denunciado esta reseña desde este navegador.",reportError:"No se pudo enviar la denuncia. Inténtalo de nuevo."},
    de:{loading:"Bewertungen werden geladen…",setup:"Bewertungen werden eingerichtet. Gemeinsame Bewertungen erscheinen nach Verbindung der Datenbank.",notConfigured:"Die Datenbankverbindung ist noch nicht eingerichtet.",loadError:"Bewertungen konnten nicht geladen werden. Bitte später erneut versuchen.",shared:"Bewertungen sind für alle Besucher sichtbar.",none:"Noch keine Bewertungen. Teile als Erste/r deine Erfahrung.",review:"Bewertung",reviews:"Bewertungen",shopper:"Kunde",choose:"Bitte wähle eine Sternebewertung.",invalid:"Gib einen Titel und einen Kommentar mit mindestens 10 Zeichen ein.",sending:"Bewertung wird gesendet…",duplicate:"Du hast dieses Produkt bereits über diesen Browser bewertet.",submitError:"Deine Bewertung konnte nicht gesendet werden. Bitte erneut versuchen.",thanks:"Danke! Deine Bewertung wurde veröffentlicht.",stars:"Sterne",spam:"Die Bewertung konnte nicht gesendet werden. Bitte überprüfe das Formular.",wait:"Bitte nimm dir einen Moment Zeit, um deine Bewertung auszufüllen.",cooldown:"Bitte warte kurz, bevor du eine weitere Bewertung sendest.",links:"Bitte entferne Links aus deinem Bewertungstext.",pending:"Danke. Deine Bewertung wurde zur Moderation eingereicht und erscheint nach der Freigabe.",report:"Bewertung melden",reportReason:"Grund: 1 Spam, 2 beleidigend, 3 irrelevant, 4 gefälscht, 5 anderes. Zahl eingeben:",reportDetails:"Optionale Details (max. 500 Zeichen):",reported:"Danke. Die Bewertung wurde gemeldet.",reportDuplicate:"Du hast diese Bewertung bereits über diesen Browser gemeldet.",reportError:"Die Meldung konnte nicht gesendet werden. Bitte erneut versuchen."},
    ar:{loading:"جارٍ تحميل التقييمات…",setup:"يجري إعداد التقييمات. ستظهر التقييمات المشتركة بعد ربط قاعدة البيانات.",notConfigured:"لم يتم إعداد الاتصال بقاعدة البيانات بعد.",loadError:"تعذر تحميل التقييمات. حاول مرة أخرى لاحقًا.",shared:"التقييمات متاحة لجميع الزوار.",none:"لا توجد تقييمات بعد. كن أول من يشارك تجربته.",review:"تقييم",reviews:"تقييمات",shopper:"متسوق",choose:"يرجى اختيار عدد النجوم.",invalid:"أضف عنوانًا وتعليقًا لا يقل عن 10 أحرف.",sending:"جارٍ إرسال تقييمك…",duplicate:"لقد قيّمت هذا المنتج بالفعل من هذا المتصفح.",submitError:"تعذر إرسال تقييمك. حاول مرة أخرى.",thanks:"شكرًا لك! تم نشر تقييمك.",stars:"نجوم",spam:"تعذر إرسال التقييم. يرجى مراجعة النموذج.",wait:"يرجى الانتظار قليلًا وإكمال التقييم قبل الإرسال.",cooldown:"يرجى الانتظار قليلًا قبل إرسال تقييم آخر.",links:"يرجى إزالة الروابط من نص التقييم.",pending:"شكرًا لك. تم إرسال تقييمك للمراجعة وسيظهر بعد الموافقة عليه.",report:"الإبلاغ عن التقييم",reportReason:"السبب: 1 رسائل مزعجة، 2 مسيء، 3 غير متعلق، 4 مزيف، 5 آخر. أدخل رقمًا:",reportDetails:"تفاصيل اختيارية (500 حرف كحد أقصى):",reported:"شكرًا لك. تم الإبلاغ عن التقييم.",reportDuplicate:"لقد أبلغت عن هذا التقييم بالفعل من هذا المتصفح.",reportError:"تعذر إرسال البلاغ. حاول مرة أخرى."}
  };
  const t = () => copy[$("languageSelect")?.value] || copy.en;
  const locale = () => ({en:"en-GB",fr:"fr-FR",es:"es-ES",de:"de-DE",ar:"ar"}[$("languageSelect")?.value] || "en-GB");
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
  function reviewerId(){
    const key = "arlyx-reviewer-id-v1";
    let id = localStorage.getItem(key);
    if(!id){
      id = window.crypto?.randomUUID ? window.crypto.randomUUID() :
        "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{
          const r=Math.random()*16|0;return (c==="x"?r:(r&3|8)).toString(16);
        });
      localStorage.setItem(key,id);
    }
    return id;
  }
  function setStatus(message,error=false){
    const node=$("reviewStatus");
    if(node){node.textContent=message;node.style.color=error?"#b42318":"";}
  }
  function stars(value){
    const n=Math.max(0,Math.min(5,Number(value)||0));
    return "★".repeat(n)+"☆".repeat(5-n);
  }
  function chooseRating(value){
    selectedRating=value;
    document.querySelectorAll("#reviewStarPicker button").forEach(button=>{
      const active=Number(button.dataset.rating)<=value;
      button.classList.toggle("active",active);
      button.setAttribute("aria-pressed",String(Number(button.dataset.rating)===value));
    });
  }
  document.addEventListener("click",event=>{
    const button=event.target.closest("#reviewStarPicker button[data-rating]");
    if(button)chooseRating(Number(button.dataset.rating));
  });
  function showReviews(rows){
    const summary=$("reviewSummary"),list=$("reviewList");
    if(!summary||!list)return;
    const count=rows.length;
    const average=count?rows.reduce((sum,row)=>sum+Number(row.rating||0),0)/count:0;
    summary.replaceChildren();
    if(count){
      const avg=document.createElement("strong");avg.className="review-average";avg.textContent=average.toFixed(1);
      const ratingStars=document.createElement("span");ratingStars.className="review-stars";ratingStars.textContent=stars(Math.round(average));
      const total=document.createElement("span");total.className="review-muted";total.textContent=count+" "+(count===1?t().review:t().reviews);
      summary.append(avg,ratingStars,total);
    }else{
      const dash=document.createElement("strong");dash.className="review-average";dash.textContent="—";
      const empty=document.createElement("span");empty.className="review-muted";empty.textContent=t().none;
      summary.append(dash,empty);
    }
    list.replaceChildren();
    rows.forEach(row=>{
      const article=document.createElement("article");article.className="review-item";
      const head=document.createElement("div");head.className="review-item-head";
      const author=document.createElement("strong");author.textContent=row.reviewer_name||t().shopper;
      const rating=document.createElement("span");rating.className="review-stars";rating.textContent=stars(row.rating);
      head.append(author,rating);
      const title=document.createElement("h4");title.textContent=row.title||"";
      const body=document.createElement("p");body.textContent=row.body||"";
      const date=document.createElement("small");date.className="review-muted";
      if(row.created_at){const parsed=new Date(row.created_at);if(!Number.isNaN(parsed.getTime()))date.textContent=parsed.toLocaleDateString(locale());}
      const report=document.createElement("button");
      report.type="button";report.className="review-report-button";
      report.dataset.reportId=row.id;report.textContent=t().report;
      report.setAttribute("aria-label",t().report);
      article.append(head,title,body,date,report);list.appendChild(article);
    });
  }
  function setFormEnabled(enabled){
    $("reviewForm")?.querySelectorAll("input,textarea,button").forEach(el=>el.disabled=!enabled);
  }
  window.loadProductReviews = async product => {
    activeProductId=String(product.asin||product.model||product.title||"").trim();
    reviewOpenedAt=Date.now();
    const request=++loadSequence;
    selectedRating=0;chooseRating(0);
    const form=$("reviewForm");
    if(!activeProductId)return;
    if(!configReady()){
      $("reviewSummary").textContent=t().setup;
      $("reviewList").replaceChildren();
      setStatus(t().notConfigured);
      setFormEnabled(false);
      return;
    }
    client ||= window.supabase.createClient(window.ARLYX_SUPABASE_URL,window.ARLYX_SUPABASE_ANON_KEY);
    setFormEnabled(true);
    $("reviewSummary").textContent=t().loading;
    $("reviewList").replaceChildren();
    setStatus(t().loading);
    try{
      const {data,error}=await client.from("product_reviews")
        .select("id,product_id,reviewer_name,rating,title,body,created_at")
        .eq("product_id",activeProductId).eq("status","approved")
        .order("created_at",{ascending:false}).limit(100);
      if(request!==loadSequence)return;
      if(error){$("reviewSummary").textContent=t().loadError;setStatus(t().loadError,true);return;}
      showReviews(data||[]);
      setStatus(t().shared);
    }catch(error){
      if(request!==loadSequence)return;
      $("reviewSummary").textContent=t().loadError;setStatus(t().loadError,true);
    }
  };
  document.addEventListener("click",async event=>{
    const button=event.target.closest(".review-report-button[data-report-id]");
    if(!button||!configReady())return;
    const choice=prompt(t().reportReason);
    if(choice===null)return;
    const reasons={"1":"spam","2":"offensive","3":"irrelevant","4":"fake","5":"other"};
    const reason=reasons[String(choice).trim()];
    if(!reason){setStatus(t().reportError,true);return;}
    const details=(prompt(t().reportDetails)||"").trim().slice(0,500);
    button.disabled=true;
    try{
      const {error}=await client.from("product_review_reports").insert({
        review_id:button.dataset.reportId,reporter_id:reviewerId(),reason,details
      });
      if(error){
        setStatus(error.code==="23505"?t().reportDuplicate:t().reportError,true);
        button.disabled=false;return;
      }
      button.textContent=t().reported;setStatus(t().reported);
    }catch(error){
      button.disabled=false;setStatus(t().reportError,true);
    }
  });
  $("reviewForm")?.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!configReady()||!activeProductId)return;
    if(!selectedRating){setStatus(t().choose,true);return;}
    const productId=activeProductId;
    const title=$("reviewTitle").value.trim(),body=$("reviewBody").value.trim();
    if(title.length<3||body.length<10){setStatus(t().invalid,true);return;}
    // Lightweight browser-side abuse checks; server-side CAPTCHA/rate limiting is still recommended.
    if($("reviewWebsite")?.value.trim()){setStatus(t().spam,true);return;}
    if(Date.now()-reviewOpenedAt<4000){setStatus(t().wait,true);return;}
    const lastSubmit=Number(localStorage.getItem(reviewCooldownKey)||0);
    if(lastSubmit&&Date.now()-lastSubmit<30000){setStatus(t().cooldown,true);return;}
    if(/https?:\/\/|www\./i.test(title+" "+body)){setStatus(t().links,true);return;}
    const submit=$("reviewSubmit");submit.disabled=true;setStatus(t().sending);
    const payload={
      product_id:productId,reviewer_id:reviewerId(),
      reviewer_name:$("reviewerName").value.trim().slice(0,40)||t().shopper,
      rating:selectedRating,title,body
    };
    try{
      const {error}=await client.from("product_reviews").insert(payload);
      submit.disabled=false;
      if(error){
        setStatus(error.code==="23505"?t().duplicate:t().submitError,true);
        return;
      }
      if(activeProductId!==productId)return;
      localStorage.setItem(reviewCooldownKey,String(Date.now()));
      reviewOpenedAt=Date.now();
      $("reviewTitle").value="";$("reviewBody").value="";chooseRating(0);
      await window.loadProductReviews({asin:productId});
      if(activeProductId===productId)setStatus(t().pending);
    }catch(error){
      submit.disabled=false;setStatus(t().submitError,true);
    }
  });
})();