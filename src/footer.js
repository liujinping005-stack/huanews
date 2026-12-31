// 网页最下面的按钮：内置的三个可以收起来，另外可以自己添加
import { fail, clean, getSetting, setSetting } from './util.js';

const BUILTIN = ['ai', 'submit', 'about'];

export async function getFooter(env) {
  return { hide: [], buttons: [], ...(await getSetting(env, 'footer', {})) };
}

export async function saveFooter(env, body) {
  const hide = BUILTIN.filter((x) => Array.isArray(body.hide) && body.hide.includes(x));
  const buttons = (Array.isArray(body.buttons) ? body.buttons : []).slice(0, 10).map((b) => {
    const label = clean(b?.label, 30);
    let url = clean(b?.url, 300);
    if (url && !/^(https?:\/\/|#\/|mailto:)/i.test(url)) {
      if (!/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(url)) fail(400, 'bad_input');
      url = `https://${url}`;
    }
    if (!label || !url) fail(400, 'bad_input');
    return { label, url };
  });
  await setSetting(env, 'footer', { hide, buttons });
  return { hide, buttons };
}
