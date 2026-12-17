(() => {
  const $ = (id) => document.getElementById(id);
  const categories = ["Food & Dining","Transport","Shopping","Bills & Utilities","Entertainment","Health","Education","Travel","Salary","Freelance","Other"];
  const categoryColors = ["#333333","#777777","#a0a09b","#c5c5c0","#deded9","#555555","#92928d","#b4b4ae","#696963","#d0d0ca","#e4e4df"];
  const currencySymbols = {INR:"₹",USD:"$",EUR:"€",GBP:"£"};
  const today = new Date().toISOString().slice(0,10);
  const seed = [
    {id:"s1",description:"Monthly salary",amount:65000,type:"income",category:"Salary",date:today,note:""},
    {id:"s2",description:"Grocery shopping",amount:2450,type:"expense",category:"Food & Dining",date:today,note:"Weekly groceries"},
    {id:"s3",description:"Metro card recharge",amount:600,type:"expense",category:"Transport",date:today,note:""},
    {id:"s4",description:"Streaming subscription",amount:499,type:"expense",category:"Entertainment",date:today,note:""},
    {id:"s5",description:"Freelance project",amount:8500,type:"income",category:"Freelance",date:today,note:""}
  ];
  const load = (key, fallback) => { try { const v=localStorage.getItem("mono_"+key); return v?JSON.parse(v):fallback; } catch { return fallback; } };
  let transactions = load("transactions", seed);
  let budgets = load("budgets", [{id:"b1",category:"Food & Dining",limit:8000},{id:"b2",category:"Transport",limit:3000},{id:"b3",category:"Shopping",limit:5000},{id:"b4",category:"Entertainment",limit:2000}]);
  let goals = load("goals", [{id:"g1",name:"Emergency fund",target:100000,saved:35000,icon:"◈"},{id:"g2",name:"New laptop",target:75000,saved:22000,icon:"⌘"}]);
  // Keep the existing displayed balance as the starting manual balance on upgrade.
  let manualBalance = load("balance", transactions.reduce((total,t)=>total+(t.type==="income"?1:-1)*Number(t.amount||0),0));
  let currency = localStorage.getItem("mono_currency") || "INR";
  let simpleMode = "";
  let firebaseAuth = null, firebaseDb = null, signedInUser = null, cloudUnsubscribe = null;
  let cloudSaveTimer = null, applyingRemote = false, cloudReady = false, lastLocalWriteAt = 0, lastAppliedAt = 0;
  const defaultTransactionIds = new Set(["s1","s2","s3","s4","s5"]);
  const defaultBudgetIds = new Set(["b1","b2","b3","b4"]);
  const defaultGoalIds = new Set(["g1","g2"]);
  const setSyncStatus = (message, online=false) => {
    const node=$("sync-indicator"); if(node) node.innerHTML=`<span class="live-dot" style="background:${online?"#5b9870":"#aaa"}"></span> ${esc(message)}`;
  };
  const localSave = () => {
    localStorage.setItem("mono_transactions",JSON.stringify(transactions));
    localStorage.setItem("mono_budgets",JSON.stringify(budgets));
    localStorage.setItem("mono_goals",JSON.stringify(goals));
    localStorage.setItem("mono_balance",JSON.stringify(manualBalance));
    localStorage.setItem("mono_currency",currency);
  };
  const cloudPayload = () => ({transactions,budgets,goals,manualBalance,currency,updatedAt:Date.now()});
  const scheduleCloudSave = () => {
    if(!signedInUser || !firebaseDb || applyingRemote || !cloudReady) return;
    clearTimeout(cloudSaveTimer);
    lastLocalWriteAt=Date.now();
    cloudSaveTimer=setTimeout(async()=>{
      const writeAt=lastLocalWriteAt;
      try {
        await firebaseDb.collection("users").doc(signedInUser.uid).collection("appData").doc("main").set({...cloudPayload(),updatedAt:writeAt});
        setSyncStatus("Synced to your Google account",true);
      } catch(error) { console.error("Cloud sync failed",error); setSyncStatus("Sync paused — check your connection"); toast("Cloud sync failed. Your data is saved on this device."); }
    },450);
  };
  const save = () => { localSave(); scheduleCloudSave(); };
  const mergeById = (cloudItems, localItems, defaultIds) => {
    const map=new Map();
    (localItems||[]).forEach(item=>{if(!defaultIds.has(item.id))map.set(item.id,item);});
    (cloudItems||[]).forEach(item=>map.set(item.id,item));
    return [...map.values()];
  };
  const applyCloudData = data => {
    applyingRemote=true;
    transactions=Array.isArray(data.transactions)?data.transactions:[];
    budgets=Array.isArray(data.budgets)?data.budgets:[];
    goals=Array.isArray(data.goals)?data.goals:[];
    if(Number.isFinite(Number(data.manualBalance))) manualBalance=Number(data.manualBalance);
    if(["INR","USD","EUR","GBP"].includes(data.currency)) currency=data.currency;
    localSave();
    renderAll();
    applyingRemote=false;
    if(data.updatedAt) lastAppliedAt=Number(data.updatedAt)||0;
  };
  const beginCloudSync = async user => {
    if(cloudUnsubscribe) cloudUnsubscribe();
    signedInUser=user; cloudReady=false;
    setSyncStatus("Connecting your account…");
    try {
      const ref=firebaseDb.collection("users").doc(user.uid).collection("appData").doc("main");
      const snapshot=await ref.get();
      if(!signedInUser || signedInUser.uid!==user.uid) return;
      const previousOwner=localStorage.getItem("mono_cloud_owner");
      const canMigrateLocal=!previousOwner || previousOwner===user.uid;
      if(snapshot.exists){
        const cloud=snapshot.data();
        if(canMigrateLocal){
          transactions=mergeById(cloud.transactions,transactions,defaultTransactionIds);
          budgets=mergeById(cloud.budgets,budgets,defaultBudgetIds);
          goals=mergeById(cloud.goals,goals,defaultGoalIds);
        } else {
          transactions=Array.isArray(cloud.transactions)?cloud.transactions:[];
          budgets=Array.isArray(cloud.budgets)?cloud.budgets:[];
          goals=Array.isArray(cloud.goals)?cloud.goals:[];
        }
        if(Number.isFinite(Number(cloud.manualBalance))) manualBalance=Number(cloud.manualBalance);
        if(["INR","USD","EUR","GBP"].includes(cloud.currency)) currency=cloud.currency;
        localSave();
        lastLocalWriteAt=Date.now();
        await ref.set({...cloudPayload(),updatedAt:lastLocalWriteAt});
      } else {
        if(!canMigrateLocal){transactions=[];budgets=[];goals=[];manualBalance=0;currency="INR";localSave();}
        lastLocalWriteAt=Date.now();
        await ref.set({...cloudPayload(),updatedAt:lastLocalWriteAt});
      }
      if(!signedInUser || signedInUser.uid!==user.uid) return;
      localStorage.setItem("mono_cloud_owner",user.uid);
      cloudReady=true;
      cloudUnsubscribe=ref.onSnapshot(doc=>{
        if(!doc.exists)return;
        const data=doc.data(), stamp=Number(data.updatedAt)||0;
        if(stamp<=Math.max(lastLocalWriteAt,lastAppliedAt))return;
        applyCloudData(data);
        setSyncStatus("Synced to your Google account",true);
      },error=>{console.error(error);setSyncStatus("Sync error — check Firebase setup");});
      setSyncStatus("Synced to your Google account",true);
      renderAll();
    } catch(error) {
      console.error("Unable to connect cloud data",error); cloudReady=false;
      setSyncStatus("Cloud sync unavailable");
      toast("Could not sync. Check your Firebase setup and Firestore rules.");
    }
  };
  const configureFirebase = () => {
    const config=window.EXPENSE_TRACKER_FIREBASE_CONFIG;
    if(!window.firebase || !config || !config.apiKey || config.apiKey==="YOUR_API_KEY") return false;
    try {
      const app=window.firebase.apps.length?window.firebase.app():window.firebase.initializeApp(config);
      firebaseAuth=app.auth(); firebaseDb=app.firestore();
      firebaseAuth.onAuthStateChanged(user=>{
        signedInUser=user;
        const button=$("auth-button"), settingsButton=$("settings-auth-button"), email=$("account-email"), status=$("settings-account-status");
        if(user){
          button.textContent="Sign out"; settingsButton.textContent="Sign out"; email.textContent=user.email||"Signed in"; email.classList.remove("hidden");
          status.textContent=`Signed in as ${user.email||"Google account"}`;
          beginCloudSync(user);
        } else {
          cloudReady=false; if(cloudUnsubscribe)cloudUnsubscribe(); cloudUnsubscribe=null;
          button.textContent="Sign in with Google"; settingsButton.textContent="Sign in with Google"; email.classList.add("hidden");
          status.textContent="Not signed in"; setSyncStatus("Sign in to sync your data");
        }
      });
      return true;
    } catch(error){console.error("Firebase initialization error",error);return false;}
  };
  const accountAction = async () => {
    if(!firebaseAuth){toast("Set up Firebase first. Follow the README setup guide.");return;}
    try {
      if(signedInUser){cloudReady=false;if(cloudUnsubscribe)cloudUnsubscribe();cloudUnsubscribe=null;await firebaseAuth.signOut();toast("Signed out");}
      else {const provider=new firebase.auth.GoogleAuthProvider();await firebaseAuth.signInWithPopup(provider);}
    } catch(error){
      console.error("Google sign-in error:",error);
      const messages={
        "auth/unauthorized-domain":"This website domain is not authorized. Add your GitHub Pages domain in Firebase Authentication → Settings → Authorized domains.",
        "auth/operation-not-allowed":"Google sign-in is not enabled. Enable Google in Firebase Authentication → Sign-in method.",
        "auth/popup-blocked":"The sign-in popup was blocked. Allow popups for this website and try again.",
        "auth/popup-closed-by-user":"The Google sign-in window was closed before completing sign-in.",
        "auth/network-request-failed":"Network error. Check your internet connection and try again.",
        "auth/cancelled-popup-request":"Another sign-in window is already open. Close it and try again."
      };
      toast(messages[error.code]||`Google sign-in failed (${error.code||"unknown error"}). Check the browser console for details.`);
    }
  };
  const money = n => new Intl.NumberFormat(currency==="INR"?"en-IN":"en-US",{style:"currency",currency,maximumFractionDigits:0}).format(Number(n)||0);
  const monthKey = d => (d||"").slice(0,7);
  const currentMonth = today.slice(0,7);
  const monthTx = () => transactions.filter(t=>monthKey(t.date)===currentMonth);
  const sum = (arr,type) => arr.filter(t=>!type||t.type===type).reduce((a,t)=>a+Number(t.amount),0);
  const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const dateFmt = d => d ? new Date(d+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}) : "";
  const toast = msg => { $("toast").textContent=msg; $("toast").classList.add("show"); setTimeout(()=>$("toast").classList.remove("show"),2300); };
  const fillCategories = () => { $("tx-category").innerHTML=categories.map(c=>`<option>${c}</option>`).join(""); $("category-filter").innerHTML='<option value="all">All categories</option>'+categories.map(c=>`<option>${c}</option>`).join(""); };
  function go(page){ document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+page)); document.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page)); $("page-name").textContent=page[0].toUpperCase()+page.slice(1); window.scrollTo(0,0); if(page==="transactions")renderTransactions(); }
  document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
  document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.goto)));
  const setTheme = dark => { document.body.classList.toggle("dark",dark); localStorage.setItem("mono_dark",dark?"1":"0"); };
  const toggleTheme=()=>setTheme(!document.body.classList.contains("dark"));
  $("theme-toggle").onclick=toggleTheme; $("settings-theme").onclick=toggleTheme; setTheme(localStorage.getItem("mono_dark")==="1");
  function renderOverview(){
    const tx=monthTx(), income=sum(tx,"income"), expense=sum(tx,"expense"), allIncome=sum(transactions,"income"), allExpense=sum(transactions,"expense");
    $("total-balance").textContent=money(manualBalance); $("total-income").textContent=money(income); $("total-expenses").textContent=money(expense); $("income-month").textContent=money(income); $("savings-rate").textContent=(income?Math.round((income-expense)/income*100):0)+"%"; $("donut-total").textContent=money(expense);
    const cats={}; tx.filter(t=>t.type==="expense").forEach(t=>cats[t.category]=(cats[t.category]||0)+Number(t.amount));
    const sorted=Object.entries(cats).sort((a,b)=>b[1]-a[1]); let offset=0; const total=sorted.reduce((a,x)=>a+x[1],0)||1;
    const stops=sorted.map(([c,v],i)=>{const start=offset;offset+=v/total*100;return `${categoryColors[i%categoryColors.length]} ${start}% ${offset}%`;});
    $("category-donut").style.background=stops.length?`conic-gradient(${stops.join(",")})`:"conic-gradient(#ddd 0 100%)";
    $("category-legend").innerHTML=sorted.slice(0,6).map(([c,v],i)=>`<div class="legend-row"><i class="legend-dot" style="background:${categoryColors[i%categoryColors.length]}"></i>${esc(c)}<b>${Math.round(v/total*100)}%</b></div>`).join("")||'<span class="muted">No spending yet</span>';
    const months=[]; for(let i=5;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const key=d.toISOString().slice(0,7);const list=transactions.filter(t=>monthKey(t.date)===key);months.push({label:d.toLocaleDateString("en",{month:"short"}),income:sum(list,"income"),expense:sum(list,"expense")});}
    const max=Math.max(1,...months.flatMap(m=>[m.income,m.expense]));
    $("cashflow-chart").innerHTML=months.map(m=>`<div class="bar-group"><div class="bar income" style="height:${Math.max(2,m.income/max*100)}%" title="Income ${money(m.income)}"></div><div class="bar expense" style="height:${Math.max(2,m.expense/max*100)}%" title="Expenses ${money(m.expense)}"></div><span class="bar-month">${m.label}</span></div>`).join("");
    $("recent-list").innerHTML=transactions.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(rowHTML).join("")||'<tr><td colspan="5" class="muted">No transactions yet.</td></tr>';
    $("today-label").textContent=new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"}).toUpperCase();
  }
  function rowHTML(t){return `<tr><td><span class="transaction-name">${esc(t.description)}</span><span class="transaction-sub">${esc(t.note||t.category)}</span></td><td><span class="category-tag">${esc(t.category)}</span></td><td>${dateFmt(t.date)}</td><td class="amount ${t.type}">${t.type==="income"?"+":"−"}${money(t.amount)}</td><td class="row-actions"><button class="text-btn action-edit" data-edit="${esc(t.id)}" aria-label="Edit ${esc(t.description)}">Edit</button><button class="text-btn action-delete" data-delete="${esc(t.id)}" aria-label="Delete ${esc(t.description)}">Delete</button></td></tr>`;}
  function renderTransactions(){
    const q=$("search-transactions").value.toLowerCase(),type=$("type-filter").value,cat=$("category-filter").value;
    const list=transactions.filter(t=>(!q||(t.description+" "+t.category+" "+t.note).toLowerCase().includes(q))&&(type==="all"||t.type===type)&&(cat==="all"||t.category===cat)).sort((a,b)=>b.date.localeCompare(a.date));
    $("transaction-list").innerHTML=list.map(t=>`<tr><td><span class="transaction-name">${esc(t.description)}</span><span class="transaction-sub">${esc(t.note||"—")}</span></td><td><span class="category-tag">${esc(t.category)}</span></td><td>${dateFmt(t.date)}</td><td>${t.type==="income"?"Income":"Expense"}</td><td class="amount ${t.type}">${t.type==="income"?"+":"−"}${money(t.amount)}</td><td><button class="text-btn" data-edit="${t.id}">Edit</button> <button class="text-btn" data-delete="${t.id}">Delete</button></td></tr>`).join("");
    $("transactions-empty").classList.toggle("hidden",list.length>0);
    bindTransactionActions();
  }
  function bindTransactionActions(){
    document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openTransaction(b.dataset.edit));
    document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>{
      if(confirm("Delete this transaction? This cannot be undone.")){
        transactions=transactions.filter(t=>t.id!==b.dataset.delete);
        save();renderAll();toast("Transaction deleted");
      }
    });
  }
  function renderBudgets(){
    const tx=monthTx().filter(t=>t.type==="expense"), spent=tx.reduce((a,t)=>a+t.amount,0), limits=budgets.reduce((a,b)=>a+b.limit,0);
    $("budget-summary").innerHTML=`<div class="summary-box"><span>Total budget</span><strong>${money(limits)}</strong></div><div class="summary-box"><span>Total spent</span><strong>${money(spent)}</strong></div><div class="summary-box"><span>Remaining</span><strong>${money(limits-spent)}</strong></div>`;
    $("budget-list").innerHTML=budgets.map(b=>{const used=tx.filter(t=>t.category===b.category).reduce((a,t)=>a+t.amount,0),pct=used/b.limit*100;return `<div class="budget-card"><div class="budget-card-head"><h3>${esc(b.category)}</h3><button class="text-btn" data-budget-delete="${b.id}">Remove</button></div><p>${money(used)} spent of ${money(b.limit)}</p><div class="progress"><span class="${pct>100?"over":""}" style="width:${Math.min(100,pct)}%"></span></div><div class="budget-numbers"><span>${Math.round(pct)}% used</span><span>${money(Math.max(0,b.limit-used))} left</span></div></div>`;}).join("")||'<div class="empty-state">No budgets yet. Create one to start planning.</div>';
    document.querySelectorAll("[data-budget-delete]").forEach(b=>b.onclick=()=>{budgets=budgets.filter(x=>x.id!==b.dataset.budgetDelete);save();renderBudgets();});
  }
  function renderGoals(){
    $("goal-list").innerHTML=goals.map(g=>{const pct=g.target?g.saved/g.target*100:0;return `<div class="goal-card"><div class="goal-head"><div class="goal-icon">${esc(g.icon||"◎")}</div><button class="text-btn" data-goal-delete="${g.id}">Remove</button></div><h3 style="margin-top:15px">${esc(g.name)}</h3><p>You're making progress. Keep going.</p><div class="goal-amount">${money(g.saved)} <span class="muted">/ ${money(g.target)}</span></div><div class="progress"><span style="width:${Math.min(100,pct)}%"></span></div><div class="goal-actions"><span class="muted">${Math.round(pct)}% completed</span><button class="small-btn" data-contribute="${g.id}">＋ Add savings</button></div></div>`;}).join("")||'<div class="empty-state">No savings goals yet. Create your first goal.</div>';
    document.querySelectorAll("[data-goal-delete]").forEach(b=>b.onclick=()=>{goals=goals.filter(g=>g.id!==b.dataset.goalDelete);save();renderGoals();});
    document.querySelectorAll("[data-contribute]").forEach(b=>b.onclick=()=>{const g=goals.find(x=>x.id===b.dataset.contribute),n=Number(prompt("How much would you like to add?"));if(n>0){g.saved+=n;save();renderGoals();toast("Savings updated");}});
  }
  function renderAnalytics(){
    const tx=monthTx(), expenses=tx.filter(t=>t.type==="expense"),income=sum(tx,"income"),spent=sum(tx,"expense"),cats={};
    expenses.forEach(t=>cats[t.category]=(cats[t.category]||0)+t.amount);
    $("net-flow").textContent=money(income-spent);$("avg-expense").textContent=money(expenses.length?spent/expenses.length:0);$("largest-expense").textContent=money(Math.max(0,...expenses.map(t=>t.amount)));
    const entries=Object.entries(cats).sort((a,b)=>b[1]-a[1]),max=entries[0]?.[1]||1;
    $("analytics-categories").innerHTML=entries.map(([c,v])=>`<div class="analytics-row"><span>${esc(c)}</span><div class="progress"><span style="width:${v/max*100}%"></span></div><strong>${money(v)}</strong></div>`).join("")||'<span class="muted">No expenses recorded this month.</span>';
  }
  function renderAll(){save();renderOverview();renderTransactions();bindTransactionActions();renderBudgets();renderGoals();renderAnalytics();$("currency-setting").value=currency;}
  function openTransaction(id){
    const t=transactions.find(x=>x.id===id);$("transaction-modal-title").textContent=t?"Edit transaction":"Add transaction";$("transaction-id").value=t?.id||"";
    $("tx-description").value=t?.description||"";$("tx-amount").value=t?.amount||"";$("tx-type").value=t?.type||"expense";$("tx-category").value=t?.category||"Food & Dining";$("tx-date").value=t?.date||today;$("tx-note").value=t?.note||"";
    $("modal-backdrop").classList.remove("hidden");
  }
  const closeTx=()=>$("modal-backdrop").classList.add("hidden");
  $("add-transaction").onclick=$("add-transaction-top").onclick=()=>openTransaction();
  document.querySelectorAll("[data-close]").forEach(b=>b.onclick=closeTx);
  $("modal-backdrop").addEventListener("click",e=>{if(e.target===$("modal-backdrop"))closeTx();});
  $("transaction-form").onsubmit=e=>{e.preventDefault();const id=$("transaction-id").value;const item={id:id||("t"+Date.now()),description:$("tx-description").value.trim(),amount:Number($("tx-amount").value),type:$("tx-type").value,category:$("tx-category").value,date:$("tx-date").value,note:$("tx-note").value.trim()};if(id)transactions=transactions.map(t=>t.id===id?item:t);else transactions.unshift(item);closeTx();renderAll();toast(id?"Transaction updated":"Transaction added");};
  function openSimple(mode){
    simpleMode=mode;const fields=$("simple-fields");
    if(mode==="budget"){$("simple-title").textContent="Create budget";$("simple-eyebrow").textContent="SPENDING CONTROL";fields.innerHTML=`<label>Category<select name="category">${categories.filter(c=>!["Salary","Freelance"].includes(c)).map(c=>`<option>${c}</option>`).join("")}</select></label><label>Monthly limit<input name="limit" type="number" min="1" required placeholder="e.g. 5000"></label>`;}
    else{$("simple-title").textContent="Create savings goal";$("simple-eyebrow").textContent="FUTURE YOU";fields.innerHTML=`<label>Goal name<input name="name" required placeholder="e.g. Emergency fund"></label><div class="form-row"><label>Target amount<input name="target" type="number" min="1" required></label><label>Already saved<input name="saved" type="number" min="0" value="0"></label></div>`;}
    $("simple-backdrop").classList.remove("hidden");
  }
  const closeSimple=()=>$("simple-backdrop").classList.add("hidden");
  $("add-budget").onclick=()=>openSimple("budget");$("add-goal").onclick=()=>openSimple("goal");document.querySelectorAll("[data-close-simple]").forEach(b=>b.onclick=closeSimple);
  $("simple-form").onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));if(simpleMode==="budget")budgets.push({id:"b"+Date.now(),category:data.category,limit:Number(data.limit)});else goals.push({id:"g"+Date.now(),name:data.name,target:Number(data.target),saved:Number(data.saved)||0,icon:"◎"});closeSimple();renderAll();toast("Saved successfully");};
  $("search-transactions").oninput=renderTransactions;$("type-filter").onchange=renderTransactions;$("category-filter").onchange=renderTransactions;
  function exportCSV(){const rows=[["Description","Amount","Type","Category","Date","Note"],...transactions.map(t=>[t.description,t.amount,t.type,t.category,t.date,t.note])];const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="expense-tracker-transactions.csv";a.click();URL.revokeObjectURL(url);toast("CSV exported");}
  $("export-csv").onclick=$("settings-export").onclick=exportCSV;
  $("currency-setting").onchange=e=>{currency=e.target.value;localStorage.setItem("mono_currency",currency);renderAll();toast("Currency updated");};
  $("balance-setting").value=manualBalance;
  $("save-balance").onclick=()=>{const value=Number($("balance-setting").value);if(!Number.isFinite(value)||value<0){toast("Enter a valid balance");return;}manualBalance=value;localStorage.setItem("mono_balance",JSON.stringify(manualBalance));renderOverview();toast("Total balance updated");};
  $("reset-data").onclick=()=>{if(confirm("This will permanently delete all transactions, budgets, goals and your manual balance stored in this browser. Continue?")){transactions=[];budgets=[];goals=[];manualBalance=0;localStorage.setItem("mono_balance","0");$("balance-setting").value=0;renderAll();toast("All local data reset");}};
  $("auth-button").onclick=accountAction; $("settings-auth-button").onclick=accountAction;
  if(!configureFirebase()) setSyncStatus("Firebase setup required to enable Google sync");
  window.addEventListener("online",()=>{if(signedInUser&&cloudReady)scheduleCloudSave();});
  fillCategories();renderAll();
  if("serviceWorker" in navigator && (location.protocol==="https:"||location.hostname==="localhost")) navigator.serviceWorker.register("./service-worker.js").catch(()=>{});
  let deferredPrompt=null;window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;const btn=document.createElement("button");btn.className="secondary-btn";btn.textContent="Install app";btn.id="install-app";$("top-actions")?.append(btn);btn.onclick=async()=>{deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;btn.remove();};});
})();
