<?php
require_once __DIR__ . '/../backend/controllers/ReclamationController.php';

$controller = new ReclamationController($pdo);
$feedback = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $reclamationId = (int) ($_POST['reclamation_id'] ?? 0);
    $message = (string) ($_POST['message'] ?? '');
    $feedback = $controller->addReponse($reclamationId, $message, 'Responsable');
}

$resolvedList = $controller->getResolvedReclamations();
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Répondre aux réclamations – LabConnect</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --p: #4A1E56;
      --p2: #6b3a7a;
      --bg: #f4f1f6;
      --card: #ffffff;
      --txt: #2b2b2b;
      --mut: #666666;
      --line: #dcd4e2;
      --ok: #2e8b57;
      --ok-bg: #e3f5eb;
      --ko: #c0392b;
      --ko-bg: #fdeae8;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      font-family: 'Poppins', system-ui, sans-serif;
      background: var(--bg);
      color: var(--txt);
    }
    .topbar {
      background: var(--p);
      color: #ffffff;
      padding: 16px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.3px;
    }
    .brand span {
      font-weight: 400;
      opacity: 0.85;
    }
    .wrap {
      max-width: 920px;
      margin: 40px auto;
      padding: 0 20px;
    }
    .panel {
      background: var(--card);
      border-radius: 12px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(74, 30, 86, 0.08);
      border-top: 5px solid var(--p);
    }
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    h1 {
      margin: 0;
      font-size: 26px;
      color: var(--p);
    }
    .feedback {
      margin-bottom: 18px;
      padding: 11px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
    }
    .feedback.ok {
      background: var(--ok-bg);
      color: var(--ok);
      border: 1px solid #b8e0c8;
    }
    .feedback.err {
      background: var(--ko-bg);
      color: var(--ko);
      border: 1px solid #f2b8b2;
    }
    .rec-list {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .rec-card {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 20px 22px;
      background: #ffffff;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    .rec-card:hover {
      border-color: var(--p2);
      box-shadow: 0 6px 18px rgba(74, 30, 86, 0.06);
    }
    .rec-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }
    .rec-author {
      font-size: 16px;
      font-weight: 600;
      color: var(--txt);
    }
    .rec-date {
      font-size: 13px;
      font-weight: 400;
      color: var(--mut);
      margin-left: 8px;
    }
    .card-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .badge.resolue {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      background: var(--ok-bg);
      color: var(--ok);
    }
    .btn-reply {
      background: #f0e8f4;
      color: var(--p);
      border: 1px solid #d5c2df;
      padding: 6px 14px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-reply:hover {
      background: var(--p);
      color: #ffffff;
      border-color: var(--p);
    }
    .rec-text {
      margin: 0;
      font-size: 14px;
      line-height: 1.6;
      color: #3d3d3d;
    }
    .sent-reply {
      margin-top: 14px;
      padding: 12px 14px;
      background: #f8f5fa;
      border-left: 4px solid var(--p);
      border-radius: 6px;
      font-size: 13.5px;
      color: var(--txt);
    }
    .sent-reply strong {
      display: block;
      font-size: 12px;
      color: var(--p);
      margin-bottom: 4px;
    }
    .reply-box {
      display: none;
      margin-top: 14px;
    }
    .reply-box.active {
      display: block;
    }
    .reply-box textarea {
      width: 100%;
      min-height: 100px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.5;
      color: var(--txt);
      resize: vertical;
    }
    .reply-box textarea:focus {
      outline: 2px solid var(--p2);
      border-color: transparent;
    }
    .reply-actions {
      display: flex;
      gap: 10px;
      margin-top: 10px;
    }
    .btn-send {
      background: var(--p);
      color: #ffffff;
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-send:hover {
      background: var(--p2);
    }
    .btn-cancel {
      background: #ebe7ee;
      color: var(--txt);
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    .btn-cancel:hover {
      background: #ded7e3;
    }
    .empty-msg {
      text-align: center;
      padding: 32px 16px;
      color: var(--mut);
      font-size: 14px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">Lab<span>Connect</span></div>
    <div>Module Réclamations</div>
  </header>

  <main class="wrap">
    <section class="panel">
      <div class="panel-head">
        <h1>Répondre aux réclamations résolues</h1>
      </div>

      <?php if ($feedback !== null): ?>
        <div class="feedback <?php echo $feedback['ok'] ? 'ok' : 'err'; ?>" role="status" aria-live="polite">
          <?php echo htmlspecialchars($feedback['message'], ENT_QUOTES, 'UTF-8'); ?>
        </div>
      <?php endif; ?>

      <?php if (count($resolvedList) === 0): ?>
        <div class="empty-msg">Aucune réclamation résolue pour le moment.</div>
      <?php else: ?>
        <div class="rec-list">
          <?php foreach ($resolvedList as $rec): ?>
            <?php
              $id = (int) $rec['id'];
              $fullName = htmlspecialchars($rec['prenom'] . ' ' . $rec['nom'], ENT_QUOTES, 'UTF-8');
              $dateShort = htmlspecialchars(substr((string) $rec['date_creation'], 0, 10), ENT_QUOTES, 'UTF-8');
              $reponses = $rec['reponses'] ?? [];
            ?>
            <article class="rec-card">
              <div class="rec-top">
                <div>
                  <span class="rec-author"><?php echo $fullName; ?></span>
                  <span class="rec-date">• <?php echo $dateShort; ?></span>
                </div>
                <div class="card-right">
                  <span class="badge resolue">Résolue</span>
                  <button type="button" class="btn-reply" onclick="openReplyBox(this)">Répondre</button>
                </div>
              </div>
              <p class="rec-text"><?php echo htmlspecialchars($rec['texte'], ENT_QUOTES, 'UTF-8'); ?></p>

              <?php foreach ($reponses as $rep): ?>
                <div class="sent-reply">
                  <strong>Réponse envoyée :</strong>
                  <span><?php echo htmlspecialchars((string) $rep['message'], ENT_QUOTES, 'UTF-8'); ?></span>
                </div>
              <?php endforeach; ?>

              <form method="post" action="repondre-reclamation.php" class="reply-box">
                <input type="hidden" name="reclamation_id" value="<?php echo $id; ?>">
                <textarea name="message" placeholder="Écrivez votre réponse au patient..." aria-label="Votre réponse"></textarea>
                <div class="reply-actions">
                  <button type="submit" class="btn-send">Envoyer</button>
                  <button type="button" class="btn-cancel" onclick="cancelReply(this)">Annuler</button>
                </div>
              </form>
            </article>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </section>
  </main>

  <script>
    function openReplyBox(btnEl) {
      var card = btnEl.closest('.rec-card');
      var replyBox = card.querySelector('.reply-box');
      var textarea = replyBox.querySelector('textarea');

      btnEl.style.display = 'none';
      replyBox.classList.add('active');
      textarea.focus();
    }

    function cancelReply(btnEl) {
      var card = btnEl.closest('.rec-card');
      var replyBox = card.querySelector('.reply-box');
      var textarea = replyBox.querySelector('textarea');
      var replyBtn = card.querySelector('.btn-reply');

      textarea.value = '';
      replyBox.classList.remove('active');
      replyBtn.style.display = 'inline-block';
    }
  </script>
</body>
</html>