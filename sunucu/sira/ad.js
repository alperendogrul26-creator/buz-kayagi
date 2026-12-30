// Takma ad denetimi: harf düzeni, kötü söz, taklit ve telefon numarası. Liste telefona gitmez, yalnız sunucuda durur.
const HARF = { ş: 's', ı: 'i', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u', 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
const sade = (s) => s.toLocaleLowerCase('tr').normalize('NFC').replace(/./gsu, (c) => HARF[c] ?? c).normalize('NFD').replace(/\p{M}/gu, '');
// adın herhangi bir yerinde geçemez
const ICINDE = ['orospu', 'orosbu', 'pezeven', 'siktir', 'sikey', 'sikis', 'sikik', 'sikim', 'amcik', 'aminako', 'aminasok', 'aminiy', 'gotver', 'gotunu', 'gavat', 'kahpe', 'ibne', 'kaltak', 'surtuk', 'fahise', 'yarak', 'tasak', 'dalyarak', 'serefsiz', 'puşt',
  'fuck', 'fuk u', 'cunt', 'bitch', 'niger', 'nigga', 'niga', 'fagot', 'whore', 'slut', 'penis', 'vagina', 'porn', 'pusy', 'dildo', 'hitler', 'ku klux', 'rapist', 'pedofil', 'motherf', 'ashole', 'blowjob', 'skicros'].map(sade);
// tek başına sözcük olamaz (başka adların içinde geçebilir: Nazik, klasik, Amine)
const SOZCUK = ['am', 'amk', 'amq', 'aq', 'mk', 'oc', 'sik', 'got', 'pic', 'pust', 'tasak', 'yarak', 'shit', 'ass', 'dick', 'cock', 'cum', 'sex', 'seks', 'rape', 'nazi', 'fag', 'tit', 'tits', 'kkk', 'pkk', 'feto', 'isid', 'isis', 'admin', 'moderator', 'yonetici', 'destek', 'suport', 'support', 'sistem', 'system'];
// içinde aranan sözün geçtiği masum adlar
const MASUM = [/duyarak/g, /uyarak/g, /boyarak/g, /klasik\w*/g, /musiki/g, /fiziksik/g];
export function adDuzelt(x) {
  const ad = String(x ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,12}[\p{L}\p{N}.]$/u.test(ad) || !/\p{L}/u.test(ad) || /\d{6}/.test(ad.replace(/\D+/g, (m) => (/\p{L}/u.test(m) ? ' ' : '')))) return null;
  const a = sade(ad), tekli = (s) => s.replace(/(.)\1+/g, '$1'), soz = a.split(/[^a-z]+/).filter(Boolean);
  let b = tekli(a.replace(/[^a-z]/g, '')); for (const m of MASUM) b = b.replace(m, '');
  if (ICINDE.some((k) => b.includes(tekli(k.replace(/[^a-z]/g, ''))))) return null;
  if ([...soz, ...soz.map(tekli), a.replace(/[^a-z]/g, '')].some((s) => SOZCUK.includes(s))) return null;
  return ad;
}
