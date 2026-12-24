{
/* The "Request a demo" form of the AR and EN pages. Posts to /api/demo-request;
   success is shown only when the server confirms that the email was accepted.
   A file of its own that runs first: the page's motion comes from other hosts,
   and one that fails or does not answer must not keep the form from working.
   The button ships disabled in the HTML and is enabled only once this is ready,
   so a missing script never turns into a silent page reload. */
const f = document.getElementById('f');
const done = document.getElementById('done');
const fail = document.getElementById('fail');
const check = document.getElementById('check');
const send = f.querySelector('button[type="submit"]');
// A number copied from a chat or a contact may carry direction marks that nobody sees.
const plainPhone = v => v.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) & 0xF));
let sending = false;
// The answer stands below the button, which a phone may have at its lower edge.
const show = answer => { answer.hidden = false; answer.scrollIntoView({ block: 'nearest' }); };
f.addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  done.hidden = true; fail.hidden = true; check.hidden = true;
  let wrong = null;
  f.querySelectorAll('input[required],select[required]').forEach(i => {
    const v = i.value.trim();
    let bad = !v;
    if (!bad && i.type === 'email') bad = !/^\S+@\S+\.\S+$/.test(v);
    if (!bad && i.type === 'tel') {
      const n = plainPhone(v).trim(), count = n.replace(/\D/g, '').length;
      bad = !/^[+\d\s()-]+$/.test(n) || count < 7 || count > 15;
    }
    i.setAttribute('aria-invalid', bad);
    if (bad && !wrong) wrong = i;
  });
  // What is wrong stands at the first field that needs a hand.
  if (wrong) {
    check.textContent = check.dataset[wrong.value.trim() ? wrong.type : 'empty'];
    wrong.after(check); check.hidden = false; wrong.focus();
    return;
  }
  const body = Object.fromEntries(new FormData(f));
  body.phone = plainPhone(body.phone);
  body.lang = document.documentElement.lang.startsWith('en') ? 'en' : 'ar';
  body.from = new URLSearchParams(location.search).get('from') || '';
  sending = true; send.disabled = true; send.setAttribute('aria-busy', 'true');
  let sent = false;
  try {
    const res = await fetch('/api/demo-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) throw new Error(String(res.status));
    sent = true; f.reset(); show(done);
  } catch {
    show(fail);
  } finally {
    // Once sent, the button waits for a new request: one more press on the
    // empty form would put an error where the answer stands.
    sending = false; send.disabled = sent; send.removeAttribute('aria-busy');
  }
});
f.addEventListener('input', () => { if (!sending) send.disabled = false; });
send.disabled = false;

/* A guest of an event who changes the language stays one, and stays at the form. */
if (new URLSearchParams(location.search).has('from')) document.querySelector('nav .lang').href += location.search + '#book';
}
