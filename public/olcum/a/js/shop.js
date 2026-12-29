// Mağaza ekranı: aksesuar satın al/tak, renk değiştir, sticker al ve yapıştır.
import { SHOP, STICKERS, PALETTE, COLOR_PRICE, itemOf, lookOf, saveProfile } from './profile.js';

const $ = (id) => document.getElementById(id);
const TABS = [...Object.keys(SHOP), 'stickers'];
const TAB_NAME = { ...Object.fromEntries(Object.entries(SHOP).map(([k, v]) => [k, v.name])), stickers: 'Sticker' };
const TAB_ICON = { helmet: '⛑️', goggles: '🥽', gloves: '🧤', jacket: '🧥', skis: '🎿', stickers: '✨' };

export function createShop({ profile, world, getColor, onChange, toast }) {
  let tab = 'helmet';
  let open = false;
  // deneme (almadan önizleme): {item, color, sticker}; sekme değişince veya alınca sıfırlanır
  let trial = {};

  const previewLook = () => {
    const L = lookOf(profile);
    if (tab !== 'stickers') {
      const id = trial.item || profile.equip[tab];
      L[tab] = { id, color: trial.color || profile.colors[tab + ':' + id] || null };
      if (tab === 'jacket') L.jacketAccent = itemOf('jacket', id).accent || '#ebebeb';
    } else if (trial.sticker) {
      const e = STICKERS.find((x) => x.id === trial.sticker)?.e;
      if (e && !L.stickers.helmet.includes(e)) L.stickers.helmet = L.stickers.helmet.concat(e).slice(-3);
    }
    return L;
  };
  const refreshPreview = () => {
    world.setPreview(previewLook(), getColor());
    if (!world.assets.ready) world.assets.promise.then(() => { if (open) world.setPreview(previewLook(), getColor()); });
  };
  const changed = () => { trial = {}; saveProfile(profile); render(); refreshPreview(); onChange(); };
  const tryOn = (t) => { trial = t; render(); refreshPreview(); };
  const spend = (price) => {
    if (profile.gold < price) { toast(`Yetersiz altın: ${price - profile.gold} 🪙 daha lazım`); return false; }
    profile.gold -= price; return true;
  };

  function render() {
    $('shopGold').textContent = profile.gold;
    $('shopTabs').innerHTML = TABS.map((t) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${TAB_ICON[t]} ${TAB_NAME[t]}</button>`).join('');
    $('shopTabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; trial = {}; render(); refreshPreview(); }; });
    const list = $('shopList');
    const colors = $('shopColors');
    if (tab === 'stickers') {
      colors.innerHTML = '';
      const ap = profile.applied;
      list.innerHTML = '<p class="small">Stickera dokun, kaskında dene. Aldıktan sonra kaskına veya kayaklarına yapıştır (her birine en fazla 3).</p>' + STICKERS.map((st) => {
        const own = profile.stickers.includes(st.id);
        const onH = (ap.helmet || []).includes(st.id), onS = (ap.skis || []).includes(st.id);
        const tr = trial.sticker === st.id;
        return `<div class="shopItem st ${tr ? 'try' : ''}" ${own ? '' : `data-try="${st.id}"`}><span class="emo">${st.e}</span><span class="nm">${st.name}${tr ? ' <small>👀 kaskta deneniyor</small>' : ''}</span>` +
          (own ? `<button data-a="helmet" data-s="${st.id}" class="${onH ? 'on' : ''}">⛑️ ${onH ? 'Kaskta ✓' : 'Kaska'}</button><button data-a="skis" data-s="${st.id}" class="${onS ? 'on' : ''}">🎿 ${onS ? 'Kayakta ✓' : 'Kayağa'}</button>`
            : `<button data-buy="${st.id}">${st.price} 🪙</button>`) + '</div>';
      }).join('');
      list.querySelectorAll('[data-try]').forEach((r) => { r.onclick = () => tryOn(trial.sticker === r.dataset.try ? {} : { sticker: r.dataset.try }); });
      list.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = (ev) => {
        ev.stopPropagation();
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
    list.innerHTML = '<p class="small">Parçaya dokun, kayakçının üstünde dene. Beğenirsen satın al.</p>' + cat.items.map((it) => {
      const own = profile.owned[tab].includes(it.id);
      const on = eq === it.id;
      const tr = trial.item === it.id;
      return `<div class="shopItem ${on ? 'eq' : ''} ${tr ? 'try' : ''}" ${on ? '' : `data-try="${it.id}"`}><span class="nm">${it.name}${tr ? ' <small>👀 deneniyor</small>' : ''}</span>` +
        (on ? '<span class="tag">Takılı ✓</span>' : own ? `<button data-eq="${it.id}">Tak</button>` : `<button data-buy="${it.id}">${it.price} 🪙</button>`) + '</div>';
    }).join('');
    list.querySelectorAll('[data-try]').forEach((r) => { r.onclick = () => tryOn(trial.item === r.dataset.try ? {} : { item: r.dataset.try }); });
    list.querySelectorAll('[data-eq]').forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); profile.equip[tab] = b.dataset.eq; changed(); }; });
    list.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = (ev) => {
      ev.stopPropagation();
      const it = itemOf(tab, b.dataset.buy);
      if (!spend(it.price)) return;
      profile.owned[tab].push(it.id); profile.equip[tab] = it.id;
      toast(`${it.name} alındı!`);
      changed();
    }; });
    // renk: takılı parça için
    // renk: takılı (veya denenen) parça için; almadan önce dokununca önizlenir
    const shownId = trial.item || eq;
    const itemOwned = profile.owned[tab].includes(shownId);
    const key = tab + ':' + shownId;
    const owned = profile.ownedColors[key] || [];
    const cur = trial.color || profile.colors[key] || null;
    let bar = '';
    if (trial.color && itemOwned) bar = `<div class="tryBar">👀 Renk deneniyor <button data-buyc="1">Satın al ${COLOR_PRICE} 🪙</button><button data-cancel="1">Vazgeç</button></div>`;
    else if (trial.color) bar = '<div class="tryBar">👀 Renk deneniyor (rengi almak için önce parçayı al)<button data-cancel="1">Vazgeç</button></div>';
    colors.innerHTML = bar + `<div class="small">${itemOf(tab, shownId).name} rengi (dokun: dene · yeni renk ${COLOR_PRICE} 🪙):</div><div class="swatches">` +
      `<button data-c="" class="sw def ${cur ? '' : 'on'}" title="Varsayılan">↺</button>` +
      PALETTE.map((c) => `<button data-c="${c}" class="sw ${cur === c ? 'on' : ''} ${owned.includes(c) ? 'own' : ''}" style="background:${c}"></button>`).join('') + '</div>';
    colors.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => {
      const c = b.dataset.c;
      if (!c) { if (trial.color) { tryOn({ item: trial.item }); return; } if (itemOwned) { delete profile.colors[key]; changed(); } return; }
      if (!owned.includes(c) || !itemOwned) { tryOn({ item: trial.item, color: c }); return; } // önce dene
      profile.colors[key] = c; changed();
    }; });
    colors.querySelectorAll('[data-buyc]').forEach((b) => { b.onclick = () => {
      if (!spend(COLOR_PRICE)) return;
      profile.ownedColors[key] = owned.concat(trial.color);
      profile.colors[key] = trial.color;
      toast('Yeni renk alındı!');
      changed();
    }; });
    colors.querySelectorAll('[data-cancel]').forEach((b) => { b.onclick = () => tryOn({ item: trial.item }); });
  }

  // önizlemedeki kayakçıyı parmakla/fareyle döndür (panelin dışında sürükle)
  const scr = $('shop');
  let drag = null;
  scr.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.shopPanel')) return;
    drag = { x: e.clientX, t: performance.now() };
    world.prevVel = 0;
    scr.setPointerCapture?.(e.pointerId);
  });
  scr.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, now = performance.now();
    const dtm = Math.max(1, now - drag.t);
    world.prevRot = (world.prevRot || 0) + dx * 0.012;
    world.prevVel = (dx * 0.012) / (dtm / 1000) * 0.6;
    drag.x = e.clientX; drag.t = now;
  });
  const endDrag = () => { if (drag && performance.now() - drag.t > 80) world.prevVel = 0; drag = null; };
  scr.addEventListener('pointerup', endDrag);
  scr.addEventListener('pointercancel', endDrag);

  return {
    get open() { return open; },
    show() { open = true; trial = {}; render(); refreshPreview(); },
    hide() { open = false; trial = {}; world.setPreview(null); },
    render,
  };
}
