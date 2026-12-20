
(function () {
  var fitCapsRaf = 0;

  // sizing
  function applySizing() {
    var w = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);
    var baseStrip = Math.max(290, Math.min(460, Math.round(230 + 0.19 * w)));
    var stripH = baseStrip - 20;
    var capH = 40;
    var vignetteH = Math.round(baseStrip * 23 / 35);
    var posterH = Math.max(120, vignetteH - capH);
    var colW = Math.round(posterH * 2 / 3);
    function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
    var scaleT = clamp((colW - 90) / 60, 0, 1);
    var capTextScale = 0.94 + 0.08 * scaleT;
    var padScale = 0.9 + 0.1 * scaleT;
    var gapScale = 0.85 + 0.15 * scaleT;
    var dayGapScale = 0.85 + 0.15 * scaleT;
    var capFontAbbr = Math.max(12, Math.min(19, colW * 0.12)) * capTextScale;
    var capFontDate = Math.max(14, Math.min(22, colW * 0.14)) * capTextScale;
    var capFontTime = capFontAbbr * 1.05;
    var capPadX = Math.max(2, Math.min(8, colW * 0.045)) * padScale;
    var capGap = Math.max(2, Math.min(6, colW * 0.032)) * gapScale;
    var capDayGap = Math.max(1, Math.min(5, colW * 0.022)) * dayGapScale;
    var root = document.documentElement;
    root.style.setProperty('--stripH', stripH + 'px');
    root.style.setProperty('--vignetteH', vignetteH + 'px');
    root.style.setProperty('--posterH', posterH + 'px');
    root.style.setProperty('--colW', colW + 'px');
    root.style.setProperty('--capH', capH + 'px');
    root.style.setProperty('--capFontAbbr', capFontAbbr.toFixed(2) + 'px');
    root.style.setProperty('--capFontDate', capFontDate.toFixed(2) + 'px');
    root.style.setProperty('--capFontTime', capFontTime.toFixed(2) + 'px');
    root.style.setProperty('--capPadX', capPadX.toFixed(2) + 'px');
    root.style.setProperty('--capGap', capGap.toFixed(2) + 'px');
    root.style.setProperty('--capDayGap', capDayGap.toFixed(2) + 'px');
    requestFitCaps();
    requestFitCapsAfterFonts();
  }
  applySizing();
  window.addEventListener('resize', applySizing);

  function requestFitCaps() {
    if (fitCapsRaf) cancelAnimationFrame(fitCapsRaf);
    fitCapsRaf = requestAnimationFrame(function () {
      fitCapsRaf = 0;
      fitAllCaps();
    });
  }

  function getRootVarPx(name, fallback) {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return isNaN(v) ? fallback : v;
  }

  function fitCapText(cap) {
    var day = cap.querySelector('.day');
    var time = cap.querySelector('.time');
    if (!day || !time) return;
    var abbr = day.querySelector('.abbr');
    var date = day.querySelector('.date');
    if (!abbr || !date) return;

    var baseAbbr = getRootVarPx('--capFontAbbr', 14);
    var baseDate = getRootVarPx('--capFontDate', 16);
    var baseTime = getRootVarPx('--capFontTime', baseAbbr);

    var padX = getRootVarPx('--capPadX', 4);
    var gap = getRootVarPx('--capGap', 4);
    var available = cap.clientWidth - (padX * 2);
    if (available <= 0) return;

    var target = available * 0.98;
    var scale = 1;

    var maxScale = 1.28;
    var minScale = 0.7;

    function applySize(s) {
      var a = Math.max(8, Math.round(baseAbbr * s));
      var d = Math.max(9, Math.round(baseDate * s));
      var t = Math.max(8, Math.round(baseTime * s));
      abbr.style.fontSize = a + 'px';
      date.style.fontSize = d + 'px';
      time.style.fontSize = t + 'px';
      return { a: a, d: d, t: t };
    }

    applySize(scale);
    var dayWidth = day.getBoundingClientRect().width;
    var timeWidth = time.getBoundingClientRect().width;
    var total = dayWidth + gap + timeWidth;
    if (total <= 0) return;

    var capH = cap.clientHeight;
    var currentH = Math.max(day.getBoundingClientRect().height, time.getBoundingClientRect().height);
    if (currentH > 0) {
      var heightScale = (capH - 4) / currentH;
      if (heightScale < scale) scale = heightScale;
    }
    scale = Math.min(maxScale, Math.max(minScale, scale * (target / total)));
    applySize(scale);

    dayWidth = day.getBoundingClientRect().width;
    timeWidth = time.getBoundingClientRect().width;
    total = dayWidth + gap + timeWidth;
    if (total > target && scale > minScale) {
      scale = Math.max(minScale, scale * (target / total));
      applySize(scale);
    }
  }

  function fitAllCaps() {
    var caps = document.querySelectorAll('.cap');
    for (var i = 0; i < caps.length; i++) {
      fitCapText(caps[i]);
    }
  }

  function requestFitCapsAfterFonts() {
    if (!document.fonts || !document.fonts.load) return;
    Promise.all([
      document.fonts.load('16px "TonduBeta"'),
      document.fonts.load('16px "FixelExtraBold"')
    ]).then(function () {
      requestFitCaps();
    });
  }

  function pad2(n) { n = parseInt(n, 10); return (n < 10 ? '0' : '') + n; }
  function formatDayParts(dateStr) {
    if (!dateStr) return { abbr: '', date: '' };
    var d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return { abbr: '', date: dateStr };
    var jours = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'];
    return { abbr: jours[d.getDay()], date: pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) };
  }

  var rail = document.getElementById('rail'),
    strip = document.getElementById('strip'),
    panel = document.getElementById('panel'),
    pTitle = document.getElementById('p-title'),
    pReal = document.getElementById('p-real'),
    pCast = document.getElementById('p-cast'),
    pInfo = document.getElementById('p-info'),
    pGenres = document.getElementById('p-genres'),
    pSynopsis = document.getElementById('p-synopsis'),
    pShortfilm = document.getElementById('p-shortfilm'),
    pBackdropTop = document.getElementById('p-backdropTop'),
    pTrailer = document.getElementById('p-trailer'),
    todayBtn = document.getElementById('todayBtn'),
    thumbStrip = document.getElementById('thumb-strip'),
    pChipsTop = document.getElementById('p-chipsTop'),
    pRecomp = document.getElementById('p-recompenses'),
    calendarBtn = document.getElementById('calendarBtn'),
    calendarOverlay = document.getElementById('calendarOverlay'),
    calendarGrid = document.getElementById('calendarGrid'),
    calTitle = document.getElementById('calTitle'),
    calPrev = document.getElementById('calPrev'),
    calNext = document.getElementById('calNext');

  function hidePanel() {
    panel.classList.remove('visible');
    pTitle.textContent = '';
    pReal.textContent = '';
    pCast.textContent = '';
    pInfo.textContent = '';
    pGenres.textContent = '';
    pSynopsis.textContent = '';
    if (pShortfilm) {
      pShortfilm.textContent = '';
      pShortfilm.style.display = 'none';
    }
    setFeaturePhoto('');
    if (pTrailer) pTrailer.innerHTML = '';
  }

  function getAllocineURL(s) {
    return s.allocine_url || s.AllocineURL || s.allocine || s.url_allocine || s.AlloCine || s.allocineUrl || '';
  }

  function getCourtsMetrages(s) {
    var value = s && s.courts_metrages;
    if (!value) return [];
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value === 'string') {
      try {
        var parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
      } catch (err) {
        return [];
      }
    }
    return [];
  }

  function getCourtMetrageParts(item) {
    if (!item) return { titre: '', genre: '', duree: '', texte: '' };

    var titre = item.titre ? String(item.titre).trim() : '';
    var genre = item.genre ? String(item.genre).trim() : '';
    var duree = item.duree ? String(item.duree).trim() : '';
    var texte = item.texte ? String(item.texte).trim() : '';

    if ((!titre || !genre || !duree) && texte) {
      var parts = texte.split(/\s+-\s+/);
      if (!titre && parts[0]) titre = parts[0].trim();
      if (!genre && parts[1]) genre = parts[1].trim();
      if (!duree && parts[2]) duree = parts[2].trim();
    }

    return {
      titre: titre,
      genre: genre,
      duree: duree,
      credit: item.credit || '',
      texte: texte
    };
  }

  function appendCourtMetrageItem(container, item) {
    var parts = getCourtMetrageParts(item);
    if (!parts.titre && !parts.genre && !parts.duree && !parts.texte) return false;

    var itemSpan = document.createElement('span');
    itemSpan.className = 'shortfilmItem';

    if (parts.titre) {
      var titleSpan = document.createElement('span');
      titleSpan.className = 'shortfilmTitle';
      titleSpan.textContent = parts.titre;
      itemSpan.appendChild(titleSpan);
    } else if (parts.texte) {
      var fallbackSpan = document.createElement('span');
      fallbackSpan.className = 'shortfilmTitle';
      fallbackSpan.textContent = parts.texte;
      itemSpan.appendChild(fallbackSpan);
      container.appendChild(itemSpan);
      return true;
    }

    var metaParts = [];
    if (parts.genre) metaParts.push(parts.genre);
    if (parts.duree) metaParts.push(parts.duree);
    if (parts.credit) metaParts.push(parts.credit);
    if (metaParts.length) {
      var metaSpan = document.createElement('span');
      metaSpan.className = 'shortfilmMeta';
      metaSpan.textContent = ' - ' + metaParts.join(' - ');
      itemSpan.appendChild(metaSpan);
    }

    container.appendChild(itemSpan);
    return true;
  }

  function renderCourtMetrageLine(container, items) {
    if (!container) return false;
    container.textContent = '';
    if (!items || !items.length) return false;

    var validItems = items.filter(function (item) {
      var parts = getCourtMetrageParts(item);
      return !!(parts.titre || parts.genre || parts.duree || parts.texte);
    });
    if (!validItems.length) return false;

    var labelSpan = document.createElement('span');
    labelSpan.className = 'shortfilmLabel';
    labelSpan.textContent = validItems.length > 1 ? 'Courts métrages avant le film : ' : 'Court métrage avant le film : ';
    container.appendChild(labelSpan);

    validItems.forEach(function (item, index) {
      if (index > 0) {
        var sep = document.createElement('span');
        sep.className = 'shortfilmItemSeparator';
        sep.textContent = ' / ';
        container.appendChild(sep);
      }
      appendCourtMetrageItem(container, item);
    });

    return true;
  }

  var programmePictureMedia = '(max-width: 640px) and (hover: none) and (pointer: coarse)';

  function mobileImageSources(url, use) {
    var poster = url.match(/^(https:\/\/fr\.web\.img\d+\.acsta\.net)\/c_310_420(\/(?:img|pictures|medias)\/[^?#]+)([?#].*)?$/i);
    var photo = url.match(/^(https:\/\/fr\.web\.img\d+\.acsta\.net)(\/(?:img|pictures|medias)\/[^?#]+)([?#].*)?$/i);
    var tmdb = url.match(/^(https:\/\/image\.tmdb\.org\/t\/p)\/(?:original|w780)(\/[^?#]+)$/i);
    var sizes;
    var source = use === 'poster' ? poster : photo;

    if (source) {
      switch (use) {
        case 'poster': sizes = ['c_155_210', 'c_279_378']; break;
        case 'thumb': sizes = ['r_256_256', 'r_480_480']; break;
        case 'feature': sizes = ['r_640_640', 'r_960_960']; break;
      }
    } else if (tmdb) {
      source = tmdb;
      switch (use) {
        case 'poster': sizes = ['w185', 'w342']; break;
        case 'thumb': sizes = ['w300', 'w780']; break;
        case 'feature': sizes = ['w780', 'w1280']; break;
      }
    }

    if (!sizes) return '';
    return sizes.map(function (size, index) {
      return source[1] + '/' + size + source[2] + (source[3] || '') + ' ' + (index + 1) + 'x';
    }).concat(url + ' 3x').join(', ');
  }

  function wrapProgrammeImage(image) {
    var picture = document.createElement('picture');
    picture.className = 'programme-picture';
    var source = document.createElement('source');
    source.media = programmePictureMedia;
    if (image.parentNode) image.before(picture);
    picture.append(source, image);
    image.addEventListener('error', function (event) {
      if (!source.hasAttribute('srcset') || !window.matchMedia(source.media).matches || image.currentSrc === image.src) return;
      // Revenir au fichier existant si le CDN ne sert pas la taille demandée.
      event.stopImmediatePropagation();
      source.removeAttribute('srcset');
    });
    return picture;
  }

  function setProgrammeImage(image, url, use) {
    var source = image.parentNode.firstElementChild;
    var mobileSources = mobileImageSources(url, use);
    if (mobileSources) source.srcset = mobileSources;
    else source.removeAttribute('srcset');

    if (url) image.src = url;
    else image.removeAttribute('src');
  }

  wrapProgrammeImage(pBackdropTop);

  function setFeaturePhoto(url) {
    if (/^https:\/\/image\.tmdb\.org\/t\/p\/w780\//i.test(url)) {
      pBackdropTop.sizes = '(max-width: 860px) 100vw, 480px';
      pBackdropTop.srcset = url.replace('/w780/', '/w300/') + ' 300w, ' + url + ' 780w, ' +
        url.replace('/w780/', '/w1280/') + ' 1280w';
    } else {
      pBackdropTop.removeAttribute('srcset');
    }
    setProgrammeImage(pBackdropTop, url, 'feature');
    pBackdropTop.style.display = url ? 'block' : 'none';
  }

  function cleanChipText(value) {
    return String(value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function normalizeChipKey(value) {
    var text = cleanChipText(value).toLowerCase();
    if (text.normalize) text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return text;
  }

  function pushUniqueChip(labels, label) {
    var clean = cleanChipText(label);
    if (!clean) return;
    var key = normalizeChipKey(clean);
    for (var i = 0; i < labels.length; i++) {
      if (normalizeChipKey(labels[i]) === key) return;
    }
    labels.push(clean);
  }

  function normalizeCategoryToken(token) {
    var text = cleanChipText(token);
    if (!text) return '';
    text = text.replace(/\bDOC\b/gi, 'Documentaire');
    if (/\bSCOL\b/i.test(text)) return 'Scolaire';
    text = text.replace(/\bJP\b/gi, '');
    text = cleanChipText(text.replace(/\s*-\s*/g, ' - '));
    return text;
  }

  function formatMoneyToken(rawValue) {
    var raw = String(rawValue || '').replace(',', '.');
    var n = parseFloat(raw);
    if (isNaN(n)) return String(rawValue || '');
    if (Math.abs(n - Math.round(n)) < 0.000001) return String(Math.round(n)) + ' \u20ac';
    return n.toFixed(2).replace('.', ',') + ' \u20ac';
  }

  function normalizeTarifText(value) {
    var text = cleanChipText(value);
    if (!text) return '';
    text = text.replace(/\bJP\b/gi, '');
    text = text.replace(/\bTU\b/gi, 'Tarif Unique');
    text = text.replace(/\bADH\b|\bADH(?=\d)/gi, 'Adh\u00e9rent');
    text = text.replace(/([A-Za-z])(\d)/g, '$1 $2');
    text = text.replace(/(\d)([A-Za-z])/g, '$1 $2');
    text = text.replace(/\s*-\s*/g, ' - ');
    text = text.replace(/\s*\/\s*/g, ' / ');
    text = text.replace(/\b(\d+(?:[.,]\d+)?)\b(?![.,]\d|\s*(?:ans?\b|h\b|heure?s?\b)|\/\d)(?:\s*(?:€+|euros?\b))?/gi, function (_, num) {
      return formatMoneyToken(num);
    });
    text = cleanChipText(text);
    text = text.replace(/^tarif\s*:?\s*/i, '');
    return text;
  }

  function extractAgeFromText(value) {
    var text = cleanChipText(value);
    if (!text) return null;
    if (text.normalize) {
      text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    var m = /\b(?:a\s*partir\s*de|des)\s*(\d{1,2})\s*ans?\b/i.exec(text);
    if (!m) return null;
    var age = parseInt(m[1], 10);
    return isNaN(age) ? null : age;
  }

  function makeTopChips(s) {
    var labels = [];
    var categorie = cleanChipText(s.categorie || '');
    var parts = categorie ? categorie.match(/(?:\d[.,]\d|[^;,])+/g) || [] : [];
    var jpDetected = /\bjp\b/i.test(categorie) || /jeune\s+public/i.test(categorie) || /\bjp\b/i.test(s.tarif || '');

    parts.forEach(function (part) {
      var normalized = normalizeCategoryToken(part);
      if (!normalized) return;
      if (/^jeune\s+public$/i.test(normalized) || /\bjp\b/i.test(normalized)) {
        jpDetected = true;
        return;
      }
      pushUniqueChip(labels, normalized);
    });

    if (jpDetected) pushUniqueChip(labels, 'Jeune Public');
    var ageMin = parseInt(cleanChipText(s.age_min || ''), 10);
    if (isNaN(ageMin) || ageMin <= 0) {
      var ageFromComment = extractAgeFromText(s.commentaire || '');
      if (ageFromComment) ageMin = ageFromComment;
    }
    if (jpDetected && !isNaN(ageMin) && ageMin > 0) {
      pushUniqueChip(labels, '\u00c0 partir de ' + ageMin + ' ans');
    }

    var courtsMetrages = getCourtsMetrages(s);
    if (courtsMetrages.length) {
      pushUniqueChip(labels, courtsMetrages.length > 1 ? 'Courts métrages avant le film' : 'Court métrage avant le film');
    }

    var commentaire = cleanChipText(s.commentaire || '');
    if (commentaire) pushUniqueChip(labels, commentaire);

    var tarifText = normalizeTarifText(s.tarif || '');
    if (tarifText) pushUniqueChip(labels, 'Tarif : ' + tarifText);

    return labels;
  }

  // convertit date+heure (format JSON uniforme) en timestamp local
  function seanceTimestamp(s) {
    if (!s || !s.date || !s.heure) return NaN;
    var datePart = s.date.trim();
    var timePart = s.heure.trim();
    var y = parseInt(datePart.slice(0, 4), 10);
    var m = parseInt(datePart.slice(5, 7), 10) - 1;
    var d = parseInt(datePart.slice(8, 10), 10);
    var hh = parseInt(timePart.slice(0, 2), 10) || 0;
    var mm = parseInt(timePart.slice(3, 5), 10) || 0;
    return new Date(y, m, d, hh, mm, 0, 0).getTime();
  }

  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function toISODate(y, m, d) {
    var mm = (m < 10 ? '0' + m : '' + m);
    var dd = (d < 10 ? '0' + d : '' + d);
    return y + '-' + mm + '-' + dd;
  }

  function buildDateIndexMap(list) {
    var map = {};
    (Array.isArray(list) ? list : []).forEach(function (item, idx) {
      if (item && item.date && map[item.date] === undefined) {
        map[item.date] = idx;
      }
    });
    return map;
  }

  function wrapTrailer(inner) {
    return '<div class="trailer-frame">' + inner + '</div>';
  }

  function _matchYouTubeId(url) {
    if (!url) return '';
    var m = /v=([a-zA-Z0-9_-]{6,})/.exec(url);
    if (m && m[1]) return m[1];
    m = /youtu\.be\/([a-zA-Z0-9_-]{6,})/.exec(url);
    if (m && m[1]) return m[1];
    m = /youtube\.com\/embed\/([a-zA-Z0-9_-]{6,})/.exec(url);
    return (m && m[1]) ? m[1] : '';
  }

  function _matchVimeoId(url) {
    if (!url) return '';
    var m = /vimeo\.com\/([0-9]+)/.exec(url);
    if (m && m[1]) return m[1];
    m = /player\.vimeo\.com\/video\/([0-9]+)/.exec(url);
    return (m && m[1]) ? m[1] : '';
  }

  function _matchDailymotionId(url) {
    if (!url) return '';
    var m = /dailymotion\.com\/video\/([a-zA-Z0-9]+)/.exec(url);
    if (m && m[1]) return m[1];
    m = /dailymotion\.com\/embed\/video\/([a-zA-Z0-9]+)/.exec(url);
    if (m && m[1]) return m[1];
    m = /dai\.ly\/([a-zA-Z0-9]+)/.exec(url);
    return (m && m[1]) ? m[1] : '';
  }

  function _matchDirectVideoUrl(url) {
    if (!url) return '';
    var m = /^(https?:\/\/[^\s"'<>]+\.(?:mp4|m3u8)(?:\?[^\s"'<>]*)?)$/i.exec(String(url).trim());
    return (m && m[1]) ? m[1] : '';
  }

  function buildTrailerHtml(url, title) {
    if (!url) return '';
    // Le titre du programme peut contenir des guillemets, y compris dans le titre d'une iframe.
    title = String(title || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
    var yt = _matchYouTubeId(url);
    if (yt) {
      var ySrc = 'https://www.youtube.com/embed/' + yt + '?autoplay=0&rel=0';
      var yTitle = title ? 'Bande-annonce - ' + title : 'Bande-annonce';
      return wrapTrailer('<iframe src="' + ySrc + '" title="' + yTitle + '" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>');
    }
    var vm = _matchVimeoId(url);
    if (vm) {
      var vSrc = 'https://player.vimeo.com/video/' + vm + '?autoplay=0';
      var vTitle = title ? 'Bande-annonce - ' + title : 'Bande-annonce';
      return wrapTrailer('<iframe src="' + vSrc + '" title="' + vTitle + '" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>');
    }
    var dm = _matchDailymotionId(url);
    if (dm) {
      var dSrc = 'https://www.dailymotion.com/embed/video/' + dm;
      var dTitle = title ? 'Bande-annonce - ' + title : 'Bande-annonce';
      return wrapTrailer('<iframe src="' + dSrc + '" title="' + dTitle + '" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>');
    }
    var direct = _matchDirectVideoUrl(url);
    if (direct) {
      var mime = /\.m3u8(?:\?|$)/i.test(direct) ? 'application/x-mpegURL' : 'video/mp4';
      return wrapTrailer('<video controls preload="metadata"><source src="' + direct + '" type="' + mime + '"></video>');
    }
    return '';
  }

  function openPanel(s) {
    if (!s) return;
    pTitle.textContent = s.titre || 'Titre inconnu';
    pReal.textContent = s.realisateur || '';
    pCast.textContent = s.acteurs_principaux || '';

    var infoParts = [];
    if (s.version) infoParts.push(s.version);
    if (s.annee) {
      var rawAnnee = String(s.annee);
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawAnnee);
      if (m) {
        infoParts.push(m[3] + '.' + m[2] + '.' + m[1]);
      } else {
        infoParts.push(rawAnnee);
      }
    }
    if (s.pays) infoParts.push(s.pays);
    if (s.duree_min) {
      var d = parseInt(s.duree_min, 10);
      if (!isNaN(d)) {
        if (d >= 60) {
          var h = Math.floor(d / 60);
          var m = d % 60;
          var txt = h + 'h' + (m > 0 ? String(m).padStart(2, '0') : '00');
          infoParts.push(txt);
        } else {
          infoParts.push(d + ' min');
        }
      }
    };
    pInfo.textContent = infoParts.join(' / ');

    pGenres.textContent = s.genres || '';

    // synopsis
    pSynopsis.textContent = s.synopsis || '';

    // lien Allociné
    var aUrl = getAllocineURL(s);
    if (aUrl && typeof aUrl === 'string' && aUrl.trim() !== '') {
      pSynopsis.appendChild(document.createElement('br'));
      pSynopsis.appendChild(document.createElement('br'));
      var a = document.createElement('a');
      var titre = (s.titre || 'Fiche');
      a.textContent = '"' + titre + '" sur Allociné';
      a.href = aUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      a.className = 'allocineLink';
      pSynopsis.appendChild(a);
    }

    if (pShortfilm) {
      var hasShortfilmLine = renderCourtMetrageLine(pShortfilm, getCourtsMetrages(s));
      pShortfilm.style.display = hasShortfilmLine ? 'block' : 'none';
    }

    // chips
    if (pChipsTop) {
      pChipsTop.innerHTML = '';
      var labels = makeTopChips(s);
      labels.forEach(function (label) {
        var chip = document.createElement('div');
        chip.className = 'chip';
        chip.textContent = label;
        pChipsTop.appendChild(chip);
      });
    }

    // recompenses
    if (pRecomp) {
      var rc = (s.recompenses || '').trim();
      if (rc) {
        pRecomp.textContent = rc;
        pRecomp.style.display = 'block';
        pRecomp.classList.remove('is-empty');
        pRecomp.removeAttribute('aria-hidden');
      } else {
        pRecomp.textContent = '';
        pRecomp.style.display = 'block';
        pRecomp.classList.add('is-empty');
        pRecomp.setAttribute('aria-hidden', 'true');
      }
    }

    // image principale
    var backdrops = Array.isArray(s.backdrops) ? s.backdrops : [];
    var best = (backdrops[0] || s.affiche_url || '');
    setFeaturePhoto(best);

    // GALERIE — affichage adapté au nombre d’images
    if (thumbStrip) {
      while (thumbStrip.firstChild) thumbStrip.removeChild(thumbStrip.firstChild);

      var urls = [];
      function imgKey(u) {
        if (!u) return '';
        var base = u.split('?')[0];
        var parts = base.split('/');
        return parts[parts.length - 1].toLowerCase();
      }
      var posterKey = imgKey(s.affiche_url || '');
      function pushU(u) {
        if (!u) return;
        if (posterKey && imgKey(u) === posterKey) return;
        if (urls.indexOf(u) === -1) urls.push(u);
      }

      // images du JSON (premiere = image principale)
      backdrops.forEach(pushU);

      // max 5
      urls = urls.slice(0, 5);

      // 0 ou 1 -> pas de galerie
      if (urls.length <= 1) {
        thumbStrip.style.display = 'none';
        thumbStrip.className = 'thumb-strip';
      } else {
        thumbStrip.style.display = 'grid';
        // on remet la classe de base puis on ajoute le modificateur
        thumbStrip.className = 'thumb-strip thumb-strip--' + urls.length;

        urls.forEach(function (u, i) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'thumb';
          btn.setAttribute('role', 'listitem');
          btn.setAttribute('aria-label', 'Image ' + (i + 1) + '/' + urls.length);
          var img = document.createElement('img');
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          btn.appendChild(wrapProgrammeImage(img));
          setProgrammeImage(img, String(u).replace('/w780/', '/w300/'), 'thumb');
          btn.addEventListener('click', function () {
            setFeaturePhoto(u);
            var kids = thumbStrip.querySelectorAll('.thumb');
            kids.forEach(function (k, j) { k.setAttribute('aria-current', j === i ? 'true' : 'false'); });
          });
          if (i === 0) btn.setAttribute('aria-current', 'true');
          thumbStrip.appendChild(btn);
        });
      }
    }

    if (pTrailer) {
      var trailerHtml = buildTrailerHtml(s.trailer_url, s.titre);
      pTrailer.innerHTML = trailerHtml || '';
    }

    requestAnimationFrame(function () { panel.classList.add('visible'); });
  }

  var programmeStatus = document.getElementById('programme-status');
  var programmeRetry = document.getElementById('programme-retry');
  var programmePlaceholders = Array.from(strip.children);
  var programmeRequestPending = false;
  var posterObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var poster = entry.target;
        observer.unobserve(poster);
        setProgrammeImage(poster, poster.dataset.src, 'poster');
        delete poster.dataset.src;
      });
    }, { root: rail, rootMargin: '0px 48px' })
    : null;

  function renderPoster(s) {
    var frame = document.createElement('span');
    frame.className = 'poster-frame';
    frame.setAttribute('aria-hidden', 'true');

    var label = document.createElement('span');
    label.className = 'poster-label';
    label.textContent = s.titre || 'Séance';
    frame.appendChild(label);

    if (!s.affiche_url) return frame;

    var poster = document.createElement('img');
    poster.className = 'poster';
    poster.alt = '';
    poster.decoding = 'async';
    var picture = wrapProgrammeImage(poster);
    frame.classList.add('is-loading');
    poster.addEventListener('load', function () {
      frame.classList.remove('is-loading');
      frame.classList.add('is-loaded');
    }, { once: true });
    poster.addEventListener('error', function () {
      frame.classList.remove('is-loading');
      picture.remove();
    }, { once: true });
    frame.appendChild(picture);

    if (posterObserver) {
      poster.dataset.src = s.affiche_url;
      posterObserver.observe(poster);
    } else {
      poster.loading = 'lazy';
      setProgrammeImage(poster, s.affiche_url, 'poster');
    }
    return frame;
  }

  function renderColumn(s) {
    var col = document.createElement('button');
    col.type = 'button'; col.className = 'col';
    var card = document.createElement('span'); card.className = 'card';

    var cap = document.createElement('span'); cap.className = 'cap';
    var dayWrap = document.createElement('span'); dayWrap.className = 'day';
    var parts = formatDayParts(s.date);
    col.setAttribute('aria-label', [s.titre || 'Séance', parts.abbr, parts.date, s.heure].filter(Boolean).join(' '));
    var abbr = document.createElement('span'); abbr.className = 'abbr'; abbr.textContent = parts.abbr;
    var date = document.createElement('span'); date.className = 'date'; date.textContent = parts.date;
    dayWrap.appendChild(abbr); dayWrap.appendChild(date);
    cap.appendChild(dayWrap);

    var time = document.createElement('span'); time.className = 'time'; time.textContent = s.heure || ''; cap.appendChild(time);

    card.appendChild(cap); card.appendChild(renderPoster(s)); col.appendChild(card);
    col.addEventListener('click', function () { openPanel(s); });
    return col;
  }



  function updateCalendarData(list) {
    var map = buildDateIndexMap(list);
    window._futursList = list;
    window._dateIndexMap = map;
    window._availableDates = new Set(Object.keys(map));
  }

  function findIndexForDateOrNext(dateStr) {
    var map = window._dateIndexMap || {};
    if (map[dateStr] !== undefined) return map[dateStr];
    var list = window._futursList || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].date && list[i].date >= dateStr) return i;
    }
    return -1;
  }

  function scrollToFilmIndex(idx, placeSecond) {
    var list = window._futursList || [];
    if (idx < 0 || idx >= list.length) return;
    strip.querySelector('.programme-search-tail')?.remove();

    var selected = strip.children[idx];
    var first = strip.firstElementChild;
    var previous = placeSecond && idx > 0 ? strip.children[idx - 1] : selected;
    var left = previous.offsetLeft - first.offsetLeft;

    if (placeSecond && idx > 0) {
      var padding = getComputedStyle(rail);
      var start = parseFloat(padding.paddingLeft);
      var end = parseFloat(padding.paddingRight);
      var visibleWidth = rail.clientWidth - start - end;
      var step = selected.offsetLeft - previous.offsetLeft;
      // Sur un écran étroit, décaler juste assez pour dégager le film de la flèche droite.
      left += Math.min(step, Math.max(0, step + selected.offsetWidth - visibleWidth));

      // Laisser assez d'espace après la dernière vignette si le résultat est en fin de carrousel.
      if (left > rail.scrollWidth - rail.clientWidth) {
        var last = strip.children[list.length - 1];
        var contentEnd = start + last.offsetLeft - first.offsetLeft + last.offsetWidth;
        var tail = document.createElement('span');
        tail.className = 'programme-search-tail';
        tail.setAttribute('aria-hidden', 'true');
        tail.style.width = Math.ceil(rail.clientWidth + left - contentEnd) + 'px';
        strip.appendChild(tail);
      }
    }

    var motion = placeSecond && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rail.scrollTo({ left: left, behavior: motion ? 'auto' : 'smooth' });
    openPanel(list[idx]);
  }

  var programmeSearch = document.getElementById('programme-search');
  var searchInput = document.getElementById('programme-search-query');
  var searchStatus = document.getElementById('programme-search-status');
  var searchResults = document.getElementById('programme-search-results');
  var searchEntries = [];

  function searchText(value) {
    return String(value || '').toLowerCase().normalize('NFD')
      .replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function indexProgrammeSearch(list) {
    searchEntries = list.map(function (session, index) {
      var title = searchText(session.titre);
      var originalTitle = searchText(session.titre_original);
      var director = searchText(session.realisateur);
      var date = formatDayParts(session.date);
      var shortFilms = getCourtsMetrages(session).map(function (item) {
        var parts = getCourtMetrageParts(item);
        return [parts.titre, parts.genre, parts.credit, parts.texte].join(' ');
      });
      var extra = searchText([
        session.acteurs_principaux, session.genres, session.synopsis, session.pays,
        session.annee, session.duree_min, session.version, session.tarif, session.recompenses,
        session.categorie, session.commentaire, session.age_min, shortFilms,
        session.date, date.abbr, date.date, session.heure, (session.heure || '').replace(':', 'h')
      ].join(' '));
      var main = [title, originalTitle, director].join(' ');
      return {
        index: index,
        session: session,
        key: [title, director, session.annee || ''].join('|'),
        titles: [title, originalTitle],
        main: main,
        text: main + ' ' + extra,
        date: date
      };
    });
    if (programmeSearch.open) renderProgrammeSearch();
  }

  function renderProgrammeSearch() {
    var query = searchText(searchInput.value);
    if (!query || !searchEntries.length) {
      searchResults.replaceChildren();
      searchStatus.textContent = searchEntries.length ? '' : programmeStatus.textContent;
      return;
    }

    var words = query.split(' ');
    var matches = new Map();
    searchEntries.forEach(function (entry) {
      if (!words.every(function (word) { return entry.text.includes(word); })) return;
      var rank = 3;
      if (entry.titles.includes(query)) rank = 0;
      else if (entry.titles.some(function (title) { return title.startsWith(query); })) rank = 1;
      else if (words.every(function (word) { return entry.main.includes(word); })) rank = 2;
      var current = matches.get(entry.key);
      if (!current || rank < current.rank) matches.set(entry.key, { entry: entry, rank: rank });
    });

    var results = Array.from(matches.values()).sort(function (a, b) {
      return a.rank - b.rank || a.entry.index - b.entry.index;
    });
    var rows = document.createDocumentFragment();
    results.forEach(function (result) {
      var entry = result.entry;
      var item = document.createElement('li');
      var button = document.createElement('button');
      button.type = 'button';
      var title = document.createElement('strong');
      title.textContent = entry.session.titre || 'Titre inconnu';
      var detail = document.createElement('span');
      var sessionTime = [entry.date.abbr, entry.date.date, entry.session.heure].join(' ');
      detail.textContent = [entry.session.realisateur, sessionTime].filter(Boolean).join(' · ');
      button.append(title, detail);
      button.addEventListener('click', function () {
        programmeSearch.close();
        scrollToFilmIndex(entry.index, true);
        pTitle.focus({ preventScroll: true });
        pTitle.scrollIntoView({ block: 'nearest' });
      });
      item.appendChild(button);
      rows.appendChild(item);
    });
    searchResults.replaceChildren(rows);
    searchStatus.textContent = results.length
      ? results.length + (results.length === 1 ? ' film trouvé' : ' films trouvés')
      : 'Aucun film trouvé dans les séances à venir.';
  }

  document.getElementById('programme-search-toggle').addEventListener('click', function () {
    searchInput.value = '';
    renderProgrammeSearch();
    programmeSearch.showModal();
  });
  searchInput.addEventListener('input', renderProgrammeSearch);
  searchInput.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      programmeSearch.close();
    }
  });
  document.getElementById('programme-search-form').addEventListener('submit', function (event) {
    event.preventDefault();
    searchResults.querySelector('button')?.click();
  });

  var calState = { year: null, month: null };

  function renderCalendar() {
    if (!calendarGrid || !calTitle) return;
    var today = startOfDay(new Date());
    var year = calState.year;
    var month = calState.month;
    if (year === null || month === null) {
      year = today.getFullYear();
      month = today.getMonth();
      calState.year = year;
      calState.month = month;
    }

    var monthNames = [
      'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin',
      'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'
    ];
    calTitle.textContent = monthNames[month] + ' ' + year;

    var first = new Date(year, month, 1);
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var startOffset = (first.getDay() + 6) % 7;
    var available = window._availableDates || new Set();

    calendarGrid.innerHTML = '';
    var frag = document.createDocumentFragment();

    var week = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
    week.forEach(function (label) {
      var head = document.createElement('span');
      head.className = 'cal-dow';
      head.textContent = label;
      frag.appendChild(head);
    });

    for (var i = 0; i < startOffset; i++) {
      var empty = document.createElement('span');
      empty.className = 'cal-day cal-empty';
      frag.appendChild(empty);
    }

    for (var day = 1; day <= daysInMonth; day++) {
      var dateStr = toISODate(year, month + 1, day);
      var dateObj = new Date(year, month, day);
      var isPast = dateObj < today;
      var hasFilm = available.has(dateStr);
      var isActive = !isPast && hasFilm;

      var cell = document.createElement(isActive ? 'button' : 'span');
      cell.className = 'cal-day ' + (isActive ? 'is-active' : 'is-disabled');
      cell.textContent = String(day);
      if (isActive) {
        cell.type = 'button';
        (function (iso) {
          cell.addEventListener('click', function () {
            var idx = findIndexForDateOrNext(iso);
            scrollToFilmIndex(idx);
            closeCalendar();
          });
        })(dateStr);
      }
      frag.appendChild(cell);
    }

    calendarGrid.appendChild(frag);
  }

  function shiftCalendarMonth(delta) {
    var year = calState.year;
    var month = calState.month;
    if (year === null || month === null) {
      var now = new Date();
      year = now.getFullYear();
      month = now.getMonth();
    }
    month += delta;
    if (month < 0) { month = 11; year -= 1; }
    if (month > 11) { month = 0; year += 1; }
    calState.year = year;
    calState.month = month;
    renderCalendar();
  }

  function openCalendar() {
    if (!calendarOverlay) return;
    var now = new Date();
    var year = now.getFullYear();
    var month = now.getMonth();
    var today = startOfDay(now);
    var available = window._availableDates || new Set();
    var remaining = 0;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    for (var day = today.getDate(); day <= daysInMonth; day++) {
      var iso = toISODate(year, month + 1, day);
      if (available.has(iso)) remaining++;
    }
    if (remaining <= 2) {
      month += 1;
      if (month > 11) { month = 0; year += 1; }
    }
    calState.year = year;
    calState.month = month;
    calendarOverlay.classList.add('open');
    calendarOverlay.setAttribute('aria-hidden', 'false');
    renderCalendar();
  }

  function closeCalendar() {
    if (!calendarOverlay) return;
    calendarOverlay.classList.remove('open');
    calendarOverlay.setAttribute('aria-hidden', 'true');
  }
  // RENDER LIST filtré + trié
  function renderList(list) {
    var items = Array.isArray(list) ? list : [];
    var futurs = window.CineSeances.upcoming(items);

    updateCalendarData(futurs);
    if (calendarOverlay && calendarOverlay.classList.contains('open')) {
      renderCalendar();
    }

    hidePanel();
    if (posterObserver) posterObserver.disconnect();

    var cards = document.createDocumentFragment();
    futurs.forEach(function (s) {
      cards.appendChild(renderColumn(s));
    });
    strip.replaceChildren(cards);
    programmeStatus.textContent = futurs.length ? '' : 'Aucune séance à venir.';
    indexProgrammeSearch(futurs);
    requestFitCaps();

    if (futurs.length > 0) {
      openPanel(futurs[0]);
    }
  }

  async function loadJSON(usePreload) {
    if (programmeRequestPending) return;
    programmeRequestPending = true;
    var firstDisplay = !Array.isArray(window.films);
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 15000);

    if (firstDisplay) {
      rail.setAttribute('aria-busy', 'true');
      programmeStatus.textContent = 'Chargement des séances…';
      programmeRetry.setAttribute('aria-disabled', 'true');
      strip.replaceChildren(...programmePlaceholders);
    }

    try {
      var response = await fetch('./data/programme.json', {
        cache: usePreload ? 'default' : 'no-store',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var list = await response.json();
      if (!Array.isArray(list)) throw new Error('Programme invalide');

      if (firstDisplay) rail.scrollLeft = 0;
      renderList(list);
      window.films = list;
      var restoreFocus = document.activeElement === programmeRetry;
      programmeRetry.hidden = true;
      if (restoreFocus) (strip.firstElementChild || programmeStatus).focus({ preventScroll: true });
    } catch (e) {
      console.warn('Échec chargement JSON:', e.message);
      if (firstDisplay) {
        strip.replaceChildren();
        programmeStatus.textContent = 'Impossible de charger les séances.';
        programmeRetry.hidden = false;
        if (programmeSearch.open) renderProgrammeSearch();
      }
    } finally {
      clearTimeout(timeout);
      rail.removeAttribute('aria-busy');
      programmeRetry.removeAttribute('aria-disabled');
      programmeRequestPending = false;
    }
  }
  programmeRetry.addEventListener('click', function () { loadJSON(); });
  loadJSON(true);
  window.CineSeances.watchDayChange(function () {
    if (Array.isArray(window.films)) renderList(window.films);
  });
  requestFitCapsAfterFonts();
  // auto-refresh toutes les 30 minutes
  setInterval(function () {
    loadJSON();
  }, 30 * 60 * 1000);

  // ===================== ONGLET PDF : helpers =====================

  function todayISO() {
    var d = new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    var mm = (m < 10 ? '0' + m : '' + m);
    var dd = (day < 10 ? '0' + day : '' + day);
    return y + '-' + mm + '-' + dd;
  }

  function formatDateFR(iso) {
    if (!iso || iso.length < 10) return iso || '';
    return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  }

  // À partir de la liste complète, choisit le programme courant et le suivant
  function pickProgrammesPDF(liste) {
    var today = todayISO();
    var actuels = [];
    var futurs = [];

    (Array.isArray(liste) ? liste : []).forEach(function (p) {
      if (!p || !p.debut || !p.fin || !p.fichier) return;
      if (p.debut <= today && today <= p.fin) {
        actuels.push(p);
      } else if (p.debut > today) {
        futurs.push(p);
      }
    });

    actuels.sort(function (a, b) {
      // le plus récent d'abord
      return b.debut.localeCompare(a.debut);
    });

    futurs.sort(function (a, b) {
      // le prochain qui arrive
      return a.debut.localeCompare(b.debut);
    });

    return {
      courant: actuels.length ? actuels[0] : null,
      suivant: futurs.length ? futurs[0] : null
    };
  }

  function renderPdfTab(courant, suivant) {
    var panel = document.getElementById('pdf_panel');
    if (!panel) return;

    if (!courant && !suivant) {
      panel.innerHTML = '<p style="padding:16px;">Aucun programme PDF disponible pour le moment.</p>';
      return;
    }

    function bloc(p, titre) {
      if (!p) return '';
      var apercu = 'PDFs/' + encodeURIComponent(p.apercu || 'programme_page8.jpg');
      var label = 'Programme n°' + (p.numero || '') +
        (p.debut && p.fin ? ' — du ' + formatDateFR(p.debut) + ' au ' + formatDateFR(p.fin) : '');

      return (
        '<section class="pdf-tab-section">' +
          (titre ? '<h2 class="pdf-section-title">' + titre + '</h2>' : '') +
          '<div class="pdf-download">' +
            '<a class="btn-pdf" href="PDFs/' + encodeURIComponent(p.fichier) + '" target="_blank" rel="noopener">' +
              'Télécharger le PDF' + (p.numero ? ' n°' + p.numero : '') +
            '</a>' +
          '</div>' +
          '<div class="pdf-viewer">' +
            '<a class="pdf-img-link" href="' + apercu + '" target="_blank" rel="noopener">' +
              '<img class="pdf-img" src="' + apercu + '" alt="Dernière page du programme (image)" loading="lazy" decoding="async">' +
            '</a>' +
          '</div>' +
          '<p class="pdf-caption">' + label + '</p>' +
        '</section>'
      );
    }

    var html = '';
    html += bloc(courant, '');
    if (suivant) {
      html += bloc(suivant, 'Programme suivant');
    }
    panel.innerHTML = html;
  }

    function ensurePdfTabLoaded() {
    if (window._pdfTabLoaded && window._pdfList) {
      var pick = pickProgrammesPDF(window._pdfList);
      renderPdfTab(pick.courant, pick.suivant);
      return;
    }
    window._pdfTabLoaded = true;

    fetch('./data/PDFs.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (liste) {
        window._pdfList = Array.isArray(liste) ? liste : [];
        var pick = pickProgrammesPDF(window._pdfList);
        renderPdfTab(pick.courant, pick.suivant);
      })
      .catch(function (e) {
        console.warn('Erreur chargement PDFs.json:', e);
        var panel = document.getElementById('pdf_panel');
        if (panel) {
          panel.innerHTML = '<p style="padding:16px;">Impossible de charger le PDF pour le moment.</p>';
        }
      });
  }

  // ===================== ONGLET PROCHAINEMENT =====================

  function renderProchTab(list) {
    var cont = document.getElementById('coming_grid');
    if (!cont) return;

    if (!Array.isArray(list) || list.length === 0) {
      cont.innerHTML = '<p>Aucune affiche « prochainement » pour le moment.</p>';
      return;
    }

    cont.innerHTML = list.map(function (item) {
      if (!item || !item.poster) return '';
      var alt = item.alt || 'Affiche de film';
      return (
        '<div class="coming-poster-wrap">' +
          '<img class="coming-poster" src="' + item.poster + '" alt="' +
          alt.replace(/"/g, '&quot;') + '">' +
        '</div>'
      );
    }).join('');
  }

  function ensureProchTabLoaded() {
    if (window._prochLoaded) return;
    window._prochLoaded = true;

    fetch('./data/prochainement.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (list) {
        renderProchTab(list);
      })
      .catch(function (e) {
        console.warn('Erreur chargement prochainement.json:', e);
        var cont = document.getElementById('coming_grid');
        if (cont) {
          cont.innerHTML = '<p>Impossible de charger les films « prochainement ».</p>';
        }
      });
  }

  // ===================== ONGLET ARCHIVES =====================

  function renderArchivesTab(list) {
    var cont = document.getElementById('archives_list');
    if (!cont) return;

    if (!Array.isArray(list) || list.length === 0) {
      cont.innerHTML = '<p style="padding:16px;">Aucune archive disponible pour le moment.</p>';
      return;
    }

    var sorted = list.slice().sort(function (a, b) {
      return (b.debut || '').localeCompare(a.debut || '');
    });

    var html = '<ul class="archives-ul">';
    sorted.forEach(function (p) {
      if (!p || !p.fichier) return;
      var label = '';
      if (p.numero) {
        label += 'Programme n°' + p.numero + ' — ';
      }
      if (p.debut && p.fin) {
        label += 'du ' + formatDateFR(p.debut) + ' au ' + formatDateFR(p.fin);
      } else {
        label += p.fichier;
      }
      html += '<li><a href="PDFs/' + encodeURIComponent(p.fichier) +
              '" target="_blank" rel="noopener">' + label + '</a></li>';
    });
    html += '</ul>';

    cont.innerHTML = html;
  }

  function ensureArchivesTabLoaded() {
    if (window._archivesLoaded && window._pdfList) {
      renderArchivesTab(window._pdfList);
      return;
    }
    window._archivesLoaded = true;

    if (window._pdfList) {
      renderArchivesTab(window._pdfList);
      return;
    }

    fetch('./data/PDFs.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (liste) {
        window._pdfList = Array.isArray(liste) ? liste : [];
        renderArchivesTab(window._pdfList);
      })
      .catch(function (e) {
        console.warn('Erreur chargement PDFs.json (archives):', e);
        var cont = document.getElementById('archives_list');
        if (cont) {
          cont.innerHTML = '<p style="padding:16px;">Impossible de charger les archives.</p>';
        }
      });
  }



      function selView(n, litag) {
    var ids = ['program_panel', 'pdf_panel', 'proch_panel', 'archives_panel'];

    ids.forEach(function (id, idx) {
      var el = document.getElementById(id);
      if (!el) return;
      el.style.display = (idx === (n - 1) ? 'block' : 'none');
    });

    if (n === 2) {
      ensurePdfTabLoaded();
    } else if (n === 3) {
      ensureProchTabLoaded();
    } else if (n === 4) {
      ensureArchivesTabLoaded();
    }

    var tabs = document.getElementById("tabs");
    var ca = Array.prototype.slice.call(tabs.querySelectorAll("li"));
    ca.forEach(function (elem) {
      elem.className = "";
    });
    if (litag) {
      litag.className = "selected";
    }
  }



    // drag scroll + flèches + onglets
  (function () {
    console.log("main functiion");
    var isDown = false, startX = 0, startY = 0, startScroll = 0;
    var leftBtn = document.getElementById('leftBtn'),
        rightBtn = document.getElementById('rightBtn'),
        jumpStartBtn = document.getElementById('jumpStartBtn');
    var li_prog  = document.getElementById("li_prog"),
        li_pdf   = document.getElementById("li_pdf"),
        li_proch = document.getElementById("li_proch"),
        li_arch  = document.getElementById("li_arch");

    rail.addEventListener('mousedown', function (e) {
      isDown = true;
      startX = e.pageX;
      startScroll = rail.scrollLeft;
      e.preventDefault();
    });
    window.addEventListener('mouseup', function () { isDown = false; });
    window.addEventListener('mousemove', function (e) {
      if (!isDown) return;
      rail.scrollLeft = startScroll - (e.pageX - startX);
    });
    rail.addEventListener('touchstart', function (e) {
      isDown = true;
      startX = e.touches[0].pageX;
      startY = e.touches[0].pageY;
      startScroll = rail.scrollLeft;
    }, { passive: true });
    rail.addEventListener('touchend', function () { isDown = false; });
    rail.addEventListener('touchmove', function (e) {
      if (!isDown) return;
      var dx = e.touches[0].pageX - startX;
      var dy = e.touches[0].pageY - startY;
      if (Math.abs(dy) > Math.abs(dx)) {
        isDown = false;
        return;
      }
      rail.scrollLeft = startScroll - dx;
    }, { passive: true });

    // Laisse le scroll vertical de la page fonctionner au-dessus du carousel (avec inertie)
    var wheelVel = 0;
    var wheelRaf = null;
    function wheelDeltaToPixels(e) {
      var dy = e.deltaY || 0;
      if (e.deltaMode === 1) dy *= 16; // lignes -> pixels
      else if (e.deltaMode === 2) dy *= window.innerHeight; // pages -> pixels
      return dy;
    }
    function applyWheel() {
      var abs = Math.abs(wheelVel);
      if (abs < 0.2) {
        wheelVel = 0;
        wheelRaf = null;
        return;
      }
      var scroller = document.scrollingElement || document.documentElement;
      scroller.scrollTop += wheelVel;
      wheelVel *= 0.86;
      wheelRaf = requestAnimationFrame(applyWheel);
    }
    rail.addEventListener('wheel', function (e) {
      var absY = Math.abs(e.deltaY);
      var absX = Math.abs(e.deltaX);
      if (absY > absX && !e.shiftKey) {
      wheelVel += wheelDeltaToPixels(e) * 0.21;
        // clamp to avoid huge jumps
      if (wheelVel > 72) wheelVel = 72;
      if (wheelVel < -72) wheelVel = -72;
        if (!wheelRaf) wheelRaf = requestAnimationFrame(applyWheel);
        e.preventDefault();
      }
    }, { passive: false });

    var step = function () {
      var colW = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--colW'), 10) || 220;
      var gap  = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--gap'), 10) || 12;
      return colW + gap;
    };

    leftBtn.addEventListener('click', function () {
      rail.scrollBy({ left: -step(), behavior: 'smooth' });
    });
    rightBtn.addEventListener('click', function () {
      rail.scrollBy({ left: step(), behavior: 'smooth' });
    });
    if (jumpStartBtn) {
      jumpStartBtn.addEventListener('click', function () {
        strip.querySelector('.programme-search-tail')?.remove();
        rail.scrollTo({ left: 0, behavior: 'smooth' });
      });
    }

    if (calendarBtn) {
      calendarBtn.addEventListener('click', function () {
        openCalendar();
      });
    }
    if (calendarOverlay) {
      calendarOverlay.addEventListener('click', function (e) {
        if (e.target === calendarOverlay) closeCalendar();
      });
    }
    if (calPrev) {
      calPrev.addEventListener('click', function () {
        shiftCalendarMonth(-1);
      });
    }
    if (calNext) {
      calNext.addEventListener('click', function () {
        shiftCalendarMonth(1);
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && calendarOverlay && calendarOverlay.classList.contains('open')) {
        closeCalendar();
      }
    });


    // Onglets
    if (li_prog)  li_prog.addEventListener("click", function () { selView(1, li_prog); });
    if (li_pdf)   li_pdf.addEventListener("click", function () { selView(2, li_pdf); });
    if (li_proch) li_proch.addEventListener("click", function () { selView(3, li_proch); });
    if (li_arch)  li_arch.addEventListener("click", function () { selView(4, li_arch); });

    // État initial : programme
    selView(1, li_prog);
  })();

})();
