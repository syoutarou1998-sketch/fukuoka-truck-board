export const requestNotice = '登録済みのアドレスの場合は、再設定コードが届きます。届かない場合は、入力したアドレスと迷惑メールを確認して、少し待ってからお試しください。';
export function recovery(auth, redirectTo) {
  return {
    async request(email) {
      // Do not reveal whether a specific email address has an account.
      try { await auth.resetPasswordForEmail(email.trim(), {redirectTo}); } catch {}
      return requestNotice;
    },
    async change(email, token, password, again) {
      email = email.trim();
      if (!/^\d{6,10}$/.test(token)) return 'メールの再設定コードを入力してください。';
      if (password.length < 12 || password.length > 72 || new TextEncoder().encode(password).length > 72)
        return '新しいパスワードは12文字以上にしてください（最大72バイト）。';
      if (password !== again) return '確認用のパスワードが一致していません。';
      let verified = false;
      try {
        const {data,error} = await auth.verifyOtp({email, token, type:'recovery'});
        if (error || !data?.session || data.user?.email?.toLowerCase() !== email.toLowerCase())
          return 'コードを確認できません。メールアドレスとコードを確認するか、コードを取り直してください。';
        verified = true;
        const result = await auth.updateUser({password});
        if (result.error) return 'パスワードを変更できませんでした。新しいコードを取り直して、別のパスワードでお試しください。';
        return null;
      } catch {
        return verified ? '変更結果を確認できませんでした。新しいパスワードでログインを試し、入れない場合はコードを取り直してください。' :
          'コードを確認できませんでした。接続を確認して、もう一度お試しください。';
      } finally {
        try { await auth.signOut({scope:'local'}); } catch {}
      }
    }
  };
}
