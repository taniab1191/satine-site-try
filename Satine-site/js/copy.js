/* SATINÉ — Копіювання контактів (email та телефон) у колонтитулі по кліку */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    const contactLinks = document.querySelectorAll('.copy-contact-link');

    contactLinks.forEach(function (link) {
      link.addEventListener('click', function (event) {
        const valueToCopy =
          link.getAttribute('data-copy') ||
          link.textContent.replace(/^Email:\s*/i, '').trim();
        const statusEl = link.parentElement
          ? link.parentElement.querySelector('.copy-contact-status')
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

        if (!valueToCopy) return;

        event.preventDefault();

        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard
            .writeText(valueToCopy)
            .then(showCopied)
            .catch(function () {
              fallbackCopy(valueToCopy);
            });
        } else {
          fallbackCopy(valueToCopy);
        }
      });
    });
  });
})();