// Mağaza ekranı: aksesuar satın al/tak, renk değiştir, sticker al ve yapıştır.
import { SHOP, STICKERS, PALETTE, COLOR_PRICE, itemOf, lookOf, saveProfile } from './profile.js';

const $ = (id) => document.getElementById(id);
const TABS = [...Object.keys(SHOP), 'stickers'];
const TAB_NAME = { ...Object.fromEntries(Object.entries(SHOP).map(([k, v]) => [k, v.name])), stickers: 'Sticker' };
const TAB_ICON = { helmet: '⛑️', goggles: '🥽', gloves: '🧤', jacket: '🧥', skis: '🎿', stickers: '✨' };

export function createShop({ profile, world, getColor, onChange, toast }) {
  let tab = 'helmet';
  let open = false;

  const refreshPreview = () => {
    world.setPreview(lookOf(profile), getColor());
    if (!world.assets.ready) world.assets.promise.then(() => { if (open) world.setPreview(lookOf(profile), getColor()); });
  };
  const changed = () => { saveProfile(profile); render(); refreshPreview(); onChange(); };
  const spend = (price) => {
    if (profile.gold < price) { toast(`Yetersiz altın: ${price - profile.gold} 🪙 daha lazım`); return false; }
    profile.gold -= price; return true;
  };

  function render() {
    $('shopGold').textContent = profile.gold;
    $('shopTabs').innerHTML = TABS.map((t) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${TAB_ICON[t]} ${TAB_NAME[t]}</button>`).join('');
    $('shopTabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; render(); }; });
    const list = $('shopList');
    const colors = $('shopColors');
    if (tab === 'stickers') {
      colors.innerHTML = '';
      const ap = profile.applied;
      list.innerHTML = '<p class="small">Sticker al, sonra kaskına veya kayaklarına yapıştır (her birine en fazla 3).</p>' + STICKERS.map((st) => {
        const own = profile.stickers.includes(st.id);
        const onH = (ap.helmet || []).includes(st.id), onS = (ap.skis || []).includes(st.id);
        return `<div class="shopItem st"><span class="emo">${st.e}</span><span class="nm">${st.name}</span>` +
          (own ? `<button data-a="helmet" data-s="${st.id}" class="${onH ? 'on' : ''}">⛑️ ${onH ? 'Kaskta ✓' : 'Kaska'}</button><button data-a="skis" data-s="${st.id}" class="${onS ? 'on' : ''}">🎿 ${onS ? 'Kayakta ✓' : 'Kayağa'}</button>`
            : `<button data-buy="${st.id}">${st.price} 🪙</button>`) + '</div>';
      }).join('');
      list.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => {
        const st = STICKERS.find((x) => x.id === b.dataset.buy);
        if (!spend(st.price)) return;
        profile.stickers.push(st.id); changed();
      }; });
      list.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => {
        const where = b.dataset.a, id = b.dataset.s;
        const arr = profile.applied[where] || (profile.applied[where] = []);
        const i = arr.indexOf(id);
        if (i >= 0) arr.splice(i, 1);
        else { if (arr.length >= 3) arr.shift(); arr.push(id); }
        changed();
      }; });
      return;
    }
    const cat = SHOP[tab];
    const eq = profile.equip[tab];
    list.innerHTML = cat.items.map((it) => {
      const own = profile.owned[tab].includes(it.id);
      const on = eq === it.id;
      return `<div class="shopItem ${on ? 'eq' : ''}"><span class="nm">${it.name}</span>` +
        (on ? '<span class="tag">Takılı ✓</span>' : own ? `<button data-eq="${it.id}">Tak</button>` : `<button data-buy="${it.id}">${it.price} 🪙</button>`) + '</div>';
    }).join('');
    list.querySelectorAll('[data-eq]').forEach((b) => { b.onclick = () => { profile.equip[tab] = b.dataset.eq; changed(); }; });
    list.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => {
      const it = itemOf(tab, b.dataset.buy);
      if (!spend(it.price)) return;
      profile.owned[tab].push(it.id); profile.equip[tab] = it.id;
      toast(`${it.name} alındı!`);
      changed();
    }; });
    // renk: takılı parça için
    const key = tab + ':' + eq;
    const owned = profile.ownedColors[key] || [];
    const cur = profile.colors[key] || null;
    colors.innerHTML = `<div class="small">${itemOf(tab, eq).name} rengi (yeni renk ${COLOR_PRICE} 🪙):</div><div class="swatches">` +
      `<button data-c="" class="sw def ${cur ? '' : 'on'}" title="Varsayılan">↺</button>` +
      PALETTE.map((c) => `<button data-c="${c}" class="sw ${cur === c ? 'on' : ''} ${owned.includes(c) ? 'own' : ''}" style="background:${c}"></button>`).join('') + '</div>';
    colors.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => {
      const c = b.dataset.c;
      if (!c) { delete profile.colors[key]; changed(); return; }
      if (!owned.includes(c)) {
        if (!spend(COLOR_PRICE)) return;
        profile.ownedColors[key] = owned.concat(c);
      }
      profile.colors[key] = c; changed();
    }; });
  }

  return {
    get open() { return open; },
    show() { open = true; render(); refreshPreview(); },
    hide() { open = false; world.setPreview(null); },
    render,
  };
}
