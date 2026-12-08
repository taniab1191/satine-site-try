 function resizeShelfMap() {
      const img = document.getElementById('shelf-img');
      const map = document.getElementById('satine-shelf-map');
      if (!img || !map) return;

      const origW = 1024;
      const origH = 559;
      const boxW = img.clientWidth;
      const boxH = img.clientHeight;

      const scale = Math.max(boxW / origW, boxH / origH);
      const renderedW = origW * scale;
      const renderedH = origH * scale;
      const offsetX = (boxW - renderedW) / 2;
      const offsetY = (boxH - renderedH) / 2;

      const areas = map.getElementsByTagName('area');
      for (let area of areas) {
        if (!area.dataset.origCoords) {
          area.dataset.origCoords = area.coords;
        }
        const orig = area.dataset.origCoords.split(',').map(Number);
        area.coords = [
          Math.round(orig[0] * scale + offsetX),
          Math.round(orig[1] * scale + offsetY),
          Math.round(orig[2] * scale + offsetX),
          Math.round(orig[3] * scale + offsetY)
        ].join(',');
      }
    }
     
/* SATINÉ — Копіювання електронної пошти у колонтитулі по кліку */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    const emailLinks = document.querySelectorAll('.copy-email-link');

    emailLinks.forEach(function (link) {
      link.addEventListener('click', function (event) {
        const email =
          link.getAttribute('data-email') ||
          link.textContent.replace(/^Email:\s*/i, '').trim();
        const statusEl = link.parentElement
          ? link.parentElement.querySelector('.copy-email-status')
          : null;

        function showCopied() {
          if (!statusEl) return;
          statusEl.textContent = ' — скопійовано!';
          window.setTimeout(function () {
            statusEl.textContent = '';
          }, 2000);
        }

        function fallbackCopy(text) {
          const tempInput = document.createElement('input');
          tempInput.value = text;
          document.body.appendChild(tempInput);
          tempInput.select();
          document.execCommand('copy');
          document.body.removeChild(tempInput);
          showCopied();
        }

        if (!email) return;

        event.preventDefault();

        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard
            .writeText(email)
            .then(showCopied)
            .catch(function () {
              fallbackCopy(email);
            });
        } else {
          fallbackCopy(email);
        }
      });
    });
  });
})();

    window.addEventListener('load', resizeShelfMap);
    window.addEventListener('resize', resizeShelfMap);