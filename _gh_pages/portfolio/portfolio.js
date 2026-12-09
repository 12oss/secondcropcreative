// Keep headings clear of the site's fixed menu, whatever height it is on this screen.
(function () {
  var page = document.querySelector('.pf');
  var nav = document.querySelector('.navbar-fixed-top');
  if (!page || !nav) return;
  function fit() {
    // On phones, measure only the closed menu bar, so opening it does not move the page.
    var bar = window.innerWidth < 768 && nav.querySelector('.navbar-header');
    page.style.setProperty('--pf-nav', (bar || nav).offsetHeight + 'px');
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(nav);
  window.addEventListener('resize', fit);
  fit();
})();

(function () {
  var viewer = document.querySelector('.pf-viewer');
  if (!viewer || !viewer.showModal) return;
  var shown = viewer.querySelector('img');
  document.querySelector('.pf').addEventListener('click', function (e) {
    var link = e.target.closest('a[data-view]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    var preview = link.querySelector('img');
    shown.removeAttribute('src');
    shown.src = link.getAttribute('href') || preview.src;
    shown.alt = preview.alt;
    viewer.showModal();
    viewer.scrollTop = 0;
  });
  viewer.addEventListener('click', function (e) {
    if (e.target !== shown) viewer.close();
  });
})();

// Animated ads and clips: play the ones on screen and pause the rest. Each section's button stops or starts its own.
(function () {
  var videos = [].slice.call(document.querySelectorAll('.pf-videos video'));
  var buttons = [].slice.call(document.querySelectorAll('.pf-motion'));
  if (!videos.length || !buttons.length || !window.IntersectionObserver) return;  // the built-in controls stay
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var want = videos.map(function () { return !calm; });
  var seen = videos.map(function () { return false; });

  // The videos that belong to a button's section.
  function mine(button) {
    var section = button.closest('.pf-project');
    return videos.map(function (video, i) { return section && section.contains(video) ? i : -1; })
      .filter(function (i) { return i > -1; });
  }

  function update() {
    videos.forEach(function (video, i) {
      if (!want[i] || !seen[i]) return video.pause();
      var started = video.play();
      if (started) started.catch(function () {});
    });
    buttons.forEach(function (button) {
      var on = mine(button).some(function (i) { return want[i]; });
      button.textContent = (on ? 'Pause ' : 'Play ') + (button.getAttribute('data-noun') || 'ads');
    });
  }

  var watch = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { seen[videos.indexOf(entry.target)] = entry.isIntersecting; });
    update();
  }, { threshold: 0.25 });

  videos.forEach(function (video, i) {
    video.removeAttribute('controls');
    video.muted = true;
    watch.observe(video);
    video.addEventListener('click', function () {
      want[i] = video.paused;
      seen[i] = true;
      update();
    });
  });

  buttons.forEach(function (button) {
    button.hidden = false;
    button.addEventListener('click', function () {
      var group = mine(button);
      var on = !group.some(function (i) { return want[i]; });
      group.forEach(function (i) { want[i] = on; });
      update();
    });
  });
  update();
})();

// Story videos: a thumbnail until someone presses play, then the YouTube player loads in its place.
(function () {
  var links = [].slice.call(document.querySelectorAll('.pf-yt[data-yt]'));
  if (!links.length) return;
  var open;

  function close(link) {
    var frame = link.querySelector('iframe');
    if (frame) frame.remove();
    [].forEach.call(link.children, function (child) { child.hidden = false; });
    link.removeAttribute('data-playing');
  }

  links.forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;  // let a new-tab click go to YouTube
      if (link.getBoundingClientRect().width < 220) return;  // too small for a player: open the video on YouTube instead
      e.preventDefault();
      if (open && open !== link) close(open);
      if (link.getAttribute('data-playing')) return;
      var frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + link.getAttribute('data-yt') + '?autoplay=1&rel=0&playsinline=1';
      frame.title = link.getAttribute('data-title') || 'Video';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      [].forEach.call(link.children, function (child) { child.hidden = true; });
      link.appendChild(frame);
      link.setAttribute('data-playing', 'true');
      open = link;
    });
  });
})();

// Section menu: scroll to a section, and highlight the one on screen.
(function () {
  var index = document.querySelector('.pf-index');
  if (!index) return;
  var narrow = window.matchMedia('(max-width: 991px)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var items = [];
  [].forEach.call(index.querySelectorAll('a[href^="#"]'), function (link) {
    var section = document.getElementById(link.getAttribute('href').slice(1));
    if (section) items.push({ link: link, head: section.querySelector('h2') || section });
  });
  var current, waiting;

  // How far below the top of the window a heading should sit.
  function clearance() {
    var page = document.querySelector('.pf');
    var site = parseFloat(page.style.getPropertyValue('--pf-nav')) || 53;
    return site + (narrow.matches ? index.offsetHeight : 0) + 28;
  }

  function mark() {
    waiting = false;
    var line = clearance() + 120, active = null;
    items.forEach(function (item) {
      if (item.head.getBoundingClientRect().top <= line) active = item.link;
    });
    if (active === current) return;
    if (current) current.removeAttribute('aria-current');
    current = active;
    if (!active) { index.scrollLeft = index.scrollTop = 0; return; }
    active.setAttribute('aria-current', 'true');
    // Keep the highlighted link in view inside the menu itself.
    if (narrow.matches) index.scrollLeft = active.offsetLeft - (index.clientWidth - active.offsetWidth) / 2;
    else if (active.offsetTop < index.scrollTop || active.offsetTop + active.offsetHeight > index.scrollTop + index.clientHeight) {
      index.scrollTop = active.offsetTop - index.clientHeight / 2;
    }
  }

  function later() {
    if (!waiting) { waiting = true; window.requestAnimationFrame(mark); }
  }

  // Capture phase, so this runs instead of the site's own anchor scrolling.
  document.querySelector('.pf').addEventListener('click', function (e) {
    var link = e.target.closest('a[href^="#"]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    items.forEach(function (item) {
      if (item.link.getAttribute('href') !== link.getAttribute('href')) return;
      e.preventDefault();
      e.stopPropagation();
      var top = item.head.getBoundingClientRect().top + window.pageYOffset - clearance();
      window.scrollTo({ top: top, behavior: calm.matches ? 'auto' : 'smooth' });
      window.history.replaceState(null, '', link.getAttribute('href'));
    });
  }, true);

  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('resize', later);
  mark();
})();
