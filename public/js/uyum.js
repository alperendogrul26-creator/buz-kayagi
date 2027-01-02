// main.js'in İLK importu: sayfa ile kod uyuşmuyorsa hata fırlatır, oyunun öbür dosyaları hiç çalışmaz (onarımı surum.js yürütür).
// surum.js'ten ayrı durmalı: onu dil.js de çağırır, WebKit de bir kez hata vermiş dosyayı ikinci çağıranı durdurmadan geçer.
import { EK, KOD, SAYFA, ayri } from './surum.js';
if (ayri) throw new Error(`surum uyusmuyor: sayfa ${SAYFA || 'damgasiz'}, kod ${KOD}`);
export { EK };
