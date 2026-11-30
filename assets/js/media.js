(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var desktop = window.matchMedia('(min-width: 801px)');
  var hero = document.querySelector('.hero-video');
  var poster = document.querySelector('.hero-poster');
  var heroFailed = false;

  function wantHeroVideo() {
    return desktop.matches && !reduce.matches && !heroFailed;
  }

  function stopHero() {
    if (!hero) return;
    hero.pause();
    hero.classList.remove('is-ready');
    if (hero.getAttribute('src')) {
      hero.removeAttribute('src');
      hero.load();
    }
  }

  function startHero() {
    if (!hero) return;
    if (!wantHeroVideo()) {
      stopHero();
      return;
    }
    if (hero.getAttribute('src') !== hero.dataset.src) {
      hero.preload = 'auto';
      hero.src = hero.dataset.src;
    }
    var play = function () {
      var pending = hero.play();
      if (pending && pending.catch) pending.catch(function () {});
    };
    if (hero.readyState >= 2) play();
    else hero.addEventListener('canplay', play, { once: true });
  }

  if (hero) {
    hero.addEventListener('playing', function () {
      hero.classList.add('is-ready');
    });
    hero.addEventListener('error', function () {
      if (!hero.getAttribute('src')) return;
      heroFailed = true;
      stopHero();
    });
    startHero();
  }

  if (poster) {
    poster.addEventListener('error', function () {
      poster.hidden = true;
    });
  }

  function watch(mq, fn) {
    if (mq.addEventListener) mq.addEventListener('change', fn);
    else if (mq.addListener) mq.addListener(fn);
  }
  watch(desktop, startHero);
  watch(reduce, startHero);

  var band = document.querySelector('.spark-band');
  var strip = band ? band.querySelector('video') : null;
  var stripFailed = false;

  function showStripFallback() {
    if (band) band.classList.add('is-static');
  }

  function armStrip() {
    if (!strip || !band) return;
    if (reduce.matches || stripFailed) {
      if (strip.getAttribute('src')) {
        strip.pause();
        strip.removeAttribute('src');
        strip.load();
      }
      strip.classList.remove('is-ready');
      showStripFallback();
      return;
    }
    band.classList.remove('is-static');
    if (strip.getAttribute('src')) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || reduce.matches || stripFailed) return;
        strip.preload = 'auto';
        strip.src = strip.dataset.src;
        var pending = strip.play();
        if (pending && pending.catch) pending.catch(function () {});
        io.disconnect();
      });
    }, { rootMargin: '280px 0px' });
    io.observe(band);
  }

  if (strip) {
    strip.addEventListener('playing', function () {
      strip.classList.add('is-ready');
      if (band) band.classList.add('is-live');
    });
    strip.addEventListener('error', function () {
      if (!strip.getAttribute('src')) return;
      stripFailed = true;
      strip.classList.remove('is-ready');
      showStripFallback();
    });
    armStrip();
    watch(reduce, armStrip);
  }

  var plates = document.querySelectorAll('.plate img, .billets img');
  for (var i = 0; i < plates.length; i++) {
    plates[i].addEventListener('error', function () {
      this.hidden = true;
      var frame = this.closest('figure');
      if (frame) frame.classList.add('is-fallback');
    });
  }
})();
