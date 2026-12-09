<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/../backend/controllers/ReclamationController.php';

$controller = new ReclamationController($pdo);

function getActiveSessionUser(PDO $pdo): ?array
{
    if (($_SESSION['session_mode'] ?? 'guest') !== 'user') {
        return null;
    }

    $userId = (int) ($_SESSION['user_slot'] ?? 0);
    if ($userId <= 0) {
        return null;
    }

    $stmt = $pdo->prepare("SELECT id, nom, prenom, role FROM users WHERE id = :id LIMIT 1");
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        unset($_SESSION['user_slot']);
        $_SESSION['session_mode'] = 'guest';
        return null;
    }

    return $user;
}

function validerEtFormaterNom(string $valeur): ?string
{
    $clean = trim(preg_replace('/\s+/u', ' ', $valeur));

    if (!preg_match("/^[\p{L}]+(?:[ '-][\p{L}]+)*$/u", $clean) || mb_strlen($clean, 'UTF-8') < 2 || mb_strlen($clean, 'UTF-8') > 100) {
        return null;
    }

    return mb_convert_case(mb_strtolower($clean, 'UTF-8'), MB_CASE_TITLE, 'UTF-8');
}

$currentUser = getActiveSessionUser($pdo);
$isUserMode = $currentUser !== null;
$feedback = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if ($isUserMode) {
        $payload = [
            'nom' => $currentUser['nom'],
            'prenom' => $currentUser['prenom'],
            'texte' => trim($_POST['texte'] ?? ''),
        ];
        $feedback = $controller->createReclamation($payload);
        if ($feedback['ok']) {
            $_POST = [];
        }
    } else {
        $nomValide = validerEtFormaterNom($_POST['nom'] ?? '');
        $prenomValide = validerEtFormaterNom($_POST['prenom'] ?? '');
        $texte = trim($_POST['texte'] ?? '');

        if ($nomValide === null) {
            $feedback = [
                'ok' => false,
                'message' => 'Le nom est invalide (lettres uniquement, sans chiffres ni symboles, 2 à 100 caractères).',
            ];
        } elseif ($prenomValide === null) {
            $feedback = [
                'ok' => false,
                'message' => 'Le prénom est invalide (lettres uniquement, sans chiffres ni symboles, 2 à 100 caractères).',
            ];
        } else {
            $feedback = $controller->createReclamation([
                'nom' => $nomValide,
                'prenom' => $prenomValide,
                'texte' => $texte,
            ]);
            if ($feedback['ok']) {
                $_POST = [];
            }
        }
    }
}

$nomVal = htmlspecialchars($isUserMode ? $currentUser['nom'] : ($_POST['nom'] ?? ''), ENT_QUOTES, 'UTF-8');
$prenomVal = htmlspecialchars($isUserMode ? $currentUser['prenom'] : ($_POST['prenom'] ?? ''), ENT_QUOTES, 'UTF-8');
$texteVal = htmlspecialchars($_POST['texte'] ?? '', ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Envoyer une réclamation – LabConnect</title>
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
      max-width: 720px;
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
    h1 {
      margin: 0 0 24px;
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
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    @media (max-width: 600px) {
      .row {
        grid-template-columns: 1fr;
      }
    }
    .field {
      margin-bottom: 18px;
    }
    label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
      color: var(--txt);
    }
    input[type="text"],
    textarea {
      width: 100%;
      padding: 11px 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      color: var(--txt);
      background: #ffffff;
    }
    input[readonly] {
      background: #f4f1f6;
      color: var(--mut);
    }
    textarea {
      min-height: 130px;
      resize: vertical;
    }
    input:focus,
    textarea:focus {
      outline: 2px solid var(--p2);
      border-color: transparent;
    }
    .actions {
      display: flex;
      gap: 12px;
      margin-top: 8px;
    }
    .btn-submit {
      background: var(--p);
      color: #ffffff;
      border: none;
      padding: 11px 22px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-submit:hover {
      background: var(--p2);
    }
    .btn-reset {
      background: #ebe7ee;
      color: var(--txt);
      border: none;
      padding: 11px 20px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }
    .btn-reset:hover {
      background: #ded7e3;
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
      <h1>Envoyer une réclamation</h1>

      <?php if ($feedback !== null): ?>
        <div class="feedback <?php echo $feedback['ok'] ? 'ok' : 'err'; ?>" role="status" aria-live="polite">
          <?php echo htmlspecialchars($feedback['message'], ENT_QUOTES, 'UTF-8'); ?>
        </div>
      <?php endif; ?>

      <form method="post" action="envoyer-reclamation.php">
        <div class="row">
          <div class="field">
            <label for="nom">Nom</label>
            <input
              type="text"
              id="nom"
              name="nom"
              value="<?php echo $nomVal; ?>"
              <?php if (!$isUserMode): ?>
                pattern="[A-Za-zÀ-ÖØ-öø-ÿ]+([ '-][A-Za-zÀ-ÖØ-öø-ÿ]+)*"
                minlength="2"
                maxlength="100"
                required
              <?php else: ?>
                readonly
              <?php endif; ?>
            >
          </div>
          <div class="field">
            <label for="prenom">Prénom</label>
            <input
              type="text"
              id="prenom"
              name="prenom"
              value="<?php echo $prenomVal; ?>"
              <?php if (!$isUserMode): ?>
                pattern="[A-Za-zÀ-ÖØ-öø-ÿ]+([ '-][A-Za-zÀ-ÖØ-öø-ÿ]+)*"
                minlength="2"
                maxlength="100"
                required
              <?php else: ?>
                readonly
              <?php endif; ?>
            >
          </div>
        </div>

        <div class="field">
          <label for="texte">Réclamation</label>
          <textarea id="texte" name="texte" required><?php echo $texteVal; ?></textarea>
        </div>

        <div class="actions">
          <button type="submit" class="btn-submit">Envoyer</button>
          <button type="reset" class="btn-reset">Annuler</button>
        </div>
      </form>
    </section>
  </main>

  <?php if (!$isUserMode): ?>
  <script>
    document.querySelectorAll('#nom, #prenom').forEach(function (input) {
      input.addEventListener('input', function () {
        input.value = input.value.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ '-]/g, '');
      });

      input.addEventListener('blur', function () {
        input.value = input.value
          .trim()
          .replace(/\s+/g, ' ')
          .toLowerCase()
          .replace(/(^|[ '-])([a-zà-öø-ÿ])/g, function (_, sep, char) {
            return sep + char.toUpperCase();
          });
      });
    });
  </script>
  <?php endif; ?>
</body>
</html>