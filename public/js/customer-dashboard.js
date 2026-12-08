import {
  apiFetch,
  formatDate,
  initSocialWidgets,
  showToast,
} from './common.js?v=20261208';

let previousStampCount = null;
let confettiFired = false;
let currentSlideIndex = 0;
let mediaInitialized = false;

function getProgressCopy(stamps, limit) {
  if (stamps <= 0) return 'Start shopping';
  if (stamps >= limit) return 'Congratulations! Reward unlocked';
  if (stamps === limit - 1) return 'One more stamp to unlock your reward';
  if (stamps === Math.floor(limit / 2)) return 'Halfway there';
  return `${stamps} of ${limit} stamps collected`;
}

function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.classList.remove('hidden');

  const colors = ['#D4AF37', '#F3E5AB', '#FFFFFF', '#C0C6CF', '#AA801E'];
  const particles = Array.from({ length: 110 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.4,
    w: 6 + Math.random() * 6,
    h: 4 + Math.random() * 8,
    vx: (Math.random() - 0.5) * 4,
    vy: 2.8 + Math.random() * 4.2,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.16,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  let frame = 0;
  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vRot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    frame += 1;
    if (frame < 160) {
      requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.classList.add('hidden');
    }
  }
  requestAnimationFrame(tick);
}

function formatIgHandle(url) {
  try {
    const seg = new URL(url).pathname.split('/').filter(Boolean)[0];
    return seg ? `@${seg}` : '@yosmenswear';
  } catch {
    return '@yosmenswear';
  }
}

function updateOfficialBusinessDetails(shop) {
  const shopName = shop.shopName || 'YOS MENS WEAR';
  const tagline = shop.tagline || 'STYLE THAT DEFINES YOU';
  const secondaryTagline = shop.secondaryTagline || 'PREMIUM STYLE. EVERYDAY CONFIDENCE.';
  const phoneDisplay = shop.phoneNumber || '+91 8880813223';
  const phoneDigits = String(phoneDisplay).replace(/[^\d]/g, '') || '918880813223';
  const telHref = phoneDigits.length === 10 ? `+91${phoneDigits}` : `+${phoneDigits}`;
  const address =
    shop.address || 'Beside Adishwar Electro World, Shahapur, Karnataka - 585223.';
  const instagramUrl = shop.instagramUrl || 'https://www.instagram.com/yosmenswear/';
  const whatsappNumber = shop.whatsappNumber || '918880813223';
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${shopName}, ${address}`
  )}`;

  document.querySelectorAll('[data-shop-name]').forEach((el) => {
    el.textContent = shopName;
  });
  document.querySelectorAll('[data-shop-tagline]').forEach((el) => {
    el.textContent = tagline;
  });
  document.querySelectorAll('[data-shop-secondary-tagline]').forEach((el) => {
    el.textContent = secondaryTagline;
  });
  document.querySelectorAll('[data-shop-address]').forEach((el) => {
    el.textContent = address;
  });

  const igCard = document.getElementById('contact-instagram-card');
  const igHandle = document.getElementById('contact-instagram-handle');
  if (igCard) igCard.href = instagramUrl;
  if (igHandle) igHandle.textContent = formatIgHandle(instagramUrl);

  const waCard = document.getElementById('contact-whatsapp-card');
  const waValue = document.getElementById('contact-whatsapp-value');
  if (waCard) waCard.href = `https://wa.me/${encodeURIComponent(whatsappNumber)}`;
  if (waValue) waValue.textContent = phoneDisplay;

  const phoneCard = document.getElementById('contact-phone-card');
  const phoneValue = document.getElementById('contact-phone-value');
  const storeCallLink = document.getElementById('store-call-link');
  if (phoneCard) phoneCard.href = `tel:${telHref}`;
  if (phoneValue) phoneValue.textContent = phoneDisplay;
  if (storeCallLink) storeCallLink.href = `tel:${telHref}`;

  const locationCard = document.getElementById('contact-location-card');
  const storeDirections = document.getElementById('store-directions-link');
  if (locationCard) locationCard.href = mapsUrl;
  if (storeDirections) storeDirections.href = mapsUrl;
}

function renderDashboard(customer, shop) {
  const limit = shop.stampLimit || 6;
  const stamps = Math.min(limit, Math.max(0, customer.stamps || 0));
  const remaining = Math.max(0, limit - stamps);
  const pct = Math.round((stamps / limit) * 100);

  document.getElementById('customer-welcome-name').textContent = customer.fullName;
  document.getElementById('customer-id-value').textContent = customer.customerId;
  document.getElementById('customer-phone-value').textContent = `+91 ${customer.phoneNumber}`;
  document.getElementById('customer-since-value').textContent = formatDate(customer.createdAt);

  document.getElementById('stamp-count-readout').textContent = `${stamps} / ${limit}`;
  document.getElementById('progress-message').textContent = getProgressCopy(stamps, limit);
  document.getElementById('progress-remaining').textContent =
    remaining === 0 ? 'Ready to redeem in-store' : `${remaining} stamp${remaining === 1 ? '' : 's'} remaining`;
  document.getElementById('progress-fill').style.width = `${pct}%`;

  document.getElementById('stat-earned').textContent = String(customer.totalRewardsEarned || 0);
  document.getElementById('stat-redeemed').textContent = String(customer.totalRewardsRedeemed || 0);
  document.getElementById('stat-status').textContent =
    stamps >= limit || customer.rewardStatus === 'unlocked' ? 'Unlocked' : 'Collecting';

  // Render 3-column x 2-row stamp slots
  const grid = document.getElementById('stamp-grid');
  grid.innerHTML = '';
  for (let i = 1; i <= limit; i += 1) {
    const slot = document.createElement('div');
    const isCompleted = i <= stamps;
    slot.className = isCompleted ? 'stamp-slot stamp-slot-filled' : 'stamp-slot stamp-slot-empty';
    slot.setAttribute('aria-label', isCompleted ? `Stamp ${i} completed` : `Stamp ${i} empty`);

    if (isCompleted) {
      slot.innerHTML = `
        <span class="stamp-crest-mark">YOS</span>
        <i class="fa-solid fa-check"></i>
      `;
    } else {
      slot.innerHTML = `
        <span class="stamp-slot-num">${String(i).padStart(2, '0')}</span>
        <span class="stamp-slot-sub">Stamp</span>
      `;
    }
    grid.appendChild(slot);
  }

  // Reward status banner
  const rewardBanner = document.getElementById('reward-banner');
  const rewardTitle = document.getElementById('reward-banner-title');
  const rewardDesc = document.getElementById('reward-banner-desc');

  if (stamps >= limit || customer.rewardStatus === 'unlocked') {
    rewardBanner.classList.add('reward-banner-unlocked');
    rewardTitle.textContent = `Congratulations! ${shop.rewardName || 'Reward Unlocked'}`;
    rewardDesc.textContent = `${shop.rewardDescription || 'Present your Customer ID at YOS MENS WEAR to redeem your reward.'} Present ID ${customer.customerId} at checkout.`;
    if (!confettiFired) {
      confettiFired = true;
      launchConfetti();
    }
  } else {
    rewardBanner.classList.remove('reward-banner-unlocked');
    confettiFired = false;
    rewardTitle.textContent = shop.rewardName || 'Complimentary Tailored Privilege';
    rewardDesc.textContent =
      shop.rewardDescription ||
      'Collect 6 stamps on qualifying boutique purchases to unlock your bespoke reward.';
  }

  if (previousStampCount !== null && previousStampCount !== stamps) {
    showToast(`Stamp card updated: ${stamps}/${limit} stamps.`, 'success');
  }
  previousStampCount = stamps;

  updateOfficialBusinessDetails(shop);
  initSocialWidgets(shop);
}

/* Fullscreen Image Lightbox & Original Media Error Resilience */
function setupLightboxAndImages() {
  const lightbox = document.getElementById('image-lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const closeBtn = document.getElementById('lightbox-close-btn');

  function openLightbox(imgEl) {
    if (!imgEl || imgEl.classList.contains('hidden') || !imgEl.getAttribute('src')) return;
    lightboxImg.src = imgEl.currentSrc || imgEl.src;
    lightboxImg.alt = imgEl.alt || 'YOS MENS WEAR';
    lightboxCaption.textContent = imgEl.getAttribute('data-lightbox-title') || imgEl.alt || '';
    lightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.classList.add('hidden');
    lightboxImg.src = '';
    document.body.style.overflow = '';
  }

  closeBtn.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !lightbox.classList.contains('hidden')) {
      closeLightbox();
    }
  });

  const bannerImg = document.getElementById('brand-banner-img');
  const bannerBtn = document.getElementById('banner-fullscreen-btn');
  const bannerFallback = document.getElementById('banner-fallback');

  bannerImg.addEventListener('error', () => {
    bannerImg.classList.add('hidden');
    bannerBtn.classList.add('hidden');
    bannerFallback.classList.remove('hidden');
  });
  bannerImg.addEventListener('click', () => openLightbox(bannerImg));
  bannerBtn.addEventListener('click', () => openLightbox(bannerImg));

  const storeImg = document.getElementById('store-photo-img');
  const storeBtn = document.getElementById('store-fullscreen-btn');
  const storeFallback = document.getElementById('store-fallback');

  storeImg.addEventListener('error', () => {
    storeImg.classList.add('hidden');
    storeBtn.classList.add('hidden');
    storeFallback.classList.remove('hidden');
  });
  storeImg.addEventListener('click', () => openLightbox(storeImg));
  storeBtn.addEventListener('click', () => openLightbox(storeImg));
}

/* Promotional Video Carousel with Swipe, Lazy-Loading, and Custom + Native Controls */
function setupVideoCarousel() {
  const track = document.getElementById('video-carousel-track');
  const viewport = document.getElementById('video-carousel-viewport');
  const prevBtn = document.getElementById('video-prev-btn');
  const nextBtn = document.getElementById('video-next-btn');
  const counterEl = document.getElementById('video-slide-counter');
  const tabs = Array.from(document.querySelectorAll('[data-slide-tab]'));
  const videos = [0, 1, 2].map((i) => document.getElementById(`promo-video-${i}`));
  const totalSlides = videos.length;

  function syncPlayAndMuteLabels(index) {
    const video = videos[index];
    if (!video) return;
    const playBtn = document.querySelector(`[data-video-play="${index}"]`);
    const muteBtn = document.querySelector(`[data-video-mute="${index}"]`);

    if (playBtn) {
      playBtn.innerHTML = video.paused
        ? '<i class="fa-solid fa-play"></i><span>Play</span>'
        : '<i class="fa-solid fa-pause"></i><span>Pause</span>';
    }
    if (muteBtn) {
      muteBtn.innerHTML = video.muted
        ? '<i class="fa-solid fa-volume-xmark"></i><span>Unmute</span>'
        : '<i class="fa-solid fa-volume-high"></i><span>Mute</span>';
    }
  }

  function ensureLazyVideoLoaded(index) {
    const video = videos[index];
    if (!video) return;
    const lazySrc = video.getAttribute('data-src');
    if (lazySrc && !video.getAttribute('src')) {
      video.src = lazySrc;
      video.preload = 'metadata';
      video.load();
    }
  }

  function goToSlide(targetIdx) {
    currentSlideIndex = (targetIdx + totalSlides) % totalSlides;
    track.style.transform = `translateX(-${currentSlideIndex * 100}%)`;
    counterEl.textContent = `${currentSlideIndex + 1} / ${totalSlides}`;

    tabs.forEach((tab, idx) => {
      const isActive = idx === currentSlideIndex;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    // Pause inactive slides cleanly
    videos.forEach((video, idx) => {
      if (!video) return;
      if (idx !== currentSlideIndex && !video.paused) {
        video.pause();
      }
      syncPlayAndMuteLabels(idx);
    });

    // Lazy-load the newly visible slide when selected
    ensureLazyVideoLoaded(currentSlideIndex);
  }

  videos.forEach((video, idx) => {
    if (!video) return;
    const fallbackEl = document.getElementById(`video-fallback-${idx}`);

    video.addEventListener('error', () => {
      video.classList.add('hidden');
      if (fallbackEl) fallbackEl.classList.remove('hidden');
    });

    video.addEventListener('play', () => syncPlayAndMuteLabels(idx));
    video.addEventListener('pause', () => syncPlayAndMuteLabels(idx));
    video.addEventListener('volumechange', () => syncPlayAndMuteLabels(idx));
    syncPlayAndMuteLabels(idx);
  });

  // Pause main muted-autoplay video if scrolled out of view to save bandwidth/CPU
  if ('IntersectionObserver' in window && videos[0]) {
    const videoObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting && !videos[0].paused) {
            videos[0].pause();
          }
        });
      },
      { threshold: 0.15 }
    );
    videoObserver.observe(viewport);
  }

  document.querySelectorAll('[data-video-play]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.getAttribute('data-video-play'));
      const video = videos[idx];
      if (!video || video.classList.contains('hidden')) return;
      ensureLazyVideoLoaded(idx);
      if (video.paused) {
        try {
          await video.play();
        } catch {
          video.muted = true;
          try {
            await video.play();
          } catch {
            // Browser prevented autoplay or file unavailable
          }
        }
      } else {
        video.pause();
      }
      syncPlayAndMuteLabels(idx);
    });
  });

  document.querySelectorAll('[data-video-mute]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-video-mute'));
      const video = videos[idx];
      if (!video) return;
      video.muted = !video.muted;
      syncPlayAndMuteLabels(idx);
    });
  });

  document.querySelectorAll('[data-video-full]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-video-full'));
      const video = videos[idx];
      if (!video || video.classList.contains('hidden')) return;
      if (video.requestFullscreen) {
        video.requestFullscreen().catch(() => {});
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    });
  });

  prevBtn.addEventListener('click', () => goToSlide(currentSlideIndex - 1));
  nextBtn.addEventListener('click', () => goToSlide(currentSlideIndex + 1));
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      goToSlide(Number(tab.getAttribute('data-slide-tab')));
    });
  });

  // Touch swipe navigation on mobile
  let touchStartX = 0;
  let touchStartY = 0;
  viewport.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  viewport.addEventListener(
    'touchend',
    (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        goToSlide(dx < 0 ? currentSlideIndex + 1 : currentSlideIndex - 1);
      }
    },
    { passive: true }
  );
}

/* Smooth Fade-In Animations on Scroll */
function setupScrollReveal() {
  const sections = document.querySelectorAll('.reveal-section');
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

async function fetchAndRender({ showRefreshToast = false } = {}) {
  try {
    const data = await apiFetch('/api/customers/me');
    document.getElementById('dashboard-loader').classList.add('hidden');
    document.getElementById('dashboard-content').classList.remove('hidden');
    renderDashboard(data.customer, data.shop);

    if (!mediaInitialized) {
      mediaInitialized = true;
      setupLightboxAndImages();
      setupVideoCarousel();
      setupScrollReveal();
    }

    if (showRefreshToast) {
      showToast('Stamp card synced with store.', 'info');
    }
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      window.location.href = '/login';
      return;
    }
    showToast(err.message, 'error');
  }
}

async function init() {
  await fetchAndRender();

  document.getElementById('refresh-card-btn').addEventListener('click', () => {
    fetchAndRender({ showRefreshToast: true });
  });

  document.getElementById('customer-logout-btn').addEventListener('click', async () => {
    try {
      await apiFetch('/api/customers/logout', { method: 'POST' });
      window.location.href = '/login';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Periodic background sync so in-store owner stamps appear automatically
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      fetchAndRender();
    }
  }, 15000);
}

init();
