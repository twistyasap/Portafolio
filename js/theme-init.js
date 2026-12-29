/* Se ejecuta en <head> antes del primer pintado: aplica el cielo guardado
   (atardecer · dia · noche) y marca que JS está activo (los estilos de
   animación dependen de .js). */
(function () {
  var root = document.documentElement;
  var SKIES = ['atardecer', 'dia', 'noche'];
  root.classList.add('js');
  try {
    // Limpia preferencias de diseños anteriores que ya no existen
    ['mm-faction', 'mm-theme-v2', 'mm-curse', 'mm-tech', 'mm-grimoire'].forEach(function (k) { localStorage.removeItem(k); });
    var saved = localStorage.getItem('mm-sky');
    root.setAttribute('data-sky', SKIES.indexOf(saved) > -1 ? saved : 'atardecer');
  } catch (e) { /* almacenamiento no disponible */ }
})();
