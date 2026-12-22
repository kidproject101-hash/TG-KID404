(() => {
  const $ = (s) => document.querySelector(s);
  const STEPS = ['config', 'qr', 'phone', 'code', 'password'];
  let codeLen = 5;
  let hasConfig = false;
  let addingExtraAccount = false;
  let exporting = false;
  let lastExportDir = '';
  let authInitialized = false;

  const step = (n) => {
    STEPS.forEach((k) => $('#st-' + k).classList.toggle('hidden', k !== n));
    if (n !== 'qr') window.tg.auth.cancelQr();
    $('#cancelAddQr').classList.toggle('hidden', !addingExtraAccount);
    $('#cancelAddPhone').classList.toggle('hidden', !addingExtraAccount);
  };

  const setErr = (sel, msg) => {
    const el = $(sel);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
  };

  const setBusy = (btn, busy, label, busyLabel) => {
    btn.disabled = busy;
    btn.textContent = busy ? busyLabel : label;
  };

  async function completeAuth(payload) {
    addingExtraAccount = false;
    window.tg.auth.cancelQr();
    await window.tgApp.onSignedIn(payload);
  }

  function showPassword(hint, err) {
    $('#pwdDesc').textContent = hint
      ? `Enter your cloud password (hint: ${hint}).`
      : 'Your account is protected by a cloud password.';
    $('#pwd').value = '';
    setErr('#pwdErr', err || '');
    step('password');
    $('#pwd').focus();
  }

  function startQrLogin() {
    $('#login').classList.remove('hidden');
    step('qr');
    $('#qrImg').removeAttribute('src');
    $('#qrStatus').textContent = 'Connecting to Telegram...';
    setErr('#qrErr', '');
    $('#qrRetry').classList.add('hidden');
    window.tg.auth.startQr();
  }

  function openConfig(allowBack, apiId) {
    $('#login').classList.remove('hidden');
    if (apiId) $('#apiId').value = apiId;
    setErr('#cfgErr', '');
    $('#cfgBack').classList.toggle('hidden', !allowBack);
    step('config');
    (apiId ? $('#apiHash') : $('#apiId')).focus();
  }

  function cancelAddAccount() {
    addingExtraAccount = false;
    window.tg.auth.cancelQr();
    $('#login').classList.add('hidden');
  }

  async function ensureAuthBooted() {
    if (authInitialized) return;
    authInitialized = true;

    window.tg.auth.onQrEvent((evt) => {
      if (evt.type === 'status') {
        $('#qrStatus').textContent = evt.message || '';
        setErr('#qrErr', '');
      } else if (evt.type === 'qr') {
        $('#qrImg').src = evt.dataUrl;
        $('#qrStatus').textContent = 'Scan with Telegram on your phone';
        setErr('#qrErr', '');
        $('#qrRetry').classList.add('hidden');
      } else if (evt.type === 'password') {
        showPassword(evt.hint, evt.error);
      } else if (evt.type === 'success') {
        completeAuth(evt);
      } else if (evt.type === 'error') {
        $('#qrStatus').textContent = '';
        setErr('#qrErr', evt.message || 'QR login failed.');
        $('#qrRetry').classList.remove('hidden');
      }
    });

    const st = await window.tg.auth.status();
    hasConfig = !st.needsConfig;
    if (st.authorized) {
      await completeAuth(st);
    } else if (st.needsConfig) {
      openConfig(false, st.apiId);
    } else {
      startQrLogin();
      if (st.error) setErr('#qrErr', st.error);
    }
  }

  // Called whenever the user opens Split or Full Ghost mode
  window.onPanelVisible = () => {
    ensureAuthBooted();
  };

  // ---------- Bulk Export Modal ----------
  function setupExportModal() {
    const dlg = $('#exportDlg');

    window.tg.client.onExportProgress((p) => {
      const box = $('#expStatus');
      box.classList.remove('hidden');
      box.textContent = p.message || `Processed ${p.fetched || 0} messages (${p.mediaSaved || 0} files)...`;
    });

    $('#exportBtn').onclick = () => {
      const c = window.tgApp.curChat();
      if (!c) return;
      if (c.protected) {
        return window.tgApp.toast('Saving content is disabled by this group/channel owner.');
      }
      exporting = false;
      lastExportDir = '';
      $('#expTitle').textContent = `Save / Export "${c.name}"`;
      $('#expStatus').classList.add('hidden');
      $('#expOpenDir').classList.add('hidden');
      setErr('#expErr', '');
      $('#expStart').disabled = false;
      $('#expStart').textContent = 'Start Export';
      $('#expCancel').textContent = 'Close';
      dlg.classList.remove('hidden');
    };

    $('#expStart').onclick = async () => {
      const c = window.tgApp.curChat();
      if (!c || exporting) return;
      exporting = true;
      lastExportDir = '';
      setErr('#expErr', '');
      $('#expOpenDir').classList.add('hidden');
      $('#expStart').disabled = true;
      $('#expStart').textContent = 'Exporting...';
      $('#expCancel').textContent = 'Stop Export';
      $('#expStatus').classList.remove('hidden');
      $('#expStatus').textContent = 'Starting export...';

      const res = await window.tg.client.exportChat({
        chatId: c.id,
        limit: Number($('#expLimit').value),
        includeMedia: $('#expMedia').checked
      });

      exporting = false;
      $('#expStart').disabled = false;
      $('#expStart').textContent = 'Start Export';
      $('#expCancel').textContent = 'Close';

      if (!res.ok) {
        if (res.canceled) {
          $('#expStatus').textContent = 'Export canceled.';
        } else {
          $('#expStatus').classList.add('hidden');
          setErr('#expErr', res.error || 'Export failed.');
        }
        return;
      }

      lastExportDir = res.exportDir;
      const skipNote = res.skippedProtected ? ` (${res.skippedProtected} protected messages skipped)` : '';
      $('#expStatus').textContent = `Done! Saved ${res.messagesCount} messages and ${res.mediaCount} media files to:\n${res.exportDir}${skipNote}`;
      $('#expOpenDir').classList.remove('hidden');
      window.tgApp.toast(`Exported ${res.messagesCount} messages & ${res.mediaCount} files`);
    };

    $('#expOpenDir').onclick = () => {
      if (lastExportDir) window.tg.client.openFolder(lastExportDir);
    };

    $('#expCancel').onclick = async () => {
      if (exporting) {
        await window.tg.client.cancelExport();
        return;
      }
      dlg.classList.add('hidden');
    };
  }

  window.ready.then(() => {
    setupExportModal();
    if (window.tgApp.state.layoutMode !== 'web') {
      ensureAuthBooted();
    }

    $('#cfgSave').onclick = async () => {
      setErr('#cfgErr', '');
      const btn = $('#cfgSave');
      setBusy(btn, true, 'SAVE & CONTINUE', 'SAVING...');
      const res = await window.tg.auth.saveConfig({
        apiId: $('#apiId').value,
        apiHash: $('#apiHash').value
      });
      setBusy(btn, false, 'SAVE & CONTINUE', 'SAVING...');
      if (!res.ok) return setErr('#cfgErr', res.error);
      hasConfig = true;
      if (window.tgApp.state.user && !addingExtraAccount) {
        $('#login').classList.add('hidden');
        window.tgApp.toast('API settings saved');
      } else {
        startQrLogin();
      }
    };
    $('#apiId').onkeydown = (e) => { if (e.key === 'Enter') $('#apiHash').focus(); };
    $('#apiHash').onkeydown = (e) => { if (e.key === 'Enter') $('#cfgSave').click(); };
    $('#cfgBack').onclick = () => {
      if (window.tgApp.state.user && !addingExtraAccount) $('#login').classList.add('hidden');
      else startQrLogin();
    };
    $('#openCfg').onclick = async () => {
      const st = await window.tg.auth.status();
      openConfig(hasConfig, st.apiId);
    };
    $('#apiCfgMenu').onclick = async () => {
      const st = await window.tg.auth.status();
      openConfig(true, st.apiId);
    };
    $('#qrRetry').onclick = () => startQrLogin();

    $('#addAccountBtn').onclick = () => {
      addingExtraAccount = true;
      $('#phone').value = '';
      startQrLogin();
    };
    $('#cancelAddQr').onclick = cancelAddAccount;
    $('#cancelAddPhone').onclick = cancelAddAccount;

    $('#toPhone').onclick = () => { setErr('#phoneErr', ''); step('phone'); $('#phone').focus(); };
    $('#toQr').onclick = () => startQrLogin();

    $('#phone').onkeydown = (e) => { if (e.key === 'Enter') $('#phoneNext').click(); };
    $('#phoneNext').onclick = async () => {
      setErr('#phoneErr', '');
      const p = $('#phone').value.trim();
      if (p.replace(/\D/g, '').length < 6) {
        setErr('#phoneErr', 'Enter a valid phone number with country code (e.g. +85512345678).');
        return $('#phone').focus();
      }
      const btn = $('#phoneNext');
      setBusy(btn, true, 'NEXT', 'SENDING...');
      const res = await window.tg.auth.sendCode(p);
      setBusy(btn, false, 'NEXT', 'SENDING...');
      if (!res.ok) return setErr('#phoneErr', res.error);
      codeLen = res.length || 5;
      $('#phoneShow').textContent = res.phone;
      $('#codeDesc').textContent = res.delivery || 'Enter the verification code Telegram sent you.';
      $('#code').value = '';
      setErr('#codeErr', '');
      step('code');
      $('#code').focus();
    };

    const submitCode = async () => {
      setErr('#codeErr', '');
      const c = $('#code').value.replace(/\D/g, '');
      if (!c) return setErr('#codeErr', 'Please enter the verification code.');
      const btn = $('#codeNext');
      setBusy(btn, true, 'VERIFY', 'VERIFYING...');
      const res = await window.tg.auth.signIn(c);
      setBusy(btn, false, 'VERIFY', 'VERIFYING...');
      if (res.status === 'ok') return completeAuth(res);
      if (res.status === 'password') return showPassword(res.hint);
      setErr('#codeErr', res.error || 'Could not verify code.');
      $('#code').focus();
    };
    $('#codeNext').onclick = submitCode;
    $('#code').onkeydown = (e) => { if (e.key === 'Enter') submitCode(); };
    $('#code').oninput = (e) => {
      e.target.value = e.target.value.replace(/\D/g, '');
      if (e.target.value.length === codeLen) submitCode();
    };
    $('#resendCode').onclick = async () => {
      setErr('#codeErr', '');
      const res = await window.tg.auth.resendCode();
      if (!res.ok) return setErr('#codeErr', res.error);
      codeLen = res.length || codeLen;
      $('#codeDesc').textContent = res.delivery || 'A new code has been sent.';
    };
    $('#codeBack').onclick = () => { setErr('#phoneErr', ''); step('phone'); $('#phone').focus(); };

    const submitPwd = async () => {
      setErr('#pwdErr', '');
      const pw = $('#pwd').value;
      if (!pw) return setErr('#pwdErr', 'Please enter your 2FA password.');
      const btn = $('#pwdNext');
      setBusy(btn, true, 'SIGN IN', 'CHECKING...');
      const res = await window.tg.auth.checkPassword(pw);
      setBusy(btn, false, 'SIGN IN', 'CHECKING...');
      if (res.status === 'ok') return completeAuth(res);
      setErr('#pwdErr', res.error || 'Incorrect password.');
      $('#pwd').focus();
    };
    $('#pwdNext').onclick = submitPwd;
    $('#pwd').onkeydown = (e) => { if (e.key === 'Enter') submitPwd(); };
    $('#pwdBack').onclick = () => startQrLogin();

    $('#logout').onclick = async () => {
      const res = await window.tg.auth.logout();
      if (res.hasRemaining) {
        await completeAuth(res);
        window.tgApp.toast(`Switched to ${res.user.displayName}`);
      } else {
        window.tgApp.onSignedOut();
        if (hasConfig) startQrLogin();
        else openConfig(false);
      }
    };
  });
})();
