import {recovery} from './recovery-core.mjs';
import {config} from './recovery-config.mjs';
const byId = id => document.getElementById(id);
const address = byId('address'), confirm = byId('confirm-address');
const request = byId('request'), change = byId('change');
const requestButton = request.querySelector('button'), changeButton = change.querySelector('button');
if (config.redirectTo && location.href === config.redirectTo && location.protocol === 'https:') {
  const {auth} = globalThis.supabase.createClient(config.url, config.key, {auth:{
    persistSession:false, autoRefreshToken:false, detectSessionInUrl:false
  }});
  const recover = recovery(auth, config.redirectTo);
  requestButton.disabled = changeButton.disabled = false;
  request.addEventListener('submit', async e => {
    e.preventDefault();
    if(requestButton.disabled) return;
    requestButton.disabled = true;
    const email = address.value.trim();
    confirm.value = email;
    byId('notice').textContent = await recover.request(email);
    setTimeout(() => { requestButton.disabled = false; }, 60000);
  });
  change.addEventListener('submit', async e => {
    e.preventDefault();
    if(changeButton.disabled) return;
    changeButton.disabled = true;
    const p=byId('password'), a=byId('again');
    let success=false;
    try {
      const message = await recover.change(confirm.value,byId('token').value,p.value,a.value);
      success=message===null;
      byId('status').textContent = message ?? 'パスワードを変更しました。元の掲示板でログインし直してください。';
      if(success){ change.reset(); change.hidden = true; request.hidden = true; byId('notice').textContent = ''; }
    } finally {
      p.value=a.value='';
      changeButton.disabled = success;
    }
  });
} else {
  byId('status').textContent = '再設定ページは準備中です。';
}
