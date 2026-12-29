// Arayüz simgeleri: index.html'deki <symbol id="i-…"> çizimleri. Emoji kullanılmaz (her telefonda başka görünür).
export const ik = (ad, sinif = '') => `<svg class="ic ${sinif}" aria-hidden="true"><use href="#i-${ad}"/></svg>`;
export const altin = (n) => `<span class="altin">${ik('altin')}<b>${n}</b></span>`;
export const kacis = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
