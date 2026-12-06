(() => {
  const video = document.querySelector('#safari-film');
  const button = document.querySelector('.film-toggle');
  const media = video.closest('.hero-media');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let choice = null;
  let visible = true;
  const refresh = () => {
    if ((choice ?? !motion.matches) && visible && !document.hidden) {
      video.muted = true;
      video.loop = choice !== true ? !motion.matches : true;
      video.play().catch(() => {});
    } else video.pause();
  };
  button.hidden = false;
  video.addEventListener('playing', () => {
    media.classList.add('has-film');
    button.textContent = 'Pause desert film';
  });
  video.addEventListener('pause', () => { button.textContent = 'Play desert film'; });
  const failed = () => {
    media.classList.remove('has-film');
    button.hidden = true;
  };
  video.addEventListener('error', failed);
  video.querySelector('source').addEventListener('error', failed);
  button.addEventListener('click', () => {
    choice = video.paused;
    refresh();
  });
  motion.addEventListener('change', () => { choice = null; refresh(); });
  document.addEventListener('visibilitychange', refresh);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }, {threshold:.16}).observe(video);
    const shots = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      shots.unobserve(entry.target);
    }), {threshold:.2});
    document.querySelectorAll('.scenes li').forEach(scene => shots.observe(scene));
  } else refresh();
})();
