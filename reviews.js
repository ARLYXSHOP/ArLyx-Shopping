(() => {
  const configReady = () => Boolean(
    window.ARLYX_SUPABASE_URL &&
    window.ARLYX_SUPABASE_ANON_KEY &&
    window.supabase?.createClient
  );
  let client = null;
  let activeProductId = null;
  let selectedRating = 0;
  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
  function reviewerId(){
    const key = "arlyx-reviewer-id-v1";
    let id = localStorage.getItem(key);
    if(!id){
      id = crypto.randomUUID ? crypto.randomUUID() :
        "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{
          const r=Math.random()*16|0;return (c==="x"?r:(r&3|8)).toString(16);
        });
      localStorage.setItem(key,id);
    }
    return id;
  }
  function setStatus(message, error=false){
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
    const average=count?rows.reduce((sum,row)=>sum+row.rating,0)/count:0;
    summary.innerHTML=count
      ? '<strong class="review-average">'+average.toFixed(1)+'</strong><span class="review-stars">'+stars(Math.round(average))+'</span><span class="review-muted">'+count+' '+(count===1?'review':'reviews')+'</span>'
      : '<strong class="review-average">—</strong><span class="review-muted">No reviews yet. Be the first to share your experience.</span>';
    list.replaceChildren();
    rows.forEach(row=>{
      const article=document.createElement("article");
      article.className="review-item";
      const date=row.created_at?new Date(row.created_at).toLocaleDateString():"";
      article.innerHTML='<div class="review-item-head"><strong>'+escapeHtml(row.reviewer_name||"Shopper")+'</strong><span class="review-stars">'+stars(row.rating)+'</span></div><h4>'+escapeHtml(row.title)+'</h4><p>'+escapeHtml(row.body)+'</p><small class="review-muted">'+escapeHtml(date)+'</small>';
      list.appendChild(article);
    });
  }
  window.loadProductReviews = async product => {
    activeProductId=String(product.asin||product.model||product.title||"").trim();
    selectedRating=0;chooseRating(0);
    const form=$("reviewForm"),submit=$("reviewSubmit");
    if(!activeProductId)return;
    if(!configReady()){
      $("reviewSummary").innerHTML='<span class="review-muted">Reviews are being set up. Shared ratings will appear here once the database is connected.</span>';
      $("reviewList").replaceChildren();
      setStatus("Database connection is not configured yet.");
      form?.querySelectorAll("input,textarea,button").forEach(el=>el.disabled=true);
      return;
    }
    client ||= window.supabase.createClient(window.ARLYX_SUPABASE_URL,window.ARLYX_SUPABASE_ANON_KEY);
    form?.querySelectorAll("input,textarea,button").forEach(el=>el.disabled=false);
    setStatus("Loading reviews…");
    const {data,error}=await client.from("product_reviews")
      .select("id,product_id,reviewer_name,rating,title,body,created_at")
      .eq("product_id",activeProductId).order("created_at",{ascending:false}).limit(100);
    if(error){setStatus("Could not load reviews. Please try again later.",true);return;}
    showReviews(data||[]);
    setStatus("Reviews are shared with all visitors.");
  };
  $("reviewForm")?.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!configReady()||!activeProductId)return;
    if(!selectedRating){setStatus("Please choose a star rating.",true);return;}
    const title=$("reviewTitle").value.trim(),body=$("reviewBody").value.trim();
    if(title.length<3||body.length<10){setStatus("Add a title and a comment of at least 10 characters.",true);return;}
    const submit=$("reviewSubmit");submit.disabled=true;setStatus("Submitting your review…");
    const payload={
      product_id:activeProductId,reviewer_id:reviewerId(),
      reviewer_name:$("reviewerName").value.trim().slice(0,40)||"Shopper",
      rating:selectedRating,title,body
    };
    const {error}=await client.from("product_reviews").insert(payload);
    submit.disabled=false;
    if(error){
      setStatus(error.code==="23505"?"You have already reviewed this product from this browser.":"Your review could not be submitted. Please try again.",true);
      return;
    }
    $("reviewTitle").value="";$("reviewBody").value="";chooseRating(0);
    await window.loadProductReviews({asin:activeProductId});
    setStatus("Thank you! Your review has been published.");
  });
})();
