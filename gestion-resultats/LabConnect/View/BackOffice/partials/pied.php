    </main>
    <footer class="bo-footer">LabConnect Back Office · Projet Web 2A · données fictives</footer>
  </div>
</div>

<!-- Palette de recherche rapide (Ctrl + K) -->
<dialog id="palette" class="bo-palette" aria-label="Recherche rapide">
  <div class="palette-input">
    <i class="fa fa-search" aria-hidden="true"></i>
    <label class="sr-only" for="palette-q">Rechercher</label>
    <input id="palette-q" placeholder="Page, patient, résultat, analyse…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-describedby="palette-error">
    <kbd>Échap</kbd>
  </div>
  <p class="palette-error" id="palette-error"></p>
  <ul id="palette-list" class="palette-list" role="listbox"></ul>
  <p class="palette-help">↑ ↓ pour naviguer · Entrée pour ouvrir</p>
</dialog>

<div class="bo-toasts" id="bo-toasts" aria-live="polite"></div>
</body>
</html>
