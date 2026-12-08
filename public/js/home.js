import { apiFetch } from './common.js?v=20261208';

function setupMobileNavbar() {
  const toggleBtn = document.getElementById('mobile-nav-toggle');
  const drawer = document.getElementById('mobile-nav-drawer');
  if (!toggleBtn || !drawer) return;

  function setMenuOpen(open) {
    drawer.classList.toggle('hidden', !open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    toggleBtn.innerHTML = open
      ? '<i class="fa-solid fa-xmark"></i>'
      : '<i class="fa-solid fa-bars"></i>';
  }

  toggleBtn.addEventListener('click', () => {
    const isHidden = drawer.classList.contains('hidden');
    setMenuOpen(isHidden);
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMenuOpen(false));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !drawer.classList.contains('hidden')) {
      setMenuOpen(false);
    }
  });
}

function wireBrandCardFallback() {
  const brandImg = document.getElementById('home-brand-banner-img');
  const brandFallback = document.getElementById('home-brand-banner-fallback');
  if (!brandImg || !brandFallback) return;

  brandImg.addEventListener('error', () => {
    brandImg.classList.add('hidden');
    brandFallback.classList.remove('hidden');
  });
}

function setupVideoGallery() {
  const videos = [0, 1, 2].map((i) => document.getElementById(`home-video-${i + 1}`));
  const track = document.getElementById('discover-video-track');
  const prevBtn = document.getElementById('discover-prev-btn');
  const nextBtn = document.getElementById('discover-next-btn');
  const dots = Array.from(document.querySelectorAll('[data-dot-index]'));

  function updateVideoUI(index) {
    const video = videos[index];
    if (!video) return;

    const overlay = document.querySelector(`[data-play-video="${index}"]`);
    const playBtn = document.querySelector(`[data-toggle-play="${index}"]`);
    const muteBtn = document.querySelector(`[data-toggle-mute="${index}"]`);

    const isPaused = video.paused;
    if (overlay) {
      overlay.classList.toggle('is-playing', !isPaused);
    }
    if (playBtn) {
      playBtn.innerHTML = isPaused
        ? '<i class="fa-solid fa-play"></i>'
        : '<i class="fa-solid fa-pause"></i>';
    }
    if (muteBtn) {
      muteBtn.innerHTML = video.muted
        ? '<i class="fa-solid fa-volume-xmark"></i>'
        : '<i class="fa-solid fa-volume-high"></i>';
    }
  }

  async function togglePlay(index) {
    const video = videos[index];
    if (!video) return;

    if (video.paused) {
      // Pause all other videos so they never play simultaneously
      videos.forEach((other, idx) => {
        if (idx !== index && other && !other.paused) {
          other.pause();
        }
      });

      // If still parked on the preview thumbnail timestamp, start from 0:00 on first play
      if (!video.dataset.startedOnce) {
        video.dataset.startedOnce = 'true';
        const thumbTime = Number(video.getAttribute('data-thumb-time') || '0');
        if (Math.abs(video.currentTime - thumbTime) < 0.6) {
          video.currentTime = 0;
        }
      }

      video.controls = true;
      try {
        await video.play();
      } catch {
        video.muted = true;
        try {
          await video.play();
        } catch {
          // Playback unavailable
        }
      }
    } else {
      video.pause();
    }
    updateVideoUI(index);
  }

  videos.forEach((video, idx) => {
    if (!video) return;
    video.addEventListener('play', () => {
      videos.forEach((other, otherIdx) => {
        if (otherIdx !== idx && other && !other.paused) {
          other.pause();
        }
      });
      video.controls = true;
      updateVideoUI(idx);
    });
    video.addEventListener('pause', () => updateVideoUI(idx));
    video.addEventListener('ended', () => {
      video.controls = false;
      updateVideoUI(idx);
    });
    video.addEventListener('volumechange', () => updateVideoUI(idx));
    updateVideoUI(idx);
  });

  document.querySelectorAll('[data-play-video]').forEach((btn) => {
    btn.addEventListener('click', () => {
      togglePlay(Number(btn.getAttribute('data-play-video')));
    });
  });

  document.querySelectorAll('[data-toggle-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      togglePlay(Number(btn.getAttribute('data-toggle-play')));
    });
  });

  document.querySelectorAll('[data-toggle-mute]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-toggle-mute'));
      const video = videos[idx];
      if (!video) return;
      video.muted = !video.muted;
      updateVideoUI(idx);
    });
  });

  document.querySelectorAll('[data-toggle-full]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-toggle-full'));
      const video = videos[idx];
      if (!video) return;
      if (video.requestFullscreen) {
        video.requestFullscreen().catch(() => {});
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    });
  });

  // Mobile horizontal snap carousel helpers
  if (track) {
    const cards = Array.from(track.querySelectorAll('[data-video-card]'));

    function scrollToCard(index) {
      const clamped = (index + cards.length) % cards.length;
      const target = cards[clamped];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }

    function syncActiveDot() {
      const center = track.scrollLeft + track.clientWidth / 2;
      let activeIdx = 0;
      let bestDist = Infinity;
      cards.forEach((card, idx) => {
        const cardCenter = card.offsetLeft + card.offsetWidth / 2;
        const dist = Math.abs(cardCenter - center);
        if (dist < bestDist) {
          bestDist = dist;
          activeIdx = idx;
        }
      });
      dots.forEach((d, idx) => d.classList.toggle('active', idx === activeIdx));
      return activeIdx;
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => scrollToCard(syncActiveDot() - 1));
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => scrollToCard(syncActiveDot() + 1));
    }
    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        scrollToCard(Number(dot.getAttribute('data-dot-index')));
      });
    });

    track.addEventListener('scroll', syncActiveDot, { passive: true });
  }
}

function setupScrollReveal() {
  const sections = document.querySelectorAll('.reveal-fade');
  if (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    !('IntersectionObserver' in window)
  ) {
    sections.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );

  sections.forEach((el) => observer.observe(el));
}

async function initHome() {
  setupMobileNavbar();
  wireBrandCardFallback();
  setupVideoGallery();
  setupScrollReveal();

  try {
    const { settings } = await apiFetch('/api/shop/settings');
    const rewardNameEl = document.getElementById('home-reward-name');
    const rewardDescEl = document.getElementById('home-reward-desc');
    const shopNameEls = document.querySelectorAll('[data-shop-name]');

    if (rewardNameEl && settings.rewardName) {
      rewardNameEl.textContent = settings.rewardName;
    }
    if (rewardDescEl && settings.rewardDescription) {
      rewardDescEl.textContent = settings.rewardDescription;
    }
    if (settings.shopName) {
      shopNameEls.forEach((el) => {
        el.textContent = settings.shopName;
      });
    }
  } catch {
    // Keep default copy
  }

  try {
    const session = await apiFetch('/api/auth/session');
    if (session.customerAuthenticated) {
      const ctaBtn = document.getElementById('hero-primary-cta');
      if (ctaBtn) {
        ctaBtn.href = '/dashboard';
        ctaBtn.innerHTML = '<i class="fa-solid fa-crown"></i><span>Open My Stamp Card</span>';
      }
    }
  } catch {
    // Ignore
  }
}

initHome();
