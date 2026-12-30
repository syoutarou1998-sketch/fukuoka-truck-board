

const { createClient } = window.supabase;


const SUPABASE_URL =
"https://gelqbvezptygrptiucdj.supabase.co";


const SUPABASE_PUBLISHABLE_KEY =
"sb_publishable_VKmJ_OaJ3EugmpbJ8udtlA_gPrYVLAG";


const supabase =
createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } }
);




const reviewBucket = "board-review-images";
const reviewList = document.getElementById("board-image-review-list");
const refreshReview = document.getElementById("board-image-review-refresh");
let reviewGeneration = 0;
function counter(kind,value){document.getElementById('count-'+kind).textContent=value;}
function describeCount(rows){return rows.length===25?'25+':String(rows.length);}
function pendingHint(rows){return rows.length===25?'25件を表示中。処理後に更新してください。':'';}
function setHint(id,text){document.getElementById(id).textContent=text;}

const reviewDecisionsInFlight = new Set();

refreshReview.addEventListener("click",loadImageReviews);

function makeText(tag,text){
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function loadImageReviews(){
  const generation = ++reviewGeneration;
  counter("images","…");setHint("image-hint","");
  reviewList.textContent = "読み込み中…";
  try{
    const {data,error} = await supabase.from("board_image_reviews")
      .select("id,title,body,author,category,prefecture,path,created_at")
      .eq("status","pending").order("created_at").limit(25);
    if(error) throw error;
    if(generation !== reviewGeneration) return;
    reviewList.replaceChildren();
    counter("images",describeCount(data||[]));setHint("image-hint",pendingHint(data||[]));
    if(!data?.length){ reviewList.textContent="確認待ちの画像投稿はありません。"; return; }

    for(const item of data){
      const card = document.createElement("article");
      card.style.cssText = "border:1px solid #aaa; border-radius:.5rem; padding:1rem; margin:.75rem 0;";
      const body = makeText("p",item.body);
      body.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere";
      const preview = makeText("p","画像プレビュー未表示");
      const view = makeText("button","画像を表示");
      const allow = makeText("button","確認して公開");
      const deny = makeText("button","非公開にする");
      for(const button of [view,allow,deny]) button.type = "button";
      allow.disabled = true;
      view.addEventListener("click",async()=>{
        view.disabled = true;
        try{
          const {data,error} = await supabase.storage.from(reviewBucket).createSignedUrl(item.path,120);
          if(error || !data?.signedUrl) throw error || new Error("preview unavailable");
          const img = document.createElement("img");
          img.alt = "審査対象の画像";
          img.style.cssText = "display:block;max-width:100%;max-height:380px;object-fit:contain";
          img.addEventListener("load",()=>{if(!deny.disabled) allow.disabled=false;},{once:true});
          img.addEventListener("error",()=>{ preview.textContent="画像を表示できません。公開しないでください。"; view.disabled=false; },{once:true});
          preview.replaceChildren(img);
          img.src = data.signedUrl;
        }catch(error){
          console.error("審査画像の取得エラー:",error);
          preview.textContent="画像を取得できません。公開しないでください。";
          view.disabled = false;
        }
      });
      async function decide(approve){
        if(reviewDecisionsInFlight.has(item.id) || (approve && allow.disabled) || deny.disabled) return;
        if(!confirm(approve ? "確認したこの投稿を位置情報を除去して公開しますか？" : "この投稿を非公開にしますか？")) return;
        reviewDecisionsInFlight.add(item.id);
        refreshReview.disabled = true;
        const previouslyDisabled = allow.disabled;
        const oldLabel = allow.textContent;
        if(approve) allow.textContent = "安全処理中…";
        allow.disabled = true; deny.disabled = true;
        try{
          const {data,error} = approve
            ? await supabase.functions.invoke("board-sanitize-review",{body:{review_id:item.id}})
            : await supabase.rpc("board_decide_image_review",{review_id:item.id,approve:false});
          if(error || (approve ? data?.status !== "approved" : data !== "rejected")) throw error || new Error("review not saved");
          if(approve && data.original_removed !== true) alert("公開画像は位置情報を除去済みです。非公開の元画像の削除を後で確認してください。");
          if(!approve){
            const {error:cleanupError} = await supabase.storage.from(reviewBucket).remove([item.path]);
            if(cleanupError){
              console.error("非公開画像の整理エラー:",cleanupError);
              alert("公開はされません。非公開の画像ファイルの削除を確認できませんでした。");
            }
          }
          await loadImageReviews();
        }catch(error){
          console.error("画像審査の保存エラー:",error);
          alert("審査結果を保存できませんでした。最新の状態を確認してください。");
          allow.disabled = previouslyDisabled; deny.disabled = false;
        }finally{
          reviewDecisionsInFlight.delete(item.id);
          refreshReview.disabled = reviewDecisionsInFlight.size > 0;
          allow.textContent = oldLabel;
        }
      }
      allow.addEventListener("click",()=>decide(true));
      deny.addEventListener("click",()=>decide(false));
      card.append(makeText("h3",item.title),makeText("p",[item.author,item.category,item.prefecture].filter(Boolean).join(" / ")),
        body,view,preview,allow,deny);
      reviewList.append(card);
    }
  }catch(error){
    if(generation !== reviewGeneration) return;
    counter("images","!");reviewList.textContent="画像確認待ち一覧を取得できません。権限と接続を確認してください。";
    console.error("画像審査一覧エラー:",error);
  }
}

const avatarList=document.getElementById("board-avatar-review-list");
const avatarRefresh=document.getElementById("board-avatar-review-refresh");
let avatarGeneration=0;
const avatarDecisions=new Set();
avatarRefresh.addEventListener("click",loadAvatarReviews);
async function loadAvatarReviews(){
  if(avatarDecisions.size)return;
  const generation=++avatarGeneration;
  counter("avatars","…");setHint("avatar-hint","");
  avatarList.textContent="読み込み中…";
  try {
    const {data,error}=await supabase.from("board_avatar_reviews").select("id,path,created_at").eq("status","pending").order("created_at").limit(25);
    if(error)throw error;
    if(generation!==avatarGeneration)return;
    avatarList.replaceChildren();
    counter("avatars",describeCount(data||[]));setHint("avatar-hint",pendingHint(data||[]));
    if(!data?.length){avatarList.textContent="確認待ちのプロフィール写真はありません。";return;}
    for(const item of data){
      const card=document.createElement("article");
      card.style.cssText="border:1px solid #aaa;border-radius:.5rem;padding:1rem;margin:.75rem 0;";
      const preview=makeText("p","画像プレビュー未表示"), view=makeText("button","写真を表示"),allow=makeText("button","確認してプロフィール写真を公開"),deny=makeText("button","プロフィール写真を却下");
      for(const b of [view,allow,deny])b.type="button";allow.disabled=true;
      view.onclick=async()=>{
        view.disabled=true;
        try{
          const {data,error}=await supabase.storage.from("board-avatar-review-images").createSignedUrl(item.path,120);
          if(error||!data?.signedUrl)throw error||new Error();
          const img=document.createElement("img");img.alt="審査対象のプロフィール写真";img.style.cssText="display:block;max-width:100%;max-height:380px;object-fit:contain";
          img.onload=()=>{if(!deny.disabled)allow.disabled=false;};
          img.onerror=()=>{preview.textContent="画像を表示できません。";view.disabled=false;};
          preview.replaceChildren(img);img.src=data.signedUrl;
        }catch{preview.textContent="画像を取得できません。";view.disabled=false;}
      };
      async function decide(approve){
        if(avatarDecisions.has(item.id)||deny.disabled||(approve&&allow.disabled))return;
        if(!confirm(approve?"確認したプロフィール写真の位置情報を除去して公開しますか？":"この写真を却下しますか？現在の写真はそのままです。"))return;
        avatarDecisions.add(item.id);avatarRefresh.disabled=true;const previous=allow.disabled;
        allow.disabled=deny.disabled=true;
        let saved=false;
        try{
          const {data,error}=await supabase.functions.invoke("board-sanitize-avatar",{body:{review_id:item.id,approve}});
          if(error||data?.status!==(approve?"approved":"rejected"))throw error||new Error();
          saved=true;
          if(!data.original_removed||!data.previous_removed)alert("確認結果は保存済みです。不要な画像の後片付けを確認してください。");
        }catch{alert("確認結果を取得できませんでした。更新して最新状態を確認してください。");allow.disabled=previous;deny.disabled=false;}
        finally{avatarDecisions.delete(item.id);avatarRefresh.disabled=avatarDecisions.size>0;}
        if(saved&&!avatarDecisions.size)await loadAvatarReviews();
      }
      allow.onclick=()=>decide(true);deny.onclick=()=>decide(false);
      card.append(makeText("h3","プロフィール写真 #"+item.id),preview,view,allow,deny);avatarList.append(card);
    }
  }catch{if(generation===avatarGeneration){counter("avatars","!");avatarList.textContent="確認待ち一覧を取得できませんでした。";}}
}

function safeImageUrl(value){try{const u=new URL(value);return u.origin===SUPABASE_URL && u.pathname.startsWith("/storage/v1/object/sign/board-review-images/");}catch{return false;}}

async function loadReportReviewUrls(posts){
  const paths = [...new Set(posts.map(p=>p.moderated_image_path).filter(Boolean))];
  if(!paths.length) return new Map();
  const urls = new Map();
  for(let i=0;i<paths.length;i+=100){
    const {data,error} = await supabase.storage.from(reviewBucket)
      .createSignedUrls(paths.slice(i,i+100),600);
    if(error){ console.error("通報された画像の取得エラー:",error); continue; }
    for(const row of data || []){
      if(row.signedUrl && !row.error && safeImageUrl(row.signedUrl)) urls.set(row.path,row.signedUrl);
    }
  }
  return urls;
}

/* =========================
   ログイン
========================= */

const loginButton =
document.getElementById("loginButton");


loginButton.addEventListener("click", async () => {

  const email =
  document.getElementById("email").value.trim();

  const password =
  document.getElementById("password").value;

  const errorBox =
  document.getElementById("loginError");

  errorBox.textContent = "";


  if (!email || !password) {

    errorBox.textContent =
    "メールアドレスとパスワードを入力してください。";

    return;
  }


  loginButton.disabled=true;
  try {
  const result =
  await supabase.auth.signInWithPassword({
    email: email,
    password: password
  });
  document.getElementById("password").value = "";


  if (result.error) {

    console.error(result.error);

    errorBox.textContent =
    "ログインに失敗しました：" +
    result.error.message;

    return;
  }


  const user =
  result.data.user;


  const adminResult =
  await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();


  if (adminResult.error) {
    await supabase.auth.signOut();

    errorBox.textContent =
    "管理者確認エラー：" +
    adminResult.error.message;

    return;
  }


  if (!adminResult.data) {

    await supabase.auth.signOut();

    errorBox.textContent =
    "このアカウントは管理者登録されていません。";

    return;
  }


  document
    .getElementById("loginArea")
    .classList.add("hidden");


  document
    .getElementById("adminArea")
    .classList.remove("hidden");


  document
    .getElementById("adminEmail")
    .textContent =
    user.email || "";


  loadReports();
  loadImageReviews();
  loadAvatarReviews();
  } catch {
    try { await supabase.auth.signOut(); } catch {}
    errorBox.textContent="ログインを確認できませんでした。通信を確認して再試行してください。";
  } finally {
    document.getElementById("password").value="";
    loginButton.disabled=false;
  }
});



/* =========================
   ログアウト
========================= */

document
.getElementById("logoutButton")
.addEventListener("click", async () => {

  await supabase.auth.signOut();

  location.reload();

});



/* =========================
   投稿削除
========================= */

async function deletePost(postId, reportId) {

  if (!confirm(
    "この投稿を削除しますか？\n\nこの操作は元に戻せません。"
  )) {
    return;
  }

  const postResult = await supabase
    .from("posts")
    .delete()
    .eq("id", postId)
    .select("moderated_image_path")
    .maybeSingle();

  if (postResult.error || !postResult.data) {
    alert(
      "投稿の削除に失敗しました：\n" +
      (postResult.error?.message || "投稿が見つかりません")
    );
    return;
  }

  // Existing reports.post_id ON DELETE CASCADE also removes reports for this post.
  const removedImage = postResult.data.moderated_image_path;
  if(removedImage){
    const {error} = await supabase.storage.from(reviewBucket).remove([removedImage]);
    if(error){
      console.error("通報画像の整理エラー:",error);
      alert("投稿を非公開にしました。画像ファイル自体の削除は確認できませんでした。");
    }else{
      alert("投稿を削除しました！");
    }
  }else{
    alert("投稿を削除しました！");
  }

  await loadReports();
}


/* =========================
   返信削除
========================= */

async function deleteReply(replyId, reportId) {

  if (!confirm(
    "この返信を削除しますか？\n\nこの操作は元に戻せません。"
  )) {
    return;
  }

  const replyResult = await supabase
    .from("replies")
    .delete()
    .eq("id", replyId).select("id").maybeSingle();

  if (replyResult.error || !replyResult.data) {
    alert(
      "返信の削除に失敗しました：\n" +
      (replyResult.error?.message || "対象が見つかりません。更新してください。")
    );
    return;
  }

  const reportResult = await supabase
    .from("reports")
    .delete()
    .eq("id", reportId).select("id").maybeSingle();

  if (reportResult.error) {
    counter("reports","!");
    alert(
      "返信は削除しましたが、\n" +
      "通報の削除に失敗しました：\n" +
      reportResult.error.message
    );
    return;
  }

  alert("返信を削除しました！");

  await loadReports();
}


/* =========================
   通報だけ削除
========================= */

async function deleteReport(reportId) {

  if (!confirm(
    "この通報を一覧から削除しますか？"
  )) {
    return;
  }

  const result = await supabase
    .from("reports")
    .delete()
    .eq("id", reportId).select("id").maybeSingle();

  if (result.error || !result.data) {
    alert(
      "通報の削除に失敗しました：\n" +
      (result.error?.message || "対象が見つかりません。更新してください。")
    );
    return;
  }

  await loadReports();
}

/* =========================
   通報対応状況の管理
========================= */

function statusControl(report) {

  const isResolved = report.status === "resolved";

  const label = isResolved ? "対応済み" : "未対応";

  const nextLabel = isResolved
    ? "未対応に戻す"
    : "対応済みにする";

  const nextStatus = isResolved
    ? "pending"
    : "resolved";

  return `
    <div>
      <span class="report-status ${isResolved ? "resolved" : "pending"}">
        ${label}
      </span>
    </div>

    <button
      class="status-toggle ${isResolved ? "pending" : ""}"
      data-report-id="${escapeAttr(String(report.id))}"
      data-next-status="${nextStatus}"
    >
      ${nextLabel}
    </button>
  `;
}


async function updateReportStatus(reportId, nextStatus) {

  if (!["pending", "resolved"].includes(nextStatus)) {
    alert("不正な対応状況です。");
    return;
  }

  const result = await supabase
    .from("reports")
    .update({ status: nextStatus })
    .eq("id", reportId).select("id,status").maybeSingle();

  if (result.error || result.data?.status !== nextStatus) {
    alert(
      "対応状況の更新に失敗しました：\n" +
      (result.error?.message || "結果が確認できません。更新してください。")
    );
    return;
  }

  await loadReports();
}
/* =========================
   通報一覧
========================= */

let reportGeneration=0;let reportActionBusy=false;
async function loadReports() {
  const generation=++reportGeneration;

  const status =
    document.getElementById("status");

  const reports =
    document.getElementById("reports");

  counter("reports","…");
  status.textContent = "読み込み中...";


  /* 通報一覧 */

  const reportResult = await supabase
    .from("reports")
    .select("*")
    .order("status", {ascending:true}).order("created_at", {ascending:false}).limit(101);

  if (reportResult.error) {
    counter("reports","!");

    status.textContent =
      "通報の読み込みに失敗しました。";

    reports.innerHTML =
      `<div class="error">
        ${escapeHtml(
          reportResult.error.message
        )}
      </div>`;

    return;
  }


  if(generation!==reportGeneration)return;
  const allReportRows=reportResult.data||[];
  const reportRows=allReportRows.slice(0,100);


  if (reportRows.length === 0) {
    counter("reports","0");

    status.textContent =
      "通報はありません。";

    reports.innerHTML = "";

    return;
  }


  /* 投稿・返信ID */

  const postIds =
    reportRows
      .map(report => report.post_id)
      .filter(id => id !== null);

  const replyIds =
    reportRows
      .map(report => report.reply_id)
      .filter(id => id !== null);


  let posts = [];
  let replies = [];
  let postLookupFailed=false,replyLookupFailed=false;


  /* 投稿取得 */

  if (postIds.length > 0) {

    const result = await supabase
      .from("posts")
      .select("*")
      .in("id", postIds);

    if (result.error) {

      postLookupFailed=true;
      console.error(
        "投稿取得エラー:",
        result.error
      );

    } else {

      posts = result.data || [];

    }
  }


  /* 返信取得 */

  if (replyIds.length > 0) {

    const result = await supabase
      .from("replies")
      .select("*")
      .in("id", replyIds);

    if (result.error) {

      replyLookupFailed=true;
      console.error(
        "返信取得エラー:",
        result.error
      );

    } else {

      replies = result.data || [];

    }
  }


  /* IDで検索できるようにする */

  const reportReviewUrls = await loadReportReviewUrls(posts);
  if(generation!==reportGeneration)return;
  const postMap = new Map(
    posts.map(post => [
      String(post.id),
      post
    ])
  );

  const replyMap = new Map(
    replies.map(reply => [
      String(reply.id),
      reply
    ])
  );


  const pendingCount = reportRows.filter(
  report => report.status !== "resolved"
).length;

const resolvedCount = reportRows.length - pendingCount;
counter("reports",pendingCount===100&&allReportRows.length>100?"100+":String(pendingCount));

status.textContent =
  "通報 " + reportRows.length + "件" +
  " ／ 未対応 " + pendingCount + "件" +
  " ／ 対応済み " + resolvedCount + "件" + (allReportRows.length>100?"（先頭100件。対応後に更新してください）":"");


  /* 通報カード */

  reports.innerHTML =
    reportRows.map(report => {

      const reportId =
        String(report.id);


      /* =========================
         投稿への通報
      ========================= */

      if (report.post_id !== null) {

        const post =
          postMap.get(
            String(report.post_id)
          );


        /* 投稿がすでに削除されている */

        if (postLookupFailed) return `<div class="report"><strong>投稿への通報</strong><p>投稿情報を取得できませんでした。削除せず更新してください。</p></div>`;
        if (!post) {

          return `

            <div class="report">

              <strong>
                🚨 投稿への通報
              </strong>

              <div class="label">
                理由
              </div>

              <div class="value">
                ${escapeHtml(
                  report.reason ?? ""
                )}
              </div>

              <div class="label">
                通報者
              </div>

              <div class="value">
                ${escapeHtml(
                  report.reporter_name ?? "匿名"
                )}
              </div>

              <div class="label">
                投稿
              </div>

              <div class="value">
                投稿はすでに削除されています。
              </div>

              <button
                class="delete-report"
                data-report-id="${escapeAttr(
                  reportId
                )}"
              >
                🗑️ 通報を削除
              </button>

            </div>

          `;
        }


        return `

          <div class="report">

            <strong>
              🚨 投稿への通報
            </strong>

            <div class="label">
              通報理由
            </div>

            <div class="value">
              ${escapeHtml(
                report.reason ?? ""
              )}
            </div>

            <div class="label">
              通報者
            </div>

            <div class="value">
              ${escapeHtml(
                report.reporter_name ?? "匿名"
              )}
            </div>

            <div class="label">
              投稿タイトル
            </div>

            <div class="value">
              ${escapeHtml(
                post.title ?? ""
              )}
            </div>

            <div class="label">
              投稿者
            </div>

            <div class="value">
              ${escapeHtml(
                post.author ?? "名無し"
              )}
            </div>

            <div class="label">
              投稿内容
            </div>

            <div class="value">
              ${escapeHtml(
                post.body ?? ""
              )}
            </div>
${(reportReviewUrls.get(post.moderated_image_path)) ? `

<div
  style="
    margin-top:12px;
  "
>

<div class="label">
  📷 投稿画像
</div>

<img
  src="${escapeHtml(reportReviewUrls.get(post.moderated_image_path))}"
  alt="通報された投稿画像"
  loading="lazy"
  style="
    width:100%;
    max-width:600px;
    max-height:500px;
    object-fit:contain;
    border-radius:12px;
    border:1px solid #ddd;
    display:block;
    margin-top:8px;
  "
>

</div>

` : ""}
            <div class="label">
              通報日時
            </div>

            <div class="value">
              ${escapeHtml(
                report.created_at ?? ""
              )}
            </div>

            <button
              class="delete"
              data-post-id="${escapeAttr(
                String(post.id)
              )}"
              data-report-id="${escapeAttr(
                reportId
              )}"
            >
              🗑️ この投稿を削除
            </button>

            <button
              class="delete-report"
              data-report-id="${escapeAttr(
                reportId
              )}"
            >
              通報記録だけ削除
            </button>
${statusControl(report)}
          </div>

        `;
      }


      /* =========================
         返信への通報
      ========================= */

      if (report.reply_id !== null) {

        const reply =
          replyMap.get(
            String(report.reply_id)
          );


        /* 返信がすでに削除されている */

        if (replyLookupFailed) return `<div class="report"><strong>返信への通報</strong><p>返信情報を取得できませんでした。削除せず更新してください。</p></div>`;
        if (!reply) {

          return `

            <div class="report">

              <strong>
                🚨 返信への通報
              </strong>

              <div class="label">
                理由
              </div>

              <div class="value">
                ${escapeHtml(
                  report.reason ?? ""
                )}
              </div>

              <div class="label">
                通報者
              </div>

              <div class="value">
                ${escapeHtml(
                  report.reporter_name ?? "匿名"
                )}
              </div>

              <div class="label">
                返信
              </div>

              <div class="value">
                返信はすでに削除されています。
              </div>

              <button
                class="delete-report"
                data-report-id="${escapeAttr(
                  reportId
                )}"
              >
                🗑️ 通報を削除
              </button>

            </div>

          `;
        }


        return `

          <div class="report">

            <strong>
              🚨 返信への通報
            </strong>

            <div class="label">
              通報理由
            </div>

            <div class="value">
              ${escapeHtml(
                report.reason ?? ""
              )}
            </div>

            <div class="label">
              通報者
            </div>

            <div class="value">
              ${escapeHtml(
                report.reporter_name ?? "匿名"
              )}
            </div>

            <div class="label">
              返信者
            </div>

            <div class="value">
              ${escapeHtml(
                reply.author ?? "名無し"
              )}
            </div>

            <div class="label">
              返信内容
            </div>

            <div class="value">
              ${escapeHtml(
                reply.body ?? ""
              )}
            </div>

            <div class="label">
              通報日時
            </div>

            <div class="value">
              ${escapeHtml(
                report.created_at ?? ""
              )}
            </div>

            <button
              class="delete"
              data-reply-id="${escapeAttr(
                String(reply.id)
              )}"
              data-report-id="${escapeAttr(
                reportId
              )}"
            >
              🗑️ この返信を削除
            </button>

            <button
              class="delete-report"
              data-report-id="${escapeAttr(
                reportId
              )}"
            >
              通報記録だけ削除
            </button>
${statusControl(report)}
          </div>

        `;
      }


      return "";

    }).join("");

/* =========================
   対応状況切り替え
========================= */

reports
  .querySelectorAll(".status-toggle")
  .forEach(button => {

    button.addEventListener("click", async () => {

      await runReportAction(()=>updateReportStatus(button.dataset.reportId,button.dataset.nextStatus));

    });

  });
  /* 投稿削除ボタン */

  reports
    .querySelectorAll(
      ".delete[data-post-id]"
    )
    .forEach(button => {

      button.addEventListener(
        "click",
        () => {

          runReportAction(()=>deletePost(button.dataset.postId,button.dataset.reportId));

        }
      );

    });


  /* 返信削除ボタン */

  reports
    .querySelectorAll(
      ".delete[data-reply-id]"
    )
    .forEach(button => {

      button.addEventListener(
        "click",
        () => {

          runReportAction(()=>deleteReply(button.dataset.replyId,button.dataset.reportId));

        }
      );

    });


  /* 通報だけ削除 */

  reports
    .querySelectorAll(
      ".delete-report"
    )
    .forEach(button => {

      button.addEventListener(
        "click",
        () => {

          runReportAction(()=>deleteReport(button.dataset.reportId));

        }
      );

    });

}



/* =========================
   HTMLエスケープ
========================= */

function escapeHtml(value) {

  return String(value)
    .replace(/[&<>"]/g, c => ({

      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      '"':"&quot;"

    }[c]));

}


function escapeAttr(value) {

  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

}


async function runReportAction(action){
  if(reportActionBusy)return;reportActionBusy=true;
  const section=document.getElementById("report-section");
  for(const b of section.querySelectorAll("button"))b.disabled=true;
  try{await action();}catch{alert("処理結果が確認できませんでした。更新してください。");}
  finally{reportActionBusy=false;for(const b of section.querySelectorAll("button"))b.disabled=false;}
}

document.getElementById("report-refresh").addEventListener("click",loadReports);
document.getElementById("all-refresh").addEventListener("click",()=>{
  if(reviewDecisionsInFlight.size || avatarDecisions.size || reportActionBusy) return;
  loadReports();loadImageReviews();loadAvatarReviews();
});
document.getElementById("password").addEventListener("keydown",event=>{
 if(event.key==="Enter"&&!loginButton.disabled)loginButton.click();
});
