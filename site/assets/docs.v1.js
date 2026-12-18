(function () {
  'use strict';
  var nav = document.getElementById('nav');
  var links = [].slice.call(document.querySelectorAll('.dside a'));
  var sections = links.map(function (a) {
    var id = (a.getAttribute('href') || '').split('#')[1];
    return id ? document.getElementById(id) : null;
  }).filter(Boolean);

  function update() {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);
    var active = sections[0];
    sections.forEach(function (section) {
      if (section.getBoundingClientRect().top <= 120) active = section;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      active = sections[sections.length - 1];
    }
    links.forEach(function (a) {
      var on = !!active && (a.getAttribute('href') || '').split('#')[1] === active.id;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }

  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
