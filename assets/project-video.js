const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function watchVideo(video) {
  let inView = false;
  let active = false;
  let resume = true;

  function syncPlayback() {
    const visible = inView && !document.hidden;
    if (!visible) {
      // Preserve an intentional pause when the viewer scrolls back.
      if (active) resume = !video.paused;
      if (!video.paused) video.pause();
    } else if (!active && resume && video.paused && !reducedMotion.matches) {
      video.muted = true;
      video.play().catch(() => {
        // Native controls remain available if the browser blocks autoplay.
      });
    }
    active = visible;
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      // Start once a quarter is visible, then play until fully offscreen.
      if (!entry.isIntersecting) inView = false;
      else if (entry.intersectionRatio >= 0.25) inView = true;
    }
    syncPlayback();
  }, { threshold: [0, 0.25] });

  observer.observe(video);
  document.addEventListener('visibilitychange', syncPlayback);
}

if ('IntersectionObserver' in window) {
  document.querySelectorAll('video.project-video').forEach(watchVideo);
}
