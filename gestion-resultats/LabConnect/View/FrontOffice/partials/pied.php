<?php if (!empty($espacePatient)): ?>
    <footer class="ps-footer">LabConnect · Espace patient · Projet Web 2A – données fictives</footer>
  </div>
</div>
</body>
</html>
<?php return; endif; ?>
  <footer>
    <div class="container">
      <div class="row">
        <div class="col-md-4 col-sm-4">
          <div class="footer-thumb">
            <img src="public/images/logo.png" class="footer-logo" alt="LabConnect">
            <h4>Contact</h4>
            <p>Réseau de laboratoires d’analyses médicales : rendez-vous et résultats en ligne.</p>
            <div class="contact-info">
              <p><i class="fa fa-phone" aria-hidden="true"></i> <a href="tel:+21671000000">+216 71 000 000</a></p>
              <p><i class="fa fa-envelope-o" aria-hidden="true"></i> <a href="mailto:contact@labconnect.tn">contact@labconnect.tn</a></p>
            </div>
          </div>
        </div>
        <div class="col-md-4 col-sm-4">
          <div class="footer-thumb">
            <div class="opening-hours">
              <h4>Horaires</h4>
              <p>Lundi - Vendredi <span>7h00 - 18h00</span></p>
              <p>Samedi <span>7h00 - 13h00</span></p>
              <p>Dimanche <span>Fermé</span></p>
            </div>
          </div>
        </div>
        <div class="col-md-4 col-sm-4">
          <div class="footer-thumb">
            <h4>Espace patient</h4>
            <ul class="odd-list">
              <li><a href="<?= escape(urlRoute('/resultats/')) ?>"><b>Mes résultats</b> · notifications et PDF</a></li>
              <li><a href="<?= escape(urlRoute('/resultats/evolution')) ?>"><b>Évolution</b> · courbes et tendance</a></li>
              <li><a href="<?= escape(urlRoute('/verifier')) ?>"><b>Vérifier</b> · authenticité d’un PDF</a></li>
            </ul>
          </div>
        </div>
        <div class="col-md-12 col-sm-12 border-top">
          <div class="copyright-text">
            <p>Copyright &copy; 2026 LabConnect | Projet Web 2A – données fictives</p>
          </div>
        </div>
      </div>
    </div>
  </footer>
</body>
</html>
