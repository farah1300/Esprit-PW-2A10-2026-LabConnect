/* LabConnect – Conseils : liens de partage */
(function () {
  'use strict';
  var url = encodeURIComponent(location.href.split('#')[0]);
  var title = encodeURIComponent(document.title);
  var fb = document.getElementById('sh-fb'), li = document.getElementById('sh-li'), ml = document.getElementById('sh-mail');
  if (fb) fb.href = 'https://www.facebook.com/sharer/sharer.php?u=' + url;
  if (li) li.href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + url;
  if (ml) ml.href = 'mailto:?subject=' + title + '&body=' + url;
})();
